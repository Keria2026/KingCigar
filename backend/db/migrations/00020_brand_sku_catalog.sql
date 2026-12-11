-- +goose Up
CREATE TABLE catalog_brands (name text PRIMARY KEY CHECK (btrim(name) <> ''));
INSERT INTO catalog_brands SELECT DISTINCT brand FROM products;
ALTER TABLE products ADD CONSTRAINT products_catalog_brand_fk FOREIGN KEY (brand) REFERENCES catalog_brands(name) ON UPDATE CASCADE;

-- Older catalog clients can still create a listing with a new brand in one transaction.
-- +goose StatementBegin
CREATE FUNCTION register_listing_brand() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    INSERT INTO catalog_brands(name) VALUES (NEW.brand) ON CONFLICT DO NOTHING;
    RETURN NEW;
END $$;
-- +goose StatementEnd
CREATE TRIGGER products_register_brand BEFORE INSERT OR UPDATE OF brand ON products
FOR EACH ROW EXECUTE FUNCTION register_listing_brand();

-- Listing metadata, translations and manual collection membership follow each SKU.
-- The original URL and product reviews stay with the former default SKU.
-- +goose StatementBegin
CREATE FUNCTION copy_sku_listing(source_id bigint, requested_slug text) RETURNS bigint LANGUAGE plpgsql AS $$
DECLARE
    listing products%ROWTYPE;
BEGIN
    SELECT * INTO STRICT listing FROM products WHERE id = source_id;
    listing.id := nextval(pg_get_serial_sequence('products', 'id'));
    listing.slug := requested_slug;
    WHILE EXISTS (SELECT 1 FROM products WHERE slug = listing.slug) LOOP
        listing.slug := listing.slug || '-sku';
    END LOOP;
    listing.review_count := 0;
    INSERT INTO products OVERRIDING SYSTEM VALUE SELECT (listing).*;
    INSERT INTO product_translations
    SELECT listing.id, locale, title, short_description, description, origin_label, terroir_label
    FROM product_translations WHERE product_id = source_id;
    INSERT INTO collection_products (collection_id, product_id, position)
    SELECT collection_id, listing.id, position FROM collection_products WHERE product_id = source_id;
    RETURN listing.id;
END $$;
-- +goose StatementEnd
-- +goose StatementBegin
DO $$
DECLARE item record;
BEGIN
    FOR item IN SELECT s.id, s.product_id, p.slug,
        row_number() OVER (PARTITION BY p.id ORDER BY s.is_default DESC,s.is_active DESC,s.id) AS position
        FROM product_skus s JOIN products p ON p.id=s.product_id
    LOOP
        IF item.position > 1 THEN
            UPDATE product_skus SET product_id=copy_sku_listing(item.product_id, item.slug || '-sku-' || item.id)
            WHERE id=item.id;
        END IF;
    END LOOP;
END $$;
-- +goose StatementEnd
UPDATE product_translations t
SET title = regexp_replace(t.title, ' *\([0-9]+\)$', '') || ' · ' ||
    CASE t.locale WHEN 'zh' THEN s.packaging_label_zh ELSE COALESCE(NULLIF(s.packaging_label_en,''),s.packaging_label_zh) END
FROM product_skus s JOIN products p ON p.id = s.product_id
WHERE t.product_id=s.product_id AND NOT s.is_default;

UPDATE product_skus s SET is_active=false FROM products p
WHERE s.product_id=p.id AND (NOT p.is_active OR p.status<>'active') AND s.is_active;
UPDATE products p SET is_active=false WHERE EXISTS (
    SELECT 1 FROM product_skus s WHERE s.product_id=p.id AND NOT s.is_active
);
UPDATE product_skus SET is_default=true WHERE NOT is_default;
ALTER TABLE product_skus ADD CONSTRAINT one_sku_per_listing UNIQUE(product_id);

-- +goose Down
-- Independent URLs, SKU IDs and operator edits survive a rollback.
ALTER TABLE product_skus DROP CONSTRAINT one_sku_per_listing;
DROP FUNCTION copy_sku_listing(bigint,text);
DROP TRIGGER products_register_brand ON products;
DROP FUNCTION register_listing_brand();
ALTER TABLE products DROP CONSTRAINT products_catalog_brand_fk;
DROP TABLE catalog_brands;
