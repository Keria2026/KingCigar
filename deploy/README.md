# 雪茄码头 Deployment Guide

使用与 `Indep-Ciga` 同源的多容器架构部署：Go API (`:8082`)、River Worker、Next.js Storefront (`:3002`)、Vite Admin SPA + Caddy 边缘反代。

将 [环境变量示例](.env.example) 复制到服务器上的 `/etc/king-cigar/production.env`，文件权限设为 `0600`。为 PostgreSQL、会话签名和支付 Webhook 各生成独立的密钥。设置 `PRIMARY_ADMIN_PASSWORD` 以初始化主超级管理员 `admin@cigarharbor.example`（后台采用应用内单步账号密码登录与角色权限鉴权，不再额外弹出一层浏览器 Basic Auth）。设置 `TURNSTILE_SECRET_KEY`（API）与 `TURNSTILE_SITE_KEY`（商城构建参数）为 Cloudflare Turnstile 的正式密钥，缺失时部署会失败；注册验证码接口依赖人机验证。

```sh
docker compose --env-file /etc/king-cigar/production.env -f deploy/compose.yml config --quiet
COMPOSE_PARALLEL_LIMIT=1 docker compose --env-file /etc/king-cigar/production.env -f deploy/compose.yml build api storefront edge
docker compose --env-file /etc/king-cigar/production.env -f deploy/compose.yml up -d --no-build
```

通过同机 Cloudflare Tunnel 部署时，保持 `EDGE_BIND=127.0.0.1`，将商城和后台的 HTTPS 地址分别写入 `SHOP_ORIGIN` 和 `ADMIN_ORIGIN`。两个 Tunnel 路由分别转发到 `http://127.0.0.1:28080` 和 `http://127.0.0.1:28081`。更换域名后需要重建前端镜像。

邮箱验证码需要配置 SMTP，媒体上传需要配置 R2。商城公开代理允许查询订单和管理客户账户，订单创建及支付 Webhook 需在接入正式支付渠道后配置。
