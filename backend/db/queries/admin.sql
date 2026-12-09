-- name: GetAdminOverviewStats :one
SELECT
    (SELECT COUNT(*)::bigint FROM products WHERE is_active = TRUE) AS total_products,
    (SELECT COUNT(*)::bigint FROM orders) AS total_orders,
    (SELECT COUNT(*)::bigint FROM orders WHERE status = 'pending_payment') AS pending_orders,
    COALESCE((
        SELECT SUM((total_minor * 1000000 + (exchange_rate_ppm / 2)) / exchange_rate_ppm)::bigint
        FROM orders
        WHERE status IN ('paid', 'processing', 'shipped', 'delivered')
    ), 0)::bigint AS paid_revenue_chf_cents,
    COALESCE((SELECT SUM(settlement_cny_minor) FROM orders
        WHERE status IN ('paid', 'processing', 'shipped', 'delivered')), 0)::bigint AS paid_revenue_cny_minor,
    (SELECT COUNT(*)::bigint FROM product_skus WHERE is_active = TRUE) AS active_skus,
    (SELECT COUNT(*)::bigint FROM product_skus WHERE is_active = TRUE AND available_stock <= low_stock_threshold) AS low_stock_skus;

-- name: ListAdminSKUInventory :many
SELECT
    s.id AS sku_id,
    s.sku_code,
    p.slug AS product_slug,
    COALESCE(pt_req.title, pt_zh.title, pt_en.title, p.slug) AS product_title,
    s.packaging_label_zh,
    s.packaging_label_en,
    s.packaging_label_fr,
    s.packaging_label_de,
    s.sticks_count,
    s.base_price_chf_cents,
    s.available_stock,
    s.low_stock_threshold,
    s.is_active
FROM product_skus s
INNER JOIN products p ON p.id = s.product_id
LEFT JOIN product_translations pt_req ON pt_req.product_id = p.id AND pt_req.locale = @locale::text
LEFT JOIN product_translations pt_zh ON pt_zh.product_id = p.id AND pt_zh.locale = 'zh'
LEFT JOIN product_translations pt_en ON pt_en.product_id = p.id AND pt_en.locale = 'en'
ORDER BY p.id ASC, s.is_default DESC, s.id ASC;

-- name: ListAdminRecentOrders :many
SELECT
    id,
    order_number,
    status,
    customer_email,
    customer_name,
    customer_phone,
    shipping_country,
    shipping_preference,
    display_currency,
    total_minor,
    settlement_cny_minor,
    free_gift_included,
    payment_provider,
    created_at
FROM orders
ORDER BY created_at DESC, id DESC
LIMIT @row_limit::int;

-- name: ListAdminProducts :many
SELECT
    p.id,
    p.slug,
    p.brand,
    p.origin_country,
    p.vitola,
    p.ring_gauge,
    p.strength_level,
    COALESCE(pt_req.title, pt_zh.title, pt_en.title, p.slug) AS title,
    p.primary_image_key,
    p.is_active,
    COUNT(s.id)::bigint AS sku_count
FROM products p
LEFT JOIN product_translations pt_req
    ON pt_req.product_id = p.id AND pt_req.locale = @locale::text
LEFT JOIN product_translations pt_zh
    ON pt_zh.product_id = p.id AND pt_zh.locale = 'zh'
LEFT JOIN product_translations pt_en
    ON pt_en.product_id = p.id AND pt_en.locale = 'en'
LEFT JOIN product_skus s ON s.product_id = p.id
GROUP BY p.id, p.slug, p.brand, p.origin_country, p.vitola, p.ring_gauge, p.strength_level, pt_req.title, pt_zh.title, pt_en.title, p.primary_image_key, p.is_active
ORDER BY p.id ASC;

-- name: ListAdminSKUs :many
SELECT
    s.id AS sku_id,
    s.product_id,
    p.slug AS product_slug,
    COALESCE(pt_req.title, pt_zh.title, pt_en.title, p.slug) AS product_title,
    p.brand AS product_brand,
    p.primary_image_key AS product_image_key,
    s.image_key,
    s.gallery_image_keys,
    s.image_width,
    s.image_height,
    s.sku_code,
    s.barcode,
    s.packaging_code,
    s.sticks_count,
    s.packaging_label_zh,
    s.packaging_label_en,
    s.packaging_label_fr,
    s.packaging_label_de,
    s.base_price_chf_cents,
    s.compare_at_chf_cents,
    s.cost_chf_cents,
    s.available_stock,
    s.low_stock_threshold,
    s.weight_grams,
    s.spec_attributes,
    s.is_default,
    s.is_active,
    s.created_at,
    s.updated_at
FROM product_skus s
INNER JOIN products p ON p.id = s.product_id
LEFT JOIN product_translations pt_req
    ON pt_req.product_id = p.id AND pt_req.locale = @locale::text
LEFT JOIN product_translations pt_zh
    ON pt_zh.product_id = p.id AND pt_zh.locale = 'zh'
