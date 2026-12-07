package admin

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"regexp"
	"slices"
	"strings"
	"time"

	"github.com/danielgtaylor/huma/v2"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"github.com/king-cigar/backend/internal/platform/auth"
	"github.com/king-cigar/backend/internal/sqlcgen"
)

var roleCodePattern = regexp.MustCompile(`^[a-z][a-z0-9_]{1,47}$`)

// RoleItem represents an admin RBAC role and its assigned fine-grained permission scopes.
type RoleItem struct {
	ID          int64     `json:"id" doc:"Role ID"`
	Code        string    `json:"code" doc:"Immutable role identifier code"`
	Name        string    `json:"name" doc:"Role display name"`
	Description string    `json:"description" doc:"Role scope summary"`
	Permissions []string  `json:"permissions" nullable:"false" doc:"Granted permission keys"`
	IsSystem    bool      `json:"is_system" doc:"Whether this is a protected built-in role"`
	StaffCount  int64     `json:"staff_count" doc:"Number of admin accounts assigned to this role"`
	CreatedAt   time.Time `json:"created_at" doc:"Creation UTC timestamp"`
	UpdatedAt   time.Time `json:"updated_at" doc:"Last update UTC timestamp"`
}

// CreateRoleInput creates a custom admin role with explicit permission scopes.
type CreateRoleInput struct {
	Code        string   `json:"code" minLength:"2" maxLength:"48" doc:"Lowercase identifier (a-z, 0-9, underscore)"`
	Name        string   `json:"name" minLength:"2" maxLength:"80" doc:"Role display name"`
	Description string   `json:"description" maxLength:"240" doc:"Optional role description"`
	Permissions []string `json:"permissions" minItems:"1" nullable:"false" doc:"Granted admin permission scopes"`
}

// UpdateRoleInput updates a custom role's display name, description, and permission scopes.
type UpdateRoleInput struct {
	Name        string   `json:"name" minLength:"2" maxLength:"80" doc:"Role display name"`
	Description string   `json:"description" maxLength:"240" doc:"Optional role description"`
	Permissions []string `json:"permissions" minItems:"1" nullable:"false" doc:"Granted admin permission scopes"`
}

// StaffItem describes an admin console staff account and its role assignment.
type StaffItem struct {
	ID           int64      `json:"id" doc:"Admin user ID"`
	Email        string     `json:"email" doc:"Admin login email"`
	DisplayName  string     `json:"display_name" doc:"Admin display name"`
	RoleID       int64      `json:"role_id" doc:"Assigned RBAC role ID"`
	RoleCode     string     `json:"role_code" doc:"Assigned RBAC role code"`
	RoleName     string     `json:"role_name" doc:"Assigned RBAC role display name"`
	Permissions  []string   `json:"permissions" nullable:"false" doc:"Effective granted permissions"`
	IsSuperAdmin bool       `json:"is_super_admin" doc:"Whether account holds full super-admin access"`
	IsActive     bool       `json:"is_active" doc:"Whether account can log in"`
	LastLoginAt  *time.Time `json:"last_login_at,omitempty" doc:"Last login UTC timestamp"`
	CreatedAt    time.Time  `json:"created_at" doc:"Creation UTC timestamp"`
}

// CreateStaffInput creates a new admin console operator account assigned to an RBAC role.
type CreateStaffInput struct {
	Email       string `json:"email" format:"email" doc:"Login email"`
	Password    string `json:"password" minLength:"6" maxLength:"72" doc:"Initial login password"`
	DisplayName string `json:"display_name" minLength:"2" maxLength:"100" doc:"Operator display name"`
	RoleID      int64  `json:"role_id" minimum:"1" doc:"Assigned RBAC role ID"`
	IsActive    bool   `json:"is_active" default:"true" doc:"Whether account is enabled"`
}

