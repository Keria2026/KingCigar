package order_test

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"strings"
	"sync"
	"testing"

	"github.com/king-cigar/backend/internal/testutil"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/riverqueue/river"
	"github.com/riverqueue/river/riverdriver/riverpgxv5"

	"github.com/king-cigar/backend/internal/modules/order"
	"github.com/king-cigar/backend/internal/modules/payment"
	"github.com/king-cigar/backend/internal/platform/db"
	"github.com/king-cigar/backend/internal/platform/riverqueue"
)

const defaultTestDatabaseURL = "postgres://king_cigar:king_cigar_dev@localhost:15432/king_cigar?sslmode=disable"

func TestStateMachineTransitions(t *testing.T) {
	t.Parallel()

	tests := []struct {
		from    string
		to      string
		allowed bool
	}{
		{from: order.StatusPendingPayment, to: order.StatusPaid, allowed: true},
		{from: order.StatusPendingPayment, to: order.StatusCancelled, allowed: true},
		{from: order.StatusPendingPayment, to: order.StatusShipped, allowed: false},
		{from: order.StatusPaid, to: order.StatusProcessing, allowed: true},
		{from: order.StatusPaid, to: order.StatusRefunded, allowed: true},
		{from: order.StatusCancelled, to: order.StatusPaid, allowed: false},
		{from: order.StatusDelivered, to: order.StatusCancelled, allowed: false},
	}

	for _, tc := range tests {
		name := fmt.Sprintf("%s_to_%s", tc.from, tc.to)
		t.Run(name, func(t *testing.T) {
			t.Parallel()
			err := order.ValidateTransition(tc.from, tc.to)
			if tc.allowed && err != nil {
				t.Fatalf("ValidateTransition(%s, %s) unexpected error: %v", tc.from, tc.to, err)
			}
			if !tc.allowed && !errors.Is(err, order.ErrInvalidOrderState) {
				t.Fatalf("ValidateTransition(%s, %s) error = %v, want ErrInvalidOrderState", tc.from, tc.to, err)
			}
		})
	}
}

func openIntegrationPool(t *testing.T) *pgxpool.Pool {
	t.Helper()

	dsn := os.Getenv("DATABASE_URL")
	if dsn == "" {
		dsn = defaultTestDatabaseURL
	}

	pool, err := db.NewPool(t.Context(), dsn)
	if err != nil {
		if os.Getenv("DATABASE_URL") == "" {
			t.Skipf("skipping integration test (postgres unreachable): %v", err)
		}
		t.Fatalf("connect test postgres: %v", err)
	}
	t.Cleanup(pool.Close)

	if err := riverqueue.EnsureSchema(t.Context(), pool); err != nil {
		t.Fatalf("ensure river schema: %v", err)
	}
	return pool
}

