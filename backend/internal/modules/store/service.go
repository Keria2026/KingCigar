// Package store provides storefront metadata, locales, currencies, and Haitao shipping thresholds.
package store

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"

	"github.com/jackc/pgx/v5"

	"github.com/king-cigar/backend/internal/modules/pricing"
	"github.com/king-cigar/backend/internal/sqlcgen"
)

// Repository defines the consumer-side persistence contract for store metadata.
type Repository interface {
	GetStorefrontPageOverride(ctx context.Context, arg sqlcgen.GetStorefrontPageOverrideParams) (sqlcgen.GetStorefrontPageOverrideRow, error)
	ListActiveLocales(ctx context.Context) ([]sqlcgen.ListActiveLocalesRow, error)
	ListActiveCurrencies(ctx context.Context) ([]sqlcgen.ListActiveCurrenciesRow, error)
	GetActivePaymentProviderSummary(ctx context.Context) (sqlcgen.GetActivePaymentProviderSummaryRow, error)
	GetStoreThemeSettings(ctx context.Context) (sqlcgen.StoreThemeSetting, error)
	GetPublishedStorefrontLayout(ctx context.Context) ([]byte, error)
}

// ThemeSettings describes dynamic storefront appearance and section controls.
type ThemeSettings struct {
	ThemePreset          string `json:"theme_preset" doc:"Active storefront visual preset"`
	TopbarZh             string `json:"topbar_zh" doc:"Chinese top heritage bar message"`
	TopbarEn             string `json:"topbar_en" doc:"English top heritage bar message"`
	HeroHeadlineOverride string `json:"hero_headline_override" doc:"Optional global hero headline override"`
	AccentGoldHex        string `json:"accent_gold_hex" doc:"Accent gold hex color"`
	ShowQuickStrip       bool   `json:"show_quick_strip" doc:"Whether to render the 3-card Swiss bonded strip"`
	ShowEditorial        bool   `json:"show_editorial" doc:"Whether to render the Geneva authenticity editorial section"`
	ShowReviews          bool   `json:"show_reviews" doc:"Whether to render verified customer reviews"`
	ShowJournal          bool   `json:"show_journal" doc:"Whether to render Cigar Journal articles"`
}

// Locale represents an enabled storefront BCP-47 locale.
type Locale struct {
	Code      string `json:"code" doc:"BCP-47 locale code (zh, en, fr, de)"`
	Label     string `json:"label" doc:"Human-readable language label"`
	IsDefault bool   `json:"is_default" doc:"Whether this locale is the store default"`
}

// Currency represents an enabled ISO-4217 currency with integer exchange rate scaling relative to CHF.
type Currency struct {
	Code                       string `json:"code" minLength:"3" maxLength:"3" doc:"ISO-4217 uppercase 3-letter currency code"`
	Symbol                     string `json:"symbol" doc:"Currency display symbol"`
	MinorUnit                  int    `json:"minor_unit" minimum:"0" maximum:"4" doc:"Decimal places for minor currency unit"`
	ExchangeRatePPM            int64  `json:"exchange_rate_ppm" minimum:"1" doc:"Exchange rate relative to CHF in parts per million"`
	IsDefault                  bool   `json:"is_default" doc:"Whether this currency is the default storefront currency"`
	FreeShippingThresholdMinor int64  `json:"free_shipping_threshold_minor" doc:"Free Swiss Registered Air Mail threshold in minor units"`
	Tier1ThresholdMinor        int64  `json:"tier1_threshold_minor" doc:"5% automatic order discount threshold in minor units"`
	Tier2ThresholdMinor        int64  `json:"tier2_threshold_minor" doc:"10% automatic order discount threshold in minor units"`
}

// PaymentSummary exposes non-sensitive metadata for the active storefront checkout gateway.
type PaymentSummary struct {
	Code         string `json:"code" doc:"Active payment provider code"`
	DisplayName  string `json:"display_name" doc:"Customer-facing payment provider title"`
	ProviderType string `json:"provider_type" doc:"Provider driver identifier"`
	Mode         string `json:"mode" doc:"Active gateway mode (sandbox or live)"`
}

