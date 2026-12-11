// Package config loads and validates runtime configuration from environment variables.
package config

import (
	"errors"
	"fmt"
	"os"
	"strconv"
	"strings"
)

// Config holds validated runtime configuration for backend services.
type Config struct {
	AppEnv               string
	LogLevel             string
	APIHost              string
	APIPort              int
	CORSAllowedOrigins   []string
	DatabaseURL          string
	RedisURL             string
	S3Endpoint           string
	S3Region             string
	S3Bucket             string
	S3AccessKeyID        string
	S3SecretAccessKey    string
	MediaCDNBaseURL      string
	MediaUploads         bool
	SMTPHost             string
	SMTPPort             int
	SMTPFrom             string
	SMTPUsername         string
	SMTPPassword         string
	SMTPImplicitTLS      bool
	DefaultLocale        string
	DefaultCurrency      string
	WebhookSecret        string
	AuthSecret           string
	PrimaryAdminPassword string
	TurnstileSecretKey   string
}

// ListenAddr returns the host:port address for the HTTP server.
func (c Config) ListenAddr() string {
	return fmt.Sprintf("%s:%d", c.APIHost, c.APIPort)
}

// Load parses environment variables and fails fast when required settings are invalid.
func Load() (Config, error) {
	apiPort, err := parsePort(envOrDefault("API_PORT", "8082"), "API_PORT")
	if err != nil {
		return Config{}, err
	}

	smtpPort, err := parsePort(envOrDefault("SMTP_PORT", "11025"), "SMTP_PORT")
	if err != nil {
		return Config{}, err
	}

	smtpImplicitTLS, err := strconv.ParseBool(envOrDefault("SMTP_IMPLICIT_TLS", "false"))
	if err != nil {
		return Config{}, fmt.Errorf("invalid SMTP_IMPLICIT_TLS: %w", err)
	}

	mediaUploads, err := strconv.ParseBool(envOrDefault("MEDIA_UPLOADS_ENABLED", "true"))
	if err != nil {
		return Config{}, fmt.Errorf("invalid MEDIA_UPLOADS_ENABLED: %w", err)
	}

	s3AccessKey := strings.TrimSpace(os.Getenv("S3_ACCESS_KEY_ID"))
	s3SecretKey := strings.TrimSpace(os.Getenv("S3_SECRET_ACCESS_KEY"))
	appEnv := envOrDefault("APP_ENV", "development")
	if appEnv == "development" {
		if s3AccessKey == "" {
			s3AccessKey = "minioadmin"
		}
		if s3SecretKey == "" {
			s3SecretKey = "minioadmin"
		}
	}

	cfg := Config{
		AppEnv:               appEnv,
		LogLevel:             envOrDefault("LOG_LEVEL", "info"),
		APIHost:              envOrDefault("API_HOST", "0.0.0.0"),
		APIPort:              apiPort,
		CORSAllowedOrigins:   parseCSV(envOrDefault("CORS_ALLOWED_ORIGINS", "http://localhost:3002,http://localhost:5175")),
		DatabaseURL:          strings.TrimSpace(os.Getenv("DATABASE_URL")),
		RedisURL:             envOrDefault("REDIS_URL", "redis://localhost:16379/0"),
		S3Endpoint:           strings.TrimRight(envOrDefault("S3_ENDPOINT", "http://localhost:19000"), "/"),
		S3Region:             envOrDefault("S3_REGION", "auto"),
		S3Bucket:             envOrDefault("S3_BUCKET", "king-cigar-media"),
		S3AccessKeyID:        s3AccessKey,
		S3SecretAccessKey:    s3SecretKey,
		MediaCDNBaseURL:      strings.TrimRight(envOrDefault("MEDIA_CDN_BASE_URL", "http://localhost:19000/king-cigar-media"), "/"),
		MediaUploads:         mediaUploads,
		SMTPHost:             envOrDefault("SMTP_HOST", "localhost"),
		SMTPPort:             smtpPort,
		SMTPFrom:             envOrDefault("SMTP_FROM", "concierge@cigarwharf.example"),
		SMTPUsername:         strings.TrimSpace(os.Getenv("SMTP_USERNAME")),
		SMTPPassword:         os.Getenv("SMTP_PASSWORD"),
		SMTPImplicitTLS:      smtpImplicitTLS,
		DefaultLocale:        envOrDefault("DEFAULT_LOCALE", "zh"),
		DefaultCurrency:      strings.ToUpper(envOrDefault("DEFAULT_CURRENCY", "CNY")),
		WebhookSecret:        envOrDefault("WEBHOOK_SECRET", "dev_king_cigar_webhook_secret_change_me"),
		AuthSecret:           envOrDefault("AUTH_SECRET", "dev_king_cigar_auth_secret_change_me"),
		PrimaryAdminPassword: os.Getenv("PRIMARY_ADMIN_PASSWORD"),
		TurnstileSecretKey:   strings.TrimSpace(os.Getenv("TURNSTILE_SECRET_KEY")),
	}

	if err := cfg.validate(); err != nil {
		return Config{}, err
	}

	return cfg, nil
}

