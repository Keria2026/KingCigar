-- name: ListActiveLocales :many
SELECT
    code,
    label,
    is_default
FROM store_locales
WHERE is_active = TRUE
ORDER BY is_default DESC, code ASC;

-- name: ListActiveCurrencies :many
SELECT
    code,
    symbol,
    minor_unit,
    exchange_rate_ppm,
    is_default
FROM store_currencies
WHERE is_active = TRUE
ORDER BY is_default DESC, code ASC;

-- name: GetCurrencyByCode :one
SELECT
    code,
    symbol,
    minor_unit,
    exchange_rate_ppm,
    is_default
FROM store_currencies
WHERE code = UPPER(@code::text) AND is_active = TRUE;

-- name: GetActivePaymentProviderSummary :one
SELECT
    code,
    display_name,
    provider_type,
    mode
FROM payment_providers
WHERE is_active = TRUE AND is_enabled = TRUE
LIMIT 1;

-- name: GetStoreThemeSettings :one
SELECT
    id,
    theme_preset,
    topbar_zh,
    topbar_en,
    hero_headline_override,
    accent_gold_hex,
    show_quick_strip,
    show_editorial,
    show_reviews,
    show_journal,
    updated_at
FROM store_theme_settings
WHERE id = 1;

-- name: GetStorefrontPageOverride :one
SELECT title, subtitle, content FROM storefront_page_overrides WHERE slug = @slug AND locale = @locale;

-- name: SaveStorefrontPageOverride :exec
INSERT INTO storefront_page_overrides (slug, locale, title, subtitle, content)
VALUES (@slug, @locale, @title, @subtitle, @content)
ON CONFLICT (slug, locale) DO UPDATE SET title = EXCLUDED.title, subtitle = EXCLUDED.subtitle, content = EXCLUDED.content;

-- name: RemoveStorefrontPageOverride :exec
DELETE FROM storefront_page_overrides WHERE slug = @slug AND locale = @locale;
