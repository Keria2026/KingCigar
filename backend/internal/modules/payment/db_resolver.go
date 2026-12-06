package payment

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"maps"
	"strings"

	"github.com/jackc/pgx/v5"

	"github.com/king-cigar/backend/internal/sqlcgen"
)

// ProviderRepository defines the persistence contract required by DBResolver.
type ProviderRepository interface {
	GetActivePaymentProvider(ctx context.Context) (sqlcgen.PaymentProvider, error)
	GetPaymentProviderByCode(ctx context.Context, code string) (sqlcgen.PaymentProvider, error)
}

// DBResolver resolves checkout and webhook payment providers from PostgreSQL configuration.
type DBResolver struct {
	repo                  ProviderRepository
	fallbackWebhookSecret string
}

// NewDBResolver constructs a DBResolver backed by PostgreSQL queries.
func NewDBResolver(repo ProviderRepository, fallbackWebhookSecret string) *DBResolver {
	return &DBResolver{
		repo:                  repo,
		fallbackWebhookSecret: fallbackWebhookSecret,
	}
}

// ActiveProvider loads the single active, enabled checkout provider, defaulting to hosted_demo if unset.
func (r *DBResolver) ActiveProvider(ctx context.Context) (Provider, error) {
	if r == nil || r.repo == nil {
		return NewHostedDemoProvider(r.fallbackWebhookSecret), nil
	}

	row, err := r.repo.GetActivePaymentProvider(ctx)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return NewHostedDemoProvider(r.fallbackWebhookSecret), nil
		}
		return nil, fmt.Errorf("lookup active payment provider: %w", err)
	}

	return BuildProvider(ConfigFromRow(row), r.fallbackWebhookSecret)
}

// ProviderByCode loads an enabled payment provider matching code for incoming webhook callbacks.
func (r *DBResolver) ProviderByCode(ctx context.Context, code string) (Provider, error) {
	cleaned := strings.ToLower(strings.TrimSpace(code))
	if cleaned == "" {
		return nil, ErrProviderNotFound
	}
	if r == nil || r.repo == nil {
		if cleaned == hostedDemoName {
			return NewHostedDemoProvider(r.fallbackWebhookSecret), nil
		}
		return nil, ErrProviderNotFound
	}

	row, err := r.repo.GetPaymentProviderByCode(ctx, cleaned)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrProviderNotFound
		}
		return nil, fmt.Errorf("lookup payment provider %s: %w", cleaned, err)
	}
	if !row.IsEnabled {
		return nil, ErrProviderNotFound
	}

	return BuildProvider(ConfigFromRow(row), r.fallbackWebhookSecret)
}

// ConfigFromRow converts a sqlcgen.PaymentProvider record into a GatewayConfig value.
func ConfigFromRow(row sqlcgen.PaymentProvider) GatewayConfig {
	return GatewayConfig{
		Code:                strings.ToLower(strings.TrimSpace(row.Code)),
		DisplayName:         row.DisplayName,
		ProviderType:        row.ProviderType,
		Mode:                row.Mode,
		IsEnabled:           row.IsEnabled,
		IsActive:            row.IsActive,
		CheckoutBaseURL:     row.CheckoutBaseUrl,
		APIBaseURL:          row.ApiBaseUrl,
		PublicKey:           row.PublicKey,
		SecretKey:           row.SecretKey,
		WebhookSecret:       row.WebhookSecret,
		SupportedCurrencies: append([]string(nil), row.SupportedCurrencies...),
		Config:              ParseStringMapJSON(row.ConfigJson),
	}
}

// ParseStringMapJSON unmarshals a JSON object into a normalized string map.
func ParseStringMapJSON(raw []byte) map[string]string {
	out := make(map[string]string)
	if len(raw) == 0 {
		return out
	}

	var decoded map[string]any
	if err := json.Unmarshal(raw, &decoded); err != nil {
		return out
	}
	for k, v := range decoded {
		key := strings.TrimSpace(k)
		if key == "" || v == nil {
			continue
		}
		out[key] = fmt.Sprint(v)
	}
	return maps.Clone(out)
}
