-- +goose Up
CREATE TABLE order_campaigns (
    order_id BIGINT PRIMARY KEY REFERENCES orders(id) ON DELETE CASCADE,
    campaign_id BIGINT NOT NULL REFERENCES marketing_campaigns(id) ON DELETE RESTRICT
);
CREATE INDEX order_campaigns_campaign_idx ON order_campaigns (campaign_id);

-- +goose Down
DROP TABLE order_campaigns;
