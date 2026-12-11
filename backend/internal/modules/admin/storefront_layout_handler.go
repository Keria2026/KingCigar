package admin

import (
	"context"
	"net/http"

	"github.com/danielgtaylor/huma/v2"
)

// HomepageWorkspaceResponse wraps the editable and public homepage revisions.
type HomepageWorkspaceResponse struct {
	Body HomepageWorkspace
}

// SaveHomepageLayoutHTTPInput binds a draft save or publish request.
type SaveHomepageLayoutHTTPInput struct {
	Body SaveHomepageLayoutInput
}

// ResetHomepageLayoutHTTPInput binds a draft reset request.
type ResetHomepageLayoutHTTPInput struct {
	Body ResetHomepageLayoutInput
}

func (h *Handler) registerHomepageLayout(api huma.API) {
	huma.Register(api, huma.Operation{
		OperationID: "get-admin-homepage-layout", Method: http.MethodGet, Path: "/v1/admin/storefront/homepage",
		Summary: "Get draft and published homepage visual layouts", Tags: []string{"Admin Storefront"},
	}, h.getHomepageLayout)
	huma.Register(api, huma.Operation{
		OperationID: "save-admin-homepage-layout", Method: http.MethodPut, Path: "/v1/admin/storefront/homepage",
		Summary: "Save a homepage visual-layout draft", Tags: []string{"Admin Storefront"},
	}, h.saveHomepageLayout)
	huma.Register(api, huma.Operation{
		OperationID: "publish-admin-homepage-layout", Method: http.MethodPost, Path: "/v1/admin/storefront/homepage/publish",
		Summary: "Publish a homepage visual-layout draft", Tags: []string{"Admin Storefront"},
	}, h.publishHomepageLayout)
	huma.Register(api, huma.Operation{
		OperationID: "reset-admin-homepage-layout", Method: http.MethodPost, Path: "/v1/admin/storefront/homepage/reset",
		Summary: "Discard homepage draft changes", Tags: []string{"Admin Storefront"},
	}, h.resetHomepageLayout)
}

func (h *Handler) getHomepageLayout(ctx context.Context, _ *struct{}) (*HomepageWorkspaceResponse, error) {
	workspace, err := h.svc.GetHomepageWorkspace(ctx)
	if err != nil {
		return nil, h.mapMutationError(ctx, "get homepage layout failed", err)
	}
	return &HomepageWorkspaceResponse{Body: workspace}, nil
}

func (h *Handler) saveHomepageLayout(ctx context.Context, in *SaveHomepageLayoutHTTPInput) (*HomepageWorkspaceResponse, error) {
	workspace, err := h.svc.SaveHomepageDraft(ctx, in.Body)
	if err != nil {
		return nil, h.mapMutationError(ctx, "save homepage layout failed", err)
	}
	return &HomepageWorkspaceResponse{Body: workspace}, nil
}

func (h *Handler) publishHomepageLayout(ctx context.Context, in *SaveHomepageLayoutHTTPInput) (*HomepageWorkspaceResponse, error) {
	workspace, err := h.svc.PublishHomepage(ctx, in.Body)
	if err != nil {
		return nil, h.mapMutationError(ctx, "publish homepage layout failed", err)
	}
	return &HomepageWorkspaceResponse{Body: workspace}, nil
}

func (h *Handler) resetHomepageLayout(ctx context.Context, in *ResetHomepageLayoutHTTPInput) (*HomepageWorkspaceResponse, error) {
	workspace, err := h.svc.ResetHomepageDraft(ctx, in.Body)
	if err != nil {
		return nil, h.mapMutationError(ctx, "reset homepage layout failed", err)
	}
	return &HomepageWorkspaceResponse{Body: workspace}, nil
}
