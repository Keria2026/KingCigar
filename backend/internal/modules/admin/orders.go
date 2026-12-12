package admin

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/king-cigar/backend/internal/modules/order"
	"github.com/king-cigar/backend/internal/platform/events"
	"github.com/king-cigar/backend/internal/sqlcgen"
)

var allOrderStatuses = []string{
	order.StatusPendingPayment,
	order.StatusPaid,
	order.StatusProcessing,
	order.StatusShipped,
	order.StatusDelivered,
	order.StatusCancelled,
	order.StatusRefunded,
}

// OrderStatusCount holds the order total for one order status bucket.
type OrderStatusCount struct {
	Status string `json:"status" doc:"Order status identifier"`
	Count  int64  `json:"count" doc:"Total orders in this status"`
}

// OrderSummaryItem describes one order row in the live admin orders table.
type OrderSummaryItem struct {
	PaymentReported    bool      `json:"payment_reported"`
	ID                 int64     `json:"id" doc:"Internal order ID"`
	OrderNumber        string    `json:"order_number" doc:"Public order reference"`
	Status             string    `json:"status" doc:"Current order status"`
	CustomerEmail      string    `json:"customer_email" doc:"Customer email"`
	CustomerName       string    `json:"customer_name" doc:"Recipient full name"`
	CustomerPhone      string    `json:"customer_phone" doc:"Recipient phone"`
	ShippingCountry    string    `json:"shipping_country" doc:"ISO-3166-1 alpha-2 country"`
	ShippingCity       string    `json:"shipping_city" doc:"Destination city"`
	ShippingPreference string    `json:"shipping_preference" doc:"Haitao packing mode"`
	DisplayCurrency    string    `json:"display_currency" doc:"ISO-4217 currency code"`
	TotalMinor         int64     `json:"total_minor" doc:"Order total in minor units"`
	SettlementHKDMinor int64     `json:"settlement_hkd_minor" doc:"Amount in HKD cents"`
	FreeGiftIncluded   bool      `json:"free_gift_included" doc:"Whether complimentary humidor gift is included"`
	PaymentProvider    string    `json:"payment_provider" doc:"Assigned payment provider"`
	TrackingCarrier    string    `json:"tracking_carrier" doc:"Assigned shipping carrier"`
	TrackingNumber     string    `json:"tracking_number" doc:"Carrier tracking code"`
	CreatedAt          time.Time `json:"created_at" doc:"Creation UTC timestamp"`
	UpdatedAt          time.Time `json:"updated_at" doc:"Last update UTC timestamp"`
}

// OrderListResult bundles filtered admin orders alongside global per-status counts.
type OrderListResult struct {
	MatchedCount int64              `json:"matched_count"`
	TotalCount   int64              `json:"total_count" doc:"Total orders across all statuses"`
	StatusCounts []OrderStatusCount `json:"status_counts" nullable:"false" doc:"Store-wide order counts grouped by status"`
	Orders       []OrderSummaryItem `json:"orders" nullable:"false" doc:"Matching orders sorted newest first"`
}

// OrderDetail wraps a full frozen order snapshot with valid next state-machine transitions.
type OrderDetail struct {
	RefundApproved  bool       `json:"refund_approved"`
	ExchangePending bool       `json:"exchange_pending"`
	ExpiredByWorker bool       `json:"expired_by_worker"`
	PaymentReported bool       `json:"payment_reported"`
	ReceivedAt      *time.Time `json:"received_at,omitempty"`
	VerifiedBy      string     `json:"verified_by"`
	order.Detail
	AllowedTransitions []string `json:"allowed_transitions" nullable:"false" doc:"Permitted next order statuses"`
}

// UpdateOrderInput permits transitioning order status (validated by state machine) and updating fulfillment tracking.
type UpdateOrderInput struct {
	ReceivedAt      *time.Time `json:"received_at,omitempty" doc:"Verified actual transfer time for a late payment"`
	Status          *string    `json:"status,omitempty" enum:"pending_payment,paid,processing,shipped,delivered,cancelled,refunded" doc:"Requested next order status"`
	TrackingCarrier *string    `json:"tracking_carrier,omitempty" maxLength:"80" doc:"Shipping carrier name"`
	TrackingNumber  *string    `json:"tracking_number,omitempty" maxLength:"120" doc:"Carrier tracking code"`
	Note            string     `json:"note" maxLength:"240" doc:"Optional operator audit note"`
}

