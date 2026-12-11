-- +goose Up
CREATE VIEW report_paid_orders AS
SELECT o.id, o.created_at, lower(trim(o.customer_email)) AS buyer, o.agent_id,
       o.settlement_cny_minor AS sales,
       greatest(o.settlement_cny_minor - round(o.shipping_minor::numeric * o.cny_exchange_rate_ppm / o.exchange_rate_ppm)::bigint, 0)
           - costs.amount - commissions.amount AS profit,
       commissions.amount AS commission
FROM orders o
CROSS JOIN LATERAL (SELECT coalesce(sum(i.line_cost_cny_minor),0)::bigint AS amount FROM order_items i WHERE i.order_id=o.id) costs
CROSS JOIN LATERAL (SELECT coalesce(sum(c.commission_cny_minor),0)::bigint AS amount FROM agent_commissions c WHERE c.order_id=o.id AND c.status <> 'cancelled') commissions
WHERE o.status IN ('paid','processing','shipped','delivered');
CREATE INDEX orders_paid_buyer_date_idx ON orders (lower(trim(customer_email)),created_at)
    WHERE status IN ('paid','processing','shipped','delivered');

CREATE TABLE report_stock_levels (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    sku_id bigint NOT NULL REFERENCES product_skus(id) ON DELETE CASCADE,
    observed_at timestamptz NOT NULL,
    quantity integer NOT NULL CHECK (quantity >= 0),
    estimated boolean NOT NULL DEFAULT false
);
CREATE INDEX report_stock_time_idx ON report_stock_levels(sku_id,observed_at DESC,id DESC);

-- Serialize the historical baseline with concurrent catalog changes.
LOCK TABLE product_skus IN SHARE ROW EXCLUSIVE MODE;
INSERT INTO report_stock_levels(sku_id,observed_at,quantity,estimated)
SELECT s.id,s.created_at,greatest(0,coalesce(first_move.stock_after-first_move.delta_qty,s.available_stock)),true
FROM product_skus s LEFT JOIN LATERAL (
    SELECT m.stock_after,m.delta_qty FROM inventory_movements m WHERE m.sku_id=s.id ORDER BY m.created_at,m.id LIMIT 1
) first_move ON true;
INSERT INTO report_stock_levels(sku_id,observed_at,quantity,estimated)
SELECT sku_id,created_at,stock_after,true FROM inventory_movements ORDER BY created_at,id;
INSERT INTO report_stock_levels(sku_id,observed_at,quantity)
SELECT id,statement_timestamp(),available_stock FROM product_skus;

-- +goose StatementBegin
CREATE FUNCTION record_report_stock() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP='INSERT' OR NEW.available_stock IS DISTINCT FROM OLD.available_stock THEN
        INSERT INTO report_stock_levels(sku_id,observed_at,quantity)
        VALUES (NEW.id,clock_timestamp(),NEW.available_stock);
    END IF;
    RETURN NEW;
END $$;
-- +goose StatementEnd
CREATE TRIGGER sku_report_stock AFTER INSERT OR UPDATE OF available_stock ON product_skus
FOR EACH ROW EXECUTE FUNCTION record_report_stock();

UPDATE admin_roles SET permissions=array_append(permissions,'reports:read')
WHERE code='finance_auditor' AND NOT ('reports:read'=ANY(permissions));

-- +goose Down
UPDATE admin_roles SET permissions=array_remove(permissions,'reports:read') WHERE 'reports:read'=ANY(permissions);
DROP TRIGGER sku_report_stock ON product_skus;
DROP FUNCTION record_report_stock();
DROP TABLE report_stock_levels;
DROP INDEX orders_paid_buyer_date_idx;
DROP VIEW report_paid_orders;
