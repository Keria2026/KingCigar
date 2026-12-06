# AGENTS.md — KingCigar (Chinese Haitao Luxury Cigar E-Commerce)

本文件是仓库内所有 AI Coding Agent 的最高工程与编码规范。执行任何初始化、功能开发或重构任务前，必须遵循本文档锁定的技术选型、全球权威编码标准、目录边界、契约生成流程与跨境雪茄电商领域红线。

---

## 1. AI-First 架构设计原则

1. **单事实来源与强类型契约（Schema → Code）**：`goose` 定义 Schema → `sqlc` 生成 Go SQL 代码 → `Huma` 导出 OpenAPI 3.1 → `openapi-typescript` 生成前端 SDK。禁止手写重复的 DTO/Type。
2. **显式优于魔法**：拒绝重型 DI 容器、ORM 隐式懒加载与隐式全局状态，确保单条业务链路在少量文件内完全可读。
3. **模块化单体（Modular Monolith）+ Monorepo**：前后端同仓、后端按业务域垂直切片，便于单次上下文完成「SQL → Go API → OpenAPI → 前端 UI」端到端变更。
4. **快速确定性验证闭环**：所有改动必须通过编译、静态检查、Lint 与真实数据库测试后才算完成。

---

## 2. 锁定技术栈（Locked Tech Stack）

| 层级 | 技术选型 | 关键约定 |
| :--- | :--- | :--- |
| **前端运行时 & 包管理** | **Bun** (`bun` / `bunx`) | 严禁混用 `npm`/`yarn`/`pnpm` 或提交其 lockfile |
| **前端语言 & 样式** | **TypeScript (`strict: true`) + Tailwind CSS + shadcn/ui** | 禁止 `any`；shadcn 组件源码进仓，避免多 UI 库混用 |
| **前台商城 (`apps/storefront`)** | **Next.js (App Router)** | SSR/ISR 负责 SEO、多语言（默认 `zh` 中文海淘）、与 Core Web Vitals |
| **管理后台 (`apps/admin`)** | **Vite + React + TanStack Router** | 纯 SPA，与前台物理隔离、独立域名与独立鉴权 |
| **前端请求与状态** | **TanStack Query + `openapi-fetch` + `openapi-typescript`** | 全部接口通过 `@repo/api-client` 强类型调用 |
| **前端质量 & 测试** | **Biome** + **`bun test`** + **Playwright** | 统一用 Biome 替代 ESLint + Prettier |
| **后端语言 & Web 框架** | **Go (1.26+)** + **Chi (`go-chi/chi/v5`)** + **Huma (`huma/v2`)** | 兼容标准 `net/http`，Huma 负责参数校验、RFC 9457 错误与 OpenAPI 3.1 |
| **数据库访问层** | **PostgreSQL 16+** + **`pgx/v5`** + **`sqlc`** + **`goose`** | 严格 SQL-First，禁止引入 GORM 等 ORM |
| **缓存 & 异步任务队列** | **Redis** + **River (`riverqueue/river`)** | River 与业务 SQL 同事务入队（Transactional Outbox）；Redis 专职缓存与限流 |
| **对象存储 & 媒体 CDN** | **Cloudflare R2**（S3 兼容） | 本地开发使用 MinIO 模拟；仅存 `object_key`，通过 CDN 域名渲染 |
| **后端质量 & 测试** | **`golangci-lint`** + **`go vet`** + **`go test -race`** | 核心交易/库存逻辑连接真实 Docker Postgres 跑集成测试 |
| **本地编排** | **Docker Compose** + **`Makefile`** | 统一基础设施与命令入口 |

---

## 3. 标准仓库目录结构（Canonical Layout）

