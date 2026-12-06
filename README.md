# KingCigar（雪茄皇）— 瑞士保税直邮中国海淘雪茄独立站

基于 `Indep-Ciga` 同源技术栈（**Go + Chi + Huma OpenAPI 3.1 + PostgreSQL 16 + sqlc + goose + River + Redis + Cloudflare R2/MinIO + Next.js 16 + Vite/TanStack + Bun**）构建，并通过 **REA 逆向工程证据链** 1:1 复刻 `https://mistercigar.com/zh/` 的视觉体系、雪茄规格参数表、产区分类树与交互体验，面向中国海淘雪茄客提供简体中文优先、人民币（CNY）直显、Boveda 69% 恒湿密封与跨境分箱清关下单能力。

## 快速启动

```bash
# 1. 启动本地基础设施 (PostgreSQL:15432, Redis:16379, Mailpit:11025/18025, MinIO:19000/19001)
make up

# 2. 执行数据库迁移与 River 队列建表
make migrate-up

# 3. 安装前端依赖并执行全链路代码生成 (sqlc -> OpenAPI 3.1 -> @repo/api-client)
bun install
make gen

# 4. 运行静态检查、带竞态检测的集成测试与全量构建
make check && make test && make build

# 5. 一键启动开发服务 (API:8082, Worker, Storefront:3002, Admin:5175)
make dev
```

## 默认访问入口

- 前台商城（中文海淘默认 `/zh`）：`http://localhost:3002/zh`
- 管理后台 SPA：`http://localhost:5175`
- 后端 OpenAPI 3.1 文档：`http://localhost:8082/docs`
- Mailpit 邮件测试台：`http://localhost:18025`
- MinIO 对象存储控制台：`http://localhost:19001`

### 商城账户与代理

应用数据库迁移后，使用 `make dev` 启动服务。访问商城的 `/zh/account` 创建账户。开发环境的验证邮件可在 Mailpit 的本地网页端查看。验证邮箱后，账户可查看该邮箱的历史订单。

管理后台默认入口为 `http://localhost:5175/`。在本地 `.env` 中设置独立的 `PRIMARY_ADMIN_PASSWORD`（12–72 字节），API 启动时会为 `admin@kingcigar.ch` 配置该密码。管理员在「代理与佣金」创建代理账号。代理从 `http://localhost:5175/partner` 登录，复制带 `?ref=` 的商城推广链接。一级代理可创建二级代理。

启用营销渠道后，商城可按受支持的 `utm_source` 或有效活动的 `utm_campaign` 归因，并通过相同的 SKU 库存下单。线下 POS、社媒或承运商的外部接口需要按服务商接入。
