-- +goose Up
CREATE TABLE storefront_page_overrides (
    slug TEXT NOT NULL,
    locale TEXT NOT NULL,
    title TEXT NOT NULL CHECK (length(title) > 0),
    subtitle TEXT NOT NULL,
    content TEXT NOT NULL CHECK (length(content) > 0),
    PRIMARY KEY (slug, locale)
);

-- +goose Down
DROP TABLE storefront_page_overrides;
