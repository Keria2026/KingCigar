# KingCigar Deployment Guide

使用与 `Indep-Ciga` 同源的多容器架构部署：Go API (`:8082`)、River Worker、Next.js Storefront (`:3002`)、Vite Admin SPA + Caddy 边缘反代。

```sh
docker compose --env-file /etc/king-cigar/production.env -f deploy/compose.yml config --quiet
COMPOSE_PARALLEL_LIMIT=1 docker compose --env-file /etc/king-cigar/production.env -f deploy/compose.yml build api storefront edge
docker compose --env-file /etc/king-cigar/production.env -f deploy/compose.yml up -d --no-build
```
