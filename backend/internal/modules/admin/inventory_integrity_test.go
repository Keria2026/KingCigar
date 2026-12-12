package admin_test

import (
	"errors"
	"sync"
	"testing"

	"github.com/google/uuid"

	"github.com/king-cigar/backend/internal/modules/admin"
	"github.com/king-cigar/backend/internal/platform/auth"
	"github.com/king-cigar/backend/internal/testutil"
)

func TestInventoryDeliveryAndAudit(t *testing.T) {
	pool := testutil.MigratedPool(t)
	service := admin.NewService(pool, nil, "test")
	const actor = "warehouse@example.test"
	ctx := auth.WithClaims(t.Context(), auth.Claims{Email: actor})
	var id int64
	var stock int32
	if err := pool.QueryRow(ctx, "SELECT id,available_stock FROM product_skus ORDER BY id LIMIT 1").Scan(&id, &stock); err != nil {
		t.Fatal(err)
	}
	delta := int32(3)
	input := admin.AdjustStockInput{RequestKey: uuid.New(), Delta: &delta, Reason: "Receipt test"}
	var group sync.WaitGroup
	for range 12 {
		group.Go(func() {
			item, err := service.AdjustSKUStock(ctx, id, "zh", input)
			if err != nil || item.AvailableStock != stock+3 {
				t.Errorf("adjustment stock %d: %v", item.AvailableStock, err)
			}
		})
	}
	group.Wait()
	item, err := service.AdjustSKUStock(ctx, id, "zh", input)
	if err != nil {
		t.Fatal(err)
	}
	count := stock + 2
	edit := admin.UpdateSKUInput{ExpectedUpdatedAt: item.UpdatedAt, AvailableStock: &count}
	if _, err := service.UpdateSKU(ctx, id, "zh", edit); err != nil {
		t.Fatal(err)
	}
	if _, err := service.UpdateSKU(ctx, id, "zh", edit); !errors.Is(err, admin.ErrConflict) {
		t.Fatalf("stale edit: %v", err)
	}
	var rows, net int
	if err := pool.QueryRow(ctx, "SELECT count(*),COALESCE(sum(delta_qty),0) FROM inventory_movements WHERE sku_id=$1 AND actor=$2 AND movement_type='manual_adjust'", id, actor).Scan(&rows, &net); err != nil || rows != 2 || net != 2 {
		t.Fatalf("movements %d net %d: %v", rows, net, err)
	}
	if _, err := service.AdjustSKUStock(auth.WithClaims(ctx, auth.Claims{Email: "other@example.test"}), id, "zh", input); !errors.Is(err, admin.ErrConflict) {
		t.Fatalf("another operator reused key: %v", err)
	}
}
