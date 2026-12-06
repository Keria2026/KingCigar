-- +goose Up
CREATE TABLE warehouse_sku_stock (
    sku_id BIGINT NOT NULL REFERENCES product_skus(id) ON DELETE CASCADE,
    location_code TEXT NOT NULL REFERENCES inventory_locations(code),
    quantity INT NOT NULL CHECK (quantity >= 0),
    PRIMARY KEY (sku_id, location_code),
    CHECK (location_code <> 'GENEVA_BONDED')
);

-- +goose Down
DROP TABLE warehouse_sku_stock;
