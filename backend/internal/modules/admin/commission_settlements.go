package admin

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"time"

	"github.com/danielgtaylor/huma/v2"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/king-cigar/backend/internal/modules/agent"
	"github.com/king-cigar/backend/internal/sqlcgen"
)

// CommissionPayment records a receipt against a beneficiary's available commission.
type CommissionPayment struct {
	StartDay        string    `json:"start_day" format:"date"`
	EndDay          string    `json:"end_day" format:"date"`
	PaidDay         string    `json:"paid_day" format:"date"`
	AmountMinor     int64     `json:"amount_minor" minimum:"1" doc:"Actual HKD cents paid"`
	ExpectedBalance int64     `json:"expected_balance" minimum:"1" doc:"Period balance seen by the operator"`
	RequestKey      uuid.UUID `json:"request_key" format:"uuid"`
}

// CommissionStatement includes both the selected period and all outstanding eligible commissions.
type CommissionStatement struct {
	StartDay      string                    `json:"start_day"`
	EndDay        string                    `json:"end_day"`
	Outstanding   int64                     `json:"outstanding"`
	Oldest        string                    `json:"oldest" doc:"Earliest available day with unpaid balance; empty when clear"`
	PeriodBalance int64                     `json:"period_balance"`
	History       []agent.SettlementReceipt `json:"history" nullable:"false"`
	Next          int64                     `json:"next" doc:"Exclusive cursor for older receipts, zero at the last page"`
}

type statementInput struct {
	ID     int64  `path:"id" minimum:"1"`
	Start  string `query:"start" format:"date"`
	End    string `query:"end" format:"date"`
	Before int64  `query:"before" minimum:"0"`
}
type statementResponse struct{ Body CommissionStatement }
type paymentInput struct {
	ID   int64 `path:"id" minimum:"1"`
	Body CommissionPayment
}
type paymentResponse struct {
	Body struct {
		ID int64 `json:"id"`
	}
}

var settlementZone = time.FixedZone("UTC+8", 8*60*60)

func settlementToday() string { return time.Now().In(settlementZone).Format(time.DateOnly) }
func settlementDates(start, end string) (time.Time, time.Time, error) {
	a, e1 := time.ParseInLocation(time.DateOnly, start, settlementZone)
	b, e2 := time.ParseInLocation(time.DateOnly, end, settlementZone)
	if e1 != nil || e2 != nil || a.After(b) || end > settlementToday() {
		return time.Time{}, time.Time{}, fmt.Errorf("%w: 请选择有效结算周期，结束日期不得晚于今天", ErrInvalidInput)
	}
	return a, b.AddDate(0, 0, 1), nil
}

func (h *Handler) registerCommissionStatements(api huma.API) {
	h.registerCommissionReviews(api)
	const path = "/v1/admin/agents/{id}/settlements"
	huma.Register(api, huma.Operation{OperationID: "get-agent-commission-statement", Method: http.MethodGet, Path: path, Summary: "Read commission balances and payment receipts", Tags: []string{"Admin Agents"}}, func(ctx context.Context, in *statementInput) (*statementResponse, error) {
		data, err := h.svc.commissionStatement(ctx, in)
		if err != nil {
			return nil, h.mapMutationError(ctx, "read commission statement", err)
		}
		return &statementResponse{Body: data}, nil
	})
	huma.Register(api, huma.Operation{OperationID: "record-agent-commission-payment", Method: http.MethodPost, Path: path, Summary: "Record a full or partial period payout", Tags: []string{"Admin Agents"}}, func(ctx context.Context, in *paymentInput) (*paymentResponse, error) {
		id, err := h.svc.recordCommissionPayment(ctx, in.ID, in.Body)
		if err != nil {
			return nil, h.mapMutationError(ctx, "record period payment", err)
		}
		result := &paymentResponse{}
		result.Body.ID = id
		return result, nil
	})
}

