-- name: GetStorefrontLayoutDocument :one
SELECT *
FROM storefront_layout_documents
WHERE document_key = 'home';

-- name: InsertStorefrontLayoutDocument :one
INSERT INTO storefront_layout_documents (document_key, draft_json, published_json)
VALUES ('home', @draft_json::jsonb, @published_json::jsonb)
RETURNING *;

-- name: UpdateStorefrontLayoutDraft :one
UPDATE storefront_layout_documents
SET draft_json = @draft_json::jsonb,
    revision = revision + 1,
    draft_updated_at = NOW()
WHERE document_key = 'home' AND revision = @expected_revision::bigint
RETURNING *;

-- name: PublishStorefrontLayoutDocument :one
UPDATE storefront_layout_documents
SET draft_json = @draft_json::jsonb,
    published_json = @published_json::jsonb,
    revision = revision + 1,
    draft_updated_at = NOW(),
    published_at = NOW()
WHERE document_key = 'home' AND revision = @expected_revision::bigint
RETURNING *;

-- name: ResetStorefrontLayoutDraft :one
UPDATE storefront_layout_documents
SET draft_json = published_json,
    revision = revision + 1,
    draft_updated_at = NOW()
WHERE document_key = 'home' AND revision = @expected_revision::bigint
RETURNING *;

-- name: GetPublishedStorefrontLayout :one
SELECT published_json FROM storefront_layout_documents WHERE document_key = 'home';