// ListOrders returns global order status counts and filtered orders ordered newest first.
func (s *Service) ListOrders(ctx context.Context, statusFilter, query string, limit, offset int32) (OrderListResult, error) {
	if s.pool == nil {
		return OrderListResult{
			StatusCounts: buildStatusCounts(nil),
			Orders:       make([]OrderSummaryItem, 0),
		}, nil
	}
	if limit <= 0 || limit > 200 {
		limit = 100
	}

	queries := sqlcgen.New(s.pool)
	countRows, err := queries.GetAdminOrderStatusCounts(ctx)
	if err != nil {
		return OrderListResult{}, fmt.Errorf("load order status counts: %w", err)
	}

	rows, err := queries.ListAdminOrdersFiltered(ctx, sqlcgen.ListAdminOrdersFilteredParams{
		Status:   strings.TrimSpace(statusFilter),
		Query:    strings.TrimSpace(query),
		RowLimit: limit, RowOffset: offset,
	})
	if err != nil {
		return OrderListResult{}, fmt.Errorf("list admin orders: %w", err)
	}

	countsMap := make(map[string]int64, len(countRows))
	var totalCount int64
	for _, cr := range countRows {
		countsMap[cr.Status] = cr.Total
		totalCount += cr.Total
	}

	orders := make([]OrderSummaryItem, 0, len(rows))
	for _, r := range rows {
		orders = append(orders, OrderSummaryItem{
			ID:                 r.ID,
			OrderNumber:        r.OrderNumber,
			Status:             r.Status,
			CustomerEmail:      r.CustomerEmail,
			CustomerName:       r.CustomerName,
			CustomerPhone:      r.CustomerPhone,
			ShippingCountry:    strings.TrimSpace(r.ShippingCountry),
			ShippingCity:       r.ShippingCity,
			ShippingPreference: r.ShippingPreference, PaymentReported: r.PaymentReported,
			DisplayCurrency:    strings.TrimSpace(r.DisplayCurrency),
			TotalMinor:         r.TotalMinor,
			SettlementHKDMinor: r.SettlementHkdMinor,
			FreeGiftIncluded:   r.FreeGiftIncluded,
			PaymentProvider:    r.PaymentProvider,
			TrackingCarrier:    r.TrackingCarrier,
			TrackingNumber:     r.TrackingNumber,
			CreatedAt:          r.CreatedAt.UTC(),
			UpdatedAt:          r.UpdatedAt.UTC(),
		})
	}

	var matched int64
	if len(rows) > 0 {
		matched = rows[0].MatchedCount
	}
	return OrderListResult{
		MatchedCount: matched,
		TotalCount:   totalCount,
		StatusCounts: buildStatusCounts(countsMap),
		Orders:       orders,
	}, nil
}

// GetOrder loads complete frozen order details and permitted fulfillment transitions for operators.
func (s *Service) GetOrder(ctx context.Context, orderNumber string) (OrderDetail, error) {
	if s.pool == nil {
		return OrderDetail{}, ErrNotFound
	}

	cleanedNum := strings.TrimSpace(orderNumber)
	if cleanedNum == "" {
		return OrderDetail{}, ErrInvalidInput
	}

	queries := sqlcgen.New(s.pool)
	ord, err := queries.GetAdminOrderByNumber(ctx, cleanedNum)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return OrderDetail{}, ErrNotFound
		}
		return OrderDetail{}, fmt.Errorf("get admin order %s: %w", cleanedNum, err)
	}

	items, err := queries.ListOrderItemsByOrderID(ctx, ord.ID)
	if err != nil {
		return OrderDetail{}, fmt.Errorf("list admin order items %d: %w", ord.ID, err)
	}

	return fulfillmentDetail(ctx, queries, ord, items)
}