func (s *Service) commissionStatement(ctx context.Context, in *statementInput) (CommissionStatement, error) {
	if s.pool == nil {
		return CommissionStatement{}, ErrNotFound
	}
	end := in.End
	if end == "" {
		end = settlementToday()
	}
	start := in.Start
	if start == "" {
		start = "0001-01-01"
	}
	from, until, err := settlementDates(start, end)
	if err != nil {
		return CommissionStatement{}, err
	}
	tx, err := s.pool.BeginTx(ctx, pgx.TxOptions{AccessMode: pgx.ReadOnly, IsoLevel: pgx.RepeatableRead})
	if err != nil {
		return CommissionStatement{}, err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	q := sqlcgen.New(tx)
	b, err := q.GetSettlementBalance(ctx, sqlcgen.GetSettlementBalanceParams{AgentID: in.ID, StartAt: from, EndAt: until})
	if errors.Is(err, pgx.ErrNoRows) {
		return CommissionStatement{}, ErrNotFound
	}
	if err != nil {
		return CommissionStatement{}, err
	}
	if in.Start == "" {
		start = b.Oldest
		if start == "" || start > end {
			start = end
		}
	}
	result := CommissionStatement{StartDay: start, EndDay: end, Outstanding: b.Outstanding, Oldest: b.Oldest, PeriodBalance: b.PeriodBalance, History: []agent.SettlementReceipt{}}
	history, err := agent.ReadSettlementHistory(ctx, q, in.ID, in.Before)
	if err != nil {
		return CommissionStatement{}, err
	}
	result.History = history.History
	result.Next = history.Next
	return result, tx.Commit(ctx)
}

func (s *Service) recordCommissionPayment(ctx context.Context, agentID int64, in CommissionPayment) (int64, error) {
	if s.pool == nil {
		return 0, ErrNotFound
	}
	from, until, err := settlementDates(in.StartDay, in.EndDay)
	if err != nil {
		return 0, err
	}
	if _, err = time.Parse(time.DateOnly, in.PaidDay); err != nil || in.PaidDay < in.EndDay || in.PaidDay > settlementToday() || in.AmountMinor <= 0 || in.RequestKey == uuid.Nil {
		return 0, fmt.Errorf("%w: 付款金额必须大于零，付款日应在周期末日至今天之间", ErrInvalidInput)
	}
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return 0, err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	q := sqlcgen.New(tx)
	if _, err = q.LockSettlementAgent(ctx, agentID); errors.Is(err, pgx.ErrNoRows) {
		return 0, ErrNotFound
	} else if err != nil {
		return 0, err
	}
	old, err := q.FindSettlementRequest(ctx, sqlcgen.FindSettlementRequestParams{AgentID: agentID, RequestKey: in.RequestKey})
	if err == nil {
		if old.Currency != "HKD" || old.StartDay != in.StartDay || old.EndDay != in.EndDay || old.PaidDay != in.PaidDay || old.AmountMinor != in.AmountMinor {
			return 0, fmt.Errorf("%w: payment reference already used", ErrConflict)
		}
		return old.ID, nil
	}
	if !errors.Is(err, pgx.ErrNoRows) {
		return 0, err
	}
	batch, err := allocateCommission(ctx, q, agentID, in, from, until)
	if err != nil {
		return 0, err
	}
	if err := recordAudit(ctx, q, "commission.payout", "commission_settlement", fmt.Sprint(batch), "Registered period commission payment", map[string]string{"agent_id": fmt.Sprint(agentID), "amount_minor": fmt.Sprint(in.AmountMinor), "start_day": in.StartDay, "end_day": in.EndDay, "paid_day": in.PaidDay}); err != nil {
		return 0, err
	}
	return batch, tx.Commit(ctx)
}

// allocateCommission clears eligible rows in chronological order for cash or a confirmed offset.
func allocateCommission(ctx context.Context, q *sqlcgen.Queries, agentID int64, in CommissionPayment, from, until time.Time) (int64, error) {
	rows, err := q.LockOutstandingCommissions(ctx, sqlcgen.LockOutstandingCommissionsParams{AgentID: agentID, StartAt: from, EndAt: until})
	if err != nil {
		return 0, err
	}
	var balance int64
	for _, r := range rows {
		balance += r.Remaining
	}
	if balance != in.ExpectedBalance || in.AmountMinor > balance {
		return 0, fmt.Errorf("%w: 可结算余额已变化或金额超出余额，请刷新核对", ErrConflict)
	}
	if in.StartDay == "" {
		in.StartDay = rows[0].AvailableDay
	}
	batch, err := q.InsertSettlement(ctx, sqlcgen.InsertSettlementParams{AgentID: agentID, RequestKey: in.RequestKey, StartDay: in.StartDay, EndDay: in.EndDay, PaidDay: in.PaidDay, AmountMinor: in.AmountMinor})
	if err != nil {
		return 0, err
	}
	left := in.AmountMinor
	for _, r := range rows {
		if left == 0 {
			break
		}
		amount := min(left, r.Remaining)
		if err := applyCommissionPayment(ctx, q, batch, r.ID, amount, in.PaidDay); err != nil {
			return 0, err
		}
		left -= amount
	}
	return batch, nil
}

func applyCommissionPayment(ctx context.Context, q *sqlcgen.Queries, batch, id, amount int64, paidDay string) error {
	changed, err := q.ApplySettlementAmount(ctx, sqlcgen.ApplySettlementAmountParams{Amount: amount, PaidDay: paidDay, CommissionID: id})
	if err != nil {
		return err
	}
	if changed != 1 {
		return ErrConflict
	}
	return q.InsertSettlementItem(ctx, sqlcgen.InsertSettlementItemParams{SettlementID: batch, CommissionID: id, AmountMinor: amount})
}
