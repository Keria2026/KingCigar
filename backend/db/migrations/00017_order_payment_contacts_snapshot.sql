-- +goose Up
-- +goose StatementBegin
ALTER TABLE orders
    ADD COLUMN payment_contacts JSONB NOT NULL DEFAULT '[]'::jsonb;
-- +goose StatementEnd

-- +goose Down
-- +goose StatementBegin
ALTER TABLE orders DROP COLUMN payment_contacts;
-- +goose StatementEnd