// UpdateStaffInput updates an admin operator's display name, role, active state, or optional password.
type UpdateStaffInput struct {
	DisplayName string `json:"display_name" minLength:"2" maxLength:"100" doc:"Operator display name"`
	RoleID      int64  `json:"role_id" minimum:"1" doc:"Assigned RBAC role ID"`
	IsActive    bool   `json:"is_active" doc:"Whether account is enabled"`
	NewPassword string `json:"new_password" maxLength:"72" doc:"Optional password replacement"`
}

// RolesOverviewResponse returns configured RBAC roles alongside the assignable permission catalog.
type RolesOverviewResponse struct {
	Body struct {
		Roles             []RoleItem                  `json:"roles" nullable:"false" doc:"Configured admin RBAC roles"`
		PermissionCatalog []auth.PermissionDefinition `json:"permission_catalog" nullable:"false" doc:"Canonical assignable permission scopes"`
	}
}

// CreateRoleHTTPInput wraps CreateRoleInput.
type CreateRoleHTTPInput struct {
	Body CreateRoleInput
}

// UpdateRoleHTTPInput binds path role ID and UpdateRoleInput.
type UpdateRoleHTTPInput struct {
	ID   int64 `path:"id" minimum:"1" doc:"Target role ID"`
	Body UpdateRoleInput
}

// RoleResponse wraps a single RoleItem.
type RoleResponse struct {
	Body RoleItem
}

// StaffListResponse returns all admin console operator accounts.
type StaffListResponse struct {
	Body struct {
		Staff []StaffItem `json:"staff" nullable:"false" doc:"Configured admin console staff accounts"`
	}
}

// CreateStaffHTTPInput wraps CreateStaffInput.
type CreateStaffHTTPInput struct {
	Body CreateStaffInput
}

// UpdateStaffHTTPInput binds path staff ID and UpdateStaffInput.
type UpdateStaffHTTPInput struct {
	ID   int64 `path:"id" minimum:"1" doc:"Target admin user ID"`
	Body UpdateStaffInput
}

// StaffResponse wraps a single StaffItem.
type StaffResponse struct {
	Body StaffItem
}

// ResolveAdminAccess loads an active admin operator's live role and permissions from PostgreSQL.
func (s *Service) ResolveAdminAccess(ctx context.Context, adminUserID int64) (OperatorProfile, error) {
	if s.pool == nil || adminUserID <= 0 {
		return OperatorProfile{}, ErrNotFound
	}
	row, err := sqlcgen.New(s.pool).GetAdminUserByID(ctx, adminUserID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return OperatorProfile{}, ErrNotFound
		}
		return OperatorProfile{}, fmt.Errorf("resolve admin user %d: %w", adminUserID, err)
	}
	if !row.IsActive {
		return OperatorProfile{}, ErrNotFound
	}
	return operatorProfileFromFields(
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
	), nil
}

// ListRoles lists all admin roles alongside staff assignment counts.
func (s *Service) ListRoles(ctx context.Context) ([]RoleItem, error) {
	if s.pool == nil {
		return make([]RoleItem, 0), nil
	}
	rows, err := sqlcgen.New(s.pool).ListAdminRoles(ctx)
	if err != nil {
		return nil, fmt.Errorf("list admin roles: %w", err)
	}
	out := make([]RoleItem, 0, len(rows))
	for _, r := range rows {
		out = append(out, RoleItem{
			ID:          r.ID,
			Code:        r.Code,
			Name:        r.Name,
			Description: r.Description,
			Permissions: nonNilSlice(r.Permissions),
			IsSystem:    r.IsSystem,
			StaffCount:  r.StaffCount,
			CreatedAt:   r.CreatedAt.UTC(),
			UpdatedAt:   r.UpdatedAt.UTC(),
		})
	}
	return out, nil
}

