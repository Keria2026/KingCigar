-- +goose Up
CREATE TABLE catalog_origin_names (
    code text PRIMARY KEY,
    labels jsonb NOT NULL,
    aliases text[] NOT NULL DEFAULT '{}',
    keywords text NOT NULL DEFAULT ''
);
INSERT INTO catalog_origin_names(code,labels,aliases,keywords) VALUES
    ('CU','{"zh":"古巴","en":"Cuba","ja":"キューバ","ko":"쿠바"}','{}','Habanos 哈瓦那'),
    ('DO','{"zh":"多米尼加","en":"Dominican Republic","ja":"ドミニカ共和国","ko":"도미니카 공화국"}','{多米尼加共和国,Dominican}','Santiago'),
    ('NI','{"zh":"尼加拉瓜","en":"Nicaragua","ja":"ニカラグア","ko":"니카라과"}','{}','Esteli'),
    ('HN','{"zh":"洪都拉斯","en":"Honduras","ja":"ホンジュラス","ko":"온두라스"}','{}','Danli'),
    ('FR','{"zh":"法国","en":"France","ja":"フランス","ko":"프랑스"}','{}','France Atelier 法国工坊配件'),
    ('CH','{"zh":"瑞士","en":"Switzerland","ja":"スイス","ko":"스위스"}','{}',''),
    ('MX','{"zh":"墨西哥","en":"Mexico","ja":"メキシコ","ko":"멕시코"}','{}',''),
    ('EC','{"zh":"厄瓜多尔","en":"Ecuador","ja":"エクアドル","ko":"에콰도르"}','{}',''),
    ('CR','{"zh":"哥斯达黎加","en":"Costa Rica","ja":"コスタリカ","ko":"코스타리카"}','{}',''),
    ('US','{"zh":"美国","en":"United States","ja":"アメリカ","ko":"미국"}','{USA}',''),
    ('IT','{"zh":"意大利","en":"Italy","ja":"イタリア","ko":"이탈리아"}','{}','');

-- Adopt a historical country only if the brand has no origin and all known values agree.
WITH historical AS (
    SELECT brand, min(trim(origin_country)) AS code
    FROM products WHERE trim(origin_country) NOT IN ('','ZZ')
    GROUP BY brand HAVING count(DISTINCT origin_country) = 1
)
UPDATE catalog_brands b SET origin = coalesce(n.labels->>'zh', h.code)
FROM historical h LEFT JOIN catalog_origin_names n ON n.code = h.code
WHERE b.name = h.brand AND trim(b.origin) = '';

CREATE VIEW catalog_brand_origins AS
SELECT b.name AS brand,
    coalesce(n.code, nullif(trim(b.origin),'ZZ'), '')::text AS origin_country,
    coalesce(n.labels,'{}'::jsonb) AS labels,
    concat_ws(' ',b.origin,n.code,n.labels->>'zh',n.labels->>'en',n.labels->>'ja',
        n.labels->>'ko',array_to_string(n.aliases,' '),n.keywords) AS search_terms
FROM catalog_brands b LEFT JOIN catalog_origin_names n ON
    lower(trim(b.origin)) IN (lower(n.code), lower(n.labels->>'zh'),lower(n.labels->>'en'),
        lower(n.labels->>'ja'),lower(n.labels->>'ko'))
    OR EXISTS (SELECT FROM unnest(n.aliases) a WHERE lower(a)=lower(trim(b.origin)));