func TestOrderPostgresConcurrencyIdempotencyAndTimeout(t *testing.T) {
	pool := openIntegrationPool(t)

	riverClient, err := river.NewClient(riverpgxv5.New(pool), &river.Config{})
	if err != nil {
		t.Fatalf("create insert-only river client: %v", err)
	}

	payProvider := payment.NewHostedDemoProvider("test_webhook_secret")
	scheduler := order.NewRiverTimeoutScheduler(riverClient)
	svc := order.NewService(pool, payment.NewStaticResolver(payProvider), scheduler, "zh", "HKD", true, nil)
	worker := order.NewCancelExpiredOrderWorker(pool, nil)

	ctx := t.Context()
	productID := testutil.NewListing(t, pool)
	skuCode := "TEST_SKU_" + strings.ToUpper(strings.ReplaceAll(uuid.NewString()[:8], "-", ""))
	var testSKUID int64
	err = pool.QueryRow(ctx, `
		INSERT INTO product_skus (
			product_id, sku_code, sticks_count,
			packaging_label_zh, packaging_label_en,
			base_price_hkd_minor, compare_at_hkd_minor, available_stock, is_active
		) VALUES ($1, $2, 10, '测试 10 支装', 'Test Box of 10', 25000, 30000, 1, TRUE)
		RETURNING id
	`, productID, skuCode).Scan(&testSKUID)
	if err != nil {
		t.Fatalf("insert test sku: %v", err)
	}
	t.Cleanup(func() {
		_, _ = pool.Exec(context.Background(), "DELETE FROM orders WHERE id IN (SELECT order_id FROM order_items WHERE sku_id = $1)", testSKUID)
		_, _ = pool.Exec(context.Background(), "DELETE FROM product_skus WHERE id = $1", testSKUID)
	})

	quoted, qerr := svc.QuoteCart(ctx, "zh", "HKD", "", []order.CartItemInput{{SKUID: testSKUID, BundleQty: 1, Quantity: 1}})
	if qerr != nil {
		t.Fatal(qerr)
	}
	const callers = 5
	var wg sync.WaitGroup
	results := make([]order.Detail, 0, callers)
	errs := make([]error, 0, callers)
	var mu sync.Mutex

	for i := range callers {
		wg.Add(1)
		go func(idx int) {
			defer wg.Done()
			detail, createErr := svc.CreateOrder(ctx, fmt.Sprintf("idem-race-%s-%d", uuid.NewString(), idx), order.CreateOrderInput{
				QuoteVersion:       quoted.QuoteVersion,
				Locale:             "zh",
				Currency:           "HKD",
				CustomerEmail:      fmt.Sprintf("buyer%d@example.com", idx),
				CustomerName:       "陈先生",
				CustomerPhone:      "+8613800138000",
				Country:            "CN",
				State:              "上海市",
				City:               "上海市",
				AddressLine1:       "静安区南京西路1000号",
				PostalCode:         "200040",
				ShippingPreference: "split_parcel",
				Items:              []order.CartItemInput{{SKUID: testSKUID, BundleQty: 1, Quantity: 1}},
			})
			mu.Lock()
			if createErr != nil {
				errs = append(errs, createErr)
			} else {
				results = append(results, detail)
			}
			mu.Unlock()
		}(i)
	}
	wg.Wait()

	if len(results) != 1 || len(errs) != callers-1 {
		t.Fatalf("concurrent creates: successes=%d errs=%d (want 1 success, %d conflicts)", len(results), len(errs), callers-1)
	}
	for _, e := range errs {
		if !errors.Is(e, order.ErrInsufficientStock) {
			t.Fatalf("unexpected concurrent error: %v", e)
		}
	}

	winner := results[0]
	var remaining int
	if err := pool.QueryRow(ctx, "SELECT available_stock FROM product_skus WHERE id = $1", testSKUID).Scan(&remaining); err != nil {
		t.Fatalf("query remaining stock: %v", err)
	}
	if remaining != 0 {
		t.Fatalf("remaining stock = %d, want 0", remaining)
	}

	job := &river.Job[order.CancelExpiredOrderArgs]{Args: order.CancelExpiredOrderArgs{OrderNumber: winner.OrderNumber}}
	var snooze *river.JobSnoozeError
	if jobErr := worker.Work(ctx, job); !errors.As(jobErr, &snooze) {
		t.Fatalf("early job should be deferred: %v", jobErr)
	}
	if jobErr := worker.Work(ctx, &river.Job[order.CancelExpiredOrderArgs]{Args: order.CancelExpiredOrderArgs{OrderNumber: "missing"}}); jobErr != nil {
		t.Fatal(jobErr)
	}
	if early, err := worker.CancelIfExpired(ctx, winner.OrderNumber); err != nil || early {
		t.Fatalf("early job cancelled a live reservation: cancelled=%v err=%v", early, err)
	}
	if _, err := pool.Exec(ctx, "UPDATE orders SET expires_at=NOW()-INTERVAL '1 second' WHERE order_number=$1", winner.OrderNumber); err != nil {
		t.Fatal(err)
	}
	cancelled, err := worker.CancelIfExpired(ctx, winner.OrderNumber)
	if err != nil {
		t.Fatalf("CancelIfExpired error: %v", err)
	}
	if !cancelled {
		t.Fatal("expected expired order to cancel")
	}
	if err := worker.Work(ctx, job); err != nil {
		t.Fatalf("redelivered job failed: %v", err)
	}

	if err := pool.QueryRow(ctx, "SELECT available_stock FROM product_skus WHERE id = $1", testSKUID).Scan(&remaining); err != nil {
		t.Fatalf("query restored stock: %v", err)
	}
	if remaining != 1 {
		t.Fatalf("restored stock = %d, want 1", remaining)
	}

	// Idempotency & Webhook deduplication
	idemKey := "idem-replay-" + uuid.NewString()
	first, err := svc.CreateOrder(ctx, idemKey, order.CreateOrderInput{
		QuoteVersion:       quoted.QuoteVersion,
		Locale:             "zh",
		Currency:           "HKD",
		CustomerEmail:      "idem@example.com",
		CustomerName:       "林先生",
		CustomerPhone:      "+8613900139000",
		Country:            "CN",
		State:              "广东省",
		City:               "深圳市",
		AddressLine1:       "南山区科技园1号",
		PostalCode:         "518000",
		ShippingPreference: "standard_sealed",
		Items:              []order.CartItemInput{{SKUID: testSKUID, BundleQty: 1, Quantity: 1}},
	})
	if err != nil {
		t.Fatalf("create idempotent order: %v", err)
	}
	second, err := svc.CreateOrder(ctx, idemKey, order.CreateOrderInput{
		QuoteVersion:  quoted.QuoteVersion,
		Locale:        "zh",
		Currency:      "HKD",
		CustomerEmail: "idem@example.com",
		CustomerName:  "林先生",
		CustomerPhone: "+8613900139000",
		Country:       "CN",
		State:         "广东省",
		City:          "深圳市",
		AddressLine1:  "南山区科技园1号",
		PostalCode:    "518000",
		Items:         []order.CartItemInput{{SKUID: testSKUID, BundleQty: 1, Quantity: 1}},
	})
	if err != nil || second.OrderNumber != first.OrderNumber {
		t.Fatalf("idempotent replay mismatch: err=%v first=%s second=%s", err, first.OrderNumber, second.OrderNumber)
	}

	whBytes, _ := json.Marshal(map[string]string{
		"event_id":     "ev_" + uuid.NewString(),
		"order_number": first.OrderNumber,
		"event_type":   "payment.succeeded",
	})
	whSig := payProvider.SignPayload(whBytes)
	dup1, err := svc.HandlePaymentWebhook(ctx, "hosted_demo", whSig, whBytes)
	if err != nil || dup1 {
		t.Fatalf("first webhook failed: dup=%v err=%v", dup1, err)
	}
	dup2, err := svc.HandlePaymentWebhook(ctx, "hosted_demo", whSig, whBytes)
	if err != nil || !dup2 {
		t.Fatalf("duplicate webhook check failed: dup=%v err=%v", dup2, err)
	}
	t.Cleanup(func() {
		_, _ = pool.Exec(context.Background(), "DELETE FROM payment_webhook_events WHERE order_number = $1", first.OrderNumber)
	})

	fetched, err := svc.GetOrder(ctx, first.OrderNumber, "idem@example.com")
	if err != nil || fetched.Status != order.StatusPaid {
		t.Fatalf("expected paid order, got status=%s err=%v", fetched.Status, err)
	}

	// IDOR check: mismatched email must return ErrNotFound
	if _, err := svc.GetOrder(ctx, first.OrderNumber, "attacker@example.com"); !errors.Is(err, order.ErrNotFound) {
		t.Fatalf("expected ErrNotFound for mismatched email, got %v", err)
	}
}
