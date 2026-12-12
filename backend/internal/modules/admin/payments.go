package admin

import (
	"context"
	"errors"
	"fmt"
	"regexp"
	"slices"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/king-cigar/backend/internal/modules/payment"
	"github.com/king-cigar/backend/internal/sqlcgen"
)

var providerCodePattern = regexp.MustCompile(`^[a-z0-9][a-z0-9_-]{1,39}$`)

// PaymentChannel represents a configured payment gateway with masked credential status.
type PaymentChannel struct {
	ID                  int64             `json:"id" doc:"Internal provider record ID"`
	Code                string            `json:"code" doc:"Unique lowercase provider code"`
	DisplayName         string            `json:"display_name" doc:"Customer-facing gateway name"`
	ProviderType        string            `json:"provider_type" doc:"Provider driver type"`
	Mode                string            `json:"mode" doc:"Operating mode (sandbox or live)"`
	IsEnabled           bool              `json:"is_enabled" doc:"Whether channel is enabled for checkout or webhooks"`
	IsActive            bool              `json:"is_active" doc:"Whether channel is the active checkout provider"`
	CheckoutBaseURL     string            `json:"checkout_base_url" doc:"Hosted checkout redirect URL"`
	APIBaseURL          string            `json:"api_base_url" doc:"Provider API base URL"`
	PublicKey           string            `json:"public_key" doc:"Publishable key or Client ID"`
	HasSecretKey        bool              `json:"has_secret_key" doc:"True when a secret key is stored"`
	SecretKeyMasked     string            `json:"secret_key_masked" doc:"Redacted secret key preview"`
	HasWebhookSecret    bool              `json:"has_webhook_secret" doc:"True when a webhook signing secret is stored"`
	WebhookSecretMasked string            `json:"webhook_secret_masked" doc:"Redacted webhook secret preview"`
	WebhookPath         string            `json:"webhook_path" doc:"Relative webhook callback endpoint"`
	SupportedCurrencies []string          `json:"supported_currencies" nullable:"false" doc:"Enabled ISO-4217 currencies"`
	Config              map[string]string `json:"config" nullable:"false" doc:"Non-secret gateway options"`
	SortOrder           int32             `json:"sort_order" doc:"Display ordering priority"`
	CreatedAt           time.Time         `json:"created_at" doc:"Creation UTC timestamp"`
	UpdatedAt           time.Time         `json:"updated_at" doc:"Last update UTC timestamp"`
}

// CreatePaymentChannelInput validates creation of a new pluggable payment channel.
type CreatePaymentChannelInput struct {
	Code                string            `json:"code" minLength:"2" maxLength:"40" doc:"Unique lowercase gateway code"`
	DisplayName         string            `json:"display_name" minLength:"2" maxLength:"100" doc:"Gateway display name"`
	ProviderType        string            `json:"provider_type" enum:"hosted_demo,alipay_global,wechat_global,stripe,paypal,custom_hosted,manual_im" doc:"Provider driver"`
	Mode                string            `json:"mode" default:"sandbox" enum:"sandbox,live" doc:"Operating mode"`
	IsEnabled           bool              `json:"is_enabled" default:"true" doc:"Enable channel after creation"`
	CheckoutBaseURL     string            `json:"checkout_base_url" maxLength:"500" doc:"Optional external hosted checkout URL"`
	APIBaseURL          string            `json:"api_base_url" maxLength:"500" doc:"Optional provider API URL"`
	PublicKey           string            `json:"public_key" maxLength:"500" doc:"Publishable key or Client ID"`
	SecretKey           string            `json:"secret_key" maxLength:"500" doc:"Encrypted/stored API secret key"`
	WebhookSecret       string            `json:"webhook_secret" maxLength:"500" doc:"Webhook signing secret"`
	SupportedCurrencies []string          `json:"supported_currencies" doc:"Supported 3-letter ISO-4217 currency codes"`
	Config              map[string]string `json:"config" doc:"Additional non-secret configuration keys"`
	SortOrder           int32             `json:"sort_order" default:"10" doc:"Display sort order"`
}

