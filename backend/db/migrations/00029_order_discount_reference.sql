-- +goose Up
-- The displayed code is a historical snapshot. Release only the original discount, even after a rename.
ALTER TABLE orders ADD COLUMN discount_id BIGINT REFERENCES discounts(id) ON DELETE SET NULL;
CREATE INDEX orders_discount_id_idx ON orders (discount_id) WHERE discount_id IS NOT NULL;

UPDATE orders AS o
SET discount_id = d.id
FROM discounts AS d
WHERE o.status = 'pending_payment' AND o.discount_code <> ''
  AND d.code = o.discount_code AND d.created_at <= o.created_at;

-- +goose Down
ALTER TABLE orders DROP COLUMN discount_id;
