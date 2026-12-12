-- name: CountPendingReturns :one
SELECT count(*)::bigint FROM order_returns WHERE status IN ('requested','approved');

-- name: ListAdminOrderReturns :many
SELECT count(*) OVER()::bigint AS matched_count,
    r.id, r.return_number, r.order_id, r.order_number, r.customer_email,
    r.return_type, r.reason, r.status, r.refund_minor, r.currency, r.restock_items, r.admin_note, r.created_at, r.updated_at, r.replacement_carrier, r.replacement_tracking,
    ROUND(r.refund_minor::numeric * o.hkd_exchange_rate_ppm / o.exchange_rate_ppm)::bigint AS refund_hkd_minor
FROM order_returns r
JOIN orders o ON o.id = r.order_id
WHERE (@status::text = '' OR r.status = @status OR (@status = 'open' AND r.status IN ('requested','approved')))
 AND (@query::text = '' OR r.return_number ILIKE '%' || @query || '%' OR r.order_number ILIKE '%' || @query || '%' OR r.customer_email ILIKE '%' || @query || '%' OR r.replacement_tracking ILIKE '%' || @query || '%')
ORDER BY (r.status IN ('requested','approved')) DESC, r.created_at DESC, r.id DESC
LIMIT @row_limit::int OFFSET @row_offset::int;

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
    replacement_carrier = @replacement_carrier, replacement_tracking = @replacement_tracking,
    updated_at = NOW()
FROM orders o
WHERE r.id = @id AND o.id = r.order_id
RETURNING r.id, r.return_number, r.order_id, r.order_number, r.customer_email,
          r.return_type, r.reason, r.status, r.refund_minor, r.currency, r.restock_items, r.admin_note, r.created_at, r.updated_at, r.replacement_carrier, r.replacement_tracking,
          ROUND(r.refund_minor::numeric * o.hkd_exchange_rate_ppm / o.exchange_rate_ppm)::bigint AS refund_hkd_minor;

-- name: ListAdminCustomers :many
SELECT
    c.id, c.email, c.full_name, c.phone, c.default_country, c.default_state, c.default_city,
    c.tags, c.notes, c.assigned_agent_id, c.referred_by_code, c.marketing_opt_in, c.is_active, c.created_at,
    COALESCE(a.agent_code, '')::text AS assigned_agent_code,
    COALESCE(a.display_name, '')::text AS assigned_agent_name,
    s.orders_count::bigint AS orders_count, s.lifetime_chf_cents::bigint AS lifetime_chf_cents, s.lifetime_hkd_minor::bigint AS lifetime_hkd_minor
FROM customers c
LEFT JOIN agents a ON a.id=c.assigned_agent_id
JOIN customer_sales_summary s ON s.customer_id=c.id
WHERE (
    @query::text = ''
    OR c.email ILIKE '%' || @query::text || '%'
    OR c.full_name ILIKE '%' || @query::text || '%'
    OR c.phone ILIKE '%' || @query::text || '%'
    OR c.default_city ILIKE '%' || @query::text || '%'
    OR a.agent_code ILIKE '%' || @query::text || '%'
    OR c.referred_by_code ILIKE '%' || @query::text || '%'
)
ORDER BY lifetime_hkd_minor DESC, c.created_at DESC,c.id DESC;

-- name: UpdateAdminCustomerCRM :one
UPDATE customers
SET tags = @tags::text[],
    notes = @notes::text,
    assigned_agent_id = CASE WHEN @set_assignment::boolean THEN sqlc.narg(assigned_agent_id)::bigint ELSE assigned_agent_id END,
    is_active = @is_active::boolean,
    updated_at = NOW()
WHERE id = @id
RETURNING id, email, full_name, phone, tags, notes, assigned_agent_id, referred_by_code, is_active, created_at, updated_at;

-- name: ListAdminDiscounts :many
SELECT id, code, title, discount_type, value_int, min_order_hkd_minor, max_uses, used_count, is_automatic, status, starts_at, ends_at, created_at
FROM discounts
ORDER BY id DESC;

-- name: InsertAdminDiscount :one
INSERT INTO discounts (code, title, discount_type, value_int, min_order_hkd_minor, max_uses, is_automatic, status)
VALUES (UPPER(TRIM(@code::text)), @title, @discount_type, @value_int, @min_order_hkd_minor, @max_uses, @is_automatic, @status)
RETURNING id, code, title, discount_type, value_int, min_order_hkd_minor, max_uses, used_count, is_automatic, status, starts_at, ends_at, created_at;

-- name: UpdateAdminDiscount :one
UPDATE discounts
SET code = UPPER(TRIM(@code::text)),
    title = @title::text,
    discount_type = @discount_type::text,
    value_int = @value_int::bigint,
    min_order_hkd_minor = @min_order_hkd_minor::bigint,
    max_uses = @max_uses::int,
    is_automatic = @is_automatic::boolean,
    status = @status::text,
    updated_at = NOW()
WHERE id = @id
RETURNING id, code, title, discount_type, value_int, min_order_hkd_minor, max_uses, used_count, is_automatic, status, starts_at, ends_at, created_at;

-- name: DeleteAdminDiscount :exec
DELETE FROM discounts WHERE id = @id;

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
    display_currency, total_minor, tracking_number, referral_code, acquisition_code, discount_code, created_at
FROM orders
WHERE customer_id = @customer_id OR (customer_id IS NULL AND LOWER(customer_email) = LOWER(@email::text))
ORDER BY created_at DESC, id DESC
LIMIT @row_limit::int OFFSET @row_offset::int;

-- name: DeleteAdminProduct :execrows
DELETE FROM products
WHERE id = @id;

-- name: GetAdminCustomerForUpdate :one
SELECT
    id,
    email,
    full_name,
    is_active
FROM customers
WHERE id = @id
FOR UPDATE;

-- name: CountCustomerOrdersForDelete :one
SELECT COUNT(*)::bigint
FROM orders
WHERE customer_id = @customer_id::bigint
   OR LOWER(customer_email) = LOWER(@email::text);

-- name: DeleteAdminCustomer :execrows
DELETE FROM customers
WHERE id = @id;

-- name: GetAdminDiscountForUpdate :one
SELECT
    id,
    code,
    title,
    status,
    used_count
FROM discounts
WHERE id = @id
FOR UPDATE;
