-- name: GetAgentByEmail :one
SELECT
    id,
    agent_code,
    email,
    password_hash,
    display_name,
    phone,
    wechat_id,
    level,
    parent_agent_id,
    direct_commission_bps,
    status,
    payout_account,
    created_at,
    updated_at
FROM agents
WHERE LOWER(email) = LOWER(@email::text);

-- name: GetAgentByCode :one
SELECT
    id,
    agent_code,
    email,
    display_name,
    phone,
    wechat_id,
    level,
    parent_agent_id,
    direct_commission_bps,
    status,
    payout_account,
    created_at,
    updated_at
FROM agents
WHERE agent_code = UPPER(TRIM(@agent_code::text));

-- name: GetAgentByID :one
SELECT
    id,
    agent_code,
    email,
    display_name,
    phone,
    wechat_id,
    level,
    parent_agent_id,
    direct_commission_bps,
    status,
    payout_account,
    created_at,
    updated_at
FROM agents
WHERE id = @id;

-- name: ListAllAgents :many
SELECT
    a.id,
    a.agent_code,
    a.email,
    a.display_name,
    a.phone,
    a.wechat_id,
    a.level,
    a.parent_agent_id,
    COALESCE(p.agent_code, '')::text AS parent_agent_code,
    COALESCE(p.display_name, '')::text AS parent_agent_name,
    a.direct_commission_bps,
    a.status,
    a.payout_account,
    a.created_at,
    a.updated_at,
    (SELECT COUNT(*)::bigint FROM customers c WHERE c.assigned_agent_id = a.id) AS customer_count,
    (SELECT COUNT(*)::bigint FROM orders o WHERE o.agent_id = a.id) AS direct_orders_count,
    (SELECT COUNT(*)::bigint FROM orders o JOIN agent_tree t ON t.descendant_id=o.agent_id WHERE t.ancestor_id=a.id AND t.descendant_id<>a.id) AS team_orders_count,
    (SELECT COUNT(*)::bigint FROM orders o JOIN agent_tree t ON t.descendant_id=o.agent_id WHERE t.ancestor_id=a.id AND o.status IN ('paid', 'processing', 'shipped', 'delivered')) AS paid_orders_count,
    COALESCE((SELECT SUM(o.settlement_hkd_minor)::bigint FROM orders o JOIN agent_tree t ON t.descendant_id=o.agent_id WHERE t.ancestor_id=a.id AND o.status IN ('paid', 'processing', 'shipped', 'delivered')), 0)::bigint AS paid_sales_hkd_minor,
    COALESCE((SELECT SUM(ROUND(o.shipping_minor::numeric * o.hkd_exchange_rate_ppm / o.exchange_rate_ppm)::bigint)::bigint FROM orders o JOIN agent_tree t ON t.descendant_id=o.agent_id WHERE t.ancestor_id=a.id AND o.status IN ('paid', 'processing', 'shipped', 'delivered')), 0)::bigint AS paid_shipping_hkd_minor,
    COALESCE((SELECT SUM(oi.line_cost_hkd_minor)::bigint FROM order_items oi INNER JOIN orders o ON o.id = oi.order_id JOIN agent_tree t ON t.descendant_id=o.agent_id WHERE t.ancestor_id=a.id AND o.status IN ('paid', 'processing', 'shipped', 'delivered')), 0)::bigint AS paid_cost_hkd_minor,
    COALESCE((SELECT SUM(ac.commission_hkd_minor)::bigint FROM agent_commissions ac INNER JOIN orders o ON o.id = ac.order_id JOIN agent_tree t ON t.descendant_id=o.agent_id WHERE t.ancestor_id=a.id AND o.status IN ('paid', 'processing', 'shipped', 'delivered') AND ac.status <> 'cancelled'), 0)::bigint AS paid_commission_hkd_minor,
    COALESCE((SELECT SUM(ac.commission_hkd_minor) FROM agent_commissions ac JOIN orders o ON o.id=ac.order_id JOIN agent_tree t ON t.descendant_id=o.agent_id WHERE t.ancestor_id=a.id AND o.status IN ('paid','processing','shipped','delivered') AND ac.status <> 'cancelled' AND ac.commission_type='direct'),0)::bigint AS paid_direct_commission_hkd_minor,
    COALESCE((SELECT SUM(ac.commission_chf_cents)::bigint FROM agent_commissions ac WHERE ac.beneficiary_agent_id = a.id AND ac.status <> 'cancelled'), 0)::bigint AS total_commission_chf_cents,
    COALESCE((SELECT SUM(ac.commission_hkd_minor)::bigint FROM agent_commissions ac WHERE ac.beneficiary_agent_id = a.id AND ac.status <> 'cancelled'), 0)::bigint AS total_commission_hkd_minor,
    COALESCE((SELECT SUM(ac.commission_hkd_minor)::bigint FROM agent_commissions ac WHERE ac.beneficiary_agent_id = a.id AND ac.status = 'pending'), 0)::bigint AS pending_commission_hkd_minor,
    COALESCE((SELECT SUM(ac.commission_hkd_minor-ac.paid_hkd_minor)::bigint FROM agent_commissions ac WHERE ac.beneficiary_agent_id = a.id AND ac.status = 'available'), 0)::bigint AS available_commission_hkd_minor,
    COALESCE((SELECT SUM(ac.paid_hkd_minor)::bigint FROM agent_commissions ac WHERE ac.beneficiary_agent_id = a.id), 0)::bigint AS settled_commission_hkd_minor
