-- name: ListCollectionsWithCount :many
SELECT
    c.id,
    c.slug,
    COALESCE(ct_req.title, ct_zh.title, ct_en.title, c.slug) AS title,
    COALESCE(ct_req.description, ct_zh.description, ct_en.description, '') AS description,
    COUNT(p.id)::bigint AS product_count
FROM collections c
LEFT JOIN collection_translations ct_req
    ON ct_req.collection_id = c.id AND ct_req.locale = @locale::text
LEFT JOIN collection_translations ct_zh
    ON ct_zh.collection_id = c.id AND ct_zh.locale = 'zh'
LEFT JOIN collection_translations ct_en
    ON ct_en.collection_id = c.id AND ct_en.locale = 'en'
LEFT JOIN collection_membership cp ON cp.collection_id = c.id
LEFT JOIN products p ON p.id = cp.product_id AND p.is_active = TRUE AND p.status = 'active'
WHERE c.is_active = TRUE
GROUP BY c.id, c.slug, c.sort_order, ct_req.title, ct_zh.title, ct_en.title, ct_req.description, ct_zh.description, ct_en.description
ORDER BY c.sort_order ASC, c.id ASC;

-- name: GetCollectionBySlug :one
SELECT
    c.id,
    c.slug,
    COALESCE(ct_req.title, ct_zh.title, ct_en.title, c.slug) AS title,
    COALESCE(ct_req.description, ct_zh.description, ct_en.description, '') AS description
FROM collections c
LEFT JOIN collection_translations ct_req
    ON ct_req.collection_id = c.id AND ct_req.locale = @locale::text
LEFT JOIN collection_translations ct_zh
    ON ct_zh.collection_id = c.id AND ct_zh.locale = 'zh'
LEFT JOIN collection_translations ct_en
    ON ct_en.collection_id = c.id AND ct_en.locale = 'en'
WHERE c.slug = @slug::text AND c.is_active = TRUE;

-- name: ListCollectionProducts :many
SELECT
    p.id,
    p.slug,
    p.brand,
    p.manufacturer,
    p.origin_country,
    p.vitola,
    p.length_mm,
    p.diameter_tenths_mm,
    p.ring_gauge,
    p.strength_level,
    p.smoking_duration,
    p.aficionado_score,
    p.journal_score,
    p.rating_tenths,
    p.review_count,
    COALESCE(NULLIF(sku.image_key, ''), p.primary_image_key)::text AS primary_image_key,
    CASE WHEN sku.image_key <> '' AND sku.image_width > 0 THEN sku.image_width ELSE p.image_width END::int AS image_width,
    CASE WHEN sku.image_key <> '' AND sku.image_height > 0 THEN sku.image_height ELSE p.image_height END::int AS image_height,
    p.is_featured,
    p.is_new_arrival,
    p.created_at,
    cp.position,
    COALESCE(pt_req.title, pt_zh.title, pt_en.title, p.slug) AS title,
    COALESCE(pt_req.short_description, pt_zh.short_description, pt_en.short_description, '') AS short_description,
    COALESCE(pt_req.origin_label, pt_zh.origin_label, pt_en.origin_label, '') AS origin_label,
    sku.id AS default_sku_id,
    sku.sticks_count,
    sku.base_price_chf_cents,
    sku.compare_at_chf_cents,
    COALESCE((
        SELECT SUM(s2.available_stock)
        FROM product_skus s2
        WHERE s2.product_id = p.id AND s2.is_active = TRUE
    ), 0)::int AS total_available_stock
FROM collection_membership cp
INNER JOIN collections c ON c.id = cp.collection_id AND c.is_active = TRUE
INNER JOIN products p ON p.id = cp.product_id AND p.is_active = TRUE AND p.status = 'active'
LEFT JOIN product_translations pt_req
    ON pt_req.product_id = p.id AND pt_req.locale = @locale::text
LEFT JOIN product_translations pt_zh
    ON pt_zh.product_id = p.id AND pt_zh.locale = 'zh'
LEFT JOIN product_translations pt_en
    ON pt_en.product_id = p.id AND pt_en.locale = 'en'
INNER JOIN product_skus sku
    ON sku.product_id = p.id AND sku.is_default = TRUE AND sku.is_active = TRUE
WHERE c.slug = @collection_slug::text
ORDER BY cp.position ASC, p.id ASC;

