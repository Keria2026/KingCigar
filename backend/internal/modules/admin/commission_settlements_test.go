package admin

import (
	"context"
	"errors"
	"os"
	"testing"

	"github.com/google/uuid"
	"github.com/king-cigar/backend/internal/platform/db"
	"github.com/king-cigar/backend/internal/sqlcgen"
)

// Exercise real row locks, FIFO allocation, retries, date boundaries and coexistence with single-row settlement.
func TestPartialCommissionSettlement(t *testing.T) {
	dsn := os.Getenv("DATABASE_URL")
	if dsn == "" {
		t.Skip("requires PostgreSQL")
	}
	ctx := t.Context()
	pool, err := db.NewPool(ctx, dsn)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	key := uuid.NewString()
	tx, err := pool.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = tx.Rollback(ctx) }()
	var id int64
	err = tx.QueryRow(ctx, `INSERT INTO agents(agent_code,email,password_hash,display_name,level) VALUES (upper(substr($1::text,1,8)),$1||'@example.test','none','payout fixture',1) RETURNING id`, key).Scan(&id)
	if err != nil {
		t.Fatal(err)
	}
	_, err = tx.Exec(ctx, `INSERT INTO orders(order_number,idempotency_key,status,customer_email,customer_name,shipping_country,shipping_state,shipping_city,shipping_address_line1,shipping_postal_code,display_currency,exchange_rate_ppm,subtotal_minor,shipping_minor,total_minor,payment_provider,payment_session_url,expires_at,cny_exchange_rate_ppm,agent_id)
 SELECT $1||n,$1||n,'paid','fixture@example.test','Test','CN','','','','','CNY',1000000,100000,0,100000,'test','',now(),1000000,$2 FROM generate_series(1,4) n`, key, id)
	if err != nil {
		t.Fatal(err)
	}
	_, err = tx.Exec(ctx, `INSERT INTO agent_commissions(order_id,order_number,beneficiary_agent_id,commission_type,rate_bps,base_amount_chf_cents,commission_chf_cents,commission_cny_minor,status,available_at)
 SELECT id,order_number,$1,'direct',1000,100000,50000,50000,CASE WHEN right(order_number,1)='4' THEN 'pending' ELSE 'available' END,
 CASE right(order_number,1) WHEN '1' THEN '2020-01-01 15:59Z'::timestamptz WHEN '2' THEN '2020-01-01 16:00Z'::timestamptz WHEN '3' THEN '2020-02-01 01:00Z'::timestamptz END FROM orders WHERE agent_id=$1`, id)
	if err != nil {
		t.Fatal(err)
	}
	if err := tx.Commit(ctx); err != nil {
		t.Fatal(err)
	}
	defer func() {
		c := context.Background()
		for _, stmt := range []string{
			"DELETE FROM audit_logs WHERE entity_type='commission_settlement' AND entity_id IN (SELECT id::text FROM commission_settlements WHERE agent_id=$1)",
			"DELETE FROM audit_logs WHERE entity_type='agent_commission' AND entity_id IN (SELECT id::text FROM agent_commissions WHERE beneficiary_agent_id=$1)",
			"DELETE FROM commission_settlement_items WHERE settlement_id IN (SELECT id FROM commission_settlements WHERE agent_id=$1)",
			"DELETE FROM commission_settlements WHERE agent_id=$1", "DELETE FROM orders WHERE agent_id=$1", "DELETE FROM agents WHERE id=$1",
		} {
			if _, err := pool.Exec(c, stmt, id); err != nil {
				t.Errorf("clean fixture: %v", err)
				break
			}
		}
	}()
	svc := NewService(pool, nil, "test")
	period := &statementInput{ID: id, Start: "2020-01-01", End: "2020-01-31"}
	summary := func() CommissionStatement {
		t.Helper()
		s, err := svc.commissionStatement(ctx, period)
		if err != nil {
			t.Fatal(err)
		}
		return s
	}
	if s := summary(); s.Outstanding != 150000 || s.PeriodBalance != 100000 || s.Oldest != "2020-01-01" {
		t.Fatalf("opening: %+v", s)
	}
	pay := CommissionPayment{StartDay: period.Start, EndDay: period.End, PaidDay: "2020-02-01", AmountMinor: 60000, ExpectedBalance: 100000, RequestKey: uuid.New()}
	type result struct {
		id  int64
		err error
	}
	done := make(chan result, 2)
	for range 2 {
		go func() { batch, err := svc.recordCommissionPayment(ctx, id, pay); done <- result{batch, err} }()
	}
	first, second := <-done, <-done
	if first.err != nil || second.err != nil || first.id != second.id || first.id <= 0 {
		t.Fatalf("concurrent retry: %+v %+v", first, second)
	}
	if s := summary(); s.PeriodBalance != 40000 || s.Outstanding != 90000 || s.Oldest != "2020-01-02" || len(s.History) != 1 || s.History[0].Entries != 2 || s.History[0].PaidDay != pay.PaidDay {
		t.Fatalf("partial settlement: %+v", s)
	}
	stats, err := sqlcgen.New(pool).GetAgentOverviewStats(ctx, &id)
	if err != nil || stats.AvailableCommissionCnyMinor != 90000 || stats.SettledCommissionCnyMinor != 60000 {
		t.Fatalf("partner balance: %+v %v", stats, err)
	}
	pay.RequestKey = uuid.New()
	if _, err := svc.recordCommissionPayment(ctx, id, pay); !errors.Is(err, ErrConflict) {
		t.Fatalf("stale balance: %v", err)
	}
	pay.ExpectedBalance = 40000
	pay.AmountMinor = 40001
	if _, err := svc.recordCommissionPayment(ctx, id, pay); !errors.Is(err, ErrConflict) {
		t.Fatalf("overpayment: %v", err)
	}
	pay.AmountMinor = 40000
	pay.PaidDay = "2020-02-02"
	if _, err := svc.recordCommissionPayment(ctx, id, pay); err != nil {
		t.Fatal(err)
	}
	var singleID int64
	if err := pool.QueryRow(ctx, "SELECT id FROM agent_commissions WHERE beneficiary_agent_id=$1 AND status='available'", id).Scan(&singleID); err != nil {
		t.Fatal(err)
	}
	if _, err := svc.SettleCommission(ctx, singleID); err != nil {
		t.Fatal(err)
	}
	if s := summary(); s.Oldest != "" || s.Outstanding != 0 || len(s.History) != 3 {
		t.Fatalf("final settlement: %+v", s)
	}
}
