-- name: GetOperatingTotals :one
SELECT coalesce(sum(f.sales),0)::bigint AS sales, coalesce(sum(f.profit),0)::bigint AS profit,
       (SELECT count(*) FROM orders placed WHERE placed.created_at >= @start_at::timestamptz AND placed.created_at < @end_at::timestamptz)::bigint AS placed_orders,
       count(*)::bigint AS orders, count(DISTINCT f.buyer)::bigint AS buyers,
       count(DISTINCT f.buyer) FILTER (WHERE EXISTS (
           SELECT 1 FROM orders old WHERE lower(trim(old.customer_email))=f.buyer
             AND old.status IN ('paid','processing','shipped','delivered') AND old.created_at < @start_at::timestamptz
       ))::bigint AS repeat_buyers,
       (SELECT count(*) FROM customers c WHERE c.created_at >= @start_at AND c.created_at < @end_at::timestamptz)::bigint AS new_customers,
       count(*) FILTER (WHERE f.agent_id IS NOT NULL)::bigint AS agent_orders,
       count(DISTINCT f.agent_id)::bigint AS active_agents,
       coalesce(sum(f.sales) FILTER (WHERE f.agent_id IS NOT NULL),0)::bigint AS agent_sales,
       coalesce(sum(f.commission),0)::bigint AS commission
FROM report_paid_orders f WHERE f.created_at >= @start_at AND f.created_at < @end_at;

-- name: ListOperatingTrend :many
SELECT floor(extract(epoch FROM (f.created_at - @start_at::timestamptz)) / @bucket_seconds::bigint)::integer AS slot,
       sum(f.sales)::bigint AS sales, sum(f.profit)::bigint AS profit, count(*)::bigint AS orders
FROM report_paid_orders f WHERE f.created_at >= @start_at AND f.created_at < @end_at::timestamptz
GROUP BY 1 ORDER BY 1;

-- name: ListOperatingAgents :many
SELECT a.display_name,a.agent_code, count(*)::bigint AS orders,sum(f.sales)::bigint AS sales,sum(f.commission)::bigint AS commission
FROM report_paid_orders f JOIN agents a ON a.id=f.agent_id
WHERE f.created_at >= @start_at::timestamptz AND f.created_at < @end_at::timestamptz
GROUP BY a.id ORDER BY sales DESC, orders DESC,a.id LIMIT 10;

-- name: ListOperatingTurnover :many
WITH sold AS (
    SELECT i.sku_id,sum(i.total_units)::bigint AS units FROM order_items i JOIN orders o ON o.id=i.order_id
    WHERE o.status IN ('paid','processing','shipped','delivered') AND o.created_at >= @start_at::timestamptz AND o.created_at < @end_at::timestamptz
    GROUP BY i.sku_id
), levels AS (
    SELECT p.brand,s.sku_code,coalesce(t.title,s.sku_code)::text AS title,
           coalesce(sold.units,0)::bigint AS units,coalesce(op.quantity,0)::bigint AS opening,cl.quantity::bigint AS closing,
           (coalesce(op.estimated,false) OR cl.estimated)::boolean AS estimated
    FROM product_skus s JOIN products p ON p.id=s.product_id
    LEFT JOIN product_translations t ON t.product_id=p.id AND t.locale = @locale::text
    LEFT JOIN sold ON s.id=sold.sku_id
    LEFT JOIN LATERAL (SELECT l.quantity,l.estimated FROM report_stock_levels l WHERE l.sku_id=s.id AND l.observed_at < @start_at ORDER BY l.observed_at DESC,l.id DESC LIMIT 1) op ON true
    JOIN LATERAL (SELECT l.quantity,l.estimated FROM report_stock_levels l WHERE l.sku_id=s.id AND l.observed_at < @end_at ORDER BY l.observed_at DESC,l.id DESC LIMIT 1) cl ON true
), combined AS (
    SELECT 'sku'::text AS kind, sku_code AS code,title,units,opening,closing,estimated FROM levels
    UNION ALL
    SELECT 'brand'::text,brand,brand,sum(units)::bigint,sum(opening)::bigint,sum(closing)::bigint,bool_or(estimated) FROM levels GROUP BY brand
), ranked AS (
    SELECT combined.*,row_number() OVER(PARTITION BY kind ORDER BY units::numeric/(opening+closing) DESC,units DESC,code) AS high_rank,
        row_number() OVER(PARTITION BY kind ORDER BY units::numeric/(opening+closing),units,code) AS low_rank
    FROM combined WHERE opening+closing>0
)
SELECT kind::text,code::text,title::text,units::bigint,opening::bigint,closing::bigint,estimated::boolean,
    round(20000::numeric*units/(opening+closing))::bigint AS rate_bps,high_rank::bigint,low_rank::bigint
FROM ranked WHERE (high_rank<=5 AND units>0) OR low_rank<=5 ORDER BY kind,high_rank;
