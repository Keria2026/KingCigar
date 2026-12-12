#!/usr/bin/env bash
# Run from the repository root. The stack, test credentials and instrumented
# bundles are disposable. Never point the browser suite at a developer's DB.
set -euo pipefail
root=$PWD
out=$root/test-results/web-coverage
if [[ ${CW_CONTROLS:-0} == 1 ]]; then out=$root/test-results/ui-controls; fi
if [[ -n ${E2E_DAILY_USERS:-} ]]; then out=$root/test-results/daily-traffic; fi
work=$out/workspace
tmp=$(mktemp -d)
stack() { docker compose -p "cwcoverage$$" -f "$tmp/compose.yml" "$@"; }
pids=()
cleanup() {
  for pid in "${pids[@]}"; do kill -TERM "$pid" 2>/dev/null || true; done
  wait || true
  stack down -v >/dev/null
  rm -rf "$tmp" "$work"
}
sed -E '/container_name:|restart:/d;s/"1([0-9]{4}):/"127.0.0.1:3\1:/' docker-compose.yml >"$tmp/compose.yml"
trap cleanup EXIT
export APP_ENV=development API_HOST=127.0.0.1 API_PORT=18082 NEXT_TELEMETRY_DISABLED=1
export DATABASE_URL='postgres://king_cigar:king_cigar_dev@127.0.0.1:35432/king_cigar?sslmode=disable'
export REDIS_URL=redis://127.0.0.1:36379/0 SMTP_HOST=127.0.0.1 SMTP_PORT=31025 E2E_MAILPIT_URL=http://127.0.0.1:38025
export ADMIN_ORIGIN=http://localhost:15175 NEXT_PUBLIC_SITE_URL=http://localhost:13002 NEXT_PUBLIC_API_BASE_URL=http://localhost:18082
export VITE_STOREFRONT_BASE_URL=$NEXT_PUBLIC_SITE_URL VITE_API_BASE_URL=$NEXT_PUBLIC_API_BASE_URL
export E2E_API_URL=$NEXT_PUBLIC_API_BASE_URL E2E_STOREFRONT_URL=$NEXT_PUBLIC_SITE_URL E2E_ADMIN_URL=$ADMIN_ORIGIN
export CORS_ALLOWED_ORIGINS=$ADMIN_ORIGIN,$NEXT_PUBLIC_SITE_URL
export S3_ENDPOINT=http://localhost:39000 MEDIA_CDN_BASE_URL=http://localhost:39000/king-cigar-media
export NEXT_PUBLIC_MEDIA_CDN_BASE_URL=$MEDIA_CDN_BASE_URL VITE_MEDIA_CDN_BASE_URL=$MEDIA_CDN_BASE_URL
export INTERNAL_API_BASE_URL=http://127.0.0.1:18082
export PRIMARY_ADMIN_PASSWORD AUTH_SECRET WEBHOOK_SECRET
PRIMARY_ADMIN_PASSWORD=$(openssl rand -hex 24)
AUTH_SECRET=$(openssl rand -hex 32)
WEBHOOK_SECRET=$(openssl rand -hex 32)
export GOOSE_DRIVER=postgres GOOSE_DBSTRING="$DATABASE_URL"
stack up -d --wait
goose -dir backend/db/migrations up
(cd backend && go build -o "$tmp/api" ./cmd/api)
"$tmp/api" >"$tmp/api.log" 2>&1 &
pids+=("$!")
ready() {
  for _ in {1..60}; do
    if ! kill -0 "$1" 2>/dev/null; then cat "$tmp/$3.log"; return 1; fi
    if curl -fsS --max-time 3 "$2" -o /dev/null 2>/dev/null; then return; fi
    sleep 1
  done
  cat "$tmp/$3.log"; return 1
}
ready "$!" "$INTERNAL_API_BASE_URL/v1/products?locale=zh" api
E2E_FIXTURE_DATABASE=$(stack ps -q postgres)
export E2E_FIXTURE_DATABASE
# Keep the secondary storefront's exact origin available to the local hit collector.
export E2E_OUTAGE_PORT=13003
node scripts/web-coverage.mjs prepare
if [[ -n ${E2E_DAILY_USERS:-} ]]; then
  (cd "$work" && bun run --filter @repo/storefront build)
  (cd "$work/apps/storefront" && exec node node_modules/next/dist/bin/next start --hostname 127.0.0.1 --port 13002) >"$tmp/shop.log" 2>&1 &
  pids+=("$!")
  ready "$!" "$E2E_STOREFRONT_URL/zh" shop
  (cd apps/storefront && bunx playwright test e2e/daily-traffic.spec.ts --workers=3 --trace=off --output="$out/playwright")
  totals=$(stack exec -T postgres psql -XAt -v ON_ERROR_STOP=1 -U king_cigar -d king_cigar <<'SQL'
SELECT count(*), count(*) FILTER (WHERE display_currency='HKD'),
       count(*) FILTER (WHERE display_currency='USD'),
       bool_and(status='paid' AND display_currency=settlement_currency
         AND settlement_hkd_minor=round(total_minor::numeric*hkd_exchange_rate_ppm/exchange_rate_ppm)),
       (SELECT available_stock FROM product_skus WHERE sku_code='AF-DC-SDT-ROB-1')
FROM orders;
SQL
  )
  echo "Orders | HKD | USD | reconciled | stock: $totals"
  [[ $totals == '24|12|12|t|56' ]]
  exit 0
fi
if [[ ${CW_CONTROLS:-0} != 1 ]]; then
  for pkg in apps/admin apps/storefront packages/ui packages/api-client packages/liquid-glass; do
    (cd "$work/$pkg" && COVERAGE_HITS="$out/unit.json" bun test --preload "$root/scripts/coverage-preload.cjs" src)
  done
fi
(cd "$work" && bun run --filter @repo/storefront build && cd apps/admin && bunx vite build)
node scripts/web-coverage.mjs collect >"$tmp/collector.log" 2>&1 &
pids+=("$!")
(cd "$work/apps/storefront" && export COVERAGE_HITS="$out/server.json" && exec node --require "$root/scripts/coverage-preload.cjs" node_modules/next/dist/bin/next start --hostname 127.0.0.1 --port 13002) >"$tmp/shop.log" 2>&1 &
pids+=("$!")
ready "$!" "$E2E_STOREFRONT_URL/zh" shop
(cd "$work/apps/admin" && exec node node_modules/vite/bin/vite.js preview --port 15175 --strictPort) >"$tmp/admin.log" 2>&1 &
pids+=("$!")
ready "$!" "$ADMIN_ORIGIN" admin
status=0
(cd apps/storefront && GLASS_TEST_ROOT="$work/apps/storefront" bunx playwright test --trace=off --output="$out/playwright") || status=$?
kill -0 "${pids[1]}" || { cat "$tmp/collector.log"; exit 1; }
node scripts/web-coverage.mjs report
exit "$status"
