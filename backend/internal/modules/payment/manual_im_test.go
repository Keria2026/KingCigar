package payment_test

import (
	"errors"
	"testing"

	"github.com/king-cigar/backend/internal/modules/payment"
)

func TestNormalizeManualIMHandles(t *testing.T) {
	t.Parallel()

	telegramTests := []struct {
		name string
		raw  string
		want string
	}{
		{name: "bare_username", raw: "kingcigar_cs", want: "kingcigar_cs"},
		{name: "at_prefix", raw: "@kingcigar_cs", want: "kingcigar_cs"},
		{name: "https_link", raw: "https://t.me/kingcigar_cs", want: "kingcigar_cs"},
		{name: "too_short", raw: "ab", want: ""},
		{name: "leading_digit", raw: "1kingcigar", want: ""},
		{name: "contains_space", raw: "king cigar", want: ""},
	}
	for _, tc := range telegramTests {
		t.Run("telegram_"+tc.name, func(t *testing.T) {
			t.Parallel()
			if got := payment.NormalizeTelegramUsername(tc.raw); got != tc.want {
				t.Fatalf("NormalizeTelegramUsername(%q) = %q, want %q", tc.raw, got, tc.want)
			}
		})
	}

	whatsAppTests := []struct {
		name string
		raw  string
		want string
	}{
		{name: "formatted_number", raw: "+41 79 123 45 67", want: "41791234567"},
		{name: "already_digits", raw: "8613800138000", want: "8613800138000"},
		{name: "too_short", raw: "1234", want: ""},
		{name: "letters_only", raw: "customer service", want: ""},
	}
	for _, tc := range whatsAppTests {
		t.Run("whatsapp_"+tc.name, func(t *testing.T) {
			t.Parallel()
			if got := payment.NormalizeWhatsAppNumber(tc.raw); got != tc.want {
				t.Fatalf("NormalizeWhatsAppNumber(%q) = %q, want %q", tc.raw, got, tc.want)
			}
		})
	}
}

func TestManualIMProviderContactsAndSession(t *testing.T) {
	t.Parallel()

	p := payment.NewManualIMProvider(payment.GatewayConfig{
		Code:         "personal_im",
		ProviderType: payment.TypeManualIM,
		Config: map[string]string{
			"telegram_username": "@kingcigar_cs",
			"whatsapp_number":   "+41 79 123 45 67",
		},
	})

	contacts := p.PaymentContacts()
	if len(contacts) != 2 {
		t.Fatalf("PaymentContacts() returned %d contacts, want 2: %+v", len(contacts), contacts)
	}
	if contacts[0].Channel != "telegram" || contacts[0].URL != "https://t.me/kingcigar_cs" {
		t.Fatalf("unexpected telegram contact: %+v", contacts[0])
	}
	if contacts[1].Channel != "whatsapp" || contacts[1].URL != "https://wa.me/41791234567" {
		t.Fatalf("unexpected whatsapp contact: %+v", contacts[1])
	}

	sess, err := p.CreateSession(t.Context(), payment.SessionRequest{
		OrderNumber:   "KC-20261206-AAA111",
		CustomerEmail: "buyer@example.com",
		Locale:        "en",
	})
	if err != nil {
		t.Fatalf("CreateSession unexpected error: %v", err)
	}
	if sess.Provider != "personal_im" || sess.SessionURL == "" {
		t.Fatalf("unexpected session: %+v", sess)
	}

	if _, err := p.VerifyWebhook("sha256=anything", []byte(`{}`)); !errors.Is(err, payment.ErrInvalidSignature) {
		t.Fatalf("VerifyWebhook error = %v, want ErrInvalidSignature", err)
	}
}

func TestManualIMConfigIssue(t *testing.T) {
	t.Parallel()

	tests := []struct {
		name    string
		config  map[string]string
		wantErr bool
	}{
		{name: "telegram_only", config: map[string]string{"telegram_username": "kingcigar_cs"}},
		{name: "whatsapp_only", config: map[string]string{"whatsapp_number": "41791234567"}},
		{name: "empty", config: map[string]string{}, wantErr: true},
		{name: "malformed_telegram", config: map[string]string{"telegram_username": "x", "whatsapp_number": "41791234567"}, wantErr: true},
		{name: "malformed_whatsapp", config: map[string]string{"whatsapp_number": "12"}, wantErr: true},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()
			issue := payment.ManualIMConfigIssue(payment.GatewayConfig{
				Code:         "personal_im",
				ProviderType: payment.TypeManualIM,
				Config:       tc.config,
			})
			if (issue != "") != tc.wantErr {
				t.Fatalf("ManualIMConfigIssue() = %q, wantErr %t", issue, tc.wantErr)
			}
		})
	}
}

func TestGatewayDiagnosticsManualIM(t *testing.T) {
	t.Parallel()

	res := payment.TestProviderConfig(t.Context(), payment.GatewayConfig{
		Code:                "personal_im",
		DisplayName:         "个人版",
		ProviderType:        payment.TypeManualIM,
		Mode:                payment.ModeLive,
		IsEnabled:           true,
		SupportedCurrencies: []string{"CNY"},
		Config:              map[string]string{"telegram_username": "kingcigar_cs"},
	}, "fallback")

	if !res.OK {
		t.Fatalf("expected diagnostics OK without gateway secrets, got %+v", res.Checks)
	}
	if res.SampleSessionURL == "" {
		t.Fatal("expected sample session URL")
	}
}
