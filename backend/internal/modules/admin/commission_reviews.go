package admin

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/danielgtaylor/huma/v2"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/king-cigar/backend/internal/sqlcgen"
)

// CommissionReview shows the cleared portion of a refunded order, in HKD cents.
type CommissionReview struct {
	CommissionID     int64     `json:"commission_id"`
	AgentID          int64     `json:"agent_id"`
	AmountMinor      int64     `json:"amount_minor"`
	Pending          int64     `json:"pending"`
	Absorbed         int64     `json:"absorbed"`
	OffsetAmount     int64     `json:"offset_amount"`
	CreatedAt        time.Time `json:"created_at"`
	AgentCode        string    `json:"agent_code"`
	DisplayName      string    `json:"display_name"`
	OrderNumber      string    `json:"order_number"`
	PreviouslyOffset int64     `json:"previously_offset"`
	Outstanding      int64     `json:"outstanding"`
}

// CommissionReviewSummary keeps pending funds separate from payable commission.
type CommissionReviewSummary struct {
	Total        int64 `json:"total"`
	OpenCount    int64 `json:"open_count"`
	Pending      int64 `json:"pending"`
	Absorbed     int64 `json:"absorbed"`
	OffsetAmount int64 `json:"offset_amount"`
}

// CommissionReviewAction records a manual decision without altering the initial payout.
type CommissionReviewAction struct {
	ID           int64     `json:"id"`
	Decision     string    `json:"decision"`
	AmountMinor  int64     `json:"amount_minor"`
	Actor        string    `json:"actor"`
	Note         string    `json:"note"`
	CreatedAt    time.Time `json:"created_at"`
	SettlementID int64     `json:"settlement_id"`
}

// ReviewDecision must match the balances seen by the approving administrator.
type ReviewDecision struct {
	AgentID             int64     `json:"agent_id" minimum:"1"`
	RequestKey          uuid.UUID `json:"request_key" format:"uuid"`
	Decision            string    `json:"decision" enum:"absorb,offset"`
	AmountMinor         int64     `json:"amount_minor" minimum:"1"`
	ExpectedPending     int64     `json:"expected_pending" minimum:"1"`
	ExpectedOutstanding int64     `json:"expected_outstanding" minimum:"0"`
	Note                string    `json:"note" minLength:"1" maxLength:"300"`
}
type reviewInput struct {
	AgentID       int64 `query:"agent_id" minimum:"0"`
	IncludeClosed bool  `query:"include_closed"`
	Offset        int32 `query:"offset" minimum:"0"`
}
type reviewResponse struct {
	Body struct {
		Summary CommissionReviewSummary `json:"summary"`
		Reviews []CommissionReview      `json:"reviews" nullable:"false"`
	}
}
type reviewHistoryInput struct {
	ID     int64 `path:"id" minimum:"1"`
	Before int64 `query:"before" minimum:"0"`
}
type reviewHistoryResponse struct {
	Body struct {
		Actions []CommissionReviewAction `json:"actions" nullable:"false"`
		Next    int64                    `json:"next"`
	}
}
type reviewDecisionInput struct {
	ID   int64 `path:"id" minimum:"1"`
	Body ReviewDecision
}

func (h *Handler) registerCommissionReviews(api huma.API) {
	const base = "/v1/admin/commission-reviews"
	const actions = base + "/{id}/actions"
	huma.Register(api, huma.Operation{OperationID: "list-commission-reviews", Method: http.MethodGet, Path: base, Summary: "List cleared commissions on refunded orders", Tags: []string{"Admin Agents"}}, h.listCommissionReviews)
	huma.Register(api, huma.Operation{OperationID: "list-commission-review-actions", Method: http.MethodGet, Path: actions, Summary: "Read the resolution history of a refunded commission", Tags: []string{"Admin Agents"}}, h.listCommissionReviewActions)
	huma.Register(api, huma.Operation{OperationID: "resolve-commission-review", Method: http.MethodPost, Path: actions, Summary: "Absorb a refund expense or offset it against payable commission", Tags: []string{"Admin Agents"}}, func(ctx context.Context, in *reviewDecisionInput) (*paymentResponse, error) {
		id, err := h.svc.resolveCommissionReview(ctx, in.ID, in.Body)
		if err != nil {
			return nil, h.mapMutationError(ctx, "resolve refunded commission", err)
		}
		out := &paymentResponse{}
		out.Body.ID = id
		return out, nil
	})
}

func (h *Handler) listCommissionReviews(ctx context.Context, in *reviewInput) (*reviewResponse, error) {
	out, err := h.svc.commissionReviews(ctx, in)
	if err != nil {
		return nil, h.mapMutationError(ctx, "list refunded commissions", err)
	}
	return out, nil
}

