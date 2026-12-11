package admin

import (
	"context"
	"errors"
	"log/slog"
	"net/http"

	"github.com/danielgtaylor/huma/v2"

	"github.com/king-cigar/backend/internal/modules/payment"
	"github.com/king-cigar/backend/internal/platform/auth"
)

// OverviewInput specifies query options for GET /v1/admin/overview.
type OverviewInput struct {
	Locale string `query:"locale" default:"zh" doc:"Requested BCP-47 locale code"`
}

// OverviewResponse wraps OverviewResponseBody for Huma OpenAPI 3.1 export.
type OverviewResponse struct {
	Body OverviewResponseBody
}

// ListProductsInput binds query options for GET /v1/admin/products.
type ListProductsInput struct {
	Locale string `query:"locale" default:"zh" doc:"Requested BCP-47 locale code"`
}

// ListProductsResponse wraps parent product summaries.
type ListProductsResponse struct {
	Body struct {
		Products []ProductSummary `json:"products" nullable:"false" doc:"Storefront parent products"`
	}
}

// ListSKUsInput binds filter parameters for GET /v1/admin/skus.
type ListSKUsInput struct {
	Locale    string `query:"locale" default:"zh" doc:"Requested BCP-47 locale code"`
	Query     string `query:"q" default:"" doc:"Search by SKU code, barcode, title, packaging, or spec"`
	ProductID int64  `query:"product_id" default:"0" minimum:"0" doc:"Optional parent product filter"`
	Status    string `query:"status" default:"all" enum:"all,active,inactive" doc:"Filter by SKU activation status"`
	Stock     string `query:"stock" default:"all" enum:"all,low,out" doc:"Filter by inventory alert threshold"`
}

// ListSKUsResponse wraps editable SKU rows.
type ListSKUsResponse struct {
	Body struct {
		SKUs []SKUItem `json:"skus" nullable:"false" doc:"Matching SKU variants"`
	}
}

// CreateSKUHTTPInput binds request payload for POST /v1/admin/skus.
type CreateSKUHTTPInput struct {
	Locale string `query:"locale" default:"zh" doc:"Response display locale"`
	Body   CreateSKUInput
}

// UpdateSKUHTTPInput binds SKU path ID and partial fields for PATCH /v1/admin/skus/{id}.
type UpdateSKUHTTPInput struct {
	ID     int64  `path:"id" minimum:"1" doc:"Target SKU ID"`
	Locale string `query:"locale" default:"zh" doc:"Response display locale"`
	Body   UpdateSKUInput
}

// AdjustStockHTTPInput binds SKU path ID and adjustment delta or override quantity.
type AdjustStockHTTPInput struct {
	ID     int64  `path:"id" minimum:"1" doc:"Target SKU ID"`
	Locale string `query:"locale" default:"zh" doc:"Response display locale"`
	Body   AdjustStockInput
}

// DeleteSKUHTTPInput identifies the SKU to remove.
type DeleteSKUHTTPInput struct {
	ID int64 `path:"id" minimum:"1" doc:"Target SKU ID"`
}

// SKUResponse wraps a single SKU item.
type SKUResponse struct {
	Body SKUItem
}

// ListOrdersInput binds query filters for GET /v1/admin/orders.
type ListOrdersInput struct {
	Status string `query:"status" default:"" doc:"Optional order status filter"`
	Query  string `query:"q" default:"" doc:"Search by order number, email, recipient, phone, or tracking number"`
	Limit  int32  `query:"limit" default:"100" minimum:"1" maximum:"200" doc:"Maximum orders to return"`
}

// ListOrdersResponse wraps filtered orders and status tab counts.
type ListOrdersResponse struct {
	Body OrderListResult
}

// GetOrderInput identifies one order for admin inspection.
type GetOrderInput struct {
	OrderNumber string `path:"order_number" minLength:"4" doc:"Public order reference"`
}

// UpdateOrderHTTPInput binds path parameter and fulfillment payload for PATCH /v1/admin/orders/{order_number}.
type UpdateOrderHTTPInput struct {
	OrderNumber string `path:"order_number" minLength:"4" doc:"Public order reference"`
	Body        UpdateOrderInput
}

// OrderResponse wraps full admin order detail.
type OrderResponse struct {
	Body OrderDetail
}

