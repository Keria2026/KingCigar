-- name: GetOrderByIdempotencyKey :one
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
WHERE idempotency_key = @idempotency_key::text;

-- name: GetOrderByNumberAndEmail :one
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
WHERE order_number = @order_number::text
  AND LOWER(customer_email) = LOWER(@customer_email::text);

-- name: GetOrderByNumberForUpdate :one
SELECT
    id,
    order_number,
    status,
    customer_email,
    total_minor,
    display_currency,
    customer_id
FROM orders
WHERE order_number = @order_number::text
FOR UPDATE;

-- name: ListOrderItemsByOrderID :many
SELECT
    id,
    order_id,
    sku_id,
    product_slug,
    product_title,
    packaging_label,
    sticks_count,
    bundle_qty,
    quantity,
    total_units,
    unit_price_minor,
    bundle_saving_minor,
    line_total_minor,
    unit_cost_chf_cents,
    line_cost_cny_minor
FROM order_items
WHERE order_id = @order_id
ORDER BY id ASC;

-- name: DeductSKUStock :one
UPDATE product_skus
SET available_stock = available_stock - @qty::int,
    updated_at = NOW()
WHERE id = @sku_id
  AND is_active = TRUE
  AND available_stock >= @qty::int
RETURNING available_stock;

-- name: RestoreSKUStock :exec
UPDATE product_skus
SET available_stock = available_stock + @qty::int,
    updated_at = NOW()
WHERE id = @sku_id;

-- name: RestoreSKUStockReturning :one
UPDATE product_skus
SET available_stock = available_stock + @qty::int,
    updated_at = NOW()
WHERE id = @sku_id
RETURNING available_stock;

-- name: InsertInventoryMovement :exec
INSERT INTO inventory_movements (
    sku_id,
    location_code,
    movement_type,
    delta_qty,
    stock_after,
    reference_code,
    actor,
    reason
) VALUES (
    @sku_id,
    @location_code,
    @movement_type,
    @delta_qty,
    @stock_after,
    @reference_code,
    @actor,
    @reason
);

-- name: GetActiveDiscountByCode :one
SELECT
    id,
    code,
    title,
    discount_type,
    value_int,
    min_order_chf_cents,
    max_uses,
    used_count,
    is_automatic,
    status,
    starts_at,
    ends_at
FROM discounts
WHERE code = UPPER(@code::text)
  AND status = 'active'
  AND starts_at <= NOW()
  AND (ends_at IS NULL OR ends_at >= NOW())
  AND (max_uses = 0 OR used_count < max_uses);

-- name: IncrementDiscountUsedCount :execrows
UPDATE discounts
SET used_count = used_count + 1,
    updated_at = NOW()
WHERE id = @id
  AND status = 'active'
  AND starts_at <= NOW()
  AND (ends_at IS NULL OR ends_at >= NOW())
  AND (max_uses = 0 OR used_count < max_uses);

-- name: UpdateCommissionsStatusByOrder :exec
UPDATE agent_commissions
SET status = @status::text,
    updated_at = NOW()
WHERE order_id = @order_id
  AND status <> 'settled';

-- name: InsertOrder :one
INSERT INTO orders (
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
    payment_contacts,
    tracking_carrier,
    tracking_number,
    customer_id,
    agent_id,
    referral_code,
    discount_code,
    promo_discount_minor,
    channel_code,
    expires_at,
    cny_exchange_rate_ppm
) VALUES (
    @order_number,
    @idempotency_key,
    @status,
    @customer_email,
    @customer_name,
    @customer_phone,
    @shipping_country,
    @shipping_state,
    @shipping_city,
    @shipping_address_line1,
    @shipping_postal_code,
    @shipping_preference,
    @order_note,
    @display_currency,
    @settlement_currency,
    @exchange_rate_ppm,
    @subtotal_minor,
    @bundle_discount_minor,
    @tier_discount_minor,
    @shipping_minor,
    @tax_minor,
    @total_minor,
    @free_gift_included,
    @payment_provider,
    @payment_session_url,
    @payment_contacts,
    @tracking_carrier,
    @tracking_number,
    @customer_id,
    @agent_id,
    @referral_code,
    @discount_code,
    @promo_discount_minor,
    @channel_code,
    @expires_at,
    CASE WHEN @display_currency::char(3) = 'CNY' THEN @exchange_rate_ppm
         ELSE (SELECT exchange_rate_ppm FROM store_currencies WHERE code = 'CNY')
    END
)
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

-- name: InsertOrderItem :one
INSERT INTO order_items (
    order_id,
    sku_id,
    product_slug,
    product_title,
    packaging_label,
    sticks_count,
    bundle_qty,
    quantity,
    total_units,
    unit_price_minor,
    bundle_saving_minor,
    line_total_minor,
    unit_cost_chf_cents,
    line_cost_cny_minor
) VALUES (
    @order_id,
    @sku_id,
    @product_slug,
    @product_title,
    @packaging_label,
    @sticks_count,
    @bundle_qty,
    @quantity,
    @total_units,
    @unit_price_minor,
    @bundle_saving_minor,
    @line_total_minor,
    @unit_cost_chf_cents,
    @line_cost_cny_minor
)
RETURNING
    id,
    order_id,
    sku_id,
    product_slug,
    product_title,
    packaging_label,
    sticks_count,
    bundle_qty,
    quantity,
    total_units,
    unit_price_minor,
    bundle_saving_minor,
    line_total_minor,
    unit_cost_chf_cents,
    line_cost_cny_minor;

-- name: UpdateOrderStatus :exec
UPDATE orders
SET status = @status::text,
    updated_at = NOW()
WHERE id = @id;

-- name: InsertPaymentWebhookEvent :one
INSERT INTO payment_webhook_events (
    provider,
    event_id,
    order_number
) VALUES (
    @provider,
    @event_id,
    @order_number
)
ON CONFLICT (provider, event_id) DO NOTHING
RETURNING id;

-- name: GetCheckoutCampaign :one
SELECT c.id, c.channel_code
FROM marketing_campaigns c
JOIN sales_channels sc ON sc.code = c.channel_code AND sc.is_enabled
WHERE c.utm_campaign = @utm_campaign::text AND c.status = 'active'
ORDER BY c.id DESC
LIMIT 1;

-- name: GetCheckoutSalesChannel :one
SELECT code
FROM sales_channels
WHERE is_enabled AND (
    (@attribution::text <> '' AND custom_utm_param = @attribution::text)
    OR code = @requested_code::text
)
ORDER BY (custom_utm_param = @attribution::text AND @attribution::text <> '') DESC, id
LIMIT 1;

-- name: RecordOrderCampaign :exec
INSERT INTO order_campaigns (order_id, campaign_id) VALUES (@order_id, @campaign_id);
