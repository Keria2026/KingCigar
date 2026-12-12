-- +goose Up
-- Preserve retired fields for offline recovery only. No application reads this snapshot.
CREATE TABLE retirement_archive_28 (source text NOT NULL, record jsonb NOT NULL);
INSERT INTO retirement_archive_28
SELECT 'store_theme_settings', to_jsonb(t) FROM store_theme_settings t
UNION ALL SELECT 'admin_roles', to_jsonb(r) FROM admin_roles r WHERE permissions && ARRAY['products:read','products:write']
UNION ALL SELECT 'agents', jsonb_build_object('id',id,'override_commission_bps',override_commission_bps) FROM agents
UNION ALL SELECT 'agent_commissions', jsonb_build_object('id',id,'commission_type',commission_type) FROM agent_commissions WHERE commission_type='tier2_override'
UNION ALL SELECT 'marketing_campaigns', to_jsonb(t) FROM marketing_campaigns t
UNION ALL SELECT 'order_campaigns', to_jsonb(t) FROM order_campaigns t
UNION ALL SELECT 'collections', to_jsonb(t) FROM collections t
UNION ALL SELECT 'collection_products', to_jsonb(t) FROM collection_products t
UNION ALL SELECT 'collection_translations', to_jsonb(t) FROM collection_translations t
UNION ALL SELECT 'products', jsonb_build_object('id',id,'origin_country',origin_country,'strength_level',strength_level) FROM products
UNION ALL SELECT 'product_translations', jsonb_build_object('product_id',product_id,'locale',locale,'origin_label',origin_label) FROM product_translations
UNION ALL SELECT 'product_skus', jsonb_build_object('id',id,'spec_attributes',spec_attributes,'barcode',barcode,'weight_grams',weight_grams,
    'packaging_code',packaging_code,'packaging_label_fr',packaging_label_fr,'packaging_label_de',packaging_label_de,'is_default',is_default)
FROM product_skus;

-- Existing drafts and published layouts are authoritative. Only import a customized
-- theme when the store has never saved a homepage document.
WITH imported AS (
    SELECT jsonb_build_object(
        'theme', jsonb_build_object('theme_preset',theme_preset,'accent_gold_hex',accent_gold_hex,
            'topbar_zh',topbar_zh,'topbar_en',topbar_en,'hero_headline_override',hero_headline_override),
        'layout',jsonb_build_object(
            'version',1,
            'header','{"show_topbar":true,"show_account":true,"show_order_tracking":true,"show_language":true,"show_search":true,"show_wishlist":true}'::jsonb,
            'sections',jsonb_build_array(
                '{"id":"banner","kind":"hero","enabled":true,"slides":[{"id":"sangre-de-toro","enabled":true},{"id":"swiss-vault","enabled":true},{"id":"habanos-intertabak","enabled":true}]}'::jsonb,
                jsonb_build_object('id','quick-strip','kind','quick_strip','enabled',show_quick_strip),
                jsonb_build_object('id','editorial','kind','editorial','enabled',show_editorial),
                '{"id":"new-products","kind":"new_products","enabled":true}'::jsonb,
                '{"id":"promotions","kind":"promotions","enabled":true}'::jsonb,
                '{"id":"categories","kind":"categories","enabled":true}'::jsonb,
                '{"id":"value-pillars","kind":"value_pillars","enabled":true}'::jsonb,
                jsonb_build_object('id','reviews','kind','reviews','enabled',show_reviews),
                jsonb_build_object('id','journal','kind','journal','enabled',show_journal)),
            'footer','{"show_partners":true,"show_policies":true,"show_contact":true,"show_payments":true}'::jsonb)
    ) AS doc
    FROM store_theme_settings WHERE theme_preset <> 'classic_navy_gold' OR accent_gold_hex <> '#dcba83'
        OR topbar_zh <> '自 2005 年起传承瑞士雪茄世家 · 保税直邮中国'
        OR topbar_en <> 'Swiss Cigar Heritage Since 2005 · Bonded Dispatch to China'
        OR hero_headline_override <> '' OR NOT (show_quick_strip AND show_editorial AND show_reviews AND show_journal)
)
INSERT INTO storefront_layout_documents(document_key,draft_json,published_json)
SELECT 'home',doc,doc FROM imported ON CONFLICT DO NOTHING;

UPDATE storefront_layout_documents SET
    draft_json=jsonb_set(draft_json,'{theme}',(draft_json->'theme') - ARRAY['show_quick_strip','show_editorial','show_reviews','show_journal']),
    published_json=jsonb_set(published_json,'{theme}',(published_json->'theme') - ARRAY['show_quick_strip','show_editorial','show_reviews','show_journal']);
DROP TABLE store_theme_settings;

-- The former read permission already granted SKU access. Never promote a product
-- editor to SKU writer (that also grants cost and stock changes).
UPDATE admin_roles r SET permissions=ARRAY(
    SELECT DISTINCT CASE WHEN p='products:read' THEN 'skus:read' ELSE p END
    FROM unnest(r.permissions) AS p WHERE p <> 'products:write' ORDER BY 1
), updated_at=now() WHERE permissions && ARRAY['products:read','products:write'];

-- A duplicate beneficiary/order would violate the unique key and abort this
-- entire migration. Never discard a monetary entry or alter its amount.
UPDATE agent_commissions SET commission_type='upstream_difference' WHERE commission_type='tier2_override';
ALTER TABLE agent_commissions DROP CONSTRAINT agent_commissions_commission_type_check,
    ADD CHECK (commission_type IN ('direct','upstream_difference'));
ALTER TABLE agents DROP COLUMN override_commission_bps;

DROP TRIGGER products_register_brand ON products;
DROP FUNCTION register_listing_brand();
DROP FUNCTION copy_sku_listing(bigint,text);
DROP VIEW collection_membership;
DROP TABLE collection_products, collection_translations, collections;
DROP TABLE order_campaigns, marketing_campaigns;
ALTER TABLE product_skus DROP COLUMN spec_attributes, DROP COLUMN barcode, DROP COLUMN packaging_code, DROP COLUMN weight_grams,
    DROP COLUMN packaging_label_fr, DROP COLUMN packaging_label_de, DROP COLUMN is_default;
ALTER TABLE products DROP COLUMN origin_country, DROP COLUMN strength_level;
CREATE INDEX products_active_brand_idx ON products(brand) WHERE is_active;
ALTER TABLE product_translations DROP COLUMN origin_label;

-- +goose Down
-- +goose StatementBegin
DO $$ BEGIN
    RAISE EXCEPTION 'Migration 28 retires catalog contracts. Restore the pre-upgrade snapshot to roll back.';
END $$;
-- +goose StatementEnd
