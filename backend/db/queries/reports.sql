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
       coalesce(sum(f.commission),0)::bigint AS commission,
       (SELECT coalesce(sum(r.amount_minor),0)::bigint FROM commission_refund_reviews r WHERE r.created_at >= @start_at AND r.created_at < @end_at)::bigint AS refund_opened,
       (SELECT coalesce(sum(r.amount_minor),0)::bigint FROM commission_refund_actions r WHERE r.created_at >= @start_at AND r.created_at < @end_at AND r.decision='absorb')::bigint AS refund_absorbed,
       (SELECT coalesce(sum(r.amount_minor),0)::bigint FROM commission_refund_actions r WHERE r.created_at >= @start_at AND r.created_at < @end_at AND r.decision='offset')::bigint AS refund_offset,
       ((SELECT coalesce(sum(r.amount_minor),0) FROM commission_refund_reviews r WHERE r.created_at < @end_at)
         -(SELECT coalesce(sum(x.amount_minor),0) FROM commission_refund_actions x WHERE x.created_at < @end_at))::bigint AS refund_pending
FROM report_paid_orders f WHERE f.created_at >= @start_at AND f.created_at < @end_at;

-- name: ListOperatingTrend :many
WITH movements AS (
    SELECT p.created_at,p.sales,p.profit,1 AS orders FROM report_paid_orders p WHERE p.created_at >= @start_at::timestamptz AND p.created_at < @end_at::timestamptz
    UNION ALL
    SELECT a.created_at,0::bigint,-a.amount_minor,0 FROM commission_refund_actions a WHERE a.decision='absorb' AND a.created_at >= @start_at AND a.created_at < @end_at
)
SELECT floor(extract(epoch FROM (f.created_at - @start_at::timestamptz)) / @bucket_seconds::bigint)::integer AS slot,
       sum(f.sales)::bigint AS sales, sum(f.profit)::bigint AS profit, sum(f.orders)::bigint AS orders
FROM movements f
GROUP BY 1 ORDER BY 1;

-- name: ListOperatingAgents :many
SELECT a.display_name,a.agent_code, count(*)::bigint AS orders,sum(f.sales)::bigint AS sales,sum(f.commission)::bigint AS commission
FROM report_paid_orders f JOIN agents a ON a.id=f.agent_id
WHERE f.created_at >= @start_at::timestamptz AND f.created_at < @end_at::timestamptz
GROUP BY a.id ORDER BY sales DESC, orders DESC,a.id LIMIT 10;

-- name: ListOperatingTurnover :many
WITH cutoffs AS (
    SELECT @start_at::timestamptz AS boundary,true AS opening
    UNION ALL SELECT @end_at::timestamptz,false
), stock AS (
    SELECT v.id AS version_id,0::bigint AS units,CASE WHEN b.opening THEN l.quantity ELSE 0 END AS opening,
        CASE WHEN b.opening THEN 0 ELSE l.quantity END AS closing,l.estimated
    FROM (SELECT DISTINCT sku_id FROM report_catalog_versions) s CROSS JOIN cutoffs b
    JOIN LATERAL (SELECT x.quantity,x.estimated FROM report_stock_levels x
        WHERE x.sku_id=s.sku_id AND x.observed_at<b.boundary ORDER BY x.observed_at DESC,x.id DESC LIMIT 1) l ON l.quantity>0
    JOIN LATERAL (SELECT x.id FROM report_catalog_versions x
        WHERE x.sku_id=s.sku_id AND x.effective_at<b.boundary ORDER BY x.effective_at DESC,x.id DESC LIMIT 1) v ON true
), facts AS (
    SELECT version_id,units,opening,closing,estimated FROM stock
    UNION ALL
    SELECT c.version_id,sum(i.total_units)::bigint,0,0,false
    FROM order_items i JOIN orders o ON o.id=i.order_id JOIN report_item_catalog c ON c.item_id=i.id
    WHERE o.status IN ('paid','processing','shipped','delivered') AND o.created_at >= @start_at AND o.created_at < @end_at
    GROUP BY c.version_id
), levels AS (
    SELECT v.id,v.brand,v.sku_code,coalesce(v.titles->> @locale::text,v.sku_code)::text AS title,
           f.units,f.opening,f.closing,(f.estimated OR v.estimated)::boolean AS estimated
    FROM facts f JOIN report_catalog_versions v ON v.id=f.version_id
), combined AS (
    SELECT 'sku'::text AS kind,sku_code AS code,(array_agg(title ORDER BY id DESC))[1]::text AS title,
           sum(units)::bigint AS units,sum(opening)::bigint AS opening,sum(closing)::bigint AS closing,bool_or(estimated) AS estimated
    FROM levels GROUP BY sku_code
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
