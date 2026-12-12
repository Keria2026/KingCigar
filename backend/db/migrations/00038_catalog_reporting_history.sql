-- +goose Up
-- Historical dimensions are append-only. The next version ends the previous
-- version's interval. Snapshot translated titles only on changes to the listing.
LOCK TABLE product_skus,products,product_translations,order_items IN SHARE ROW EXCLUSIVE MODE;
CREATE TABLE report_catalog_versions (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    sku_id bigint NOT NULL,
    effective_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    brand text NOT NULL,
    sku_code text NOT NULL,
    titles jsonb NOT NULL,
    estimated boolean NOT NULL DEFAULT false
);
CREATE INDEX report_catalog_at ON report_catalog_versions(sku_id,effective_at DESC,id DESC);
CREATE VIEW current_report_catalog AS
    SELECT s.id AS sku_id,s.product_id,p.brand,s.sku_code,
        coalesce((SELECT jsonb_object_agg(t.locale,t.title) FROM product_translations t
                  WHERE t.product_id=s.product_id),'{}'::jsonb) AS titles
    FROM product_skus s JOIN products p ON p.id=s.product_id;

CREATE TABLE report_item_catalog (
    item_id bigint PRIMARY KEY REFERENCES order_items(id) ON DELETE CASCADE,
    version_id bigint NOT NULL REFERENCES report_catalog_versions(id)
);
-- Before this migration brand changes were not recorded. Mark those valuations.
INSERT INTO report_catalog_versions(sku_id,effective_at,brand,sku_code,titles,estimated)
    SELECT sku_id,'0001-01-01 00:00:00Z',brand,sku_code,titles,true FROM current_report_catalog;
INSERT INTO report_item_catalog(item_id,version_id)
    SELECT i.id,v.id FROM order_items i JOIN report_catalog_versions v ON v.sku_id=i.sku_id;
INSERT INTO report_catalog_versions(sku_id,effective_at,brand,sku_code,titles)
    SELECT sku_id,statement_timestamp(),brand,sku_code,titles FROM current_report_catalog;

-- +goose StatementBegin
CREATE FUNCTION record_catalog_version() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
    target_sku bigint;
    target_product bigint;
BEGIN
    IF TG_TABLE_NAME='product_skus' THEN
        target_sku:=NEW.id;
    ELSIF TG_TABLE_NAME='products' THEN
        target_product:=NEW.id;
    ELSE
        target_product:=CASE WHEN TG_OP='DELETE' THEN OLD.product_id ELSE NEW.product_id END;
    END IF;
    INSERT INTO report_catalog_versions(sku_id,brand,sku_code,titles)
        SELECT sku_id,brand,sku_code,titles FROM current_report_catalog
        WHERE sku_id=target_sku OR product_id=target_product;
    RETURN NULL;
END $$;
-- +goose StatementEnd
CREATE TRIGGER report_new_listing AFTER INSERT ON product_skus FOR EACH ROW EXECUTE FUNCTION record_catalog_version();
CREATE TRIGGER report_changed_listing AFTER UPDATE OF sku_code,product_id ON product_skus FOR EACH ROW
    WHEN (NEW.sku_code IS DISTINCT FROM OLD.sku_code OR NEW.product_id IS DISTINCT FROM OLD.product_id)
    EXECUTE FUNCTION record_catalog_version();
CREATE TRIGGER report_brand_changed AFTER UPDATE OF brand ON products FOR EACH ROW
    WHEN (NEW.brand IS DISTINCT FROM OLD.brand) EXECUTE FUNCTION record_catalog_version();
CREATE TRIGGER report_translation_changed AFTER INSERT OR UPDATE OF title OR DELETE ON product_translations
    FOR EACH ROW EXECUTE FUNCTION record_catalog_version();

-- +goose StatementBegin
CREATE FUNCTION freeze_order_catalog() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    INSERT INTO report_item_catalog(item_id,version_id)
        VALUES (NEW.id,(SELECT id FROM report_catalog_versions WHERE sku_id=NEW.sku_id
                        ORDER BY effective_at DESC,id DESC LIMIT 1));
    RETURN NULL;
END $$;
-- +goose StatementEnd
CREATE TRIGGER report_order_attribution AFTER INSERT ON order_items FOR EACH ROW EXECUTE FUNCTION freeze_order_catalog();

-- A retired unsold SKU must not disappear from a closed inventory period.
ALTER TABLE report_stock_levels DROP CONSTRAINT report_stock_levels_sku_id_fkey;
-- +goose StatementBegin
CREATE FUNCTION close_report_inventory() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    INSERT INTO report_stock_levels(sku_id,observed_at,quantity) VALUES (OLD.id,clock_timestamp(),0);
    RETURN NULL;
END $$;
-- +goose StatementEnd
CREATE TRIGGER report_retired_stock AFTER DELETE ON product_skus FOR EACH ROW EXECUTE FUNCTION close_report_inventory();

-- +goose Down
-- +goose StatementBegin
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM report_stock_levels l WHERE NOT EXISTS(SELECT 1 FROM product_skus s WHERE s.id=l.sku_id))
 THEN RAISE EXCEPTION 'Cannot discard archived stock balances'; END IF;
END $$;
-- +goose StatementEnd
DROP TRIGGER report_retired_stock ON product_skus;
DROP FUNCTION close_report_inventory();
ALTER TABLE report_stock_levels ADD FOREIGN KEY (sku_id) REFERENCES product_skus(id) ON DELETE CASCADE;
DROP TRIGGER report_order_attribution ON order_items;
DROP FUNCTION freeze_order_catalog();
DROP TRIGGER report_translation_changed ON product_translations;
DROP TRIGGER report_brand_changed ON products;
DROP TRIGGER report_changed_listing ON product_skus;
DROP TRIGGER report_new_listing ON product_skus;
DROP FUNCTION record_catalog_version();
DROP TABLE report_item_catalog;
DROP VIEW current_report_catalog;
DROP TABLE report_catalog_versions;