// UpdatePaymentChannelInput selectively updates payment channel credentials, endpoints, and flags.
type UpdatePaymentChannelInput struct {
	DisplayName         *string            `json:"display_name,omitempty" minLength:"2" maxLength:"100" doc:"Updated display name"`
	ProviderType        *string            `json:"provider_type,omitempty" enum:"hosted_demo,alipay_global,wechat_global,stripe,paypal,custom_hosted,manual_im" doc:"Updated driver"`
	Mode                *string            `json:"mode,omitempty" enum:"sandbox,live" doc:"Updated operating mode"`
	IsEnabled           *bool              `json:"is_enabled,omitempty" doc:"Toggle channel availability"`
	CheckoutBaseURL     *string            `json:"checkout_base_url,omitempty" maxLength:"500" doc:"Updated hosted checkout URL"`
	APIBaseURL          *string            `json:"api_base_url,omitempty" maxLength:"500" doc:"Updated API URL"`
	PublicKey           *string            `json:"public_key,omitempty" maxLength:"500" doc:"Updated publishable key or Client ID"`
	SecretKey           *string            `json:"secret_key,omitempty" maxLength:"500" doc:"New secret key (omit or blank to keep existing)"`
	ClearSecretKey      bool               `json:"clear_secret_key,omitempty" doc:"Clear stored API secret key"`
	WebhookSecret       *string            `json:"webhook_secret,omitempty" maxLength:"500" doc:"New webhook secret (omit or blank to keep existing)"`
	ClearWebhookSecret  bool               `json:"clear_webhook_secret,omitempty" doc:"Clear stored webhook secret"`
	SupportedCurrencies *[]string          `json:"supported_currencies,omitempty" doc:"Updated supported currency codes"`
	Config              *map[string]string `json:"config,omitempty" doc:"Replacement non-secret options"`
	SortOrder           *int32             `json:"sort_order,omitempty" doc:"Updated sort order"`
}

// ListPaymentChannels lists all configured payment channels with masked secrets.
func (s *Service) ListPaymentChannels(ctx context.Context) ([]PaymentChannel, error) {
	if s.pool == nil {
		return make([]PaymentChannel, 0), nil
	}

	rows, err := sqlcgen.New(s.pool).ListPaymentProviders(ctx)
	if err != nil {
		return nil, fmt.Errorf("list payment providers: %w", err)
	}

	out := make([]PaymentChannel, 0, len(rows))
	for _, r := range rows {
		out = append(out, mapPaymentChannel(r))
	}
	return out, nil
}

// CreatePaymentChannel validates and persists a new payment provider configuration.
func (s *Service) CreatePaymentChannel(ctx context.Context, in CreatePaymentChannelInput) (PaymentChannel, error) {
	if s.pool == nil {
		return PaymentChannel{}, ErrNotFound
	}

	code := strings.ToLower(strings.TrimSpace(in.Code))
	if !providerCodePattern.MatchString(code) {
		return PaymentChannel{}, fmt.Errorf("%w: code must be 2..40 lowercase alphanumeric, '_' or '-' characters", ErrInvalidInput)
	}
	displayName := strings.TrimSpace(in.DisplayName)
	if displayName == "" {
		return PaymentChannel{}, fmt.Errorf("%w: display_name is required", ErrInvalidInput)
	}

	currencies := normalizeCurrencies(in.SupportedCurrencies)
	cfgBytes, err := marshalStringMap(in.Config)
	if err != nil {
		return PaymentChannel{}, fmt.Errorf("%w: invalid config map", ErrInvalidInput)
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return PaymentChannel{}, fmt.Errorf("begin create payment provider tx: %w", err)
	}
	defer func() {
		_ = tx.Rollback(ctx)
	}()

	qtx := sqlcgen.New(tx)
	row, err := qtx.InsertPaymentProvider(ctx, sqlcgen.InsertPaymentProviderParams{
		Code:                code,
		DisplayName:         displayName,
		ProviderType:        in.ProviderType,
		Mode:                in.Mode,
		IsEnabled:           in.IsEnabled,
		CheckoutBaseUrl:     strings.TrimSpace(in.CheckoutBaseURL),
		ApiBaseUrl:          strings.TrimSpace(in.APIBaseURL),
		PublicKey:           strings.TrimSpace(in.PublicKey),
		SecretKey:           strings.TrimSpace(in.SecretKey),
		WebhookSecret:       strings.TrimSpace(in.WebhookSecret),
		SupportedCurrencies: currencies,
		ConfigJson:          cfgBytes,
		SortOrder:           in.SortOrder,
	})
	if err != nil {
		if isUniqueViolation(err) {
			return PaymentChannel{}, fmt.Errorf("%w: payment provider %q already exists", ErrConflict, code)
		}
		return PaymentChannel{}, fmt.Errorf("insert payment provider: %w", err)
	}

	if err := recordAudit(
		ctx,
		qtx,
		"payment_provider.created",
		"payment_provider",
		row.Code,
		"Added payment channel "+row.DisplayName,
		map[string]string{
			"code":          row.Code,
			"provider_type": row.ProviderType,
			"mode":          row.Mode,
		},
	); err != nil {
		return PaymentChannel{}, err
	}

	if err := tx.Commit(ctx); err != nil {
		return PaymentChannel{}, fmt.Errorf("commit create payment provider tx: %w", err)
	}

	return mapPaymentChannel(row), nil
}

