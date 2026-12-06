-- name: ListAdminProductsEnhanced :many
SELECT
    p.id,
    p.slug,
    p.brand,
    p.manufacturer,
    p.origin_country,
    p.vitola,
    p.ring_gauge,
    p.strength_level,
    p.aficionado_score,
    p.journal_score,
    COALESCE(pt_req.title, pt_zh.title, pt_en.title, p.slug) AS title,
    COALESCE(pt_req.short_description, pt_zh.short_description, pt_en.short_description, '') AS short_description,
    p.primary_image_key,
    p.is_active,
    p.status,
    p.tags,
    p.is_featured,
    p.is_new_arrival,
    COUNT(s.id)::bigint AS sku_count,
    COALESCE(SUM(s.available_stock), 0)::bigint AS total_stock,
    p.updated_at
FROM products p
LEFT JOIN product_translations pt_req
    ON pt_req.product_id = p.id AND pt_req.locale = @locale::text
LEFT JOIN product_translations pt_zh
    ON pt_zh.product_id = p.id AND pt_zh.locale = 'zh'
LEFT JOIN product_translations pt_en
    ON pt_en.product_id = p.id AND pt_en.locale = 'en'
LEFT JOIN product_skus s ON s.product_id = p.id
WHERE (@status::text = '' OR p.status = @status::text)
  AND (
      @query::text = ''
      OR COALESCE(pt_req.title, pt_zh.title, pt_en.title, p.slug) ILIKE '%' || @query::text || '%'
      OR p.brand ILIKE '%' || @query::text || '%'
      OR p.slug ILIKE '%' || @query::text || '%'
  )
GROUP BY p.id, pt_req.title, pt_zh.title, pt_en.title, pt_req.short_description, pt_zh.short_description, pt_en.short_description
ORDER BY p.id ASC;

-- name: InsertAdminProduct :one
INSERT INTO products (
    slug, brand, manufacturer, origin_country, vitola,
    length_mm, diameter_tenths_mm, ring_gauge, strength_level,
    smoking_duration, wrapper_origin, binder_origin, filler_origin,
    aficionado_score, journal_score, primary_image_key, gallery_image_keys,
    is_featured, is_new_arrival, is_active, status, tags
) VALUES (
    @slug, @brand, @manufacturer, UPPER(@origin_country::text), @vitola,
    @length_mm, @diameter_tenths_mm, @ring_gauge, @strength_level,
    @smoking_duration, @wrapper_origin, @binder_origin, @filler_origin,
    @aficionado_score, @journal_score, @primary_image_key, @gallery_image_keys,
    @is_featured, @is_new_arrival, (@status::text = 'active'), @status, @tags
)
RETURNING id;

-- name: UpdateAdminProduct :exec
UPDATE products
SET brand = @brand::text,
    manufacturer = @manufacturer::text,
    origin_country = UPPER(@origin_country::text),
    vitola = @vitola::text,
    ring_gauge = @ring_gauge::smallint,
    strength_level = @strength_level::smallint,
    wrapper_origin = @wrapper_origin::text,
    binder_origin = @binder_origin::text,
    filler_origin = @filler_origin::text,
    aficionado_score = @aficionado_score::smallint,
    journal_score = @journal_score::smallint,
    status = @status::text,
    is_active = (@status::text = 'active'),
    tags = @tags::text[],
    is_featured = @is_featured::boolean,
    is_new_arrival = @is_new_arrival::boolean,
    updated_at = NOW()
WHERE id = @id;

-- name: UpsertProductTranslation :exec
INSERT INTO product_translations (
    product_id, locale, title, short_description, description, origin_label, terroir_label
) VALUES (
    @product_id, @locale, @title, @short_description, @description, @origin_label, @terroir_label
)
ON CONFLICT (product_id, locale) DO UPDATE SET
    title = EXCLUDED.title,
    short_description = EXCLUDED.short_description,
    description = EXCLUDED.description,
    origin_label = EXCLUDED.origin_label,
    terroir_label = EXCLUDED.terroir_label;

-- name: BulkUpdateProductStatus :exec
UPDATE products
SET status = @status::text,
    is_active = (@status::text = 'active'),
    updated_at = NOW()
WHERE id = ANY(@product_ids::bigint[]);

-- name: BulkAddProductTag :exec
UPDATE products
SET tags = CASE
        WHEN NOT (@tag::text = ANY(tags)) THEN array_append(tags, @tag::text)
        ELSE tags
    END,
    updated_at = NOW()
WHERE id = ANY(@product_ids::bigint[]);

