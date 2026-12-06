package admin

import (
	"context"
	"errors"
	"fmt"
	"math"

	"github.com/jackc/pgx/v5"

	"github.com/king-cigar/backend/internal/sqlcgen"
)

const storefrontWarehouse = "GENEVA_BONDED"

// WarehouseBalance exposes current sellable SKU stock at a warehouse.
type WarehouseBalance struct {
	SKUID        int64  `json:"sku_id"`
	SKUCode      string `json:"sku_code"`
	LocationCode string `json:"location_code"`
	Quantity     int32  `json:"quantity"`
}

// warehouseChange reconciles stock and writes the ledger. Callers hold the product SKU row lock.
func warehouseChange(ctx context.Context, q *sqlcgen.Queries, sku sqlcgen.ProductSku, movement sqlcgen.InsertInventoryMovementParams, counted *int32) (int32, int32, error) {
	location, err := q.GetActiveInventoryLocation(ctx, movement.LocationCode)
	if errors.Is(err, pgx.ErrNoRows) {
		return 0, 0, fmt.Errorf("%w: warehouse is unknown or inactive", ErrInvalidInput)
	}
	if err != nil {
		return 0, 0, err
	}
	current := sku.AvailableStock
	if location != storefrontWarehouse {
		current, err = q.GetWarehouseSKUQuantity(ctx, sqlcgen.GetWarehouseSKUQuantityParams{SkuID: sku.ID, LocationCode: location})
		if err != nil {
			return 0, 0, err
		}
	}
	total := int64(current) + int64(movement.DeltaQty)
	if counted != nil {
		total = int64(*counted)
	}
	if total < 0 || total > math.MaxInt32 {
		return 0, 0, fmt.Errorf("%w: warehouse stock would be outside the allowed range", ErrConflict)
	}
	next := int32(total)
	if location == storefrontWarehouse {
		_, err = q.SetAdminSKUStock(ctx, sqlcgen.SetAdminSKUStockParams{ID: sku.ID, Quantity: next})
	} else {
		err = q.SetWarehouseSKUQuantity(ctx, sqlcgen.SetWarehouseSKUQuantityParams{SkuID: sku.ID, LocationCode: location, Quantity: next})
	}
	if err != nil {
		return 0, 0, err
	}
	movement.LocationCode = location
	movement.SkuID = sku.ID
	movement.DeltaQty = next - current
	movement.StockAfter = next
	if err := q.InsertInventoryMovement(ctx, movement); err != nil {
		return 0, 0, err
	}
	return next, movement.DeltaQty, nil
}
