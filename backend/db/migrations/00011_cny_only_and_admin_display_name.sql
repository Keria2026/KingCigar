-- +goose Up
-- +goose StatementBegin
-- Unify the entire catalog, pricing, discounts, campaigns, and historical orders to 1:1 CNY minor units (人民币分),
-- and simplify the primary admin display name to "顶级管理员".
DO $$
DECLARE
    v_cny_rate BIGINT;
BEGIN
    SELECT exchange_rate_ppm INTO v_cny_rate
    FROM store_currencies
    WHERE code = 'CNY';

    IF v_cny_rate IS NOT NULL AND v_cny_rate <> 1000000 THEN
        -- Convert SKU prices and unit costs from legacy CHF cents to exact CNY cents using the live CNY rate.
        UPDATE product_skus
        SET base_price_chf_cents = ROUND(base_price_chf_cents::numeric * v_cny_rate / 1000000)::bigint,
            compare_at_chf_cents = ROUND(compare_at_chf_cents::numeric * v_cny_rate / 1000000)::bigint,
            cost_chf_cents       = ROUND(cost_chf_cents::numeric * v_cny_rate / 1000000)::bigint,
            updated_at           = NOW();

        -- Convert discount thresholds and fixed-amount discount values into exact CNY cents.
        UPDATE discounts
        SET min_order_chf_cents = ROUND(min_order_chf_cents::numeric * v_cny_rate / 1000000)::bigint,
            value_int = CASE
                WHEN discount_type = 'fixed_chf_cents'
                    THEN ROUND(value_int::numeric * v_cny_rate / 1000000)::bigint
                ELSE value_int
            END,
            updated_at = NOW();

        -- Convert marketing campaign budgets and legacy revenue column into exact CNY cents.
        UPDATE marketing_campaigns
        SET budget_chf_cents             = ROUND(budget_chf_cents::numeric * v_cny_rate / 1000000)::bigint,
            attributed_revenue_chf_cents = attributed_revenue_cny_minor,
            updated_at                   = NOW();

        -- Convert order item prices (for any non-CNY historical order) and unit cost snapshots into exact CNY cents.
        UPDATE order_items oi
        SET unit_cost_chf_cents = ROUND(oi.unit_cost_chf_cents::numeric * o.cny_exchange_rate_ppm / 1000000)::bigint,
            unit_price_minor = CASE
                WHEN o.display_currency <> 'CNY'
                    THEN ROUND(oi.unit_price_minor::numeric * o.cny_exchange_rate_ppm / o.exchange_rate_ppm)::bigint
                ELSE oi.unit_price_minor
            END,
            bundle_saving_minor = CASE
                WHEN o.display_currency <> 'CNY'
                    THEN ROUND(oi.bundle_saving_minor::numeric * o.cny_exchange_rate_ppm / o.exchange_rate_ppm)::bigint
                ELSE oi.bundle_saving_minor
            END,
            line_total_minor = CASE
                WHEN o.display_currency <> 'CNY'
                    THEN ROUND(oi.line_total_minor::numeric * o.cny_exchange_rate_ppm / o.exchange_rate_ppm)::bigint
                ELSE oi.line_total_minor
            END
        FROM orders o
        WHERE o.id = oi.order_id;

        -- Convert return refund amounts for any non-CNY historical order into CNY cents.
        UPDATE order_returns r
        SET refund_minor = ROUND(r.refund_minor::numeric * o.cny_exchange_rate_ppm / o.exchange_rate_ppm)::bigint
        FROM orders o
        WHERE o.id = r.order_id
          AND o.display_currency <> 'CNY';

        -- Convert agent commission legacy base/commission columns into exact CNY cents.
        UPDATE agent_commissions ac
        SET base_amount_chf_cents = ROUND(ac.base_amount_chf_cents::numeric * o.cny_exchange_rate_ppm / 1000000)::bigint,
            commission_chf_cents  = ac.commission_cny_minor
        FROM orders o
        WHERE o.id = ac.order_id;

        -- Normalize all historical orders to CNY 1:1 rate while preserving settlement_cny_minor.
        UPDATE orders
        SET subtotal_minor        = CASE WHEN display_currency <> 'CNY' THEN ROUND(subtotal_minor::numeric * cny_exchange_rate_ppm / exchange_rate_ppm)::bigint ELSE subtotal_minor END,
            bundle_discount_minor = CASE WHEN display_currency <> 'CNY' THEN ROUND(bundle_discount_minor::numeric * cny_exchange_rate_ppm / exchange_rate_ppm)::bigint ELSE bundle_discount_minor END,
            tier_discount_minor   = CASE WHEN display_currency <> 'CNY' THEN ROUND(tier_discount_minor::numeric * cny_exchange_rate_ppm / exchange_rate_ppm)::bigint ELSE tier_discount_minor END,
            promo_discount_minor  = CASE WHEN display_currency <> 'CNY' THEN ROUND(promo_discount_minor::numeric * cny_exchange_rate_ppm / exchange_rate_ppm)::bigint ELSE promo_discount_minor END,
            shipping_minor        = CASE WHEN display_currency <> 'CNY' THEN ROUND(shipping_minor::numeric * cny_exchange_rate_ppm / exchange_rate_ppm)::bigint ELSE shipping_minor END,
            tax_minor             = CASE WHEN display_currency <> 'CNY' THEN ROUND(tax_minor::numeric * cny_exchange_rate_ppm / exchange_rate_ppm)::bigint ELSE tax_minor END,
            total_minor           = CASE WHEN display_currency <> 'CNY' THEN settlement_cny_minor ELSE total_minor END,
            display_currency      = 'CNY',
            settlement_currency   = 'CNY',
            exchange_rate_ppm     = 1000000,
            cny_exchange_rate_ppm = 1000000;
    END IF;
END $$;

UPDATE store_currencies
SET is_default = FALSE,
    is_active  = FALSE,
    updated_at = NOW()
WHERE code <> 'CNY';

UPDATE store_currencies
SET exchange_rate_ppm = 1000000,
    is_default        = TRUE,
    is_active         = TRUE,
    updated_at        = NOW()
WHERE code = 'CNY';

UPDATE payment_providers
SET supported_currencies = ARRAY['CNY'],
    updated_at           = NOW();

UPDATE admin_users
SET display_name = '顶级管理员',
    updated_at   = NOW()
WHERE email = 'admin@kingcigar.ch'
  AND display_name = '日内瓦顶级管理员 (Super Admin)';
-- +goose StatementEnd

-- +goose Down
-- +goose StatementBegin
UPDATE admin_users
SET display_name = '日内瓦顶级管理员 (Super Admin)',
    updated_at   = NOW()
WHERE email = 'admin@kingcigar.ch'
  AND display_name = '顶级管理员';

UPDATE store_currencies
SET is_active  = TRUE,
    updated_at = NOW()
WHERE code IN ('CHF', 'USD', 'EUR', 'HKD');
-- +goose StatementEnd