// ListPaymentChannelsResponse returns all configured payment channels.
type ListPaymentChannelsResponse struct {
	Body struct {
		Channels []PaymentChannel `json:"channels" nullable:"false" doc:"Configured checkout payment gateways"`
	}
}

// CreatePaymentChannelHTTPInput binds request payload for POST /v1/admin/payment-providers.
type CreatePaymentChannelHTTPInput struct {
	Body CreatePaymentChannelInput
}

// UpdatePaymentChannelHTTPInput binds gateway code path and configuration update payload.
type UpdatePaymentChannelHTTPInput struct {
	Code string `path:"code" minLength:"2" doc:"Payment provider code"`
	Body UpdatePaymentChannelInput
}

// PaymentChannelPathInput selects one payment provider by code.
type PaymentChannelPathInput struct {
	Code string `path:"code" minLength:"2" doc:"Payment provider code"`
}

// PaymentChannelResponse wraps one masked PaymentChannel record.
type PaymentChannelResponse struct {
	Body PaymentChannel
}

// TestPaymentChannelResponse wraps diagnostic check results.
type TestPaymentChannelResponse struct {
	Body payment.DiagnosticResult
}

// ListAuditLogsInput binds query parameters for GET /v1/admin/audit-logs.
type ListAuditLogsInput struct {
	EntityType string `query:"entity_type" default:"" doc:"Filter logs by entity_type (sku, order, payment_provider)"`
	Limit      int32  `query:"limit" default:"50" minimum:"1" maximum:"200" doc:"Maximum entries to return"`
}

// ListAuditLogsResponse wraps recent audit entries.
type ListAuditLogsResponse struct {
	Body struct {
		Logs []AuditLogEntry `json:"logs" nullable:"false" doc:"Audit log entries sorted newest first"`
	}
}

// Handler mounts admin HTTP endpoints onto a Huma API.
type Handler struct {
	svc     *Service
	authMgr *auth.Manager
	log     *slog.Logger
}

// NewHandler constructs an admin Handler.
func NewHandler(svc *Service, log *slog.Logger) *Handler {
	return &Handler{
		svc: svc,
		log: log,
	}
}

