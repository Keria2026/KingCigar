package admin

import (
	"os"
	"testing"
	"time"

	"github.com/king-cigar/backend/internal/platform/db"
	"github.com/king-cigar/backend/internal/sqlcgen"
)

func TestOperatingCalendar(t *testing.T) {
	now := time.Date(2024, time.March, 31, 2, 15, 0, 0, time.UTC)
	cases := []struct{ period, date, start, end, prior, priorEnd string }{
		{"month", "2024-02-10", "2024-02-01 00:00", "2024-03-01 00:00", "2024-01-01 00:00", "2024-02-01 00:00"},
		{"month", "", "2024-03-01 00:00", "2024-03-31 10:15", "2024-02-01 00:00", "2024-03-01 00:00"},
		{"week", "2024-03-03", "2024-02-26 00:00", "2024-03-04 00:00", "2024-02-19 00:00", "2024-02-26 00:00"},
		{"day", "", "2024-03-31 00:00", "2024-03-31 10:15", "2024-03-30 00:00", "2024-03-30 10:15"},
	}
	for _, c := range cases {
		w, err := operatingWindow(c.period, c.date, now)
		if err != nil {
			t.Fatal(err)
		}
		for i, v := range []time.Time{w.start, w.end, w.priorStart, w.priorEnd} {
			if got := v.Format("2006-01-02 15:04"); got != []string{c.start, c.end, c.prior, c.priorEnd}[i] {
				t.Fatalf("%s boundary %d: %s", c.period, i, got)
			}
		}
	}
	if _, err := operatingWindow("day", "2024-04-01", now); err == nil {
		t.Fatal("accepted future reporting date")
	}
}

func TestReportAttributionAndInventory(t *testing.T) {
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
	tx, err := pool.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = tx.Rollback(ctx) }()
	_, err = tx.Exec(ctx, `
 INSERT INTO orders(order_number,idempotency_key,status,customer_email,customer_name,shipping_country,shipping_state,shipping_city,shipping_address_line1,shipping_postal_code,display_currency,exchange_rate_ppm,subtotal_minor,shipping_minor,total_minor,payment_provider,payment_session_url,expires_at,cny_exchange_rate_ppm,agent_id,created_at)
 SELECT 'RPT-'||n,'rpt-test-'||n,st,'report@example.test','Test','CN','','','','','CNY',1000000,900,100,1000,'test','',now(),1000000,(select min(id) from agents),date '2081-04-01'+n*interval '1 hour'
 FROM (values (-1,'paid'),(1,'delivered'),(2,'paid'),(3,'refunded'),(4,'pending_payment')) v(n,st);
 INSERT INTO customers(email,full_name,created_at) VALUES ('report-new@example.test','test','2081-04-01 01:00Z');
 INSERT INTO order_items(order_id,sku_id,product_slug,product_title,packaging_label,bundle_qty,quantity,total_units,unit_price_minor,line_total_minor,line_cost_cny_minor)
 SELECT o.id,(select min(id) from product_skus),'test','test','box',1,1,1,900,900,200 FROM orders o WHERE o.order_number IN ('RPT-1','RPT-2');
 INSERT INTO agent_commissions(order_id,order_number,beneficiary_agent_id,commission_type,rate_bps,base_amount_chf_cents,commission_chf_cents,commission_cny_minor)
 SELECT o.id,o.order_number,a.id,case when a.parent_agent_id is null then 'upstream_difference' else 'direct' end,100,100,10,50
 FROM orders o CROSS JOIN agents a WHERE o.order_number IN ('RPT-1','RPT-2') AND a.agent_code IN ('HZ666','SH888');
 INSERT INTO report_stock_levels(sku_id,observed_at,quantity)
 SELECT min(id),'2081-03-31 20:00Z'::timestamptz,10 FROM product_skus UNION ALL SELECT min(id),'2081-04-01 05:00Z'::timestamptz,6 FROM product_skus;`)
	if err != nil {
		t.Fatal(err)
	}
	start := time.Date(2081, 4, 1, 0, 0, 0, 0, time.UTC)
	end := start.Add(24 * time.Hour)
	q := sqlcgen.New(tx)
	totals, err := q.GetOperatingTotals(ctx, sqlcgen.GetOperatingTotalsParams{StartAt: start, EndAt: end})
	if err != nil {
		t.Fatal(err)
	}
	if totals.Sales != 2000 || totals.Profit != 1200 || totals.Commission != 200 || totals.Buyers != 1 || totals.RepeatBuyers != 1 || totals.NewCustomers != 1 || totals.PlacedOrders != 4 || totals.AgentOrders != 2 {
		t.Fatalf("totals: %+v", totals)
	}
	trend, err := operatingTrend(ctx, q, start, end, time.Hour)
	if err != nil || len(trend) != 24 || trend[0].Sales != 0 || trend[1].Profit != 600 {
		t.Fatalf("trend: %+v, %v", trend, err)
	}
	rows, err := q.ListOperatingTurnover(ctx, sqlcgen.ListOperatingTurnoverParams{StartAt: start, EndAt: end, Locale: "zh"})
	if err != nil {
		t.Fatal(err)
	}
	for _, r := range rows {
		if r.Kind == "sku" && r.Units == 2 && r.Opening == 10 && r.Closing == 6 && r.RateBps == 2500 && !r.Estimated {
			return
		}
	}
	t.Fatal("missing SKU with 2 sales / 8 average stock")
}
