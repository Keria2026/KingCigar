-- +goose Up
ALTER TABLE catalog_brands ADD COLUMN name_zh text NOT NULL DEFAULT '',
    ADD COLUMN name_en text NOT NULL DEFAULT '';

-- Preserve the stable name used by SKU relations, filters and navigation links.
UPDATE catalog_brands SET
    name_zh = CASE WHEN name ~ '[一-鿿]' THEN name ELSE '' END,
    name_en = CASE WHEN name ~ '[一-鿿]' THEN '' ELSE name END;

-- Older SKU clients may register a brand while creating a listing.
-- +goose StatementBegin
CREATE OR REPLACE FUNCTION register_listing_brand() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    INSERT INTO catalog_brands(name, name_zh, name_en) VALUES (
        NEW.brand,
        CASE WHEN NEW.brand ~ '[一-鿿]' THEN NEW.brand ELSE '' END,
        CASE WHEN NEW.brand ~ '[一-鿿]' THEN '' ELSE NEW.brand END
    ) ON CONFLICT DO NOTHING;
    RETURN NEW;
END $$;
-- +goose StatementEnd

-- +goose Down
-- +goose StatementBegin
CREATE OR REPLACE FUNCTION register_listing_brand() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    INSERT INTO catalog_brands(name) VALUES (NEW.brand) ON CONFLICT DO NOTHING;
    RETURN NEW;
END $$;
-- +goose StatementEnd
ALTER TABLE catalog_brands DROP COLUMN name_zh, DROP COLUMN name_en;
