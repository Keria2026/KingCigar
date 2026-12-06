package admin

import (
	"context"
	"net/http"
	"strings"

	"github.com/danielgtaylor/huma/v2"

	"github.com/king-cigar/backend/internal/modules/store"
	"github.com/king-cigar/backend/internal/sqlcgen"
)

// SavePageInput identifies the localized page and its publishable text.
type SavePageInput struct {
	store.PageKey
	Body store.PageContent
}

func (h *Handler) registerPages(api huma.API) {
	huma.Register(api, huma.Operation{
		OperationID: "save-storefront-page", Method: http.MethodPut, Path: "/v1/admin/storefront/pages/{locale}/{slug}",
		Summary: "Publish a storefront information page", Tags: []string{"Admin Storefront"}, DefaultStatus: http.StatusNoContent,
	}, h.savePage)
	huma.Register(api, huma.Operation{
		OperationID: "reset-storefront-page", Method: http.MethodDelete, Path: "/v1/admin/storefront/pages/{locale}/{slug}",
		Summary: "Restore the original storefront information page", Tags: []string{"Admin Storefront"}, DefaultStatus: http.StatusNoContent,
	}, h.resetPage)
}

func (h *Handler) savePage(ctx context.Context, in *SavePageInput) (*struct{}, error) {
	if h.svc.pool == nil {
		return nil, h.mapMutationError(ctx, "storefront page unavailable", ErrNotFound)
	}
	title, content := strings.TrimSpace(in.Body.Title), strings.TrimSpace(in.Body.Content)
	if title == "" || content == "" {
		return nil, huma.Error422UnprocessableEntity("page title and content are required")
	}
	err := sqlcgen.New(h.svc.pool).SaveStorefrontPageOverride(ctx, sqlcgen.SaveStorefrontPageOverrideParams{
		Slug: in.Slug, Locale: in.Locale, Title: title, Subtitle: strings.TrimSpace(in.Body.Subtitle), Content: content,
	})
	if err != nil {
		return nil, h.mapMutationError(ctx, "save storefront page", err)
	}
	return nil, nil
}

func (h *Handler) resetPage(ctx context.Context, in *store.PageKey) (*struct{}, error) {
	if h.svc.pool == nil {
		return nil, h.mapMutationError(ctx, "storefront page unavailable", ErrNotFound)
	}
	err := sqlcgen.New(h.svc.pool).RemoveStorefrontPageOverride(ctx, sqlcgen.RemoveStorefrontPageOverrideParams{
		Slug: in.Slug, Locale: in.Locale,
	})
	if err != nil {
		return nil, h.mapMutationError(ctx, "reset storefront page", err)
	}
	return nil, nil
}
