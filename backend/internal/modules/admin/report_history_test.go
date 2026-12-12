package admin

import (
	"reflect"
	"testing"
	"time"

	"github.com/king-cigar/backend/internal/sqlcgen"
	"github.com/king-cigar/backend/internal/testutil"
)

// Each end of an inventory period must use the catalog in effect at that time.
func TestTurnoverKeepsHistoricalCatalog(t *testing.T) {
	pool := testutil.MigratedPool(t)
	ctx := t.Context()
	var sku, product int64
	var brand, code, title string
	err := pool.QueryRow(ctx, `SELECT s.id,p.id,p.brand,s.sku_code,t.title FROM product_skus s JOIN products p ON p.id=s.product_id JOIN product_translations t ON t.product_id=p.id AND t.locale='zh' WHERE p.brand<>'COHIBA' AND s.is_active ORDER BY s.id LIMIT 1`).Scan(&sku, &product, &brand, &code, &title)
	if err != nil {
		t.Fatal(err)
	}
	exec := func(sql string, args ...any) {
		t.Helper()
		if _, err := pool.Exec(ctx, sql, args...); err != nil {
			t.Fatal(err)
		}
	}
	now := func() time.Time {
		t.Helper()
		var at time.Time
		if err := pool.QueryRow(ctx, "SELECT clock_timestamp()").Scan(&at); err != nil {
			t.Fatal(err)
		}
		return at
	}
	exec("UPDATE product_skus SET available_stock=10 WHERE id=$1", sku)
	start := now()
	exec(`WITH receipt AS (
 INSERT INTO orders(order_number,idempotency_key,status,customer_email,customer_name,shipping_country,shipping_state,shipping_city,shipping_address_line1,shipping_postal_code,display_currency,exchange_rate_ppm,subtotal_minor,shipping_minor,total_minor,payment_provider,payment_session_url,expires_at,hkd_exchange_rate_ppm)
 VALUES('HIST-1','history-test-key','paid','report@example.test','Test','CN','','','','','HKD',1000000,900,100,1000,'test','',now(),1000000) RETURNING id)
 INSERT INTO order_items(order_id,sku_id,product_slug,product_title,packaging_label,bundle_qty,quantity,total_units,unit_price_minor,line_total_minor,line_cost_hkd_minor)
 SELECT id,$1,'test','test','box',1,2,2,450,900,200 FROM receipt`, sku)
	exec("UPDATE product_skus SET available_stock=8 WHERE id=$1", sku)
	end := now()
	report := func(until time.Time) map[string]sqlcgen.ListOperatingTurnoverRow {
		t.Helper()
		rows, err := sqlcgen.New(pool).ListOperatingTurnover(ctx, sqlcgen.ListOperatingTurnoverParams{StartAt: start, EndAt: until, Locale: "zh"})
		if err != nil {
			t.Fatal(err)
		}
		out := map[string]sqlcgen.ListOperatingTurnoverRow{}
		for _, r := range rows {
			out[r.Kind+"-"+r.Code] = r
		}
		return out
	}
	before := report(end)
	old := before["sku-"+code]
	if old.Opening != 10 || old.Closing != 8 || old.Units != 2 || old.Title != title || old.Estimated || before["brand-"+brand].Units != 2 {
		t.Fatalf("before %+v", old)
	}
	exec("UPDATE products SET brand='COHIBA' WHERE id=$1", product)
	exec("UPDATE product_skus SET sku_code='RECLASSIFIED' WHERE id=$1", sku)
	exec("UPDATE product_translations SET title='Reclassified' WHERE product_id=$1 AND locale='zh'", product)
	if after := report(end); !reflect.DeepEqual(before, after) {
		t.Fatalf("changed closed report %+v => %+v", before, after)
	}
	spanning := report(now())
	if old := spanning["sku-"+code]; old.Opening != 10 || old.Closing != 0 || old.Units != 2 || spanning["brand-"+brand].Units != 2 || spanning["brand-COHIBA"].Units != 0 {
		t.Fatalf("incorrect movement between groups: %+v", spanning)
	}
}