// UpdatePaymentChannel updates gateway metadata, URLs, and credentials while preserving unspecified secrets.
func (s *Service) UpdatePaymentChannel(ctx context.Context, code string, in UpdatePaymentChannelInput) (PaymentChannel, error) {
	if s.pool == nil {
		return PaymentChannel{}, ErrNotFound
	}
	cleanedCode := strings.ToLower(strings.TrimSpace(code))
	if cleanedCode == "" {
		return PaymentChannel{}, ErrInvalidInput
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return PaymentChannel{}, fmt.Errorf("begin update payment provider tx: %w", err)
	}
	defer func() {
		_ = tx.Rollback(ctx)
	}()

	qtx := sqlcgen.New(tx)
	curr, err := qtx.GetPaymentProviderByCodeForUpdate(ctx, cleanedCode)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return PaymentChannel{}, ErrNotFound
		}
		return PaymentChannel{}, fmt.Errorf("lock payment provider %s: %w", cleanedCode, err)
	}

	displayName := curr.DisplayName
	if in.DisplayName != nil {
		displayName = strings.TrimSpace(*in.DisplayName)
	}
	if displayName == "" {
		return PaymentChannel{}, fmt.Errorf("%w: display_name cannot be empty", ErrInvalidInput)
	}

	providerType := curr.ProviderType
	if in.ProviderType != nil {
		providerType = *in.ProviderType
	}
	mode := curr.Mode
	if in.Mode != nil {
		mode = *in.Mode
	}
	isEnabled := curr.IsEnabled
	if in.IsEnabled != nil {
		isEnabled = *in.IsEnabled
	}
	if curr.IsActive && !isEnabled {
		return PaymentChannel{}, fmt.Errorf("%w: cannot disable the currently active checkout channel", ErrConflict)
	}

	checkoutURL := curr.CheckoutBaseUrl
	if in.CheckoutBaseURL != nil {
		checkoutURL = strings.TrimSpace(*in.CheckoutBaseURL)
	}
	apiURL := curr.ApiBaseUrl
	if in.APIBaseURL != nil {
		apiURL = strings.TrimSpace(*in.APIBaseURL)
	}
	publicKey := curr.PublicKey
	if in.PublicKey != nil {
		publicKey = strings.TrimSpace(*in.PublicKey)
	}

	secretKey := curr.SecretKey
	if in.ClearSecretKey {
		secretKey = ""
	} else if in.SecretKey != nil && strings.TrimSpace(*in.SecretKey) != "" {
		secretKey = strings.TrimSpace(*in.SecretKey)
	}

	webhookSecret := curr.WebhookSecret
	if in.ClearWebhookSecret {
		webhookSecret = ""
	} else if in.WebhookSecret != nil && strings.TrimSpace(*in.WebhookSecret) != "" {
		webhookSecret = strings.TrimSpace(*in.WebhookSecret)
	}

	currencies := curr.SupportedCurrencies
	if in.SupportedCurrencies != nil {
		currencies = normalizeCurrencies(*in.SupportedCurrencies)
	}

	cfgBytes := curr.ConfigJson
	if in.Config != nil {
		encoded, encErr := marshalStringMap(*in.Config)
		if encErr != nil {
			return PaymentChannel{}, fmt.Errorf("%w: invalid config map", ErrInvalidInput)
		}
		cfgBytes = encoded
	}

	if curr.IsActive {
		candidate := payment.ConfigFromRow(curr)
		candidate.ProviderType, candidate.Mode = providerType, mode
		candidate.CheckoutBaseURL, candidate.APIBaseURL = checkoutURL, apiURL
		candidate.SecretKey, candidate.WebhookSecret = secretKey, webhookSecret
		candidate.SupportedCurrencies = currencies
		candidate.Config = payment.ParseStringMapJSON(cfgBytes)
		if err := s.validateActiveChannel(ctx, candidate); err != nil {
			return PaymentChannel{}, err
		}
	}

	sortOrder := curr.SortOrder
	if in.SortOrder != nil {
		sortOrder = *in.SortOrder
	}

	row, err := qtx.UpdatePaymentProvider(ctx, sqlcgen.UpdatePaymentProviderParams{
		Code:                cleanedCode,
		DisplayName:         displayName,
		ProviderType:        providerType,
		Mode:                mode,
		IsEnabled:           isEnabled,
		CheckoutBaseUrl:     checkoutURL,
		ApiBaseUrl:          apiURL,
		PublicKey:           publicKey,
		SecretKey:           secretKey,
		WebhookSecret:       webhookSecret,
		SupportedCurrencies: currencies,
		ConfigJson:          cfgBytes,
		SortOrder:           sortOrder,
	})
	if err != nil {
		return PaymentChannel{}, fmt.Errorf("update payment provider %s: %w", cleanedCode, err)
	}

	if err := recordAudit(
		ctx,
		qtx,
		"payment_provider.updated",
		"payment_provider",
		row.Code,
		"Updated payment channel "+row.DisplayName,
		map[string]string{
			"code":       row.Code,
			"mode":       row.Mode,
			"is_enabled": fmt.Sprintf("%t", row.IsEnabled),
		},
	); err != nil {
		return PaymentChannel{}, err
	}

	if err := tx.Commit(ctx); err != nil {
		return PaymentChannel{}, fmt.Errorf("commit update payment provider tx: %w", err)
	}

	return mapPaymentChannel(row), nil
}

