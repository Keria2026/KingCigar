package payment_test

import (
	"context"
	"errors"
	"fmt"
	"net/url"
	"testing"

	"github.com/jackc/pgx/v5"
	"github.com/king-cigar/backend/internal/modules/payment"
	"github.com/king-cigar/backend/internal/sqlcgen"
)

type channels struct {
	row sqlcgen.PaymentProvider
	err error
}

func (c channels) GetActivePaymentProvider(context.Context) (sqlcgen.PaymentProvider, error) {
	return c.row, c.err
}
func (c channels) GetPaymentProviderByCode(_ context.Context, code string) (sqlcgen.PaymentProvider, error) {
	if code != "pay" {
		return sqlcgen.PaymentProvider{}, pgx.ErrNoRows
	}
	return c.row, c.err
}

func TestCheckoutRequiresConfiguredChannel(t *testing.T) {
	ctx := t.Context()
	for _, r := range []*payment.DBResolver{nil, payment.NewDBResolver(nil, "secret"), payment.NewDBResolver(channels{err: pgx.ErrNoRows}, "secret"), payment.NewDBResolver(channels{row: sqlcgen.PaymentProvider{Code: "pay", ProviderType: payment.TypeStripe}}, "secret")} {
		if _, err := r.ActiveProvider(ctx); !errors.Is(err, payment.ErrProviderNotFound) {
			t.Errorf("used demo when no channel enabled: %v", err)
		}
		for _, code := range []string{"", "pay", "hosted_demo"} {
			if _, err := r.ProviderByCode(ctx, code); !errors.Is(err, payment.ErrProviderNotFound) {
				t.Errorf("unexpected provider %s: %v", code, err)
			}
		}
	}
	offline := errors.New("disconnected")
	r := payment.NewDBResolver(channels{err: offline}, "secret")
	if _, err := r.ActiveProvider(ctx); !errors.Is(err, offline) {
		t.Errorf("lost lookup error: %v", err)
	}
	if _, err := r.ProviderByCode(ctx, "pay"); !errors.Is(err, offline) {
		t.Errorf("lost webhook lookup error: %v", err)
	}
	r = payment.NewDBResolver(channels{row: sqlcgen.PaymentProvider{Code: "pay", ProviderType: payment.TypeCustomHosted, IsEnabled: true}}, "secret")
	if p, err := r.ProviderByCode(ctx, " PAY "); err != nil || p.Name() != "pay" {
		t.Errorf("old pending channel should still receive events: %v", err)
	}
	if _, err := r.ActiveProvider(ctx); !errors.Is(err, payment.ErrProviderNotFound) {
		t.Error("inactive channel selected for checkout")
	}
}

func TestHostedRedirectAndNotification(t *testing.T) {
	for _, kind := range []string{payment.TypeAlipayGlobal, payment.TypeWechatGlobal, payment.TypePayPal, payment.TypeCustomHosted} {
		t.Run(kind, func(t *testing.T) {
			cfg := payment.GatewayConfig{Code: " PAY ", ProviderType: kind, CheckoutBaseURL: "https://pay.example.test/checkout?shop=demo", Config: map[string]string{"redirect_external": "true"}, WebhookSecret: "test-key", SecretKey: "key", Mode: payment.ModeLive, SupportedCurrencies: []string{"HKD"}}
			p, err := payment.BuildProvider(cfg, "")
			if err != nil {
				t.Fatal(err)
			}
			if _, err = p.CreateSession(t.Context(), payment.SessionRequest{OrderNumber: "KC+A", Currency: "USD", AmountMinor: 789}); err == nil {
				t.Fatal("redirected a buyer to a channel without USD support")
			}
			sess, err := p.CreateSession(t.Context(), payment.SessionRequest{OrderNumber: "KC+A", Currency: " hkd ", Locale: "en", AmountMinor: 789})
			if err != nil {
				t.Fatal(err)
			}
			u, err := url.Parse(sess.SessionURL)
			if err != nil || u.Host != "pay.example.test" {
				t.Fatalf("redirect %v %v", u, err)
			}
			for k, v := range map[string]string{"provider": "pay", "order": "KC+A", "currency": "HKD", "amount_minor": "789", "locale": "en", "shop": "demo"} {
				if u.Query().Get(k) != v {
					t.Errorf("%s: %v", k, u.Query())
				}
			}
			if !payment.TestProviderConfig(t.Context(), cfg, "").OK {
				t.Fatal("valid credentials rejected")
			}
			sign := payment.NewHostedDemoProvider("test-key")
			for _, kind := range []string{"TRADE_SUCCESS", "payment.succeeded", "PAYMENT.CAPTURE.COMPLETED", "other"} {
				body := []byte(fmt.Sprintf(`{"event_id":" e-1 ","event_type":"%s","order_number":" KC+A ","amount_minor":789,"currency":"hkd"}`, kind))
				ev, err := p.VerifyWebhook("sha256="+sign.SignPayload(body), body)
				if err != nil || ev.Paid != (kind != "other") || ev.OrderNumber != "KC+A" || ev.EventID != "e-1" || ev.AmountMinor == nil || *ev.AmountMinor != 789 || ev.Currency != "HKD" {
					t.Fatalf("notification %+v: %v", ev, err)
				}
			}
			for _, sig := range []string{"", "xyz", "ab"} {
				if _, err := p.VerifyWebhook(sig, []byte("{}")); !errors.Is(err, payment.ErrInvalidSignature) {
					t.Errorf("accepted bad signature: %v", err)
				}
			}
			for _, body := range []string{"{", "{}", `{"event_id":"e","order_number":"o"}`, `{"event_id":"e","order_number":"o","event_type":"payment.succeeded"}`, `{"event_id":"e","order_number":"o","event_type":"payment.succeeded","amount_minor":12}`} {
				if _, err := p.VerifyWebhook(sign.SignPayload([]byte(body)), []byte(body)); !errors.Is(err, payment.ErrInvalidPayload) {
					t.Errorf("accepted incomplete event %s: %v", body, err)
				}
			}
		})
	}
}

func TestInvalidGatewaySettings(t *testing.T) {
	for _, cfg := range []payment.GatewayConfig{
		{}, {Code: "pay", ProviderType: "unsupported"},
		{Code: "pay", ProviderType: payment.TypeStripe, Mode: payment.ModeLive, SupportedCurrencies: []string{"USD"}},
		{Code: "pay", ProviderType: payment.TypePayPal, CheckoutBaseURL: "https://%"},
		{Code: "pay", ProviderType: payment.TypePayPal, APIBaseURL: "file:///path"},
		{Code: "pay", ProviderType: payment.TypeCustomHosted, Config: map[string]string{"redirect_external": "true"}},
		{Code: "pay", ProviderType: payment.TypeCustomHosted, CheckoutBaseURL: "ftp://example.test", SupportedCurrencies: []string{"HKD"}},
	} {
		if payment.TestProviderConfig(t.Context(), cfg, "").OK {
			t.Errorf("invalid config accepted: %s", cfg.ProviderType)
		}
	}
	for _, raw := range []string{"", "bad", "null", `{"":true,"a":null}`} {
		if len(payment.ParseStringMapJSON([]byte(raw))) != 0 {
			t.Errorf("invalid options: %s", raw)
		}
	}
}
