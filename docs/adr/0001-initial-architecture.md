# ADR 0001: Initial AI-First Luxury Cigar Haitao Monorepo Architecture

- **Status**: Accepted
- **Date**: 2026-12-06

## Context

`KingCigar` is a cross-border Haitao (海淘) luxury cigar e-commerce platform serving Chinese aficionados, matching the exact locked technology stack of `Indep-Ciga` while faithfully replicating the layout, visual craft, 14-row specification tables, category taxonomy, and catalog richness observed on `https://mistercigar.com/zh/` via REA.

## Decision

1. **Monorepo + Modular Monolith**: Co-locate Go backend (`backend/`), Next.js storefront (`apps/storefront`, `:3002`), Vite admin SPA (`apps/admin`, `:5175`), shared packages (`packages/*`), and generated OpenAPI contract (`contracts/openapi.json`).
2. **Backend**: Go 1.26 + Chi (`go-chi/chi/v5`) + Huma v2 (OpenAPI 3.1 + RFC 9457) + PostgreSQL 16 (`pgx/v5`, `sqlc`, `goose`) + Redis + River (`riverqueue/river`) + Cloudflare R2/MinIO.
3. **Frontend (Bun)**:
   - Storefront: Next.js 16 (App Router), TypeScript strict, Tailwind CSS v4, `@tanstack/react-query`, defaulting to `/zh` (`CNY` ¥) with `en`, `fr`, `de` locale parity and `CNY`, `CHF`, `USD`, `EUR`, `HKD` currency support.
   - Admin: Vite + React + TanStack Router + TanStack Query + TanStack Table + Radix UI, physically isolated on `:5175`.
   - API Client: Auto-generated from `contracts/openapi.json` via `openapi-typescript` + `openapi-fetch`.
4. **Swiss-to-China Integer Money Architecture**:
   - Base prices stored in `base_price_chf_cents BIGINT` (`int64`), aligning 1:1 with Swiss official cigar retail tariffs while converting deterministically via integer `exchange_rate_ppm` (`CNY = 8_150_000 ppm`, `CHF = 1_000_000 ppm`, etc.) with zero floats.
5. **Non-Conflicting Local Ports**:
   - PostgreSQL `:15432`, Redis `:16379`, Mailpit `:11025/:18025`, MinIO `:19000/:19001`, Go API `:8082`, Storefront `:3002`, Admin `:5175`.

## Consequences

- Full-stack schema changes remain compile-time verified end-to-end via `make gen && make check && make test`.
- Generated files (`internal/sqlcgen`, `contracts/openapi.json`, `packages/api-client/src/schema.d.ts`) are never hand-edited.
