-- +goose Up
ALTER TABLE orders ADD COLUMN cny_exchange_rate_ppm BIGINT;
UPDATE orders
SET cny_exchange_rate_ppm = CASE
    WHEN display_currency = 'CNY' THEN exchange_rate_ppm
    ELSE (SELECT exchange_rate_ppm FROM store_currencies WHERE code = 'CNY')
END;
ALTER TABLE orders
    ALTER COLUMN cny_exchange_rate_ppm SET NOT NULL,
    ADD CHECK (cny_exchange_rate_ppm > 0),
    ADD COLUMN settlement_cny_minor BIGINT GENERATED ALWAYS AS (
        ROUND(total_minor::numeric * cny_exchange_rate_ppm / exchange_rate_ppm)::bigint
    ) STORED NOT NULL;

ALTER TABLE agent_commissions ADD COLUMN commission_cny_minor BIGINT;
UPDATE agent_commissions ac
SET commission_cny_minor = ROUND(ac.commission_chf_cents::numeric * o.cny_exchange_rate_ppm / 1000000)::bigint
FROM orders o
WHERE o.id = ac.order_id;
ALTER TABLE agent_commissions
    ALTER COLUMN commission_cny_minor SET NOT NULL,
    ADD CHECK (commission_cny_minor >= 0);

ALTER TABLE marketing_campaigns ADD COLUMN attributed_revenue_cny_minor BIGINT NOT NULL DEFAULT 0;
UPDATE marketing_campaigns
SET attributed_revenue_cny_minor = ROUND(
    attributed_revenue_chf_cents::numeric *
    (SELECT exchange_rate_ppm FROM store_currencies WHERE code = 'CNY') / 1000000
)::bigint;

-- +goose Down
ALTER TABLE marketing_campaigns DROP COLUMN attributed_revenue_cny_minor;
ALTER TABLE agent_commissions DROP COLUMN commission_cny_minor;
ALTER TABLE orders DROP COLUMN settlement_cny_minor, DROP COLUMN cny_exchange_rate_ppm;
