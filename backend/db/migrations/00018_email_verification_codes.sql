-- +goose Up
-- +goose StatementBegin
CREATE TABLE customer_email_verifications (
    email TEXT PRIMARY KEY,
    code_digest TEXT NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    attempts INT NOT NULL DEFAULT 0 CHECK (attempts >= 0),
    last_sent_at TIMESTAMPTZ NOT NULL
);

DROP TABLE customer_verification_throttle;
-- +goose StatementEnd

-- +goose Down
-- +goose StatementBegin
CREATE TABLE customer_verification_throttle (
    email TEXT PRIMARY KEY,
    last_sent_at TIMESTAMPTZ NOT NULL
);

DROP TABLE customer_email_verifications;
-- +goose StatementEnd
