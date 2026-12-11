-- +goose Up
ALTER TABLE catalog_brands ADD COLUMN origin text NOT NULL DEFAULT '',
    ADD COLUMN tags text[] NOT NULL DEFAULT '{}';

-- Preserve all non-collection entrances, their order, and intentionally empty menus.
-- +goose StatementBegin
CREATE FUNCTION remove_collection_entrances(doc jsonb) RETURNS jsonb LANGUAGE sql IMMUTABLE AS $$
    SELECT CASE WHEN jsonb_typeof(doc #> '{layout,header,navigation,items}') = 'array' THEN
      jsonb_set(doc, '{layout,header,navigation,items}', COALESCE((
        SELECT jsonb_agg(item ORDER BY position)
        FROM jsonb_array_elements(doc #> '{layout,header,navigation,items}') WITH ORDINALITY AS entries(item,position)
        WHERE item->>'kind' <> 'collection'
      ), '[]'::jsonb)) ELSE doc END
$$;
-- +goose StatementEnd
UPDATE storefront_layout_documents SET
    draft_json=remove_collection_entrances(draft_json),
    published_json=remove_collection_entrances(published_json), revision=revision+1
WHERE draft_json <> remove_collection_entrances(draft_json) OR published_json <> remove_collection_entrances(published_json);
DROP FUNCTION remove_collection_entrances(jsonb);

-- +goose Down
ALTER TABLE catalog_brands DROP COLUMN tags, DROP COLUMN origin;