FROM agents a
LEFT JOIN agents p ON p.id = a.parent_agent_id
ORDER BY a.level ASC, a.id ASC;

-- name: ListChildAgentsByParent :many
SELECT
    a.id,
    a.agent_code,
    a.email,
    a.display_name,
    a.phone,
    a.wechat_id,
    a.level,
    a.parent_agent_id,
    a.direct_commission_bps,
    a.status,
    a.payout_account,
    a.created_at,
    (SELECT COUNT(*)::bigint FROM customers c WHERE c.assigned_agent_id = a.id) AS customer_count,
    (SELECT COUNT(*)::bigint FROM orders o WHERE o.agent_id = a.id) AS orders_count,
    COALESCE((SELECT SUM(ac.commission_chf_cents)::bigint FROM agent_commissions ac WHERE ac.source_agent_id IN (SELECT descendant_id FROM agent_tree WHERE ancestor_id=a.id) AND ac.beneficiary_agent_id = @parent_agent_id AND ac.commission_type = 'upstream_difference' AND ac.status <> 'cancelled'), 0)::bigint AS override_earned_chf_cents,
    COALESCE((SELECT SUM(ac.commission_hkd_minor)::bigint FROM agent_commissions ac WHERE ac.source_agent_id IN (SELECT descendant_id FROM agent_tree WHERE ancestor_id=a.id) AND ac.beneficiary_agent_id = @parent_agent_id AND ac.commission_type = 'upstream_difference' AND ac.status <> 'cancelled'), 0)::bigint AS override_earned_hkd_minor
FROM agents a
WHERE a.parent_agent_id = @parent_agent_id
ORDER BY a.id ASC;

-- name: InsertAgent :one
INSERT INTO agents (
    agent_code,
    email,
    password_hash,
    display_name,
    phone,
    wechat_id,
    level,
    parent_agent_id,
    direct_commission_bps,
    status,
    payout_account
) VALUES (
    UPPER(TRIM(@agent_code::text)),
    LOWER(TRIM(@email::text)),
    @password_hash,
    @display_name,
    @phone,
    @wechat_id,
    @level,
    @parent_agent_id,
    @direct_commission_bps,
    @status,
    @payout_account
)
RETURNING
    id,
    agent_code,
    email,
    display_name,
    phone,
    wechat_id,
    level,
    parent_agent_id,
    direct_commission_bps,
    status,
    payout_account,
    created_at,
    updated_at;

-- name: UpdateAgent :one
UPDATE agents
SET display_name = @display_name::text,
    phone = @phone::text,
    wechat_id = @wechat_id::text,
    direct_commission_bps = @direct_commission_bps::int,
    status = @status::text,
    payout_account = @payout_account::text,
    password_hash = CASE WHEN @password_hash::text <> '' THEN @password_hash::text ELSE password_hash END,
    updated_at = NOW()