// CreateRole creates a custom RBAC role after validating role code and permission scopes.
func (s *Service) CreateRole(ctx context.Context, in CreateRoleInput) (RoleItem, error) {
	if s.pool == nil {
		return RoleItem{}, ErrNotFound
	}
	code := strings.ToLower(strings.TrimSpace(in.Code))
	if !roleCodePattern.MatchString(code) || code == auth.RoleSuperAdmin {
		return RoleItem{}, fmt.Errorf("%w: role code must match ^[a-z][a-z0-9_]{1,47}$ and cannot reserve super_admin", ErrInvalidInput)
	}
	name := strings.TrimSpace(in.Name)
	if len(name) < 2 {
		return RoleItem{}, fmt.Errorf("%w: role name must be at least 2 characters", ErrInvalidInput)
	}
	perms, err := sanitizeAssignablePermissions(in.Permissions)
	if err != nil {
		return RoleItem{}, err
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return RoleItem{}, fmt.Errorf("begin create role tx: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	qtx := sqlcgen.New(tx)
	row, err := qtx.InsertAdminRole(ctx, sqlcgen.InsertAdminRoleParams{
		Code:        code,
		Name:        name,
		Description: strings.TrimSpace(in.Description),
		Permissions: perms,
	})
	if err != nil {
		if isUniqueViolation(err) {
			return RoleItem{}, fmt.Errorf("%w: role code already exists", ErrConflict)
		}
		return RoleItem{}, fmt.Errorf("insert admin role: %w", err)
	}

	if err := recordAudit(ctx, qtx, "admin_role.created", "admin_role", row.Code,
		fmt.Sprintf("创建角色 %s (%s)", row.Name, row.Code),
		map[string]string{"permissions": strings.Join(perms, ",")}); err != nil {
		return RoleItem{}, err
	}
	if err := tx.Commit(ctx); err != nil {
		return RoleItem{}, fmt.Errorf("commit create role tx: %w", err)
	}

	return RoleItem{
		ID:          row.ID,
		Code:        row.Code,
		Name:        row.Name,
		Description: row.Description,
		Permissions: nonNilSlice(row.Permissions),
		IsSystem:    row.IsSystem,
		StaffCount:  0,
		CreatedAt:   row.CreatedAt.UTC(),
		UpdatedAt:   row.UpdatedAt.UTC(),
	}, nil
}

// UpdateRole updates a non-system RBAC role's name, description, and permission scopes.
func (s *Service) UpdateRole(ctx context.Context, roleID int64, in UpdateRoleInput) (RoleItem, error) {
	if s.pool == nil {
		return RoleItem{}, ErrNotFound
	}
	name := strings.TrimSpace(in.Name)
	if len(name) < 2 {
		return RoleItem{}, fmt.Errorf("%w: role name must be at least 2 characters", ErrInvalidInput)
	}
	perms, err := sanitizeAssignablePermissions(in.Permissions)
	if err != nil {
		return RoleItem{}, err
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return RoleItem{}, fmt.Errorf("begin update role tx: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	qtx := sqlcgen.New(tx)
	existing, err := qtx.GetAdminRoleByID(ctx, roleID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return RoleItem{}, ErrNotFound
		}
		return RoleItem{}, fmt.Errorf("lookup role %d: %w", roleID, err)
	}
	if existing.IsSystem {
		return RoleItem{}, fmt.Errorf("%w: system role %s cannot be modified", ErrConflict, existing.Code)
	}

	updated, err := qtx.UpdateAdminRole(ctx, sqlcgen.UpdateAdminRoleParams{
		Name:        name,
		Description: strings.TrimSpace(in.Description),
		Permissions: perms,
		ID:          roleID,
	})
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return RoleItem{}, ErrNotFound
		}
		return RoleItem{}, fmt.Errorf("update role %d: %w", roleID, err)
	}

	staffCount, err := qtx.CountStaffByRoleID(ctx, roleID)
	if err != nil {
		return RoleItem{}, fmt.Errorf("count role staff %d: %w", roleID, err)
	}

	if err := recordAudit(ctx, qtx, "admin_role.updated", "admin_role", updated.Code,
		fmt.Sprintf("更新角色权限 %s (%s)", updated.Name, updated.Code),
		map[string]string{"permissions": strings.Join(perms, ",")}); err != nil {
		return RoleItem{}, err
	}
	if err := tx.Commit(ctx); err != nil {
		return RoleItem{}, fmt.Errorf("commit update role tx: %w", err)
	}

	return RoleItem{
		ID:          updated.ID,
		Code:        updated.Code,
		Name:        updated.Name,
		Description: updated.Description,
		Permissions: nonNilSlice(updated.Permissions),
		IsSystem:    updated.IsSystem,
		StaffCount:  staffCount,
		CreatedAt:   updated.CreatedAt.UTC(),
		UpdatedAt:   updated.UpdatedAt.UTC(),
	}, nil
}

// DeleteRole deletes a custom RBAC role if no staff account is assigned to it.
func (s *Service) DeleteRole(ctx context.Context, roleID int64) error {
	if s.pool == nil {
		return ErrNotFound
	}
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return fmt.Errorf("begin delete role tx: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	qtx := sqlcgen.New(tx)
	existing, err := qtx.GetAdminRoleByID(ctx, roleID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return ErrNotFound
		}
		return fmt.Errorf("lookup role %d: %w", roleID, err)
	}
	if existing.IsSystem {
		return fmt.Errorf("%w: built-in system role %s cannot be deleted", ErrConflict, existing.Code)
	}

	staffCount, err := qtx.CountStaffByRoleID(ctx, roleID)
	if err != nil {
		return fmt.Errorf("count role staff %d: %w", roleID, err)
	}
	if staffCount > 0 {
		return fmt.Errorf("%w: role %s still has %d assigned staff account(s)", ErrConflict, existing.Name, staffCount)
	}

	affected, err := qtx.DeleteAdminRole(ctx, roleID)
	if err != nil {
		return fmt.Errorf("delete role %d: %w", roleID, err)
	}
	if affected == 0 {
		return ErrConflict
	}

	if err := recordAudit(ctx, qtx, "admin_role.deleted", "admin_role", existing.Code,
		fmt.Sprintf("删除角色 %s (%s)", existing.Name, existing.Code),
		map[string]string{"role_id": fmt.Sprint(roleID)}); err != nil {
		return err
	}
	if err := tx.Commit(ctx); err != nil {
		return fmt.Errorf("commit delete role tx: %w", err)
	}
	return nil
}

// ListStaff returns all admin console operator accounts with their assigned RBAC role details.
func (s *Service) ListStaff(ctx context.Context) ([]StaffItem, error) {
	if s.pool == nil {
		return make([]StaffItem, 0), nil
	}
	rows, err := sqlcgen.New(s.pool).ListAdminStaff(ctx)
	if err != nil {
		return nil, fmt.Errorf("list admin staff: %w", err)
	}
	out := make([]StaffItem, 0, len(rows))
	for _, r := range rows {
		profile := operatorProfileFromFields(
			r.ID,
			r.Email,
			r.DisplayName,
			r.IsSuperAdmin,
			r.IsActive,
			r.RoleID,
			r.RoleCode,
			r.RoleName,
			r.RolePermissions,
			r.LastLoginAt,
			r.CreatedAt,
		)
		out = append(out, staffItemFromProfile(profile))
	}
	return out, nil
}

// CreateStaff creates an admin operator account bound to the specified RBAC role.
func (s *Service) CreateStaff(ctx context.Context, in CreateStaffInput) (StaffItem, error) {
	if s.pool == nil {
		return StaffItem{}, ErrNotFound
	}
	email := strings.ToLower(strings.TrimSpace(in.Email))
	if email == "" || !strings.Contains(email, "@") {
		return StaffItem{}, fmt.Errorf("%w: valid email is required", ErrInvalidInput)
	}
	displayName := strings.TrimSpace(in.DisplayName)
	if len(displayName) < 2 {
		return StaffItem{}, fmt.Errorf("%w: display_name must be at least 2 characters", ErrInvalidInput)
	}
	hash, err := auth.HashPassword(in.Password)
	if err != nil {
		return StaffItem{}, fmt.Errorf("%w: %w", ErrInvalidInput, err)
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return StaffItem{}, fmt.Errorf("begin create staff tx: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	qtx := sqlcgen.New(tx)
	role, err := qtx.GetAdminRoleByID(ctx, in.RoleID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return StaffItem{}, fmt.Errorf("%w: selected role does not exist", ErrInvalidInput)
		}
		return StaffItem{}, fmt.Errorf("lookup role %d: %w", in.RoleID, err)
	}

	isSuper := isSuperAdminRole(role.Code, role.Permissions)
	inserted, err := qtx.InsertAdminStaff(ctx, sqlcgen.InsertAdminStaffParams{
		Email:        email,
		PasswordHash: hash,
		DisplayName:  displayName,
		IsSuperAdmin: isSuper,
		IsActive:     in.IsActive,
		RoleID:       role.ID,
	})
	if err != nil {
		if isUniqueViolation(err) {
			return StaffItem{}, fmt.Errorf("%w: email is already registered", ErrConflict)
		}
		return StaffItem{}, fmt.Errorf("insert admin staff: %w", err)
	}

	if err := recordAudit(ctx, qtx, "admin_staff.created", "admin_user", inserted.Email,
		fmt.Sprintf("创建管理员账号 %s · 角色 %s", inserted.Email, role.Name),
		map[string]string{"role_code": role.Code}); err != nil {
		return StaffItem{}, err
	}
	if err := tx.Commit(ctx); err != nil {
		return StaffItem{}, fmt.Errorf("commit create staff tx: %w", err)
	}

	profile := operatorProfileFromFields(
		inserted.ID,
		inserted.Email,
		inserted.DisplayName,
		inserted.IsSuperAdmin,
		inserted.IsActive,
		inserted.RoleID,
		role.Code,
		role.Name,
		role.Permissions,
		inserted.LastLoginAt,
		inserted.CreatedAt,
	)
	return staffItemFromProfile(profile), nil
}

// UpdateStaff updates an admin operator's display name, role, active state, or optional password.
func (s *Service) UpdateStaff(ctx context.Context, staffID int64, in UpdateStaffInput) (StaffItem, error) {
	if s.pool == nil {
		return StaffItem{}, ErrNotFound
	}
	displayName := strings.TrimSpace(in.DisplayName)
	if len(displayName) < 2 {
		return StaffItem{}, fmt.Errorf("%w: display_name must be at least 2 characters", ErrInvalidInput)
	}

	var passwordHash string
	if strings.TrimSpace(in.NewPassword) != "" {
		hashed, err := auth.HashPassword(in.NewPassword)
		if err != nil {
			return StaffItem{}, fmt.Errorf("%w: %w", ErrInvalidInput, err)
		}
		passwordHash = hashed
	}

	if claims, ok := auth.ClaimsFromContext(ctx); ok && claims.Subject == staffID && !in.IsActive {
		return StaffItem{}, fmt.Errorf("%w: cannot deactivate the currently signed-in admin account", ErrConflict)
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return StaffItem{}, fmt.Errorf("begin update staff tx: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	qtx := sqlcgen.New(tx)
	existing, err := qtx.GetAdminUserByID(ctx, staffID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return StaffItem{}, ErrNotFound
		}
		return StaffItem{}, fmt.Errorf("lookup admin staff %d: %w", staffID, err)
	}

	role, err := qtx.GetAdminRoleByID(ctx, in.RoleID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return StaffItem{}, fmt.Errorf("%w: selected role does not exist", ErrInvalidInput)
		}
		return StaffItem{}, fmt.Errorf("lookup role %d: %w", in.RoleID, err)
	}

	wasSuper := existing.IsSuperAdmin || isSuperAdminRole(existing.RoleCode, existing.RolePermissions)
	willBeSuper := isSuperAdminRole(role.Code, role.Permissions)
	if wasSuper && (!in.IsActive || !willBeSuper) {
		remaining, countErr := qtx.CountActiveSuperAdminsExcluding(ctx, staffID)
		if countErr != nil {
			return StaffItem{}, fmt.Errorf("check remaining super admins: %w", countErr)
		}
		if remaining == 0 {
			return StaffItem{}, fmt.Errorf("%w: at least one active super administrator must remain", ErrConflict)
		}
	}

	updated, err := qtx.UpdateAdminStaff(ctx, sqlcgen.UpdateAdminStaffParams{
		DisplayName:  displayName,
		RoleID:       role.ID,
		IsSuperAdmin: willBeSuper,
		IsActive:     in.IsActive,
		PasswordHash: passwordHash,
		ID:           staffID,
	})
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return StaffItem{}, ErrNotFound
		}
		return StaffItem{}, fmt.Errorf("update admin staff %d: %w", staffID, err)
	}

	if err := recordAudit(ctx, qtx, "admin_staff.updated", "admin_user", updated.Email,
		fmt.Sprintf("更新管理员账号 %s · 角色 %s (%t)", updated.Email, role.Name, updated.IsActive),
		map[string]string{"role_code": role.Code, "is_active": fmt.Sprint(updated.IsActive)}); err != nil {
		return StaffItem{}, err
	}
	if err := tx.Commit(ctx); err != nil {
		return StaffItem{}, fmt.Errorf("commit update staff tx: %w", err)
	}

	profile := operatorProfileFromFields(
		updated.ID,
		updated.Email,
		updated.DisplayName,
		updated.IsSuperAdmin,
		updated.IsActive,
		updated.RoleID,
		role.Code,
		role.Name,
		role.Permissions,
		updated.LastLoginAt,
		updated.CreatedAt,
	)
	return staffItemFromProfile(profile), nil
}

