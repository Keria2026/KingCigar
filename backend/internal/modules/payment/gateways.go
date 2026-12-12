package payment

import (
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"net/url"
	"slices"
	"strconv"
	"strings"
	"time"

	"github.com/king-cigar/backend/internal/platform/i18n"
)

const (
	// TypeHostedDemo identifies the built-in local hosted demo payment provider.
	TypeHostedDemo = "hosted_demo"
	// TypeAlipayGlobal identifies an Alipay+ cross-border checkout gateway.
	TypeAlipayGlobal = "alipay_global"
	// TypeWechatGlobal identifies a WeChat Pay cross-border checkout gateway.
	TypeWechatGlobal = "wechat_global"
	// TypeStripe identifies a Stripe Hosted Checkout gateway configuration.
	TypeStripe = "stripe"
	// TypePayPal identifies a PayPal Commerce gateway configuration.
	TypePayPal = "paypal"
	// TypeCustomHosted identifies any custom external hosted payment gateway.
	TypeCustomHosted = "custom_hosted"
	// TypeManualIM identifies a personal account settled by customer service over Telegram or WhatsApp.
	TypeManualIM = "manual_im"

	// ModeSandbox indicates test/sandbox credentials are active.
	ModeSandbox = "sandbox"
	// ModeLive indicates production live credentials are active.
	ModeLive = "live"
)

// GatewayConfig holds persisted payment gateway configuration resolved at runtime.
type GatewayConfig struct {
	Code                string
	DisplayName         string
	ProviderType        string
	Mode                string
	IsEnabled           bool
	IsActive            bool
	CheckoutBaseURL     string
	APIBaseURL          string
	PublicKey           string
	SecretKey           string
	WebhookSecret       string
	SupportedCurrencies []string
	Config              map[string]string
}

// DiagnosticCheck summarizes one configuration verification step returned by TestProviderConfig.
type DiagnosticCheck struct {
	Name    string `json:"name" doc:"Diagnostic check identifier"`
	Status  string `json:"status" enum:"pass,warning,fail" doc:"Diagnostic outcome status"`
	Message string `json:"message" doc:"Human-readable diagnostic summary without secrets"`
}

// DiagnosticResult contains the outcome of verifying a payment gateway configuration.
type DiagnosticResult struct {
	OK               bool              `json:"ok" doc:"True when no diagnostic check failed"`
	SampleSessionURL string            `json:"sample_session_url" doc:"Sample checkout session URL generated cleanly"`
	Checks           []DiagnosticCheck `json:"checks" nullable:"false" doc:"Individual configuration checks"`
}

// HostedGatewayProvider implements Provider for Alipay+, WeChat Pay, Stripe, PayPal, and custom hosted redirect gateways.
type HostedGatewayProvider struct {
	cfg GatewayConfig
}

// NewHostedGatewayProvider constructs a HostedGatewayProvider from GatewayConfig.
func NewHostedGatewayProvider(cfg GatewayConfig) *HostedGatewayProvider {
	return &HostedGatewayProvider{cfg: cfg}
}

// Name returns the configured gateway code.
func (p *HostedGatewayProvider) Name() string {
	return p.cfg.Code
}

// CreateSession generates a hosted checkout URL without handling raw PAN/CVV card data.
func (p *HostedGatewayProvider) CreateSession(_ context.Context, req SessionRequest) (Session, error) {
	currency := strings.ToUpper(strings.TrimSpace(req.Currency))
	if !slices.Contains(p.cfg.SupportedCurrencies, currency) {
		return Session{}, fmt.Errorf("payment provider %s does not accept %s", p.cfg.Code, currency)
	}
	loc := i18n.NormalizeLocale(req.Locale)
	redirectExternal := strings.EqualFold(strings.TrimSpace(p.cfg.Config["redirect_external"]), "true")

	if redirectExternal && isValidHTTPURL(p.cfg.CheckoutBaseURL) {
		parsed, err := url.Parse(strings.TrimSpace(p.cfg.CheckoutBaseURL))
		if err == nil {
			query := parsed.Query()
			query.Set("provider", p.cfg.Code)
			query.Set("order", req.OrderNumber)
			query.Set("amount_minor", strconv.FormatInt(req.AmountMinor, 10))
			query.Set("currency", currency)
			query.Set("locale", loc)
			parsed.RawQuery = query.Encode()

			return Session{
				Provider:   p.cfg.Code,
				SessionURL: parsed.String(),
			}, nil
		}
	}

	sessionURL := fmt.Sprintf(
		"/%s/orders/track?order=%s&provider=%s",
		loc,
		url.QueryEscape(req.OrderNumber),
		url.QueryEscape(p.cfg.Code),
	)

	return Session{
		Provider:   p.cfg.Code,
		SessionURL: sessionURL,
	}, nil
}