func (c Config) validate() error {
	switch c.AppEnv {
	case "development", "staging", "production":
	default:
		return fmt.Errorf("invalid APP_ENV %q: must be development, staging, or production", c.AppEnv)
	}

	if (c.SMTPUsername == "") != (c.SMTPPassword == "") {
		return errors.New("SMTP_USERNAME and SMTP_PASSWORD must be set together")
	}
	if c.SMTPUsername != "" && !c.SMTPImplicitTLS {
		return errors.New("SMTP authentication requires SMTP_IMPLICIT_TLS=true")
	}

	if c.DatabaseURL == "" {
		return errors.New("DATABASE_URL is required")
	}

	if len(c.DefaultCurrency) != 3 {
		return fmt.Errorf("invalid DEFAULT_CURRENCY %q: must be 3-letter ISO-4217 code", c.DefaultCurrency)
	}

	if c.DefaultLocale == "" {
		return errors.New("DEFAULT_LOCALE is required")
	}

	if c.AppEnv == "production" && (c.WebhookSecret == "" || c.WebhookSecret == "dev_king_cigar_webhook_secret_change_me") {
		return errors.New("WEBHOOK_SECRET must be set to a unique secret in production")
	}

	if c.PrimaryAdminPassword != "" && (len(c.PrimaryAdminPassword) < 12 || len(c.PrimaryAdminPassword) > 72) {
		return errors.New("PRIMARY_ADMIN_PASSWORD must contain 12 to 72 bytes")
	}
	if c.AppEnv == "production" && (c.AuthSecret == "" || c.AuthSecret == "dev_king_cigar_auth_secret_change_me") {
		return errors.New("AUTH_SECRET must be set to a unique secret in production")
	}

	if c.AppEnv != "development" && c.TurnstileSecretKey == "" {
		return fmt.Errorf("TURNSTILE_SECRET_KEY is required when APP_ENV is %s", c.AppEnv)
	}

	return nil
}

func envOrDefault(key, fallback string) string {
	if v := strings.TrimSpace(os.Getenv(key)); v != "" {
		return v
	}
	return fallback
}

func parsePort(raw, name string) (int, error) {
	port, err := strconv.Atoi(raw)
	if err != nil || port < 1 || port > 65535 {
		return 0, fmt.Errorf("invalid %s %q: must be an integer between 1 and 65535", name, raw)
	}
	return port, nil
}

func parseCSV(raw string) []string {
	parts := strings.Split(raw, ",")
	out := make([]string, 0, len(parts))
	for _, part := range parts {
		trimmed := strings.TrimSpace(part)
		if trimmed != "" {
			out = append(out, trimmed)
		}
	}
	return out
}