-- name: BulkRemoveProductTag :exec
UPDATE products
SET tags = array_remove(tags, @tag::text),
    updated_at = NOW()
WHERE id = ANY(@product_ids::bigint[]);

-- name: ListAdminCollections :many
SELECT
    c.id,
    c.slug,
    c.sort_order,
    c.is_active,
    c.collection_type,
    c.rule_match,
    c.rules_json,
    COALESCE(ct_req.title, ct_zh.title, ct_en.title, c.slug) AS title,
    COALESCE(ct_req.description, ct_zh.description, ct_en.description, '') AS description,
    COUNT(cp.product_id)::bigint AS product_count
FROM collections c
LEFT JOIN collection_translations ct_req
    ON ct_req.collection_id = c.id AND ct_req.locale = @locale::text
LEFT JOIN collection_translations ct_zh
    ON ct_zh.collection_id = c.id AND ct_zh.locale = 'zh'
LEFT JOIN collection_translations ct_en
    ON ct_en.collection_id = c.id AND ct_en.locale = 'en'
LEFT JOIN collection_membership cp ON cp.collection_id = c.id
GROUP BY c.id, ct_req.title, ct_zh.title, ct_en.title, ct_req.description, ct_zh.description, ct_en.description
ORDER BY c.sort_order ASC, c.id ASC;

-- name: InsertAdminCollection :one
INSERT INTO collections (slug, sort_order, is_active, collection_type, rule_match, rules_json)
VALUES (@slug, @sort_order, @is_active, @collection_type, @rule_match, @rules_json)
RETURNING id;

-- name: UpdateAdminCollection :exec
UPDATE collections
SET sort_order = @sort_order::int,
    is_active = @is_active::boolean,
    collection_type = @collection_type::text,
    rule_match = @rule_match::text,
    rules_json = @rules_json::jsonb,
    updated_at = NOW()
WHERE id = @id;

-- name: UpsertCollectionTranslation :exec
INSERT INTO collection_translations (collection_id, locale, title, description)
VALUES (@collection_id, @locale, @title, @description)
ON CONFLICT (collection_id, locale) DO UPDATE SET
    title = EXCLUDED.title,
    description = EXCLUDED.description;

-- name: ClearCollectionProducts :exec
DELETE FROM collection_products WHERE collection_id = @collection_id;

-- name: AddCollectionProduct :exec
INSERT INTO collection_products (collection_id, product_id, position)
VALUES (@collection_id, @product_id, @position)
ON CONFLICT (collection_id, product_id) DO UPDATE SET position = EXCLUDED.position;

-- name: ListCollectionProductIDs :many
SELECT product_id FROM collection_membership WHERE collection_id = @collection_id ORDER BY position ASC, product_id ASC;

-- name: ListInventoryLocations :many
SELECT id, code, name, country, is_primary, channel_sync_enabled, is_active
FROM inventory_locations
ORDER BY is_primary DESC, id ASC;

-- name: ListInventoryMovements :many
SELECT
    m.id,
    m.sku_id,
    s.sku_code,
    m.location_code,
    m.movement_type,
    m.delta_qty,
    m.stock_after,
    m.reference_code,
    m.actor,
    m.reason,
    m.created_at
FROM inventory_movements m
INNER JOIN product_skus s ON s.id = m.sku_id
ORDER BY m.created_at DESC, m.id DESC
LIMIT @row_limit::int;

-- name: ListPurchaseOrders :many
SELECT
    id, po_number, supplier_name, location_code, status, total_cost_chf_cents,
    expected_at, received_at, notes, created_at, updated_at
FROM purchase_orders
ORDER BY created_at DESC, id DESC;

-- name: ListPurchaseOrderItems :many
SELECT id, po_id, sku_id, sku_code, product_title, ordered_qty, received_qty, unit_cost_chf_cents
FROM purchase_order_items
WHERE po_id = @po_id
ORDER BY id ASC;

-- name: InsertPurchaseOrder :one
INSERT INTO purchase_orders (po_number, supplier_name, location_code, status, total_cost_chf_cents, expected_at, notes)
VALUES (@po_number, @supplier_name, @location_code, 'ordered', @total_cost_chf_cents, @expected_at, @notes)
RETURNING id, po_number, supplier_name, location_code, status, total_cost_chf_cents, expected_at, received_at, notes, created_at, updated_at;

-- name: InsertPurchaseOrderItem :one
INSERT INTO purchase_order_items (po_id, sku_id, sku_code, product_title, ordered_qty, received_qty, unit_cost_chf_cents)
VALUES (@po_id, @sku_id, @sku_code, @product_title, @ordered_qty, 0, @unit_cost_chf_cents)
RETURNING id, po_id, sku_id, sku_code, product_title, ordered_qty, received_qty, unit_cost_chf_cents;

