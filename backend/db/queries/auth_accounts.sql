-- name: GetAdminUserByEmail :one
SELECT
    u.id,
    u.email,
    u.password_hash,
    u.display_name,
    u.is_super_admin,
    u.is_active,
    u.role_id,
    r.code AS role_code,
    r.name AS role_name,
    r.permissions AS role_permissions,
    u.last_login_at,
    u.created_at
FROM admin_users u
INNER JOIN admin_roles r ON r.id = u.role_id
WHERE LOWER(u.email) = LOWER(@email::text);

-- name: GetAdminUserByID :one
SELECT
    u.id,
    u.email,
    u.display_name,
    u.is_super_admin,
    u.is_active,
    u.role_id,
    r.code AS role_code,
    r.name AS role_name,
    r.permissions AS role_permissions,
    u.last_login_at,
    u.created_at
FROM admin_users u
INNER JOIN admin_roles r ON r.id = u.role_id
WHERE u.id = @id;

-- name: TouchAdminLastLogin :exec
UPDATE admin_users
SET last_login_at = NOW(),
    updated_at = NOW()
WHERE id = @id;

-- name: GetCustomerByEmail :one
SELECT
    id,
    email,
    password_hash,
    full_name,
    phone,
    default_country,
    default_state,
    default_city,
    default_address_line1,
    default_postal_code,
    tags,
    notes,
    assigned_agent_id,
    referred_by_code,
    marketing_opt_in,
    is_active,
    created_at,
    updated_at
FROM customers
WHERE LOWER(email) = LOWER(@email::text);

-- name: GetCustomerByID :one
SELECT
    id,
    email,
    password_hash,
    full_name,
    phone,
    default_country,
    default_state,
    default_city,
    default_address_line1,
    default_postal_code,
    tags,
    notes,
    assigned_agent_id,
    referred_by_code,
    marketing_opt_in,
    is_active,
    created_at,
    updated_at
FROM customers
WHERE id = @id;

-- name: UpsertCustomerAccount :one
INSERT INTO customers (
    email,
    password_hash,
    full_name,
    phone,
    assigned_agent_id,
    referred_by_code
) VALUES (
    LOWER(TRIM(@email::text)),
    @password_hash,
    @full_name,
    @phone,
    @assigned_agent_id,
    @referred_by_code
)
ON CONFLICT (email) DO UPDATE SET
    password_hash = CASE
        WHEN customers.password_hash = '' THEN EXCLUDED.password_hash
        ELSE customers.password_hash
    END,
    full_name = CASE
        WHEN customers.full_name = '' THEN EXCLUDED.full_name
        ELSE customers.full_name
    END,
    phone = CASE
        WHEN customers.phone = '' THEN EXCLUDED.phone
        ELSE customers.phone
    END,
    assigned_agent_id = COALESCE(customers.assigned_agent_id, EXCLUDED.assigned_agent_id),
    referred_by_code = CASE
        WHEN customers.referred_by_code = '' THEN EXCLUDED.referred_by_code
        ELSE customers.referred_by_code
    END,
    updated_at = NOW()
RETURNING
    id,
    email,
    password_hash,
    full_name,
    phone,
    default_country,
    default_state,
    default_city,
    default_address_line1,
    default_postal_code,
    tags,
    notes,
    assigned_agent_id,
    referred_by_code,
    marketing_opt_in,
    is_active,
    created_at,
    updated_at;

-- name: UpdateCustomerProfile :one
UPDATE customers
SET full_name = @full_name::text,
    phone = @phone::text,
    default_country = UPPER(@default_country::text),
    default_state = @default_state::text,
    default_city = @default_city::text,
    default_address_line1 = @default_address_line1::text,
    default_postal_code = @default_postal_code::text,
    marketing_opt_in = @marketing_opt_in::boolean,
    updated_at = NOW()
WHERE id = @id
RETURNING
    id,
    email,
    password_hash,
    full_name,
    phone,
    default_country,
    default_state,
    default_city,
    default_address_line1,
    default_postal_code,
    tags,
    notes,
    assigned_agent_id,
    referred_by_code,
    marketing_opt_in,
    is_active,
    created_at,
    updated_at;

-- name: BindOrdersByEmailToCustomer :exec
UPDATE orders
SET customer_id = @customer_id
WHERE LOWER(customer_email) = LOWER(@email::text)
  AND customer_id IS NULL;

-- name: ListCustomerOrders :many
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
WHERE customer_id = @customer_id
   OR LOWER(customer_email) = LOWER(@email::text)
ORDER BY created_at DESC, id DESC
LIMIT 50;

-- name: InsertOrderReturn :one
INSERT INTO order_returns (
    return_number,
    order_id,
    order_number,
    customer_email,
    return_type,
    reason,
    status,
    refund_minor,
    currency,
    restock_items
) VALUES (
    @return_number,
    @order_id,
    @order_number,
    @customer_email,
    @return_type,
    @reason,
    'requested',
    @refund_minor,
    @currency,
    @restock_items
)
RETURNING
    id,
    return_number,
    order_id,
    order_number,
    customer_email,
    return_type,
    reason,
    status,
    refund_minor,
    currency,
    restock_items,
    admin_note,
    created_at,
    updated_at;

-- name: ListReturnsByOrderIDs :many
SELECT
    id,
    return_number,
    order_id,
    order_number,
    customer_email,
    return_type,
    reason,
    status,
    refund_minor,
    currency,
    restock_items,
    admin_note,
    created_at,
    updated_at
FROM order_returns
WHERE order_id = ANY(@order_ids::bigint[])
ORDER BY created_at DESC;

-- name: ReserveCustomerVerification :one
INSERT INTO customer_verification_throttle (email, last_sent_at)
VALUES (@email, NOW())
ON CONFLICT (email) DO UPDATE SET last_sent_at = EXCLUDED.last_sent_at
WHERE customer_verification_throttle.last_sent_at < NOW() - INTERVAL '1 minute'
RETURNING email;

-- name: LockCustomerRegistration :exec
SELECT pg_advisory_xact_lock(hashtextextended(@email::text, 51941));

-- name: BindCustomerAgentIfUnset :one
UPDATE customers
SET assigned_agent_id = COALESCE(assigned_agent_id, @agent_id),
    referred_by_code = CASE WHEN assigned_agent_id IS NULL THEN @referral_code ELSE referred_by_code END,
    updated_at = NOW()
WHERE id = @customer_id
RETURNING *;

-- name: HasOpenOrCompletedReturn :one
SELECT EXISTS (
    SELECT 1 FROM order_returns WHERE order_id = @order_id AND status IN ('requested', 'approved', 'completed')
);

-- name: ConfigurePrimaryAdmin :exec
INSERT INTO admin_users (email, password_hash, display_name, is_super_admin, is_active, role_id)
VALUES (
    'admin@cigarharbor.example',
    @password_hash,
    '雪茄码头 管理员',
    TRUE,
    TRUE,
    (SELECT id FROM admin_roles WHERE code = 'super_admin')
)
ON CONFLICT (email) DO UPDATE SET
    password_hash = EXCLUDED.password_hash,
    is_super_admin = TRUE,
    is_active = TRUE,
    role_id = EXCLUDED.role_id,
    updated_at = NOW();
