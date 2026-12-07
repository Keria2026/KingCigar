package admin

import (
	"context"
	"net/http"

	"github.com/danielgtaylor/huma/v2"

	"github.com/king-cigar/backend/internal/modules/store"
)

// ListEnhancedProductsInput binds filter query args for GET /v1/admin/products/catalog.
type ListEnhancedProductsInput struct {
	Locale string `query:"locale" default:"zh"`
	Status string `query:"status" default:""`
	Query  string `query:"q" default:""`
}

// ListEnhancedProductsResponse wraps EnhancedProductItem rows.
type ListEnhancedProductsResponse struct {
	Body struct {
		Products []EnhancedProductItem `json:"products" nullable:"false"`
	}
}

// CreateProductHTTPInput binds CreateProductInput.
type CreateProductHTTPInput struct {
	Body CreateProductInput
}

// UpdateProductHTTPInput binds product ID path param and UpdateProductInput.
type UpdateProductHTTPInput struct {
	ID   int64 `path:"id" minimum:"1"`
	Body UpdateProductInput
}

// EnhancedProductResponse wraps single EnhancedProductItem.
type EnhancedProductResponse struct {
	Body EnhancedProductItem
}

// BulkProductHTTPInput binds BulkProductActionInput.
type BulkProductHTTPInput struct {
	Body BulkProductActionInput
}

// ListCollectionsResponse wraps admin collection rows.
type ListCollectionsResponse struct {
	Body struct {
		Collections []CollectionItem `json:"collections" nullable:"false"`
	}
}

// CreateCollectionHTTPInput binds UpsertCollectionInput.
type CreateCollectionHTTPInput struct {
	Body UpsertCollectionInput
}

// UpdateCollectionHTTPInput binds collection ID path param and UpsertCollectionInput.
type UpdateCollectionHTTPInput struct {
	ID   int64 `path:"id" minimum:"1"`
	Body UpsertCollectionInput
}

// CollectionResponse wraps CollectionItem.
type CollectionResponse struct {
	Body CollectionItem
}

// InventoryOverviewResponse wraps InventoryOverviewResult.
type InventoryOverviewResponse struct {
	Body InventoryOverviewResult
}

// CreatePOHTTPInput binds CreatePOInput.
type CreatePOHTTPInput struct {
	Body CreatePOInput
}

// POResponse wraps PurchaseOrderSummary.
type POResponse struct {
	Body PurchaseOrderSummary
}

// IDPathInput selects an entity by numeric path ID.
type IDPathInput struct {
	ID int64 `path:"id" minimum:"1"`
}

// CreateTransferHTTPInput binds CreateTransferInput.
type CreateTransferHTTPInput struct {
	Body CreateTransferInput
}

// TransferResponse wraps InventoryTransferItem.
type TransferResponse struct {
	Body InventoryTransferItem
}

// StocktakeHTTPInput binds StocktakeInput.
type StocktakeHTTPInput struct {
	Body StocktakeInput
}

// MovementResponse wraps InventoryMovementItem.
type MovementResponse struct {
	Body InventoryMovementItem
}

// ListReturnsResponse wraps ReturnItem slice.
type ListReturnsResponse struct {
	Body struct {
		Returns []ReturnItem `json:"returns" nullable:"false"`
	}
}

// UpdateReturnHTTPInput binds return ID and UpdateReturnInput.
type UpdateReturnHTTPInput struct {
	ID   int64 `path:"id" minimum:"1"`
	Body UpdateReturnInput
}

// ReturnResponse wraps ReturnItem.
type ReturnResponse struct {
	Body ReturnItem
}

// ListCustomersInput binds query search parameter.
type ListCustomersInput struct {
	Query string `query:"q" default:""`
}

// ListCustomersResponse wraps CustomerSummary slice.
type ListCustomersResponse struct {
	Body struct {
		Customers []CustomerSummary `json:"customers" nullable:"false"`
	}
}

// CustomerDetailResponse wraps CustomerDetail.
type CustomerDetailResponse struct {
	Body CustomerDetail
}

// UpdateCustomerCRMHTTPInput binds customer ID and CRM update payload.
type UpdateCustomerCRMHTTPInput struct {
	ID   int64 `path:"id" minimum:"1"`
	Body UpdateCustomerCRMInput
}