// ActivatePaymentChannel switches the live checkout payment gateway atomically inside a transaction.
func (s *Service) ActivatePaymentChannel(ctx context.Context, code string) (PaymentChannel, error) {
	if s.pool == nil {
		return PaymentChannel{}, ErrNotFound
	}
	cleanedCode := strings.ToLower(strings.TrimSpace(code))
	if cleanedCode == "" {
		return PaymentChannel{}, ErrInvalidInput
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return PaymentChannel{}, fmt.Errorf("begin activate payment provider tx: %w", err)
	}
	defer func() {
		_ = tx.Rollback(ctx)
	}()

	qtx := sqlcgen.New(tx)
	target, err := qtx.GetPaymentProviderByCodeForUpdate(ctx, cleanedCode)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return PaymentChannel{}, ErrNotFound
		}
		return PaymentChannel{}, fmt.Errorf("lock payment provider %s: %w", cleanedCode, err)
	}
	if !target.IsEnabled {
		return PaymentChannel{}, fmt.Errorf("%w: enable channel %q before activating it", ErrConflict, cleanedCode)
	}
	if err := s.validateActiveChannel(ctx, payment.ConfigFromRow(target)); err != nil {
		return PaymentChannel{}, err
	}

	if err := qtx.DeactivateAllPaymentProviders(ctx); err != nil {
		return PaymentChannel{}, fmt.Errorf("deactivate previous payment provider: %w", err)
	}

	activated, err := qtx.ActivatePaymentProviderByCode(ctx, cleanedCode)
	if err != nil {
		return PaymentChannel{}, fmt.Errorf("activate payment provider %s: %w", cleanedCode, err)
	}

	if err := recordAudit(
		ctx,
		qtx,
		"payment_provider.activated",
		"payment_provider",
		activated.Code,
		"Activated payment channel "+activated.DisplayName,
		map[string]string{
			"code":          activated.Code,
			"provider_type": activated.ProviderType,
			"mode":          activated.Mode,
		},
	); err != nil {
		return PaymentChannel{}, err
	}

	if err := tx.Commit(ctx); err != nil {
		return PaymentChannel{}, fmt.Errorf("commit activate payment provider tx: %w", err)
	}

	return mapPaymentChannel(activated), nil
}

// TestPaymentChannel verifies stored gateway configuration and executes a checkout session dry-run.
func (s *Service) TestPaymentChannel(ctx context.Context, code string) (payment.DiagnosticResult, error) {
	if s.pool == nil {
		return payment.DiagnosticResult{}, ErrNotFound
	}
	cleanedCode := strings.ToLower(strings.TrimSpace(code))
	row, err := sqlcgen.New(s.pool).GetPaymentProviderByCode(ctx, cleanedCode)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return payment.DiagnosticResult{}, ErrNotFound
		}
		return payment.DiagnosticResult{}, fmt.Errorf("load payment provider %s: %w", cleanedCode, err)
	}

	return payment.TestProviderConfig(ctx, payment.ConfigFromRow(row), s.fallbackWebhookSecret), nil
}