// Config aggregates active storefront localization, currency, and payment gateway settings.
type Config struct {
	DefaultLocale         string          `json:"default_locale" doc:"Fallback BCP-47 locale code"`
	DefaultCurrency       string          `json:"default_currency" minLength:"3" maxLength:"3" doc:"Default ISO-4217 currency code"`
	Locales               []Locale        `json:"locales" nullable:"false" doc:"Enabled storefront locales"`
	Currencies            []Currency      `json:"currencies" nullable:"false" doc:"Enabled storefront currencies"`
	ActivePaymentProvider *PaymentSummary `json:"active_payment_provider,omitempty" doc:"Currently active checkout payment channel"`
	Theme                 ThemeSettings   `json:"theme" doc:"Storefront theme preset, announcements, and section visibility"`
	Homepage              HomeLayout      `json:"homepage" doc:"Published homepage visual layout"`
}

// Service serves storefront localization and currency metadata.
type Service struct {
	repo            Repository
	defaultLocale   string
	defaultCurrency string
}

// NewService constructs a store Service with explicit dependencies.
func NewService(repo Repository, defaultLocale, defaultCurrency string) *Service {
	if strings.TrimSpace(defaultLocale) == "" {
		defaultLocale = "zh"
	}
	defaultCurrency = strings.ToUpper(strings.TrimSpace(defaultCurrency))
	if len(defaultCurrency) != 3 {
		defaultCurrency = "CNY"
	}

	return &Service{
		repo:            repo,
		defaultLocale:   defaultLocale,
		defaultCurrency: defaultCurrency,
	}
}

// GetConfig returns enabled locales, currencies, and active payment channel metadata.
func (s *Service) GetConfig(ctx context.Context) (Config, error) {
	if s.repo == nil {
		return s.fallbackConfig(), nil
	}

	localeRows, err := s.repo.ListActiveLocales(ctx)
	if err != nil {
		return Config{}, fmt.Errorf("list active locales: %w", err)
	}

	currencyRows, err := s.repo.ListActiveCurrencies(ctx)
	if err != nil {
		return Config{}, fmt.Errorf("list active currencies: %w", err)
	}

	activePayment := &PaymentSummary{
		Code:         "hosted_demo",
		DisplayName:  "瑞士保税跨境收银台（演示环境 · 支持银联/支付宝/微信）",
		ProviderType: "hosted_demo",
		Mode:         "sandbox",
	}
	if payRow, payErr := s.repo.GetActivePaymentProviderSummary(ctx); payErr == nil {
		activePayment = &PaymentSummary{
			Code:         payRow.Code,
			DisplayName:  payRow.DisplayName,
			ProviderType: payRow.ProviderType,
			Mode:         payRow.Mode,
		}
	} else if !errors.Is(payErr, pgx.ErrNoRows) {
		return Config{}, fmt.Errorf("get active payment provider summary: %w", payErr)
	}

	locales := make([]Locale, 0, len(localeRows))
	defaultLocale := s.defaultLocale
	for _, row := range localeRows {
		locales = append(locales, Locale{
			Code:      row.Code,
			Label:     row.Label,
			IsDefault: row.IsDefault,
		})
		if row.IsDefault {
			defaultLocale = row.Code
		}
	}

	currencies := make([]Currency, 0, len(currencyRows))
	defaultCurrency := s.defaultCurrency
	for _, row := range currencyRows {
		code := strings.ToUpper(strings.TrimSpace(row.Code))
		currencies = append(currencies, Currency{
			Code:                       code,
			Symbol:                     row.Symbol,
			MinorUnit:                  int(row.MinorUnit),
			ExchangeRatePPM:            row.ExchangeRatePpm,
			IsDefault:                  row.IsDefault,
			FreeShippingThresholdMinor: pricing.ConvertFromCHFCents(pricing.FreeShippingThresholdCHFCents, row.ExchangeRatePpm),
			Tier1ThresholdMinor:        pricing.ConvertFromCHFCents(pricing.Tier1ThresholdCHFCents, row.ExchangeRatePpm),
			Tier2ThresholdMinor:        pricing.ConvertFromCHFCents(pricing.Tier2ThresholdCHFCents, row.ExchangeRatePpm),
		})
		if row.IsDefault {
			defaultCurrency = code
		}
	}

	if len(locales) == 0 {
		locales = []Locale{{Code: defaultLocale, Label: "简体中文", IsDefault: true}}
	}
	if len(currencies) == 0 {
		currencies = []Currency{{
			Code:                       "CNY",
			Symbol:                     "¥",
			MinorUnit:                  2,
			ExchangeRatePPM:            pricing.PPMScale,
			IsDefault:                  true,
			FreeShippingThresholdMinor: pricing.ConvertFromCHFCents(pricing.FreeShippingThresholdCHFCents, pricing.PPMScale),
			Tier1ThresholdMinor:        pricing.ConvertFromCHFCents(pricing.Tier1ThresholdCHFCents, pricing.PPMScale),
			Tier2ThresholdMinor:        pricing.ConvertFromCHFCents(pricing.Tier2ThresholdCHFCents, pricing.PPMScale),
		}}
	}

	theme := DefaultThemeSettings()
	if themeRow, tErr := s.repo.GetStoreThemeSettings(ctx); tErr == nil {
		theme = ThemeSettings{
			ThemePreset:          themeRow.ThemePreset,
			TopbarZh:             themeRow.TopbarZh,
			TopbarEn:             themeRow.TopbarEn,
			HeroHeadlineOverride: themeRow.HeroHeadlineOverride,
			AccentGoldHex:        themeRow.AccentGoldHex,
			ShowQuickStrip:       themeRow.ShowQuickStrip,
			ShowEditorial:        themeRow.ShowEditorial,
			ShowReviews:          themeRow.ShowReviews,
			ShowJournal:          themeRow.ShowJournal,
		}
	} else if !errors.Is(tErr, pgx.ErrNoRows) {
		return Config{}, fmt.Errorf("get store theme settings: %w", tErr)
	}

	homepage := DefaultHomeLayout(theme)
	layoutDocument, layoutErr := s.repo.GetPublishedStorefrontLayout(ctx)
	if layoutErr == nil {
		var published HomepageRevision
		if unmarshalErr := json.Unmarshal(layoutDocument, &published); unmarshalErr != nil {
			return Config{}, fmt.Errorf("decode published storefront layout: %w", unmarshalErr)
		}
		if validateErr := ValidateHomepageRevision(published); validateErr != nil {
			return Config{}, fmt.Errorf("validate published storefront layout: %w", validateErr)
		}
		theme = published.Theme
		homepage = published.Layout
	} else if !errors.Is(layoutErr, pgx.ErrNoRows) {
		return Config{}, fmt.Errorf("get published storefront layout: %w", layoutErr)
	}

	return Config{
		DefaultLocale:         defaultLocale,
		DefaultCurrency:       defaultCurrency,
		Locales:               locales,
		Currencies:            currencies,
		ActivePaymentProvider: activePayment,
		Theme:                 theme,
		Homepage:              homepage,
	}, nil
}