// ListDiscountsResponse wraps DiscountItem slice.
type ListDiscountsResponse struct {
	Body struct {
		Discounts []DiscountItem `json:"discounts" nullable:"false"`
	}
}

// CreateDiscountHTTPInput binds UpsertDiscountInput.
type CreateDiscountHTTPInput struct {
	Body UpsertDiscountInput
}

// UpdateDiscountHTTPInput binds discount ID and UpsertDiscountInput.
type UpdateDiscountHTTPInput struct {
	ID   int64 `path:"id" minimum:"1"`
	Body UpsertDiscountInput
}

// DiscountResponse wraps DiscountItem.
type DiscountResponse struct {
	Body DiscountItem
}

// ListCampaignsResponse wraps CampaignItem slice.
type ListCampaignsResponse struct {
	Body struct {
		Campaigns []CampaignItem `json:"campaigns" nullable:"false"`
	}
}

// CreateCampaignHTTPInput binds UpsertCampaignInput.
type CreateCampaignHTTPInput struct {
	Body UpsertCampaignInput
}

// UpdateCampaignHTTPInput binds campaign ID and UpsertCampaignInput.
type UpdateCampaignHTTPInput struct {
	ID   int64 `path:"id" minimum:"1"`
	Body UpsertCampaignInput
}

// CampaignResponse wraps CampaignItem.
type CampaignResponse struct {
	Body CampaignItem
}

// ThemeSettingsHTTPInput binds store.ThemeSettings.
type ThemeSettingsHTTPInput struct {
	Body store.ThemeSettings
}

// ThemeSettingsResponse wraps store.ThemeSettings.
type ThemeSettingsResponse struct {
	Body store.ThemeSettings
}

// ListChannelsResponse wraps SalesChannelItem slice.
type ListChannelsResponse struct {
	Body struct {
		Channels []SalesChannelItem `json:"channels" nullable:"false"`
	}
}

// UpdateChannelHTTPInput binds channel code path and UpdateChannelInput.
type UpdateChannelHTTPInput struct {
	Code string `path:"code" minLength:"2"`
	Body UpdateChannelInput
}

// ChannelResponse wraps SalesChannelItem.
type ChannelResponse struct {
	Body SalesChannelItem
}

// ListAgentsResponse wraps AgentItem slice.
type ListAgentsResponse struct {
	Body struct {
		Agents []AgentItem `json:"agents" nullable:"false"`
	}
}

// CreateAdminAgentHTTPInput binds CreateAdminAgentInput.
type CreateAdminAgentHTTPInput struct {
	Body CreateAdminAgentInput
}

// UpdateAdminAgentHTTPInput binds agent ID and UpdateAdminAgentInput.
type UpdateAdminAgentHTTPInput struct {
	ID   int64 `path:"id" minimum:"1"`
	Body UpdateAdminAgentInput
}

// AgentResponse wraps AgentItem.
type AgentResponse struct {
	Body AgentItem
}

// ListCommissionsInput binds optional agent_id and status filters.
type ListCommissionsInput struct {
	AgentID int64  `query:"agent_id" default:"0"`
	Status  string `query:"status" default:""`
}

// ListCommissionsResponse wraps CommissionItem slice.
type ListCommissionsResponse struct {
	Body struct {
		Commissions []CommissionItem `json:"commissions" nullable:"false"`
	}
}

// CommissionResponse wraps single CommissionItem.
type CommissionResponse struct {
	Body CommissionItem
}

// AgentReportResponse wraps AgentReport for order-level profit & commission analytics.
type AgentReportResponse struct {
	Body AgentReport
}