-- name: GetPurchaseOrderForUpdate :one
SELECT id, po_number, location_code, status
FROM purchase_orders
WHERE id = @id
FOR UPDATE;

-- name: MarkPurchaseOrderReceived :one
UPDATE purchase_orders
SET status = 'received',
    received_at = NOW(),
    updated_at = NOW()
WHERE id = @id
RETURNING id, po_number, supplier_name, location_code, status, total_cost_chf_cents, expected_at, received_at, notes, created_at, updated_at;

-- name: MarkPurchaseOrderItemReceived :exec
UPDATE purchase_order_items
SET received_qty = ordered_qty
WHERE id = @id;

-- name: ListInventoryTransfers :many
SELECT
    t.id, t.transfer_number, t.sku_id, s.sku_code,
    t.from_location_code, t.to_location_code, t.quantity, t.status, t.notes, t.created_at
FROM inventory_transfers t
INNER JOIN product_skus s ON s.id = t.sku_id
ORDER BY t.created_at DESC, t.id DESC
LIMIT 50;

-- name: InsertInventoryTransfer :one
INSERT INTO inventory_transfers (transfer_number, sku_id, from_location_code, to_location_code, quantity, status, notes)
VALUES (@transfer_number, @sku_id, @from_location_code, @to_location_code, @quantity, 'completed', @notes)
RETURNING id, transfer_number, sku_id, from_location_code, to_location_code, quantity, status, notes, created_at;

-- name: ListAdminOrderReturns :many
SELECT
    r.id, r.return_number, r.order_id, r.order_number, r.customer_email,
    r.return_type, r.reason, r.status, r.refund_minor, r.currency, r.restock_items, r.admin_note, r.created_at, r.updated_at,
    ROUND(r.refund_minor::numeric * o.cny_exchange_rate_ppm / o.exchange_rate_ppm)::bigint AS refund_cny_minor
FROM order_returns r
JOIN orders o ON o.id = r.order_id
ORDER BY r.created_at DESC, r.id DESC
LIMIT 100;

-- name: GetAdminOrderReturnForUpdate :one
SELECT
    id, return_number, order_id, order_number, customer_email,
    return_type, reason, status, refund_minor, currency, restock_items, admin_note
FROM order_returns
WHERE id = @id
FOR UPDATE;

-- name: UpdateAdminOrderReturn :one
UPDATE order_returns r
SET status = @status::text,
    admin_note = @admin_note::text,
    restock_items = @restock_items::boolean,
    updated_at = NOW()
FROM orders o
WHERE r.id = @id AND o.id = r.order_id
RETURNING r.id, r.return_number, r.order_id, r.order_number, r.customer_email,
          r.return_type, r.reason, r.status, r.refund_minor, r.currency, r.restock_items, r.admin_note, r.created_at, r.updated_at,
          ROUND(r.refund_minor::numeric * o.cny_exchange_rate_ppm / o.exchange_rate_ppm)::bigint AS refund_cny_minor;

-- name: ListAdminCustomers :many
SELECT
    c.id, c.email, c.full_name, c.phone, c.default_country, c.default_state, c.default_city,
    c.tags, c.notes, c.assigned_agent_id, c.referred_by_code, c.marketing_opt_in, c.is_active, c.created_at,
    COALESCE(a.agent_code, '')::text AS assigned_agent_code,
    COALESCE(a.display_name, '')::text AS assigned_agent_name,
    COUNT(o.id)::bigint AS orders_count,
    COALESCE(SUM(CASE WHEN o.status IN ('paid','processing','shipped','delivered') THEN (o.total_minor * 1000000 + (o.exchange_rate_ppm / 2)) / o.exchange_rate_ppm ELSE 0 END), 0)::bigint AS lifetime_chf_cents,
    COALESCE(SUM(o.settlement_cny_minor) FILTER (WHERE o.status IN ('paid','processing','shipped','delivered')), 0)::bigint AS lifetime_cny_minor
FROM customers c
LEFT JOIN agents a ON a.id = c.assigned_agent_id
LEFT JOIN orders o ON o.customer_id = c.id OR LOWER(o.customer_email) = LOWER(c.email)
WHERE (
    @query::text = ''
    OR c.email ILIKE '%' || @query::text || '%'
    OR c.full_name ILIKE '%' || @query::text || '%'
    OR c.phone ILIKE '%' || @query::text || '%'
    OR c.referred_by_code ILIKE '%' || @query::text || '%'
)
GROUP BY c.id, a.agent_code, a.display_name
ORDER BY lifetime_cny_minor DESC, c.created_at DESC
LIMIT 150;

