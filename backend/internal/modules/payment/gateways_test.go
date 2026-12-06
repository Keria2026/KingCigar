package payment_test

import (
	"testing"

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
		SupportedCurrencies: []string{"CNY", "HKD"},
	}, "fallback")

	if !res.OK {
		t.Fatalf("expected diagnostics OK, got %+v", res.Checks)
	}
	if res.SampleSessionURL == "" {
		t.Fatal("expected sample session URL")
	}
}