// RegisterShopifyOps mounts Shopify-grade catalog, inventory, CRM, marketing, theme, channel, and agent operations onto api.
func (h *Handler) RegisterShopifyOps(api huma.API) {
	h.registerPages(api)
	// Products & Bulk Actions
	huma.Register(api, huma.Operation{OperationID: "list-admin-products-catalog", Method: http.MethodGet, Path: "/v1/admin/products/catalog", Summary: "List products with Shopify lifecycle status, tags, and stock", Tags: []string{"Admin Catalog"}}, h.listProductsEnhanced)
	huma.Register(api, huma.Operation{OperationID: "create-admin-product", Method: http.MethodPost, Path: "/v1/admin/products", DefaultStatus: http.StatusCreated, Summary: "Create cigar product with default SKU", Tags: []string{"Admin Catalog"}}, h.createProduct)
	huma.Register(api, huma.Operation{OperationID: "update-admin-product", Method: http.MethodPatch, Path: "/v1/admin/products/{id}", Summary: "Update cigar product status, tags, and metadata", Tags: []string{"Admin Catalog"}}, h.updateProduct)
	huma.Register(api, huma.Operation{OperationID: "bulk-admin-products", Method: http.MethodPost, Path: "/v1/admin/products/bulk", DefaultStatus: http.StatusNoContent, Summary: "Batch publish, draft, archive, or tag products", Tags: []string{"Admin Catalog"}}, h.bulkUpdateProducts)

	// Manual & Smart Collections
	huma.Register(api, huma.Operation{OperationID: "list-admin-collections", Method: http.MethodGet, Path: "/v1/admin/collections", Summary: "List manual and smart rule-based collections", Tags: []string{"Admin Catalog"}}, h.listCollections)
	huma.Register(api, huma.Operation{OperationID: "create-admin-collection", Method: http.MethodPost, Path: "/v1/admin/collections", DefaultStatus: http.StatusCreated, Summary: "Create product collection", Tags: []string{"Admin Catalog"}}, h.createCollection)
	huma.Register(api, huma.Operation{OperationID: "update-admin-collection", Method: http.MethodPatch, Path: "/v1/admin/collections/{id}", Summary: "Update collection rules or manual product list", Tags: []string{"Admin Catalog"}}, h.updateCollection)

	// Inventory, POs, Transfers, Stocktake
	huma.Register(api, huma.Operation{OperationID: "get-admin-inventory-overview", Method: http.MethodGet, Path: "/v1/admin/inventory/overview", Summary: "Get warehouses, stock ledger, POs, and transfers", Tags: []string{"Admin Inventory"}}, h.getInventoryOverview)
	huma.Register(api, huma.Operation{OperationID: "create-admin-po", Method: http.MethodPost, Path: "/v1/admin/inventory/purchase-orders", DefaultStatus: http.StatusCreated, Summary: "Create supplier purchase order", Tags: []string{"Admin Inventory"}}, h.createPO)
	huma.Register(api, huma.Operation{OperationID: "receive-admin-po", Method: http.MethodPost, Path: "/v1/admin/inventory/purchase-orders/{id}/receive", Summary: "Receive purchase order into bonded stock", Tags: []string{"Admin Inventory"}}, h.receivePO)
	huma.Register(api, huma.Operation{OperationID: "create-admin-transfer", Method: http.MethodPost, Path: "/v1/admin/inventory/transfers", DefaultStatus: http.StatusCreated, Summary: "Transfer inventory between bonded warehouses", Tags: []string{"Admin Inventory"}}, h.createTransfer)
	huma.Register(api, huma.Operation{OperationID: "perform-admin-stocktake", Method: http.MethodPost, Path: "/v1/admin/inventory/stocktake", Summary: "Reconcile physical count and record audit delta", Tags: []string{"Admin Inventory"}}, h.performStocktake)

	// Returns & RMA
	huma.Register(api, huma.Operation{OperationID: "list-admin-returns", Method: http.MethodGet, Path: "/v1/admin/returns", Summary: "List customer refund and exchange tickets", Tags: []string{"Admin Orders"}}, h.listReturns)
	huma.Register(api, huma.Operation{OperationID: "update-admin-return", Method: http.MethodPatch, Path: "/v1/admin/returns/{id}", Summary: "Approve, complete, or reject RMA return", Tags: []string{"Admin Orders"}}, h.updateReturn)

	// Customers CRM
	huma.Register(api, huma.Operation{OperationID: "list-admin-customers", Method: http.MethodGet, Path: "/v1/admin/customers", Summary: "List customer CRM profiles and spend metrics", Tags: []string{"Admin Customers"}}, h.listCustomers)
	huma.Register(api, huma.Operation{OperationID: "get-admin-customer", Method: http.MethodGet, Path: "/v1/admin/customers/{id}", Summary: "Get customer 360 detail and order history", Tags: []string{"Admin Customers"}}, h.getCustomer)
	huma.Register(api, huma.Operation{OperationID: "update-admin-customer", Method: http.MethodPatch, Path: "/v1/admin/customers/{id}", Summary: "Update customer CRM tags, notes, and bound agent", Tags: []string{"Admin Customers"}}, h.updateCustomer)

	// Discounts & Marketing Campaigns
	huma.Register(api, huma.Operation{OperationID: "list-admin-discounts", Method: http.MethodGet, Path: "/v1/admin/discounts", Summary: "List promotional discount codes", Tags: []string{"Admin Marketing"}}, h.listDiscounts)
	huma.Register(api, huma.Operation{OperationID: "create-admin-discount", Method: http.MethodPost, Path: "/v1/admin/discounts", DefaultStatus: http.StatusCreated, Summary: "Create promotional discount", Tags: []string{"Admin Marketing"}}, h.createDiscount)
	huma.Register(api, huma.Operation{OperationID: "update-admin-discount", Method: http.MethodPatch, Path: "/v1/admin/discounts/{id}", Summary: "Update promotional discount", Tags: []string{"Admin Marketing"}}, h.updateDiscount)
	huma.Register(api, huma.Operation{OperationID: "delete-admin-discount", Method: http.MethodDelete, Path: "/v1/admin/discounts/{id}", DefaultStatus: http.StatusNoContent, Summary: "Delete promotional discount", Tags: []string{"Admin Marketing"}}, h.deleteDiscount)
	huma.Register(api, huma.Operation{OperationID: "list-admin-campaigns", Method: http.MethodGet, Path: "/v1/admin/campaigns", Summary: "List marketing campaigns", Tags: []string{"Admin Marketing"}}, h.listCampaigns)
	huma.Register(api, huma.Operation{OperationID: "create-admin-campaign", Method: http.MethodPost, Path: "/v1/admin/campaigns", DefaultStatus: http.StatusCreated, Summary: "Create marketing campaign", Tags: []string{"Admin Marketing"}}, h.createCampaign)
	huma.Register(api, huma.Operation{OperationID: "update-admin-campaign", Method: http.MethodPatch, Path: "/v1/admin/campaigns/{id}", Summary: "Update marketing campaign", Tags: []string{"Admin Marketing"}}, h.updateCampaign)

	// Storefront Theme & Sales Channels
	huma.Register(api, huma.Operation{OperationID: "get-admin-storefront-settings", Method: http.MethodGet, Path: "/v1/admin/storefront/settings", Summary: "Get online storefront theme customization settings", Tags: []string{"Admin Storefront"}}, h.getStorefrontSettings)
	huma.Register(api, huma.Operation{OperationID: "update-admin-storefront-settings", Method: http.MethodPut, Path: "/v1/admin/storefront/settings", Summary: "Update online storefront theme and homepage blocks", Tags: []string{"Admin Storefront"}}, h.updateStorefrontSettings)
	huma.Register(api, huma.Operation{OperationID: "list-admin-channels", Method: http.MethodGet, Path: "/v1/admin/channels", Summary: "List sales channels and inventory sync rules", Tags: []string{"Admin Channels"}}, h.listChannels)
	huma.Register(api, huma.Operation{OperationID: "update-admin-channel", Method: http.MethodPatch, Path: "/v1/admin/channels/{code}", Summary: "Configure sales channel status and stock sync", Tags: []string{"Admin Channels"}}, h.updateChannel)

	// Super-Admin Agent Hierarchy & Commissions
	huma.Register(api, huma.Operation{OperationID: "list-admin-agents", Method: http.MethodGet, Path: "/v1/admin/agents", Summary: "List Level-1 and Level-2 affiliate agents", Tags: []string{"Admin Agents"}}, h.listAgents)
	huma.Register(api, huma.Operation{OperationID: "get-admin-agent-report", Method: http.MethodGet, Path: "/v1/admin/agents/{id}/report", Summary: "Get agent order-level revenue, cost, profit, and commission split report", Tags: []string{"Admin Agents"}}, h.getAgentReport)
	huma.Register(api, huma.Operation{OperationID: "create-admin-agent", Method: http.MethodPost, Path: "/v1/admin/agents", DefaultStatus: http.StatusCreated, Summary: "Create Level-1 or Level-2 affiliate agent", Tags: []string{"Admin Agents"}}, h.createAgent)
	huma.Register(api, huma.Operation{OperationID: "update-admin-agent", Method: http.MethodPatch, Path: "/v1/admin/agents/{id}", Summary: "Update agent commission rates or status", Tags: []string{"Admin Agents"}}, h.updateAgent)
	huma.Register(api, huma.Operation{OperationID: "list-admin-commissions", Method: http.MethodGet, Path: "/v1/admin/commissions", Summary: "List all affiliate commissions across hierarchy", Tags: []string{"Admin Agents"}}, h.listCommissions)
	huma.Register(api, huma.Operation{OperationID: "settle-admin-commission", Method: http.MethodPost, Path: "/v1/admin/commissions/{id}/settle", Summary: "Mark available commission as settled", Tags: []string{"Admin Agents"}}, h.settleCommission)
}

