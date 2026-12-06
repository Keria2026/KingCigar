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
	t.Setenv("DEFAULT_LOCALE", "zh")
	t.Setenv("DEFAULT_CURRENCY", "cny")

	cfg, err := config.Load()
	if err != nil {
		t.Fatalf("unexpected Load error: %v", err)
	}
	if cfg.DefaultLocale != "zh" || cfg.DefaultCurrency != "CNY" {
		t.Fatalf("unexpected locale/currency: %s/%s", cfg.DefaultLocale, cfg.DefaultCurrency)
	}
	if cfg.ListenAddr() != "0.0.0.0:8082" {
		t.Fatalf("unexpected ListenAddr: %s", cfg.ListenAddr())
	}
}
