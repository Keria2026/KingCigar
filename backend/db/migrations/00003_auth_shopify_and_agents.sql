-- +goose Up
-- +goose StatementBegin

-- 1. Super-Admin Operator Accounts
CREATE TABLE admin_users (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    display_name TEXT NOT NULL,
    is_super_admin BOOLEAN NOT NULL DEFAULT TRUE,
    last_login_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO admin_users (email, password_hash, display_name, is_super_admin) VALUES
    (
        'admin@kingcigar.ch',
        '$pbkdf2-sha256$210000$4b696e67436967617241646d696e3031$b5d77273b954b087406e6f32d24e4496332ece0d8b89d0a787850e7272337445',
        '日内瓦顶级管理员 (Super Admin)',
        TRUE
    );

-- 2. Two-Tier Affiliate / Partner Agent Hierarchy (Level-1 Master Agent -> Level-2 Sub-Agent)
CREATE TABLE agents (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    agent_code TEXT NOT NULL UNIQUE CHECK (agent_code = UPPER(agent_code)),
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    display_name TEXT NOT NULL,
    phone TEXT NOT NULL DEFAULT '',
    wechat_id TEXT NOT NULL DEFAULT '',
    level SMALLINT NOT NULL CHECK (level IN (1, 2)),
    parent_agent_id BIGINT REFERENCES agents(id) ON DELETE RESTRICT,
    direct_commission_bps INT NOT NULL DEFAULT 1000 CHECK (direct_commission_bps BETWEEN 0 AND 5000),
    override_commission_bps INT NOT NULL DEFAULT 300 CHECK (override_commission_bps BETWEEN 0 AND 3000),
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
    payout_account TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT agents_tier_hierarchy_check CHECK (
        (level = 1 AND parent_agent_id IS NULL) OR
        (level = 2 AND parent_agent_id IS NOT NULL)
    )
);

CREATE INDEX agents_parent_idx ON agents (parent_agent_id) WHERE parent_agent_id IS NOT NULL;

INSERT INTO agents (
    agent_code, email, password_hash, display_name, phone, wechat_id,
    level, parent_agent_id, direct_commission_bps, override_commission_bps, status, payout_account
) VALUES (
    'SH888',
    'vip-sh@kingcigar.ch',
    '$pbkdf2-sha256$210000$4b696e6743696761724167656e743031$849f0ffb2d3090098b5ca739e9d1cbc632a5f87fca6f257bb82b614fb69ba833',
    '上海静安首席雪茄合伙人 (一级代理)',
    '+86 13800138888',
    'KingCigar_SH888',
    1,
    NULL,
    1200,
    400,
    'active',
    '招商银行上海分行 · 尾号 8818'
);

INSERT INTO agents (
    agent_code, email, password_hash, display_name, phone, wechat_id,
    level, parent_agent_id, direct_commission_bps, override_commission_bps, status, payout_account
)
SELECT
    'HZ666',
    'sub-hz@kingcigar.ch',
    '$pbkdf2-sha256$210000$4b696e6743696761724167656e743032$85b70dd3508cd21aa2e54e2853e7c2e95b95e2efed491c6075f1227f4edf23eb',
    '杭州西湖私域雪茄顾问 (二级代理)',
    '+86 13900136666',
    'KingCigar_HZ666',
    2,
    a.id,
    800,
    0,
    'active',
    '支付宝账户 sub-hz@kingcigar.ch'
FROM agents a
WHERE a.agent_code = 'SH888';

-- 3. Storefront Member Customers & Permanent Agent Binding CRM
CREATE TABLE customers (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL DEFAULT '',
    full_name TEXT NOT NULL DEFAULT '',
    phone TEXT NOT NULL DEFAULT '',
    default_country CHAR(2) NOT NULL DEFAULT 'CN',
    default_state TEXT NOT NULL DEFAULT '',
    default_city TEXT NOT NULL DEFAULT '',
    default_address_line1 TEXT NOT NULL DEFAULT '',
    default_postal_code TEXT NOT NULL DEFAULT '',
    tags TEXT[] NOT NULL DEFAULT '{}'::TEXT[],
    notes TEXT NOT NULL DEFAULT '',
    assigned_agent_id BIGINT REFERENCES agents(id) ON DELETE SET NULL,
    referred_by_code TEXT NOT NULL DEFAULT '',
    marketing_opt_in BOOLEAN NOT NULL DEFAULT TRUE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX customers_assigned_agent_idx ON customers (assigned_agent_id) WHERE assigned_agent_id IS NOT NULL;

INSERT INTO customers (
    email, password_hash, full_name, phone,
    default_country, default_state, default_city, default_address_line1, default_postal_code,
    tags, notes, assigned_agent_id, referred_by_code
)
SELECT
    'collector@kingcigar.ch',
    '$pbkdf2-sha256$210000$4b696e67436967617243757374303031$9816061695a43cc844e0363b3a3a0255511d257455759eb58a4a61be06ed7c2d',
    '顾铭哲 (VIP 藏家)',
    '+86 13816889900',
    'CN',
    '上海市',
    '静安区',
    '南京西路 1266 号恒隆广场 1 座 28 楼',
    '200040',
    ARRAY['VIP藏家', '古巴偏好', '原盒直邮']::TEXT[],
    '长期购买 Cohiba 与 Arturo Fuente 整盒原封包装。',
    a.id,
    'SH888'
FROM agents a
WHERE a.agent_code = 'SH888';

-- 4. Shopify Catalog Lifecycle & Smart Collections Extensions
ALTER TABLE products
    ADD COLUMN status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'draft', 'archived')),
    ADD COLUMN tags TEXT[] NOT NULL DEFAULT '{}'::TEXT[];

