package account

import (
	"context"
	"errors"
	"log/slog"
	"net/http"

	"github.com/danielgtaylor/huma/v2"

	"github.com/king-cigar/backend/internal/platform/auth"
	"github.com/king-cigar/backend/internal/platform/captcha"
)

// RegisterHTTPInput binds sign-up JSON payload.
type RegisterHTTPInput struct {
	Body RegisterInput
}

// VerificationHTTPInput binds the registration email address and the human-verification token.
type VerificationHTTPInput struct {
	Body struct {
		Email        string `json:"email" format:"email" maxLength:"254"`
		CaptchaToken string `json:"captcha_token" maxLength:"2048" doc:"Challenge widget token; required when human verification is enabled"`
	}
}

// LoginHTTPInput binds email+password login JSON payload.
type LoginHTTPInput struct {
	Body LoginInput
}

// AuthResponse wraps signed token and CustomerProfile.
type AuthResponse struct {
	Body AuthResult
}

// ProfileHTTPInput binds Authorization bearer header.
type ProfileHTTPInput struct {
	Authorization string `header:"Authorization" required:"true" doc:"Customer Bearer JWT"`
}

// UpdateProfileHTTPInput binds Authorization header and profile update body.
type UpdateProfileHTTPInput struct {
	Authorization string `header:"Authorization" required:"true" doc:"Customer Bearer JWT"`
	Body          UpdateProfileInput
}

// ProfileResponse wraps CustomerProfile.
type ProfileResponse struct {
	Body CustomerProfile
}

// OrderHistoryInput binds paging and optional after-sales filtering.
type OrderHistoryInput struct {
	Authorization string `header:"Authorization" required:"true"`
	Limit         int32  `query:"limit" default:"50" minimum:"1" maximum:"100"`
	Offset        int32  `query:"offset" default:"0" minimum:"0"`
	WithReturns   bool   `query:"with_returns" default:"false"`
}

// OrdersResponse wraps CustomerOrdersResult.
type OrdersResponse struct {
	Body CustomerOrdersResult
}

// RequestReturnHTTPInput binds order path parameter and return request payload.
type RequestReturnHTTPInput struct {
	Authorization string `header:"Authorization" required:"true" doc:"Customer Bearer JWT"`
	OrderNumber   string `path:"order_number" minLength:"4" doc:"Target order number"`
	Body          CreateReturnInput
}

// ReturnResponse wraps ReturnRequestSummary.
type ReturnResponse struct {
	Body ReturnRequestSummary
}

// Handler registers storefront customer account & linked order endpoints onto Huma.
type Handler struct {
	svc     *Service
	authMgr *auth.Manager
	captcha captcha.Verifier
	log     *slog.Logger
}

// NewHandler constructs a customer account Handler.
func NewHandler(svc *Service, authMgr *auth.Manager, human captcha.Verifier, log *slog.Logger) *Handler {
	return &Handler{
		svc:     svc,
		authMgr: authMgr,
		captcha: human,
		log:     log,
	}
}

// Register mounts /v1/auth/customer/* and /v1/customer/* endpoints onto api.
func (h *Handler) Register(api huma.API) {
	huma.Register(api, huma.Operation{
		OperationID: "send-customer-verification", Method: http.MethodPost,
		Path: "/v1/auth/customer/verification", DefaultStatus: http.StatusNoContent,
		Summary: "Send a registration verification email", Tags: []string{"Customer Auth"},
	}, h.sendVerification)

	huma.Register(api, huma.Operation{
		OperationID:   "register-customer",
		Method:        http.MethodPost,
		Path:          "/v1/auth/customer/register",
		DefaultStatus: http.StatusCreated,
		Summary:       "Register customer account with email, password, and optional referral code",
		Tags:          []string{"Customer Auth"},
	}, h.register)

	huma.Register(api, huma.Operation{
		OperationID: "login-customer",
		Method:      http.MethodPost,
		Path:        "/v1/auth/customer/login",
		Summary:     "Authenticate customer using email and password",
		Tags:        []string{"Customer Auth"},
	}, h.login)

	huma.Register(api, huma.Operation{
		OperationID: "get-customer-profile",
		Method:      http.MethodGet,
		Path:        "/v1/customer/me",
		Summary:     "Get authenticated customer profile and bound agent referral code",
		Tags:        []string{"Customer Auth"},
	}, h.getProfile)

	huma.Register(api, huma.Operation{
		OperationID: "update-customer-profile",
		Method:      http.MethodPatch,
		Path:        "/v1/customer/me",
		Summary:     "Update customer contact info and default Haitao shipping address",
		Tags:        []string{"Customer Auth"},
	}, h.updateProfile)

	huma.Register(api, huma.Operation{
		OperationID: "list-customer-orders",
		Method:      http.MethodGet,
		Path:        "/v1/customer/orders",
		Summary:     "List customer linked orders and after-sales return requests",
		Tags:        []string{"Customer Auth"},
	}, h.listOrders)

	huma.Register(api, huma.Operation{
		OperationID:   "create-customer-return",
		Method:        http.MethodPost,
		Path:          "/v1/customer/orders/{order_number}/returns",
		DefaultStatus: http.StatusCreated,
		Summary:       "Submit return or exchange request for an owned order",
		Tags:          []string{"Customer Auth"},
	}, h.requestReturn)
}