// VerifyWebhook cryptographically verifies incoming webhook signatures and extracts order payment status.
func (p *HostedGatewayProvider) VerifyWebhook(signature string, payload []byte) (WebhookEvent, error) {
	secret := strings.TrimSpace(p.cfg.WebhookSecret)
	if secret == "" {
		return WebhookEvent{}, ErrInvalidSignature
	}

	switch p.cfg.ProviderType {
	case TypeStripe:
		if !verifyStripeSignature(signature, secret, payload) {
			return WebhookEvent{}, ErrInvalidSignature
		}
		return parseStripeWebhookPayload(payload)
	case TypeAlipayGlobal, TypeWechatGlobal, TypePayPal, TypeCustomHosted:
		if !verifyHexHMACSignature(signature, secret, payload) {
			return WebhookEvent{}, ErrInvalidSignature
		}
		event, err := parseGenericWebhookPayload(payload)
		if err == nil && event.Paid && event.AmountMinor == nil {
			return WebhookEvent{}, ErrInvalidPayload
		}
		return event, err
	default:
		return WebhookEvent{}, fmt.Errorf("%w: unsupported provider type %s", ErrProviderNotFound, p.cfg.ProviderType)
	}
}

// BuildProvider instantiates a concrete Provider implementation for a stored GatewayConfig.
func BuildProvider(cfg GatewayConfig, fallbackWebhookSecret string) (Provider, error) {
	code := strings.ToLower(strings.TrimSpace(cfg.Code))
	if code == "" {
		return nil, fmt.Errorf("%w: empty provider code", ErrProviderNotFound)
	}
	cfg.Code = code

	switch cfg.ProviderType {
	case TypeHostedDemo:
		secret := strings.TrimSpace(cfg.WebhookSecret)
		if secret == "" {
			secret = fallbackWebhookSecret
		}
		return NewHostedDemoProvider(secret), nil
	case TypeAlipayGlobal, TypeWechatGlobal, TypeStripe, TypePayPal, TypeCustomHosted:
		return NewHostedGatewayProvider(cfg), nil
	case TypeManualIM:
		return NewManualIMProvider(cfg), nil
	default:
		return nil, fmt.Errorf("%w: unknown provider type %q", ErrProviderNotFound, cfg.ProviderType)
	}
}

// MaskSecret redacts API keys and webhook secrets for safe display in admin responses.
func MaskSecret(raw string) string {
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" {
		return ""
	}
	if len(trimmed) <= 8 {
		return "****"
	}
	return trimmed[:4] + "****" + trimmed[len(trimmed)-4:]
}

