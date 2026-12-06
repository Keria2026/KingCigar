// Command river-migrate applies River PostgreSQL queue schema migrations.
package main

import (
	"context"
	"log/slog"
	"os"

	"github.com/king-cigar/backend/internal/config"
	"github.com/king-cigar/backend/internal/platform/db"
	"github.com/king-cigar/backend/internal/platform/riverqueue"
)

func main() {
	if err := run(); err != nil {
		slog.Error("river migration failed", slog.Any("err", err))
		os.Exit(1)
	}
}

func run() error {
	cfg, err := config.Load()
	if err != nil {
		return err
	}

	ctx := context.Background()
	pool, err := db.NewPool(ctx, cfg.DatabaseURL)
	if err != nil {
		return err
	}
	defer pool.Close()

	return riverqueue.EnsureSchema(ctx, pool)
}
