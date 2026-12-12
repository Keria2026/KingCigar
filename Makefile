SHELL := /usr/bin/env bash
.DEFAULT_GOAL := help

-include .env
export

DATABASE_URL ?= postgres://king_cigar:king_cigar_dev@localhost:15432/king_cigar?sslmode=disable
GO := $(shell command -v mise >/dev/null 2>&1 && echo "mise exec -- go" || echo "go")
SQLC := $(shell command -v mise >/dev/null 2>&1 && echo "mise exec -- sqlc" || echo "sqlc")
GOLANGCI_LINT := $(shell command -v mise >/dev/null 2>&1 && echo "mise exec -- golangci-lint" || echo "golangci-lint")
GOOSE := $(shell command -v mise >/dev/null 2>&1 && echo "mise exec -- goose" || echo "goose")

.PHONY: help up down migrate-up migrate-down migrate-status gen check test test-e2e test-traffic coverage coverage-go coverage-web coverage-controls build dev

help: ## Show available targets
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*?## "}; {printf "  \033[36m%-16s\033[0m %s\n", $$1, $$2}'

up: ## Start local infrastructure (Postgres, Redis, Mailpit, MinIO)
	docker compose up -d

down: ## Stop local infrastructure
	docker compose down

migrate-up: ## Apply goose SQL migrations and River queue schema
	$(GOOSE) -dir backend/db/migrations postgres "$(DATABASE_URL)" up
	cd backend && $(GO) run ./cmd/river-migrate

migrate-down: ## Roll back the latest goose SQL migration
	$(GOOSE) -dir backend/db/migrations postgres "$(DATABASE_URL)" down

migrate-status: ## Show goose migration status
	$(GOOSE) -dir backend/db/migrations postgres "$(DATABASE_URL)" status

gen: ## Run full Schema -> Code pipeline (sqlc -> OpenAPI 3.1 -> TS SDK)
	@echo "==> Generating sqlc Go code"
	cd backend && $(SQLC) generate
	@echo "==> Exporting contracts/openapi.json"
	cd backend && $(GO) run ./cmd/openapi-gen -out ../contracts/openapi.json
	@echo "==> Generating @repo/api-client TypeScript schema"
	bun run --filter @repo/api-client gen

check: ## Run all static checks (go vet, golangci-lint, tsc, biome)
	@echo "==> Running go vet"
	cd backend && $(GO) vet ./...
	@echo "==> Running golangci-lint"
	cd backend && $(GOLANGCI_LINT) run ./...
	@echo "==> Running frontend typecheck"
	bun run typecheck
	@echo "==> Running Biome lint & format check"
	bunx biome check .

test: ## Run Go (-race) and frontend unit tests
	@echo "==> Running Go tests with race detector"
	cd backend && $(GO) test -race ./...
	@echo "==> Running frontend unit tests"
	bun run test

test-e2e: ## Run Playwright end-to-end tests
	bun run --filter @repo/storefront test:e2e

test-traffic: ## Simulate 192 independent shoppers and reconcile receipts and inventory
	env -i HOME="$$HOME" PATH="$$PATH" E2E_DAILY_USERS=192 bash scripts/coverage-web.sh

coverage: coverage-go coverage-web ## Enforce >80% Go and frontend application coverage

coverage-go: ## Measure Go statements including generated queries and HTTP integrations
	@mkdir -p test-results
	cd backend && $(GO) test -count=1 -coverpkg=./... -coverprofile=../test-results/go.out ./...
	cd backend && $(GO) tool cover -func=../test-results/go.out > ../test-results/go-functions.txt
	@awk '/^total:/ { print; ok = $$NF + 0 > 80 } END { exit !ok }' test-results/go-functions.txt

coverage-web: ## Run instrumented Bun + Chrome tests with isolated Docker services
	env -i HOME="$$HOME" PATH="$$PATH" bash scripts/coverage-web.sh

coverage-controls: ## Exercise customer, operator and partner UI events in a disposable stack
	env -i HOME="$$HOME" PATH="$$PATH" CW_CONTROLS=1 E2E_EXERCISE_MANUAL=1 E2E_MOBILE_BUYER=1 bash scripts/coverage-web.sh

build: ## Build Go binaries and frontend apps
	@echo "==> Building Go binaries"
	cd backend && $(GO) build -o bin/api ./cmd/api
	cd backend && $(GO) build -o bin/worker ./cmd/worker
	@echo "==> Building frontend apps"
	bun run build

dev: ## Start API, Worker, Storefront, and Admin locally
	@trap 'kill 0' INT TERM EXIT; \
	(cd backend && $(GO) run ./cmd/api) & \
	(cd backend && $(GO) run ./cmd/worker) & \
	bun run --filter @repo/storefront dev & \
	bun run --filter @repo/admin dev & \
	wait
