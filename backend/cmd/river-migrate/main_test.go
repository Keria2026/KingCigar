package main

import (
	"testing"

	"github.com/king-cigar/backend/internal/testutil"
)

func TestMigrateIsRepeatable(t *testing.T) {
	pool := testutil.MigratedPool(t)
	t.Setenv("DATABASE_URL", "")
	if run() == nil {
		t.Fatal("missing database accepted")
	}
	t.Setenv("DATABASE_URL", pool.Config().ConnString())
	t.Setenv("APP_ENV", "development")
	for range 2 {
		if err := run(); err != nil {
			t.Fatal(err)
		}
	}
	var jobs int
	if err := pool.QueryRow(t.Context(), "SELECT count(*) FROM river_job").Scan(&jobs); err != nil || jobs != 0 {
		t.Fatalf("expected empty queue after migration: %d %v", jobs, err)
	}
}
