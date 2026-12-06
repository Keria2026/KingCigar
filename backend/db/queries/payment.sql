-- name: GetActivePaymentProvider :one
SELECT
    id,
    code,
    display_name,
    provider_type,
    mode,
    is_enabled,
    is_active,
    checkout_base_url,
    api_base_url,
    public_key,
    secret_key,
    webhook_secret,
    supported_currencies,
    config_json,
    sort_order,
    created_at,
    updated_at
FROM payment_providers
WHERE is_active = TRUE AND is_enabled = TRUE
LIMIT 1;

-- name: GetPaymentProviderByCode :one
SELECT
    id,
    code,
    display_name,
    provider_type,
    mode,
    is_enabled,
    is_active,
    checkout_base_url,
    api_base_url,
    public_key,
    secret_key,
    webhook_secret,
    supported_currencies,
    config_json,
    sort_order,
    created_at,
    updated_at
FROM payment_providers
WHERE code = @code::text;

-- name: GetPaymentProviderByCodeForUpdate :one
SELECT
    id,
    code,
    display_name,
    provider_type,
    mode,
    is_enabled,
    is_active,
    checkout_base_url,
    api_base_url,
    public_key,
    secret_key,
    webhook_secret,
    supported_currencies,
    config_json,
    sort_order,
    created_at,
    updated_at
FROM payment_providers
WHERE code = @code::text
FOR UPDATE;

-- name: ListPaymentProviders :many
SELECT
    id,
    code,
    display_name,
    provider_type,
    mode,
    is_enabled,
    is_active,
    checkout_base_url,
    api_base_url,
    public_key,
    secret_key,
    webhook_secret,
    supported_currencies,
    config_json,
    sort_order,
    created_at,
    updated_at
FROM payment_providers
ORDER BY is_active DESC, sort_order ASC, id ASC;

-- name: InsertPaymentProvider :one
INSERT INTO payment_providers (
    code,
    display_name,
    provider_type,
    mode,
    is_enabled,
    is_active,
    checkout_base_url,
    api_base_url,
    public_key,
    secret_key,
    webhook_secret,
    supported_currencies,
    config_json,
    sort_order
) VALUES (
    @code,
    @display_name,
    @provider_type,
    @mode,
    @is_enabled,
    FALSE,
    @checkout_base_url,
    @api_base_url,
    @public_key,
    @secret_key,
    @webhook_secret,
    @supported_currencies,
    @config_json,
    @sort_order
)
RETURNING
    id,
    code,
    display_name,
    provider_type,
    mode,
    is_enabled,
    is_active,
    checkout_base_url,
    api_base_url,
    public_key,
    secret_key,
    webhook_secret,
    supported_currencies,
    config_json,
    sort_order,
    created_at,
    updated_at;

-- name: UpdatePaymentProvider :one
UPDATE payment_providers
SET display_name = @display_name,
    provider_type = @provider_type,
    mode = @mode,
    is_enabled = @is_enabled,
    checkout_base_url = @checkout_base_url,
    api_base_url = @api_base_url,
    public_key = @public_key,
    secret_key = @secret_key,
    webhook_secret = @webhook_secret,
    supported_currencies = @supported_currencies,
    config_json = @config_json,
    sort_order = @sort_order,
    updated_at = NOW()
WHERE code = @code::text
RETURNING
    id,
    code,
    display_name,
    provider_type,
    mode,
    is_enabled,
    is_active,
    checkout_base_url,
    api_base_url,
    public_key,
    secret_key,
    webhook_secret,
    supported_currencies,
    config_json,
    sort_order,
    created_at,
    updated_at;

-- name: DeactivateAllPaymentProviders :exec
UPDATE payment_providers
SET is_active = FALSE,
    updated_at = NOW()
WHERE is_active = TRUE;

-- name: ActivatePaymentProviderByCode :one
UPDATE payment_providers
SET is_active = TRUE,
    is_enabled = TRUE,
    updated_at = NOW()
WHERE code = @code::text
RETURNING
    id,
    code,
    display_name,
    provider_type,
    mode,
    is_enabled,
    is_active,
    checkout_base_url,
    api_base_url,
    public_key,
    secret_key,
    webhook_secret,
    supported_currencies,
    config_json,
    sort_order,
    created_at,
    updated_at;

-- name: DeletePaymentProviderByCode :exec
DELETE FROM payment_providers
WHERE code = @code::text;