func (h *Handler) listProductsEnhanced(ctx context.Context, in *ListEnhancedProductsInput) (*ListEnhancedProductsResponse, error) {
	items, err := h.svc.ListProductsEnhanced(ctx, in.Locale, in.Status, in.Query)
	if err != nil {
		return nil, h.mapMutationError(ctx, "list enhanced products failed", err)
	}
	resp := &ListEnhancedProductsResponse{}
	resp.Body.Products = items
	return resp, nil
}

func (h *Handler) createProduct(ctx context.Context, in *CreateProductHTTPInput) (*EnhancedProductResponse, error) {
	item, err := h.svc.CreateProduct(ctx, in.Body)
	if err != nil {
		return nil, h.mapMutationError(ctx, "create product failed", err)
	}
	return &EnhancedProductResponse{Body: item}, nil
}

func (h *Handler) updateProduct(ctx context.Context, in *UpdateProductHTTPInput) (*EnhancedProductResponse, error) {
	item, err := h.svc.UpdateProduct(ctx, in.ID, in.Body)
	if err != nil {
		return nil, h.mapMutationError(ctx, "update product failed", err)
	}
	return &EnhancedProductResponse{Body: item}, nil
}

func (h *Handler) bulkUpdateProducts(ctx context.Context, in *BulkProductHTTPInput) (*struct{}, error) {
	if err := h.svc.BulkUpdateProducts(ctx, in.Body); err != nil {
		return nil, h.mapMutationError(ctx, "bulk update products failed", err)
	}
	return nil, nil
}

