package store

import (
	"context"
	"errors"
	"net/http"

	"github.com/danielgtaylor/huma/v2"
	"github.com/jackc/pgx/v5"

	"github.com/king-cigar/backend/internal/sqlcgen"
)

// PageKey identifies one localized storefront information page.
type PageKey struct {
	Slug   string `path:"slug" minLength:"2" maxLength:"80" pattern:"^[a-z0-9]+(-[a-z0-9]+)*$"`
	Locale string `path:"locale" enum:"zh,en,ja,ko,fr,de"`
}

// PageContent is the published plain-text content of a storefront information page.
type PageContent struct {
	Title    string `json:"title" minLength:"1" maxLength:"160"`
	Subtitle string `json:"subtitle" maxLength:"300"`
	Content  string `json:"content" minLength:"1" maxLength:"20000"`
}

// PageResponse wraps published page content.
type PageResponse struct {
	Body PageContent
}

func (h *Handler) registerPages(api huma.API) {
	huma.Register(api, huma.Operation{
		OperationID: "get-storefront-page", Method: http.MethodGet, Path: "/v1/store/pages/{locale}/{slug}",
		Summary: "Read a published storefront page override", Tags: []string{"Store"},
	}, h.getPage)
}

func (h *Handler) getPage(ctx context.Context, in *PageKey) (*PageResponse, error) {
	if h.svc.repo == nil {
		return nil, huma.Error404NotFound("storefront page override not found")
	}
	row, err := h.svc.repo.GetStorefrontPageOverride(ctx, sqlcgen.GetStorefrontPageOverrideParams{
		Slug: in.Slug, Locale: in.Locale,
	})
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, huma.Error404NotFound("storefront page override not found")
	}
	if err != nil {
		return nil, huma.Error500InternalServerError("failed to read storefront page")
	}
	return &PageResponse{Body: PageContent{Title: row.Title, Subtitle: row.Subtitle, Content: row.Content}}, nil
}
