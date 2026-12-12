-- +goose Up
CREATE TABLE inventory_adjustment_requests (
  sku_id bigint NOT NULL REFERENCES product_skus(id) ON DELETE CASCADE,
  request_key uuid NOT NULL,
  operator_email text NOT NULL,
  adjustment integer NOT NULL,
  relative boolean NOT NULL,
  reason text NOT NULL,
  stock_after integer NOT NULL CHECK(stock_after >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (sku_id,request_key)
);
-- +goose Down
DROP TABLE inventory_adjustment_requests;
