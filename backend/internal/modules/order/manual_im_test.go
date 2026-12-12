package order_test

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/king-cigar/backend/internal/testutil"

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
	svc := order.NewService(pool, resolver, nil, "zh", "HKD", false, nil)

	ctx := t.Context()
	productID := testutil.NewListing(t, pool)
	skuCode := "TEST_IM_SKU_" + strings.ToUpper(strings.ReplaceAll(uuid.NewString()[:8], "-", ""))
	var skuID int64
	err := pool.QueryRow(ctx, `
		INSERT INTO product_skus (
			product_id, sku_code, sticks_count,
			packaging_label_zh, packaging_label_en,
			base_price_hkd_minor, compare_at_hkd_minor, available_stock, is_active
		) VALUES ($1, $2, 10, '测试 10 支装', 'Test Box of 10', 25000, 30000, 2, TRUE)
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
		Currency:           "HKD",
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

	quoted, qerr := svc.QuoteCart(ctx, input.Locale, input.Currency, "", input.Items)
	if qerr != nil {
		t.Fatal(qerr)
	}
	input.QuoteVersion = quoted.QuoteVersion
	var attempts [6]order.Detail
	var failures [6]error
	var wait sync.WaitGroup
	for i := range attempts {
		wait.Go(func() { attempts[i], failures[i] = svc.CreateOrder(ctx, idemKey, input) })
	}
	wait.Wait()
	created := attempts[0]
	for i, detail := range attempts {
		if failures[i] != nil || created.OrderNumber != detail.OrderNumber {
			t.Fatalf("concurrent checkout %d: %s %v", i, detail.OrderNumber, failures[i])
		}
	}
	var stock int
	if e := pool.QueryRow(ctx, "SELECT available_stock FROM product_skus WHERE id=$1", skuID).Scan(&stock); e != nil || stock != 1 {
		t.Fatalf("reserve exactly once: %d %v", stock, e)
	}
	if created.Status != order.StatusPendingPayment || created.PaymentProvider != "personal_im" {
		t.Fatalf("unexpected manual order: status=%s provider=%s", created.Status, created.PaymentProvider)
	}
	assertManualIMContacts(t, "create", created.PaymentContacts)
	changed := input
	changed.Items = []order.CartItemInput{{SKUID: skuID, BundleQty: 1, Quantity: 2}}
	if _, err := svc.CreateOrder(ctx, idemKey, changed); !errors.Is(err, order.ErrInvalidInput) {
		t.Errorf("different cart under the same key must be rejected, got %v", err)
	}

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
	demo := payment.NewHostedDemoProvider("demo-test")
	demoService := order.NewService(pool, payment.NewStaticResolver(demo), nil, "zh", "HKD", true, nil)
	if _, err := demoService.HandlePaymentWebhook(ctx, demo.Name(), demo.SignPayload(body), body); !errors.Is(err, order.ErrUnsupportedProvider) {
		t.Errorf("other channel must not settle a manual order: %v", err)
	}
	if _, err := demoService.ConfirmDemoPayment(ctx, created.OrderNumber, email); !errors.Is(err, order.ErrDemoDisabled) {
		t.Errorf("demo cannot confirm a manual order: %v", err)
	}
	fetched, err = svc.GetOrder(ctx, created.OrderNumber, email)
	if err != nil || fetched.Status != order.StatusPendingPayment {
		t.Errorf("manual payment changed status to %q: %v", fetched.Status, err)
	}
	t.Run("signed Stripe payment must match the frozen amount and currency", func(t *testing.T) {
		const key = "stripe-qa"
		resolver.current = payment.NewHostedGatewayProvider(payment.GatewayConfig{Code: "stripe", ProviderType: payment.TypeStripe, CheckoutBaseURL: "https://checkout.example.test", Config: map[string]string{"redirect_external": "true"}, WebhookSecret: key, SupportedCurrencies: []string{"HKD", "USD"}})
		usdInput := input
		usdInput.Currency = "USD"
		usdQuote, quoteErr := svc.QuoteCart(ctx, input.Locale, "USD", "", input.Items)
		if quoteErr != nil {
			t.Fatal(quoteErr)
		}
		usdInput.QuoteVersion = usdQuote.QuoteVersion
		stripe, err := svc.CreateOrder(ctx, uuid.NewString(), usdInput)
		if err != nil {
			t.Fatal(err)
		}
		signer := payment.NewHostedDemoProvider(key)
		send := func(amount int64, currency string) (bool, error) {
			payload := fmt.Sprintf(`{"id":"event-%s","type":"checkout.session.async_payment_succeeded","data":{"object":{"client_reference_id":"%s","amount_total":%d,"currency":"%s","payment_status":"paid"}}}`, stripe.OrderNumber, stripe.OrderNumber, amount, currency)
			ts := fmt.Sprint(time.Now().Unix())
			signature := "t=" + ts + ",v1=" + signer.SignPayload([]byte(ts+"."+payload))
			return svc.HandlePaymentWebhook(ctx, "stripe", signature, []byte(payload))
		}
		for _, tc := range []struct {
			amount   int64
			currency string
		}{{stripe.TotalMinor - 1, "usd"}, {stripe.TotalMinor, "hkd"}} {
			if _, err := send(tc.amount, tc.currency); !errors.Is(err, payment.ErrInvalidPayload) {
				t.Fatalf("incorrect payment accepted %v", err)
			}
			if before, err := svc.GetOrder(ctx, stripe.OrderNumber, email); err != nil || before.Status != order.StatusPendingPayment {
				t.Fatalf("mismatched order status %s, %v", before.Status, err)
			}
		}
		for _, dup := range []bool{false, true} {
			if got, err := send(stripe.TotalMinor, "usd"); err != nil || got != dup {
				t.Fatalf("corrected event duplicate=%t err=%v", got, err)
			}
		}
		if after, err := svc.GetOrder(ctx, stripe.OrderNumber, email); err != nil || after.Status != order.StatusPaid {
			t.Fatalf("corrected payment status %s: %v", after.Status, err)
		}
	})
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
