package auth_test

import (
	"errors"
	"strings"
	"testing"
	"time"

	"github.com/king-cigar/backend/internal/platform/auth"
)

func TestRoleAndSessionBoundaries(t *testing.T) {
	mgr := auth.NewManager("test signing key")
	var missing *auth.Manager
	if _, ok := missing.OptionalCustomer("Bearer token"); ok {
		t.Fatal("missing verification manager")
	}
	if _, err := missing.RequireRole("Bearer token", auth.RoleCustomer); !errors.Is(err, auth.ErrUnauthorized) {
		t.Fatal(err)
	}
	customer := auth.Claims{Role: auth.RoleCustomer, Subject: 123}
	valid, err := mgr.IssueToken(customer)
	if err != nil {
		t.Fatal(err)
	}
	ctx := auth.WithClaims(t.Context(), customer)
	if claims, ok := auth.ClaimsFromContext(ctx); !ok || claims.Subject != 123 {
		t.Error("claims missing")
	}
	if _, ok := auth.ClaimsFromContext(t.Context()); ok {
		t.Error("leaked claims")
	}
	if _, err := mgr.RequireRole("bEaReR "+valid, auth.RoleAgent); !errors.Is(err, auth.ErrForbidden) {
		t.Error("customer authorized as agent")
	}
	if claims, ok := mgr.OptionalCustomer("Bearer " + valid); !ok || claims.Subject != 123 {
		t.Errorf("valid customer missing: %+v", claims)
	}
	for _, claims := range []auth.Claims{{Role: auth.RoleCustomer}, {Role: auth.RoleCustomer, Subject: 123, ExpiresAt: time.Now().Unix()}, {Role: auth.RoleCustomer, Subject: -2}} {
		token, err := mgr.IssueToken(claims)
		if err != nil {
			t.Fatal(err)
		}
		if _, err := mgr.VerifyToken(token); !errors.Is(err, auth.ErrUnauthorized) {
			t.Error("accepted invalid subject or expired session")
		}
	}
	if _, err := auth.NewManager("a different key").VerifyToken(valid); !errors.Is(err, auth.ErrUnauthorized) {
		t.Error("issuer mismatch")
	}
	for _, header := range []string{"", "Basic " + valid, "Bearer .", "Bearer abc.", "Bearer abc.***", "Bearer abc.dQ"} {
		if _, err := mgr.RequireRole(header, auth.RoleCustomer); !errors.Is(err, auth.ErrUnauthorized) {
			t.Errorf("accepted malformed header %q", header)
		}
		if _, ok := mgr.OptionalCustomer(header); ok {
			t.Error("invalid customer")
		}
	}
}
func TestMalformedPasswordRecords(t *testing.T) {
	if _, err := auth.HashPassword("short"); err == nil {
		t.Fatal("short password accepted")
	}
	hash, err := auth.HashPassword("test password")
	if err != nil {
		t.Fatal(err)
	}
	for _, bad := range []string{"", "obsolete", strings.Replace(hash, "210000", "9999", 1), "$pbkdf2-sha256$210000$zz$aa", "$pbkdf2-sha256$210000$01$xx", "$pbkdf2-sha256$210000$01$"} {
		if auth.VerifyPassword("test password", bad) {
			t.Fatal("malformed password record matched")
		}
	}
	if !auth.VerifyPassword("test password", hash) || auth.VerifyPassword("wrong password", hash) {
		t.Error("password verification failed")
	}
}