-- name: UpdateAdminCustomerCRM :one
UPDATE customers
SET tags = @tags::text[],
    notes = @notes::text,
    assigned_agent_id = @assigned_agent_id,
    is_active = @is_active::boolean,
    updated_at = NOW()
WHERE id = @id
RETURNING id, email, full_name, phone, tags, notes, assigned_agent_id, referred_by_code, is_active, created_at, updated_at;

-- name: ListAdminDiscounts :many
SELECT id, code, title, discount_type, value_int, min_order_chf_cents, max_uses, used_count, is_automatic, status, starts_at, ends_at, created_at
FROM discounts
ORDER BY id DESC;

-- name: InsertAdminDiscount :one
INSERT INTO discounts (code, title, discount_type, value_int, min_order_chf_cents, max_uses, is_automatic, status)
VALUES (UPPER(TRIM(@code::text)), @title, @discount_type, @value_int, @min_order_chf_cents, @max_uses, @is_automatic, @status)
RETURNING id, code, title, discount_type, value_int, min_order_chf_cents, max_uses, used_count, is_automatic, status, starts_at, ends_at, created_at;

-- name: UpdateAdminDiscount :one
UPDATE discounts
SET code = UPPER(TRIM(@code::text)),
    title = @title::text,
    discount_type = @discount_type::text,
    value_int = @value_int::bigint,
    min_order_chf_cents = @min_order_chf_cents::bigint,
    max_uses = @max_uses::int,
    is_automatic = @is_automatic::boolean,
    status = @status::text,
    updated_at = NOW()
WHERE id = @id
RETURNING id, code, title, discount_type, value_int, min_order_chf_cents, max_uses, used_count, is_automatic, status, starts_at, ends_at, created_at;

-- name: DeleteAdminDiscount :exec
DELETE FROM discounts WHERE id = @id;

-- name: ListMarketingCampaigns :many
SELECT c.id, c.name, c.channel_code, c.discount_code, c.utm_campaign, c.status, c.budget_chf_cents,
       (c.attributed_orders + COALESCE(stats.orders_count, 0))::int AS attributed_orders,
       (c.attributed_revenue_chf_cents + COALESCE(stats.revenue, 0))::bigint AS attributed_revenue_chf_cents,
       (c.attributed_revenue_cny_minor + COALESCE(stats.revenue_cny, 0))::bigint AS attributed_revenue_cny_minor,
       c.banner_title, c.created_at
FROM marketing_campaigns c
LEFT JOIN LATERAL (
    SELECT COUNT(*)::int AS orders_count,
           SUM(ROUND(o.total_minor::numeric * 1000000 / NULLIF(o.exchange_rate_ppm, 0))) AS revenue,
           SUM(o.settlement_cny_minor) AS revenue_cny
    FROM order_campaigns oc
    JOIN orders o ON o.id = oc.order_id
    WHERE oc.campaign_id = c.id AND o.status IN ('paid', 'processing', 'shipped', 'delivered')
) stats ON TRUE
ORDER BY c.id DESC;

-- name: InsertMarketingCampaign :one
INSERT INTO marketing_campaigns (name, channel_code, discount_code, utm_campaign, status, budget_chf_cents, banner_title)
VALUES (@name, @channel_code, UPPER(@discount_code::text), @utm_campaign, @status, @budget_chf_cents, @banner_title)
RETURNING id, name, channel_code, discount_code, utm_campaign, status, budget_chf_cents, attributed_orders, attributed_revenue_chf_cents, attributed_revenue_cny_minor, banner_title, created_at;

-- name: UpdateMarketingCampaign :one
UPDATE marketing_campaigns
SET name = @name::text,
    channel_code = @channel_code::text,
    discount_code = UPPER(@discount_code::text),
    utm_campaign = @utm_campaign::text,
    status = @status::text,
    budget_chf_cents = @budget_chf_cents::bigint,
    banner_title = @banner_title::text,
    updated_at = NOW()
WHERE id = @id
RETURNING id, name, channel_code, discount_code, utm_campaign, status, budget_chf_cents, attributed_orders, attributed_revenue_chf_cents, attributed_revenue_cny_minor, banner_title, created_at;

-- name: UpdateStoreThemeSettings :one
UPDATE store_theme_settings
SET theme_preset = @theme_preset::text,
    topbar_zh = @topbar_zh::text,
    topbar_en = @topbar_en::text,
    hero_headline_override = @hero_headline_override::text,
    accent_gold_hex = @accent_gold_hex::text,
    show_quick_strip = @show_quick_strip::boolean,
    show_editorial = @show_editorial::boolean,
    show_reviews = @show_reviews::boolean,
    show_journal = @show_journal::boolean,
    updated_at = NOW()
