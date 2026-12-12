package main

import (
	"context"
	"testing"
	"time"

	"github.com/king-cigar/backend/internal/testutil"
)

func TestWorkerElectionAndShutdown(t *testing.T) {
	pool := testutil.MigratedPool(t)
	t.Setenv("DATABASE_URL", "")
	if err := run(t.Context()); err == nil {
		t.Fatal("started without a database")
	}
	t.Setenv("DATABASE_URL", pool.Config().ConnString())
	t.Setenv("APP_ENV", "development")
	ctx, cancel := context.WithTimeout(t.Context(), 20*time.Second)
	defer cancel()
	done := make(chan error, 1)
	go func() { done <- run(ctx) }()
	for {
		select {
		case err := <-done:
			t.Fatalf("worker stopped before election: %v", err)
		case <-ctx.Done():
			t.Fatal(ctx.Err())
		case <-time.After(50 * time.Millisecond):
			var elected bool
			if err := pool.QueryRow(ctx, "SELECT EXISTS (SELECT FROM river_leader)").Scan(&elected); err != nil || !elected {
				continue
			}
			cancel()
			if err := <-done; err != nil {
				t.Fatal(err)
			}
			return
		}
	}
}