WHERE id = @id
RETURNING
    id,
    agent_code,
    email,
    display_name,
    phone,
    wechat_id,
    level,
    parent_agent_id,
    direct_commission_bps,
    status,
    payout_account,
    created_at,
    updated_at;

-- name: InsertAgentCommission :exec
INSERT INTO agent_commissions (
    order_id,
    order_number,
    beneficiary_agent_id,
    source_agent_id,
    commission_type,
    rate_bps,
    base_amount_chf_cents,
    commission_chf_cents,
    commission_hkd_minor,
    status
) VALUES (
    @order_id,
    @order_number,
    @beneficiary_agent_id,
    @source_agent_id,
    @commission_type,
    @rate_bps,
    @base_amount_chf_cents,
    @commission_chf_cents,
    @commission_hkd_minor,
    @status
)
ON CONFLICT (order_id, beneficiary_agent_id, commission_type) DO NOTHING;

-- name: GetAgentOverviewStats :one
SELECT
    (SELECT COUNT(*)::bigint FROM customers WHERE assigned_agent_id = @agent_id) AS direct_customers_count,
    (SELECT COUNT(*)::bigint FROM agents WHERE parent_agent_id = @agent_id) AS sub_agents_count,
    (SELECT COUNT(*)::bigint FROM orders WHERE agent_id = @agent_id) AS direct_orders_count,
    (SELECT COUNT(*)::bigint FROM orders o JOIN agent_tree t ON t.descendant_id=o.agent_id WHERE t.ancestor_id= @agent_id AND t.descendant_id<>t.ancestor_id) AS team_orders_count,
    COALESCE((SELECT SUM(commission_chf_cents)::bigint FROM agent_commissions WHERE beneficiary_agent_id = @agent_id AND status = 'pending'), 0)::bigint AS pending_commission_chf_cents,
    COALESCE((SELECT SUM(commission_hkd_minor)::bigint FROM agent_commissions WHERE beneficiary_agent_id = @agent_id AND status = 'pending'), 0)::bigint AS pending_commission_hkd_minor,
    COALESCE((SELECT SUM(commission_chf_cents-(CASE WHEN status='settled' THEN commission_chf_cents ELSE coalesce(round(commission_chf_cents::numeric*paid_hkd_minor/nullif(commission_hkd_minor,0)),0)::bigint END))::bigint FROM agent_commissions WHERE beneficiary_agent_id = @agent_id AND status = 'available'), 0)::bigint AS available_commission_chf_cents,
    COALESCE((SELECT SUM(commission_hkd_minor-paid_hkd_minor)::bigint FROM agent_commissions WHERE beneficiary_agent_id = @agent_id AND status = 'available'), 0)::bigint AS available_commission_hkd_minor,
    COALESCE((SELECT SUM(CASE WHEN status='settled' THEN commission_chf_cents ELSE coalesce(round(commission_chf_cents::numeric*paid_hkd_minor/nullif(commission_hkd_minor,0)),0)::bigint END)::bigint FROM agent_commissions WHERE beneficiary_agent_id = @agent_id), 0)::bigint AS settled_commission_chf_cents,
    COALESCE((SELECT SUM(paid_hkd_minor)::bigint FROM agent_commissions WHERE beneficiary_agent_id = @agent_id), 0)::bigint AS settled_commission_hkd_minor;

-- name: ListCustomersByAgent :many
SELECT
    c.id,
    c.email,
    c.full_name,
    c.phone,
    c.default_country,
    c.default_state,
    c.default_city,
    c.referred_by_code,
    c.created_at,
    COUNT(o.id)::bigint AS orders_count,
    COALESCE(SUM(CASE WHEN o.status IN ('paid','processing','shipped','delivered') THEN ROUND(o.total_minor::numeric * 1000000 / o.exchange_rate_ppm) ELSE 0 END), 0)::bigint AS lifetime_chf_cents
