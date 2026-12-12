package admin

import (
	"errors"
	"fmt"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/king-cigar/backend/internal/platform/auth"
	"github.com/king-cigar/backend/internal/testutil"
)

func reviewFixture(t *testing.T, orders int) (*Service, int64) {
	t.Helper()
	p := testutil.MigratedPool(t)
	ctx := t.Context()
	var id int64
	if err := p.QueryRow(ctx, "INSERT INTO agents(agent_code,email,password_hash,display_name,level) VALUES ('REFUND','refund@example.test','none','Refund fixture',1) RETURNING id").Scan(&id); err != nil {
		t.Fatal(err)
	}
	if _, err := p.Exec(ctx, `INSERT INTO orders(order_number,idempotency_key,status,customer_email,customer_name,shipping_country,shipping_state,shipping_city,shipping_address_line1,shipping_postal_code,display_currency,exchange_rate_ppm,subtotal_minor,shipping_minor,total_minor,payment_provider,payment_session_url,expires_at,hkd_exchange_rate_ppm,agent_id)
 SELECT 'REVIEW-'||i,'REVIEW-'||i,'paid','buyer@example.test','Test','CN','','','','','HKD',8800000,100000,0,100000,'test','',now(),8800000,$1 FROM generate_series(1,$2::int) i`, id, orders); err != nil {
		t.Fatal(err)
	}
	if _, err := p.Exec(ctx, `INSERT INTO agent_commissions(order_id,order_number,beneficiary_agent_id,commission_type,rate_bps,base_amount_chf_cents,commission_chf_cents,commission_hkd_minor,status,available_at)
 SELECT id,order_number,$1,'direct',1200,100000,12000,12000,'available',now()-interval '2 days'+id*interval '1 second' FROM orders o WHERE o.agent_id=$1 ORDER BY id`, id); err != nil {
		t.Fatal(err)
	}
	return NewService(p, nil, "test"), id
}

