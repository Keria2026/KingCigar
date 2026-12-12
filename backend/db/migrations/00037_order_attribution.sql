-- +goose Up
-- The customer keeps the first referral. Each order keeps that first referral
-- separately from the selling partner used to allocate commission.
ALTER TABLE orders ADD COLUMN acquisition_code text NOT NULL DEFAULT '';
UPDATE orders o SET
    acquisition_code=CASE WHEN EXISTS(SELECT 1 FROM customers c WHERE c.id=o.customer_id AND c.referred_by_code=o.referral_code)
        OR o.customer_id IS NULL THEN o.referral_code ELSE '' END,
    referral_code=coalesce((SELECT a.agent_code FROM agents a WHERE a.id=o.agent_id),'')
WHERE o.agent_id IS NOT NULL OR o.referral_code<>'';

-- +goose Down
UPDATE orders SET referral_code=acquisition_code WHERE acquisition_code<>'';
ALTER TABLE orders DROP COLUMN acquisition_code;