LEFT JOIN product_translations pt_en
    ON pt_en.product_id = p.id AND pt_en.locale = 'en'
ORDER BY p.id ASC, s.is_default DESC, s.id ASC;

-- name: GetAdminSKUByID :one
SELECT
    s.id AS sku_id,
    s.product_id,
    p.slug AS product_slug,
    COALESCE(pt_req.title, pt_zh.title, pt_en.title, p.slug) AS product_title,
    p.brand AS product_brand,
    p.primary_image_key AS product_image_key,
    s.image_key,
    s.gallery_image_keys,
    s.image_width,
    s.image_height,
    s.sku_code,
    s.barcode,
    s.packaging_code,
    s.sticks_count,
    s.packaging_label_zh,
    s.packaging_label_en,
    s.packaging_label_fr,
    s.packaging_label_de,
    s.base_price_chf_cents,
    s.compare_at_chf_cents,
    s.cost_chf_cents,
    s.available_stock,
    s.low_stock_threshold,
    s.weight_grams,
    s.spec_attributes,
    s.is_default,
    s.is_active,
    s.created_at,
    s.updated_at
FROM product_skus s
INNER JOIN products p ON p.id = s.product_id
LEFT JOIN product_translations pt_req
    ON pt_req.product_id = p.id AND pt_req.locale = @locale::text
LEFT JOIN product_translations pt_zh
    ON pt_zh.product_id = p.id AND pt_zh.locale = 'zh'
LEFT JOIN product_translations pt_en
    ON pt_en.product_id = p.id AND pt_en.locale = 'en'
WHERE s.id = @id;

-- name: GetAdminSKUByIDForUpdate :one
SELECT
    id,
    product_id,
    sku_code,
    barcode,
    packaging_code,
    sticks_count,
    packaging_label_zh,
    packaging_label_en,
    packaging_label_fr,
    packaging_label_de,
    base_price_chf_cents,
    compare_at_chf_cents,
    cost_chf_cents,
    available_stock,
    low_stock_threshold,
    weight_grams,
    spec_attributes,
    image_key,
    gallery_image_keys,
    image_width,
    image_height,
    is_default,
    is_active,
    created_at,
    updated_at
FROM product_skus
WHERE id = @id
FOR UPDATE;

-- name: ProductExists :one
SELECT EXISTS(SELECT 1 FROM products WHERE id = @id) AS exists;

-- name: UnsetOtherDefaultSKUs :exec
UPDATE product_skus
SET is_default = FALSE,
    updated_at = NOW()
WHERE product_id = @product_id
  AND id <> @exclude_sku_id
  AND is_default = TRUE;

-- name: InsertAdminSKU :one
INSERT INTO product_skus (
    product_id,
    sku_code,
    barcode,
    packaging_code,
    sticks_count,
    packaging_label_zh,
    packaging_label_en,
    packaging_label_fr,
    packaging_label_de,
    base_price_chf_cents,
    compare_at_chf_cents,
    cost_chf_cents,
    available_stock,
    low_stock_threshold,
    weight_grams,
    spec_attributes,
    image_key,
    gallery_image_keys,
    image_width,
    image_height,
    is_default,
    is_active
) VALUES (
    @product_id,
    @sku_code,
    @barcode,
    @packaging_code,
    @sticks_count,
    @packaging_label_zh,
    @packaging_label_en,
    @packaging_label_fr,
    @packaging_label_de,
    @base_price_chf_cents,
    @compare_at_chf_cents,
    @cost_chf_cents,
    @available_stock,
    @low_stock_threshold,
    @weight_grams,
    @spec_attributes,
    @image_key,
    @gallery_image_keys::text[],
    @image_width,
    @image_height,
    @is_default,
    @is_active
)
RETURNING id;

-- name: UpdateAdminSKU :one
UPDATE product_skus
SET sku_code = @sku_code,
    barcode = @barcode,
    packaging_code = @packaging_code,
    sticks_count = @sticks_count,
    packaging_label_zh = @packaging_label_zh,
    packaging_label_en = @packaging_label_en,
    packaging_label_fr = @packaging_label_fr,
    packaging_label_de = @packaging_label_de,
    base_price_chf_cents = @base_price_chf_cents,
    compare_at_chf_cents = @compare_at_chf_cents,
    cost_chf_cents = @cost_chf_cents,
    available_stock = @available_stock,
    low_stock_threshold = @low_stock_threshold,
    weight_grams = @weight_grams,
    spec_attributes = @spec_attributes,
    image_key = @image_key,
    gallery_image_keys = @gallery_image_keys::text[],
    image_width = @image_width,
    image_height = @image_height,
    is_default = @is_default,
    is_active = @is_active,
    updated_at = NOW()
WHERE id = @id
RETURNING id;

-- name: AdjustAdminSKUStockDelta :one
UPDATE product_skus
SET available_stock = available_stock + @delta::int,
    updated_at = NOW()
WHERE id = @id
  AND available_stock + @delta::int >= 0
RETURNING available_stock;

