package agent

import (
	"context"
	"net/http"

	"github.com/danielgtaylor/huma/v2"

	"github.com/king-cigar/backend/internal/sqlcgen"
)

// SettlementReceipt is a historical payout including the period and actual payment date.
type SettlementReceipt struct {
	ID          int64  `json:"id"`
	StartDay    string `json:"start_day"`
	EndDay      string `json:"end_day"`
	PaidDay     string `json:"paid_day"`
	AmountMinor int64  `json:"amount_minor"`
	Currency    string `json:"currency" doc:"Currency paid on this receipt"`
	Entries     int64  `json:"entries"`
	OffsetOrder string `json:"offset_order" doc:"Refunded order number for a non-cash offset, empty for a payment"`
}

// SettlementHistory is a cursor-paginated list of a single beneficiary's payouts.
type SettlementHistory struct {
	History []SettlementReceipt `json:"history" nullable:"false"`
	Next    int64               `json:"next"`
}

// ReadSettlementHistory returns payments most recently recorded first.
func ReadSettlementHistory(ctx context.Context, q *sqlcgen.Queries, id, before int64) (SettlementHistory, error) {
	rows, err := q.ListSettlementHistory(ctx, sqlcgen.ListSettlementHistoryParams{AgentID: id, BeforeID: before})
	if err != nil {
		return SettlementHistory{}, err
	}
	result := SettlementHistory{History: []SettlementReceipt{}}
	if len(rows) > 20 {
		rows = rows[:20]
		result.Next = rows[len(rows)-1].ID
	}
	for _, r := range rows {
		result.History = append(result.History, SettlementReceipt(r))
	}
	return result, nil
}

type ownHistoryInput struct {
	AuthHeaderInput
	Before int64 `query:"before" minimum:"0"`
}
type ownHistoryResponse struct{ Body SettlementHistory }

func (h *Handler) registerSettlementHistory(api huma.API) {
	huma.Register(api, huma.Operation{OperationID: "read-own-settlement-history", Method: http.MethodGet, Path: "/v1/agent/settlements", Summary: "Read the signed-in agent's payout receipts", Tags: []string{"Partner Agent"}}, h.ownSettlementHistory)
}

func (h *Handler) ownSettlementHistory(ctx context.Context, in *ownHistoryInput) (*ownHistoryResponse, error) {
	claims, err := h.activeAgent(ctx, in.Authorization)
	if err != nil {
		return nil, huma.Error401Unauthorized("partner authentication required")
	}
	history, err := ReadSettlementHistory(ctx, sqlcgen.New(h.svc.pool), claims.Subject, in.Before)
	if err != nil {
		return nil, h.mapError(ctx, "load payout history", err)
	}
	return &ownHistoryResponse{Body: history}, nil
}
