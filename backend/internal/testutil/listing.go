// Package testutil creates isolated database fixtures for integration tests.
package testutil

import (
	"context"
	"testing"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/king-cigar/backend/internal/sqlcgen"
)

// NewListing creates a localized, active listing without touching seeded inventory.
func NewListing(t *testing.T, pool *pgxpool.Pool) int64 {
	t.Helper()
	q := sqlcgen.New(pool)
	id, err := q.CreateSKUListing(t.Context(), sqlcgen.CreateSKUListingParams{Brand: "COHIBA"})
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _, _ = q.DeleteAdminProduct(context.Background(), id) })
	if err := q.SetSKUListingTitle(t.Context(), sqlcgen.SetSKUListingTitleParams{ProductID: id, Locale: "zh", Title: "测试 SKU"}); err != nil {
		t.Fatal(err)
	}
	if err := q.SetSKUListingAvailability(t.Context(), sqlcgen.SetSKUListingAvailabilityParams{ID: id, Active: true}); err != nil {
		t.Fatal(err)
	}
	return id
}