func (h *Handler) sendVerification(ctx context.Context, in *VerificationHTTPInput) (*struct{}, error) {
	if err := h.captcha.Verify(ctx, in.Body.CaptchaToken); err != nil {
		if errors.Is(err, captcha.ErrRejected) {
			return nil, huma.Error422UnprocessableEntity("human verification failed, please try again")
		}
		if h.log != nil {
			h.log.ErrorContext(ctx, "captcha verification unavailable", slog.String("module", "account"), slog.Any("err", err))
		}
		return nil, huma.Error503ServiceUnavailable("human verification is temporarily unavailable")
	}
	if err := h.svc.SendVerification(ctx, in.Body.Email); err != nil {
		if errors.Is(err, ErrVerificationRate) {
			return nil, huma.Error429TooManyRequests(err.Error())
		}
		return nil, h.mapError(ctx, "send customer verification failed", err)
	}
	return nil, nil
}

func (h *Handler) register(ctx context.Context, in *RegisterHTTPInput) (*AuthResponse, error) {
	res, err := h.svc.Register(ctx, in.Body)
	if err != nil {
		return nil, h.mapError(ctx, "customer register failed", err)
	}
	return &AuthResponse{Body: res}, nil
}

func (h *Handler) login(ctx context.Context, in *LoginHTTPInput) (*AuthResponse, error) {
	res, err := h.svc.Login(ctx, in.Body)
	if err != nil {
		return nil, h.mapError(ctx, "customer login failed", err)
	}
	return &AuthResponse{Body: res}, nil
}

func (h *Handler) getProfile(ctx context.Context, in *ProfileHTTPInput) (*ProfileResponse, error) {
	claims, err := h.authMgr.RequireRole(in.Authorization, auth.RoleCustomer)
	if err != nil {
		return nil, huma.Error401Unauthorized("valid customer login required")
	}
	profile, err := h.svc.GetProfile(ctx, claims.Subject)
	if err != nil {
		return nil, h.mapError(ctx, "get customer profile failed", err)
	}
	return &ProfileResponse{Body: profile}, nil
}

func (h *Handler) updateProfile(ctx context.Context, in *UpdateProfileHTTPInput) (*ProfileResponse, error) {
	claims, err := h.authMgr.RequireRole(in.Authorization, auth.RoleCustomer)
	if err != nil {
		return nil, huma.Error401Unauthorized("valid customer login required")
	}
	profile, err := h.svc.UpdateProfile(ctx, claims.Subject, in.Body)
	if err != nil {
		return nil, h.mapError(ctx, "update customer profile failed", err)
	}
	return &ProfileResponse{Body: profile}, nil
}

func (h *Handler) listOrders(ctx context.Context, in *OrderHistoryInput) (*OrdersResponse, error) {
	claims, err := h.authMgr.RequireRole(in.Authorization, auth.RoleCustomer)
	if err != nil {
		return nil, huma.Error401Unauthorized("valid customer login required")
	}
	res, err := h.svc.ListOrders(ctx, claims.Subject, in.Limit, in.Offset, in.WithReturns)
	if err != nil {
		return nil, h.mapError(ctx, "list customer orders failed", err)
	}
	return &OrdersResponse{Body: res}, nil
}

func (h *Handler) requestReturn(ctx context.Context, in *RequestReturnHTTPInput) (*ReturnResponse, error) {
	claims, err := h.authMgr.RequireRole(in.Authorization, auth.RoleCustomer)
	if err != nil {
		return nil, huma.Error401Unauthorized("valid customer login required")
	}
	ret, err := h.svc.RequestReturn(ctx, claims.Subject, in.OrderNumber, in.Body)
	if err != nil {
		return nil, h.mapError(ctx, "create customer return failed", err)
	}
	return &ReturnResponse{Body: ret}, nil
}

func (h *Handler) mapError(ctx context.Context, msg string, err error) error {
	switch {
	case errors.Is(err, ErrInvalidCredentials):
		return huma.Error401Unauthorized("invalid email or password")
	case errors.Is(err, ErrInvalidInput), errors.Is(err, ErrInvalidVerificationCode):
		return huma.Error422UnprocessableEntity(err.Error())
	case errors.Is(err, ErrEmailTaken), errors.Is(err, ErrConflict):
		return huma.Error409Conflict(err.Error())
	case errors.Is(err, ErrNotFound):
		return huma.Error404NotFound(err.Error())
	default:
		if h.log != nil {
			h.log.ErrorContext(ctx, msg, slog.String("module", "account"), slog.Any("err", err))
		}
		return huma.Error500InternalServerError("internal server error")
	}
}
