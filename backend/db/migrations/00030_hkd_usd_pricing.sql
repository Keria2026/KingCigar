-- +goose Up
-- Migration 11 made the old *_chf_cents columns CNY fen at parity.
-- Recover the original CHF-relative rates from migration 1. Convert positive
-- amounts once in exact decimal arithmetic, without a CHF-cent intermediate.
UPDATE store_currencies SET is_active=false, is_default=false, updated_at=now();
UPDATE store_currencies SET exchange_rate_ppm=8150000 WHERE code='CNY';
UPDATE store_currencies SET exchange_rate_ppm=8800000, is_active=true, is_default=true, symbol='HK$' WHERE code='HKD';
UPDATE store_currencies SET exchange_rate_ppm=1130000, is_active=true, symbol='US$' WHERE code='USD';
ALTER TABLE store_currencies ADD CONSTRAINT catalog_hkd_basis CHECK (code <> 'HKD' OR exchange_rate_ppm=8800000);
ALTER TABLE store_currencies ADD CONSTRAINT checkout_currencies CHECK (NOT is_active OR code IN ('HKD','USD'));

ALTER TABLE product_skus RENAME COLUMN base_price_chf_cents TO base_price_hkd_minor;
ALTER TABLE product_skus RENAME COLUMN compare_at_chf_cents TO compare_at_hkd_minor;
ALTER TABLE product_skus RENAME COLUMN cost_chf_cents TO cost_hkd_minor;
UPDATE product_skus
SET base_price_hkd_minor=round(base_price_hkd_minor::numeric*880/815),
    compare_at_hkd_minor=round(compare_at_hkd_minor::numeric*880/815),
    cost_hkd_minor=round(cost_hkd_minor::numeric*880/815);
-- Retain a CHF benchmark for reconciliation. The exact HKD input is never
-- rounded through this column on the way to a checkout price.
ALTER TABLE product_skus ADD COLUMN base_price_chf_cents bigint
    GENERATED ALWAYS AS (round(base_price_hkd_minor::numeric*100/880)::bigint) STORED NOT NULL;

ALTER TABLE discounts RENAME COLUMN min_order_chf_cents TO min_order_hkd_minor;
ALTER TABLE discounts DROP CONSTRAINT discounts_discount_type_check;
UPDATE discounts SET min_order_hkd_minor=round(min_order_hkd_minor::numeric*880/815),
    value_int=CASE WHEN discount_type='fixed_chf_cents' THEN round(value_int::numeric*880/815)::bigint ELSE value_int END,
    discount_type=CASE WHEN discount_type='fixed_chf_cents' THEN 'fixed_hkd_minor' ELSE discount_type END;
ALTER TABLE discounts ADD CONSTRAINT discounts_discount_type_check
    CHECK (discount_type IN ('percentage_bps','fixed_hkd_minor','free_shipping'));

-- Never rewrite the charged currency, totals, payment contacts, item prices
-- or refunds. Preserve the old accounting snapshots for audit before rebasing.
CREATE TABLE currency_archive_30 (source text NOT NULL, source_id bigint NOT NULL, amounts jsonb NOT NULL, PRIMARY KEY(source, source_id));
INSERT INTO currency_archive_30
SELECT 'orders',id,jsonb_build_array(exchange_rate_ppm,cny_exchange_rate_ppm,settlement_cny_minor) FROM orders
UNION ALL SELECT 'order_items',id,jsonb_build_array(unit_cost_chf_cents,line_cost_cny_minor) FROM order_items
UNION ALL SELECT 'agent_commissions',id,jsonb_build_array(base_amount_chf_cents,commission_chf_cents,commission_cny_minor,paid_cny_minor) FROM agent_commissions;

-- Renaming the generated column also preserves the reporting view dependency.
ALTER TABLE orders RENAME COLUMN cny_exchange_rate_ppm TO hkd_exchange_rate_ppm;
ALTER TABLE orders RENAME COLUMN settlement_cny_minor TO settlement_hkd_minor;
ALTER TABLE orders ALTER COLUMN settlement_currency SET DEFAULT 'HKD';
UPDATE orders SET hkd_exchange_rate_ppm=8800000,
    exchange_rate_ppm=CASE WHEN display_currency='CNY' THEN 8150000 ELSE exchange_rate_ppm END;

ALTER TABLE order_items RENAME COLUMN unit_cost_chf_cents TO unit_cost_hkd_minor;
ALTER TABLE order_items RENAME COLUMN line_cost_cny_minor TO line_cost_hkd_minor;
UPDATE order_items SET unit_cost_hkd_minor=round(unit_cost_hkd_minor::numeric*880/815),
                       line_cost_hkd_minor=round(line_cost_hkd_minor::numeric*880/815);

ALTER TABLE agent_commissions RENAME COLUMN commission_cny_minor TO commission_hkd_minor;
ALTER TABLE agent_commissions RENAME COLUMN paid_cny_minor TO paid_hkd_minor;
UPDATE agent_commissions SET commission_hkd_minor=round(commission_hkd_minor::numeric*880/815),
    paid_hkd_minor=round(paid_hkd_minor::numeric*880/815),
    base_amount_chf_cents=round(base_amount_chf_cents::numeric*100/815),
    commission_chf_cents=round(commission_chf_cents::numeric*100/815);

-- Receipts and their allocations keep the amounts that actually changed hands.
ALTER TABLE commission_settlements ADD COLUMN currency text NOT NULL DEFAULT 'CNY' CHECK (currency IN ('CNY','HKD'));
ALTER TABLE commission_settlements ALTER COLUMN currency SET DEFAULT 'HKD';
UPDATE payment_providers SET supported_currencies=ARRAY['HKD','USD'],updated_at=now()
WHERE supported_currencies=ARRAY['CNY'] OR provider_type IN ('manual_im','hosted_demo');
ALTER TABLE payment_providers ALTER COLUMN supported_currencies SET DEFAULT ARRAY['HKD','USD'];

-- +goose Down
-- +goose StatementBegin
DO $$ BEGIN
    RAISE EXCEPTION 'Restore the pre-upgrade snapshot and reconcile new multi-currency transactions before reverting migration 30.';
END $$;
-- +goose StatementEnd
