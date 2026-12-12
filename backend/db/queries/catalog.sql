-- name: CountActiveSKUsByOrigin :many
SELECT o.origin_country, coalesce(o.labels ->> @locale::text, o.origin_country)::text AS label,
    count(*) AS sku_count
FROM products p
JOIN catalog_brand_origins o ON o.brand = p.brand
JOIN product_skus s ON s.product_id = p.id AND s.is_active
WHERE p.is_active AND p.status = 'active' AND o.origin_country <> ''
GROUP BY o.origin_country, label
HAVING bool_or(strpos(lower(o.search_terms),lower(@query::text)) > 0)
ORDER BY sku_count DESC, o.origin_country
LIMIT @row_limit::int;

-- name: SearchProducts :many
SELECT
    p.id,
    p.slug,
    p.brand,
    p.manufacturer,
    o.origin_country,
    p.vitola,
    p.length_mm,
    p.diameter_tenths_mm,
    p.ring_gauge,
    p.smoking_duration,
    p.aficionado_score,
    p.journal_score,
    p.rating_tenths,
    p.review_count,
    COALESCE(NULLIF(sku.image_key, ''), p.primary_image_key)::text AS primary_image_key,
    CASE WHEN sku.image_key <> '' AND sku.image_width > 0 THEN sku.image_width ELSE p.image_width END::int AS image_width,
    CASE WHEN sku.image_key <> '' AND sku.image_height > 0 THEN sku.image_height ELSE p.image_height END::int AS image_height,
    p.is_featured,
    (sku.listed_at BETWEEN now() - interval '168 hours' AND now())::boolean AS is_new_arrival,
    sku.listed_at,
    COALESCE(pt_req.title, pt_en.title, pt_zh.title, p.slug) AS title,
    COALESCE(pt_req.short_description, pt_en.short_description, pt_zh.short_description, '') AS short_description,
    coalesce(o.labels ->> @locale::text, o.origin_country)::text AS origin_label,
    sku.sku_code, sku.packaging_label_zh, sku.packaging_label_en,
    sku.id AS sku_id,
    sku.sticks_count,
    sku.base_price_hkd_minor,
    sku.compare_at_hkd_minor,
    sku.available_stock AS total_available_stock
FROM products p
JOIN catalog_brand_origins o ON o.brand = p.brand
JOIN catalog_brands b ON b.name = p.brand
LEFT JOIN product_translations pt_req
    ON pt_req.product_id = p.id AND pt_req.locale = @locale::text
LEFT JOIN product_translations pt_zh
    ON pt_zh.product_id = p.id AND pt_zh.locale = 'zh'
LEFT JOIN product_translations pt_en
    ON pt_en.product_id = p.id AND pt_en.locale = 'en'
INNER JOIN product_skus sku
    ON sku.product_id = p.id AND sku.is_active = TRUE
LEFT JOIN (
    SELECT item.sku_id, sum(item.total_units) AS units_sold
    FROM order_items AS item
    JOIN orders AS sale ON sale.id = item.order_id
    WHERE @sales_sort::boolean
      AND sale.status IN ('paid', 'processing', 'shipped', 'delivered')
    GROUP BY item.sku_id
) AS sales ON sales.sku_id = sku.id
WHERE p.is_active = TRUE
  AND p.status = 'active'
  AND (NOT @featured_only::boolean OR p.is_featured = TRUE)
  AND (NOT @new_only::boolean OR sku.listed_at BETWEEN now() - interval '168 hours' AND now())
  AND (NOT @on_sale_only::boolean OR sku.compare_at_hkd_minor > sku.base_price_hkd_minor)
  AND (@brand::text = '' OR LOWER(p.brand) = LOWER(@brand::text))
  AND (@vitola::text = '' OR LOWER(p.vitola) = LOWER(@vitola::text))
  AND NOT EXISTS (
      SELECT FROM regexp_split_to_table(lower(trim(@query::text)), '[[:space:]]+') AS words(term)
      WHERE strpos(lower(concat_ws(' ', sku.sku_code, p.slug, p.brand, b.name_zh, b.name_en,
          o.search_terms, array_to_string(b.tags, ' '), p.vitola,
          pt_req.title, pt_zh.title, pt_en.title,
          sku.packaging_label_zh, sku.packaging_label_en)), words.term) = 0
  )
