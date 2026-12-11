-- +goose Up
-- +goose StatementBegin
CREATE TABLE storefront_layout_documents (
    document_key TEXT PRIMARY KEY,
    revision BIGINT NOT NULL DEFAULT 1,
    draft_json JSONB NOT NULL,
    published_json JSONB NOT NULL,
    draft_updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    published_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT storefront_layout_documents_home_only CHECK (document_key = 'home'),
    CONSTRAINT storefront_layout_documents_revision_positive CHECK (revision > 0)
);
-- +goose StatementEnd

-- +goose Down
-- +goose StatementBegin
DROP TABLE IF EXISTS storefront_layout_documents;
-- +goose StatementEnd
