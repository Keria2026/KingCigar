package payment_test

import (
	"errors"
	"fmt"
	"strconv"
	"testing"
	"time"

	"github.com/king-cigar/backend/internal/modules/payment"
)

func TestHostedDemoSignAndVerify(t *testing.T) {
	t.Parallel()

	p := payment.NewHostedDemoProvider("unit_secret")
	payload := []byte(`{"event_id":"ev_123","order_number":"KC-20261206-AAA111","event_type":"payment.succeeded"}`)
	sig := p.SignPayload(payload)

	ev, err := p.VerifyWebhook("sha256="+sig, payload)
	if err != nil {
		t.Fatalf("VerifyWebhook unexpected error: %v", err)
	}
	if !ev.Paid || ev.OrderNumber != "KC-20261206-AAA111" {
		t.Fatalf("unexpected verified event: %+v", ev)
	}

	if _, err := p.VerifyWebhook("bad_sig", payload); err == nil {
		t.Fatal("expected error for invalid signature")
	}
}

func TestGatewayDiagnostics(t *testing.T) {
	t.Parallel()

	res := payment.TestProviderConfig(t.Context(), payment.GatewayConfig{
		Code:                "alipay_global",
		DisplayName:         "Alipay+",
		ProviderType:        payment.TypeAlipayGlobal,
		Mode:                payment.ModeSandbox,
		IsEnabled:           true,
		CheckoutBaseURL:     "https://intlmapi.alipay.com/gateway.do",
		SupportedCurrencies: []string{"HKD", "USD"},
	}, "fallback")

	if !res.OK {
		t.Fatalf("expected diagnostics OK, got %+v", res.Checks)
	}
	if res.SampleSessionURL == "" {
		t.Fatal("expected sample session URL")
	}
}

func TestStripeCheckoutConfirmation(t *testing.T) {
	p := payment.NewHostedGatewayProvider(payment.GatewayConfig{Code: "stripe", ProviderType: payment.TypeStripe, WebhookSecret: "gateway-test"})
	sign := payment.NewHostedDemoProvider("gateway-test")
	for _, tc := range []struct {
		kind, status string
		paid         bool
	}{
		{"checkout.session.completed", "unpaid", false},
		{"checkout.session.completed", "paid", true},
		{"checkout.session.async_payment_succeeded", "paid", true},
		{"payment_intent.succeeded", "", true},
		{"checkout.session.expired", "unpaid", false},
	} {
		payload := []byte(fmt.Sprintf(`{"id":"event1","type":"%s","data":{"object":{"metadata":{"order_number":"TEST01"},"amount_received":900,"amount_total":900,"currency":"hkd","payment_status":"%s"}}}`, tc.kind, tc.status))
		ts := strconv.FormatInt(time.Now().Unix(), 10)
		signature := "t=" + ts + ",v1=malformed,v1=" + sign.SignPayload([]byte(ts+"."+string(payload)))
		event, err := p.VerifyWebhook(signature, payload)
		if err != nil || event.Paid != tc.paid || event.OrderNumber != "TEST01" {
			t.Errorf("%s %s, event=%+v err=%v", tc.kind, tc.status, event, err)
		}
		if _, err := p.VerifyWebhook("t=1,v1="+sign.SignPayload(append([]byte("1."), payload...)), payload); !errors.Is(err, payment.ErrInvalidSignature) {
			t.Error("accepted stale event")
		}
	}
}
