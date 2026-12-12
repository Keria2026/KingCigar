package testutil

import (
	"os/exec"
	"testing"
)

// Version 29 encoded CNY in columns whose names still referred to CHF.
func TestRebaseLegacyMoneyOnce(t *testing.T) {
	pool := isolatedPool(t)
	ctx := t.Context()
	runMigration(t, pool, exec.CommandContext(ctx, "goose", "-dir", "db/migrations", "up-to", "29"))
	_, err := pool.Exec(ctx, `
		UPDATE product_skus SET base_price_chf_cents=81500,compare_at_chf_cents=89650,cost_chf_cents=8150 WHERE id=1;
		INSERT INTO discounts(code,title,discount_type,value_int,min_order_chf_cents) VALUES
		  ('LEGACY30','test','fixed_chf_cents',8150,81500),('PERCENT30','test','percentage_bps',500,0);
		INSERT INTO orders(order_number,idempotency_key,status,customer_email,customer_name,shipping_country,shipping_state,shipping_city,
			shipping_address_line1,shipping_postal_code,display_currency,settlement_currency,exchange_rate_ppm,cny_exchange_rate_ppm,
			subtotal_minor,shipping_minor,total_minor,payment_provider,payment_session_url,expires_at)
		VALUES ('LEGACY30','key30','paid','legacy@example.com','Legacy Buyer','CN','SH','Shanghai','test','200000','CNY','CNY',
			1000000,1000000,81500,8150,89650,'hosted_demo','/legacy',now());
		INSERT INTO order_items(order_id,sku_id,product_slug,product_title,packaging_label,bundle_qty,quantity,total_units,
			unit_price_minor,line_total_minor,unit_cost_chf_cents,line_cost_cny_minor)
		SELECT id,1,'legacy','test','box',1,1,1,81500,81500,8150,8150 FROM orders WHERE order_number='LEGACY30';
		INSERT INTO agent_commissions(order_id,order_number,beneficiary_agent_id,commission_type,rate_bps,base_amount_chf_cents,
			commission_chf_cents,commission_cny_minor,paid_cny_minor,status)
		SELECT o.id,o.order_number,a.id,'direct',2000,81500,16300,16300,8150,'available'
		FROM orders o,agents a WHERE o.order_number='LEGACY30' AND a.agent_code='SH888';
		INSERT INTO commission_settlements(agent_id,start_day,end_day,paid_day,amount_minor)
		SELECT id,current_date,current_date,current_date,8150 FROM agents WHERE agent_code='SH888';
		INSERT INTO commission_settlement_items(settlement_id,commission_id,amount_minor)
		SELECT s.id,c.id,s.amount_minor FROM commission_settlements s JOIN agent_commissions c ON c.beneficiary_agent_id=s.agent_id
		WHERE c.order_number='LEGACY30';`)
	if err != nil {
		t.Fatal(err)
	}
	runMigration(t, pool, exec.CommandContext(ctx, "goose", "-dir", "db/migrations", "up-to", "30"))
	for name, query := range map[string]string{
		"sale, compare-at and cost": `SELECT base_price_hkd_minor=88000 AND compare_at_hkd_minor=96800 AND cost_hkd_minor=8800 AND base_price_chf_cents=10000 FROM product_skus WHERE id=1`,
		"fixed coupon":              `SELECT discount_type='fixed_hkd_minor' AND value_int=8800 AND min_order_hkd_minor=88000 FROM discounts WHERE code='LEGACY30'`,
		"percentage":                `SELECT value_int=500 FROM discounts WHERE code='PERCENT30'`,
		"charged amounts": `SELECT o.display_currency='CNY' AND o.settlement_currency='CNY' AND o.total_minor=89650 AND i.line_total_minor=81500
			AND i.unit_cost_hkd_minor=8800 AND i.line_cost_hkd_minor=8800 FROM orders o JOIN order_items i ON i.order_id=o.id WHERE o.order_number='LEGACY30'`,
		"HKD report": `SELECT r.sales=96800 AND r.commission=17600 AND r.profit=61600 FROM report_paid_orders r JOIN orders o USING(id) WHERE o.order_number='LEGACY30'`,
		"partly paid commission": `SELECT c.commission_hkd_minor=17600 AND c.paid_hkd_minor=8800 AND c.status='available'
			AND s.currency='CNY' AND s.amount_minor=8150 AND i.amount_minor=8150
			FROM agent_commissions c JOIN commission_settlement_items i ON i.commission_id=c.id
			JOIN commission_settlements s ON s.id=i.settlement_id WHERE c.order_number='LEGACY30'`,
	} {
		var ok bool
		if err := pool.QueryRow(ctx, query).Scan(&ok); err != nil || !ok {
			t.Errorf("%s: result %t, err %v", name, ok, err)
		}
	}
}
