package payment

import (
	"context"
	"fmt"
	"net/url"
	"regexp"
	"strings"

	"github.com/king-cigar/backend/internal/platform/i18n"
)

const (
	manualIMTelegramKey = "telegram_username"
	manualIMWhatsAppKey = "whatsapp_number"
)

var (
	telegramUsernamePattern = regexp.MustCompile(`^[A-Za-z][A-Za-z0-9_]{4,31}$`)
	whatsAppNumberPattern   = regexp.MustCompile(`^[0-9]{8,15}$`)
)

// Contact is one instant messaging entry point customers use to settle a manual payment with customer service.
type Contact struct {
	Channel string `json:"channel" enum:"telegram,whatsapp" doc:"Instant messaging platform"`
	Handle  string `json:"handle" doc:"Customer service handle shown to the customer"`
	URL     string `json:"url" doc:"Chat deep link without a prefilled message"`
}

// ContactProvider is implemented by providers that settle payments through customer service chat.
type ContactProvider interface {
	PaymentContacts() []Contact
}

// ManualIMProvider settles orders by hand: customers pay a personal account after chatting with customer service.
type ManualIMProvider struct {
	cfg GatewayConfig
}

// NewManualIMProvider constructs a ManualIMProvider from GatewayConfig.
func NewManualIMProvider(cfg GatewayConfig) *ManualIMProvider {
	return &ManualIMProvider{cfg: cfg}
}

// Name returns the configured channel code.
func (p *ManualIMProvider) Name() string {
	return p.cfg.Code
}

// CreateSession returns the order tracking URL, where customers find the customer service entry points.
func (p *ManualIMProvider) CreateSession(_ context.Context, req SessionRequest) (Session, error) {
	loc := i18n.NormalizeLocale(req.Locale)

	return Session{
		Provider: p.cfg.Code,
		SessionURL: fmt.Sprintf(
			"/%s/orders/track?order=%s&email=%s&provider=%s",
			loc,
			url.QueryEscape(req.OrderNumber),
			url.QueryEscape(req.CustomerEmail),
			url.QueryEscape(p.cfg.Code),
		),
	}, nil
}

// VerifyWebhook rejects every callback because manual settlement has no gateway that could sign events.
func (p *ManualIMProvider) VerifyWebhook(_ string, _ []byte) (WebhookEvent, error) {
	return WebhookEvent{}, ErrInvalidSignature
}

// PaymentContacts lists the configured Telegram and WhatsApp customer service entry points.
func (p *ManualIMProvider) PaymentContacts() []Contact {
	return ManualIMContacts(p.cfg)
}

// ManualIMContacts derives customer service contacts from a manual channel configuration, skipping malformed handles.
func ManualIMContacts(cfg GatewayConfig) []Contact {
	contacts := make([]Contact, 0, 2)
	if username := NormalizeTelegramUsername(cfg.Config[manualIMTelegramKey]); username != "" {
		contacts = append(contacts, Contact{
			Channel: "telegram",
			Handle:  "@" + username,
			URL:     "https://t.me/" + username,
		})
	}
	if number := NormalizeWhatsAppNumber(cfg.Config[manualIMWhatsAppKey]); number != "" {
		contacts = append(contacts, Contact{
			Channel: "whatsapp",
			Handle:  "+" + number,
			URL:     "https://wa.me/" + number,
		})
	}
	return contacts
}

// ManualIMConfigIssue reports why a manual channel cannot offer customer service contacts, or "" when it can.
func ManualIMConfigIssue(cfg GatewayConfig) string {
	telegram := strings.TrimSpace(cfg.Config[manualIMTelegramKey])
	whatsapp := strings.TrimSpace(cfg.Config[manualIMWhatsAppKey])

	switch {
	case telegram != "" && NormalizeTelegramUsername(telegram) == "":
		return "Telegram username must be 5-32 letters, digits or underscores"
	case whatsapp != "" && NormalizeWhatsAppNumber(whatsapp) == "":
		return "WhatsApp number must include the country code (8-15 digits)"
	case len(ManualIMContacts(cfg)) == 0:
		return "Configure at least one Telegram username or WhatsApp number"
	default:
		return ""
	}
}

func joinContactHandles(contacts []Contact) string {
	handles := make([]string, 0, len(contacts))
	for _, c := range contacts {
		handles = append(handles, c.Handle)
	}
	return strings.Join(handles, ", ")
}

// NormalizeTelegramUsername extracts a bare Telegram username from a handle or t.me link, returning "" when malformed.
func NormalizeTelegramUsername(raw string) string {
	cleaned := strings.TrimSpace(raw)
	for _, prefix := range []string{"https://t.me/", "http://t.me/", "t.me/", "@"} {
		cleaned = strings.TrimPrefix(cleaned, prefix)
	}
	cleaned = strings.TrimSuffix(cleaned, "/")
	if !telegramUsernamePattern.MatchString(cleaned) {
		return ""
	}
	return cleaned
}

// NormalizeWhatsAppNumber reduces a phone number to the digits-only international form used by wa.me links.
func NormalizeWhatsAppNumber(raw string) string {
	digits := strings.Map(func(r rune) rune {
		if r >= '0' && r <= '9' {
			return r
		}
		return -1
	}, raw)
	if !whatsAppNumberPattern.MatchString(digits) {
		return ""
	}
	return digits
}
