-- name: UpsertMediaAsset :one
INSERT INTO media_assets (
    object_key,
    content_type,
    size_bytes,
    width,
    height
) VALUES (
    @object_key,
    @content_type,
    @size_bytes,
    @width,
    @height
)
ON CONFLICT (object_key) DO UPDATE SET
    content_type = EXCLUDED.content_type,
    size_bytes = EXCLUDED.size_bytes,
    width = EXCLUDED.width,
    height = EXCLUDED.height
RETURNING id, object_key, content_type, size_bytes, width, height, created_at;

-- name: GetMediaAssetByKey :one
SELECT id, object_key, content_type, size_bytes, width, height, created_at
FROM media_assets
WHERE object_key = @object_key;
