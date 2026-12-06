package admin

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"strings"
	"time"

	"github.com/danielgtaylor/huma/v2"
	"github.com/jackc/pgx/v5"

	"github.com/king-cigar/backend/internal/platform/auth"
	"github.com/king-cigar/backend/internal/sqlcgen"
)

// OperatorProfile describes the authenticated top-level operator without credentials.
type OperatorProfile struct {
	ID           int64     `json:"id" doc:"Admin user ID"`
	Email        string    `json:"email" doc:"Admin login email"`
	DisplayName  string    `json:"display_name" doc:"Admin display name"`
	IsSuperAdmin bool      `json:"is_super_admin" doc:"Whether account holds full Shopify-admin & agent permissions"`
	CreatedAt    time.Time `json:"created_at" doc:"Creation UTC timestamp"`
}

// OperatorCredentials binds super-admin email and password login payload.
type OperatorCredentials struct {
	Email    string `json:"email" format:"email" doc:"Super-admin email"`
	Password string `json:"password" minLength:"1" maxLength:"72" doc:"Super-admin password"`
}

// OperatorSession wraps signed bearer JWT and OperatorProfile.
type OperatorSession struct {
	Token string          `json:"token" doc:"Signed super-admin Bearer JWT"`
	Admin OperatorProfile `json:"admin" doc:"Authenticated super-admin profile"`
}

// OperatorLoginHTTPInput wraps OperatorCredentials.
type OperatorLoginHTTPInput struct {
	Body OperatorCredentials
}

// OperatorLoginResponse wraps OperatorSession.
type OperatorLoginResponse struct {
	Body OperatorSession
}

// OperatorMeHTTPInput binds Authorization bearer header.
type OperatorMeHTTPInput struct {
	Authorization string `header:"Authorization" required:"true" doc:"Super-admin Bearer JWT"`
}

// OperatorMeResponse wraps OperatorProfile.
type OperatorMeResponse struct {
	Body OperatorProfile
}

// NewHandlerWithAuth constructs an admin Handler with super-admin token authentication enabled.
func NewHandlerWithAuth(svc *Service, authMgr *auth.Manager, log *slog.Logger) *Handler {
	return &Handler{
		svc:     svc,
		authMgr: authMgr,
		log:     log,
	}
}

// RegisterAuth mounts /v1/auth/admin/login and /v1/admin/me onto api.
func (h *Handler) RegisterAuth(api huma.API) {
	huma.Register(api, huma.Operation{
		OperationID: "login-admin",
		Method:      http.MethodPost,
		Path:        "/v1/auth/admin/login",
		Summary:     "Authenticate top-level super administrator",
		Tags:        []string{"Admin Auth"},
	}, h.loginAdmin)

	huma.Register(api, huma.Operation{
		OperationID: "get-admin-me",
		Method:      http.MethodGet,
		Path:        "/v1/admin/me",
		Summary:     "Get authenticated super-admin profile",
		Tags:        []string{"Admin Auth"},
	}, h.getAdminMe)
}

func (h *Handler) loginAdmin(ctx context.Context, in *OperatorLoginHTTPInput) (*OperatorLoginResponse, error) {
	if h.svc == nil || h.svc.pool == nil || h.authMgr == nil {
		return nil, huma.Error401Unauthorized("admin authentication unavailable")
	}
	email := strings.ToLower(strings.TrimSpace(in.Body.Email))
	if email == "" || in.Body.Password == "" {
		return nil, huma.Error401Unauthorized("invalid email or password")
	}

	queries := sqlcgen.New(h.svc.pool)
	row, err := queries.GetAdminUserByEmail(ctx, email)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, huma.Error401Unauthorized("invalid email or password")
		}
		h.logError(ctx, "lookup admin user failed", err)
		return nil, huma.Error500InternalServerError("failed to authenticate admin")
	}

	if !row.IsSuperAdmin || !auth.VerifyPassword(in.Body.Password, row.PasswordHash) {
		return nil, huma.Error401Unauthorized("invalid email or password")
	}

	_ = queries.TouchAdminLastLogin(ctx, row.ID)

	token, err := h.authMgr.IssueToken(auth.Claims{
		Subject: row.ID,
		Role:    auth.RoleSuperAdmin,
		Email:   row.Email,
		Name:    row.DisplayName,
	})
	if err != nil {
		return nil, huma.Error500InternalServerError(fmt.Sprintf("issue token: %v", err))
	}

	return &OperatorLoginResponse{
		Body: OperatorSession{
			Token: token,
			Admin: OperatorProfile{
				ID:           row.ID,
				Email:        row.Email,
				DisplayName:  row.DisplayName,
				IsSuperAdmin: row.IsSuperAdmin,
				CreatedAt:    row.CreatedAt.UTC(),
			},
		},
	}, nil
}

func (h *Handler) getAdminMe(ctx context.Context, in *OperatorMeHTTPInput) (*OperatorMeResponse, error) {
	if h.svc == nil || h.svc.pool == nil || h.authMgr == nil {
		return nil, huma.Error401Unauthorized("admin authentication unavailable")
	}
	claims, err := h.authMgr.RequireRole(in.Authorization, auth.RoleSuperAdmin)
	if err != nil {
		return nil, huma.Error401Unauthorized("valid super-admin token required")
	}
	queries := sqlcgen.New(h.svc.pool)
	row, err := queries.GetAdminUserByID(ctx, claims.Subject)
	if err != nil {
		return nil, huma.Error401Unauthorized("admin account not found")
	}
	return &OperatorMeResponse{
		Body: OperatorProfile{
			ID:           row.ID,
			Email:        row.Email,
			DisplayName:  row.DisplayName,
			IsSuperAdmin: row.IsSuperAdmin,
			CreatedAt:    row.CreatedAt.UTC(),
		},
	}, nil
}