// UpdateOrder transitions order status using the order state machine, restores stock on cancellation, updates tracking, and broadcasts SSE events.
func (s *Service) UpdateOrder(ctx context.Context, orderNumber string, in UpdateOrderInput) (OrderDetail, error) {
	if s.pool == nil {
		return OrderDetail{}, ErrNotFound
	}
	cleanedNum := strings.TrimSpace(orderNumber)
	if cleanedNum == "" {
		return OrderDetail{}, ErrInvalidInput
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return OrderDetail{}, fmt.Errorf("begin update order tx: %w", err)
	}
	defer func() {
		_ = tx.Rollback(ctx)
	}()

	qtx := sqlcgen.New(tx)
	curr, err := qtx.GetAdminOrderByNumberForUpdate(ctx, cleanedNum)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return OrderDetail{}, ErrNotFound
		}
		return OrderDetail{}, fmt.Errorf("lock admin order %s: %w", cleanedNum, err)
	}

	rules, err := qtx.GetFulfillmentRules(ctx, curr.ID)
	if err != nil {
		return OrderDetail{}, fmt.Errorf("load fulfillment restrictions: %w", err)
	}
	nextStatus := curr.Status
	if in.Status != nil && strings.TrimSpace(*in.Status) != "" && strings.TrimSpace(*in.Status) != curr.Status {
		candidate := strings.TrimSpace(*in.Status)
		if !order.CanFulfill(curr.Status, candidate, rules.ExpiredByWorker, rules.RefundApproved, rules.ExchangePending) {
			return OrderDetail{}, fmt.Errorf("%w: current order or return status prevents this action", ErrConflict)
		}
		nextStatus = candidate
	}

	if nextStatus == order.StatusPaid && nextStatus != curr.Status {
		if err := verifyTransfer(ctx, qtx, curr, in.ReceivedAt); err != nil {
			return OrderDetail{}, err
		}
	} else if in.ReceivedAt != nil && curr.Status != order.StatusPaid {
		return OrderDetail{}, fmt.Errorf("%w: receipt time requires payment confirmation", ErrInvalidInput)
	}

	carrier := curr.TrackingCarrier
	if in.TrackingCarrier != nil {
		carrier = strings.TrimSpace(*in.TrackingCarrier)
	}
	trackingNum := curr.TrackingNumber
	if in.TrackingNumber != nil {
		trackingNum = strings.TrimSpace(*in.TrackingNumber)
	}

	if rules.RefundApproved && (trackingNum != curr.TrackingNumber || carrier != curr.TrackingCarrier) {
		return OrderDetail{}, fmt.Errorf("%w: fulfillment is paused for an approved refund", ErrConflict)
	}
	if curr.Status == order.StatusPendingPayment && nextStatus == order.StatusCancelled {
		if rules.PaymentReported {
			return OrderDetail{}, fmt.Errorf("%w: late payment must be reviewed first", ErrConflict)
		}
		if err := order.ReleaseReservation(ctx, qtx, curr.ID, curr.OrderNumber, operatorEmail(ctx), "Order cancelled in admin console"); err != nil {
			return OrderDetail{}, err
		}
	}

	updatedOrder, err := qtx.UpdateAdminOrderFulfillment(ctx, sqlcgen.UpdateAdminOrderFulfillmentParams{
		Status:          nextStatus,
		TrackingCarrier: carrier,
		TrackingNumber:  trackingNum,
		ID:              curr.ID,
	})
	if err != nil {
		return OrderDetail{}, fmt.Errorf("update order fulfillment %d: %w", curr.ID, err)
	}

	if nextStatus != curr.Status {
		var commissionStatus string
		switch nextStatus {
		case order.StatusPaid:
			commissionStatus = "available"
		case order.StatusCancelled, order.StatusRefunded:
			commissionStatus = "cancelled"
		}
		if commissionStatus != "" {
			if err := qtx.UpdateCommissionsStatusByOrder(ctx, sqlcgen.UpdateCommissionsStatusByOrderParams{
				OrderID: curr.ID,
				Status:  commissionStatus,
			}); err != nil {
				return OrderDetail{}, fmt.Errorf("update commissions for order %d: %w", curr.ID, err)
			}
		}
	}

	items, err := qtx.ListOrderItemsByOrderID(ctx, updatedOrder.ID)
	if err != nil {
		return OrderDetail{}, fmt.Errorf("list updated order items %d: %w", updatedOrder.ID, err)
	}

	meta := map[string]string{
		"order_number": curr.OrderNumber,
		"prev_status":  curr.Status,
		"next_status":  nextStatus,
		"carrier":      carrier,
		"tracking":     trackingNum,
	}
	if in.ReceivedAt != nil && nextStatus != curr.Status {
		meta["received_at"] = in.ReceivedAt.UTC().Format(time.RFC3339Nano)
	}
	if note := strings.TrimSpace(in.Note); note != "" {
		meta["note"] = note
	}

	if err := recordAudit(
		ctx,
		qtx,
		"order.updated",
		"order",
		curr.OrderNumber,
		fmt.Sprintf("Order %s %s -> %s", curr.OrderNumber, curr.Status, nextStatus),
		meta,
	); err != nil {
		return OrderDetail{}, err
	}

	detail, err := fulfillmentDetail(ctx, qtx, updatedOrder, items)
	if err != nil {
		return OrderDetail{}, err
	}
	if err := tx.Commit(ctx); err != nil {
		return OrderDetail{}, fmt.Errorf("commit update order tx: %w", err)
	}

	if s.hub != nil {
		eventType := "order.updated"
		switch {
		case nextStatus != curr.Status && nextStatus == order.StatusPaid:
			eventType = "order.paid"
		case nextStatus != curr.Status && nextStatus == order.StatusCancelled:
			eventType = "order.cancelled"
		}
		s.hub.Publish(events.OrderEvent{
			Type:            eventType,
			OrderNumber:     updatedOrder.OrderNumber,
			Status:          updatedOrder.Status,
			TotalMinor:      updatedOrder.TotalMinor,
			DisplayCurrency: strings.TrimSpace(updatedOrder.DisplayCurrency),
			PaymentProvider: updatedOrder.PaymentProvider,
		})
	}

	return detail, nil
}

func buildStatusCounts(counts map[string]int64) []OrderStatusCount {
	out := make([]OrderStatusCount, 0, len(allOrderStatuses))
	for _, st := range allOrderStatuses {
		var c int64
		if counts != nil {
			c = counts[st]
		}
		out = append(out, OrderStatusCount{
			Status: st,
			Count:  c,
		})
	}
	return out
}