// DeleteStaff permanently deletes an admin staff account while protecting the current operator and the last active super admin.
func (s *Service) DeleteStaff(ctx context.Context, staffID int64) error {
	if s.pool == nil {
		return ErrNotFound
	}
	if staffID <= 0 {
		return fmt.Errorf("%w: invalid staff id", ErrInvalidInput)
	}
	if claims, ok := auth.ClaimsFromContext(ctx); ok && claims.Subject == staffID {
		return fmt.Errorf("%w: 不能删除当前正在登录的管理员账号", ErrConflict)
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return fmt.Errorf("begin delete staff tx: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	qtx := sqlcgen.New(tx)
	existing, err := qtx.GetAdminUserByID(ctx, staffID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return ErrNotFound
		}
		return fmt.Errorf("lookup admin staff %d: %w", staffID, err)
	}

	wasSuper := existing.IsSuperAdmin || isSuperAdminRole(existing.RoleCode, existing.RolePermissions)
	if wasSuper {
		remaining, countErr := qtx.CountActiveSuperAdminsExcluding(ctx, staffID)
		if countErr != nil {
			return fmt.Errorf("check remaining super admins: %w", countErr)
		}
		if remaining == 0 {
			return fmt.Errorf("%w: 系统至少需要保留一名启用中的超级管理员，不可删除最后一个超管账号", ErrConflict)
		}
	}

	affected, err := qtx.DeleteAdminStaff(ctx, staffID)
	if err != nil {
		return fmt.Errorf("delete admin staff %d: %w", staffID, err)
	}
	if affected == 0 {
		return ErrNotFound
	}

	if err := recordAudit(
		ctx,
		qtx,
		"admin_staff.deleted",
		"admin_user",
		existing.Email,
		fmt.Sprintf("删除管理员账号 %s (%s)", existing.DisplayName, existing.Email),
		map[string]string{"email": existing.Email, "role_code": existing.RoleCode},
	); err != nil {
		return err
	}

	if err := tx.Commit(ctx); err != nil {
		return fmt.Errorf("commit delete staff tx: %w", err)
	}
	return nil
}

// RegisterRBAC mounts /v1/admin/roles and /v1/admin/staff endpoints onto api.
func (h *Handler) RegisterRBAC(api huma.API) {
	huma.Register(api, huma.Operation{
		OperationID: "list-admin-roles",
		Method:      http.MethodGet,
		Path:        "/v1/admin/roles",
		Summary:     "List admin RBAC roles and permission catalog",
		Tags:        []string{"Admin RBAC"},
	}, h.listRoles)

	huma.Register(api, huma.Operation{
		OperationID:   "create-admin-role",
		Method:        http.MethodPost,
		Path:          "/v1/admin/roles",
		DefaultStatus: http.StatusCreated,
		Summary:       "Create custom admin RBAC role",
		Tags:          []string{"Admin RBAC"},
	}, h.createRole)

	huma.Register(api, huma.Operation{
		OperationID: "update-admin-role",
		Method:      http.MethodPatch,
		Path:        "/v1/admin/roles/{id}",
		Summary:     "Update custom admin RBAC role permissions",
		Tags:        []string{"Admin RBAC"},
	}, h.updateRole)

	huma.Register(api, huma.Operation{
		OperationID:   "delete-admin-role",
		Method:        http.MethodDelete,
		Path:          "/v1/admin/roles/{id}",
		DefaultStatus: http.StatusNoContent,
		Summary:       "Delete unused custom admin RBAC role",
		Tags:          []string{"Admin RBAC"},
	}, h.deleteRole)

	huma.Register(api, huma.Operation{
		OperationID: "list-admin-staff",
		Method:      http.MethodGet,
		Path:        "/v1/admin/staff",
		Summary:     "List admin operator accounts",
		Tags:        []string{"Admin RBAC"},
	}, h.listStaff)

	huma.Register(api, huma.Operation{
		OperationID:   "create-admin-staff",
		Method:        http.MethodPost,
		Path:          "/v1/admin/staff",
		DefaultStatus: http.StatusCreated,
		Summary:       "Create role-scoped admin operator account",
		Tags:          []string{"Admin RBAC"},
	}, h.createStaff)

	huma.Register(api, huma.Operation{
		OperationID: "update-admin-staff",
		Method:      http.MethodPatch,
		Path:        "/v1/admin/staff/{id}",
		Summary:     "Update admin operator role, status, or password",
		Tags:        []string{"Admin RBAC"},
	}, h.updateStaff)

	huma.Register(api, huma.Operation{
		OperationID:   "delete-admin-staff",
		Method:        http.MethodDelete,
		Path:          "/v1/admin/staff/{id}",
		DefaultStatus: http.StatusNoContent,
		Summary:       "Delete admin operator account",
		Tags:          []string{"Admin RBAC"},
	}, h.deleteStaff)
}

func (h *Handler) listRoles(ctx context.Context, _ *struct{}) (*RolesOverviewResponse, error) {
	roles, err := h.svc.ListRoles(ctx)
	if err != nil {
		return nil, h.mapMutationError(ctx, "list admin roles failed", err)
	}
	resp := &RolesOverviewResponse{}
	resp.Body.Roles = roles
	resp.Body.PermissionCatalog = auth.AllAdminPermissions()
	return resp, nil
}

func (h *Handler) createRole(ctx context.Context, in *CreateRoleHTTPInput) (*RoleResponse, error) {
	role, err := h.svc.CreateRole(ctx, in.Body)
	if err != nil {
		return nil, h.mapMutationError(ctx, "create admin role failed", err)
	}
	return &RoleResponse{Body: role}, nil
}

func (h *Handler) updateRole(ctx context.Context, in *UpdateRoleHTTPInput) (*RoleResponse, error) {
	role, err := h.svc.UpdateRole(ctx, in.ID, in.Body)
	if err != nil {
		return nil, h.mapMutationError(ctx, "update admin role failed", err)
	}
	return &RoleResponse{Body: role}, nil
}

func (h *Handler) deleteRole(ctx context.Context, in *IDPathInput) (*struct{}, error) {
	if err := h.svc.DeleteRole(ctx, in.ID); err != nil {
		return nil, h.mapMutationError(ctx, "delete admin role failed", err)
	}
	return nil, nil
}

func (h *Handler) listStaff(ctx context.Context, _ *struct{}) (*StaffListResponse, error) {
	items, err := h.svc.ListStaff(ctx)
	if err != nil {
		return nil, h.mapMutationError(ctx, "list admin staff failed", err)
	}
	resp := &StaffListResponse{}
	resp.Body.Staff = items
	return resp, nil
}

func (h *Handler) createStaff(ctx context.Context, in *CreateStaffHTTPInput) (*StaffResponse, error) {
	item, err := h.svc.CreateStaff(ctx, in.Body)
	if err != nil {
		return nil, h.mapMutationError(ctx, "create admin staff failed", err)
	}
	return &StaffResponse{Body: item}, nil
}

func (h *Handler) updateStaff(ctx context.Context, in *UpdateStaffHTTPInput) (*StaffResponse, error) {
	item, err := h.svc.UpdateStaff(ctx, in.ID, in.Body)
	if err != nil {
		return nil, h.mapMutationError(ctx, "update admin staff failed", err)
	}
	return &StaffResponse{Body: item}, nil
}

func (h *Handler) deleteStaff(ctx context.Context, in *IDPathInput) (*struct{}, error) {
	if err := h.svc.DeleteStaff(ctx, in.ID); err != nil {
		return nil, h.mapMutationError(ctx, "delete admin staff failed", err)
	}
	return nil, nil
}

func sanitizeAssignablePermissions(raw []string) ([]string, error) {
	seen := make(map[string]struct{}, len(raw))
	out := make([]string, 0, len(raw))
	for _, perm := range raw {
		cleaned := strings.TrimSpace(perm)
		if cleaned == "" {
			continue
		}
		if !auth.IsAssignablePermission(cleaned) {
			return nil, fmt.Errorf("%w: unknown or unassignable permission %q", ErrInvalidInput, cleaned)
		}
		if _, ok := seen[cleaned]; ok {
			continue
		}
		seen[cleaned] = struct{}{}
		out = append(out, cleaned)
	}
	if len(out) == 0 {
		return nil, fmt.Errorf("%w: at least one permission scope must be selected", ErrInvalidInput)
	}
	return out, nil
}

func isSuperAdminRole(roleCode string, perms []string) bool {
	return roleCode == auth.RoleSuperAdmin || slices.Contains(perms, auth.PermissionWildcard)
}

func nonNilSlice(in []string) []string {
	if len(in) == 0 {
		return make([]string, 0)
	}
	out := make([]string, len(in))
	copy(out, in)
	return out
}

func operatorProfileFromFields(
	id int64,
	email string,
	displayName string,
	isSuperFlag bool,
	isActive bool,
	roleID int64,
	roleCode string,
	roleName string,
	rolePermissions []string,
	lastLoginAt pgtype.Timestamptz,
	createdAt time.Time,
) OperatorProfile {
	effectiveSuper := isSuperFlag || isSuperAdminRole(roleCode, rolePermissions)
	perms := normalizeEffectivePermissions(effectiveSuper, rolePermissions)
	var lastLogin *time.Time
	if lastLoginAt.Valid {
		t := lastLoginAt.Time.UTC()
		lastLogin = &t
	}
	return OperatorProfile{
		ID:           id,
		Email:        email,
		DisplayName:  displayName,
		IsSuperAdmin: effectiveSuper,
		IsActive:     isActive,
		RoleID:       roleID,
		RoleCode:     roleCode,
		RoleName:     roleName,
		Permissions:  perms,
		LastLoginAt:  lastLogin,
		CreatedAt:    createdAt.UTC(),
	}
}

func staffItemFromProfile(profile OperatorProfile) StaffItem {
	return StaffItem{
		ID:           profile.ID,
		Email:        profile.Email,
		DisplayName:  profile.DisplayName,
		RoleID:       profile.RoleID,
		RoleCode:     profile.RoleCode,
		RoleName:     profile.RoleName,
		Permissions:  profile.Permissions,
		IsSuperAdmin: profile.IsSuperAdmin,
		IsActive:     profile.IsActive,
		LastLoginAt:  profile.LastLoginAt,
		CreatedAt:    profile.CreatedAt,
	}
}
