-- +goose Up
CREATE INDEX orders_customer_time ON orders(customer_id,created_at DESC,id DESC);
CREATE INDEX orders_guest_mail_time ON orders(lower(customer_email),created_at DESC,id DESC) WHERE customer_id IS NULL;
CREATE INDEX order_returns_time ON order_returns(created_at DESC,id DESC);
CREATE VIEW customer_sales_summary AS
SELECT c.id AS customer_id, count(o.id)::bigint AS orders_count,
 count(o.id) FILTER (WHERE EXISTS(SELECT 1 FROM order_returns r WHERE r.order_id=o.id))::bigint AS return_order_count,
 coalesce(sum(round(o.total_minor::numeric * 1000000 / o.exchange_rate_ppm)) FILTER (WHERE o.status IN ('paid','processing','shipped','delivered')),0)::bigint AS lifetime_chf_cents,
 coalesce(sum(o.settlement_hkd_minor) FILTER (WHERE o.status IN ('paid','processing','shipped','delivered')),0)::bigint AS lifetime_hkd_minor
FROM customers c LEFT JOIN orders o ON o.customer_id=c.id OR (o.customer_id IS NULL AND lower(o.customer_email)=lower(c.email))
GROUP BY c.id;
-- +goose Down
DROP VIEW customer_sales_summary;
DROP INDEX orders_customer_time;
DROP INDEX orders_guest_mail_time;
DROP INDEX order_returns_time;