-- name: SearchProducts :many
SELECT
    p.id,
    p.slug,
    p.brand,
    p.manufacturer,
    p.origin_country,
    p.vitola,
    p.length_mm,
    p.diameter_tenths_mm,
    p.ring_gauge,
    p.strength_level,
    p.smoking_duration,
    p.aficionado_score,
    p.journal_score,
    p.rating_tenths,
    p.review_count,
    COALESCE(NULLIF(sku.image_key, ''), p.primary_image_key)::text AS primary_image_key,
    CASE WHEN sku.image_key <> '' AND sku.image_width > 0 THEN sku.image_width ELSE p.image_width END::int AS image_width,
    CASE WHEN sku.image_key <> '' AND sku.image_height > 0 THEN sku.image_height ELSE p.image_height END::int AS image_height,
    p.is_featured,
    p.is_new_arrival,
    p.created_at,
    COALESCE(pt_req.title, pt_zh.title, pt_en.title, p.slug) AS title,
    COALESCE(pt_req.short_description, pt_zh.short_description, pt_en.short_description, '') AS short_description,
    COALESCE(pt_req.origin_label, pt_zh.origin_label, pt_en.origin_label, '') AS origin_label,
    sku.id AS default_sku_id,
    sku.sticks_count,
    sku.base_price_chf_cents,
    sku.compare_at_chf_cents,
    COALESCE((
        SELECT SUM(s2.available_stock)
        FROM product_skus s2
        WHERE s2.product_id = p.id AND s2.is_active = TRUE
    ), 0)::int AS total_available_stock
FROM products p
LEFT JOIN product_translations pt_req
    ON pt_req.product_id = p.id AND pt_req.locale = @locale::text
LEFT JOIN product_translations pt_zh
    ON pt_zh.product_id = p.id AND pt_zh.locale = 'zh'
LEFT JOIN product_translations pt_en
    ON pt_en.product_id = p.id AND pt_en.locale = 'en'
INNER JOIN product_skus sku
    ON sku.product_id = p.id AND sku.is_default = TRUE AND sku.is_active = TRUE
WHERE p.is_active = TRUE
  AND p.status = 'active'
  AND (NOT @featured_only::boolean OR p.is_featured = TRUE)
  AND (NOT @new_only::boolean OR p.is_new_arrival = TRUE)
  AND (NOT @on_sale_only::boolean OR sku.compare_at_chf_cents > sku.base_price_chf_cents)
  AND (@brand::text = '' OR LOWER(p.brand) = LOWER(@brand::text))
  AND (@origin_country::text = '' OR UPPER(p.origin_country) = UPPER(@origin_country::text))
  AND (@vitola::text = '' OR LOWER(p.vitola) = LOWER(@vitola::text))
  AND (@strength::smallint = 0 OR p.strength_level = @strength::smallint)
  AND (
      @query::text = ''
      OR COALESCE(pt_req.title, pt_zh.title, pt_en.title, p.slug) ILIKE '%' || @query::text || '%'
      OR COALESCE(pt_en.title, '') ILIKE '%' || @query::text || '%'
      OR p.brand ILIKE '%' || @query::text || '%'
      OR p.vitola ILIKE '%' || @query::text || '%'
      OR p.slug ILIKE '%' || @query::text || '%'
  )
ORDER BY p.is_featured DESC, p.id ASC;

-- name: GetProductBySlug :one
SELECT
    p.id,
    p.slug,
    p.brand,
    p.manufacturer,
    p.origin_country,
    p.vitola,
    p.length_mm,
    p.diameter_tenths_mm,
    p.ring_gauge,
    p.strength_level,
    p.smoking_duration,
    p.wrapper_origin,
    p.binder_origin,
    p.filler_origin,
    p.aficionado_score,
    p.journal_score,
    p.rating_tenths,
    p.review_count,
    p.primary_image_key,
    p.gallery_image_keys,
    p.image_width,
    p.image_height,
    p.is_featured,
    p.is_new_arrival,
    p.created_at,
    COALESCE(pt_req.title, pt_zh.title, pt_en.title, p.slug) AS title,
    COALESCE(pt_req.short_description, pt_zh.short_description, pt_en.short_description, '') AS short_description,
    COALESCE(pt_req.description, pt_zh.description, pt_en.description, '') AS description,
    COALESCE(pt_req.origin_label, pt_zh.origin_label, pt_en.origin_label, '') AS origin_label,
    COALESCE(pt_req.terroir_label, pt_zh.terroir_label, pt_en.terroir_label, '') AS terroir_label
FROM products p
LEFT JOIN product_translations pt_req
    ON pt_req.product_id = p.id AND pt_req.locale = @locale::text
LEFT JOIN product_translations pt_zh
    ON pt_zh.product_id = p.id AND pt_zh.locale = 'zh'
LEFT JOIN product_translations pt_en
    ON pt_en.product_id = p.id AND pt_en.locale = 'en'
WHERE p.slug = @slug::text AND p.is_active = TRUE AND p.status = 'active';

