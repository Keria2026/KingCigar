package agent

import (
	"context"
	"errors"
	"log/slog"
	"net/http"

	"github.com/danielgtaylor/huma/v2"

	"github.com/king-cigar/backend/internal/platform/auth"
)

// LoginHTTPInput binds partner login JSON payload.
type LoginHTTPInput struct {
	Body PartnerCredentials
}

// LoginResponse wraps LoginResult.
type LoginResponse struct {
	Body LoginResult
}

// AuthHeaderInput binds required Bearer header for partner routes.
type AuthHeaderInput struct {
	Authorization string `header:"Authorization" required:"true" doc:"Partner Bearer JWT"`
}

// LedgerInput pages the authenticated partner's order or commission history.
type LedgerInput struct {
	Authorization string `header:"Authorization" required:"true"`
	Limit         int32  `query:"limit" default:"100" minimum:"1" maximum:"200"`
	Offset        int32  `query:"offset" default:"0" minimum:"0"`
}

// OverviewHTTPResponse wraps OverviewResponse.
type OverviewHTTPResponse struct {
	Body OverviewResponse
}

// CustomersResponse wraps bound customer rows.
type CustomersResponse struct {
	Body struct {
		Customers []BoundCustomer `json:"customers" nullable:"false" doc:"Permanently bound customers"`
	}
}

// OrdersResponse wraps attributed orders.
type OrdersResponse struct {
	Body struct {
		MatchedCount int64             `json:"matched_count"`
		Orders       []AttributedOrder `json:"orders" nullable:"false" doc:"Direct and downstream team orders"`
	}
}

// CommissionsResponse wraps agent commission ledger entries.
type CommissionsResponse struct {
	Body struct {
		MatchedCount int64           `json:"matched_count"`
		Commissions  []CommissionRow `json:"commissions" nullable:"false" doc:"Agent commission ledger"`
	}
}

// SubAgentsResponse wraps direct sub-agents list.
type SubAgentsResponse struct {
	Body struct {
		SubAgents []SubAgentSummary `json:"sub_agents" nullable:"false" doc:"direct sub-agents under this master partner"`
	}
}

// CreateSubAgentHTTPInput binds partner bearer header and new direct sub-agent payload.
type CreateSubAgentHTTPInput struct {
	Authorization string `header:"Authorization" required:"true" doc:"Partner Bearer JWT"`
	Body          CreateSubAgentInput
}

// ProfileResponse wraps Profile.
type ProfileResponse struct {
	Body Profile
}

// Handler mounts partner portal Huma endpoints.
type Handler struct {
	svc     *Service
	authMgr *auth.Manager
	log     *slog.Logger
}

// NewHandler constructs a partner agent Handler.
func NewHandler(svc *Service, authMgr *auth.Manager, log *slog.Logger) *Handler {
	return &Handler{
		svc:     svc,
		authMgr: authMgr,
		log:     log,
	}
}

// Register mounts /v1/auth/agent/login and /v1/agent/* routes on api.
func (h *Handler) Register(api huma.API) {
	h.registerSettlementHistory(api)
	huma.Register(api, huma.Operation{
		OperationID: "login-agent",
		Method:      http.MethodPost,
		Path:        "/v1/auth/agent/login",
		Summary:     "Partner agent login with email and password",
		Tags:        []string{"Partner Agent"},
	}, h.login)

	huma.Register(api, huma.Operation{
		OperationID: "get-agent-overview",
		Method:      http.MethodGet,
		Path:        "/v1/agent/overview",
		Summary:     "Get partner overview KPIs, referral query param, and commission balances",
		Tags:        []string{"Partner Agent"},
	}, h.overview)

	huma.Register(api, huma.Operation{
		OperationID: "list-agent-customers",
		Method:      http.MethodGet,
		Path:        "/v1/agent/customers",
		Summary:     "List customers permanently bound to this partner",
		Tags:        []string{"Partner Agent"},
	}, h.customers)

	huma.Register(api, huma.Operation{
		OperationID: "list-agent-orders",
		Method:      http.MethodGet,
		Path:        "/v1/agent/orders",
		Summary:     "List orders placed by direct customers and downstream team",
		Tags:        []string{"Partner Agent"},
	}, h.orders)

	huma.Register(api, huma.Operation{
		OperationID: "list-agent-commissions",
		Method:      http.MethodGet,
		Path:        "/v1/agent/commissions",
		Summary:     "List direct and upstream commission ledger entries",
		Tags:        []string{"Partner Agent"},
	}, h.commissions)

	huma.Register(api, huma.Operation{
		OperationID: "list-agent-sub-agents",
		Method:      http.MethodGet,
		Path:        "/v1/agent/sub-agents",
		Summary:     "List direct sub-agents of the authenticated partner",
		Tags:        []string{"Partner Agent"},
	}, h.subAgents)

	huma.Register(api, huma.Operation{
		OperationID:   "create-agent-sub-agent",
		Method:        http.MethodPost,
		Path:          "/v1/agent/sub-agents",
		DefaultStatus: http.StatusCreated,
		Summary:       "Create a direct sub-agent under the authenticated partner",
		Tags:          []string{"Partner Agent"},
	}, h.createSubAgent)

	huma.Register(api, huma.Operation{OperationID: "set-sub-agent-allocation", Method: http.MethodPatch, Path: "/v1/agent/sub-agents/{id}", Summary: "Allocate a commission rate to a direct sub-agent", Tags: []string{"Partner Agent"}}, func(ctx context.Context, in *struct {
		AuthHeaderInput
		ID   int64 `path:"id" minimum:"1"`
		Body struct {
			Rate int32 `json:"direct_commission_bps" minimum:"0" maximum:"10000"`
		}
	}) (*struct{}, error) {
		claims, err := h.activeAgent(ctx, in.Authorization)
		if err != nil {
			return nil, huma.Error401Unauthorized("partner authentication required")
		}
		if err = h.svc.SetChildRate(ctx, claims.Subject, in.ID, in.Body.Rate); err != nil {
			return nil, h.mapError(ctx, "update child rate", err)
		}
		return nil, nil
	})
}