```text
.
├── AGENTS.md                         # 本指南
├── Makefile                          # 唯一标准命令入口 (up, migrate-up, gen, check, test, build, dev)
├── docker-compose.yml                # 本地依赖 (postgres:15432, redis:16379, mailpit:11025/18025, minio:19000/19001)
├── package.json                      # Bun workspace 根配置
├── biome.json                        # 前端全局 Lint / Format 配置
├── contracts/
│   └── openapi.json                  # [自动生成] 由后端 Huma 导出的 OpenAPI 3.1 契约
├── docs/
│   ├── adr/                          # MADR 架构决策记录 (0001-xxx.md)
│   └── domain/                       # REA 证据账本、雪茄领域模型、海淘规则与状态机
├── backend/                          # Go 模块化单体 (go.mod)
│   ├── .golangci.yml                 # golangci-lint v2 权威规则集配置
│   ├── sqlc.yaml                     # sqlc 配置
│   ├── cmd/
│   │   ├── api/                      # HTTP API 服务入口 (:8082)
│   │   ├── worker/                   # River 异步任务 Worker 入口
│   │   ├── river-migrate/            # River 队列建表工具
│   │   └── openapi-gen/              # 离线导出 contracts/openapi.json 工具
│   ├── db/
│   │   ├── migrations/               # goose SQL 迁移文件（已合并严禁修改）
│   │   └── queries/                  # 按模块拆分的 sqlc 查询文件 (*.sql)
│   └── internal/
│       ├── config/                   # 环境变量解析与启动时 Fail-Fast 校验
│       ├── platform/                 # 跨模块底座：db/pgx, events, r2, riverqueue, logger, httpserver, i18n
│       ├── sqlcgen/                  # [自动生成] sqlc 输出目录，禁止手改
│       └── modules/                  # 业务域垂直切片
│           ├── store/                # 门店语言、币种、海淘运费/满减配置
│           ├── catalog/              # 雪茄品系、产区、规格参数、多语言翻译、SKU、品鉴评价
│           ├── pricing/              # 多币种汇率快照、多件组合折扣、海淘满额阶梯减免、免邮阈值
│           ├── order/                # 购物车报价、订单状态机、库存锁定/扣减/超时释放
│           ├── payment/              # PaymentProvider 抽象、Webhook 幂等回调、Hosted Demo 支付
│           ├── admin/                # 后台管理聚合接口、SSE 实时订单流与审计日志
│           └── media/                # R2 预签名上传与媒体元数据
├── apps/
│   ├── storefront/                   # Next.js (App Router) 1:1 Mister Cigar 复刻海淘前台 (:3002)
│   └── admin/                        # Vite + React 独立管理后台 (:5175)
└── packages/
    ├── api-client/                   # [部分自动生成] openapi-typescript 产物 + openapi-fetch 封装
    └── ui/                           # 前后台复用的纯展示 UI 与整数金额格式化基础组件
```

---

## 4. 标准工作流与契约生成（`Makefile`）

| 命令 | 用途 |
| :--- | :--- |
| `make up` / `make down` | 启动 / 停止本地 Docker Compose 依赖（Postgres, Redis, Mailpit, MinIO） |
| `make migrate-up` / `make migrate-down` | 执行 `goose` 数据库迁移与 River 队列迁移 |
| `make gen` | **全链路代码生成**：`sqlc generate` → 导出 `contracts/openapi.json` → 生成 `@repo/api-client` |
| `make check` | **静态门禁**：`go vet` + `golangci-lint run` + `bun run typecheck` + `bunx biome check .` |
| `make test` | 运行后端 `go test -race ./...` 与前端单元测试 |
| `make build` | 编译 Go 二进制与 Next.js / Vite 前端生产包 |
| `make dev` | 本地并行启动 Go API、River Worker、Storefront、Admin |

**生成文件铁律**：严禁手改 `backend/internal/sqlcgen/**`、`contracts/openapi.json`、`packages/api-client/src/schema.d.ts`。任何 SQL 或 Huma 接口变更后必须立即运行 `make gen`。

---

## 5. 编码规范与安全红线

1. **金额零浮点原则**：
   - 数据库基准货币为瑞士法郎分 `base_price_chf_cents BIGINT`（直接对齐瑞士官方雪茄价目表），全链路使用 `int64` 最小货币单位 + ISO-4217 币种码（`CNY`, `CHF`, `USD`, `EUR`, `HKD`）+ 整型 `exchange_rate_ppm`（百万分比汇率）。
   - 严禁在 Go 或前端使用 `float32`/`float64` 进行金额或汇率计算；前端仅通过 `Intl.NumberFormat` 格式化后端返回的整数分值。
2. **订单状态机与超时释放**：
   - `pending_payment` → `paid` → `processing` → `shipped` → `delivered` / `cancelled` / `refunded` 必须经过集中式状态机校验，并在下单同事务通过 River 调度 30 分钟未支付自动释放库存任务。
3. **支付抽象与强制幂等**：
   - 面向 `PaymentProvider` 接口编程；下单强制校验 `Idempotency-Key`；Webhook 校验 HMAC-SHA256 并按 `(provider, event_id)` 幂等去重；严禁接触原始银行卡 PAN/CVV。
4. **Golang & TypeScript 严格标准**：
   - Go 遵守 Effective Go + Uber Go Style Guide + `golangci-lint` v2（导出标识符完整 GoDoc、`context.Context` 首参、早返回、表驱动测试）。
   - TS 开启 `strict: true`、`noUncheckedIndexedAccess: true`、`verbatimModuleSyntax: true`，禁用 `any` 与 `!`；React 遵守 Rules of React 与 WCAG 2.2 AA。
5. **完成门禁（Definition of Done）**：
   - `make gen`、`make check`、`make test`、`make build` 必须全部通过，且报告所有真实执行结果与关键文件路径。
