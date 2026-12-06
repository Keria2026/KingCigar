-- +goose Up
CREATE TABLE customer_verification_throttle (
    email TEXT PRIMARY KEY,
    last_sent_at TIMESTAMPTZ NOT NULL
);

-- +goose Down
DROP TABLE customer_verification_throttle;
