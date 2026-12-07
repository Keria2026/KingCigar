-- +goose Up
ALTER TABLE order_items
    ADD COLUMN unit_cost_chf_cents BIGINT NOT NULL DEFAULT 0 CHECK (unit_cost_chf_cents >= 0),
    ADD COLUMN line_cost_cny_minor BIGINT NOT NULL DEFAULT 0 CHECK (line_cost_cny_minor >= 0);

UPDATE order_items oi
SET unit_cost_chf_cents = ps.cost_chf_cents,
    line_cost_cny_minor = ROUND((ps.cost_chf_cents::numeric * oi.total_units * o.cny_exchange_rate_ppm) / 1000000)::bigint
FROM product_skus ps, orders o
WHERE ps.id = oi.sku_id
  AND o.id = oi.order_id;

CREATE TABLE admin_roles (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code TEXT NOT NULL UNIQUE CHECK (code ~ '^[a-z][a-z0-9_]{1,47}$'),
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    permissions TEXT[] NOT NULL DEFAULT '{}',
    is_system BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO admin_roles (code, name, description, permissions, is_system) VALUES
    (
        'super_admin',
        '超级管理员',
        '拥有后台全部功能与角色权限管理能力',
        ARRAY['*'],
        TRUE
    ),
    (
        'operations_manager',
        '运营专员',
        '管理订单履约、售后退换、商品库存与客户档案',
        ARRAY[
            'overview:read',
            'orders:read',
            'orders:write',
            'products:read',
            'products:write',
            'skus:read',
            'skus:write',
            'inventory:read',
            'inventory:write',
            'customers:read',
            'customers:write'
        ],
        FALSE
    ),
    (
        'finance_auditor',
        '财务与代理核算',
        '查看经营总览、订单、代理业绩利润、佣金结算与操作记录',
        ARRAY[
            'overview:read',
            'orders:read',
            'agents:read',
            'commissions:settle',
            'payments:read',
            'audit:read'
        ],
        FALSE
    );

ALTER TABLE admin_users
    ADD COLUMN role_id BIGINT REFERENCES admin_roles(id) ON DELETE RESTRICT,
    ADD COLUMN is_active BOOLEAN NOT NULL DEFAULT TRUE;

UPDATE admin_users
SET role_id = (SELECT id FROM admin_roles WHERE code = 'super_admin')
WHERE role_id IS NULL;

ALTER TABLE admin_users
    ALTER COLUMN role_id SET NOT NULL;

CREATE INDEX admin_users_role_id_idx ON admin_users (role_id);

-- +goose Down
DROP INDEX IF EXISTS admin_users_role_id_idx;
ALTER TABLE admin_users
    DROP COLUMN IF EXISTS is_active,
    DROP COLUMN IF EXISTS role_id;
DROP TABLE IF EXISTS admin_roles;
ALTER TABLE order_items
    DROP COLUMN IF EXISTS line_cost_cny_minor,
    DROP COLUMN IF EXISTS unit_cost_chf_cents;
