package httpserver_test

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"

	"github.com/google/uuid"

	"github.com/king-cigar/backend/internal/modules/admin"
	"github.com/king-cigar/backend/internal/platform/auth"
	"github.com/king-cigar/backend/internal/platform/db"
	"github.com/king-cigar/backend/internal/platform/httpserver"
)

func TestAdminRBACMiddlewareEnforcement(t *testing.T) {
	dsn := os.Getenv("DATABASE_URL")
	if dsn == "" {
		dsn = "postgres://king_cigar:king_cigar_dev@localhost:15432/king_cigar?sslmode=disable"
	}
	pool, err := db.NewPool(t.Context(), dsn)
	if err != nil {
		if os.Getenv("DATABASE_URL") == "" {
			t.Skipf("skipping RBAC HTTP integration test (postgres unreachable): %v", err)
		}
		t.Fatalf("connect test postgres: %v", err)
	}
	t.Cleanup(pool.Close)

	ctx := t.Context()
	authMgr := auth.NewManager("rbac_http_integration_secret")
	adminSvc := admin.NewService(pool, nil, "webhook_test_secret")
	router, _ := httpserver.NewRouter(httpserver.Dependencies{
		AuthManager:  authMgr,
		AdminService: adminSvc,
	})

	suffix := strings.ToLower(strings.ReplaceAll(uuid.NewString()[:6], "-", ""))
	role, err := adminSvc.CreateRole(ctx, admin.CreateRoleInput{
		Code:        "orders_viewer_" + suffix,
		Name:        "订单只读专员 " + suffix,
		Description: "仅可查看订单",
		Permissions: []string{"orders:read"},
	})
	if err != nil {
		t.Fatalf("create role: %v", err)
	}

	staffPassword := "StaffPass!2026"
	staff, err := adminSvc.CreateStaff(ctx, admin.CreateStaffInput{
		Email:       "viewer-" + suffix + "@cigarharbor.example",
		Password:    staffPassword,
		DisplayName: "测试订单只读员工",
		RoleID:      role.ID,
		IsActive:    true,
	})
	if err != nil {
		t.Fatalf("create staff: %v", err)
	}

	t.Cleanup(func() {
		_, _ = pool.Exec(context.Background(), "DELETE FROM audit_logs WHERE actor = $1 OR entity_id IN ($1, $2)", staff.Email, role.Code)
		_, _ = pool.Exec(context.Background(), "DELETE FROM admin_users WHERE id = $1", staff.ID)
		_, _ = pool.Exec(context.Background(), "DELETE FROM admin_roles WHERE id = $1", role.ID)
	})

	// 1. Login as scoped staff account.
	loginBody, err := json.Marshal(map[string]string{
		"email":    staff.Email,
		"password": staffPassword,
	})
	if err != nil {
		t.Fatalf("marshal login payload: %v", err)
	}
	loginReq := httptest.NewRequestWithContext(ctx, http.MethodPost, "/v1/auth/admin/login", bytes.NewReader(loginBody))
	loginReq.Header.Set("Content-Type", "application/json")
	loginRec := httptest.NewRecorder()
	router.ServeHTTP(loginRec, loginReq)
	if loginRec.Code != http.StatusOK {
		t.Fatalf("staff login status = %d, body=%s", loginRec.Code, loginRec.Body.String())
	}

	var session struct {
		Token string `json:"token"`
		Admin struct {
			Permissions []string `json:"permissions"`
			RoleCode    string   `json:"role_code"`
		} `json:"admin"`
	}
	if err := json.Unmarshal(loginRec.Body.Bytes(), &session); err != nil {
		t.Fatalf("decode login session: %v", err)
	}
	if session.Admin.RoleCode != role.Code || len(session.Admin.Permissions) != 1 || session.Admin.Permissions[0] != "orders:read" {
		t.Fatalf("unexpected session profile: %+v", session.Admin)
	}

	// 2. Permitted endpoint GET /v1/admin/orders succeeds with 200.
	ordersReq := httptest.NewRequestWithContext(ctx, http.MethodGet, "/v1/admin/orders", nil)
	ordersReq.Header.Set("Authorization", "Bearer "+session.Token)
	ordersRec := httptest.NewRecorder()
	router.ServeHTTP(ordersRec, ordersReq)
	if ordersRec.Code != http.StatusOK {
		t.Fatalf("GET /v1/admin/orders status = %d, want 200", ordersRec.Code)
	}

	reportReq := httptest.NewRequestWithContext(ctx, http.MethodGet, "/v1/admin/reports/operations", nil)
	reportReq.Header.Set("Authorization", "Bearer "+session.Token)
	reportRec := httptest.NewRecorder()
	router.ServeHTTP(reportRec, reportReq)
	if reportRec.Code != http.StatusForbidden {
		t.Fatalf("order-only role may access financial reports: status %d", reportRec.Code)
	}

	// 3. Disallowed write endpoint PATCH /v1/admin/orders/KC-NONE returns 403 Forbidden.
	patchReq := httptest.NewRequestWithContext(ctx, http.MethodPatch, "/v1/admin/orders/KC-NONE", strings.NewReader(`{"note":"nope"}`))
	patchReq.Header.Set("Authorization", "Bearer "+session.Token)
	patchReq.Header.Set("Content-Type", "application/json")
	patchRec := httptest.NewRecorder()
	router.ServeHTTP(patchRec, patchReq)
	if patchRec.Code != http.StatusForbidden {
		t.Fatalf("PATCH /v1/admin/orders/KC-NONE status = %d, want 403", patchRec.Code)
	}

	// 4. Disallowed governance endpoint GET /v1/admin/roles returns 403 Forbidden.
	rolesReq := httptest.NewRequestWithContext(ctx, http.MethodGet, "/v1/admin/roles", nil)
	rolesReq.Header.Set("Authorization", "Bearer "+session.Token)
	rolesRec := httptest.NewRecorder()
	router.ServeHTTP(rolesRec, rolesReq)
	if rolesRec.Code != http.StatusForbidden {
		t.Fatalf("GET /v1/admin/roles status = %d, want 403", rolesRec.Code)
	}

	// 5. Deactivating staff immediately revokes access even with a still-valid JWT (returns 401).
	if _, err := adminSvc.UpdateStaff(ctx, staff.ID, admin.UpdateStaffInput{
		DisplayName: staff.DisplayName,
		RoleID:      role.ID,
		IsActive:    false,
	}); err != nil {
		t.Fatalf("deactivate staff: %v", err)
	}

	revokedReq := httptest.NewRequestWithContext(ctx, http.MethodGet, "/v1/admin/orders", nil)
	revokedReq.Header.Set("Authorization", "Bearer "+session.Token)
	revokedRec := httptest.NewRecorder()
	router.ServeHTTP(revokedRec, revokedReq)
	if revokedRec.Code != http.StatusUnauthorized {
		t.Fatalf("deactivated staff GET /v1/admin/orders status = %d, want 401", revokedRec.Code)
	}
}