WHERE id = 1
RETURNING id, theme_preset, topbar_zh, topbar_en, hero_headline_override, accent_gold_hex, show_quick_strip, show_editorial, show_reviews, show_journal, updated_at;

-- name: ListSalesChannels :many
SELECT id, code, name, channel_type, is_enabled, auto_sync_stock, custom_utm_param, orders_count, updated_at
FROM sales_channels
ORDER BY id ASC;

-- name: UpdateSalesChannel :one
UPDATE sales_channels
SET is_enabled = @is_enabled::boolean,
    auto_sync_stock = @auto_sync_stock::boolean,
    custom_utm_param = @custom_utm_param::text,
    updated_at = NOW()
WHERE code = @code::text
RETURNING id, code, name, channel_type, is_enabled, auto_sync_stock, custom_utm_param, orders_count, updated_at;

-- name: IncrementSalesChannelOrders :exec
UPDATE sales_channels
SET orders_count = orders_count + 1,
    updated_at = NOW()
WHERE code = @code::text;

-- name: GetAdminCustomerByID :one
SELECT
    c.id, c.email, c.full_name, c.phone, c.default_country, c.default_state, c.default_city,
    c.default_address_line1, c.default_postal_code,
    c.tags, c.notes, c.assigned_agent_id, c.referred_by_code, c.marketing_opt_in, c.is_active, c.created_at,
    COALESCE(a.agent_code, '')::text AS assigned_agent_code,
    COALESCE(a.display_name, '')::text AS assigned_agent_name
FROM customers c
LEFT JOIN agents a ON a.id = c.assigned_agent_id
WHERE c.id = @id;

-- name: ListAdminCustomerOrders :many
SELECT
    id, order_number, status, shipping_country, shipping_city,
    display_currency, total_minor, tracking_number, referral_code, discount_code, created_at
FROM orders
WHERE customer_id = @customer_id
   OR LOWER(customer_email) = LOWER(@email::text)
ORDER BY created_at DESC, id DESC
LIMIT 50;

-- name: AdjustSKUStockReturning :one
UPDATE product_skus
SET available_stock = available_stock + @delta::int,
    updated_at = NOW()
WHERE id = @id
  AND available_stock + @delta::int >= 0
RETURNING available_stock;

-- name: GetActiveInventoryLocation :one
SELECT code FROM inventory_locations WHERE code = @code AND is_active;

-- name: GetWarehouseSKUQuantity :one
SELECT COALESCE((
    SELECT quantity FROM warehouse_sku_stock WHERE sku_id = @sku_id AND location_code = @location_code
), 0)::int;

-- name: SetWarehouseSKUQuantity :exec
INSERT INTO warehouse_sku_stock (sku_id, location_code, quantity)
VALUES (@sku_id, @location_code, @quantity)
ON CONFLICT (sku_id, location_code) DO UPDATE SET quantity = EXCLUDED.quantity;

-- name: ListWarehouseSKUQuantity :many
SELECT sku.id AS sku_id, sku.sku_code, loc.code AS location_code,
       CASE WHEN loc.code = 'GENEVA_BONDED' THEN sku.available_stock ELSE COALESCE(stock.quantity, 0) END::int AS quantity
FROM product_skus sku
CROSS JOIN inventory_locations loc
LEFT JOIN warehouse_sku_stock stock ON stock.sku_id = sku.id AND stock.location_code = loc.code
WHERE loc.is_active AND (loc.code = 'GENEVA_BONDED' OR stock.sku_id IS NOT NULL)
ORDER BY sku.sku_code, loc.code;

-- name: BulkUpdateProductMetadata :exec
UPDATE products
SET brand = COALESCE(NULLIF(@brand::text, ''), brand),
    manufacturer = COALESCE(NULLIF(@manufacturer::text, ''), manufacturer),
    vitola = COALESCE(NULLIF(@vitola::text, ''), vitola),
    updated_at = NOW()
WHERE id = ANY(@product_ids::bigint[]);

-- name: UpdateProductTranslationSummary :exec
INSERT INTO product_translations (product_id, locale, title, short_description, description, origin_label, terroir_label)
VALUES (@product_id, 'zh', @title, @short_description, '', '', '')
ON CONFLICT (product_id, locale) DO UPDATE
SET title = EXCLUDED.title, short_description = EXCLUDED.short_description;