func TestCommissionReviewDecisions(t *testing.T) {
	svc, agent := reviewFixture(t, 3)
	ctx := auth.WithClaims(t.Context(), auth.Claims{Email: "reviewer@example.test"})
	today := settlementToday()
	receipt, err := svc.recordCommissionPayment(ctx, agent, CommissionPayment{StartDay: "2000-01-01", EndDay: today, PaidDay: today, AmountMinor: 18000, ExpectedBalance: 36000, RequestKey: uuid.New()})
	if err != nil {
		t.Fatal(err)
	}
	refunded := "refunded"
	refund := func(order string) {
		t.Helper()
		if _, err := svc.UpdateOrder(ctx, order, UpdateOrderInput{Status: &refunded}); err != nil {
			t.Fatal(err)
		}
	}
	refund("REVIEW-1")
	refund("REVIEW-2")
	list := func(open int64, pending int64) map[string]CommissionReview {
		t.Helper()
		entries, err := svc.commissionReviews(ctx, &reviewInput{AgentID: agent})
		if err != nil {
			t.Fatal(err)
		}
		if entries.Body.Summary.Pending != pending || entries.Body.Summary.OpenCount != open || int64(len(entries.Body.Reviews)) != open {
			t.Fatalf("review totals %+v", entries.Body)
		}
		m := map[string]CommissionReview{}
		for _, r := range entries.Body.Reviews {
			m[r.OrderNumber] = r
		}
		return m
	}
	both := list(2, 18000)
	full, partial := both["REVIEW-1"], both["REVIEW-2"]
	if full.Pending != 12000 || partial.Pending != 6000 || partial.Outstanding != 12000 {
		t.Fatal(both)
	}
	check := func(outstanding int64, offset bool) {
		t.Helper()
		s, err := svc.commissionStatement(ctx, &statementInput{ID: agent})
		if err != nil {
			t.Fatal(err)
		}
		if s.Outstanding != outstanding || len(s.History) == 0 {
			t.Fatalf("wrong balance %+v", s)
		}
		orig := s.History[len(s.History)-1]
		if orig.ID != receipt || orig.AmountMinor != 18000 || orig.Entries != 2 || orig.OffsetOrder != "" {
			t.Fatalf("cash receipt changed: %+v", s)
		}
		if offset && (len(s.History) != 2 || s.History[0].OffsetOrder != "REVIEW-2" || s.History[0].AmountMinor != 4000) {
			t.Fatalf("wrong offset %+v", s)
		}
	}
	check(12000, false)
	in := ReviewDecision{AgentID: agent, Decision: "offset", AmountMinor: 4000, ExpectedPending: 6000, ExpectedOutstanding: 12000, Note: "verified reconciliation", RequestKey: uuid.New()}
	fail := func(d ReviewDecision, want error) {
		t.Helper()
		if _, err := svc.resolveCommissionReview(ctx, partial.CommissionID, d); !errors.Is(err, want) {
			t.Fatalf("%+v: %v", d, err)
		}
	}
	bad := in
	bad.AgentID = agent + 444
	fail(bad, ErrNotFound)
	bad = in
	bad.AmountMinor = 6001
	fail(bad, ErrConflict)
	bad = in
	bad.ExpectedOutstanding = 11999
	fail(bad, ErrConflict)
	bad = in
	bad.Note = "  "
	fail(bad, ErrInvalidInput)
	type result struct {
		id  int64
		err error
	}
	done := make(chan result, 8)
	for range cap(done) {
		go func(d ReviewDecision) {
			id, err := svc.resolveCommissionReview(ctx, partial.CommissionID, d)
			done <- result{id, err}
		}(in)
	}
	var first int64
	for range cap(done) {
		r := <-done
		if r.err != nil || r.id == 0 || (first != 0 && first != r.id) {
			t.Fatalf("duplicate offset: %+v", r)
		}
		first = r.id
	}
	check(8000, true)
	list(2, 14000)
	bad = in
	bad.Note = "changed"
	fail(bad, ErrConflict)
	bad = in
	bad.RequestKey = uuid.New()
	fail(bad, ErrConflict)
	bad = in
	bad.RequestKey = uuid.New()
	bad.ExpectedPending = 12000
	bad.ExpectedOutstanding = 8000
	bad.AmountMinor = 12000
	if _, err = svc.resolveCommissionReview(ctx, full.CommissionID, bad); !errors.Is(err, ErrConflict) {
		t.Fatalf("overdraw: %v", err)
	}
	in.Decision = "absorb"
	in.AmountMinor = 2000
	in.ExpectedPending = 2000
	in.RequestKey = uuid.New()
	if _, err = svc.resolveCommissionReview(ctx, partial.CommissionID, in); err != nil {
		t.Fatal(err)
	}
	check(8000, true)
	list(1, 12000)
	h := &Handler{svc: svc}
	history, err := h.listCommissionReviewActions(ctx, &reviewHistoryInput{ID: partial.CommissionID})
	if err != nil || len(history.Body.Actions) != 2 || history.Body.Actions[0].Actor != "reviewer@example.test" || history.Body.Actions[1].SettlementID == 0 {
		t.Fatalf("history: %+v %v", history, err)
	}
	w, err := operatingWindow("day", today, time.Now())
	if err != nil {
		t.Fatal(err)
	}
	report, err := svc.readOperatingReport(ctx, w, "zh")
	if err != nil {
		t.Fatal(err)
	}
	c := report.Current
	var sum int64
	for _, p := range report.Trend {
		sum += p.Profit
	}
	if c.RefundOpened != 18000 || c.RefundPending != 12000 || c.RefundAbsorbed != 2000 || c.RefundOffset != 4000 || c.Profit != 86000 || sum != c.Profit {
		t.Fatalf("report: %+v trend profit %d", c, sum)
	}
	refund("REVIEW-3")
	if next := list(2, 16000)["REVIEW-3"]; next.PreviouslyOffset != 4000 || next.Pending != 4000 {
		t.Fatalf("offset provenance: %+v", next)
	}
	check(0, true)
}

func TestConcurrentRefundAndPayout(t *testing.T) {
	svc, agent := reviewFixture(t, 12)
	ctx := t.Context()
	var paid int64
	for i := 1; i <= 12; i++ {
		order := fmt.Sprintf("REVIEW-%d", i)
		var id int64
		if err := svc.pool.QueryRow(ctx, "SELECT id FROM agent_commissions WHERE order_number=$1", order).Scan(&id); err != nil {
			t.Fatal(err)
		}
		run := make(chan error, 1)
		go func() { _, err := svc.SettleCommission(ctx, id); run <- err }()
		refunded := "refunded"
		if _, err := svc.UpdateOrder(ctx, order, UpdateOrderInput{Status: &refunded}); err != nil {
			t.Fatal(err)
		}
		if err := <-run; err == nil {
			paid += 12000
		} else if !errors.Is(err, ErrConflict) {
			t.Fatal(err)
		}
	}
	result, err := svc.commissionReviews(ctx, &reviewInput{AgentID: agent})
	if err != nil || result.Body.Summary.Pending != paid {
		t.Fatalf("paid %d, reviews %+v: %v", paid, result, err)
	}
}
