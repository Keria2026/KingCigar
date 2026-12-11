package order_test

import (
	"context"
	"errors"
	"strings"
	"testing"

	"github.com/google/uuid"

	"github.com/king-cigar/backend/internal/modules/order"
	"github.com/king-cigar/backend/internal/modules/payment"
)

type swappingResolver struct {
	current payment.Provider
}

func (r *swappingResolver) ActiveProvider(context.Context) (payment.Provider, error) {
	return r.current, nil
}

func (r *swappingResolver) ProviderByCode(_ context.Context, _ string) (payment.Provider, error) {
	return r.current, nil
}

func TestManualIMOrderExposesContactsAndRejectsWebhooks(t *testing.T) {
	pool := openIntegrationPool(t)

	manual := payment.NewManualIMProvider(payment.GatewayConfig{
		Code:         "personal_im",
		ProviderType: payment.TypeManualIM,
		Config: map[string]string{
			"telegram_username": "kingcigar_cs",
			"whatsapp_number":   "+41 79 123 45 67",
		},
	})
	resolver := &swappingResolver{current: manual}
	svc := order.NewService(pool, resolver, nil, "zh", "CNY", false, nil)

	ctx := t.Context()
	var productID int64
	if err := pool.QueryRow(ctx, "SELECT copy_sku_listing(id, 'test-' || gen_random_uuid()::text) FROM products ORDER BY id ASC LIMIT 1").Scan(&productID); err != nil {
		t.Fatalf("query seed product: %v", err)
	}
	t.Cleanup(func() { _, _ = pool.Exec(context.Background(), "DELETE FROM products WHERE id=$1", productID) })

	skuCode := "TEST_IM_SKU_" + strings.ToUpper(strings.ReplaceAll(uuid.NewString()[:8], "-", ""))
	var skuID int64
	err := pool.QueryRow(ctx, `
		INSERT INTO product_skus (
			product_id, sku_code, packaging_code, sticks_count,
			packaging_label_zh, packaging_label_en,
			base_price_chf_cents, compare_at_chf_cents, available_stock, is_default, is_active
		) VALUES ($1, $2, 'box_10', 10, '测试 10 支装', 'Test Box of 10', 25000, 30000, 2, FALSE, TRUE)
		RETURNING id
	`, productID, skuCode).Scan(&skuID)
	if err != nil {
		t.Fatalf("insert test sku: %v", err)
	}
	t.Cleanup(func() {
		_, _ = pool.Exec(context.Background(), "DELETE FROM orders WHERE id IN (SELECT order_id FROM order_items WHERE sku_id = $1)", skuID)
		_, _ = pool.Exec(context.Background(), "DELETE FROM product_skus WHERE id = $1", skuID)
	})

	const email = "im-buyer@example.com"
	idemKey := "idem-im-" + uuid.NewString()
	input := order.CreateOrderInput{
		Locale:             "zh",
		Currency:           "CNY",
		CustomerEmail:      email,
		CustomerName:       "陈先生",
		CustomerPhone:      "+8613800138000",
		Country:            "CN",
		State:              "上海市",
		City:               "上海市",
		AddressLine1:       "静安区南京西路1000号",
		PostalCode:         "200040",
		ShippingPreference: "standard_sealed",
		Items:              []order.CartItemInput{{SKUID: skuID, BundleQty: 1, Quantity: 1}},
	}

	created, err := svc.CreateOrder(ctx, idemKey, input)
	if err != nil {
		t.Fatalf("create manual order: %v", err)
	}
	if created.Status != order.StatusPendingPayment || created.PaymentProvider != "personal_im" {
		t.Fatalf("unexpected manual order: status=%s provider=%s", created.Status, created.PaymentProvider)
	}
	assertManualIMContacts(t, "create", created.PaymentContacts)

	replayed, err := svc.CreateOrder(ctx, idemKey, input)
	if err != nil {
		t.Fatalf("replay manual order: %v", err)
	}
	assertManualIMContacts(t, "idempotent replay", replayed.PaymentContacts)

	fetched, err := svc.GetOrder(ctx, created.OrderNumber, email)
	if err != nil {
		t.Fatalf("get manual order: %v", err)
	}
	assertManualIMContacts(t, "get", fetched.PaymentContacts)
	if fetched.Status != order.StatusPendingPayment {
		t.Fatalf("manual order status = %s, want pending_payment until customer service confirms", fetched.Status)
	}

	// Changing the channel configuration must not redirect an existing pending order.
	resolver.current = payment.NewManualIMProvider(payment.GatewayConfig{
		Code:         "personal_im",
		ProviderType: payment.TypeManualIM,
		Config: map[string]string{
			"telegram_username": "other_support",
			"whatsapp_number":   "+86 139 0000 0000",
		},
	})
	afterChange, err := svc.GetOrder(ctx, created.OrderNumber, email)
	if err != nil {
		t.Fatalf("get manual order after channel change: %v", err)
	}
	assertManualIMContacts(t, "after channel contact change", afterChange.PaymentContacts)

	body := []byte(`{"event_id":"ev_im_` + uuid.NewString() + `","order_number":"` + created.OrderNumber + `","event_type":"payment.succeeded"}`)
	if _, err := svc.HandlePaymentWebhook(ctx, "personal_im", "sha256=00", body); !errors.Is(err, payment.ErrInvalidSignature) {
		t.Fatalf("manual channel webhook error = %v, want ErrInvalidSignature", err)
	}
}

func assertManualIMContacts(t *testing.T, stage string, contacts []payment.Contact) {
	t.Helper()
	if len(contacts) != 2 {
		t.Fatalf("%s: payment contacts = %+v, want telegram and whatsapp", stage, contacts)
	}
	if contacts[0].Channel != "telegram" || contacts[0].URL != "https://t.me/kingcigar_cs" {
		t.Fatalf("%s: unexpected telegram contact %+v", stage, contacts[0])
	}
	if contacts[1].Channel != "whatsapp" || contacts[1].URL != "https://wa.me/41791234567" {
		t.Fatalf("%s: unexpected whatsapp contact %+v", stage, contacts[1])
	}
}
