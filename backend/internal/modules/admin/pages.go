package admin

import (
	"context"
	"errors"
	"net/http"
	"strings"

	"github.com/danielgtaylor/huma/v2"
	"github.com/jackc/pgx/v5"

	"github.com/king-cigar/backend/internal/modules/store"
	"github.com/king-cigar/backend/internal/sqlcgen"
)

// SavePageInput identifies the localized page and its publishable text.
type SavePageInput struct {
	store.PageKey
	Body store.PageContent
}

// PageResponse reports whether a storefront page has an admin override and its content.
type PageResponse struct {
	Body struct {
		Overridden bool               `json:"overridden" doc:"True when an admin override replaces the built-in copy"`
		Page       *store.PageContent `json:"page,omitempty" doc:"Published override copy when overridden is true"`
	}
}

func (h *Handler) registerPages(api huma.API) {
	huma.Register(api, huma.Operation{
		OperationID: "get-admin-storefront-page", Method: http.MethodGet, Path: "/v1/admin/storefront/pages/{locale}/{slug}",
		Summary: "Inspect a storefront information page override", Tags: []string{"Admin Storefront"},
	}, h.getPage)
	huma.Register(api, huma.Operation{
		OperationID: "save-storefront-page", Method: http.MethodPut, Path: "/v1/admin/storefront/pages/{locale}/{slug}",
		Summary: "Publish a storefront information page", Tags: []string{"Admin Storefront"}, DefaultStatus: http.StatusNoContent,
	}, h.savePage)
	huma.Register(api, huma.Operation{
		OperationID: "reset-storefront-page", Method: http.MethodDelete, Path: "/v1/admin/storefront/pages/{locale}/{slug}",
		Summary: "Restore the original storefront information page", Tags: []string{"Admin Storefront"}, DefaultStatus: http.StatusNoContent,
	}, h.resetPage)
}

func (h *Handler) getPage(ctx context.Context, in *store.PageKey) (*PageResponse, error) {
	res := &PageResponse{}
	if h.svc.pool == nil {
		return res, nil
	}
	row, err := sqlcgen.New(h.svc.pool).GetStorefrontPageOverride(ctx, sqlcgen.GetStorefrontPageOverrideParams{
		Slug: in.Slug, Locale: in.Locale,
	})
	if errors.Is(err, pgx.ErrNoRows) {
		return res, nil
	}
	if err != nil {
		return nil, h.mapMutationError(ctx, "read storefront page", err)
	}
	res.Body.Overridden = true
	res.Body.Page = &store.PageContent{Title: row.Title, Subtitle: row.Subtitle, Content: row.Content}
	return res, nil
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