func (h *Handler) listCollections(ctx context.Context, in *ListProductsInput) (*ListCollectionsResponse, error) {
	items, err := h.svc.ListAdminCollections(ctx, in.Locale)
	if err != nil {
		return nil, h.mapMutationError(ctx, "list collections failed", err)
	}
	resp := &ListCollectionsResponse{}
	resp.Body.Collections = items
	return resp, nil
}

func (h *Handler) createCollection(ctx context.Context, in *CreateCollectionHTTPInput) (*CollectionResponse, error) {
	item, err := h.svc.UpsertCollection(ctx, 0, in.Body)
	if err != nil {
		return nil, h.mapMutationError(ctx, "create collection failed", err)
	}
	return &CollectionResponse{Body: item}, nil
}

func (h *Handler) updateCollection(ctx context.Context, in *UpdateCollectionHTTPInput) (*CollectionResponse, error) {
	item, err := h.svc.UpsertCollection(ctx, in.ID, in.Body)
	if err != nil {
		return nil, h.mapMutationError(ctx, "update collection failed", err)
	}
	return &CollectionResponse{Body: item}, nil
}

func (h *Handler) getInventoryOverview(ctx context.Context, _ *struct{}) (*InventoryOverviewResponse, error) {
	res, err := h.svc.GetInventoryOverview(ctx)
	if err != nil {
		return nil, h.mapMutationError(ctx, "get inventory overview failed", err)
	}
	return &InventoryOverviewResponse{Body: res}, nil
}

func (h *Handler) createPO(ctx context.Context, in *CreatePOHTTPInput) (*POResponse, error) {
	po, err := h.svc.CreatePurchaseOrder(ctx, in.Body)
	if err != nil {
		return nil, h.mapMutationError(ctx, "create purchase order failed", err)
	}
	return &POResponse{Body: po}, nil
}

func (h *Handler) receivePO(ctx context.Context, in *IDPathInput) (*POResponse, error) {
	po, err := h.svc.ReceivePurchaseOrder(ctx, in.ID)
	if err != nil {
		return nil, h.mapMutationError(ctx, "receive purchase order failed", err)
	}
	return &POResponse{Body: po}, nil
}