-- name: ListRelatedProducts :many
SELECT
    p.id,
    p.slug,
    p.brand,
    p.manufacturer,
    p.origin_country,
    p.vitola,
    p.length_mm,
    p.diameter_tenths_mm,
    p.ring_gauge,
    p.strength_level,
    p.smoking_duration,
    p.aficionado_score,
    p.journal_score,
    p.rating_tenths,
    p.review_count,
    COALESCE(NULLIF(sku.image_key, ''), p.primary_image_key)::text AS primary_image_key,
    CASE WHEN sku.image_key <> '' AND sku.image_width > 0 THEN sku.image_width ELSE p.image_width END::int AS image_width,
    CASE WHEN sku.image_key <> '' AND sku.image_height > 0 THEN sku.image_height ELSE p.image_height END::int AS image_height,
    p.is_featured,
    p.is_new_arrival,
    p.created_at,
    COALESCE(pt_req.title, pt_zh.title, pt_en.title, p.slug) AS title,
    COALESCE(pt_req.short_description, pt_zh.short_description, pt_en.short_description, '') AS short_description,
    COALESCE(pt_req.origin_label, pt_zh.origin_label, pt_en.origin_label, '') AS origin_label,
    sku.id AS default_sku_id,
    sku.sticks_count,
    sku.base_price_chf_cents,
    sku.compare_at_chf_cents,
    COALESCE((
        SELECT SUM(s2.available_stock)
        FROM product_skus s2
        WHERE s2.product_id = p.id AND s2.is_active = TRUE
    ), 0)::int AS total_available_stock
FROM products p
LEFT JOIN product_translations pt_req
    ON pt_req.product_id = p.id AND pt_req.locale = @locale::text
LEFT JOIN product_translations pt_zh
    ON pt_zh.product_id = p.id AND pt_zh.locale = 'zh'
LEFT JOIN product_translations pt_en
    ON pt_en.product_id = p.id AND pt_en.locale = 'en'
INNER JOIN product_skus sku
    ON sku.product_id = p.id AND sku.is_default = TRUE AND sku.is_active = TRUE
WHERE p.is_active = TRUE
  AND p.status = 'active'
  AND p.id <> @exclude_product_id::bigint
ORDER BY (p.brand = @brand::text) DESC, (p.origin_country = @origin_country::text) DESC, p.rating_tenths DESC, p.id ASC
LIMIT @row_limit::int;

-- name: ListProductSKUsByProductID :many
SELECT
    id,
    product_id,
    sku_code,
    packaging_code,
    sticks_count,
    packaging_label_zh,
    packaging_label_en,
    packaging_label_fr,
    packaging_label_de,
    base_price_chf_cents,
    compare_at_chf_cents,
    available_stock,
    image_key,
    gallery_image_keys,
    image_width,
    image_height,
    is_default
FROM product_skus
WHERE product_id = @product_id AND is_active = TRUE
ORDER BY is_default DESC, sticks_count DESC, id ASC;

-- name: GetSKUsByIDs :many
SELECT
    s.id,
    s.product_id,
    s.sku_code,
    s.packaging_code,
    s.sticks_count,
    s.packaging_label_zh,
    s.packaging_label_en,
    s.packaging_label_fr,
    s.packaging_label_de,
    s.base_price_chf_cents,
    s.compare_at_chf_cents,
    s.cost_chf_cents,
    s.available_stock,
    p.slug AS product_slug,
    COALESCE(NULLIF(s.image_key, ''), p.primary_image_key)::text AS primary_image_key,
    COALESCE(pt_req.title, pt_zh.title, pt_en.title, p.slug) AS product_title
FROM product_skus s
INNER JOIN products p ON p.id = s.product_id AND p.is_active = TRUE AND p.status = 'active'
LEFT JOIN product_translations pt_req
    ON pt_req.product_id = p.id AND pt_req.locale = @locale::text
LEFT JOIN product_translations pt_zh
    ON pt_zh.product_id = p.id AND pt_zh.locale = 'zh'
LEFT JOIN product_translations pt_en
    ON pt_en.product_id = p.id AND pt_en.locale = 'en'
WHERE s.id = ANY(@sku_ids::bigint[]) AND s.is_active = TRUE;

-- name: ListProductReviewsByProductID :many
SELECT
    id,
    product_id,
    author_masked,
    rating,
    headline,
    body,
    is_verified,
    created_at
FROM product_reviews
WHERE product_id = @product_id
ORDER BY created_at DESC, id DESC;

-- name: ListRecentVerifiedReviews :many
SELECT
    r.id,
    r.product_id,
    r.author_masked,
    r.rating,
    r.headline,
    r.body,
    r.is_verified,
    r.created_at,
    p.slug AS product_slug,
    p.primary_image_key AS product_image_key,
    COALESCE(pt_req.title, pt_zh.title, pt_en.title, p.slug) AS product_title
FROM product_reviews r
INNER JOIN products p ON p.id = r.product_id AND p.is_active = TRUE
LEFT JOIN product_translations pt_req
    ON pt_req.product_id = p.id AND pt_req.locale = @locale::text
LEFT JOIN product_translations pt_zh
    ON pt_zh.product_id = p.id AND pt_zh.locale = 'zh'
LEFT JOIN product_translations pt_en
    ON pt_en.product_id = p.id AND pt_en.locale = 'en'
ORDER BY r.created_at DESC, r.id DESC
LIMIT @row_limit::int;
