package httpserver_test

import (
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/king-cigar/backend/internal/modules/admin"
	"github.com/king-cigar/backend/internal/modules/catalog"
	"github.com/king-cigar/backend/internal/modules/media"
	"github.com/king-cigar/backend/internal/modules/order"
	"github.com/king-cigar/backend/internal/modules/payment"
	"github.com/king-cigar/backend/internal/modules/store"
	"github.com/king-cigar/backend/internal/platform/httpserver"
)

func TestHealthAndStoreConfigEndpoints(t *testing.T) {
	t.Parallel()

	router, _ := httpserver.NewRouter(httpserver.Dependencies{
		CORSAllowedOrigins: []string{"http://localhost:3002"},
		StoreService:       store.NewService(nil, "zh", "HKD"),
		CatalogService:     catalog.NewService(nil, "zh", "HKD"),
		OrderService:       order.NewService(nil, payment.NewStaticResolver(payment.NewHostedDemoProvider("test")), nil, "zh", "HKD", true, nil),
		AdminService:       admin.NewService(nil, nil, "test"),
		MediaService:       media.NewService(nil, nil),
	})

	for _, path := range []string{"/v1/admin/products", "/v1/admin/products/catalog", "/v1/admin/storefront/settings", "/v1/admin/campaigns", "/v1/collections"} {
		rec := httptest.NewRecorder()
		router.ServeHTTP(rec, httptest.NewRequestWithContext(t.Context(), http.MethodGet, path, nil))
		if rec.Code != http.StatusNotFound {
			t.Errorf("retired GET %s returned %d", path, rec.Code)
		}
	}

	req := httptest.NewRequestWithContext(t.Context(), http.MethodGet, "/v1/health", nil)
	rec := httptest.NewRecorder()
	router.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("GET /v1/health status = %d, want 200", rec.Code)
	}

	reqCfg := httptest.NewRequestWithContext(t.Context(), http.MethodGet, "/v1/store/config", nil)
	reqCfg.Header.Set("Origin", "http://localhost:3002")
	recCfg := httptest.NewRecorder()
	router.ServeHTTP(recCfg, reqCfg)
	if recCfg.Code != http.StatusOK {
		t.Fatalf("GET /v1/store/config status = %d, want 200", recCfg.Code)
	}
	if recCfg.Header().Get("Access-Control-Allow-Origin") != "http://localhost:3002" {
		t.Fatalf("missing expected CORS header, got %q", recCfg.Header().Get("Access-Control-Allow-Origin"))
	}
}
