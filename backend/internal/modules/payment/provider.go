// Package payment defines the pluggable PaymentProvider contract and webhook verification models.
package payment

import (
	"context"
	"errors"
)

var (
	// ErrInvalidSignature indicates a webhook signature failed cryptographic verification.
	ErrInvalidSignature = errors.New("invalid webhook signature")
	// ErrInvalidPayload indicates a webhook body was malformed.
	ErrInvalidPayload = errors.New("invalid webhook payload")
	// ErrProviderNotFound indicates a requested payment provider does not exist or is disabled.
	ErrProviderNotFound = errors.New("payment provider not found")
)

// SessionRequest carries order details needed to initialize a hosted payment session.
type SessionRequest struct {
	OrderNumber   string
	AmountMinor   int64
	Currency      string
	CustomerEmail string
	Locale        string
}

// Session represents an initialized checkout payment session.
type Session struct {
	Provider   string
	SessionURL string
}

// WebhookEvent represents a verified payment provider callback event.
type WebhookEvent struct {
	EventID     string
	OrderNumber string
	EventType   string
	Paid        bool
	AmountMinor *int64
	Currency    string
}

// Provider abstracts external payment gateways so order logic remains decoupled from specific SDKs.
type Provider interface {
	Name() string
	CreateSession(ctx context.Context, req SessionRequest) (Session, error)
	VerifyWebhook(signature string, payload []byte) (WebhookEvent, error)
}

// Resolver supplies the active checkout Provider and looks up providers by code for webhook callbacks.
type Resolver interface {
	ActiveProvider(ctx context.Context) (Provider, error)
	ProviderByCode(ctx context.Context, code string) (Provider, error)
}

// StaticResolver wraps a single Provider for tests and offline OpenAPI generation.
type StaticResolver struct {
	provider Provider
}

// NewStaticResolver builds a StaticResolver returning the provided Provider when matching its Name.
func NewStaticResolver(p Provider) *StaticResolver {
	return &StaticResolver{provider: p}
}

// ActiveProvider returns the wrapped Provider.
func (r *StaticResolver) ActiveProvider(_ context.Context) (Provider, error) {
	if r == nil || r.provider == nil {
		return nil, ErrProviderNotFound
	}
	return r.provider, nil
}

// ProviderByCode returns the wrapped Provider when code matches its Name.
func (r *StaticResolver) ProviderByCode(_ context.Context, code string) (Provider, error) {
	if r == nil || r.provider == nil || r.provider.Name() != code {
		return nil, ErrProviderNotFound
	}
	return r.provider, nil
}