// TestProviderConfig verifies non-network configuration readiness and runs a local session dry-run.
func TestProviderConfig(ctx context.Context, cfg GatewayConfig, fallbackWebhookSecret string) DiagnosticResult {
	checks := make([]DiagnosticCheck, 0, 5)
	addCheck := func(name, status, message string) {
		checks = append(checks, DiagnosticCheck{
			Name:    name,
			Status:  status,
			Message: message,
		})
	}

	switch cfg.ProviderType {
	case TypeHostedDemo, TypeAlipayGlobal, TypeWechatGlobal, TypeStripe, TypePayPal, TypeCustomHosted, TypeManualIM:
		addCheck("provider_type", "pass", "Supported gateway type: "+cfg.ProviderType)
	default:
		addCheck("provider_type", "fail", "Unsupported provider type: "+cfg.ProviderType)
	}

	if len(cfg.SupportedCurrencies) > 0 {
		addCheck("currencies", "pass", "Configured currencies: "+strings.Join(cfg.SupportedCurrencies, ", "))
	} else {
		addCheck("currencies", "fail", "At least one supported ISO-4217 currency is required")
	}

	redirectExternal := strings.EqualFold(strings.TrimSpace(cfg.Config["redirect_external"]), "true")
	checkoutURL := strings.TrimSpace(cfg.CheckoutBaseURL)
	apiURL := strings.TrimSpace(cfg.APIBaseURL)

	switch {
	case redirectExternal && !isValidHTTPURL(checkoutURL):
		addCheck("endpoints", "fail", "External redirect requires a valid http(s) Checkout Base URL")
	case checkoutURL != "" && !isValidHTTPURL(checkoutURL):
		addCheck("endpoints", "fail", "Checkout Base URL must start with http:// or https://")
	case apiURL != "" && !isValidHTTPURL(apiURL):
		addCheck("endpoints", "fail", "API Base URL must start with http:// or https://")
	default:
		addCheck("endpoints", "pass", "Endpoint URL format is valid")
	}

	if cfg.ProviderType != TypeHostedDemo && cfg.ProviderType != TypeManualIM {
		hasSecret := strings.TrimSpace(cfg.SecretKey) != ""
		hasWebhook := strings.TrimSpace(cfg.WebhookSecret) != ""
		switch {
		case hasSecret && hasWebhook:
			addCheck("credentials", "pass", "API secret key and webhook signing secret are configured")
		case cfg.Mode == ModeLive:
			addCheck("credentials", "fail", "Live mode requires both an API secret key and webhook signing secret")
		default:
			addCheck("credentials", "warning", "Sandbox mode active without full secrets; local fallback tracking flow will be used until configured")
		}
	}

	if cfg.ProviderType == TypeManualIM {
		if issue := ManualIMConfigIssue(cfg); issue != "" {
			addCheck("contacts", "fail", issue)
		} else {
			addCheck("contacts", "pass", "Customer service contacts: "+joinContactHandles(ManualIMContacts(cfg)))
		}
	}

	sampleURL := ""
	provider, buildErr := BuildProvider(cfg, fallbackWebhookSecret)
	if buildErr != nil {
		addCheck("session_dry_run", "fail", buildErr.Error())
	} else {
		sess, sessErr := provider.CreateSession(ctx, SessionRequest{
			OrderNumber:   "KC-TEST-0001",
			AmountMinor:   66341,
			Currency:      firstCurrencyOrDefault(cfg.SupportedCurrencies),
			CustomerEmail: "sandbox-check@example.com",
			Locale:        "zh",
		})
		if sessErr != nil {
			addCheck("session_dry_run", "fail", sessErr.Error())
		} else {
			sampleURL = sess.SessionURL
			addCheck("session_dry_run", "pass", "Generated checkout session URL for provider "+sess.Provider)
		}
	}

	ok := true
	for _, c := range checks {
		if c.Status == "fail" {
			ok = false
			break
		}
	}

	return DiagnosticResult{
		OK:               ok,
		SampleSessionURL: sampleURL,
		Checks:           checks,
	}
}

func firstCurrencyOrDefault(currencies []string) string {
	for _, c := range currencies {
		trimmed := strings.ToUpper(strings.TrimSpace(c))
		if len(trimmed) == 3 {
			return trimmed
		}
	}
	return "HKD"
}

// ValidCheckoutURL requires a TLS checkout endpoint outside a local test stack.
func ValidCheckoutURL(raw string) bool {
	u, err := url.Parse(raw)
	if err != nil || u.Hostname() == "" || u.User != nil {
		return false
	}
	return u.Scheme == "https" || (u.Scheme == "http" && (u.Hostname() == "localhost" || u.Hostname() == "127.0.0.1" || u.Hostname() == "::1"))
}

func isValidHTTPURL(raw string) bool {
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" {
		return false
	}
	parsed, err := url.Parse(trimmed)
	if err != nil {
		return false
	}
	if parsed.Host == "" {
		return false
	}
	return parsed.Scheme == "http" || parsed.Scheme == "https"
}

func verifyHexHMACSignature(signature, secret string, payload []byte) bool {
	cleaned := strings.TrimSpace(signature)
	cleaned = strings.TrimPrefix(cleaned, "sha256=")
	if cleaned == "" {
		return false
	}
	gotMAC, err := hex.DecodeString(cleaned)
	if err != nil {
		return false
	}
	mac := hmac.New(sha256.New, []byte(secret))
	_, _ = mac.Write(payload)
	expectedMAC := mac.Sum(nil)
	return hmac.Equal(gotMAC, expectedMAC)
}