CREATE OR REPLACE VIEW collection_membership AS
SELECT cp.collection_id, cp.product_id, cp.position
FROM collection_products cp
JOIN collections c ON c.id = cp.collection_id AND c.collection_type <> 'automated'
UNION ALL
SELECT c.id, p.id, 0::int
FROM collections c
CROSS JOIN products p
JOIN catalog_brand_origins o ON o.brand = p.brand
LEFT JOIN product_skus sku ON sku.product_id = p.id AND sku.is_default AND sku.is_active
CROSS JOIN LATERAL (
    SELECT COUNT(*) AS rule_count, BOOL_AND(matches) AS matches_all, BOOL_OR(matches) AS matches_any
    FROM (
        SELECT CASE rule ->> 'field'
            WHEN 'origin_country' THEN LOWER(TRIM(o.origin_country)) = LOWER(TRIM(rule ->> 'value'))
            WHEN 'brand' THEN CASE rule ->> 'operator'
                WHEN 'contains' THEN STRPOS(LOWER(p.brand), LOWER(TRIM(rule ->> 'value'))) > 0
                ELSE LOWER(p.brand) = LOWER(TRIM(rule ->> 'value'))
            END
            WHEN 'tag' THEN EXISTS (
                SELECT 1 FROM UNNEST(p.tags) AS tag(value)
                WHERE CASE rule ->> 'operator'
                    WHEN 'contains' THEN STRPOS(LOWER(tag.value), LOWER(TRIM(rule ->> 'value'))) > 0
                    ELSE LOWER(tag.value) = LOWER(TRIM(rule ->> 'value'))
                END
            )
            WHEN 'min_aficionado_score' THEN CASE WHEN TRIM(rule ->> 'value') ~ '^[0-9]{1,3}$'
                THEN p.aficionado_score >= TRIM(rule ->> 'value')::int ELSE FALSE END
            WHEN 'max_price_chf_cents' THEN CASE WHEN TRIM(rule ->> 'value') ~ '^[0-9]{1,18}$'
                THEN sku.base_price_chf_cents <= TRIM(rule ->> 'value')::bigint ELSE FALSE END
            WHEN 'on_sale' THEN COALESCE(sku.compare_at_chf_cents > sku.base_price_chf_cents, FALSE) = (LOWER(TRIM(rule ->> 'value')) = 'true')
            WHEN 'is_featured' THEN p.is_featured = (LOWER(TRIM(rule ->> 'value')) = 'true')
            WHEN 'is_new_arrival' THEN p.is_new_arrival = (LOWER(TRIM(rule ->> 'value')) = 'true')
            ELSE FALSE
        END AS matches
        FROM JSONB_ARRAY_ELEMENTS(CASE WHEN JSONB_TYPEOF(c.rules_json) = 'array' THEN c.rules_json ELSE '[]'::jsonb END) AS rule
        WHERE TRIM(rule ->> 'value') <> ''
    ) rules
) matched
WHERE c.collection_type = 'automated'
  AND p.is_active AND p.status = 'active'
  AND matched.rule_count > 0
  AND CASE WHEN c.rule_match = 'any' THEN matched.matches_any ELSE matched.matches_all END;

-- +goose Down
CREATE OR REPLACE VIEW collection_membership AS
SELECT cp.collection_id, cp.product_id, cp.position
FROM collection_products cp
JOIN collections c ON c.id = cp.collection_id AND c.collection_type <> 'automated'
UNION ALL
SELECT c.id, p.id, 0::int
FROM collections c
CROSS JOIN products p
LEFT JOIN product_skus sku ON sku.product_id = p.id AND sku.is_default AND sku.is_active
CROSS JOIN LATERAL (
    SELECT COUNT(*) AS rule_count, BOOL_AND(matches) AS matches_all, BOOL_OR(matches) AS matches_any
    FROM (
        SELECT CASE rule ->> 'field'
            WHEN 'origin_country' THEN LOWER(TRIM(p.origin_country)) = LOWER(TRIM(rule ->> 'value'))
            WHEN 'brand' THEN CASE rule ->> 'operator'
                WHEN 'contains' THEN STRPOS(LOWER(p.brand), LOWER(TRIM(rule ->> 'value'))) > 0
                ELSE LOWER(p.brand) = LOWER(TRIM(rule ->> 'value'))
            END
            WHEN 'tag' THEN EXISTS (
                SELECT 1 FROM UNNEST(p.tags) AS tag(value)
                WHERE CASE rule ->> 'operator'
                    WHEN 'contains' THEN STRPOS(LOWER(tag.value), LOWER(TRIM(rule ->> 'value'))) > 0
                    ELSE LOWER(tag.value) = LOWER(TRIM(rule ->> 'value'))
                END
            )
            WHEN 'min_aficionado_score' THEN CASE WHEN TRIM(rule ->> 'value') ~ '^[0-9]{1,3}$'
                THEN p.aficionado_score >= TRIM(rule ->> 'value')::int ELSE FALSE END
            WHEN 'max_price_chf_cents' THEN CASE WHEN TRIM(rule ->> 'value') ~ '^[0-9]{1,18}$'
                THEN sku.base_price_chf_cents <= TRIM(rule ->> 'value')::bigint ELSE FALSE END
            WHEN 'on_sale' THEN COALESCE(sku.compare_at_chf_cents > sku.base_price_chf_cents, FALSE) = (LOWER(TRIM(rule ->> 'value')) = 'true')
            WHEN 'is_featured' THEN p.is_featured = (LOWER(TRIM(rule ->> 'value')) = 'true')
            WHEN 'is_new_arrival' THEN p.is_new_arrival = (LOWER(TRIM(rule ->> 'value')) = 'true')
            ELSE FALSE
        END AS matches
        FROM JSONB_ARRAY_ELEMENTS(CASE WHEN JSONB_TYPEOF(c.rules_json) = 'array' THEN c.rules_json ELSE '[]'::jsonb END) AS rule
        WHERE TRIM(rule ->> 'value') <> ''
    ) rules
) matched
WHERE c.collection_type = 'automated'
  AND p.is_active AND p.status = 'active'
  AND matched.rule_count > 0
  AND CASE WHEN c.rule_match = 'any' THEN matched.matches_any ELSE matched.matches_all END;
DROP VIEW catalog_brand_origins;
DROP TABLE catalog_origin_names;
