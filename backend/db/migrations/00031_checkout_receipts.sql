-- +goose Up
CREATE TABLE checkout_receipts (
    key_hash bytea PRIMARY KEY CHECK (octet_length(key_hash) = 32),
    order_id bigint NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    signed_in boolean NOT NULL,
    expires_at timestamptz NOT NULL DEFAULT now() + interval '24 hours'
);
CREATE INDEX checkout_receipts_order ON checkout_receipts (order_id);
CREATE INDEX checkout_receipts_expiry ON checkout_receipts (expires_at);

-- +goose Down
DROP TABLE checkout_receipts;
