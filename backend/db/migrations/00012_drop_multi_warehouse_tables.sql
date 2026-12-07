-- +goose Up
-- +goose StatementBegin
DROP TABLE IF EXISTS purchase_order_items;
DROP TABLE IF EXISTS purchase_orders;
DROP TABLE IF EXISTS inventory_transfers;
DROP TABLE IF EXISTS warehouse_sku_stock;
DROP TABLE IF EXISTS inventory_locations;
-- +goose StatementEnd

-- +goose Down
-- +goose StatementBegin
CREATE TABLE IF NOT EXISTS inventory_locations (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code TEXT NOT NULL UNIQUE CHECK (code = UPPER(code)),
    name TEXT NOT NULL,
    country CHAR(2) NOT NULL DEFAULT 'CH',
    is_primary BOOLEAN NOT NULL DEFAULT FALSE,
    channel_sync_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
-- +goose StatementEnd