// Register mounts all admin endpoints onto the provided Huma API instance.
func (h *Handler) Register(api huma.API) {
	huma.Register(api, huma.Operation{
		OperationID: "get-admin-overview",
		Method:      http.MethodGet,
		Path:        "/v1/admin/overview",
		Summary:     "Get admin KPIs, SKU inventory, and recent orders",
		Description: "Returns storefront catalog counts, active payment channel metadata, SKU stock levels, and recent orders.",
		Tags:        []string{"Admin"},
	}, h.getOverview)

	huma.Register(api, huma.Operation{
		OperationID: "list-admin-products",
		Method:      http.MethodGet,
		Path:        "/v1/admin/products",
		Summary:     "List parent products",
		Description: "Returns storefront products with SKU counts for admin filtering and SKU creation.",
		Tags:        []string{"Admin"},
	}, h.listProducts)

	huma.Register(api, huma.Operation{
		OperationID: "list-admin-skus",
		Method:      http.MethodGet,
		Path:        "/v1/admin/skus",
		Summary:     "List editable SKUs",
		Description: "Returns SKUs with pricing, cost, custom specs, packaging labels, and stock alert filters.",
		Tags:        []string{"Admin"},
	}, h.listSKUs)

	huma.Register(api, huma.Operation{
		OperationID:   "create-admin-sku",
		Method:        http.MethodPost,
		Path:          "/v1/admin/skus",
		DefaultStatus: http.StatusCreated,
		Summary:       "Create product SKU",
		Description:   "Creates a new product SKU variant with pricing, multilingual labels, specs, and inventory.",
		Tags:          []string{"Admin"},
	}, h.createSKU)

	huma.Register(api, huma.Operation{
		OperationID: "update-admin-sku",
		Method:      http.MethodPatch,
		Path:        "/v1/admin/skus/{id}",
		Summary:     "Update product SKU",
		Description: "Updates SKU price, cost, specs, multilingual packaging labels, thresholds, or flags.",
		Tags:        []string{"Admin"},
	}, h.updateSKU)

	huma.Register(api, huma.Operation{
		OperationID: "adjust-admin-sku-stock",
		Method:      http.MethodPost,
		Path:        "/v1/admin/skus/{id}/stock",
		Summary:     "Adjust SKU stock atomically",
		Description: "Applies a signed stock delta or absolute stock override atomically with audit logging.",
		Tags:        []string{"Admin"},
	}, h.adjustSKUStock)

	huma.Register(api, huma.Operation{
		OperationID:   "delete-admin-sku",
		Method:        http.MethodDelete,
		Path:          "/v1/admin/skus/{id}",
		DefaultStatus: http.StatusNoContent,
		Summary:       "Delete unused non-default SKU",
		Description:   "Deletes a non-default SKU that has no historical order items.",
		Tags:          []string{"Admin"},
	}, h.deleteSKU)

	huma.Register(api, huma.Operation{
		OperationID: "list-admin-orders",
		Method:      http.MethodGet,
		Path:        "/v1/admin/orders",
		Summary:     "List real-time orders and status counts",
		Description: "Returns filtered orders and store-wide status counts for the admin order console.",
		Tags:        []string{"Admin"},
	}, h.listOrders)

	huma.Register(api, huma.Operation{
		OperationID: "get-admin-order",
		Method:      http.MethodGet,
		Path:        "/v1/admin/orders/{order_number}",
		Summary:     "Get full admin order detail",
		Description: "Returns full order snapshot, line items, tracking details, and valid next state transitions.",
		Tags:        []string{"Admin"},
	}, h.getOrder)

	huma.Register(api, huma.Operation{
		OperationID: "update-admin-order",
		Method:      http.MethodPatch,
		Path:        "/v1/admin/orders/{order_number}",
		Summary:     "Update order status and tracking",
		Description: "Applies validated order state transitions, restores stock upon pending cancellation, and updates tracking.",
		Tags:        []string{"Admin"},
	}, h.updateOrder)

	huma.Register(api, huma.Operation{
		OperationID:   "delete-admin-order",
		Method:        http.MethodDelete,
		Path:          "/v1/admin/orders/{order_number}",
		DefaultStatus: http.StatusNoContent,
		Summary:       "Delete cancelled unpaid order",
		Description:   "Deletes a cancelled unpaid order that has no returns or commission entries.",
		Tags:          []string{"Admin"},
	}, h.deleteCancelledOrder)

	huma.Register(api, huma.Operation{
		OperationID: "list-admin-payment-providers",
		Method:      http.MethodGet,
		Path:        "/v1/admin/payment-providers",
		Summary:     "List payment channels",
		Description: "Lists all configured payment gateways with masked credentials and webhook paths.",
		Tags:        []string{"Admin"},
	}, h.listPaymentChannels)

	huma.Register(api, huma.Operation{
		OperationID:   "create-admin-payment-provider",
		Method:        http.MethodPost,
		Path:          "/v1/admin/payment-providers",
		DefaultStatus: http.StatusCreated,
		Summary:       "Add payment channel",
		Description:   "Creates a pluggable payment provider configuration for checkout and webhooks.",
		Tags:          []string{"Admin"},
	}, h.createPaymentChannel)

	huma.Register(api, huma.Operation{
		OperationID: "update-admin-payment-provider",
		Method:      http.MethodPatch,
		Path:        "/v1/admin/payment-providers/{code}",
		Summary:     "Configure payment channel",
		Description: "Updates gateway URLs, mode, supported currencies, and encrypted credentials without echoing secrets.",
		Tags:        []string{"Admin"},
	}, h.updatePaymentChannel)

	huma.Register(api, huma.Operation{
		OperationID: "activate-admin-payment-provider",
		Method:      http.MethodPost,
		Path:        "/v1/admin/payment-providers/{code}/activate",
		Summary:     "Hot-swap active checkout payment channel",
		Description: "Atomically activates the selected payment gateway for storefront checkout sessions.",
		Tags:        []string{"Admin"},
	}, h.activatePaymentChannel)

	huma.Register(api, huma.Operation{
		OperationID: "test-admin-payment-provider",
		Method:      http.MethodPost,
		Path:        "/v1/admin/payment-providers/{code}/test",
		Summary:     "Test payment channel readiness",
		Description: "Runs offline URL/credential validation and session creation dry-run diagnostics.",
		Tags:        []string{"Admin"},
	}, h.testPaymentChannel)

	huma.Register(api, huma.Operation{
		OperationID:   "delete-admin-payment-provider",
		Method:        http.MethodDelete,
		Path:          "/v1/admin/payment-providers/{code}",
		DefaultStatus: http.StatusNoContent,
		Summary:       "Delete custom payment channel",
		Description:   "Deletes an inactive custom payment channel configuration.",
		Tags:          []string{"Admin"},
	}, h.deletePaymentChannel)

	huma.Register(api, huma.Operation{
		OperationID: "list-admin-audit-logs",
		Method:      http.MethodGet,
		Path:        "/v1/admin/audit-logs",
		Summary:     "List admin audit logs",
		Description: "Returns chronological audit entries for SKU, order, and payment channel changes.",
		Tags:        []string{"Admin"},
	}, h.listAuditLogs)

	h.registerBrandRoutes(api)
	h.RegisterAuth(api)
	h.RegisterRBAC(api)
	h.RegisterShopifyOps(api)
	h.registerSearchRoutes(api)
	h.registerOperatingReport(api)
	h.registerCommissionStatements(api)
}