FROM customers c
LEFT JOIN orders o ON o.customer_id = c.id
WHERE c.assigned_agent_id = @agent_id
GROUP BY c.id
ORDER BY c.created_at DESC;

-- name: ListOrdersByAgentTree :many
SELECT count(*) OVER()::bigint AS matched_count,
    o.id,
    o.order_number,
    o.status,
    o.customer_name,
    o.customer_email,
    o.shipping_country,
    o.shipping_city,
    o.display_currency,
    o.total_minor,
    o.settlement_hkd_minor,
    o.exchange_rate_ppm,
    o.referral_code,
    o.tracking_number,
    o.created_at,
    o.acquisition_code, o.referral_code AS source_agent_code,
    COALESCE(src.display_name, '')::text AS source_agent_name,
    (o.agent_id = @agent_id)::boolean AS is_direct_order,
    COALESCE(ac.commission_chf_cents, 0)::bigint AS my_commission_chf_cents,
    COALESCE(ac.commission_hkd_minor, 0)::bigint AS my_commission_hkd_minor,
    COALESCE(ac.status, '')::text AS commission_status,
    COALESCE(ac.commission_type, '')::text AS commission_type
FROM orders o
LEFT JOIN agents src ON src.id = o.agent_id
LEFT JOIN agent_commissions ac
    ON ac.order_id = o.id
   AND ac.beneficiary_agent_id = @agent_id
WHERE o.agent_id IN (SELECT descendant_id FROM agent_tree WHERE ancestor_id= @agent_id)
ORDER BY o.created_at DESC, o.id DESC
LIMIT @row_limit::int OFFSET @row_offset::int;

-- name: ListAgentCommissions :many
SELECT count(*) OVER()::bigint AS matched_count,
    ac.id,
    ac.order_id,
    ac.order_number,
    ac.beneficiary_agent_id,
    ben.agent_code AS beneficiary_agent_code,
    ben.display_name AS beneficiary_agent_name,
    ac.source_agent_id,
    COALESCE(src.agent_code, '')::text AS source_agent_code,
    ac.commission_type,
    ac.rate_bps,
    ac.base_amount_chf_cents,
    ac.commission_chf_cents,
    ac.commission_hkd_minor,
    ac.status,
    ac.paid_hkd_minor,
    ac.settled_at,
    ac.created_at
FROM agent_commissions ac
INNER JOIN agents ben ON ben.id = ac.beneficiary_agent_id
LEFT JOIN agents src ON src.id = ac.source_agent_id
WHERE (@beneficiary_agent_id::bigint = 0 OR ac.beneficiary_agent_id = @beneficiary_agent_id::bigint)
  AND (@status::text = '' OR ac.status = @status::text)
  AND (@entry_id::bigint=0 OR ac.id = @entry_id::bigint)
ORDER BY ac.created_at DESC, ac.id DESC
LIMIT @row_limit::int OFFSET @row_offset::int;

-- name: LockSingleCommission :one
SELECT id,order_number,beneficiary_agent_id,commission_hkd_minor,commission_chf_cents,
 to_char(timezone('Asia/Shanghai',available_at),'YYYY-MM-DD')::text AS start_day
FROM agent_commissions WHERE id = @id AND status='available' AND paid_hkd_minor=0 FOR UPDATE;

