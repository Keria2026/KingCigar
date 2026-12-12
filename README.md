# 雪茄码头 — 瑞士保税直邮中国海淘雪茄独立站

基于 `Indep-Ciga` 同源技术栈（**Go + Chi + Huma OpenAPI 3.1 + PostgreSQL 16 + sqlc + goose + River + Redis + Cloudflare R2/MinIO + Next.js 16 + Vite/TanStack + Bun**）构建，并通过 **REA 逆向工程证据链** 1:1 复刻 `https://mistercigar.com/zh/` 的视觉体系、雪茄规格参数表、产区分类树与交互体验，面向中国海淘雪茄客提供简体中文优先、港币（HKD）默认计价、美元（USD）切换与原币支付、Boveda 69% 恒湿密封与跨境分箱清关下单能力。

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

## 浏览器回归测试

本机需安装 Docker Compose、Go、goose、Bun 和 Playwright 的 Chromium 或系统 Chrome。这三个命令共用测试端口，请依次运行。每个命令单独创建并清理数据库、Redis、邮件和对象存储，测试账号仅在该次运行中有效。

- `make coverage-controls` 跑顾客、管理员、员工和代理的操作流程，同时检查应用 JSX 中的事件回调、按钮、链接和表单输入。另有四个独立购物会话同时预订最后一件库存，校验取消释放和跨币种重试。未触发的交互会使检查失败，文件、行号和动作可在 `test-results/ui-controls/controls.json` 查看。同一组件在多行商品中复用时按声明位置计一次。第三方验证码和独立的 Liquid Glass 库不计入这个指标。
- `make test-traffic` 用 3 个并行浏览器工作进程模拟 192 位独立访客，覆盖 8 种屏幕尺寸。使用本地演示收款，结束后核对 12 笔港币订单、12 笔美元订单、逐单港币折算和剩余库存。
- `make coverage-web` 汇总前端单元测试、服务端渲染与浏览器操作的语句和行覆盖率。与控件测试一样，它会在临时数据库为新建账号准备 201 笔顾客订单、101 张售后单和 21 笔退单佣金，实测顾客、管理员和代理看到的分页与合计。单独用 `make coverage-go` 检查后端语句覆盖率，需先配置独立测试数据库并运行迁移。

## 默认访问入口

- 前台商城（中文海淘默认 `/zh`）：`http://localhost:3002/zh`
- 管理后台 SPA：`http://localhost:5175`
- 后端 OpenAPI 3.1 文档：`http://localhost:8082/docs`
- Mailpit 邮件测试台：`http://localhost:18025`
- MinIO 对象存储控制台：`http://localhost:19001`

### 商城账户与代理

管理员处理超时到账、退单佣金与库存时，请参阅[订单收款与退单佣金操作说明](docs/domain/order-and-commission-operations.md)。

应用数据库迁移后，使用 `make dev` 启动服务。访问商城的 `/zh/account` 创建账户。开发环境的验证邮件可在 Mailpit 的本地网页端查看。验证邮箱后，账户可查看该邮箱的历史订单。

管理后台默认入口为 `http://localhost:5175/`。在本地 `.env` 中设置独立的 `PRIMARY_ADMIN_PASSWORD`（12–72 字节），API 启动时会为 `admin@cigarharbor.example` 配置该密码。管理员在「代理与佣金」创建代理账号。代理从 `http://localhost:5175/partner` 登录，复制带 `?ref=` 的商城推广链接。一级代理可创建二级代理。

启用营销渠道后，商城可按受支持的 `utm_source`  归因，并通过相同的 SKU 库存下单。线下 POS、社媒或承运商的外部接口需要按服务商接入。