func (h *Handler) getOverview(ctx context.Context, in *OverviewInput) (*OverviewResponse, error) {
	body, err := h.svc.GetOverview(ctx, in.Locale)
	if err != nil {
		h.logError(ctx, "failed to load admin overview", err)
		return nil, huma.Error500InternalServerError("failed to load admin overview")
	}
	return &OverviewResponse{Body: body}, nil
}

func (h *Handler) listProducts(ctx context.Context, in *ListProductsInput) (*ListProductsResponse, error) {
	items, err := h.svc.ListProducts(ctx, in.Locale)
	if err != nil {
		h.logError(ctx, "failed to list admin products", err)
		return nil, huma.Error500InternalServerError("failed to list products")
	}
	resp := &ListProductsResponse{}
	resp.Body.Products = items
	return resp, nil
}

func (h *Handler) listSKUs(ctx context.Context, in *ListSKUsInput) (*ListSKUsResponse, error) {
	items, err := h.svc.ListSKUs(ctx, in.Locale, in.Query, in.ProductID, in.Status, in.Stock)
	if err != nil {
		h.logError(ctx, "failed to list admin skus", err)
		return nil, huma.Error500InternalServerError("failed to list skus")
	}
	resp := &ListSKUsResponse{}
	resp.Body.SKUs = items
	return resp, nil
}

func (h *Handler) createSKU(ctx context.Context, in *CreateSKUHTTPInput) (*SKUResponse, error) {
	item, err := h.svc.CreateSKU(ctx, in.Locale, in.Body)
	if err != nil {
		return nil, h.mapMutationError(ctx, "create sku failed", err)
	}
	return &SKUResponse{Body: item}, nil
}

func (h *Handler) updateSKU(ctx context.Context, in *UpdateSKUHTTPInput) (*SKUResponse, error) {
	item, err := h.svc.UpdateSKU(ctx, in.ID, in.Locale, in.Body)
	if err != nil {
		return nil, h.mapMutationError(ctx, "update sku failed", err)
	}
	return &SKUResponse{Body: item}, nil
}

func (h *Handler) adjustSKUStock(ctx context.Context, in *AdjustStockHTTPInput) (*SKUResponse, error) {
	item, err := h.svc.AdjustSKUStock(ctx, in.ID, in.Locale, in.Body)
	if err != nil {
		return nil, h.mapMutationError(ctx, "adjust sku stock failed", err)
	}
	return &SKUResponse{Body: item}, nil
}

func (h *Handler) deleteSKU(ctx context.Context, in *DeleteSKUHTTPInput) (*struct{}, error) {
	if err := h.svc.DeleteSKU(ctx, in.ID); err != nil {
		return nil, h.mapMutationError(ctx, "delete sku failed", err)
	}
	return nil, nil
}

func (h *Handler) listOrders(ctx context.Context, in *ListOrdersInput) (*ListOrdersResponse, error) {
	res, err := h.svc.ListOrders(ctx, in.Status, in.Query, in.Limit)
	if err != nil {
		h.logError(ctx, "failed to list admin orders", err)
		return nil, huma.Error500InternalServerError("failed to list orders")
	}
	return &ListOrdersResponse{Body: res}, nil
}

func (h *Handler) getOrder(ctx context.Context, in *GetOrderInput) (*OrderResponse, error) {
	detail, err := h.svc.GetOrder(ctx, in.OrderNumber)
	if err != nil {
		return nil, h.mapMutationError(ctx, "get admin order failed", err)
	}
	return &OrderResponse{Body: detail}, nil
}