// DefaultThemeSettings returns the built-in storefront appearance configuration.
func DefaultThemeSettings() ThemeSettings {
	return ThemeSettings{
		ThemePreset:    "classic_navy_gold",
		TopbarZh:       "自 2005 年起传承瑞士雪茄世家 · 保税直邮中国",
		TopbarEn:       "Swiss Cigar Heritage Since 2005 · Bonded Dispatch to China",
		AccentGoldHex:  "#dcba83",
		ShowQuickStrip: true,
		ShowEditorial:  true,
		ShowReviews:    true,
		ShowJournal:    true,
	}
}

func (s *Service) fallbackConfig() Config {
	rate := pricing.PPMScale
	theme := DefaultThemeSettings()
	return Config{
		DefaultLocale:   s.defaultLocale,
		DefaultCurrency: "CNY",
		Locales: []Locale{
			{Code: s.defaultLocale, Label: "简体中文", IsDefault: true},
		},
		Currencies: []Currency{
			{
				Code:                       s.defaultCurrency,
				Symbol:                     "¥",
				MinorUnit:                  2,
				ExchangeRatePPM:            rate,
				IsDefault:                  true,
				FreeShippingThresholdMinor: pricing.ConvertFromCHFCents(pricing.FreeShippingThresholdCHFCents, rate),
				Tier1ThresholdMinor:        pricing.ConvertFromCHFCents(pricing.Tier1ThresholdCHFCents, rate),
				Tier2ThresholdMinor:        pricing.ConvertFromCHFCents(pricing.Tier2ThresholdCHFCents, rate),
			},
		},
		ActivePaymentProvider: &PaymentSummary{
			Code:         "hosted_demo",
			DisplayName:  "瑞士保税跨境收银台（演示环境 · 支持银联/支付宝/微信）",
			ProviderType: "hosted_demo",
			Mode:         "sandbox",
		},
		Theme:    theme,
		Homepage: DefaultHomeLayout(theme),
	}
}
