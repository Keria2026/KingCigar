package admin_test

import (
	"os"
	"testing"

	"github.com/king-cigar/backend/internal/modules/admin"
	"github.com/king-cigar/backend/internal/platform/db"
)

const defaultTestDatabaseURL = "postgres://king_cigar:king_cigar_dev@localhost:15432/king_cigar?sslmode=disable"

func TestAdminOverviewAndListSKUs(t *testing.T) {
	dsn := os.Getenv("DATABASE_URL")
	if dsn == "" {
		dsn = defaultTestDatabaseURL
	}

	pool, err := db.NewPool(t.Context(), dsn)
	if err != nil {
		if os.Getenv("DATABASE_URL") == "" {
			t.Skipf("skipping admin integration test (postgres unreachable): %v", err)
		}
		t.Fatalf("connect test postgres: %v", err)
	}
	t.Cleanup(pool.Close)

	svc := admin.NewService(pool, nil, "test_secret")

	overview, err := svc.GetOverview(t.Context(), "zh")
	if err != nil {
		t.Fatalf("GetOverview error: %v", err)
	}
	if overview.Stats.TotalProducts < 17 || overview.Stats.ActiveSKUs < 25 {
		t.Fatalf("unexpected seeded stats: %+v", overview.Stats)
	}

	skus, err := svc.ListSKUs(t.Context(), "zh", "COH", 0, "active", "all")
	if err != nil {
		t.Fatalf("ListSKUs error: %v", err)
	}
	if len(skus) < 2 {
		t.Fatalf("expected Cohiba SKUs, got %d", len(skus))
	}

	channels, err := svc.ListPaymentChannels(t.Context())
	if err != nil {
		t.Fatalf("ListPaymentChannels error: %v", err)
	}
	if len(channels) < 4 {
		t.Fatalf("expected at least 4 payment channels, got %d", len(channels))
	}
}
