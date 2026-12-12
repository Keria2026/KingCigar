package admin

import (
	"context"
	"net/http"

	"github.com/danielgtaylor/huma/v2"
)

// IDPathInput selects an entity by numeric path ID.
type IDPathInput struct {
	ID int64 `path:"id" minimum:"1"`
}

// ReturnListInput searches all tickets before paging the result.
type ReturnListInput struct {
	Query  string `query:"q" maxLength:"100"`
	Status string `query:"status" maxLength:"30"`
	Limit  int32  `query:"limit" default:"100" minimum:"1" maximum:"200"`
	Offset int32  `query:"offset" default:"0" minimum:"0"`
}

// CustomerHistoryInput pages historical orders independently of the customer's lifetime totals.
type CustomerHistoryInput struct {
	ID     int64 `path:"id" minimum:"1"`
	Limit  int32 `query:"limit" default:"50" minimum:"1" maximum:"100"`
	Offset int32 `query:"offset" default:"0" minimum:"0"`
}

// ListReturnsResponse wraps ReturnItem slice.
type ListReturnsResponse struct {
	Body struct {
		PendingCount int64        `json:"pending_count"`
		MatchedCount int64        `json:"matched_count"`
		Returns      []ReturnItem `json:"returns" nullable:"false"`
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
	Limit   int32  `query:"limit" default:"100" minimum:"1" maximum:"200"`
	Offset  int32  `query:"offset" default:"0" minimum:"0"`
	AgentID int64  `query:"agent_id" default:"0"`
	Status  string `query:"status" default:""`
}

// ListCommissionsResponse wraps CommissionItem slice.
type ListCommissionsResponse struct {
	Body struct {
		MatchedCount int64            `json:"matched_count"`
		Commissions  []CommissionItem `json:"commissions" nullable:"false"`
	}
}

// CommissionResponse wraps single CommissionItem.
type CommissionResponse struct {
	Body CommissionItem
}

// AgentReportInput filters and pages order lines, independently of full agent KPIs.
type AgentReportInput struct {
	ID     int64  `path:"id" minimum:"1"`
	Scope  string `query:"scope" default:"all" enum:"all,direct,team"`
	Status string `query:"status" default:"" maxLength:"30"`
	Limit  int32  `query:"limit" default:"100" minimum:"1" maximum:"200"`
	Offset int32  `query:"offset" default:"0" minimum:"0"`
}

// AgentReportResponse wraps AgentReport for order-level profit & commission analytics.
type AgentReportResponse struct {
	Body AgentReport
}

// RegisterShopifyOps mounts Shopify-grade catalog, inventory, CRM, marketing, theme, channel, and agent operations onto api.
func (h *Handler) RegisterShopifyOps(api huma.API) {
	h.registerPages(api)
	h.registerHomepageLayout(api)

	// Returns & RMA
	huma.Register(api, huma.Operation{OperationID: "list-admin-returns", Method: http.MethodGet, Path: "/v1/admin/returns", Summary: "List customer refund and exchange tickets", Tags: []string{"Admin Orders"}}, h.listReturns)
	huma.Register(api, huma.Operation{OperationID: "update-admin-return", Method: http.MethodPatch, Path: "/v1/admin/returns/{id}", Summary: "Approve, complete, or reject RMA return", Tags: []string{"Admin Orders"}}, h.updateReturn)

	// Customers CRM
	huma.Register(api, huma.Operation{OperationID: "list-admin-customers", Method: http.MethodGet, Path: "/v1/admin/customers", Summary: "List customer CRM profiles and spend metrics", Tags: []string{"Admin Customers"}}, h.listCustomers)
	huma.Register(api, huma.Operation{OperationID: "get-admin-customer", Method: http.MethodGet, Path: "/v1/admin/customers/{id}", Summary: "Get customer 360 detail and order history", Tags: []string{"Admin Customers"}}, h.getCustomer)
	huma.Register(api, huma.Operation{OperationID: "update-admin-customer", Method: http.MethodPatch, Path: "/v1/admin/customers/{id}", Summary: "Update customer CRM tags, notes, and bound agent", Tags: []string{"Admin Customers"}}, h.updateCustomer)
	huma.Register(api, huma.Operation{OperationID: "delete-admin-customer", Method: http.MethodDelete, Path: "/v1/admin/customers/{id}", DefaultStatus: http.StatusNoContent, Summary: "Delete customer account with zero historical orders", Tags: []string{"Admin Customers"}}, h.deleteCustomer)

	// Discounts
	huma.Register(api, huma.Operation{OperationID: "list-admin-discounts", Method: http.MethodGet, Path: "/v1/admin/discounts", Summary: "List promotional discount codes", Tags: []string{"Admin Marketing"}}, h.listDiscounts)
	huma.Register(api, huma.Operation{OperationID: "create-admin-discount", Method: http.MethodPost, Path: "/v1/admin/discounts", DefaultStatus: http.StatusCreated, Summary: "Create promotional discount", Tags: []string{"Admin Marketing"}}, h.createDiscount)
	huma.Register(api, huma.Operation{OperationID: "update-admin-discount", Method: http.MethodPatch, Path: "/v1/admin/discounts/{id}", Summary: "Update promotional discount", Tags: []string{"Admin Marketing"}}, h.updateDiscount)
	huma.Register(api, huma.Operation{OperationID: "delete-admin-discount", Method: http.MethodDelete, Path: "/v1/admin/discounts/{id}", DefaultStatus: http.StatusNoContent, Summary: "Delete promotional discount", Tags: []string{"Admin Marketing"}}, h.deleteDiscount)

	// Sales Channels
	huma.Register(api, huma.Operation{OperationID: "list-admin-channels", Method: http.MethodGet, Path: "/v1/admin/channels", Summary: "List sales channels and inventory sync rules", Tags: []string{"Admin Channels"}}, h.listChannels)
	huma.Register(api, huma.Operation{OperationID: "update-admin-channel", Method: http.MethodPatch, Path: "/v1/admin/channels/{code}", Summary: "Configure sales channel status and stock sync", Tags: []string{"Admin Channels"}}, h.updateChannel)

	// Super-Admin Agent Hierarchy & Commissions
	huma.Register(api, huma.Operation{OperationID: "list-admin-agents", Method: http.MethodGet, Path: "/v1/admin/agents", Summary: "List affiliate agent hierarchy", Tags: []string{"Admin Agents"}}, h.listAgents)
	huma.Register(api, huma.Operation{OperationID: "get-admin-agent-report", Method: http.MethodGet, Path: "/v1/admin/agents/{id}/report", Summary: "Get agent order-level revenue, cost, profit, and commission split report", Tags: []string{"Admin Agents"}}, h.getAgentReport)
	huma.Register(api, huma.Operation{OperationID: "create-admin-agent", Method: http.MethodPost, Path: "/v1/admin/agents", DefaultStatus: http.StatusCreated, Summary: "Create root or child affiliate agent", Tags: []string{"Admin Agents"}}, h.createAgent)
	huma.Register(api, huma.Operation{OperationID: "update-admin-agent", Method: http.MethodPatch, Path: "/v1/admin/agents/{id}", Summary: "Update agent commission rates or status", Tags: []string{"Admin Agents"}}, h.updateAgent)
	huma.Register(api, huma.Operation{OperationID: "delete-admin-agent", Method: http.MethodDelete, Path: "/v1/admin/agents/{id}", DefaultStatus: http.StatusNoContent, Summary: "Delete affiliate agent with no sub-agents, orders, or commissions", Tags: []string{"Admin Agents"}}, h.deleteAgent)
	huma.Register(api, huma.Operation{OperationID: "list-admin-commissions", Method: http.MethodGet, Path: "/v1/admin/commissions", Summary: "List all affiliate commissions across hierarchy", Tags: []string{"Admin Agents"}}, h.listCommissions)
	huma.Register(api, huma.Operation{OperationID: "settle-admin-commission", Method: http.MethodPost, Path: "/v1/admin/commissions/{id}/settle", Summary: "Mark available commission as settled", Tags: []string{"Admin Agents"}}, h.settleCommission)
}

func (h *Handler) listReturns(ctx context.Context, in *ReturnListInput) (*ListReturnsResponse, error) {
	items, matched, pending, err := h.svc.ListReturns(ctx, *in)
	if err != nil {
		return nil, h.mapMutationError(ctx, "list returns failed", err)
	}
	resp := &ListReturnsResponse{}
	resp.Body.Returns = items
	resp.Body.MatchedCount = matched
	resp.Body.PendingCount = pending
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

func (h *Handler) getCustomer(ctx context.Context, in *CustomerHistoryInput) (*CustomerDetailResponse, error) {
	detail, err := h.svc.GetCustomerDetail(ctx, in.ID, in.Limit, in.Offset)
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

func (h *Handler) getAgentReport(ctx context.Context, in *AgentReportInput) (*AgentReportResponse, error) {
	report, err := h.svc.GetAgentReport(ctx, *in)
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
	items, count, err := h.svc.listCommissions(ctx, *in, 0)
	if err != nil {
		return nil, h.mapMutationError(ctx, "list commissions failed", err)
	}
	resp := &ListCommissionsResponse{}
	resp.Body.MatchedCount = count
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

func (h *Handler) deleteCustomer(ctx context.Context, in *IDPathInput) (*struct{}, error) {
	if err := h.svc.DeleteCustomer(ctx, in.ID); err != nil {
		return nil, h.mapMutationError(ctx, "delete customer failed", err)
	}
	return nil, nil
}

func (h *Handler) deleteAgent(ctx context.Context, in *IDPathInput) (*struct{}, error) {
	if err := h.svc.DeleteAgent(ctx, in.ID); err != nil {
		return nil, h.mapMutationError(ctx, "delete agent failed", err)
	}
	return nil, nil
}