func (h *Handler) updateOrder(ctx context.Context, in *UpdateOrderHTTPInput) (*OrderResponse, error) {
	detail, err := h.svc.UpdateOrder(ctx, in.OrderNumber, in.Body)
	if err != nil {
		return nil, h.mapMutationError(ctx, "update admin order failed", err)
	}
	return &OrderResponse{Body: detail}, nil
}

func (h *Handler) deleteCancelledOrder(ctx context.Context, in *GetOrderInput) (*struct{}, error) {
	if err := h.svc.DeleteCancelledOrder(ctx, in.OrderNumber); err != nil {
		return nil, h.mapMutationError(ctx, "delete cancelled order failed", err)
	}
	return nil, nil
}

func (h *Handler) listPaymentChannels(ctx context.Context, _ *struct{}) (*ListPaymentChannelsResponse, error) {
	items, err := h.svc.ListPaymentChannels(ctx)
	if err != nil {
		h.logError(ctx, "failed to list payment channels", err)
		return nil, huma.Error500InternalServerError("failed to list payment channels")
	}
	resp := &ListPaymentChannelsResponse{}
	resp.Body.Channels = items
	return resp, nil
}

func (h *Handler) createPaymentChannel(ctx context.Context, in *CreatePaymentChannelHTTPInput) (*PaymentChannelResponse, error) {
	item, err := h.svc.CreatePaymentChannel(ctx, in.Body)
	if err != nil {
		return nil, h.mapMutationError(ctx, "create payment channel failed", err)
	}
	return &PaymentChannelResponse{Body: item}, nil
}

func (h *Handler) updatePaymentChannel(ctx context.Context, in *UpdatePaymentChannelHTTPInput) (*PaymentChannelResponse, error) {
	item, err := h.svc.UpdatePaymentChannel(ctx, in.Code, in.Body)
	if err != nil {
		return nil, h.mapMutationError(ctx, "update payment channel failed", err)
	}
	return &PaymentChannelResponse{Body: item}, nil
}

func (h *Handler) activatePaymentChannel(ctx context.Context, in *PaymentChannelPathInput) (*PaymentChannelResponse, error) {
	item, err := h.svc.ActivatePaymentChannel(ctx, in.Code)
	if err != nil {
		return nil, h.mapMutationError(ctx, "activate payment channel failed", err)
	}
	return &PaymentChannelResponse{Body: item}, nil
}

func (h *Handler) testPaymentChannel(ctx context.Context, in *PaymentChannelPathInput) (*TestPaymentChannelResponse, error) {
	res, err := h.svc.TestPaymentChannel(ctx, in.Code)
	if err != nil {
		return nil, h.mapMutationError(ctx, "test payment channel failed", err)
	}
	return &TestPaymentChannelResponse{Body: res}, nil
}

func (h *Handler) deletePaymentChannel(ctx context.Context, in *PaymentChannelPathInput) (*struct{}, error) {
	if err := h.svc.DeletePaymentChannel(ctx, in.Code); err != nil {
		return nil, h.mapMutationError(ctx, "delete payment channel failed", err)
	}
	return nil, nil
}

func (h *Handler) listAuditLogs(ctx context.Context, in *ListAuditLogsInput) (*ListAuditLogsResponse, error) {
	logs, err := h.svc.ListAuditLogs(ctx, in.EntityType, in.Limit)
	if err != nil {
		h.logError(ctx, "failed to list audit logs", err)
		return nil, huma.Error500InternalServerError("failed to list audit logs")
	}
	resp := &ListAuditLogsResponse{}
	resp.Body.Logs = logs
	return resp, nil
}

func (h *Handler) mapMutationError(ctx context.Context, logMsg string, err error) error {
	switch {
	case errors.Is(err, ErrNotFound):
		return huma.Error404NotFound(err.Error())
	case errors.Is(err, ErrInvalidInput):
		return huma.Error422UnprocessableEntity(err.Error())
	case errors.Is(err, ErrConflict):
		return huma.Error409Conflict(err.Error())
	default:
		h.logError(ctx, logMsg, err)
		return huma.Error500InternalServerError("internal server error")
	}
}

func (h *Handler) logError(ctx context.Context, msg string, err error) {
	if h.log != nil {
		h.log.ErrorContext(ctx, msg, slog.String("module", "admin"), slog.Any("err", err))
	}
}
