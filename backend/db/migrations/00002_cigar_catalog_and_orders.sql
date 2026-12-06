-- +goose Up
-- +goose StatementBegin
CREATE TABLE collections (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    slug TEXT NOT NULL UNIQUE,
    sort_order INT NOT NULL DEFAULT 0,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE collection_translations (
    collection_id BIGINT NOT NULL REFERENCES collections(id) ON DELETE CASCADE,
    locale TEXT NOT NULL REFERENCES store_locales(code) ON DELETE CASCADE,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    PRIMARY KEY (collection_id, locale)
);

CREATE TABLE products (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    slug TEXT NOT NULL UNIQUE,
    brand TEXT NOT NULL,
    manufacturer TEXT NOT NULL,
    origin_country CHAR(2) NOT NULL CHECK (origin_country = UPPER(origin_country)),
    vitola TEXT NOT NULL,
    length_mm SMALLINT NOT NULL CHECK (length_mm >= 0),
    diameter_tenths_mm SMALLINT NOT NULL CHECK (diameter_tenths_mm >= 0),
    ring_gauge SMALLINT NOT NULL CHECK (ring_gauge >= 0),
    strength_level SMALLINT NOT NULL CHECK (strength_level BETWEEN 0 AND 5),
    smoking_duration TEXT NOT NULL,
    wrapper_origin TEXT NOT NULL,
    binder_origin TEXT NOT NULL,
    filler_origin TEXT NOT NULL,
    aficionado_score SMALLINT NOT NULL DEFAULT 0 CHECK (aficionado_score = 0 OR (aficionado_score BETWEEN 80 AND 100)),
    journal_score SMALLINT NOT NULL DEFAULT 0 CHECK (journal_score = 0 OR (journal_score BETWEEN 80 AND 100)),
    rating_tenths SMALLINT NOT NULL DEFAULT 50 CHECK (rating_tenths BETWEEN 0 AND 50),
    review_count INT NOT NULL DEFAULT 0 CHECK (review_count >= 0),
    primary_image_key TEXT NOT NULL,
    gallery_image_keys TEXT[] NOT NULL DEFAULT '{}',
    image_width INT NOT NULL DEFAULT 800 CHECK (image_width > 0),
    image_height INT NOT NULL DEFAULT 800 CHECK (image_height > 0),
    is_featured BOOLEAN NOT NULL DEFAULT FALSE,
    is_new_arrival BOOLEAN NOT NULL DEFAULT FALSE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX products_origin_brand_idx ON products (origin_country, brand) WHERE is_active = TRUE;

CREATE TABLE product_translations (
    product_id BIGINT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    locale TEXT NOT NULL REFERENCES store_locales(code) ON DELETE CASCADE,
    title TEXT NOT NULL,
    short_description TEXT NOT NULL,
    description TEXT NOT NULL,
    origin_label TEXT NOT NULL,
    terroir_label TEXT NOT NULL,
    PRIMARY KEY (product_id, locale)
);

CREATE TABLE collection_products (
    collection_id BIGINT NOT NULL REFERENCES collections(id) ON DELETE CASCADE,
    product_id BIGINT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    position INT NOT NULL DEFAULT 0,
    PRIMARY KEY (collection_id, product_id)
);

CREATE TABLE product_skus (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    product_id BIGINT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    sku_code TEXT NOT NULL UNIQUE,
    barcode TEXT NOT NULL DEFAULT '',
    packaging_code TEXT NOT NULL,
    sticks_count SMALLINT NOT NULL DEFAULT 1 CHECK (sticks_count >= 1),
    packaging_label_zh TEXT NOT NULL,
    packaging_label_en TEXT NOT NULL,
    packaging_label_fr TEXT NOT NULL DEFAULT '',
    packaging_label_de TEXT NOT NULL DEFAULT '',
    base_price_chf_cents BIGINT NOT NULL CHECK (base_price_chf_cents > 0),
    compare_at_chf_cents BIGINT NOT NULL CHECK (compare_at_chf_cents >= base_price_chf_cents),
    cost_chf_cents BIGINT NOT NULL DEFAULT 0 CHECK (cost_chf_cents >= 0),
    available_stock INT NOT NULL CHECK (available_stock >= 0),
    low_stock_threshold INT NOT NULL DEFAULT 5 CHECK (low_stock_threshold >= 0),
    weight_grams INT NOT NULL DEFAULT 320 CHECK (weight_grams >= 0),
    spec_attributes JSONB NOT NULL DEFAULT '{}'::jsonb,
    image_key TEXT NOT NULL DEFAULT '',
    gallery_image_keys TEXT[] NOT NULL DEFAULT '{}',
    image_width INT NOT NULL DEFAULT 0 CHECK (image_width >= 0),
    image_height INT NOT NULL DEFAULT 0 CHECK (image_height >= 0),
    is_default BOOLEAN NOT NULL DEFAULT FALSE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX product_skus_product_id_idx ON product_skus (product_id);

CREATE TABLE product_reviews (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    product_id BIGINT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    author_masked TEXT NOT NULL,
    rating SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
    headline TEXT NOT NULL,
    body TEXT NOT NULL,
    is_verified BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX product_reviews_product_id_idx ON product_reviews (product_id, created_at DESC);

CREATE TABLE orders (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    order_number TEXT NOT NULL UNIQUE,
    idempotency_key TEXT NOT NULL UNIQUE,
    status TEXT NOT NULL CHECK (status IN ('pending_payment', 'paid', 'processing', 'shipped', 'delivered', 'cancelled', 'refunded')),
    customer_email TEXT NOT NULL,
    customer_name TEXT NOT NULL,
    customer_phone TEXT NOT NULL DEFAULT '',
    shipping_country CHAR(2) NOT NULL CHECK (shipping_country = UPPER(shipping_country)),
    shipping_state TEXT NOT NULL,
    shipping_city TEXT NOT NULL,
    shipping_address_line1 TEXT NOT NULL,
    shipping_postal_code TEXT NOT NULL,
    shipping_preference TEXT NOT NULL DEFAULT 'standard_sealed' CHECK (shipping_preference IN ('standard_sealed', 'split_parcel', 'gift_humidified')),
    order_note TEXT NOT NULL DEFAULT '',
    display_currency CHAR(3) NOT NULL CHECK (display_currency = UPPER(display_currency)),
    settlement_currency CHAR(3) NOT NULL DEFAULT 'CNY' CHECK (settlement_currency = UPPER(settlement_currency)),
    exchange_rate_ppm BIGINT NOT NULL CHECK (exchange_rate_ppm > 0),
    subtotal_minor BIGINT NOT NULL CHECK (subtotal_minor >= 0),
    bundle_discount_minor BIGINT NOT NULL DEFAULT 0 CHECK (bundle_discount_minor >= 0),
    tier_discount_minor BIGINT NOT NULL DEFAULT 0 CHECK (tier_discount_minor >= 0),
    shipping_minor BIGINT NOT NULL DEFAULT 0 CHECK (shipping_minor >= 0),
    tax_minor BIGINT NOT NULL DEFAULT 0 CHECK (tax_minor >= 0),
    total_minor BIGINT NOT NULL CHECK (total_minor >= 0),
    free_gift_included BOOLEAN NOT NULL DEFAULT FALSE,
    payment_provider TEXT NOT NULL,
    payment_session_url TEXT NOT NULL,
    tracking_carrier TEXT NOT NULL DEFAULT 'Swiss Post Priority / EMS 国际特快',
    tracking_number TEXT NOT NULL DEFAULT '',
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX orders_status_idx ON orders (status, created_at DESC);
CREATE INDEX orders_created_at_idx ON orders (created_at DESC);

CREATE TABLE order_items (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    order_id BIGINT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    sku_id BIGINT NOT NULL REFERENCES product_skus(id),
    product_slug TEXT NOT NULL,
    product_title TEXT NOT NULL,
    packaging_label TEXT NOT NULL,
    sticks_count INT NOT NULL DEFAULT 1 CHECK (sticks_count >= 1),
    bundle_qty INT NOT NULL CHECK (bundle_qty BETWEEN 1 AND 5),
    quantity INT NOT NULL CHECK (quantity >= 1),
    total_units INT NOT NULL CHECK (total_units >= 1),
    unit_price_minor BIGINT NOT NULL CHECK (unit_price_minor >= 0),
    bundle_saving_minor BIGINT NOT NULL DEFAULT 0 CHECK (bundle_saving_minor >= 0),
    line_total_minor BIGINT NOT NULL CHECK (line_total_minor >= 0)
);

CREATE INDEX order_items_order_id_idx ON order_items (order_id);

CREATE TABLE payment_providers (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code TEXT NOT NULL UNIQUE,
    display_name TEXT NOT NULL,
    provider_type TEXT NOT NULL CHECK (provider_type IN ('hosted_demo', 'alipay_global', 'wechat_global', 'stripe', 'paypal', 'custom_hosted')),
    mode TEXT NOT NULL DEFAULT 'sandbox' CHECK (mode IN ('sandbox', 'live')),
    is_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    is_active BOOLEAN NOT NULL DEFAULT FALSE,
    checkout_base_url TEXT NOT NULL DEFAULT '',
    api_base_url TEXT NOT NULL DEFAULT '',
    public_key TEXT NOT NULL DEFAULT '',
    secret_key TEXT NOT NULL DEFAULT '',
    webhook_secret TEXT NOT NULL DEFAULT '',
    supported_currencies TEXT[] NOT NULL DEFAULT ARRAY['CNY', 'CHF', 'USD', 'EUR', 'HKD']::TEXT[],
    config_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    sort_order INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX payment_providers_single_active_idx
    ON payment_providers (is_active)
    WHERE is_active = TRUE;

INSERT INTO payment_providers (
    code, display_name, provider_type, mode, is_enabled, is_active,
    checkout_base_url, api_base_url, supported_currencies, config_json, sort_order
) VALUES
    (
        'hosted_demo',
        '瑞士保税跨境收银台（演示环境 · 支持银联/支付宝/微信）',
        'hosted_demo',
        'sandbox',
        TRUE,
        TRUE,
        '',
        '',
        ARRAY['CNY', 'CHF', 'USD', 'EUR', 'HKD']::TEXT[],
        '{"redirect_external": "false"}'::jsonb,
        1
    ),
    (
        'alipay_global',
        'Alipay+ 跨境人民币支付',
        'alipay_global',
        'sandbox',
        FALSE,
        FALSE,
        'https://intlmapi.alipay.com/gateway.do',
        'https://open-na.alipay.com',
        ARRAY['CNY', 'HKD', 'USD', 'CHF']::TEXT[],
        '{"redirect_external": "false"}'::jsonb,
        2
    ),
    (
        'wechat_global',
        'WeChat Pay 微信跨境支付',
        'wechat_global',
        'sandbox',
        FALSE,
        FALSE,
        'https://api.mch.weixin.qq.com/hk/v3/transactions/h5',
        'https://api.mch.weixin.qq.com',
        ARRAY['CNY', 'HKD', 'CHF']::TEXT[],
        '{"redirect_external": "false"}'::jsonb,
        3
    ),
    (
        'stripe',
        'Stripe Checkout (Visa / Mastercard / UnionPay)',
        'stripe',
        'sandbox',
        FALSE,
        FALSE,
        'https://checkout.stripe.com/c/pay',
        'https://api.stripe.com',
        ARRAY['CHF', 'USD', 'EUR', 'CNY', 'HKD']::TEXT[],
        '{"redirect_external": "false"}'::jsonb,
        4
    ),
    (
        'paypal',
        'PayPal Commerce',
        'paypal',
        'sandbox',
        FALSE,
        FALSE,
        'https://www.sandbox.paypal.com/checkoutnow',
        'https://api-m.sandbox.paypal.com',
        ARRAY['CHF', 'USD', 'EUR', 'HKD']::TEXT[],
        '{"redirect_external": "false"}'::jsonb,
        5
    );

CREATE TABLE payment_webhook_events (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    provider TEXT NOT NULL,
    event_id TEXT NOT NULL,
    order_number TEXT NOT NULL,
    processed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (provider, event_id)
);

CREATE TABLE audit_logs (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    actor TEXT NOT NULL DEFAULT 'admin',
    action TEXT NOT NULL,
    entity_type TEXT NOT NULL,
    entity_id TEXT NOT NULL,
    summary TEXT NOT NULL,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX audit_logs_created_at_idx ON audit_logs (created_at DESC, id DESC);
CREATE INDEX audit_logs_entity_idx ON audit_logs (entity_type, created_at DESC);

CREATE TABLE media_assets (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    object_key TEXT NOT NULL UNIQUE,
    content_type TEXT NOT NULL,
    size_bytes BIGINT NOT NULL CHECK (size_bytes > 0),
    width INT NOT NULL DEFAULT 0 CHECK (width >= 0),
    height INT NOT NULL DEFAULT 0 CHECK (height >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX media_assets_created_at_idx ON media_assets (created_at DESC, id DESC);

-- Seed 10 Collections matching Mister Cigar taxonomy
INSERT INTO collections (slug, sort_order, is_active) VALUES
    ('cuban-cigars', 1, TRUE),
    ('dominican-cigars', 2, TRUE),
    ('nicaraguan-cigars', 3, TRUE),
    ('honduran-cigars', 4, TRUE),
    ('new-cigars', 5, TRUE),
    ('promotions', 6, TRUE),
    ('holiday-selection', 7, TRUE),
    ('hard-to-find', 8, TRUE),
    ('samplers', 9, TRUE),
    ('accessories', 10, TRUE);

INSERT INTO collection_translations (collection_id, locale, title, description)
SELECT c.id, t.locale, t.title, t.description
FROM collections c
INNER JOIN (VALUES
    ('cuban-cigars', 'zh', '古巴雪茄', '瑞士官方独家进口商 Intertabak AG 认证原盒行货，支持防伪条码核验与 Boveda 69% 恒湿直邮中国。'),
    ('cuban-cigars', 'en', 'Cuban Cigars', '100% authenticated Habanos sourced via exclusive Swiss importer Intertabak AG with serial seal verification.'),
    ('cuban-cigars', 'fr', 'Cigares Cubains', 'Habanos authentifiés importés via Intertabak AG en Suisse.'),
    ('cuban-cigars', 'de', 'Kubanische Zigarren', 'Zertifizierte Habanos direkt aus unserem Schweizer Zolllager.'),

    ('dominican-cigars', 'zh', '多米尼加雪茄', '汇聚大卫杜夫（Oettinger Davidoff）与阿图罗·富恩特（Arturo Fuente）官方认证经典与珍藏雪茄。'),
    ('dominican-cigars', 'en', 'Dominican Cigars', 'Official Swiss-certified Arturo Fuente and Davidoff vintages from Santiago.'),
    ('dominican-cigars', 'fr', 'Cigares Dominicains', 'Cigares dominicains certifiés Arturo Fuente et Davidoff.'),
    ('dominican-cigars', 'de', 'Dominikanische Zigarren', 'Offiziell importierte Zigarren von Arturo Fuente und Davidoff.'),

    ('nicaraguan-cigars', 'zh', '尼加拉瓜雪茄', '火山土壤孕育的浓郁香气，精选奥利瓦（Oliva）、卡里略等高分获奖佳酿。'),
    ('nicaraguan-cigars', 'en', 'Nicaraguan Cigars', 'Rich volcanic-soil Nicaraguan blends from Oliva and E.P. Carrillo.'),
    ('nicaraguan-cigars', 'fr', 'Cigares Nicaraguayens', 'Sélection de cigares nicaraguayens primés.'),
    ('nicaraguan-cigars', 'de', 'Nicaraguanische Zigarren', 'Ausgezeichnete Zigarren aus Nicaragua.'),

    ('honduran-cigars', 'zh', '洪都拉斯雪茄', '丛林之花（Flor de Selva）等洪都拉斯传统手工庄园精品，平衡优雅且性价比出众。'),
    ('honduran-cigars', 'en', 'Honduran Cigars', 'Handcrafted Honduran classics featuring Flor de Selva.'),
    ('honduran-cigars', 'fr', 'Cigares Honduriens', 'Cigares artisanaux du Honduras.'),
    ('honduran-cigars', 'de', 'Honduranische Zigarren', 'Handgefertigte Zigarren aus Honduras.'),

    ('new-cigars', 'zh', '新品到货', '最新抵达日内瓦恒温雪茄养藏室的 2026 限量版、唐·卡洛斯新系列及奢华保湿盒。'),
    ('new-cigars', 'en', 'New Arrivals', 'Freshly arrived PCA releases, limited editions, and artisanal humidors.'),
    ('new-cigars', 'fr', 'Nouveautés', 'Derniers arrivages dans notre cave en Suisse.'),
    ('new-cigars', 'de', 'Neuheiten', 'Frisch eingetroffene Neuheiten aus unserem Humidor.'),

    ('promotions', 'zh', '特别促销', '精选原盒古巴及非古名茄限时直降 8%–22%，可叠加海淘多盒折扣与满额立减。'),
    ('promotions', 'en', 'Special Promotions', 'Selected boxed cigars at 8% to 22% off official Swiss retail pricing.'),
    ('promotions', 'fr', 'Promotions Spéciales', 'Sélection de cigares avec remises exclusives.'),
    ('promotions', 'de', 'Sonderangebote', 'Ausgewählte Zigarren mit Sonderrabatt.'),

    ('holiday-selection', 'zh', '圣诞礼盒精选', '为节日馈赠与私人品鉴严选的典藏套盒、罐装品鉴礼盒与法国爱丽蓝配件。'),
    ('holiday-selection', 'en', 'Holiday Selection', 'Curated collector tins, luxury humidors, and gift sets.'),
    ('holiday-selection', 'fr', 'Sélection des Fêtes', 'Coffrets et cadeaux d’exception pour amateurs de cigares.'),
    ('holiday-selection', 'de', 'Festtagsauswahl', 'Exklusive Geschenksets und Sammlerstücke.'),

    ('hard-to-find', 'zh', '稀有难觅珍藏', '高希霸贝伊可 BHK 52、富恩特 OpusX 与典藏级限量产品，每盒附完整溯源记录。'),
    ('hard-to-find', 'en', 'Hard To Find', 'Rare allocated Habanos Behike and Fuente OpusX releases.'),
    ('hard-to-find', 'fr', 'Rares & Introuvables', 'Éditions limitées et pièces de collection.'),
    ('hard-to-find', 'de', 'Raritäten', 'Limitierte und schwer erhältliche Sammlerstücke.'),

    ('samplers', 'zh', '雪茄品鉴发现包', '适合海淘分箱清关及初尝风味探索的 3–5 支装原厂品鉴套盒与铝管组合。'),
    ('samplers', 'en', 'Cigar Discovery Samplers', '3-to-5 stick factory tins and tubes ideal for tasting and split shipping.'),
    ('samplers', 'fr', 'Packs Découverte', 'Assortiments de dégustation en tubes et coffrets.'),
    ('samplers', 'de', 'Probierpakete', 'Kuratierte 3er- bis 5er-Probierpacks.'),

    ('accessories', 'zh', '雪茄保湿盒与配件', '法国 Elie Bleu 埃利·布卢手工漆艺保湿盒、精密 V 型雪茄剪与桌面点火器。'),
    ('accessories', 'en', 'Humidors & Accessories', 'Handcrafted French Elie Bleu humidors, cutters, and lighters.'),
    ('accessories', 'fr', 'Accessoires & Caves à Cigares', 'Caves à cigares et coupe-cigares Elie Bleu.'),
    ('accessories', 'de', 'Humidore & Zubehör', 'Luxus-Humidore und Zigarrenschneider von Elie Bleu.')
) AS t(slug, locale, title, description) ON c.slug = t.slug;

-- Seed 17 Authentic Cigar & Accessory Products
INSERT INTO products (
    slug, brand, manufacturer, origin_country, vitola,
    length_mm, diameter_tenths_mm, ring_gauge, strength_level, smoking_duration,
    wrapper_origin, binder_origin, filler_origin,
    aficionado_score, journal_score, rating_tenths, review_count,
    primary_image_key, gallery_image_keys, image_width, image_height,
    is_featured, is_new_arrival, is_active
) VALUES
    (
        'arturo-fuente-don-carlos-sangre-de-toro-robusto',
        'Arturo Fuente', 'Tabacalera A. Fuente y Cia', 'DO', 'Robusto',
        127, 198, 50, 4, '30 - 45 分钟',
        '墨西哥圣安德烈斯', '多米尼加共和国', '多米尼加共和国',
        89, 0, 49, 24,
        'products/fuente-sangre-de-toro-robusto.svg',
        ARRAY['products/fuente-sangre-de-toro-robusto.svg', 'products/fuente-sangre-de-toro-bestia.svg'],
        800, 800, TRUE, TRUE, TRUE
    ),
    (
        'arturo-fuente-don-carlos-sangre-de-toro-bestia',
        'Arturo Fuente', 'Tabacalera A. Fuente y Cia', 'DO', 'Toro',
        152, 206, 52, 4, '50 - 65 分钟',
        '墨西哥圣安德烈斯', '多米尼加共和国', '多米尼加共和国',
        0, 0, 50, 14,
        'products/fuente-sangre-de-toro-bestia.svg',
        ARRAY['products/fuente-sangre-de-toro-bestia.svg', 'products/fuente-sangre-de-toro-robusto.svg'],
        800, 800, TRUE, TRUE, TRUE
    ),
    (
        'arturo-fuente-don-carlos-sangre-de-toro-raging-bull',
        'Arturo Fuente', 'Tabacalera A. Fuente y Cia', 'DO', 'Gordo',
        152, 238, 60, 4, '60 - 80 分钟',
        '墨西哥圣安德烈斯', '多米尼加共和国', '多米尼加共和国',
        87, 0, 48, 18,
        'products/fuente-sangre-de-toro-raging-bull.svg',
        ARRAY['products/fuente-sangre-de-toro-raging-bull.svg', 'products/fuente-sangre-de-toro-robusto.svg'],
        800, 800, FALSE, TRUE, TRUE
    ),
    (
        'arturo-fuente-ffox-oro-oscuro-robusto',
        'Arturo Fuente', 'Tabacalera A. Fuente y Cia', 'DO', 'Robusto',
        133, 198, 50, 5, '45 - 60 分钟',
        '多米尼加共和国 Chateau de la Fuente', '多米尼加共和国', '多米尼加共和国',
        93, 93, 50, 31,
        'products/fuente-ffox-oro-oscuro-tin.svg',
        ARRAY['products/fuente-ffox-oro-oscuro-tin.svg', 'products/fuente-sangre-de-toro-robusto.svg'],
        800, 800, TRUE, TRUE, TRUE
    ),
    (
        'cohiba-siglo-vi',
        'COHIBA', 'Habanos S.A.', 'CU', 'Cañonazo',
        150, 206, 52, 4, '55 - 75 分钟',
        '古巴下维尔塔 (Vuelta Abajo)', '古巴下维尔塔', '古巴下维尔塔',
        95, 94, 50, 52,
        'products/cohiba-siglo-vi.svg',
        ARRAY['products/cohiba-siglo-vi.svg', 'products/cohiba-behike-52.svg'],
        800, 800, TRUE, FALSE, TRUE
    ),
    (
        'cohiba-behike-bhk-52',
        'COHIBA', 'Habanos S.A.', 'CU', 'Laguito No. 4',
        119, 206, 52, 5, '45 - 60 分钟',
        '古巴下维尔塔 (Medio Tiempo)', '古巴下维尔塔', '古巴下维尔塔',
        97, 96, 50, 29,
        'products/cohiba-behike-52.svg',
        ARRAY['products/cohiba-behike-52.svg', 'products/cohiba-siglo-vi.svg'],
        800, 800, TRUE, FALSE, TRUE
    ),
    (
        'montecristo-no-2',
        'Montecristo', 'Habanos S.A.', 'CU', 'Pirámides',
        156, 206, 52, 4, '60 - 75 分钟',
        '古巴下维尔塔', '古巴下维尔塔', '古巴下维尔塔',
        94, 92, 49, 44,
        'products/montecristo-no-2.svg',
        ARRAY['products/montecristo-no-2.svg', 'products/partagas-d4.svg'],
        800, 800, TRUE, FALSE, TRUE
    ),
    (
        'romeo-y-julieta-mille-fleurs',
        'Romeo y Julieta', 'Habanos S.A.', 'CU', 'Petit Corona',
        129, 167, 42, 3, '30 - 40 分钟',
        '古巴下维尔塔', '古巴下维尔塔', '古巴下维尔塔',
        88, 0, 48, 37,
        'products/romeo-mille-fleurs.svg',
        ARRAY['products/romeo-mille-fleurs.svg', 'products/hoyo-epicure-2.svg'],
        800, 800, TRUE, FALSE, TRUE
    ),
    (
        'partagas-serie-d-no-4',
        'Partagas', 'Habanos S.A.', 'CU', 'Robusto',
        124, 198, 50, 5, '40 - 55 分钟',
        '古巴下维尔塔', '古巴下维尔塔', '古巴下维尔塔',
        93, 91, 49, 48,
        'products/partagas-d4.svg',
        ARRAY['products/partagas-d4.svg', 'products/montecristo-no-2.svg'],
        800, 800, TRUE, FALSE, TRUE
    ),
    (
        'hoyo-de-monterrey-epicure-no-2',
        'Hoyo de Monterrey', 'Habanos S.A.', 'CU', 'Robusto',
        124, 198, 50, 2, '35 - 50 分钟',
        '古巴下维尔塔', '古巴下维尔塔', '古巴下维尔塔',
        92, 90, 49, 39,
        'products/hoyo-epicure-2.svg',
        ARRAY['products/hoyo-epicure-2.svg', 'products/romeo-mille-fleurs.svg'],
        800, 800, TRUE, FALSE, TRUE
    ),
    (
        'davidoff-signature-2000',
        'Davidoff', 'Oettinger Davidoff AG', 'DO', 'Corona',
        129, 171, 43, 2, '30 - 40 分钟',
        '厄瓜多尔康涅狄格', '厄瓜多尔', '多米尼加共和国',
        91, 90, 49, 33,
        'products/davidoff-signature-2000.svg',
        ARRAY['products/davidoff-signature-2000.svg', 'products/davidoff-late-hour.svg'],
        800, 800, TRUE, FALSE, TRUE
    ),
    (
        'davidoff-winston-churchill-late-hour',
        'Davidoff', 'Oettinger Davidoff AG', 'DO', 'Robusto',
        127, 206, 52, 4, '45 - 55 分钟',
        '厄瓜多尔马杜罗', '墨西哥圣安德烈斯', '尼加拉瓜 / 多米尼加',
        94, 93, 50, 41,
        'products/davidoff-late-hour.svg',
        ARRAY['products/davidoff-late-hour.svg', 'products/davidoff-signature-2000.svg'],
        800, 800, TRUE, FALSE, TRUE
    ),
    (
        'oliva-serie-v-melanio-no-4',
        'Oliva', 'Oliva Cigar Co.', 'NI', 'Petit Corona',
        114, 183, 46, 4, '30 - 45 分钟',
        '厄瓜多尔苏门答腊', '尼加拉瓜', '尼加拉瓜',
        96, 94, 50, 45,
        'products/oliva-melanio-no4.svg',
        ARRAY['products/oliva-melanio-no4.svg', 'products/epc-inch-64.svg'],
        800, 800, TRUE, FALSE, TRUE
    ),
    (
        'ep-carrillo-inch-no-64-natural',
        'E.P. Carrillo', 'Tabacalera La Alianza', 'DO', 'Gordo',
        156, 254, 64, 3, '65 - 85 分钟',
        '厄瓜多尔苏门答腊', '尼加拉瓜', '多米尼加 / 尼加拉瓜',
        90, 0, 48, 22,
        'products/epc-inch-64.svg',
        ARRAY['products/epc-inch-64.svg', 'products/flor-de-selva-churchill.svg'],
        800, 800, FALSE, FALSE, TRUE
    ),
    (
        'flor-de-selva-churchill',
        'Flor de Selva', 'Maya Selva Cigars', 'HN', 'Churchill',
        178, 187, 47, 3, '60 - 80 分钟',
        '洪都拉斯哈马斯特兰', '洪都拉斯', '洪都拉斯',
        91, 92, 48, 19,
        'products/flor-de-selva-churchill.svg',
        ARRAY['products/flor-de-selva-churchill.svg', 'products/oliva-melanio-no4.svg'],
        800, 800, FALSE, FALSE, TRUE
    ),
    (
        'elie-bleu-v-cut-cutter',
        'Elie Bleu', 'Elie Bleu Paris', 'FR', 'Accessory',
        72, 440, 64, 0, '精密 V 型双刃切割',
        '外科手术级双不锈钢刃', '法国漆艺合金壳体', '礼盒原装配重',
        0, 0, 49, 17,
        'products/elie-bleu-v-cut.svg',
        ARRAY['products/elie-bleu-v-cut.svg', 'products/elie-bleu-humidor-60.svg'],
        800, 800, FALSE, TRUE, TRUE
    ),
    (
        'elie-bleu-angels-share-humidor-60',
        'Elie Bleu', 'Elie Bleu Paris', 'FR', 'Accessory',
        450, 290, 60, 0, '60 支恒湿珍藏套盒',
        '法国手工红枫木钢琴烤漆', '西班牙红雪松木内衬', '附 OpusX 天使之份 60 支雪茄',
        95, 0, 50, 9,
        'products/elie-bleu-humidor-60.svg',
        ARRAY['products/elie-bleu-humidor-60.svg', 'products/elie-bleu-v-cut.svg'],
        800, 800, TRUE, TRUE, TRUE
    );

-- Product Translations (ZH primary + EN/FR/DE)
INSERT INTO product_translations (product_id, locale, title, short_description, description, origin_label, terroir_label)
SELECT p.id, t.locale, t.title, t.short_desc, t.full_desc, t.origin_label, t.terroir_label
FROM products p
INNER JOIN (VALUES
    ('arturo-fuente-don-carlos-sangre-de-toro-robusto', 'zh',
     '阿图罗·富恩特 唐·卡洛斯 桑格雷·德·托罗 罗布图 (20)',
     '每盒 20 支 · 墨西哥圣安德烈斯马杜罗茄衣',
     '该雪茄将产自墨西哥的马杜罗（Maduro）圣安德烈斯（San Andrés）外层茄衣与多米尼加陈年内层茄套及茄芯完美结合，由多米尼加 Tabacalera A. Fuente y Cia 公司手工卷制。2025 年于 PCA 专业展会首发，致敬家族传奇卡洛斯·富恩特（Carlos Fuente Sr.）。前段呈黑巧克力与烘烤可可豆香气，中后段释放皮革、雪松木与黑胡椒余韵。',
     '多米尼加雪茄', '多米尼加共和国'),
    ('arturo-fuente-don-carlos-sangre-de-toro-robusto', 'en',
     'Arturo Fuente Don Carlos Sangre de Toro Robusto (20)',
     'Box of 20 cigars · Mexican San Andrés Maduro wrapper',
     'Crafted by Tabacalera A. Fuente y Cia, pairing a dark San Andrés Maduro wrapper with aged Dominican binder and filler tobaccos. Rich cocoa, cedarwood, and black pepper complexity.',
     'Dominican Cigars', 'Dominican Republic'),

    ('arturo-fuente-don-carlos-sangre-de-toro-bestia', 'zh',
     '阿图罗·富恩特 唐·卡洛斯 桑格雷·德·托罗 贝斯蒂亚 (20)',
     '每盒 20 支 · 52 环径 Toro 经典长尺寸',
     '“Bestia”寓意“猛兽”，在唐·卡洛斯血统中融入更深沉的黑麦芽糖浆与浓缩咖啡风味。红黑相间收藏级礼盒包装，瑞士日内瓦恒湿直发中国，附 Boveda 69% 保湿袋。',
     '多米尼加雪茄', '多米尼加共和国'),
    ('arturo-fuente-don-carlos-sangre-de-toro-bestia', 'en',
     'Arturo Fuente Don Carlos Sangre de Toro Bestia (20)',
     'Box of 20 cigars · 52 ring gauge Toro format',
     'Deep espresso, molasses, and spiced cedar profile in an iconic red-and-black presentation box.',
     'Dominican Cigars', 'Dominican Republic'),

    ('arturo-fuente-don-carlos-sangre-de-toro-raging-bull', 'zh',
     '阿图罗·富恩特 唐·卡洛斯 桑格雷·德·托罗 狂暴公牛 (20)',
     '每盒 20 支 · 60 大环径醇厚结构',
     '专为喜爱大环径慢节奏品吸的茄友设计，60 环径带来充沛烟量与丝滑口感。《雪茄爱好者》评分 87 分，适合搭配单一麦芽威士忌夜间品鉴。',
     '多米尼加雪茄', '多米尼加共和国'),
    ('arturo-fuente-don-carlos-sangre-de-toro-raging-bull', 'en',
     'Arturo Fuente Don Carlos Sangre de Toro Raging Bull (20)',
     'Box of 20 cigars · 60 ring gauge Gordo',
     'Generous 60 ring gauge Gordo delivering dense, cool smoke and warm spice.',
     'Dominican Cigars', 'Dominican Republic'),

    ('arturo-fuente-ffox-oro-oscuro-robusto', 'zh',
     '阿图罗·富恩特 FFOX 奥罗奥斯库罗 罗布图 罐装 (3)',
     '一盒 3 支金色铁罐装 · 93 分双榜殿堂级 OpusX',
     'Fuente Fuente OpusX Oro Oscuro 采用庄园自产深色陈年日晒茄衣，斩获《Cigar Aficionado》93 分与《Cigar Journal》93 分双项荣誉。3 支装金色便携礼罐不仅适合海淘分箱清关，更是资深茄客梦寐以求的珍稀款。',
     '多米尼加雪茄', '多米尼加共和国'),
    ('arturo-fuente-ffox-oro-oscuro-robusto', 'en',
     'Arturo Fuente FFOX Oro Oscuro Robusto Tin (3)',
     'Tin of 3 cigars · 93 pts Cigar Aficionado & Cigar Journal',
     'Rare dark-wrapper OpusX presentation in a collector 3-stick gold travel tin.',
     'Dominican Cigars', 'Dominican Republic'),

    ('cohiba-siglo-vi', 'zh',
     '高希霸 世纪六号 Cohiba Siglo VI (25)',
     '每盒 25 支滑动盖雪松木盒 · 95 分古巴旗舰',
     '哈瓦那雪茄现代旗舰典范，52 环径 Cañonazo 规格。经过三次发酵的珍贵茄芯带来奶油、蜂蜜、烤杏仁与标志性豆香。本站每一盒均经过瑞士独家官方进口商 Intertabak AG 认证，支持哈伯纳斯官网防伪码查验。',
     '古巴雪茄', '古巴下维尔塔'),
    ('cohiba-siglo-vi', 'en',
     'Cohiba Siglo VI (25)',
     'SLB Box of 25 · 95 pts Cuban flagship',
     'Habanos flagship Cañonazo format with triple-fermented tobacco delivering honey, cream, and roasted coffee notes.',
     'Cuban Cigars', 'Cuba Vuelta Abajo'),

    ('cohiba-behike-bhk-52', 'zh',
     '高希霸 贝伊可 BHK 52 Cohiba Behike (10)',
     '每盒 10 支钢琴烤漆典藏盒 · 97 分至臻巅峰',
     '采用烟株顶端极其稀有的第四层叶片 Medio Tiempo 卷制，年产量极低。前段丝滑如奶酪与香草，中段展现深邃红木与黑松露气息，全球收藏家竞相追逐的古巴巅峰杰作。',
     '古巴雪茄', '古巴埃尔拉吉托工厂'),
    ('cohiba-behike-bhk-52', 'en',
     'Cohiba Behike BHK 52 (10)',
     'Lacquered box of 10 · Rare Medio Tiempo blend (97 pts)',
     'Rolled at El Laguito with rare Medio Tiempo leaves for unmatched complexity and collectible provenance.',
     'Cuban Cigars', 'Cuba Vuelta Abajo'),

    ('montecristo-no-2', 'zh',
     '蒙特克里斯托 二号 Montecristo No. 2 (25)',
     '每盒 25 支原木盒 · 94 分鱼雷之王',
     '全球鱼雷型（Pirámides）雪茄的黄金标杆。锥形茄帽凝聚浓郁肉桂、烘焙咖啡与雪松辛香，燃烧笔直稳定，深受中国资深茄友信赖。',
     '古巴雪茄', '古巴下维尔塔'),
    ('montecristo-no-2', 'en',
     'Montecristo No. 2 (25)',
     'Box of 25 · Iconic Torpedo benchmark (94 pts)',
     'Classic Pirámides format prized for cinnamon, espresso, and toasted wood depth.',
     'Cuban Cigars', 'Cuba Vuelta Abajo'),

    ('romeo-y-julieta-mille-fleurs', 'zh',
     '罗密欧与朱丽叶 千花 Mille Fleurs (25)',
     '每盒 25 支 · 日常口粮高性价比古巴经典',
     '源自 1875 年的经典花香型配方，小科罗纳规格适合 35 分钟轻松品吸。淡雅花蜜、烘烤坚果与柔和木香交织，是海淘入门及日常养藏的热销之选。',
     '古巴雪茄', '古巴下维尔塔'),
    ('romeo-y-julieta-mille-fleurs', 'en',
     'Romeo y Julieta Mille Fleurs (25)',
     'Box of 25 · Classic everyday Cuban Petit Corona',
     'Floral cedar, toasted almond, and gentle spice in an approachable 42 ring gauge.',
     'Cuban Cigars', 'Cuba Vuelta Abajo'),

    ('partagas-serie-d-no-4', 'zh',
     '帕特加斯 D4 Serie D No. 4 (25)',
     '每盒 25 支 · 93 分古巴罗布图畅销冠军',
     '古巴最负盛名的浓郁罗布图代表作。标志性红金腰花之下是厚实的泥土、胡椒与烤可可风味，劲道扎实饱满，陈年三年后尤为醇厚迷人。',
     '古巴雪茄', '古巴下维尔塔'),
    ('partagas-serie-d-no-4', 'en',
     'Partagas Serie D No. 4 (25)',
     'Box of 25 · Cuba’s signature full-bodied Robusto (93 pts)',
     'Earthy richness, dark spice, and cocoa intensity in a 124mm x 50 Robusto.',
     'Cuban Cigars', 'Cuba Vuelta Abajo'),

    ('hoyo-de-monterrey-epicure-no-2', 'zh',
     '好友 绅士二号 Hoyo Epicure No. 2 (25)',
     '每盒 25 支雪松木滑盖盒 · 92 分清雅奶香代表',
     '以轻柔优雅著称的古巴罗布图名作，散发甜奶油、雪松木与清新草本花香，无任何压迫感，极其适合午后配茶或香槟品吸。',
     '古巴雪茄', '古巴下维尔塔'),
    ('hoyo-de-monterrey-epicure-no-2', 'en',
     'Hoyo de Monterrey Epicure No. 2 (25)',
     'SLB Box of 25 · Smooth creamy Cuban Robusto (92 pts)',
     'Silky cream, light cedar, and delicate floral sweetness.',
     'Cuban Cigars', 'Cuba Vuelta Abajo'),

    ('davidoff-signature-2000', 'zh',
     '大卫杜夫 经典 2000 号 Davidoff Signature 2000 (25)',
     '每盒 25 支 · 瑞士巴塞尔 Oettinger 官方直供',
     '大卫杜夫全球销量之冠，每 30 秒即被点亮一支。厄瓜多尔康涅狄格浅色茄衣带来宛如奶油拿铁般的温润质感，适合任何时刻优雅享用。',
     '多米尼加雪茄', '多米尼加共和国'),
    ('davidoff-signature-2000', 'en',
     'Davidoff Signature 2000 (25)',
     'Box of 25 · Official Oettinger Davidoff Swiss stock',
     'Timeless mild-to-medium Corona with silky cream, toasted bread, and clean cedar finish.',
     'Dominican Cigars', 'Dominican Republic'),

    ('davidoff-winston-churchill-late-hour', 'zh',
     '大卫杜夫 丘吉尔至暗时刻 Robusto (20)',
     '每盒 20 支 · 苏格兰单一麦芽威士忌桶陈烟叶',
     '烟芯烟叶置于苏格兰斯佩塞单一麦芽威士忌橡木桶中熟化六个月，赋予其独一无二的焦糖橡木、黑胡椒与皮革芳醇，向深夜创作的丘吉尔致敬。',
     '多米尼加雪茄', '多米尼加 / 尼加拉瓜'),
    ('davidoff-winston-churchill-late-hour', 'en',
     'Davidoff Winston Churchill The Late Hour Robusto (20)',
     'Box of 20 · Scotch single malt cask-aged filler',
     'Dark cacao, oak barrel warmth, and black pepper complexity.',
     'Dominican Cigars', 'Dominican Republic'),

    ('oliva-serie-v-melanio-no-4', 'zh',
     '奥利瓦 V 系列 梅拉尼奥 4 号 Oliva Serie V Melanio No. 4 (10)',
     '每盒 10 支压盒 · 96 分年度冠军系列限时特惠',
     '盒压工艺搭配厄瓜多尔苏门答腊茄衣，入口尽显浓缩黑咖啡、黑巧克力与温暖焦糖甜感，10 支装精巧礼盒极适合直邮中国。',
     '尼加拉瓜雪茄', '尼加拉瓜埃斯特利'),
    ('oliva-serie-v-melanio-no-4', 'en',
     'Oliva Serie V Melanio No. 4 (10)',
     'Box of 10 box-pressed · 96-rated Nicaraguan standout',
     'Box-pressed Nicaraguan richness with espresso, dark chocolate, and toasted spice.',
     'Nicaraguan Cigars', 'Nicaragua Estelí'),

    ('ep-carrillo-inch-no-64-natural', 'zh',
     'E.P. 卡里略 INCH No. 64 原色天然 (24)',
     '一盒 24 支 · 64 环径宏大尺寸限时 78 折',
     '由雪茄教父 Ernesto Perez-Carrillo 监制，64 环径赋予缓慢冷燃烧体验，融合坚果黄油、雪松与淡淡白胡椒韵味。',
     '多米尼加雪茄', '多米尼加共和国'),
    ('ep-carrillo-inch-no-64-natural', 'en',
     'E.P. Carrillo INCH No. 64 Natural (24)',
     'Box of 24 · 64 ring gauge big-ring classic',
     'Creamy almond, cedar, and subtle white pepper in a monumental 64-ring Gordo.',
     'Dominican Cigars', 'Dominican Republic'),

    ('flor-de-selva-churchill', 'zh',
     '丛林之花 丘吉尔 Flor de Selva Churchill (25)',
     '每盒 25 支 · 洪都拉斯玛雅庄园限时 8 折',
     '法国女庄主 Maya Selva 倾力打造的洪都拉斯经典丘吉尔，呈现蜂蜜麦芽、焦糖榛果与温暖木质尾韵，欧洲市场久负盛名。',
     '洪都拉斯雪茄', '洪都拉斯哈马斯特兰'),
    ('flor-de-selva-churchill', 'en',
     'Flor de Selva Churchill (25)',
     'Box of 25 · Artisanal Honduran Churchill',
     'Toasted hazelnut, honeyed cedar, and balanced Honduran tobacco character.',
     'Honduran Cigars', 'Honduras'),

    ('elie-bleu-v-cut-cutter', 'zh',
     'Elie Bleu 埃利·布卢 V 型哑光黑雪茄剪',
     'V 型精密切割 · 法国巴黎原装礼盒',
     '巴黎顶级奢华工艺打造，双日本高碳钢刀片实现精准深切 V 口，大环径雪茄（最高 64 环径）轻松一剪成型，切面平滑不碎裂茄衣。',
     '雪茄配件', '法国巴黎'),
    ('elie-bleu-v-cut-cutter', 'en',
     'Elie Bleu V-Cut Matte Black Cigar Cutter',
     'Precision V-cut blade · Luxury French craftsmanship',
     'Dual surgical stainless-steel blades engineered for clean V-cuts up to 64 ring gauge.',
     'Cigar Accessories', 'Paris, France'),

    ('elie-bleu-angels-share-humidor-60', 'zh',
     'Elie Bleu 天使之份 阶梯天堂 红款雪茄保湿盒 (60)',
     '雪茄盒内附 60 支 Arturo Fuente OpusX 天使之份雪茄',
     '法国 Elie Bleu 与富恩特家族联名典藏艺术品，手工多层钢琴漆面结合西班牙红雪松恒湿内腔，盒内完整配齐 60 支传奇 OpusX Angel''s Share 珍酿，全球编号发行。',
     '雪茄保湿盒与配件', '法国巴黎 / 多米尼加'),
    ('elie-bleu-angels-share-humidor-60', 'en',
     'Elie Bleu Angel’s Share Stairway to Heaven Red Humidor (60)',
     'Collector humidor including 60 OpusX Angel’s Share cigars',
     'Numbered French lacquer humidor complete with 60 Arturo Fuente OpusX Angel’s Share cigars.',
     'Humidors & Accessories', 'Paris / Dominican Republic')
) AS t(slug, locale, title, short_desc, full_desc, origin_label, terroir_label) ON p.slug = t.slug;

-- Propagate fallback FR & DE rows cleanly from EN so every locale resolves richly
INSERT INTO product_translations (product_id, locale, title, short_description, description, origin_label, terroir_label)
SELECT product_id, l.code, title, short_description, description, origin_label, terroir_label
FROM product_translations
CROSS JOIN (VALUES ('fr'), ('de')) AS l(code)
WHERE locale = 'en'
ON CONFLICT (product_id, locale) DO NOTHING;

-- Assign Collection Memberships
INSERT INTO collection_products (collection_id, product_id, position)
SELECT c.id, p.id, m.pos
FROM (VALUES
    ('cuban-cigars', 'cohiba-siglo-vi', 1),
    ('cuban-cigars', 'cohiba-behike-bhk-52', 2),
    ('cuban-cigars', 'montecristo-no-2', 3),
    ('cuban-cigars', 'partagas-serie-d-no-4', 4),
    ('cuban-cigars', 'hoyo-de-monterrey-epicure-no-2', 5),
    ('cuban-cigars', 'romeo-y-julieta-mille-fleurs', 6),

    ('dominican-cigars', 'arturo-fuente-don-carlos-sangre-de-toro-robusto', 1),
    ('dominican-cigars', 'arturo-fuente-don-carlos-sangre-de-toro-bestia', 2),
    ('dominican-cigars', 'arturo-fuente-don-carlos-sangre-de-toro-raging-bull', 3),
    ('dominican-cigars', 'arturo-fuente-ffox-oro-oscuro-robusto', 4),
    ('dominican-cigars', 'davidoff-signature-2000', 5),
    ('dominican-cigars', 'davidoff-winston-churchill-late-hour', 6),
    ('dominican-cigars', 'ep-carrillo-inch-no-64-natural', 7),

    ('nicaraguan-cigars', 'oliva-serie-v-melanio-no-4', 1),
    ('honduran-cigars', 'flor-de-selva-churchill', 1),

    ('new-cigars', 'arturo-fuente-don-carlos-sangre-de-toro-bestia', 1),
    ('new-cigars', 'arturo-fuente-don-carlos-sangre-de-toro-robusto', 2),
    ('new-cigars', 'arturo-fuente-don-carlos-sangre-de-toro-raging-bull', 3),
    ('new-cigars', 'arturo-fuente-ffox-oro-oscuro-robusto', 4),
    ('new-cigars', 'elie-bleu-angels-share-humidor-60', 5),
    ('new-cigars', 'elie-bleu-v-cut-cutter', 6),

    ('promotions', 'romeo-y-julieta-mille-fleurs', 1),
    ('promotions', 'ep-carrillo-inch-no-64-natural', 2),
    ('promotions', 'flor-de-selva-churchill', 3),
    ('promotions', 'oliva-serie-v-melanio-no-4', 4),
    ('promotions', 'davidoff-signature-2000', 5),
    ('promotions', 'elie-bleu-v-cut-cutter', 6),

    ('holiday-selection', 'arturo-fuente-ffox-oro-oscuro-robusto', 1),
    ('holiday-selection', 'cohiba-siglo-vi', 2),
    ('holiday-selection', 'davidoff-winston-churchill-late-hour', 3),
    ('holiday-selection', 'oliva-serie-v-melanio-no-4', 4),
    ('holiday-selection', 'elie-bleu-v-cut-cutter', 5),
    ('holiday-selection', 'elie-bleu-angels-share-humidor-60', 6),

    ('hard-to-find', 'cohiba-behike-bhk-52', 1),
    ('hard-to-find', 'cohiba-siglo-vi', 2),
    ('hard-to-find', 'arturo-fuente-ffox-oro-oscuro-robusto', 3),
    ('hard-to-find', 'elie-bleu-angels-share-humidor-60', 4),

    ('samplers', 'arturo-fuente-ffox-oro-oscuro-robusto', 1),
    ('samplers', 'cohiba-siglo-vi', 2),
    ('samplers', 'montecristo-no-2', 3),
    ('samplers', 'partagas-serie-d-no-4', 4),
    ('samplers', 'davidoff-winston-churchill-late-hour', 5),

    ('accessories', 'elie-bleu-v-cut-cutter', 1),
    ('accessories', 'elie-bleu-angels-share-humidor-60', 2)
) AS m(cslug, pslug, pos)
INNER JOIN collections c ON c.slug = m.cslug
INNER JOIN products p ON p.slug = m.pslug;

-- Seed Packaging SKUs (Default Swiss Box/Tin + Haitao Split-Friendly Pack/Single SKUs in CHF cents)
INSERT INTO product_skus (
    product_id, sku_code, barcode, packaging_code, sticks_count,
    packaging_label_zh, packaging_label_en, packaging_label_fr, packaging_label_de,
    base_price_chf_cents, compare_at_chf_cents, cost_chf_cents,
    available_stock, low_stock_threshold, weight_grams, spec_attributes,
    image_key, gallery_image_keys, image_width, image_height, is_default, is_active
)
SELECT
    p.id,
    v.sku_code,
    '761000' || LPAD((p.id * 10 + v.seq)::text, 6, '0'),
    v.pkg_code,
    v.sticks_count,
    v.pkg_zh,
    v.pkg_en,
    v.pkg_en,
    v.pkg_en,
    v.price_chf,
    v.compare_chf,
    GREATEST(v.price_chf / 2, 1000),
    v.stock,
    5,
    v.weight_g,
    jsonb_build_object('packaging', v.pkg_code, 'sticks', v.sticks_count::text, 'boveda', '69%'),
    p.primary_image_key,
    p.gallery_image_keys,
    800,
    800,
    v.is_def,
    TRUE
FROM products p
INNER JOIN (VALUES
    ('arturo-fuente-don-carlos-sangre-de-toro-robusto', 1, 'AF-DC-SDT-ROB-20', 'box_20', 20, '原装 20 支红黑礼盒', 'Box of 20', 81400, 81400, 28, 650, TRUE),
    ('arturo-fuente-don-carlos-sangre-de-toro-robusto', 2, 'AF-DC-SDT-ROB-1',  'single', 1,  '单支恒湿品鉴装', 'Single Cigar', 4400,  4400,  80, 35,  FALSE),

    ('arturo-fuente-don-carlos-sangre-de-toro-bestia', 1, 'AF-DC-SDT-BES-20', 'box_20', 20, '原装 20 支收藏盒', 'Box of 20', 90000, 90000, 18, 700, TRUE),
    ('arturo-fuente-don-carlos-sangre-de-toro-raging-bull', 1, 'AF-DC-SDT-RBL-20', 'box_20', 20, '原装 20 支大环径盒', 'Box of 20', 93000, 93000, 15, 760, TRUE),

    ('arturo-fuente-ffox-oro-oscuro-robusto', 1, 'AF-FFOX-ORO-TIN-3', 'tin_3', 3, '3 支装金色旅行铁罐', 'Tin of 3', 14880, 14880, 22, 180, TRUE),
    ('arturo-fuente-ffox-oro-oscuro-robusto', 2, 'AF-FFOX-ORO-1',     'single', 1, '单支珍稀品鉴装', 'Single Cigar', 4630, 4630, 45, 35, FALSE),

    ('cohiba-siglo-vi', 1, 'COH-SIG6-SLB-25', 'box_25', 25, '原装 25 支雪松木滑盖盒', 'SLB Box of 25', 265000, 265000, 12, 920, TRUE),
    ('cohiba-siglo-vi', 2, 'COH-SIG6-TUB-3',  'pack_3', 3,  '3 支装原厂铝管礼盒', 'Pack of 3 Tubes', 33000, 33000, 35, 190, FALSE),
    ('cohiba-siglo-vi', 3, 'COH-SIG6-1',      'single', 1,  '单支防伪贴标密封装', 'Single Cigar', 11200, 11200, 60, 40, FALSE),

    ('cohiba-behike-bhk-52', 1, 'COH-BHK52-10', 'box_10', 10, '10 支装钢琴烤漆礼盒', 'Lacquered Box of 10', 298000, 298000, 6, 850, TRUE),

    ('montecristo-no-2', 1, 'MON-NO2-25', 'box_25', 25, '原装 25 支木盒', 'Box of 25', 78000, 78000, 24, 880, TRUE),
    ('montecristo-no-2', 2, 'MON-NO2-3',  'pack_3', 3,  '3 支装铝管便携包', 'Pack of 3 Tubes', 9900, 9900, 50, 180, FALSE),
    ('montecristo-no-2', 3, 'MON-NO2-1',  'single', 1,  '单支恒湿尝鲜装', 'Single Cigar', 3400, 3400, 90, 38, FALSE),

    ('romeo-y-julieta-mille-fleurs', 1, 'RYJ-MF-25', 'box_25', 25, '原装 25 支整盒（特惠）', 'Box of 25', 23800, 25750, 42, 680, TRUE),
    ('romeo-y-julieta-mille-fleurs', 2, 'RYJ-MF-5',  'pack_5', 5,  '5 支海淘分箱品鉴袋', '5-Stick Pack', 5200, 5600, 75, 150, FALSE),

    ('partagas-serie-d-no-4', 1, 'PAR-D4-25', 'box_25', 25, '原装 25 支红标木盒', 'Box of 25', 62000, 62000, 30, 820, TRUE),
    ('partagas-serie-d-no-4', 2, 'PAR-D4-3',  'pack_3', 3,  '3 支装铝管套装', 'Pack of 3 Tubes', 8200, 8200, 48, 175, FALSE),
    ('partagas-serie-d-no-4', 3, 'PAR-D4-1',  'single', 1,  '单支密封试抽装', 'Single Cigar', 2750, 2750, 95, 35, FALSE),

    ('hoyo-de-monterrey-epicure-no-2', 1, 'HOY-EP2-25', 'box_25', 25, '原装 25 支雪松木盒', 'SLB Box of 25', 59000, 59000, 26, 810, TRUE),
    ('hoyo-de-monterrey-epicure-no-2', 2, 'HOY-EP2-3',  'pack_3', 3,  '3 支装铝管礼盒', 'Pack of 3 Tubes', 7800, 7800, 42, 175, FALSE),

    ('davidoff-signature-2000', 1, 'DAV-SIG2000-25', 'box_25', 25, '原装 25 支白金木盒', 'Box of 25', 44600, 52500, 20, 760, TRUE),
    ('davidoff-signature-2000', 2, 'DAV-SIG2000-4',  'pack_4', 4,  '4 支装精致旅行盒', 'Pack of 4', 7900, 9000, 40, 165, FALSE),

    ('davidoff-winston-churchill-late-hour', 1, 'DAV-WC-LH-ROB-20', 'box_20', 20, '原装 20 支黑色橡木盒', 'Box of 20', 76000, 76000, 19, 780, TRUE),
    ('davidoff-winston-churchill-late-hour', 2, 'DAV-WC-LH-ROB-4',  'pack_4', 4,  '4 支威士忌风味旅行装', 'Pack of 4', 15600, 15600, 36, 170, FALSE),

    ('oliva-serie-v-melanio-no-4', 1, 'OLI-MEL-NO4-10', 'box_10', 10, '原装 10 支盒压木盒', 'Box of 10', 9900, 12000, 54, 420, TRUE),

    ('ep-carrillo-inch-no-64-natural', 1, 'EPC-INCH64-24', 'box_24', 24, '原装 24 支大环径木盒', 'Box of 24', 28120, 36000, 16, 980, TRUE),

    ('flor-de-selva-churchill', 1, 'FDS-CHUR-25', 'box_25', 25, '原装 25 支整盒（8折）', 'Box of 25', 28900, 36250, 21, 860, TRUE),

    ('elie-bleu-v-cut-cutter', 1, 'EB-VCUT-MATTE-BLK', 'accessory', 1, '哑光黑法国原装礼盒', 'Matte Black Gift Box', 20400, 25500, 18, 220, TRUE),

    ('elie-bleu-angels-share-humidor-60', 1, 'EB-HUM-ANGELS-60', 'accessory', 60, '红款典藏保湿盒（含60支雪茄）', 'Red Humidor (60 Cigars)', 1550000, 1550000, 2, 4800, TRUE)
) AS v(slug, seq, sku_code, pkg_code, sticks_count, pkg_zh, pkg_en, price_chf, compare_chf, stock, weight_g, is_def) ON p.slug = v.slug;

-- Seed 10 Verified Chinese Haitao Aficionado Reviews
INSERT INTO product_reviews (product_id, author_masked, rating, headline, body, is_verified, created_at)
SELECT p.id, r.author_masked, r.rating, r.headline, r.body, TRUE, NOW() - (r.days_ago || ' days')::INTERVAL
FROM products p
INNER JOIN (VALUES
    ('cohiba-siglo-vi', '陈*** · 上海静安', 5, '哈伯纳斯防伪一次通过，瑞士直邮超稳', '日内瓦发出走瑞士邮政转 EMS 9 天到上海。整盒封条完好，内置 69% Boveda 保湿袋，到货湿度 68% 状态极佳，官网扫码验证正品无疑。', 1),
    ('arturo-fuente-don-carlos-sangre-de-toro-robusto', '林*** · 深圳南山', 5, '桑格雷·德·托罗惊艳，焦糖可可味十足', '新款 Sangre de Toro 圣安德烈斯茄衣油润光滑，红黑公牛盒质感一流。客服帮忙分两箱发出顺利清关，非常专业。', 2),
    ('arturo-fuente-ffox-oro-oscuro-robusto', '王*** · 北京朝阳', 5, '93 分双榜名茄，金色三支罐装海淘太香了', '一直买不到正宗的 OpusX Oro Oscuro，3 支罐装重量轻清关压力极小，点火后花香与皮革感层次拉满。', 3),
    ('montecristo-no-2', '周*** · 杭州西湖', 5, '鱼雷尖端卷制紧致，品吸体验无懈可击', '买了两盒蒙特二号并自动享受了 3% 多盒折扣，另外加送了雪松木引火片和保湿包，包装双层气泡防震很细致。', 4),
    ('partagas-serie-d-no-4', '张*** · 成都高新', 5, '2024 年陈年批次，帕特加斯 D4 永远的神', '打开雪松木盒瞬间浓郁香气扑面而来，每支茄体弹性恰到好处，老茄客强烈推荐在这里海淘古巴日常口粮。', 5),
    ('davidoff-winston-churchill-late-hour', '刘*** · 广州天河', 5, '威士忌桶陈烟叶确实独树一帜', '瑞士原箱直发大卫杜夫就是放心，晚上配泥煤威士忌抽一支至暗时刻罗布图，满足感极高。', 6),
    ('oliva-serie-v-melanio-no-4', '赵*** · 苏州工业园', 5, '96 分年度冠军 10 支装性价比爆棚', '82 折入手梅拉尼奥 4 号，45 分钟刚好一支，黑咖啡与黑巧风味干净利落，顺丰对接配送很快。', 7),
    ('romeo-y-julieta-mille-fleurs', '孙*** · 南京鼓楼', 5, '新手入门古巴必选，分箱发货很贴心', '选了 5 支海淘分箱装试水，到手状态湿润饱满，微甜花香不顶喉，已经准备回购整盒了。', 8),
    ('hoyo-de-monterrey-epicure-no-2', '吴*** · 厦门思明', 5, '温柔奶油香，下午茶绝配', '好友 E2 一直是最爱，这批茄衣颜色均匀泛油光，发货前还有出库湿度质检反馈。', 9),
    ('elie-bleu-v-cut-cutter', '徐*** · 上海浦东', 5, '巴黎工艺质感沉甸甸的，一刀切面极顺滑', '趁 8 折顺带收了爱丽蓝哑光黑 V 型剪，刃口极其锋利，60 环径大雪茄也不在话下。', 10)
) AS r(slug, author_masked, rating, headline, body, days_ago) ON p.slug = r.slug;
-- +goose StatementEnd

-- +goose Down
-- +goose StatementBegin
DROP TABLE IF EXISTS media_assets;
DROP TABLE IF EXISTS audit_logs;
DROP TABLE IF EXISTS payment_webhook_events;
DROP TABLE IF EXISTS payment_providers;
DROP TABLE IF EXISTS order_items;
DROP TABLE IF EXISTS orders;
DROP TABLE IF EXISTS product_reviews;
DROP TABLE IF EXISTS product_skus;
DROP TABLE IF EXISTS collection_products;
DROP TABLE IF EXISTS product_translations;
DROP TABLE IF EXISTS products;
DROP TABLE IF EXISTS collection_translations;
DROP TABLE IF EXISTS collections;
-- +goose StatementEnd
