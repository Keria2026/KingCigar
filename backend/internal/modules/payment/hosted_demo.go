package payment

import (
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"net/url"
	"strings"

	"github.com/king-cigar/backend/internal/platform/i18n"
)

const hostedDemoName = "hosted_demo"

type hostedDemoWebhookPayload struct {
	EventID     string `json:"event_id"`
	OrderNumber string `json:"order_number"`
	EventType   string `json:"event_type"`
}

// HostedDemoProvider implements Provider using HMAC-SHA256 signed webhooks and a local hosted checkout flow.
type HostedDemoProvider struct {
	secret []byte
}

// NewHostedDemoProvider constructs a HostedDemoProvider with the configured HMAC secret.
func NewHostedDemoProvider(webhookSecret string) *HostedDemoProvider {
	return &HostedDemoProvider{
		secret: []byte(webhookSecret),
	}
}

// Name returns the provider identifier ("hosted_demo").
func (p *HostedDemoProvider) Name() string {
	return hostedDemoName
}

// CreateSession generates a hosted checkout tracking URL without touching raw card data (PCI-DSS scope reduction).
func (p *HostedDemoProvider) CreateSession(_ context.Context, req SessionRequest) (Session, error) {
	loc := i18n.NormalizeLocale(req.Locale)

	sessionURL := fmt.Sprintf(
		"/%s/orders/track?order=%s&email=%s",
		loc,
		url.QueryEscape(req.OrderNumber),
		url.QueryEscape(req.CustomerEmail),
	)

	return Session{
		Provider:   hostedDemoName,
		SessionURL: sessionURL,
	}, nil
}

// SignPayload returns the hex-encoded HMAC-SHA256 signature for a webhook payload.
func (p *HostedDemoProvider) SignPayload(payload []byte) string {
	mac := hmac.New(sha256.New, p.secret)
	_, _ = mac.Write(payload)
	return hex.EncodeToString(mac.Sum(nil))
}

// VerifyWebhook checks the HMAC-SHA256 signature before parsing the webhook JSON payload.
func (p *HostedDemoProvider) VerifyWebhook(signature string, payload []byte) (WebhookEvent, error) {
	cleaned := strings.TrimSpace(signature)
	cleaned = strings.TrimPrefix(cleaned, "sha256=")
	if cleaned == "" {
		return WebhookEvent{}, ErrInvalidSignature
	}

	gotMAC, err := hex.DecodeString(cleaned)
	if err != nil {
		return WebhookEvent{}, fmt.Errorf("%w: %w", ErrInvalidSignature, err)
	}

	mac := hmac.New(sha256.New, p.secret)
	_, _ = mac.Write(payload)
	expectedMAC := mac.Sum(nil)

	if !hmac.Equal(gotMAC, expectedMAC) {
		return WebhookEvent{}, ErrInvalidSignature
	}

	var parsed hostedDemoWebhookPayload
	if err := json.Unmarshal(payload, &parsed); err != nil {
		return WebhookEvent{}, fmt.Errorf("%w: %w", ErrInvalidPayload, err)
	}
	if strings.TrimSpace(parsed.EventID) == "" || strings.TrimSpace(parsed.OrderNumber) == "" {
		return WebhookEvent{}, fmt.Errorf("%w: missing event_id or order_number", ErrInvalidPayload)
	}

	return WebhookEvent{
		EventID:     parsed.EventID,
		OrderNumber: parsed.OrderNumber,
		EventType:   parsed.EventType,
		Paid:        parsed.EventType == "payment.succeeded",
	}, nil
}
