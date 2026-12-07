package admin_test

import (
	"net/http"
	"os"
	"slices"
	"testing"

	"github.com/king-cigar/backend/internal/modules/admin"
	"github.com/king-cigar/backend/internal/platform/auth"
	"github.com/king-cigar/backend/internal/platform/db"
)

func TestAdminSearchRBACIsolation(t *testing.T) {
	reqs, matched := auth.RequiredAdminPermissions(http.MethodGet, "/v1/admin/search")
	if !matched || len(reqs) != 0 {
		t.Fatalf("expected GET /v1/admin/search registered for any active admin, got matched=%v reqs=%v", matched, reqs)
	}

	dsn := os.Getenv("DATABASE_URL")
	if dsn == "" {
		dsn = defaultTestDatabaseURL
	}
	pool, err := db.NewPool(t.Context(), dsn)
	if err != nil {
		if os.Getenv("DATABASE_URL") == "" {
			t.Skipf("skipping admin search integration test (postgres unreachable): %v", err)
		}
		t.Fatalf("connect test postgres: %v", err)
	}
	t.Cleanup(pool.Close)

	svc := admin.NewService(pool, nil, "test_secret")

	superScope := admin.SearchScopeFromClaims(auth.Claims{
		Role:         auth.RoleSuperAdmin,
		IsSuperAdmin: true,
		Permissions:  []string{auth.PermissionWildcard},
	})
	fullRes, err := svc.SearchAdmin(t.Context(), "zh", "", 6, superScope)
	if err != nil {
		t.Fatalf("SearchAdmin super scope error: %v", err)
	}
	for _, layer := range []string{"orders", "products", "skus", "customers", "agents"} {
		if !slices.Contains(fullRes.AllowedLayers, layer) {
			t.Fatalf("expected super-admin layer %q in %v", layer, fullRes.AllowedLayers)
		}
	}
	if len(fullRes.Products) == 0 || len(fullRes.SKUs) == 0 {
		t.Fatalf("expected seeded products and skus for super-admin search, got products=%d skus=%d", len(fullRes.Products), len(fullRes.SKUs))
	}

	orderOnlyScope := admin.SearchScopeFromClaims(auth.Claims{
		Role:        auth.RoleAdmin,
		Permissions: []string{"orders:read"},
	})
	restrictedRes, err := svc.SearchAdmin(t.Context(), "zh", "", 6, orderOnlyScope)
	if err != nil {
		t.Fatalf("SearchAdmin restricted scope error: %v", err)
	}
	if !slices.Equal(restrictedRes.AllowedLayers, []string{"orders"}) {
		t.Fatalf("expected only orders layer, got %v", restrictedRes.AllowedLayers)
	}
	if len(restrictedRes.Products) != 0 || len(restrictedRes.SKUs) != 0 || len(restrictedRes.Customers) != 0 || len(restrictedRes.Agents) != 0 {
		t.Fatalf("expected zero unauthorized rows for orders:read-only operator, got %+v", restrictedRes)
	}
}
