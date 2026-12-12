FROM oven/bun:1.3.14 AS bun
FROM node:24-bookworm-slim AS build
COPY --from=bun /usr/local/bin/bun /usr/local/bin/bun
WORKDIR /src
COPY package.json bun.lock ./
COPY patches/ patches/
COPY apps/storefront/package.json apps/storefront/
COPY apps/admin/package.json apps/admin/
COPY packages/api-client/package.json packages/api-client/
COPY packages/ui/package.json packages/ui/
COPY packages/liquid-glass/package.json packages/liquid-glass/
RUN bun install --frozen-lockfile
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1

FROM build AS storefront-build
ARG SHOP_ORIGIN
ARG MEDIA_CDN_BASE_URL
ARG TURNSTILE_SITE_KEY
ENV NEXT_PUBLIC_API_BASE_URL="" \
    NEXT_PUBLIC_SITE_URL=${SHOP_ORIGIN} \
    NEXT_PUBLIC_MEDIA_CDN_BASE_URL=${MEDIA_CDN_BASE_URL} \
    NEXT_PUBLIC_TURNSTILE_SITE_KEY=${TURNSTILE_SITE_KEY} \
    NEXT_STANDALONE=1 \
    NODE_OPTIONS=--max-old-space-size=1024
RUN bun run --filter @repo/storefront build

FROM node:24-bookworm-slim AS storefront
WORKDIR /app
ENV NODE_ENV=production HOSTNAME=0.0.0.0 PORT=3002
COPY --from=storefront-build /src/apps/storefront/.next/standalone/ ./
COPY --from=storefront-build /src/apps/storefront/.next/static/ ./apps/storefront/.next/static/
COPY --from=storefront-build /src/apps/storefront/public/ ./apps/storefront/public/
RUN install -d -m 0750 -o node -g node /app/apps/storefront/.next/cache /app/apps/storefront/.next/cache/sitemaps
USER node
CMD ["node", "apps/storefront/server.js"]

FROM build AS admin-build
ARG ADMIN_ORIGIN
ARG SHOP_ORIGIN
ARG MEDIA_CDN_BASE_URL
ENV VITE_API_BASE_URL=${ADMIN_ORIGIN} \
    VITE_STOREFRONT_BASE_URL=${SHOP_ORIGIN} \
    VITE_MEDIA_CDN_BASE_URL=${MEDIA_CDN_BASE_URL}
RUN bun run --filter @repo/admin build

FROM caddy:2.10-alpine AS edge
COPY --from=admin-build /src/apps/admin/dist/ /srv/admin/
COPY deploy/Caddyfile /etc/caddy/Caddyfile
