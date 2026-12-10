package account

import (
	"errors"
	"fmt"
	"os"
	"regexp"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/king-cigar/backend/internal/platform/auth"
	"github.com/king-cigar/backend/internal/platform/db"
	"github.com/king-cigar/backend/internal/sqlcgen"
)

const defaultVerificationTestDatabaseURL = "postgres://king_cigar:king_cigar_dev@localhost:15432/king_cigar?sslmode=disable"

func newVerificationTestService(t *testing.T) (*Service, *pgxpool.Pool, string) {
	t.Helper()
	dsn := os.Getenv("DATABASE_URL")
	if dsn == "" {
		dsn = defaultVerificationTestDatabaseURL
	}
	pool, err := db.NewPool(t.Context(), dsn)
	if err != nil {
		if os.Getenv("DATABASE_URL") == "" {
			t.Skipf("skipping verification integration test (postgres unreachable): %v", err)
		}
		t.Fatalf("connect test postgres: %v", err)
	}
	t.Cleanup(pool.Close)

	email := fmt.Sprintf("verify-%d@example.test", time.Now().UnixNano())
	t.Cleanup(func() {
		_, _ = pool.Exec(t.Context(), "DELETE FROM customer_email_verifications WHERE email = $1", email)
	})
	return NewService(pool, auth.NewManager("test_secret")), pool, email
}

func TestGenerateVerificationCodeFormat(t *testing.T) {
	pattern := regexp.MustCompile(`^[0-9]{6}$`)
	for range 200 {
		code, err := generateVerificationCode()
		if err != nil {
			t.Fatalf("generateVerificationCode() error: %v", err)
		}
		if !pattern.MatchString(code) {
			t.Fatalf("generateVerificationCode() = %q, want six digits", code)
		}
	}
}

func TestVerificationCodeLifecycle(t *testing.T) {
	svc, pool, email := newVerificationTestService(t)
	ctx := t.Context()

	first, err := svc.issueVerificationCode(ctx, email)
	if err != nil {
		t.Fatalf("first issue: %v", err)
	}
	if _, err := svc.issueVerificationCode(ctx, email); !errors.Is(err, ErrVerificationRate) {
		t.Fatalf("second issue within a minute = %v, want ErrVerificationRate", err)
	}

	if _, err := pool.Exec(ctx, `UPDATE customer_email_verifications SET last_sent_at = NOW() - INTERVAL '61 seconds' WHERE email = $1`, email); err != nil {
		t.Fatalf("backdate last_sent_at: %v", err)
	}
	second, err := svc.issueVerificationCode(ctx, email)
	if err != nil {
		t.Fatalf("issue after cooldown: %v", err)
	}

	if err := svc.checkVerificationCode(ctx, email, wrongCodeFor(second)); !errors.Is(err, ErrInvalidVerificationCode) {
		t.Fatalf("wrong code = %v, want ErrInvalidVerificationCode", err)
	}
	if first != second {
		if err := svc.checkVerificationCode(ctx, email, first); !errors.Is(err, ErrInvalidVerificationCode) {
			t.Fatalf("superseded code = %v, want ErrInvalidVerificationCode", err)
		}
	}
	if err := svc.checkVerificationCode(ctx, email, second); err != nil {
		t.Fatalf("latest code = %v, want success", err)
	}

	if err := sqlcgen.New(pool).DeleteEmailVerification(ctx, email); err != nil {
		t.Fatalf("consume verification: %v", err)
	}
	if err := svc.checkVerificationCode(ctx, email, second); !errors.Is(err, ErrInvalidVerificationCode) {
		t.Fatalf("reused code = %v, want ErrInvalidVerificationCode", err)
	}
}

func TestVerificationCodeAttemptsAreLimited(t *testing.T) {
	svc, _, email := newVerificationTestService(t)
	ctx := t.Context()

	code, err := svc.issueVerificationCode(ctx, email)
	if err != nil {
		t.Fatalf("issue: %v", err)
	}
	for i := range verificationMaxAttempts {
		if err := svc.checkVerificationCode(ctx, email, wrongCodeFor(code)); !errors.Is(err, ErrInvalidVerificationCode) {
			t.Fatalf("guess %d = %v, want ErrInvalidVerificationCode", i+1, err)
		}
	}
	if err := svc.checkVerificationCode(ctx, email, code); !errors.Is(err, ErrInvalidVerificationCode) {
		t.Fatalf("correct code after exhausting attempts = %v, want ErrInvalidVerificationCode", err)
	}
}

func TestVerificationCodeExpires(t *testing.T) {
	svc, pool, email := newVerificationTestService(t)
	ctx := t.Context()

	code, err := svc.issueVerificationCode(ctx, email)
	if err != nil {
		t.Fatalf("issue: %v", err)
	}
	if _, err := pool.Exec(ctx, `UPDATE customer_email_verifications SET expires_at = NOW() - INTERVAL '1 second' WHERE email = $1`, email); err != nil {
		t.Fatalf("expire code: %v", err)
	}
	if err := svc.checkVerificationCode(ctx, email, code); !errors.Is(err, ErrInvalidVerificationCode) {
		t.Fatalf("expired code = %v, want ErrInvalidVerificationCode", err)
	}
}

func wrongCodeFor(code string) string {
	if code == "000000" {
		return "999999"
	}
	return "000000"
}
