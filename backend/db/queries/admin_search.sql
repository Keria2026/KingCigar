-- name: SearchAdminOrders :many
SELECT
    id,
    order_number,
    status,
    customer_name,
    customer_email,
    customer_phone,
    display_currency,
    total_minor,
    settlement_hkd_minor
FROM orders
WHERE (
    @query::text = ''
    OR order_number ILIKE '%' || @query::text || '%'
    OR customer_name ILIKE '%' || @query::text || '%'
    OR customer_email ILIKE '%' || @query::text || '%'
    OR customer_phone ILIKE '%' || @query::text || '%'
    OR tracking_number ILIKE '%' || @query::text || '%'
)
ORDER BY created_at DESC
LIMIT @row_limit::int;

-- name: SearchAdminSKUs :many
SELECT
    s.id,
    s.sku_code,
    COALESCE(pt_req.title, pt_en.title, pt_zh.title, p.slug)::text AS product_title,
    CASE WHEN @locale::text='zh' THEN s.packaging_label_zh
        ELSE coalesce(nullif(s.packaging_label_en,''),s.packaging_label_zh) END::text AS packaging_label,
    s.available_stock,
    s.base_price_hkd_minor,
    s.is_active
FROM product_skus s
INNER JOIN products p ON p.id = s.product_id
LEFT JOIN product_translations pt_req
    ON pt_req.product_id = p.id AND pt_req.locale = @locale::text
LEFT JOIN product_translations pt_zh
    ON pt_zh.product_id = p.id AND pt_zh.locale = 'zh'
LEFT JOIN product_translations pt_en
    ON pt_en.product_id = p.id AND pt_en.locale = 'en'
WHERE (
    @query::text = ''
    OR s.sku_code ILIKE '%' || @query::text || '%'
    OR p.brand ILIKE '%' || @query::text || '%'
    OR s.packaging_label_zh ILIKE '%' || @query::text || '%'
    OR s.packaging_label_en ILIKE '%' || @query::text || '%'
    OR COALESCE(pt_req.title, '') ILIKE '%' || @query::text || '%'
    OR COALESCE(pt_zh.title, '') ILIKE '%' || @query::text || '%'
    OR COALESCE(pt_en.title, '') ILIKE '%' || @query::text || '%'
)
ORDER BY s.available_stock ASC, s.id ASC
LIMIT @row_limit::int;

-- name: SearchAdminCustomers :many
SELECT
    id,
    email,
    full_name,
    phone,
    default_city,
    is_active
FROM customers
WHERE (
    @query::text = ''
    OR full_name ILIKE '%' || @query::text || '%'
    OR email ILIKE '%' || @query::text || '%'
    OR phone ILIKE '%' || @query::text || '%'
    OR referred_by_code ILIKE '%' || @query::text || '%'
)
ORDER BY created_at DESC
LIMIT @row_limit::int;

-- name: SearchAdminAgents :many
SELECT
    id,
    agent_code,
    display_name,
    email,
    phone,
    level,
    status
FROM agents
WHERE (
    @query::text = ''
    OR display_name ILIKE '%' || @query::text || '%'
    OR email ILIKE '%' || @query::text || '%'
    OR agent_code ILIKE '%' || @query::text || '%'
    OR phone ILIKE '%' || @query::text || '%'
)
ORDER BY level ASC, id ASC
LIMIT @row_limit::int;
