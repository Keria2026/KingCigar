package config_test

import (
	"testing"

	"github.com/king-cigar/backend/internal/config"
)

func TestLoadValidation(t *testing.T) {
	t.Setenv("DATABASE_URL", "")
	if _, err := config.Load(); err == nil {
		t.Fatal("expected error when DATABASE_URL is missing")
	}

	t.Setenv("DATABASE_URL", "postgres://king_cigar:king_cigar_dev@localhost:15432/king_cigar?sslmode=disable")
	t.Setenv("APP_ENV", "development")
	t.Setenv("API_HOST", "")
	t.Setenv("API_PORT", "")
	t.Setenv("DEFAULT_LOCALE", "zh")
	t.Setenv("DEFAULT_CURRENCY", "hkd")

	cfg, err := config.Load()
	if err != nil {
		t.Fatalf("unexpected Load error: %v", err)
	}
	if cfg.DefaultLocale != "zh" || cfg.DefaultCurrency != "HKD" {
		t.Fatalf("unexpected locale/currency: %s/%s", cfg.DefaultLocale, cfg.DefaultCurrency)
	}
	if cfg.ListenAddr() != "0.0.0.0:8082" {
		t.Fatalf("unexpected ListenAddr: %s", cfg.ListenAddr())
	}
}

func TestTurnstileSecretRequiredOutsideDevelopment(t *testing.T) {
	t.Setenv("DATABASE_URL", "postgres://king_cigar:king_cigar_dev@localhost:15432/king_cigar?sslmode=disable")
	t.Setenv("APP_ENV", "staging")
	t.Setenv("TURNSTILE_SECRET_KEY", "")
	if _, err := config.Load(); err == nil {
		t.Fatal("expected error when TURNSTILE_SECRET_KEY is missing in staging")
	}

	t.Setenv("TURNSTILE_SECRET_KEY", "  secret-key  ")
	cfg, err := config.Load()
	if err != nil {
		t.Fatalf("unexpected Load error: %v", err)
	}
	if cfg.TurnstileSecretKey != "secret-key" {
		t.Fatalf("TurnstileSecretKey = %q", cfg.TurnstileSecretKey)
	}
}

func TestStartupRejectsInvalidSettings(t *testing.T) {
	t.Setenv("DATABASE_URL", "postgres://localhost/unused")
	t.Setenv("APP_ENV", "development")
	t.Setenv("SMTP_USERNAME", "")
	t.Setenv("SMTP_PASSWORD", "")
	t.Setenv("SMTP_IMPLICIT_TLS", "false")
	t.Setenv("AUTH_SECRET", "")
	t.Setenv("WEBHOOK_SECRET", "")
	for label, settings := range map[string]map[string]string{
		"api port": {"API_PORT": "65536"}, "smtp port": {"SMTP_PORT": "0"}, "tls": {"SMTP_IMPLICIT_TLS": "maybe"}, "uploads": {"MEDIA_UPLOADS_ENABLED": "maybe"},
		"environment": {"APP_ENV": "unknown"}, "missing password": {"SMTP_USERNAME": "shop"}, "insecure SMTP": {"SMTP_USERNAME": "shop", "SMTP_PASSWORD": "test"},
		"currency": {"DEFAULT_CURRENCY": "CNY"}, "webhook": {"APP_ENV": "production", "TURNSTILE_SECRET_KEY": "set"}, "primary login": {"PRIMARY_ADMIN_PASSWORD": "short"},
		"session signature": {"APP_ENV": "production", "TURNSTILE_SECRET_KEY": "set", "WEBHOOK_SECRET": "signing-key"},
	} {
		t.Run(label, func(t *testing.T) {
			for k, v := range settings {
				t.Setenv(k, v)
			}
			if _, err := config.Load(); err == nil {
				t.Error("invalid configuration accepted")
			}
		})
	}
}