ORDER BY CASE WHEN @sales_sort::boolean THEN COALESCE(sales.units_sold, 0) END DESC,
    CASE WHEN @sales_sort::boolean THEN p.review_count END DESC,
    CASE WHEN @sales_sort::boolean THEN p.rating_tenths END DESC,
    CASE WHEN @discount_sort::boolean THEN
    (sku.compare_at_hkd_minor - sku.base_price_hkd_minor)::numeric / NULLIF(sku.compare_at_hkd_minor,0)
    END DESC NULLS LAST,
    (lower(sku.sku_code) = lower(trim(@query::text))) DESC,
    p.is_featured DESC, p.id ASC, sku.id ASC;

-- name: GetProductBySlug :one
SELECT
    p.id,
    p.slug,
    p.brand,
    p.manufacturer,
    o.origin_country,
    p.vitola,
    p.length_mm,
    p.diameter_tenths_mm,
    p.ring_gauge,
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
    COALESCE(pt_req.title, pt_en.title, pt_zh.title, p.slug) AS title,
    COALESCE(pt_req.short_description, pt_en.short_description, pt_zh.short_description, '') AS short_description,
    COALESCE(pt_req.description, pt_en.description, pt_zh.description, '') AS description,
    coalesce(o.labels ->> @locale::text, o.origin_country)::text AS origin_label,
    COALESCE(pt_req.terroir_label, pt_en.terroir_label, pt_zh.terroir_label, '') AS terroir_label
FROM products p
JOIN catalog_brand_origins o ON o.brand = p.brand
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
    o.origin_country,
    p.vitola,
    p.length_mm,
    p.diameter_tenths_mm,
    p.ring_gauge,
    p.smoking_duration,
    p.aficionado_score,
    p.journal_score,
    p.rating_tenths,
    p.review_count,
    COALESCE(NULLIF(sku.image_key, ''), p.primary_image_key)::text AS primary_image_key,
    CASE WHEN sku.image_key <> '' AND sku.image_width > 0 THEN sku.image_width ELSE p.image_width END::int AS image_width,
    CASE WHEN sku.image_key <> '' AND sku.image_height > 0 THEN sku.image_height ELSE p.image_height END::int AS image_height,
    p.is_featured,
    (sku.listed_at BETWEEN now() - interval '168 hours' AND now())::boolean AS is_new_arrival,
    sku.listed_at,
    COALESCE(pt_req.title, pt_en.title, pt_zh.title, p.slug) AS title,
    COALESCE(pt_req.short_description, pt_en.short_description, pt_zh.short_description, '') AS short_description,
    coalesce(o.labels ->> @locale::text, o.origin_country)::text AS origin_label,
    sku.sku_code, sku.packaging_label_zh, sku.packaging_label_en,
    sku.id AS sku_id,
    sku.sticks_count,
    sku.base_price_hkd_minor,
    sku.compare_at_hkd_minor,
    sku.available_stock AS total_available_stock
FROM products p
JOIN catalog_brand_origins o ON o.brand = p.brand
LEFT JOIN product_translations pt_req
    ON pt_req.product_id = p.id AND pt_req.locale = @locale::text
LEFT JOIN product_translations pt_zh
    ON pt_zh.product_id = p.id AND pt_zh.locale = 'zh'
LEFT JOIN product_translations pt_en
    ON pt_en.product_id = p.id AND pt_en.locale = 'en'
INNER JOIN product_skus sku
    ON sku.product_id = p.id AND sku.is_active = TRUE
WHERE p.is_active = TRUE
  AND p.status = 'active'
  AND p.id <> @exclude_product_id::bigint
ORDER BY (p.brand = @brand::text) DESC, (o.origin_country = @origin_country::text) DESC, p.rating_tenths DESC, p.id ASC
LIMIT @row_limit::int;

-- name: GetListingSKU :one
SELECT id, sku_code, sticks_count, packaging_label_zh, packaging_label_en,
       base_price_hkd_minor, compare_at_hkd_minor, available_stock,
       image_key, gallery_image_keys, image_width, image_height
FROM product_skus
WHERE product_id = @product_id AND is_active;

-- name: GetSKUsByIDs :many
SELECT
    s.id,
    s.product_id,
    s.sku_code,
    s.sticks_count,
    s.packaging_label_zh,
    s.packaging_label_en,
    s.base_price_hkd_minor,
    s.compare_at_hkd_minor,
    s.cost_hkd_minor,
    s.available_stock,
    p.slug AS product_slug,
    COALESCE(NULLIF(s.image_key, ''), p.primary_image_key)::text AS primary_image_key,
    COALESCE(pt_req.title, pt_en.title, pt_zh.title, p.slug) AS product_title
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
    COALESCE(pt_req.title, pt_en.title, pt_zh.title, p.slug) AS product_title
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