func (h *Handler) createTransfer(ctx context.Context, in *CreateTransferHTTPInput) (*TransferResponse, error) {
	tr, err := h.svc.CreateTransfer(ctx, in.Body)
	if err != nil {
		return nil, h.mapMutationError(ctx, "create transfer failed", err)
	}
	return &TransferResponse{Body: tr}, nil
}

func (h *Handler) performStocktake(ctx context.Context, in *StocktakeHTTPInput) (*MovementResponse, error) {
	mv, err := h.svc.PerformStocktake(ctx, in.Body)
	if err != nil {
		return nil, h.mapMutationError(ctx, "stocktake failed", err)
	}
	return &MovementResponse{Body: mv}, nil
}

func (h *Handler) listReturns(ctx context.Context, _ *struct{}) (*ListReturnsResponse, error) {
	items, err := h.svc.ListReturns(ctx)
	if err != nil {
		return nil, h.mapMutationError(ctx, "list returns failed", err)
	}
	resp := &ListReturnsResponse{}
	resp.Body.Returns = items
	return resp, nil
}

func (h *Handler) updateReturn(ctx context.Context, in *UpdateReturnHTTPInput) (*ReturnResponse, error) {
	item, err := h.svc.UpdateReturn(ctx, in.ID, in.Body)
	if err != nil {
		return nil, h.mapMutationError(ctx, "update return failed", err)
	}
	return &ReturnResponse{Body: item}, nil
}

func (h *Handler) listCustomers(ctx context.Context, in *ListCustomersInput) (*ListCustomersResponse, error) {
	items, err := h.svc.ListCustomers(ctx, in.Query)
	if err != nil {
		return nil, h.mapMutationError(ctx, "list customers failed", err)
	}
	resp := &ListCustomersResponse{}
	resp.Body.Customers = items
	return resp, nil
}

func (h *Handler) getCustomer(ctx context.Context, in *IDPathInput) (*CustomerDetailResponse, error) {
	detail, err := h.svc.GetCustomerDetail(ctx, in.ID)
	if err != nil {
		return nil, h.mapMutationError(ctx, "get customer detail failed", err)
	}
	return &CustomerDetailResponse{Body: detail}, nil
}

func (h *Handler) updateCustomer(ctx context.Context, in *UpdateCustomerCRMHTTPInput) (*CustomerDetailResponse, error) {
	detail, err := h.svc.UpdateCustomerCRM(ctx, in.ID, in.Body)
	if err != nil {
		return nil, h.mapMutationError(ctx, "update customer failed", err)
	}
	return &CustomerDetailResponse{Body: detail}, nil
}

func (h *Handler) listDiscounts(ctx context.Context, _ *struct{}) (*ListDiscountsResponse, error) {
	items, err := h.svc.ListDiscounts(ctx)
	if err != nil {
		return nil, h.mapMutationError(ctx, "list discounts failed", err)
	}
	resp := &ListDiscountsResponse{}
	resp.Body.Discounts = items
	return resp, nil
}

func (h *Handler) createDiscount(ctx context.Context, in *CreateDiscountHTTPInput) (*DiscountResponse, error) {
	item, err := h.svc.UpsertDiscount(ctx, 0, in.Body)
	if err != nil {
		return nil, h.mapMutationError(ctx, "create discount failed", err)
	}
	return &DiscountResponse{Body: item}, nil
}

func (h *Handler) updateDiscount(ctx context.Context, in *UpdateDiscountHTTPInput) (*DiscountResponse, error) {
	item, err := h.svc.UpsertDiscount(ctx, in.ID, in.Body)
	if err != nil {
		return nil, h.mapMutationError(ctx, "update discount failed", err)
	}
	return &DiscountResponse{Body: item}, nil
}

func (h *Handler) deleteDiscount(ctx context.Context, in *IDPathInput) (*struct{}, error) {
	if err := h.svc.DeleteDiscount(ctx, in.ID); err != nil {
		return nil, h.mapMutationError(ctx, "delete discount failed", err)
	}
	return nil, nil
}

func (h *Handler) listCampaigns(ctx context.Context, _ *struct{}) (*ListCampaignsResponse, error) {
	items, err := h.svc.ListCampaigns(ctx)
	if err != nil {
		return nil, h.mapMutationError(ctx, "list campaigns failed", err)
	}
	resp := &ListCampaignsResponse{}
	resp.Body.Campaigns = items
	return resp, nil
}

