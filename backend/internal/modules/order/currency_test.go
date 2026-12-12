package order_test

import (
	"errors"
	"testing"

	"github.com/king-cigar/backend/internal/modules/order"
	"github.com/king-cigar/backend/internal/modules/payment"
	"github.com/king-cigar/backend/internal/testutil"
)

func TestUSDCheckoutFreezesPaymentAndHKDAccounting(t *testing.T) {
	pool := testutil.MigratedPool(t)
	ctx := t.Context()
	var sku int64
	err := pool.QueryRow(ctx, `UPDATE product_skus SET base_price_hkd_minor=88000, compare_at_hkd_minor=88000,cost_hkd_minor=22000
		WHERE id=(SELECT id FROM product_skus WHERE is_active AND available_stock>1 ORDER BY id LIMIT 1) RETURNING id`).Scan(&sku)
	if err != nil {
		t.Fatal(err)
	}
	svc := order.NewService(pool, payment.NewStaticResolver(payment.NewHostedDemoProvider("demo-test")), nil, "zh", "HKD", true, nil)
	input := order.CreateOrderInput{
		Locale: "zh", Currency: "USD", CustomerEmail: "dollar@example.com", CustomerName: "陈先生", CustomerPhone: "+8613800138000",
		Country: "CN", State: "上海市", City: "上海市", AddressLine1: "静安区南京西路1000号", PostalCode: "200040", ShippingPreference: "standard_sealed",
		ReferralCode: "HZ666", Items: []order.CartItemInput{{SKUID: sku, BundleQty: 1, Quantity: 1}},
	}
	const idem = "currency-test-checkout"
	quoted, err := svc.QuoteCart(ctx, input.Locale, input.Currency, "", input.Items)
	if err != nil {
		t.Fatal(err)
	}
	input.QuoteVersion = quoted.QuoteVersion
	created, err := svc.CreateOrder(ctx, idem, input)
	if err != nil {
		t.Fatal(err)
	}
	verify := func(o order.Detail, err error) {
		t.Helper()
		if err != nil || o.DisplayCurrency != "USD" || o.SettlementCurrency != "USD" || o.ExchangeRatePPM != 1130000 || o.TotalMinor != 14461 || o.SettlementHKDMinor != 112617 {
			t.Fatalf("incorrect payment snapshot %s %s rate %d paid %d reported %d %v", o.DisplayCurrency, o.SettlementCurrency, o.ExchangeRatePPM, o.TotalMinor, o.SettlementHKDMinor, err)
		}
	}
	verify(created, err)
	if _, err = pool.Exec(ctx, "UPDATE store_currencies SET exchange_rate_ppm=1200000 WHERE code='USD'"); err != nil {
		t.Fatal(err)
	}
	verify(svc.CreateOrder(ctx, idem, input))
	verify(svc.ConfirmDemoPayment(ctx, created.OrderNumber, input.CustomerEmail))
	verify(svc.GetOrder(ctx, created.OrderNumber, input.CustomerEmail))
	var total, direct int64
	err = pool.QueryRow(ctx, `SELECT sum(commission_hkd_minor),sum(commission_hkd_minor) FILTER (WHERE commission_type='direct')
		FROM agent_commissions WHERE order_id=$1`, created.ID).Scan(&total, &direct)
	if err != nil || total != 10560 || direct != 7040 {
		t.Fatalf("commission total %d direct %d: %v", total, direct, err)
	}
	fresh, err := svc.QuoteCart(ctx, "zh", "USD", "", input.Items)
	if err != nil || fresh.SubtotalMinor != 12000 {
		t.Fatalf("fresh price %d %v", fresh.SubtotalMinor, err)
	}
	input.Currency = "HKD"
	if _, err = svc.CreateOrder(ctx, idem, input); !errors.Is(err, order.ErrInvalidInput) {
		t.Fatalf("accepted currency change on replay: %v", err)
	}
}
