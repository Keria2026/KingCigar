-- +goose Up
CREATE TABLE order_payment_reviews (
    order_id bigint PRIMARY KEY REFERENCES orders(id) ON DELETE CASCADE,
    reservation_released_at timestamptz,
    payment_reported_at timestamptz,
    received_at timestamptz,
    verified_by text NOT NULL DEFAULT '',
    verified_at timestamptz,
    CHECK ((received_at IS NULL) = (verified_at IS NULL)),
    CHECK (received_at IS NULL OR (received_at <= verified_at AND verified_by <> ''))
);
-- Only a worker release proves that a cancellation was automatic.
INSERT INTO order_payment_reviews(order_id, reservation_released_at)
SELECT o.id, min(m.created_at) FROM orders o
JOIN inventory_movements m ON m.reference_code = o.order_number
WHERE o.status = 'cancelled' AND m.movement_type = 'order_released' AND m.actor = 'river-worker'
GROUP BY o.id;

ALTER TABLE order_returns
    ADD COLUMN replacement_carrier text NOT NULL DEFAULT '',
    ADD COLUMN replacement_tracking text NOT NULL DEFAULT '';
CREATE UNIQUE INDEX order_returns_replacement_tracking ON order_returns
    (lower(replacement_carrier),lower(replacement_tracking)) WHERE replacement_tracking <> '';
CREATE INDEX order_returns_order_status ON order_returns(order_id, status);
UPDATE order_returns SET refund_minor = 0 WHERE return_type = 'exchange' AND refund_minor <> 0;
ALTER TABLE order_returns ADD CONSTRAINT exchanges_no_refund CHECK (return_type <> 'exchange' OR refund_minor = 0);

ALTER TABLE inventory_movements DROP CONSTRAINT inventory_movements_movement_type_check;
ALTER TABLE inventory_movements ADD CONSTRAINT inventory_movements_movement_type_check
    CHECK (movement_type IN ('order_reserved','order_released','po_received','transfer','stocktake','manual_adjust','return_restock','exchange_dispatched'));

-- +goose Down
-- Do not silently discard evidence of real transfers or shipments.
-- +goose StatementBegin
DO $$ BEGIN
IF EXISTS(SELECT 1 FROM order_payment_reviews WHERE received_at IS NOT NULL OR payment_reported_at IS NOT NULL)
  OR EXISTS(SELECT 1 FROM order_returns WHERE replacement_tracking <> '') THEN
    RAISE EXCEPTION 'Payment or replacement records exist, restore a verified backup to roll back';
END IF;
END $$;
-- +goose StatementEnd
ALTER TABLE inventory_movements DROP CONSTRAINT inventory_movements_movement_type_check;
ALTER TABLE inventory_movements ADD CONSTRAINT inventory_movements_movement_type_check
    CHECK (movement_type IN ('order_reserved','order_released','po_received','transfer','stocktake','manual_adjust','return_restock'));
ALTER TABLE order_returns DROP CONSTRAINT exchanges_no_refund, DROP COLUMN replacement_carrier, DROP COLUMN replacement_tracking;
DROP INDEX order_returns_order_status;
DROP TABLE order_payment_reviews;
