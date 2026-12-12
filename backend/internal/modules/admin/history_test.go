package admin

import (
	"testing"

	"github.com/king-cigar/backend/internal/modules/account"
	"github.com/king-cigar/backend/internal/platform/auth"
	"github.com/king-cigar/backend/internal/testutil"
)

func TestHistoryTotalsAcrossPageBoundaries(t *testing.T) {
	pool := testutil.MigratedPool(t)
	ctx := auth.WithClaims(t.Context(), auth.Claims{Email: "owner@example.test"})
	svc := NewService(pool, nil, "test")
	var partner, buyer int64
	if err := pool.QueryRow(ctx, "INSERT INTO agents(agent_code,email,password_hash,display_name,level) VALUES ('HISTORY','partner@example.test','none','History',1) RETURNING id").Scan(&partner); err != nil {
		t.Fatal(err)
	}
	if err := pool.QueryRow(ctx, "INSERT INTO customers(email,default_city) VALUES ('history@example.test','Boundary City') RETURNING id").Scan(&buyer); err != nil {
		t.Fatal(err)
	}
	var prev int64
	for _, n := range []int64{199, 200, 201} {
		if _, err := pool.Exec(ctx, `INSERT INTO orders(order_number,idempotency_key,status,customer_email,customer_name,shipping_country,shipping_state,shipping_city,shipping_address_line1,shipping_postal_code,display_currency,exchange_rate_ppm,subtotal_minor,shipping_minor,total_minor,payment_provider,payment_session_url,expires_at,hkd_exchange_rate_ppm,agent_id,customer_id,created_at)
 SELECT 'HISTORY-'||i,'HISTORY-'||i,'paid','history@example.test','Test','CN','','','','','HKD',1000000,100000,0,100000,'test','',now(),1000000,$1,$2,now()+i*interval '1 second' FROM generate_series($3::bigint,$4::bigint) i`, partner, buyer, prev+1, n); err != nil {
			t.Fatal(err)
		}
		if _, err := pool.Exec(ctx, `INSERT INTO agent_commissions(order_id,order_number,beneficiary_agent_id,commission_type,rate_bps,base_amount_chf_cents,commission_chf_cents,commission_hkd_minor,status,available_at)
 SELECT id,order_number,$1,'direct',1200,100000,12000,12000,'available',now() FROM orders o WHERE o.agent_id=$1 AND NOT EXISTS(SELECT 1 FROM agent_commissions c WHERE c.order_id=o.id)`, partner); err != nil {
			t.Fatal(err)
		}
		report, err := svc.GetAgentReport(ctx, AgentReportInput{ID: partner, Scope: "direct", Status: "paid", Limit: 50, Offset: 150})
		if err != nil || report.MatchedCount != n || report.Summary.TotalOrdersCount != n || report.Summary.PaidSalesHKDMinor != n*100000 || report.Summary.PaidDirectCommissionHKDMinor != n*12000 || report.Summary.PaidNetProfitHKDMinor != n*88000 || len(report.Orders) != int(min(50, n-150)) {
			t.Fatalf("report n=%d %+v: %v", n, report.Summary, err)
		}
		prev = n
	}
	if _, err := pool.Exec(ctx, `INSERT INTO order_returns(return_number,order_id,order_number,customer_email,reason,status,currency)
 SELECT 'RMA-'||order_number,id,order_number,customer_email,'Test','approved','HKD' FROM orders WHERE agent_id=$1 ORDER BY id LIMIT 101`, partner); err != nil {
		t.Fatal(err)
	}
	list, err := svc.ListOrders(ctx, "paid", "HISTORY-", 100, 200)
	if err != nil || list.MatchedCount != 201 || len(list.Orders) != 1 || list.Orders[0].OrderNumber != "HISTORY-1" {
		t.Fatalf("oldest order: %v", err)
	}
	for _, filter := range []ReturnListInput{{Limit: 100, Status: "approved", Offset: 100}, {Limit: 1, Query: "RMA-HISTORY-101", Status: "open"}} {
		tickets, _, open, err := svc.ListReturns(ctx, filter)
		if err != nil || open != 101 || len(tickets) != 1 {
			t.Fatalf("RMA: %v count=%d", err, open)
		}
		if filter.Offset > 0 && tickets[0].OrderNumber != "HISTORY-1" {
			t.Fatal("old ticket missing")
		}
	}
	ledger, count, err := svc.listCommissions(ctx, ListCommissionsInput{Limit: 100, Offset: 200, AgentID: partner}, 0)
	if err != nil || count != 201 || len(ledger) != 1 {
		t.Fatalf("commission ledger: %d %v", count, err)
	}
	members, err := svc.ListCustomers(ctx, "Boundary City")
	if err != nil || len(members) != 1 || members[0].OrdersCount != 201 {
		t.Fatalf("city: %v", err)
	}
	detail, err := svc.GetCustomerDetail(ctx, buyer, 50, 200)
	if err != nil || detail.Customer.LifetimeHKDMinor != 20100000 || detail.Customer.OrdersCount != 201 || len(detail.Orders) != 1 {
		t.Fatalf("profile: %+v %v", detail.Customer, err)
	}
	client := account.NewService(pool, nil)
	history, err := client.ListOrders(ctx, buyer, 50, 100, true)
	if err != nil || history.ReturnOrderCount != 101 || history.LifetimeHKDMinor != 20100000 || history.OrdersCount != 201 || len(history.Returns) != 1 || history.Returns[0].OrderNumber != "HISTORY-1" {
		t.Fatalf("account history: %v", err)
	}
	if _, err := svc.UpdateCustomerCRM(ctx, buyer, UpdateCustomerCRMInput{IsActive: true, AssignedAgentID: &partner}); err != nil {
		t.Fatal(err)
	}
	var who string
	if err := pool.QueryRow(ctx, "SELECT actor FROM audit_logs WHERE action='customer.updated' ORDER BY id DESC LIMIT 1").Scan(&who); err != nil || who != "owner@example.test" {
		t.Fatalf("operator %s %v", who, err)
	}
}
