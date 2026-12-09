-- +goose Up
-- +goose StatementBegin
UPDATE sales_channels
SET name       = '雪茄码头 海淘独立站 (Web / Mobile)',
    updated_at = NOW()
WHERE code = 'online_store'
  AND name = 'KingCigar 海淘独立站 (Web / Mobile)';
-- +goose StatementEnd

-- +goose Down
-- +goose StatementBegin
UPDATE sales_channels
SET name       = 'KingCigar 海淘独立站 (Web / Mobile)',
    updated_at = NOW()
WHERE code = 'online_store'
  AND name = '雪茄码头 海淘独立站 (Web / Mobile)';
-- +goose StatementEnd
