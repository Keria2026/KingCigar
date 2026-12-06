// Command openapi-gen exports the Huma OpenAPI 3.1 contract to disk offline.
package main

import (
	"encoding/json"
	"flag"
	"fmt"
	"os"
	"path/filepath"

	"github.com/king-cigar/backend/internal/modules/account"
	"github.com/king-cigar/backend/internal/modules/admin"
	"github.com/king-cigar/backend/internal/modules/agent"
	"github.com/king-cigar/backend/internal/modules/catalog"
	"github.com/king-cigar/backend/internal/modules/media"
	"github.com/king-cigar/backend/internal/modules/order"
	"github.com/king-cigar/backend/internal/modules/payment"
	"github.com/king-cigar/backend/internal/modules/store"
	"github.com/king-cigar/backend/internal/platform/auth"
	"github.com/king-cigar/backend/internal/platform/httpserver"
)

func main() {
	outPath := flag.String("out", "../contracts/openapi.json", "output file path for OpenAPI 3.1 JSON")
	flag.Parse()

	if err := export(*outPath); err != nil {
		fmt.Fprintf(os.Stderr, "openapi-gen: %v\n", err)
		os.Exit(1)
	}
}

func export(outPath string) error {
	authMgr := auth.NewManager("openapi")
	_, api := httpserver.NewRouter(httpserver.Dependencies{
		AuthManager:    authMgr,
		StoreService:   store.NewService(nil, "zh", "CNY"),
		CatalogService: catalog.NewService(nil, "zh", "CNY"),
		OrderService:   order.NewService(nil, payment.NewStaticResolver(payment.NewHostedDemoProvider("openapi")), nil, "zh", "CNY", true, nil),
		AdminService:   admin.NewService(nil, nil, "openapi"),
		MediaService:   media.NewService(nil, nil),
		AccountService: account.NewService(nil, authMgr),
		AgentService:   agent.NewService(nil, authMgr),
	})

	data, err := json.MarshalIndent(api.OpenAPI(), "", "  ")
	if err != nil {
		return fmt.Errorf("marshal openapi spec: %w", err)
	}
	data = append(data, '\n')

	if err := os.MkdirAll(filepath.Dir(outPath), 0o750); err != nil {
		return fmt.Errorf("create output directory: %w", err)
	}

	if err := os.WriteFile(outPath, data, 0o600); err != nil {
		return fmt.Errorf("write openapi file: %w", err)
	}

	return nil
}
