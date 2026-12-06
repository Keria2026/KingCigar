package media

import (
	"context"
	"errors"
	"log/slog"
	"net/http"

	"github.com/danielgtaylor/huma/v2"
)

// PresignHTTPInput wraps PresignInput for Huma JSON body binding.
type PresignHTTPInput struct {
	Body PresignInput
}

// PresignResponse wraps PresignResult for OpenAPI 3.1 export.
type PresignResponse struct {
	Body PresignResult
}

// CompleteHTTPInput wraps CompleteInput for Huma JSON body binding.
type CompleteHTTPInput struct {
	Body CompleteInput
}

// AssetResponse wraps verified Asset metadata after upload completion.
type AssetResponse struct {
	Body Asset
}

// Handler mounts media upload Huma endpoints.
type Handler struct {
	svc *Service
	log *slog.Logger
}

// NewHandler constructs a media upload Handler.
func NewHandler(svc *Service, log *slog.Logger) *Handler {
	return &Handler{
		svc: svc,
		log: log,
	}
}

// Register mounts admin media presign and completion endpoints on api.
func (h *Handler) Register(api huma.API) {
	huma.Register(api, huma.Operation{
		OperationID: "presign-admin-media-upload",
		Method:      http.MethodPost,
		Path:        "/v1/admin/media/presign",
		Summary:     "Create presigned S3/R2 PUT upload URL",
		Description: "Validates MIME whitelist and max size, then generates a short-lived direct PUT URL to object storage.",
		Tags:        []string{"Admin", "Media"},
	}, h.presignUpload)

	huma.Register(api, huma.Operation{
		OperationID:   "complete-admin-media-upload",
		Method:        http.MethodPost,
		Path:          "/v1/admin/media/complete",
		DefaultStatus: http.StatusCreated,
		Summary:       "Verify uploaded media object and register asset metadata",
		Description:   "Verifies uploaded object via S3 HeadObject and persists relative object_key and intrinsic dimensions.",
		Tags:          []string{"Admin", "Media"},
	}, h.completeUpload)
}

func (h *Handler) presignUpload(ctx context.Context, in *PresignHTTPInput) (*PresignResponse, error) {
	res, err := h.svc.PresignUpload(ctx, in.Body)
	if err != nil {
		return nil, h.mapError(ctx, "presign media upload failed", err)
	}
	return &PresignResponse{Body: res}, nil
}

func (h *Handler) completeUpload(ctx context.Context, in *CompleteHTTPInput) (*AssetResponse, error) {
	asset, err := h.svc.CompleteUpload(ctx, in.Body)
	if err != nil {
		return nil, h.mapError(ctx, "complete media upload failed", err)
	}
	return &AssetResponse{Body: asset}, nil
}

func (h *Handler) mapError(ctx context.Context, logMsg string, err error) error {
	switch {
	case errors.Is(err, ErrInvalidInput):
		return huma.Error422UnprocessableEntity(err.Error())
	case errors.Is(err, ErrNotFound):
		return huma.Error404NotFound(err.Error())
	case errors.Is(err, ErrStorageUnavailable):
		h.logError(ctx, logMsg, err)
		return huma.Error503ServiceUnavailable("object storage is unavailable")
	default:
		h.logError(ctx, logMsg, err)
		return huma.Error500InternalServerError("internal server error")
	}
}

func (h *Handler) logError(ctx context.Context, msg string, err error) {
	if h.log != nil {
		h.log.ErrorContext(ctx, msg, slog.String("module", "media"), slog.Any("err", err))
	}
}
