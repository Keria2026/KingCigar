package admin

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"slices"
	"strings"
	"time"

	"github.com/danielgtaylor/huma/v2"
	"github.com/jackc/pgx/v5"

	"github.com/king-cigar/backend/internal/platform/auth"
	"github.com/king-cigar/backend/internal/sqlcgen"
)

// OperatorProfile describes the authenticated admin console account and its effective RBAC permissions.
type OperatorProfile struct {
	ID           int64      `json:"id" doc:"Admin user ID"`
	Email        string     `json:"email" doc:"Admin login email"`
	DisplayName  string     `json:"display_name" doc:"Admin display name"`
	IsSuperAdmin bool       `json:"is_super_admin" doc:"Whether account holds unrestricted super-admin permissions"`
	IsActive     bool       `json:"is_active" doc:"Whether operator account is active"`
	RoleID       int64      `json:"role_id" doc:"Assigned RBAC role ID"`
	RoleCode     string     `json:"role_code" doc:"Assigned RBAC role code"`
	RoleName     string     `json:"role_name" doc:"Assigned RBAC role display name"`
	Permissions  []string   `json:"permissions" nullable:"false" doc:"Granted fine-grained permission scopes"`
	LastLoginAt  *time.Time `json:"last_login_at,omitempty" doc:"Last successful login UTC timestamp"`
	CreatedAt    time.Time  `json:"created_at" doc:"Creation UTC timestamp"`
}

// OperatorCredentials binds admin email and password login payload.
type OperatorCredentials struct {
	Email    string `json:"email" format:"email" doc:"Admin account email"`
	Password string `json:"password" minLength:"1" maxLength:"72" doc:"Admin account password"`
}

// OperatorSession wraps signed bearer JWT and OperatorProfile.
type OperatorSession struct {
	Token string          `json:"token" doc:"Signed admin Bearer JWT"`
	Admin OperatorProfile `json:"admin" doc:"Authenticated admin profile and RBAC permissions"`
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
	Authorization string `header:"Authorization" required:"true" doc:"Admin Bearer JWT"`
}

// OperatorMeResponse wraps OperatorProfile.
type OperatorMeResponse struct {
	Body OperatorProfile
}

// NewHandlerWithAuth constructs an admin Handler with RBAC token authentication enabled.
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
		Summary:     "Authenticate admin operator",
		Tags:        []string{"Admin Auth"},
	}, h.loginAdmin)

	huma.Register(api, huma.Operation{
		OperationID: "get-admin-me",
		Method:      http.MethodGet,
		Path:        "/v1/admin/me",
		Summary:     "Get authenticated admin profile and effective permissions",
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

	if !auth.VerifyPassword(in.Body.Password, row.PasswordHash) {
		return nil, huma.Error401Unauthorized("invalid email or password")
	}
	if !row.IsActive {
		return nil, huma.Error403Forbidden("admin account is disabled")
	}

	_ = queries.TouchAdminLastLogin(ctx, row.ID)
	now := time.Now().UTC()
	row.LastLoginAt.Time = now
	row.LastLoginAt.Valid = true

	profile := operatorProfileFromFields(
		row.ID,
		row.Email,
		row.DisplayName,
		row.IsSuperAdmin,
		row.IsActive,
		row.RoleID,
		row.RoleCode,
		row.RoleName,
		row.RolePermissions,
		row.LastLoginAt,
		row.CreatedAt,
	)

	tokenRole := auth.RoleAdmin
	if profile.IsSuperAdmin {
		tokenRole = auth.RoleSuperAdmin
	}

	token, err := h.authMgr.IssueToken(auth.Claims{
		Subject:      profile.ID,
		Role:         tokenRole,
		RoleID:       profile.RoleID,
		RoleCode:     profile.RoleCode,
		IsSuperAdmin: profile.IsSuperAdmin,
		Permissions:  profile.Permissions,
		Email:        profile.Email,
		Name:         profile.DisplayName,
	})
	if err != nil {
		return nil, huma.Error500InternalServerError(fmt.Sprintf("issue token: %v", err))
	}

	return &OperatorLoginResponse{
		Body: OperatorSession{
			Token: token,
			Admin: profile,
		},
	}, nil
}

func (h *Handler) getAdminMe(ctx context.Context, in *OperatorMeHTTPInput) (*OperatorMeResponse, error) {
	if h.svc == nil || h.svc.pool == nil || h.authMgr == nil {
		return nil, huma.Error401Unauthorized("admin authentication unavailable")
	}
	claims, err := h.authMgr.RequireRole(in.Authorization, auth.RoleSuperAdmin, auth.RoleAdmin)
	if err != nil {
		return nil, huma.Error401Unauthorized("valid admin token required")
	}
	profile, err := h.svc.ResolveAdminAccess(ctx, claims.Subject)
	if err != nil {
		return nil, huma.Error401Unauthorized("admin account unavailable or disabled")
	}
	return &OperatorMeResponse{Body: profile}, nil
}

func normalizeEffectivePermissions(isSuperAdmin bool, rolePermissions []string) []string {
	if isSuperAdmin || slices.Contains(rolePermissions, auth.PermissionWildcard) {
		return []string{auth.PermissionWildcard}
	}
	seen := make(map[string]struct{}, len(rolePermissions))
	out := make([]string, 0, len(rolePermissions))
	for _, perm := range rolePermissions {
		cleaned := strings.TrimSpace(perm)
		if cleaned == "" {
			continue
		}
		if _, ok := seen[cleaned]; ok {
			continue
		}
		seen[cleaned] = struct{}{}
		out = append(out, cleaned)
	}
	return out
}
