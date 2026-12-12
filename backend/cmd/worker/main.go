// Command worker runs the River background job processor.
package main

import (
	"context"
	"fmt"
	"log/slog"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/riverqueue/river"
	"github.com/riverqueue/river/riverdriver/riverpgxv5"

	"github.com/king-cigar/backend/internal/config"
	"github.com/king-cigar/backend/internal/modules/order"
	"github.com/king-cigar/backend/internal/platform/db"
	"github.com/king-cigar/backend/internal/platform/logger"
	"github.com/king-cigar/backend/internal/platform/riverqueue"
)

func main() {
	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	err := run(ctx)
	stop()
	if err != nil {
		slog.Error("worker terminated with error", slog.Any("err", err))
		os.Exit(1)
	}
}

func run(ctx context.Context) error {
	cfg, err := config.Load()
	if err != nil {
		return err
	}

	log := logger.New(cfg.LogLevel)

	pool, err := db.NewPool(ctx, cfg.DatabaseURL)
	if err != nil {
		return err
	}
	defer pool.Close()

	if err := riverqueue.EnsureSchema(ctx, pool); err != nil {
		return err
	}

	workers := river.NewWorkers()
	river.AddWorker(workers, order.NewCancelExpiredOrderWorker(pool, log))

	riverClient, err := river.NewClient(riverpgxv5.New(pool), &river.Config{
		Logger: log,
		Queues: map[string]river.QueueConfig{
			river.QueueDefault: {MaxWorkers: 10},
		},
		Workers: workers,
	})
	if err != nil {
		return fmt.Errorf("create river client: %w", err)
	}

	if err := riverClient.Start(ctx); err != nil {
		return fmt.Errorf("start river worker: %w", err)
	}
	log.Info("river background worker started", slog.String("env", cfg.AppEnv))

	<-ctx.Done()
	log.Info("shutting down river background worker")

	shutdownCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), 15*time.Second)
	defer cancel()
	return riverClient.Stop(shutdownCtx)
}
