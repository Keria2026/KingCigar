package store

import (
	"context"
	"log/slog"
	"net/http"
	"time"

	"github.com/danielgtaylor/huma/v2"
)

// HealthResponse is the payload returned by GET /v1/health.
type HealthResponse struct {
	Body struct {
		Status    string    `json:"status" enum:"ok" doc:"Overall API service health status"`
		Timestamp time.Time `json:"timestamp" doc:"Current UTC timestamp in RFC 3339 format"`
	}
}

// ConfigResponse is the payload returned by GET /v1/store/config.
type ConfigResponse struct {
	Body Config
}

// Handler wires store module HTTP endpoints onto a Huma API.
type Handler struct {
	svc *Service
	log *slog.Logger
}

// NewHandler constructs a store HTTP handler.
func NewHandler(svc *Service, log *slog.Logger) *Handler {
	return &Handler{
		svc: svc,
		log: log,
	}
}

// Register mounts all store endpoints onto the provided Huma API instance.
func (h *Handler) Register(api huma.API) {
	h.registerPages(api)
	huma.Register(api, huma.Operation{
		OperationID: "get-health",
		Method:      http.MethodGet,
		Path:        "/v1/health",
		Summary:     "Service health check",
		Description: "Returns service liveness status and UTC server timestamp.",
		Tags:        []string{"System"},
	}, h.getHealth)

	huma.Register(api, huma.Operation{
		OperationID: "get-store-config",
		Method:      http.MethodGet,
		Path:        "/v1/store/config",
		Summary:     "Get storefront localization and currency configuration",
		Description: "Returns active BCP-47 locales, ISO-4217 currencies, shipping thresholds, and store defaults.",
		Tags:        []string{"Store"},
	}, h.getStoreConfig)
}

func (h *Handler) getHealth(_ context.Context, _ *struct{}) (*HealthResponse, error) {
	resp := &HealthResponse{}
	resp.Body.Status = "ok"
	resp.Body.Timestamp = time.Now().UTC()
	return resp, nil
}

func (h *Handler) getStoreConfig(ctx context.Context, _ *struct{}) (*ConfigResponse, error) {
	cfg, err := h.svc.GetConfig(ctx)
	if err != nil {
		if h.log != nil {
			h.log.ErrorContext(ctx, "failed to load store config", slog.String("module", "store"), slog.Any("err", err))
		}
		return nil, huma.Error500InternalServerError("failed to load store configuration")
	}

	return &ConfigResponse{Body: cfg}, nil
}
