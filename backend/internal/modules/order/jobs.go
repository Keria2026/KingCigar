package order

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/riverqueue/river"

	"github.com/king-cigar/backend/internal/sqlcgen"
)

// TimeoutScheduler enqueues a transactional delayed expiration task for unpaid orders.
type TimeoutScheduler interface {
	ScheduleOrderExpiration(ctx context.Context, tx pgx.Tx, orderID int64, orderNumber string, expiresAt time.Time) error
}

// CancelExpiredOrderArgs defines the River job payload for releasing expired unpaid orders.
type CancelExpiredOrderArgs struct {
	OrderID     int64  `json:"order_id"`
	OrderNumber string `json:"order_number"`
}

// Kind identifies this job kind inside River.
func (CancelExpiredOrderArgs) Kind() string {
	return "order.cancel_expired"
}

// RiverTimeoutScheduler inserts order expiration jobs inside the caller's PostgreSQL transaction.
type RiverTimeoutScheduler struct {
	client *river.Client[pgx.Tx]
}

// NewRiverTimeoutScheduler wraps a *river.Client[pgx.Tx] as a TimeoutScheduler.
func NewRiverTimeoutScheduler(client *river.Client[pgx.Tx]) *RiverTimeoutScheduler {
	return &RiverTimeoutScheduler{client: client}
}

// ScheduleOrderExpiration enqueues CancelExpiredOrderArgs atomically in the provided transaction.
func (s *RiverTimeoutScheduler) ScheduleOrderExpiration(
	ctx context.Context,
	tx pgx.Tx,
	orderID int64,
	orderNumber string,
	expiresAt time.Time,
) error {
	if s.client == nil {
		return nil
	}
	_, err := s.client.InsertTx(ctx, tx, CancelExpiredOrderArgs{
		OrderID:     orderID,
		OrderNumber: orderNumber,
	}, &river.InsertOpts{
		ScheduledAt: expiresAt,
	})
	if err != nil {
		return fmt.Errorf("insert expiration job: %w", err)
	}
	return nil
}

// CancelExpiredOrderWorker cancels unpaid orders when their reservation window expires and returns stock.
type CancelExpiredOrderWorker struct {
	river.WorkerDefaults[CancelExpiredOrderArgs]
	pool *pgxpool.Pool
	log  *slog.Logger
}

// NewCancelExpiredOrderWorker constructs a worker bound to the PostgreSQL pool.
func NewCancelExpiredOrderWorker(pool *pgxpool.Pool, log *slog.Logger) *CancelExpiredOrderWorker {
	return &CancelExpiredOrderWorker{
		pool: pool,
		log:  log,
	}
}

// Work executes the delayed order expiration task under River worker supervision.
func (w *CancelExpiredOrderWorker) Work(ctx context.Context, job *river.Job[CancelExpiredOrderArgs]) error {
	cancelled, remaining, err := w.cancel(ctx, job.Args.OrderNumber)
	if remaining > 0 {
		return river.JobSnooze(remaining)
	}
	if err != nil {
		return err
	}
	if cancelled && w.log != nil {
		w.log.InfoContext(ctx, "cancelled expired pending order and restored stock",
			slog.String("module", "order"),
			slog.String("order_number", job.Args.OrderNumber),
		)
	}
	return nil
}

// CancelIfExpired atomically cancels an order if still pending_payment and restores reserved SKU stock.
func (w *CancelExpiredOrderWorker) CancelIfExpired(ctx context.Context, orderNumber string) (bool, error) {
	cancelled, _, err := w.cancel(ctx, orderNumber)
	return cancelled, err
}

func (w *CancelExpiredOrderWorker) cancel(ctx context.Context, orderNumber string) (bool, time.Duration, error) {
	tx, err := w.pool.Begin(ctx)
	if err != nil {
		return false, 0, fmt.Errorf("begin expiration tx: %w", err)
	}
	defer func() {
		_ = tx.Rollback(ctx)
	}()

	qtx := sqlcgen.New(tx)
	ord, err := qtx.GetOrderByNumberForUpdate(ctx, orderNumber)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return false, 0, nil
		}
		return false, 0, fmt.Errorf("lock order %s: %w", orderNumber, err)
	}

	if ord.Status != StatusPendingPayment {
		return false, 0, nil
	}
	if remaining := time.Until(ord.ExpiresAt); remaining > 0 {
		return false, remaining, nil
	}
	if err := ValidateTransition(ord.Status, StatusCancelled); err != nil {
		return false, 0, err
	}

	if err := ReleaseReservation(ctx, qtx, ord.ID, orderNumber, "river-worker", "Unpaid order expired after 30m reservation window"); err != nil {
		return false, 0, err
	}

	if err := qtx.RecordReservationExpiry(ctx, ord.ID); err != nil {
		return false, 0, fmt.Errorf("record automatic release: %w", err)
	}

	if err := qtx.UpdateOrderStatus(ctx, sqlcgen.UpdateOrderStatusParams{
		Status: StatusCancelled,
		ID:     ord.ID,
	}); err != nil {
		return false, 0, fmt.Errorf("update order status %d: %w", ord.ID, err)
	}

	if err := qtx.UpdateCommissionsStatusByOrder(ctx, sqlcgen.UpdateCommissionsStatusByOrderParams{
		OrderID: ord.ID,
		Status:  "cancelled",
	}); err != nil {
		return false, 0, fmt.Errorf("cancel expired order commissions %d: %w", ord.ID, err)
	}

	if err := tx.Commit(ctx); err != nil {
		return false, 0, fmt.Errorf("commit expiration tx: %w", err)
	}
	return true, 0, nil
}