-- name: ListAdminAgentReportOrders :many
SELECT count(*) OVER()::bigint AS matched_count,
    o.id,
    o.order_number,
    o.status,
    o.customer_name,
    o.customer_email,
    o.display_currency,
    o.total_minor,
    o.settlement_hkd_minor,
    ROUND(o.shipping_minor::numeric * o.hkd_exchange_rate_ppm / o.exchange_rate_ppm)::bigint AS shipping_hkd_minor,
    o.created_at,
    o.acquisition_code, o.referral_code AS source_agent_code,
    COALESCE(src.display_name, '')::text AS source_agent_name,
    (o.agent_id = @agent_id::bigint)::boolean AS is_direct_order,
    COALESCE((SELECT SUM(oi.total_units)::bigint FROM order_items oi WHERE oi.order_id = o.id), 0)::bigint AS total_units,
    COALESCE((SELECT STRING_AGG(oi.product_title || ' (' || oi.packaging_label || ') ×' || oi.total_units, '；' ORDER BY oi.id) FROM order_items oi WHERE oi.order_id = o.id), '')::text AS items_summary,
    COALESCE((SELECT SUM(oi.line_cost_hkd_minor)::bigint FROM order_items oi WHERE oi.order_id = o.id), 0)::bigint AS cost_hkd_minor,
    COALESCE((SELECT SUM(ac.commission_hkd_minor)::bigint FROM agent_commissions ac WHERE ac.order_id = o.id AND ac.commission_type = 'direct' AND ac.status <> 'cancelled'), 0)::bigint AS direct_commission_hkd_minor,
    COALESCE((SELECT MAX(ac.rate_bps)::int FROM agent_commissions ac WHERE ac.order_id = o.id AND ac.commission_type = 'direct' AND ac.status <> 'cancelled'), 0)::int AS direct_commission_rate_bps,
    COALESCE((SELECT SUM(ac.commission_hkd_minor)::bigint FROM agent_commissions ac WHERE ac.order_id = o.id AND ac.commission_type = 'upstream_difference' AND ac.status <> 'cancelled'), 0)::bigint AS override_commission_hkd_minor,
    COALESCE((SELECT SUM(ac.rate_bps)::int FROM agent_commissions ac WHERE ac.order_id = o.id AND ac.commission_type = 'upstream_difference' AND ac.status <> 'cancelled'), 0)::int AS override_commission_rate_bps,
    COALESCE((SELECT SUM(ac.commission_hkd_minor)::bigint FROM agent_commissions ac WHERE ac.order_id = o.id AND ac.status <> 'cancelled'), 0)::bigint AS total_commission_hkd_minor,
    COALESCE(my_ac.id, 0)::bigint AS agent_commission_id,
    COALESCE(my_ac.paid_hkd_minor,0)::bigint AS agent_paid_minor,
    COALESCE(my_ac.commission_type, '')::text AS agent_commission_type,
    COALESCE(my_ac.rate_bps, 0)::int AS agent_commission_rate_bps,
    COALESCE(my_ac.commission_hkd_minor, 0)::bigint AS agent_commission_hkd_minor,
    COALESCE(my_ac.status, '')::text AS agent_commission_status
FROM orders o
LEFT JOIN agents src ON src.id = o.agent_id
LEFT JOIN LATERAL (
    SELECT
        ac.id,
        ac.paid_hkd_minor,
        ac.commission_type,
        ac.rate_bps,
        ac.commission_hkd_minor,
        ac.status
    FROM agent_commissions ac
    WHERE ac.order_id = o.id
      AND ac.beneficiary_agent_id = @agent_id::bigint
    ORDER BY ac.id DESC
    LIMIT 1
) my_ac ON TRUE
WHERE o.agent_id IN (SELECT descendant_id FROM agent_tree WHERE ancestor_id= @agent_id::bigint)
AND (@scope::text='all' OR (@scope='direct' AND o.agent_id = @agent_id::bigint) OR (@scope='team' AND o.agent_id <> @agent_id::bigint))
AND (@order_status::text='' OR o.status = @order_status::text)
ORDER BY o.created_at DESC, o.id DESC
LIMIT @row_limit::int OFFSET @row_offset::int;

