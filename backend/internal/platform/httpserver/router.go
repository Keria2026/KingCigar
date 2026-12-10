// Package httpserver wires Chi middleware and Huma OpenAPI 3.1 endpoints.
package httpserver

import (
	"log/slog"
	"net/http"
	"slices"
	"strings"
	"time"

	"github.com/danielgtaylor/huma/v2"
	"github.com/danielgtaylor/huma/v2/adapters/humachi"
	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"

	"github.com/king-cigar/backend/internal/modules/account"
	"github.com/king-cigar/backend/internal/modules/admin"
	"github.com/king-cigar/backend/internal/modules/agent"
	"github.com/king-cigar/backend/internal/modules/catalog"
	"github.com/king-cigar/backend/internal/modules/media"
	"github.com/king-cigar/backend/internal/modules/order"
	"github.com/king-cigar/backend/internal/modules/store"
	"github.com/king-cigar/backend/internal/platform/auth"
	"github.com/king-cigar/backend/internal/platform/captcha"
)

// Dependencies holds the module services required to mount HTTP routes.
type Dependencies struct {
	Logger             *slog.Logger
	CORSAllowedOrigins []string
	AuthManager        *auth.Manager
	StoreService       *store.Service
	CatalogService     *catalog.Service
	OrderService       *order.Service
	AdminService       *admin.Service
	MediaService       *media.Service
	AccountService     *account.Service
	AgentService       *agent.Service
	CaptchaVerifier    captcha.Verifier
}

// NewRouter constructs the Chi router and its Huma OpenAPI 3.1 API specification.
func NewRouter(deps Dependencies) (chi.Router, huma.API) {
	r := chi.NewRouter()
	r.Use(middleware.RequestID)
	r.Use(middleware.Recoverer)
	r.Use(corsMiddleware(deps.CORSAllowedOrigins))

	var adminHandler *admin.Handler
	if deps.AdminService != nil {
		adminHandler = admin.NewHandlerWithAuth(deps.AdminService, deps.AuthManager, deps.Logger)
		// Mount SSE stream outside Request Timeout middleware so real-time connections persist.
		r.Get("/v1/admin/orders/stream", adminHandler.ServeOrderStream)
	}

	humaCfg := huma.DefaultConfig("雪茄码头 API", "0.2.0")
	humaCfg.Info.Description = "Chinese Haitao Luxury Cigar E-Commerce, Shopify-Ops Admin & Partner Affiliate Backend API (OpenAPI 3.1)"
	humaCfg.DocsPath = "/docs"
	humaCfg.OpenAPIPath = "/openapi"

	var api huma.API
	r.Group(func(apiRouter chi.Router) {
		apiRouter.Use(middleware.Timeout(30 * time.Second))
		api = humachi.New(apiRouter, humaCfg)

		if deps.AuthManager != nil {
			api.UseMiddleware(func(ctx huma.Context, next func(huma.Context)) {
				op := ctx.Operation()
				if strings.HasPrefix(op.Path, "/v1/admin/") {
					claims, err := deps.AuthManager.RequireRole(ctx.Header("Authorization"), auth.RoleSuperAdmin, auth.RoleAdmin)
					if err != nil {
						_ = huma.WriteErr(api, ctx, http.StatusUnauthorized, "admin authentication required")
						return
					}

					effectiveSuper := claims.IsSuperAdmin || claims.Role == auth.RoleSuperAdmin
					effectivePerms := claims.Permissions
					if deps.AdminService != nil && deps.AdminService.HasDB() {
						profile, pErr := deps.AdminService.ResolveAdminAccess(ctx.Context(), claims.Subject)
						if pErr != nil {
							_ = huma.WriteErr(api, ctx, http.StatusUnauthorized, "admin account unavailable or disabled")
							return
						}
						effectiveSuper = profile.IsSuperAdmin
						effectivePerms = profile.Permissions
						claims.IsSuperAdmin = effectiveSuper
						claims.Permissions = effectivePerms
						claims.RoleID = profile.RoleID
						claims.RoleCode = profile.RoleCode
						claims.Email = profile.Email
						claims.Name = profile.DisplayName
					}

					required, _ := auth.RequiredAdminPermissions(op.Method, op.Path)
					if !auth.HasAnyPermission(effectiveSuper, effectivePerms, required) {
						_ = huma.WriteErr(api, ctx, http.StatusForbidden, "insufficient admin role permissions")
						return
					}

					ctx = huma.WithContext(ctx, auth.WithClaims(ctx.Context(), claims))
				}
				next(ctx)
			})
		}

		if deps.StoreService != nil {
			store.NewHandler(deps.StoreService, deps.Logger).Register(api)
		}
		if deps.CatalogService != nil {
			catalog.NewHandler(deps.CatalogService, deps.Logger).Register(api)
		}
		if deps.OrderService != nil {
			order.NewHandlerWithAuth(deps.OrderService, deps.AuthManager, deps.Logger).Register(api)
		}
		if adminHandler != nil {
			adminHandler.Register(api)
		}
		if deps.MediaService != nil {
			media.NewHandler(deps.MediaService, deps.Logger).Register(api)
		}
		if deps.AccountService != nil {
			account.NewHandler(deps.AccountService, deps.AuthManager, deps.CaptchaVerifier, deps.Logger).Register(api)
		}
		if deps.AgentService != nil {
			agent.NewHandler(deps.AgentService, deps.AuthManager, deps.Logger).Register(api)
		}
	})

	return r, api
}

func corsMiddleware(allowedOrigins []string) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			origin := r.Header.Get("Origin")
			if origin != "" && slices.Contains(allowedOrigins, origin) {
				w.Header().Set("Access-Control-Allow-Origin", origin)
				w.Header().Set("Vary", "Origin")
				w.Header().Set("Access-Control-Allow-Credentials", "true")
				w.Header().Set("Access-Control-Allow-Headers", "Accept, Authorization, Cache-Control, Content-Type, Idempotency-Key, Last-Event-ID, X-Request-ID, X-Webhook-Signature")
				w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS")
			}

			if r.Method == http.MethodOptions {
				w.WriteHeader(http.StatusNoContent)
				return
			}

			next.ServeHTTP(w, r)
		})
	}
}
