package order

import (
	"context"
	"crypto/sha256"
	"errors"
	"fmt"
	"strings"

	"github.com/danielgtaylor/huma/v2"
	"github.com/jackc/pgx/v5"
	"github.com/king-cigar/backend/internal/sqlcgen"
)

// Orders are serialized by the checkout key. Each tab may recover its own
// response without sharing a receipt secret in local storage or refreshing TTL.
func issueReceipt(ctx context.Context, q *sqlcgen.Queries, in CreateOrderInput, orderID int64) error {
	if in.ReceiptKey == "" {
		return nil
	}
	hash := sha256.Sum256([]byte(in.ReceiptKey))
	if err := q.PurgeExpiredReceipts(ctx); err != nil {
		return fmt.Errorf("expire checkout receipts: %w", err)
	}
	if err := q.IssueCheckoutReceipt(ctx, sqlcgen.IssueCheckoutReceiptParams{KeyHash: hash[:], OrderID: orderID, SignedIn: in.AuthenticatedCustomerID > 0}); err != nil {
		return fmt.Errorf("issue checkout receipt: %w", err)
	}
	return nil
}

// LookupInput supports manual tracking, authenticated account links and short-lived receipt recovery.
type LookupInput struct {
	Authorization string `header:"Authorization"`
	Body          struct {
		OrderNumber string `json:"order_number,omitempty" maxLength:"80"`
		Email       string `json:"email,omitempty" format:"email"`
		ReceiptKey  string `json:"receipt_key,omitempty" minLength:"36" maxLength:"128"`
	}
}

func (h *Handler) lookup(ctx context.Context, in *LookupInput) (*Response, error) {
	var viewer int64
	if claims, ok := h.auth.OptionalCustomer(in.Authorization); ok {
		viewer = claims.Subject
	} else if strings.TrimSpace(in.Authorization) != "" {
		return nil, huma.Error401Unauthorized("customer session expired")
	}
	missing := huma.Error404NotFound("order not found")
	if h.svc.pool == nil {
		return nil, missing
	}
	number, email := strings.TrimSpace(in.Body.OrderNumber), strings.TrimSpace(in.Body.Email)
	q := sqlcgen.New(h.svc.pool)
	if email == "" {
		var lookupErr error
		switch {
		case in.Body.ReceiptKey != "":
			hash := sha256.Sum256([]byte(in.Body.ReceiptKey))
			found, err := q.FindCheckoutReceipt(ctx, sqlcgen.FindCheckoutReceiptParams{KeyHash: hash[:], Viewer: viewer})
			lookupErr = err
			if err == nil && number != "" && number != found.OrderNumber {
				return nil, missing
			}
			number, email = found.OrderNumber, found.CustomerEmail
		case viewer > 0 && number != "":
			found, err := q.FindAccountReceipt(ctx, sqlcgen.FindAccountReceiptParams{OrderNumber: number, Viewer: viewer})
			lookupErr = err
			email = found.CustomerEmail
		default:
			return nil, missing
		}
		if errors.Is(lookupErr, pgx.ErrNoRows) {
			return nil, missing
		}
		if lookupErr != nil {
			return nil, huma.Error500InternalServerError("order lookup failed")
		}
	}
	if number == "" {
		return nil, missing
	}
	result, err := h.svc.GetOrder(ctx, number, email)
	if errors.Is(err, ErrNotFound) {
		return nil, missing
	}
	if err != nil {
		return nil, huma.Error500InternalServerError("order lookup failed")
	}
	return &Response{Body: result}, nil
}