func (s *Service) commissionReviews(ctx context.Context, in *reviewInput) (*reviewResponse, error) {
	if s.pool == nil {
		return nil, ErrNotFound
	}
	tx, err := s.pool.BeginTx(ctx, pgx.TxOptions{AccessMode: pgx.ReadOnly, IsoLevel: pgx.RepeatableRead})
	if err != nil {
		return nil, err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	q := sqlcgen.New(tx)
	summary, err := q.GetCommissionReviewSummary(ctx, in.AgentID)
	if err != nil {
		return nil, err
	}
	rows, err := q.ListCommissionReviews(ctx, sqlcgen.ListCommissionReviewsParams{AgentID: in.AgentID, IncludeClosed: in.IncludeClosed, SkipRows: in.Offset})
	if err != nil {
		return nil, err
	}
	out := &reviewResponse{}
	out.Body.Summary = CommissionReviewSummary(summary)
	out.Body.Reviews = make([]CommissionReview, len(rows))
	for i, row := range rows {
		out.Body.Reviews[i] = CommissionReview(row)
	}
	return out, tx.Commit(ctx)
}

func (h *Handler) listCommissionReviewActions(ctx context.Context, in *reviewHistoryInput) (*reviewHistoryResponse, error) {
	if h.svc.pool == nil {
		return nil, h.mapMutationError(ctx, "commission review", ErrNotFound)
	}
	rows, err := sqlcgen.New(h.svc.pool).ListCommissionReviewActions(ctx, sqlcgen.ListCommissionReviewActionsParams{CommissionID: in.ID, BeforeID: in.Before})
	if err != nil {
		return nil, h.mapMutationError(ctx, "read commission review decisions", err)
	}
	out := &reviewHistoryResponse{}
	out.Body.Actions = make([]CommissionReviewAction, min(20, len(rows)))
	for i := range out.Body.Actions {
		out.Body.Actions[i] = CommissionReviewAction(rows[i])
	}
	if len(rows) > 20 {
		out.Body.Next = rows[19].ID
	}
	return out, nil
}

func (s *Service) resolveCommissionReview(ctx context.Context, id int64, in ReviewDecision) (int64, error) {
	if s.pool == nil {
		return 0, ErrNotFound
	}
	in.Note = strings.TrimSpace(in.Note)
	if in.RequestKey == uuid.Nil || in.AmountMinor <= 0 || in.Note == "" || utf8.RuneCountInString(in.Note) > 300 || (in.Decision != "absorb" && in.Decision != "offset") {
		return 0, ErrInvalidInput
	}
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return 0, err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	q := sqlcgen.New(tx)
	// The agent lock also serializes this decision with period payments.
	if _, err = q.LockSettlementAgent(ctx, in.AgentID); errors.Is(err, pgx.ErrNoRows) {
		return 0, ErrNotFound
	} else if err != nil {
		return 0, err
	}
	old, err := q.FindCommissionReviewAction(ctx, sqlcgen.FindCommissionReviewActionParams{AgentID: in.AgentID, RequestKey: in.RequestKey})
	if err == nil {
		if old.CommissionID != id || old.AmountMinor != in.AmountMinor || old.Note != in.Note || old.Decision != in.Decision {
			return 0, ErrConflict
		}
		return old.ID, nil
	}
	if !errors.Is(err, pgx.ErrNoRows) {
		return 0, err
	}
	pending, err := q.PendingCommissionReview(ctx, sqlcgen.PendingCommissionReviewParams{CommissionID: id, AgentID: in.AgentID})
	if errors.Is(err, pgx.ErrNoRows) {
		return 0, ErrNotFound
	}
	if err != nil {
		return 0, err
	}
	if pending != in.ExpectedPending || in.AmountMinor > pending {
		return 0, fmt.Errorf("%w: 待核对余额已变化或金额超出余额，请刷新核对", ErrConflict)
	}
	var batch int64
	if in.Decision == "offset" {
		today := settlementToday()
		from, until, err := settlementDates("0001-01-01", today)
		if err != nil {
			return 0, err
		}
		batch, err = allocateCommission(ctx, q, in.AgentID, CommissionPayment{EndDay: today, PaidDay: today, AmountMinor: in.AmountMinor, ExpectedBalance: in.ExpectedOutstanding, RequestKey: uuid.New()}, from, until)
		if err != nil {
			return 0, err
		}
	}
	action, err := q.RecordCommissionReviewAction(ctx, sqlcgen.RecordCommissionReviewActionParams{CommissionID: id, AgentID: in.AgentID, RequestKey: in.RequestKey, Decision: in.Decision, AmountMinor: in.AmountMinor, Actor: operatorEmail(ctx), Note: in.Note, SettlementID: batch})
	if err != nil {
		return 0, err
	}
	if err = recordAudit(ctx, q, "commission.refund."+in.Decision, "agent_commission", fmt.Sprint(id), "Resolved refunded commission", map[string]string{"action_id": fmt.Sprint(action), "agent_id": fmt.Sprint(in.AgentID), "amount_minor": fmt.Sprint(in.AmountMinor), "offset_settlement_id": fmt.Sprint(batch)}); err != nil {
		return 0, err
	}
	return action, tx.Commit(ctx)
}
