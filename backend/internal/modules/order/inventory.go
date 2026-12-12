package order

import (
	"cmp"
	"errors"

	"context"
	"fmt"
	"slices"

	"github.com/jackc/pgx/v5"

	"github.com/king-cigar/backend/internal/sqlcgen"
)

// ReleaseReservation restores stock and the coupon while the cancelling transaction holds the pending order lock.
func ReleaseReservation(ctx context.Context, qtx *sqlcgen.Queries, orderID int64, orderNumber, actor, reason string) error {
	if err := restoreOrderStock(ctx, qtx, orderID, sqlcgen.InsertInventoryMovementParams{
		MovementType: "order_released", ReferenceCode: orderNumber, Actor: actor, Reason: reason,
	}); err != nil {
		return err
	}
	if err := qtx.ReleasePendingOrderDiscount(ctx, orderID); err != nil {
		return fmt.Errorf("release order discount %d: %w", orderID, err)
	}
	return nil
}

// RestockReturn returns every unit of a completed return to its warehouse once, under the order and return locks.
func RestockReturn(ctx context.Context, qtx *sqlcgen.Queries, orderID int64, returnNumber, actor string) error {
	return restoreOrderStock(ctx, qtx, orderID, sqlcgen.InsertInventoryMovementParams{
		MovementType: "return_restock", ReferenceCode: returnNumber, Actor: actor,
		Reason: "Restocked from completed RMA " + returnNumber,
	})
}

// ReserveOrderAgain deducts the frozen order quantities for a replacement
// shipment or a verified transfer after automatic stock release.
func ReserveOrderAgain(ctx context.Context, qtx *sqlcgen.Queries, orderID int64, reference, actor string, replacement bool) error {
	rows, err := qtx.ListOrderItemsByOrderID(ctx, orderID)
	if err != nil {
		return fmt.Errorf("lookup order quantities: %w", err)
	}
	if len(rows) == 0 {
		return ErrInsufficientStock
	}
	slices.SortFunc(rows, func(a, b sqlcgen.OrderItem) int { return cmp.Compare(a.SkuID, b.SkuID) })
	move := sqlcgen.InsertInventoryMovementParams{MovementType: "order_reserved", LocationCode: "GENEVA_BONDED", Actor: actor, ReferenceCode: reference, Reason: "Late payment verified after reservation release"}
	if replacement {
		move.MovementType = "exchange_dispatched"
		move.Reason = "Replacement shipment for " + reference
	}
	for _, item := range rows {
		stock, err := qtx.DeductSKUStock(ctx, sqlcgen.DeductSKUStockParams{SkuID: item.SkuID, Qty: item.TotalUnits})
		if errors.Is(err, pgx.ErrNoRows) {
			return fmt.Errorf("%w: sku %d", ErrInsufficientStock, item.SkuID)
		}
		if err != nil {
			return fmt.Errorf("reserve additional stock: %w", err)
		}
		move.SkuID, move.DeltaQty, move.StockAfter = item.SkuID, -item.TotalUnits, stock
		if err := qtx.InsertInventoryMovement(ctx, move); err != nil {
			return fmt.Errorf("record reservation: %w", err)
		}
	}
	return nil
}

func restoreOrderStock(ctx context.Context, qtx *sqlcgen.Queries, orderID int64, movement sqlcgen.InsertInventoryMovementParams) error {
	movement.LocationCode = "GENEVA_BONDED"
	items, err := qtx.ListOrderItemsByOrderID(ctx, orderID)
	if err != nil {
		return fmt.Errorf("list order items %d: %w", orderID, err)
	}

	// Match checkout's lock order, even for the same SKUs in different carts.
	slices.SortFunc(items, func(a, b sqlcgen.OrderItem) int { return cmp.Compare(a.SkuID, b.SkuID) })
	for _, item := range items {
		afterStock, restErr := qtx.RestoreSKUStockReturning(ctx, sqlcgen.RestoreSKUStockReturningParams{
			Qty:   item.TotalUnits,
			SkuID: item.SkuID,
		})
		if restErr != nil {
			return fmt.Errorf("restore stock for sku %d: %w", item.SkuID, restErr)
		}
		movement.SkuID = item.SkuID
		movement.DeltaQty = item.TotalUnits
		movement.StockAfter = afterStock
		if err := qtx.InsertInventoryMovement(ctx, movement); err != nil {
			return fmt.Errorf("record inventory movement for sku %d: %w", item.SkuID, err)
		}
	}
	return nil
}