// DeletePaymentChannel removes a non-active, non-built-in payment gateway.
func (s *Service) DeletePaymentChannel(ctx context.Context, code string) error {
	if s.pool == nil {
		return ErrNotFound
	}
	cleanedCode := strings.ToLower(strings.TrimSpace(code))
	if cleanedCode == payment.TypeHostedDemo {
		return fmt.Errorf("%w: built-in hosted_demo channel cannot be deleted", ErrConflict)
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return fmt.Errorf("begin delete payment provider tx: %w", err)
	}
	defer func() {
		_ = tx.Rollback(ctx)
	}()

	qtx := sqlcgen.New(tx)
	curr, err := qtx.GetPaymentProviderByCodeForUpdate(ctx, cleanedCode)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return ErrNotFound
		}
		return fmt.Errorf("lock payment provider %s: %w", cleanedCode, err)
	}
	if curr.IsActive {
		return fmt.Errorf("%w: activate another channel before deleting %q", ErrConflict, cleanedCode)
	}

	if err := qtx.DeletePaymentProviderByCode(ctx, cleanedCode); err != nil {
		return fmt.Errorf("delete payment provider %s: %w", cleanedCode, err)
	}

	if err := recordAudit(
		ctx,
		qtx,
		"payment_provider.deleted",
		"payment_provider",
		cleanedCode,
		"Deleted payment channel "+curr.DisplayName,
		map[string]string{"code": cleanedCode},
	); err != nil {
		return err
	}

	if err := tx.Commit(ctx); err != nil {
		return fmt.Errorf("commit delete payment provider tx: %w", err)
	}
	return nil
}

func mapPaymentChannel(r sqlcgen.PaymentProvider) PaymentChannel {
	currencies := append([]string(nil), r.SupportedCurrencies...)
	if len(currencies) == 0 {
		currencies = []string{"HKD", "USD"}
	}

	return PaymentChannel{
		ID:                  r.ID,
		Code:                strings.ToLower(strings.TrimSpace(r.Code)),
		DisplayName:         r.DisplayName,
		ProviderType:        r.ProviderType,
		Mode:                r.Mode,
		IsEnabled:           r.IsEnabled,
		IsActive:            r.IsActive,
		CheckoutBaseURL:     r.CheckoutBaseUrl,
		APIBaseURL:          r.ApiBaseUrl,
		PublicKey:           r.PublicKey,
		HasSecretKey:        strings.TrimSpace(r.SecretKey) != "",
		SecretKeyMasked:     payment.MaskSecret(r.SecretKey),
		HasWebhookSecret:    strings.TrimSpace(r.WebhookSecret) != "",
		WebhookSecretMasked: payment.MaskSecret(r.WebhookSecret),
		WebhookPath:         "/v1/payments/webhooks/" + strings.ToLower(strings.TrimSpace(r.Code)),
		SupportedCurrencies: currencies,
		Config:              payment.ParseStringMapJSON(r.ConfigJson),
		SortOrder:           r.SortOrder,
		CreatedAt:           r.CreatedAt.UTC(),
		UpdatedAt:           r.UpdatedAt.UTC(),
	}
}

func normalizeCurrencies(in []string) []string {
	out := make([]string, 0, len(in))
	for _, raw := range in {
		code := strings.ToUpper(strings.TrimSpace(raw))
		if len(code) != 3 || slices.Contains(out, code) {
			continue
		}
		out = append(out, code)
	}
	if len(out) == 0 {
		return []string{"HKD", "USD"}
	}
	return out
}

// Run the same local diagnostics when activating and when editing the active channel.
// An incomplete draft can still be saved on an inactive channel.
func (s *Service) validateActiveChannel(ctx context.Context, cfg payment.GatewayConfig) error {
	if !slices.Contains(cfg.SupportedCurrencies, "HKD") || !slices.Contains(cfg.SupportedCurrencies, "USD") {
		return fmt.Errorf("%w: the active payment channel must support both HKD and USD", ErrInvalidInput)
	}
	if cfg.ProviderType != payment.TypeHostedDemo && cfg.ProviderType != payment.TypeManualIM &&
		(!strings.EqualFold(strings.TrimSpace(cfg.Config["redirect_external"]), "true") || !payment.ValidCheckoutURL(cfg.CheckoutBaseURL)) {
		return fmt.Errorf("%w: enable hosted checkout and configure a secure checkout URL", ErrInvalidInput)
	}
	result := payment.TestProviderConfig(ctx, cfg, s.fallbackWebhookSecret)
	for _, check := range result.Checks {
		if check.Status == "fail" {
			return fmt.Errorf("%w: %s", ErrInvalidInput, check.Message)
		}
	}
	return nil
}
