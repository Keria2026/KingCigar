package auth_test

import (
	"net/http"
	"testing"

	"github.com/king-cigar/backend/internal/platform/auth"
)

func TestRequiredAdminPermissions(t *testing.T) {
	t.Parallel()

	tests := []struct {
		name      string
		method    string
		path      string
		wantMatch bool
		wantAnyOf []string
	}{
		{
			name:      "me endpoint allows any active admin",
			method:    http.MethodGet,
			path:      "/v1/admin/me",
			wantMatch: true,
			wantAnyOf: []string{},
		},
		{
			name:      "overview requires overview:read",
			method:    http.MethodGet,
			path:      "/v1/admin/overview",
			wantMatch: true,
			wantAnyOf: []string{"overview:read"},
		},
		{
			name:      "agent report requires agents:read",
			method:    http.MethodGet,
			path:      "/v1/admin/agents/{id}/report",
			wantMatch: true,
			wantAnyOf: []string{"agents:read"},
		},
		{
			name:      "create role requires roles:manage",
			method:    http.MethodPost,
			path:      "/v1/admin/roles",
			wantMatch: true,
			wantAnyOf: []string{"roles:manage"},
		},
		{
			name:      "unknown admin endpoint fails closed",
			method:    http.MethodGet,
			path:      "/v1/admin/unknown-secret",
			wantMatch: false,
			wantAnyOf: []string{auth.PermissionWildcard},
		},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()
			got, matched := auth.RequiredAdminPermissions(tc.method, tc.path)
			if matched != tc.wantMatch {
				t.Fatalf("matched = %v, want %v", matched, tc.wantMatch)
			}
			if len(got) != len(tc.wantAnyOf) {
				t.Fatalf("perms = %v, want %v", got, tc.wantAnyOf)
			}
			for i := range got {
				if got[i] != tc.wantAnyOf[i] {
					t.Fatalf("perms[%d] = %q, want %q", i, got[i], tc.wantAnyOf[i])
				}
			}
		})
	}
}

func TestHasAnyPermission(t *testing.T) {
	t.Parallel()

	if !auth.HasAnyPermission(true, nil, []string{"roles:manage"}) {
		t.Fatal("super_admin should satisfy any permission check")
	}
	if !auth.HasAnyPermission(false, []string{auth.PermissionWildcard}, []string{"orders:write"}) {
		t.Fatal("wildcard permission should satisfy any permission check")
	}
	if !auth.HasAnyPermission(false, []string{"skus:read"}, []string{"inventory:read", "skus:read"}) {
		t.Fatal("OR semantics should succeed when any required permission is present")
	}
	if auth.HasAnyPermission(false, []string{"orders:read"}, []string{"orders:write"}) {
		t.Fatal("read-only permission must not satisfy write permission")
	}
}