func verifyStripeSignature(signature, secret string, payload []byte) bool {
	var timestamp string
	signatures := make([]string, 0, 2)
	for _, part := range strings.Split(signature, ",") {
		k, v, ok := strings.Cut(strings.TrimSpace(part), "=")
		if !ok {
			continue
		}
		switch strings.TrimSpace(k) {
		case "t":
			timestamp = strings.TrimSpace(v)
		case "v1":
			signatures = append(signatures, strings.TrimSpace(v))
		}
	}
	seconds, err := strconv.ParseInt(timestamp, 10, 64)
	now := time.Now().Unix()
	if err != nil || seconds < now-300 || seconds > now+300 || len(signatures) == 0 {
		return false
	}

	signedPayload := timestamp + "." + string(payload)
	mac := hmac.New(sha256.New, []byte(secret))
	_, _ = mac.Write([]byte(signedPayload))
	expectedMAC := mac.Sum(nil)

	for _, sig := range signatures {
		gotMAC, err := hex.DecodeString(sig)
		if err != nil {
			continue
		}
		if hmac.Equal(gotMAC, expectedMAC) {
			return true
		}
	}
	return false
}

type stripeWebhookEnvelope struct {
	ID   string `json:"id"`
	Type string `json:"type"`
	Data struct {
		Object struct {
			PaymentStatus     string            `json:"payment_status"`
			AmountTotal       *int64            `json:"amount_total"`
			AmountReceived    *int64            `json:"amount_received"`
			Currency          string            `json:"currency"`
			ClientReferenceID string            `json:"client_reference_id"`
			Metadata          map[string]string `json:"metadata"`
		} `json:"object"`
	} `json:"data"`
}

func parseStripeWebhookPayload(payload []byte) (WebhookEvent, error) {
	var e stripeWebhookEnvelope
	if err := json.Unmarshal(payload, &e); err != nil {
		return WebhookEvent{}, fmt.Errorf("%w: %w", ErrInvalidPayload, err)
	}
	obj := e.Data.Object
	number := strings.TrimSpace(obj.ClientReferenceID)
	if number == "" {
		number = strings.TrimSpace(obj.Metadata["order_number"])
	}
	ev := WebhookEvent{EventID: strings.TrimSpace(e.ID), OrderNumber: number, EventType: strings.TrimSpace(e.Type), Currency: strings.ToUpper(strings.TrimSpace(obj.Currency))}
	if ev.EventID == "" || number == "" || ev.EventType == "" {
		return WebhookEvent{}, ErrInvalidPayload
	}
	switch ev.EventType {
	case "checkout.session.completed", "checkout.session.async_payment_succeeded":
		ev.Paid = obj.PaymentStatus == "paid"
		ev.AmountMinor = obj.AmountTotal
	case "payment_intent.succeeded":
		ev.Paid = true
		ev.AmountMinor = obj.AmountReceived
	}
	if ev.Paid && (ev.AmountMinor == nil || *ev.AmountMinor < 0 || len(ev.Currency) != 3) {
		return WebhookEvent{}, ErrInvalidPayload
	}
	return ev, nil
}

func parseGenericWebhookPayload(payload []byte) (WebhookEvent, error) {
	var parsed hostedDemoWebhookPayload
	if err := json.Unmarshal(payload, &parsed); err != nil {
		return WebhookEvent{}, fmt.Errorf("%w: %w", ErrInvalidPayload, err)
	}
	if strings.TrimSpace(parsed.EventID) == "" || strings.TrimSpace(parsed.OrderNumber) == "" {
		return WebhookEvent{}, fmt.Errorf("%w: missing event_id or order_number", ErrInvalidPayload)
	}

	eventType := strings.TrimSpace(parsed.EventType)
	currency := strings.ToUpper(strings.TrimSpace(parsed.Currency))
	if eventType == "" || (parsed.AmountMinor == nil && currency != "") ||
		(parsed.AmountMinor != nil && (*parsed.AmountMinor < 0 || len(currency) != 3)) {
		return WebhookEvent{}, ErrInvalidPayload
	}
	paid := eventType == "payment.succeeded" ||
		eventType == "PAYMENT.CAPTURE.COMPLETED" ||
		eventType == "TRADE_SUCCESS"

	return WebhookEvent{
		EventID:     strings.TrimSpace(parsed.EventID),
		OrderNumber: strings.TrimSpace(parsed.OrderNumber),
		EventType:   eventType,
		Paid:        paid,
		AmountMinor: parsed.AmountMinor,
		Currency:    currency,
	}, nil
}