func (h *Handler) login(ctx context.Context, in *LoginHTTPInput) (*LoginResponse, error) {
	res, err := h.svc.Login(ctx, in.Body)
	if err != nil {
		return nil, h.mapError(ctx, "agent login failed", err)
	}
	return &LoginResponse{Body: res}, nil
}

func (h *Handler) overview(ctx context.Context, in *AuthHeaderInput) (*OverviewHTTPResponse, error) {
	claims, err := h.activeAgent(ctx, in.Authorization)
	if err != nil {
		return nil, huma.Error401Unauthorized("partner authentication required")
	}
	res, err := h.svc.Overview(ctx, claims.Subject)
	if err != nil {
		return nil, h.mapError(ctx, "agent overview failed", err)
	}
	return &OverviewHTTPResponse{Body: res}, nil
}

func (h *Handler) customers(ctx context.Context, in *AuthHeaderInput) (*CustomersResponse, error) {
	claims, err := h.activeAgent(ctx, in.Authorization)
	if err != nil {
		return nil, huma.Error401Unauthorized("partner authentication required")
	}
	list, err := h.svc.ListCustomers(ctx, claims.Subject)
	if err != nil {
		return nil, h.mapError(ctx, "list agent customers failed", err)
	}
	resp := &CustomersResponse{}
	resp.Body.Customers = list
	return resp, nil
}

func (h *Handler) orders(ctx context.Context, in *LedgerInput) (*OrdersResponse, error) {
	claims, err := h.activeAgent(ctx, in.Authorization)
	if err != nil {
		return nil, huma.Error401Unauthorized("partner authentication required")
	}
	list, count, err := h.svc.ListOrders(ctx, claims.Subject, in.Limit, in.Offset)
	if err != nil {
		return nil, h.mapError(ctx, "list agent orders failed", err)
	}
	resp := &OrdersResponse{}
	resp.Body.MatchedCount = count
	resp.Body.Orders = list
	return resp, nil
}

func (h *Handler) commissions(ctx context.Context, in *LedgerInput) (*CommissionsResponse, error) {
	claims, err := h.activeAgent(ctx, in.Authorization)
	if err != nil {
		return nil, huma.Error401Unauthorized("partner authentication required")
	}
	list, count, err := h.svc.ListCommissions(ctx, claims.Subject, in.Limit, in.Offset)
	if err != nil {
		return nil, h.mapError(ctx, "list agent commissions failed", err)
	}
	resp := &CommissionsResponse{}
	resp.Body.MatchedCount = count
	resp.Body.Commissions = list
	return resp, nil
}

func (h *Handler) subAgents(ctx context.Context, in *AuthHeaderInput) (*SubAgentsResponse, error) {
	claims, err := h.activeAgent(ctx, in.Authorization)
	if err != nil {
		return nil, huma.Error401Unauthorized("partner authentication required")
	}
	list, err := h.svc.ListSubAgents(ctx, claims.Subject)
	if err != nil {
		return nil, h.mapError(ctx, "list sub-agents failed", err)
	}
	resp := &SubAgentsResponse{}
	resp.Body.SubAgents = list
	return resp, nil
}

func (h *Handler) createSubAgent(ctx context.Context, in *CreateSubAgentHTTPInput) (*ProfileResponse, error) {
	claims, err := h.activeAgent(ctx, in.Authorization)
	if err != nil {
		return nil, huma.Error401Unauthorized("partner authentication required")
	}
	created, err := h.svc.CreateSubAgent(ctx, claims.Subject, in.Body)
	if err != nil {
		return nil, h.mapError(ctx, "create sub-agent failed", err)
	}
	return &ProfileResponse{Body: created}, nil
}

func (h *Handler) activeAgent(ctx context.Context, authorization string) (auth.Claims, error) {
	claims, err := h.authMgr.RequireRole(authorization, auth.RoleAgent)
	if err != nil {
		return auth.Claims{}, err
	}
	if err := h.svc.requireActiveAgent(ctx, claims.Subject); err != nil {
		return auth.Claims{}, err
	}
	return claims, nil
}

func (h *Handler) mapError(ctx context.Context, msg string, err error) error {
	switch {
	case errors.Is(err, ErrInvalidCredentials):
		return huma.Error401Unauthorized("invalid email or password")
	case errors.Is(err, ErrForbiddenAction):
		return huma.Error403Forbidden(err.Error())
	case errors.Is(err, ErrInvalidInput):
		return huma.Error422UnprocessableEntity(err.Error())
	case errors.Is(err, ErrConflict):
		return huma.Error409Conflict(err.Error())
	case errors.Is(err, ErrNotFound):
		return huma.Error404NotFound(err.Error())
	default:
		if h.log != nil {
			h.log.ErrorContext(ctx, msg, slog.String("module", "agent"), slog.Any("err", err))
		}
		return huma.Error500InternalServerError("internal server error")
	}
}