func (h *Handler) createCampaign(ctx context.Context, in *CreateCampaignHTTPInput) (*CampaignResponse, error) {
	item, err := h.svc.UpsertCampaign(ctx, 0, in.Body)
	if err != nil {
		return nil, h.mapMutationError(ctx, "create campaign failed", err)
	}
	return &CampaignResponse{Body: item}, nil
}

func (h *Handler) updateCampaign(ctx context.Context, in *UpdateCampaignHTTPInput) (*CampaignResponse, error) {
	item, err := h.svc.UpsertCampaign(ctx, in.ID, in.Body)
	if err != nil {
		return nil, h.mapMutationError(ctx, "update campaign failed", err)
	}
	return &CampaignResponse{Body: item}, nil
}

func (h *Handler) getStorefrontSettings(ctx context.Context, _ *struct{}) (*ThemeSettingsResponse, error) {
	settings, err := h.svc.GetStorefrontSettings(ctx)
	if err != nil {
		return nil, h.mapMutationError(ctx, "get storefront settings failed", err)
	}
	return &ThemeSettingsResponse{Body: settings}, nil
}

func (h *Handler) updateStorefrontSettings(ctx context.Context, in *ThemeSettingsHTTPInput) (*ThemeSettingsResponse, error) {
	settings, err := h.svc.UpdateStorefrontSettings(ctx, in.Body)
	if err != nil {
		return nil, h.mapMutationError(ctx, "update storefront settings failed", err)
	}
	return &ThemeSettingsResponse{Body: settings}, nil
}

func (h *Handler) listChannels(ctx context.Context, _ *struct{}) (*ListChannelsResponse, error) {
	items, err := h.svc.ListChannels(ctx)
	if err != nil {
		return nil, h.mapMutationError(ctx, "list channels failed", err)
	}
	resp := &ListChannelsResponse{}
	resp.Body.Channels = items
	return resp, nil
}

func (h *Handler) updateChannel(ctx context.Context, in *UpdateChannelHTTPInput) (*ChannelResponse, error) {
	item, err := h.svc.UpdateChannel(ctx, in.Code, in.Body)
	if err != nil {
		return nil, h.mapMutationError(ctx, "update channel failed", err)
	}
	return &ChannelResponse{Body: item}, nil
}

func (h *Handler) listAgents(ctx context.Context, _ *struct{}) (*ListAgentsResponse, error) {
	items, err := h.svc.ListAgents(ctx)
	if err != nil {
		return nil, h.mapMutationError(ctx, "list agents failed", err)
	}
	resp := &ListAgentsResponse{}
	resp.Body.Agents = items
	return resp, nil
}

func (h *Handler) getAgentReport(ctx context.Context, in *IDPathInput) (*AgentReportResponse, error) {
	report, err := h.svc.GetAgentReport(ctx, in.ID)
	if err != nil {
		return nil, h.mapMutationError(ctx, "get agent report failed", err)
	}
	return &AgentReportResponse{Body: report}, nil
}

func (h *Handler) createAgent(ctx context.Context, in *CreateAdminAgentHTTPInput) (*AgentResponse, error) {
	item, err := h.svc.CreateAgent(ctx, in.Body)
	if err != nil {
		return nil, h.mapMutationError(ctx, "create agent failed", err)
	}
	return &AgentResponse{Body: item}, nil
}

func (h *Handler) updateAgent(ctx context.Context, in *UpdateAdminAgentHTTPInput) (*AgentResponse, error) {
	item, err := h.svc.UpdateAgent(ctx, in.ID, in.Body)
	if err != nil {
		return nil, h.mapMutationError(ctx, "update agent failed", err)
	}
	return &AgentResponse{Body: item}, nil
}

func (h *Handler) listCommissions(ctx context.Context, in *ListCommissionsInput) (*ListCommissionsResponse, error) {
	items, err := h.svc.ListAllCommissions(ctx, in.AgentID, in.Status)
	if err != nil {
		return nil, h.mapMutationError(ctx, "list commissions failed", err)
	}
	resp := &ListCommissionsResponse{}
	resp.Body.Commissions = items
	return resp, nil
}

func (h *Handler) settleCommission(ctx context.Context, in *IDPathInput) (*CommissionResponse, error) {
	item, err := h.svc.SettleCommission(ctx, in.ID)
	if err != nil {
		return nil, h.mapMutationError(ctx, "settle commission failed", err)
	}
	return &CommissionResponse{Body: item}, nil
}
