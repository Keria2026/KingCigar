-- +goose Up
CREATE VIEW collection_membership AS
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

-- +goose Down
DROP VIEW collection_membership;
