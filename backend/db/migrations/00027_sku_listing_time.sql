-- +goose Up
ALTER TABLE product_skus ADD COLUMN listed_at timestamptz;
-- Earlier catalogs did not track publication separately from SKU creation.
UPDATE product_skus SET listed_at = created_at;
ALTER TABLE product_skus ALTER COLUMN listed_at SET DEFAULT now(),
                         ALTER COLUMN listed_at SET NOT NULL;

-- +goose StatementBegin
CREATE FUNCTION stamp_sku_relisting() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    NEW.listed_at := now();
    RETURN NEW;
END $$;
-- +goose StatementEnd
CREATE TRIGGER sku_relisted BEFORE UPDATE OF is_active ON product_skus
FOR EACH ROW WHEN (NEW.is_active AND NOT OLD.is_active) EXECUTE FUNCTION stamp_sku_relisting();

-- Legacy product publishing and bulk status updates also make an existing SKU visible.
-- +goose StatementBegin
CREATE FUNCTION stamp_product_relisting() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    UPDATE product_skus SET listed_at = now() WHERE product_id = NEW.id AND is_active;
    RETURN NEW;
END $$;
-- +goose StatementEnd
CREATE TRIGGER product_relisted AFTER UPDATE OF is_active,status ON products
FOR EACH ROW WHEN (NEW.is_active AND NEW.status='active' AND NOT (OLD.is_active AND OLD.status='active'))
EXECUTE FUNCTION stamp_product_relisting();

-- +goose Down
DROP TRIGGER product_relisted ON products;
DROP FUNCTION stamp_product_relisting();
DROP TRIGGER sku_relisted ON product_skus;
DROP FUNCTION stamp_sku_relisting();
ALTER TABLE product_skus DROP COLUMN listed_at;
