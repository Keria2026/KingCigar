package admin

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/king-cigar/backend/internal/modules/order"
	"github.com/king-cigar/backend/internal/sqlcgen"
)

func fulfillmentDetail(ctx context.Context, q *sqlcgen.Queries, ord sqlcgen.Order, items []sqlcgen.OrderItem) (OrderDetail, error) {
	rules, err := q.GetFulfillmentRules(ctx, ord.ID)
	if err != nil {
		return OrderDetail{}, fmt.Errorf("lookup order controls: %w", err)
	}
	result := OrderDetail{Detail: order.MapOrderDetail(ord, items), AcquisitionCode: ord.AcquisitionCode}
	result.RefundApproved = rules.RefundApproved
	result.ExchangePending = rules.ExchangePending
	result.ExpiredByWorker = rules.ExpiredByWorker
	result.PaymentReported = rules.PaymentReported
	if rules.ReceivedAt.Valid {
		result.ReceivedAt = &rules.ReceivedAt.Time
		result.VerifiedBy = rules.VerifiedBy
	}
	result.AllowedTransitions = make([]string, 0, len(allOrderStatuses))
	for _, next := range allOrderStatuses {
		if order.CanFulfill(ord.Status, next, rules.ExpiredByWorker, rules.RefundApproved, rules.ExchangePending) && (!rules.PaymentReported || next != order.StatusCancelled) {
			result.AllowedTransitions = append(result.AllowedTransitions, next)
		}
	}
	return result, nil
}

func verifyTransfer(ctx context.Context, q *sqlcgen.Queries, curr sqlcgen.GetAdminOrderByNumberForUpdateRow, received *time.Time) error {
	now := time.Now()
	if received == nil {
		if curr.Status == order.StatusCancelled || !now.Before(curr.ExpiresAt) {
			return fmt.Errorf("%w: 核实实际到账时间后方可补确认付款", ErrConflict)
		}
		return nil
	}
	if received.Before(curr.CreatedAt) || received.After(now) {
		return fmt.Errorf("%w: 到账时间须在下单时间与当前时间之间", ErrInvalidInput)
	}
	actor := operatorEmail(ctx)
	if curr.Status == order.StatusCancelled {
		if err := reserveShipment(ctx, q, curr.ID, curr.OrderNumber, false); err != nil {
			return err
		}
		if err := q.RecountOriginalDiscount(ctx, curr.ID); err != nil {
			return fmt.Errorf("restore original discount: %w", err)
		}
	}
	if err := q.ConfirmVerifiedReceipt(ctx, sqlcgen.ConfirmVerifiedReceiptParams{OrderID: curr.ID, ReceiptTime: received.UTC(), VerifiedBy: actor}); err != nil {
		return fmt.Errorf("save actual receipt time: %w", err)
	}
	return nil
}

func reserveShipment(ctx context.Context, q *sqlcgen.Queries, id int64, ref string, replacement bool) error {
	err := order.ReserveOrderAgain(ctx, q, id, ref, operatorEmail(ctx), replacement)
	if errors.Is(err, order.ErrInsufficientStock) {
		return fmt.Errorf("%w: 库存不足或商品已停用，无法确认，请先核对库存", ErrConflict)
	}
	return err
}