-- name: SetAdminSKUStock :one
UPDATE product_skus
SET available_stock = @quantity::int,
    updated_at = NOW()
WHERE id = @id
  AND @quantity::int >= 0
RETURNING available_stock;

-- name: CountOrderItemsBySKUID :one
SELECT COUNT(*)::bigint
FROM order_items
WHERE sku_id = @sku_id;

-- name: DeleteAdminSKU :exec
DELETE FROM product_skus
WHERE id = @id;

-- name: CountOrderDeleteDependencies :one
SELECT
    (SELECT COUNT(*)::bigint FROM order_returns r WHERE r.order_id = @order_id) AS return_count,
    (SELECT COUNT(*)::bigint FROM agent_commissions ac WHERE ac.order_id = @order_id) AS commission_count;

-- name: DeleteAdminCancelledOrder :execrows
DELETE FROM orders
WHERE id = @id
  AND status = 'cancelled';

-- name: ListAdminOrdersFiltered :many
SELECT
    id,
    order_number,
    status,
    customer_email,
    customer_name,
    customer_phone,
    shipping_country,
    shipping_city,
    shipping_preference,
    display_currency,
    total_minor,
    settlement_cny_minor,
    free_gift_included,
    payment_provider,
    tracking_carrier,
    tracking_number,
    created_at,
    updated_at
FROM orders
WHERE (@status::text = '' OR status = @status::text)
  AND (
      @query::text = ''
      OR order_number ILIKE '%' || @query::text || '%'
      OR customer_email ILIKE '%' || @query::text || '%'
      OR customer_name ILIKE '%' || @query::text || '%'
      OR customer_phone ILIKE '%' || @query::text || '%'
      OR tracking_number ILIKE '%' || @query::text || '%'
  )
ORDER BY created_at DESC, id DESC
LIMIT @row_limit::int;

-- name: GetAdminOrderStatusCounts :many
SELECT
    status,
    COUNT(*)::bigint AS total
FROM orders
GROUP BY status;

-- name: GetAdminOrderByNumber :one
SELECT
    id,
    order_number,
    idempotency_key,
    status,
    customer_email,
    customer_name,
    customer_phone,
    shipping_country,
    shipping_state,
    shipping_city,
    shipping_address_line1,
    shipping_postal_code,
    shipping_preference,
    order_note,
    display_currency,
    settlement_currency,
    exchange_rate_ppm,
    subtotal_minor,
    bundle_discount_minor,
    tier_discount_minor,
    shipping_minor,
    tax_minor,
    total_minor,
    free_gift_included,
    payment_provider,
    payment_session_url,
    tracking_carrier,
    tracking_number,
    expires_at,
    created_at,
    updated_at,
    customer_id,
    agent_id,
    referral_code,
    discount_code,
    promo_discount_minor,
    channel_code,
    cny_exchange_rate_ppm,
    settlement_cny_minor,
    payment_contacts
FROM orders
WHERE order_number = @order_number::text;

-- name: GetAdminOrderByNumberForUpdate :one
SELECT
    id,
    order_number,
    status,
    customer_email,
    customer_name,
    customer_phone,
    shipping_country,
    display_currency,
    total_minor,
    payment_provider,
    tracking_carrier,
    tracking_number
FROM orders
WHERE order_number = @order_number::text
FOR UPDATE;

-- name: UpdateAdminOrderFulfillment :one
UPDATE orders
SET status = @status::text,
    tracking_carrier = @tracking_carrier::text,
    tracking_number = @tracking_number::text,
    updated_at = NOW()
WHERE id = @id
RETURNING
    id,
    order_number,
    idempotency_key,
    status,
    customer_email,
    customer_name,
    customer_phone,
    shipping_country,
    shipping_state,
    shipping_city,
    shipping_address_line1,
    shipping_postal_code,
    shipping_preference,
    order_note,
    display_currency,
    settlement_currency,
    exchange_rate_ppm,
    subtotal_minor,
    bundle_discount_minor,
    tier_discount_minor,
    shipping_minor,
    tax_minor,
    total_minor,
    free_gift_included,
    payment_provider,
    payment_session_url,
    tracking_carrier,
    tracking_number,
    expires_at,
    created_at,
    updated_at,
    customer_id,
    agent_id,
    referral_code,
    discount_code,
    promo_discount_minor,
    channel_code,
    cny_exchange_rate_ppm,
    settlement_cny_minor,
    payment_contacts;

-- name: InsertAuditLog :exec
INSERT INTO audit_logs (
    actor,
    action,
    entity_type,
    entity_id,
    summary,
    metadata
) VALUES (
    @actor,
    @action,
    @entity_type,
    @entity_id,
    @summary,
    @metadata
);

-- name: ListAuditLogs :many
SELECT
    id,
    actor,
    action,
    entity_type,
    entity_id,
    summary,
    metadata,
    created_at
FROM audit_logs
WHERE (@entity_type::text = '' OR entity_type = @entity_type::text)
ORDER BY created_at DESC, id DESC
LIMIT @row_limit::int;