-- name: ListAdminSubAgentProfitStats :many
SELECT
    a.id,
    a.agent_code,
    a.display_name,
    a.direct_commission_bps,
    a.status,
    (SELECT COUNT(*)::bigint FROM orders o WHERE o.agent_id = a.id) AS direct_orders_count,
    (SELECT COUNT(*)::bigint FROM orders o WHERE o.agent_id IN (SELECT descendant_id FROM agent_tree WHERE ancestor_id=a.id) AND o.status IN ('paid', 'processing', 'shipped', 'delivered')) AS paid_orders_count,
    COALESCE((SELECT SUM(o.settlement_hkd_minor)::bigint FROM orders o WHERE o.agent_id IN (SELECT descendant_id FROM agent_tree WHERE ancestor_id=a.id) AND o.status IN ('paid', 'processing', 'shipped', 'delivered')), 0)::bigint AS paid_sales_hkd_minor,
    COALESCE((SELECT SUM(ROUND(o.shipping_minor::numeric * o.hkd_exchange_rate_ppm / o.exchange_rate_ppm)::bigint)::bigint FROM orders o WHERE o.agent_id IN (SELECT descendant_id FROM agent_tree WHERE ancestor_id=a.id) AND o.status IN ('paid', 'processing', 'shipped', 'delivered')), 0)::bigint AS paid_shipping_hkd_minor,
    COALESCE((SELECT SUM(oi.line_cost_hkd_minor)::bigint FROM order_items oi INNER JOIN orders o ON o.id = oi.order_id WHERE o.agent_id IN (SELECT descendant_id FROM agent_tree WHERE ancestor_id=a.id) AND o.status IN ('paid', 'processing', 'shipped', 'delivered')), 0)::bigint AS paid_cost_hkd_minor,
    COALESCE((SELECT SUM(ac.commission_hkd_minor)::bigint FROM agent_commissions ac INNER JOIN orders o ON o.id = ac.order_id WHERE o.agent_id IN (SELECT descendant_id FROM agent_tree WHERE ancestor_id=a.id) AND o.status IN ('paid', 'processing', 'shipped', 'delivered') AND ac.commission_type = 'direct' AND ac.status <> 'cancelled'), 0)::bigint AS direct_commission_hkd_minor,
    COALESCE((SELECT SUM(ac.commission_hkd_minor)::bigint FROM agent_commissions ac INNER JOIN orders o ON o.id = ac.order_id WHERE o.agent_id IN (SELECT descendant_id FROM agent_tree WHERE ancestor_id=a.id) AND o.status IN ('paid', 'processing', 'shipped', 'delivered') AND ac.commission_type = 'upstream_difference' AND ac.beneficiary_agent_id = @parent_agent_id::bigint AND ac.status <> 'cancelled'), 0)::bigint AS override_commission_hkd_minor,
    COALESCE((SELECT SUM(ac.commission_hkd_minor) FROM agent_commissions ac JOIN orders o ON o.id=ac.order_id
        JOIN agent_tree t ON t.descendant_id=o.agent_id WHERE t.ancestor_id=a.id AND o.status IN ('paid','processing','shipped','delivered')
        AND ac.status<>'cancelled'),0)::bigint AS total_commission_hkd_minor
FROM agents a
WHERE a.parent_agent_id = @parent_agent_id::bigint
ORDER BY paid_sales_hkd_minor DESC, a.id ASC;

-- name: GetAdminAgentForUpdate :one
SELECT
    id,
    agent_code,
    email,
    display_name,
    level,
    status
FROM agents
WHERE id = @id
FOR UPDATE;

-- name: CountAgentDeleteDependencies :one
SELECT
    (SELECT COUNT(*)::bigint FROM agents sa WHERE sa.parent_agent_id = @agent_id::bigint) AS sub_agent_count,
    (SELECT COUNT(*)::bigint FROM orders o WHERE o.agent_id = @agent_id::bigint) AS order_count,
    (SELECT COUNT(*)::bigint FROM agent_commissions ac WHERE ac.beneficiary_agent_id = @agent_id::bigint OR ac.source_agent_id = @agent_id::bigint) AS commission_count;

-- name: DeleteAdminAgent :execrows
DELETE FROM agents
WHERE id = @id;

-- name: ListCommissionAncestors :many
WITH RECURSIVE chain AS (
    SELECT id, parent_agent_id, direct_commission_bps, status, level FROM agents root WHERE root.id = @agent_id
    UNION ALL
    SELECT a.id, a.parent_agent_id, a.direct_commission_bps, a.status, a.level
    FROM agents a JOIN chain c ON c.parent_agent_id=a.id
)
SELECT id, direct_commission_bps, status FROM chain ORDER BY level DESC;

-- name: SetChildAllocation :execrows
UPDATE agents SET direct_commission_bps= @rate_bps, updated_at=now()
WHERE id= @child_id AND parent_agent_id= @parent_id;
