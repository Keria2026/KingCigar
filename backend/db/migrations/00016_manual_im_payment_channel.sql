-- +goose Up
-- +goose StatementBegin
ALTER TABLE payment_providers DROP CONSTRAINT IF EXISTS payment_providers_provider_type_check;
ALTER TABLE payment_providers ADD CONSTRAINT payment_providers_provider_type_check
    CHECK (provider_type IN ('hosted_demo', 'alipay_global', 'wechat_global', 'stripe', 'paypal', 'custom_hosted', 'manual_im'));

INSERT INTO payment_providers (
    code, display_name, provider_type, mode, is_enabled, is_active,
    checkout_base_url, api_base_url, supported_currencies, config_json, sort_order
) VALUES (
    'personal_im',
    '个人版 · Telegram / WhatsApp 人工收款',
    'manual_im',
    'live',
    FALSE,
    FALSE,
    '',
    '',
    ARRAY['CNY']::TEXT[],
    '{"telegram_username": "", "whatsapp_number": ""}'::jsonb,
    2
);
-- +goose StatementEnd

-- +goose Down
-- +goose StatementBegin
DELETE FROM payment_providers WHERE provider_type = 'manual_im';

ALTER TABLE payment_providers DROP CONSTRAINT IF EXISTS payment_providers_provider_type_check;
ALTER TABLE payment_providers ADD CONSTRAINT payment_providers_provider_type_check
    CHECK (provider_type IN ('hosted_demo', 'alipay_global', 'wechat_global', 'stripe', 'paypal', 'custom_hosted'));
-- +goose StatementEnd