UPDATE products SET tags = ARRAY['Habanos', 'Intertabak AG', '古巴陈年', '收藏级']::TEXT[] WHERE origin_country = 'CU';
UPDATE products SET tags = ARRAY['多米尼加', '庄园限量']::TEXT[] WHERE origin_country = 'DO';
UPDATE products SET tags = ARRAY['尼加拉瓜', '浓郁风味']::TEXT[] WHERE origin_country = 'NI';
UPDATE products SET tags = ARRAY['洪都拉斯', '手工名茄']::TEXT[] WHERE origin_country = 'HN';
UPDATE products SET tags = ARRAY['Elie Bleu', '法国配件', '保湿礼盒']::TEXT[] WHERE origin_country = 'FR';

ALTER TABLE collections
    ADD COLUMN collection_type TEXT NOT NULL DEFAULT 'manual' CHECK (collection_type IN ('manual', 'automated')),
    ADD COLUMN rule_match TEXT NOT NULL DEFAULT 'all' CHECK (rule_match IN ('all', 'any')),
    ADD COLUMN rules_json JSONB NOT NULL DEFAULT '[]'::jsonb;

-- 5. Multi-Warehouse Inventory, Movement Ledger, Purchase Orders & Transfers
CREATE TABLE inventory_locations (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    country CHAR(2) NOT NULL,
    is_primary BOOLEAN NOT NULL DEFAULT FALSE,
    channel_sync_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO inventory_locations (code, name, country, is_primary, channel_sync_enabled, is_active) VALUES
    ('GENEVA_BONDED', '日内瓦自由港恒湿主仓 (18°C / 69% RH)', 'CH', TRUE, TRUE, TRUE),
    ('BASEL_VAULT', '巴塞尔保税直发中转仓', 'CH', FALSE, TRUE, TRUE),
    ('HK_VIP', '中国香港保税品鉴备用仓', 'HK', FALSE, TRUE, TRUE);

CREATE TABLE inventory_movements (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    sku_id BIGINT NOT NULL REFERENCES product_skus(id) ON DELETE CASCADE,
    location_code TEXT NOT NULL DEFAULT 'GENEVA_BONDED',
    movement_type TEXT NOT NULL CHECK (movement_type IN ('order_reserved', 'order_released', 'po_received', 'transfer', 'stocktake', 'manual_adjust', 'return_restock')),
    delta_qty INT NOT NULL,
    stock_after INT NOT NULL CHECK (stock_after >= 0),
    reference_code TEXT NOT NULL DEFAULT '',
    actor TEXT NOT NULL DEFAULT 'system',
    reason TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX inventory_movements_sku_created_idx ON inventory_movements (sku_id, created_at DESC);

CREATE TABLE purchase_orders (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    po_number TEXT NOT NULL UNIQUE,
    supplier_name TEXT NOT NULL,
    location_code TEXT NOT NULL DEFAULT 'GENEVA_BONDED',
    status TEXT NOT NULL DEFAULT 'ordered' CHECK (status IN ('draft', 'ordered', 'received', 'cancelled')),
    total_cost_chf_cents BIGINT NOT NULL DEFAULT 0 CHECK (total_cost_chf_cents >= 0),
    expected_at TIMESTAMPTZ,
    received_at TIMESTAMPTZ,
    notes TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE purchase_order_items (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    po_id BIGINT NOT NULL REFERENCES purchase_orders(id) ON DELETE CASCADE,
    sku_id BIGINT NOT NULL REFERENCES product_skus(id) ON DELETE RESTRICT,
    sku_code TEXT NOT NULL,
    product_title TEXT NOT NULL,
    ordered_qty INT NOT NULL CHECK (ordered_qty >= 1),
    received_qty INT NOT NULL DEFAULT 0 CHECK (received_qty >= 0),
    unit_cost_chf_cents BIGINT NOT NULL DEFAULT 0 CHECK (unit_cost_chf_cents >= 0)
);

INSERT INTO purchase_orders (po_number, supplier_name, location_code, status, total_cost_chf_cents, expected_at, notes)
VALUES
    ('PO-2026-CH-001', 'Intertabak AG (Habanos 官方瑞士总代)', 'GENEVA_BONDED', 'ordered', 1980000, NOW() + INTERVAL '5 days', '高希霸世纪六号与帕特加斯 D4 冬季度配额补货'),
    ('PO-2026-CH-002', 'Tabacalera A. Fuente y Cia (Chateau)', 'BASEL_VAULT', 'ordered', 840000, NOW() + INTERVAL '8 days', 'Sangre de Toro 马杜罗新品二批补仓');

INSERT INTO purchase_order_items (po_id, sku_id, sku_code, product_title, ordered_qty, received_qty, unit_cost_chf_cents)
SELECT p.id, s.id, s.sku_code, pt.title, 10, 0, s.cost_chf_cents
FROM purchase_orders p
JOIN product_skus s ON s.sku_code = 'COH-SIG6-25'
JOIN product_translations pt ON pt.product_id = s.product_id AND pt.locale = 'zh'
WHERE p.po_number = 'PO-2026-CH-001'
LIMIT 1;

INSERT INTO purchase_order_items (po_id, sku_id, sku_code, product_title, ordered_qty, received_qty, unit_cost_chf_cents)
SELECT p.id, s.id, s.sku_code, pt.title, 12, 0, s.cost_chf_cents
FROM purchase_orders p
JOIN product_skus s ON s.sku_code = 'AF-DC-SDT-ROB-20'
JOIN product_translations pt ON pt.product_id = s.product_id AND pt.locale = 'zh'
WHERE p.po_number = 'PO-2026-CH-002'
LIMIT 1;

CREATE TABLE inventory_transfers (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    transfer_number TEXT NOT NULL UNIQUE,
    sku_id BIGINT NOT NULL REFERENCES product_skus(id) ON DELETE RESTRICT,
    from_location_code TEXT NOT NULL,
    to_location_code TEXT NOT NULL,
    quantity INT NOT NULL CHECK (quantity >= 1),
    status TEXT NOT NULL DEFAULT 'completed' CHECK (status IN ('pending', 'completed')),
    notes TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Discounts, Marketing Campaigns, Online Store Theme & Sales Channels
CREATE TABLE discounts (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code TEXT NOT NULL UNIQUE CHECK (code = UPPER(code)),
    title TEXT NOT NULL,
    discount_type TEXT NOT NULL CHECK (discount_type IN ('percentage_bps', 'fixed_chf_cents', 'free_shipping')),
    value_int BIGINT NOT NULL DEFAULT 0 CHECK (value_int >= 0),
    min_order_chf_cents BIGINT NOT NULL DEFAULT 0 CHECK (min_order_chf_cents >= 0),
    max_uses INT NOT NULL DEFAULT 0 CHECK (max_uses >= 0),
    used_count INT NOT NULL DEFAULT 0 CHECK (used_count >= 0),
    is_automatic BOOLEAN NOT NULL DEFAULT FALSE,
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'disabled')),
    starts_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    ends_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO discounts (code, title, discount_type, value_int, min_order_chf_cents, max_uses, is_automatic, status) VALUES
    ('GENEVA88', '日内瓦新春贵宾 8.8% 折扣礼遇', 'percentage_bps', 880, 15000, 1000, FALSE, 'active'),
    ('VIP200', '满 300 瑞郎立减 20 瑞郎', 'fixed_chf_cents', 2000, 30000, 500, FALSE, 'active'),
    ('FREESHIP', '瑞士邮政挂号海淘免运费码', 'free_shipping', 0, 8000, 0, FALSE, 'active');

CREATE TABLE marketing_campaigns (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name TEXT NOT NULL,
    channel_code TEXT NOT NULL,
    discount_code TEXT NOT NULL DEFAULT '',
    utm_campaign TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'completed')),
    budget_chf_cents BIGINT NOT NULL DEFAULT 0 CHECK (budget_chf_cents >= 0),
    attributed_orders INT NOT NULL DEFAULT 0 CHECK (attributed_orders >= 0),
    attributed_revenue_chf_cents BIGINT NOT NULL DEFAULT 0 CHECK (attributed_revenue_chf_cents >= 0),
    banner_title TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO marketing_campaigns (name, channel_code, discount_code, utm_campaign, status, budget_chf_cents, attributed_orders, attributed_revenue_chf_cents, banner_title) VALUES
    ('2026 岁末藏家古巴古董配额周', 'online_store', 'GENEVA88', 'winter-habanos-2026', 'active', 250000, 18, 1945000, '古巴行货限时输入码 GENEVA88 再享 8.8% 折上折'),
    ('微信高净值私域品鉴沙龙', 'wechat_vip', 'VIP200', 'wechat-salon-sh', 'active', 120000, 11, 1084000, '私域专属礼遇码 VIP200 立减 Fr. 20'),
    ('合伙人二级分销新春推广计划', 'affiliate_net', 'FREESHIP', 'partner-q4-2026', 'active', 180000, 24, 2460000, '专属大使免邮专享通道已开启');

CREATE TABLE store_theme_settings (
    id BIGINT PRIMARY KEY CHECK (id = 1),
    theme_preset TEXT NOT NULL DEFAULT 'classic_navy_gold' CHECK (theme_preset IN ('classic_navy_gold', 'midnight_obsidian', 'bordeaux_reserve')),
    topbar_zh TEXT NOT NULL DEFAULT '自 2005 年起传承瑞士雪茄世家 · 保税直邮中国',
    topbar_en TEXT NOT NULL DEFAULT 'Swiss Cigar Heritage Since 2005 · Bonded Dispatch to China',
    hero_headline_override TEXT NOT NULL DEFAULT '',
    accent_gold_hex TEXT NOT NULL DEFAULT '#dcba83',
    show_quick_strip BOOLEAN NOT NULL DEFAULT TRUE,
    show_editorial BOOLEAN NOT NULL DEFAULT TRUE,
    show_reviews BOOLEAN NOT NULL DEFAULT TRUE,
    show_journal BOOLEAN NOT NULL DEFAULT TRUE,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO store_theme_settings (id) VALUES (1);

CREATE TABLE sales_channels (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    channel_type TEXT NOT NULL CHECK (channel_type IN ('online_store', 'social', 'offline_pos', 'affiliate')),
    is_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    auto_sync_stock BOOLEAN NOT NULL DEFAULT TRUE,
    custom_utm_param TEXT NOT NULL DEFAULT '',
    orders_count INT NOT NULL DEFAULT 0 CHECK (orders_count >= 0),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO sales_channels (code, name, channel_type, is_enabled, auto_sync_stock, custom_utm_param, orders_count) VALUES
    ('online_store', 'KingCigar 海淘独立站 (Web / Mobile)', 'online_store', TRUE, TRUE, 'utm_source=storefront', 42),
    ('wechat_vip', '微信私域精品顾问馆', 'social', TRUE, TRUE, 'utm_source=wechat_vip', 19),
    ('xiaohongshu', '小红书雪茄志种草渠道', 'social', TRUE, TRUE, 'utm_source=xiaohongshu', 8),
    ('geneva_lounge_pos', '日内瓦/香港线下品鉴会 POS', 'offline_pos', TRUE, TRUE, 'utm_source=pos_lounge', 5),
    ('affiliate_net', '一级/二级城市合伙人分销网络', 'affiliate', TRUE, TRUE, 'ref=partner', 24);

-- 7. Order Attribution, Promo Discounts, Returns/RMA & Agent Commission Ledger
ALTER TABLE orders
    ADD COLUMN customer_id BIGINT REFERENCES customers(id) ON DELETE SET NULL,
    ADD COLUMN agent_id BIGINT REFERENCES agents(id) ON DELETE SET NULL,
    ADD COLUMN referral_code TEXT NOT NULL DEFAULT '',
    ADD COLUMN discount_code TEXT NOT NULL DEFAULT '',
    ADD COLUMN promo_discount_minor BIGINT NOT NULL DEFAULT 0 CHECK (promo_discount_minor >= 0),
    ADD COLUMN channel_code TEXT NOT NULL DEFAULT 'online_store';

CREATE INDEX orders_customer_id_idx ON orders (customer_id) WHERE customer_id IS NOT NULL;
CREATE INDEX orders_agent_id_idx ON orders (agent_id) WHERE agent_id IS NOT NULL;

CREATE TABLE order_returns (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    return_number TEXT NOT NULL UNIQUE,
    order_id BIGINT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    order_number TEXT NOT NULL,
    customer_email TEXT NOT NULL,
    return_type TEXT NOT NULL DEFAULT 'refund' CHECK (return_type IN ('refund', 'exchange')),
    reason TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'requested' CHECK (status IN ('requested', 'approved', 'completed', 'rejected')),
    refund_minor BIGINT NOT NULL DEFAULT 0 CHECK (refund_minor >= 0),
    currency CHAR(3) NOT NULL DEFAULT 'CNY',
    restock_items BOOLEAN NOT NULL DEFAULT TRUE,
    admin_note TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE agent_commissions (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    order_id BIGINT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    order_number TEXT NOT NULL,
    beneficiary_agent_id BIGINT NOT NULL REFERENCES agents(id) ON DELETE CASCADE,
    source_agent_id BIGINT REFERENCES agents(id) ON DELETE SET NULL,
    commission_type TEXT NOT NULL CHECK (commission_type IN ('direct', 'tier2_override')),
    rate_bps INT NOT NULL CHECK (rate_bps BETWEEN 0 AND 5000),
    base_amount_chf_cents BIGINT NOT NULL CHECK (base_amount_chf_cents >= 0),
    commission_chf_cents BIGINT NOT NULL CHECK (commission_chf_cents >= 0),
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'available', 'settled', 'cancelled')),
    settled_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (order_id, beneficiary_agent_id, commission_type)
);

CREATE INDEX agent_commissions_agent_status_idx ON agent_commissions (beneficiary_agent_id, status, created_at DESC);

-- +goose StatementEnd

-- +goose Down
-- +goose StatementBegin
DROP TABLE IF EXISTS agent_commissions;
DROP TABLE IF EXISTS order_returns;
DROP INDEX IF EXISTS orders_agent_id_idx;
DROP INDEX IF EXISTS orders_customer_id_idx;
ALTER TABLE orders
    DROP COLUMN IF EXISTS channel_code,
    DROP COLUMN IF EXISTS promo_discount_minor,
    DROP COLUMN IF EXISTS discount_code,
    DROP COLUMN IF EXISTS referral_code,
    DROP COLUMN IF EXISTS agent_id,
    DROP COLUMN IF EXISTS customer_id;
DROP TABLE IF EXISTS sales_channels;
DROP TABLE IF EXISTS store_theme_settings;
DROP TABLE IF EXISTS marketing_campaigns;
DROP TABLE IF EXISTS discounts;
DROP TABLE IF EXISTS inventory_transfers;
DROP TABLE IF EXISTS purchase_order_items;
DROP TABLE IF EXISTS purchase_orders;
DROP TABLE IF EXISTS inventory_movements;
DROP TABLE IF EXISTS inventory_locations;
ALTER TABLE collections
    DROP COLUMN IF EXISTS rules_json,
    DROP COLUMN IF EXISTS rule_match,
    DROP COLUMN IF EXISTS collection_type;
ALTER TABLE products
    DROP COLUMN IF EXISTS tags,
    DROP COLUMN IF EXISTS status;
DROP TABLE IF EXISTS customers;
DROP TABLE IF EXISTS agents;
DROP TABLE IF EXISTS admin_users;
-- +goose StatementEnd
