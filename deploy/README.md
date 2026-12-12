# 雪茄码头 Deployment Guide

使用与 `Indep-Ciga` 同源的多容器架构部署：Go API (`:8082`)、River Worker、Next.js Storefront (`:3002`)、Vite Admin SPA + Caddy 边缘反代。

将 [环境变量示例](.env.example) 复制到服务器上的 `/etc/king-cigar/production.env`，文件权限设为 `0600`。为 PostgreSQL、会话签名和支付 Webhook 各生成独立的密钥。设置 `PRIMARY_ADMIN_PASSWORD` 以初始化主超级管理员 `admin@cigarharbor.example`（后台采用应用内单步账号密码登录与角色权限鉴权，不再额外弹出一层浏览器 Basic Auth）。设置 `TURNSTILE_SECRET_KEY`（API）与 `TURNSTILE_SITE_KEY`（商城构建参数）为 Cloudflare Turnstile 的正式密钥，缺失时部署会失败；注册验证码接口依赖人机验证。

```sh
docker compose --env-file /etc/king-cigar/production.env -f deploy/compose.yml config --quiet
COMPOSE_PARALLEL_LIMIT=1 docker compose --env-file /etc/king-cigar/production.env -f deploy/compose.yml build api storefront edge
docker compose --env-file /etc/king-cigar/production.env -f deploy/compose.yml up -d --no-build
```

通过同机 Cloudflare Tunnel 部署时，保持 `EDGE_BIND=127.0.0.1`，将商城和后台的 HTTPS 地址分别写入 `SHOP_ORIGIN` 和 `ADMIN_ORIGIN`。两个 Tunnel 路由分别转发到 `http://127.0.0.1:28080` 和 `http://127.0.0.1:28081`。更换域名后需要重建前端镜像。

邮箱验证码可使用本地 SMTP 中继，或设置 `SMTP_USERNAME`、`SMTP_PASSWORD`、`SMTP_IMPLICIT_TLS=true` 和供应商的 TLS 端口。媒体上传使用 R2。商城代理提供购物车报价、下单、订单查询和顾客账户入口。生产人工收款由管理员核实后登记。接入第三方在线支付时，还需为该渠道配置对应的签名回调路由。

## 从人民币切换至港币和美元

版本 30 会在一个事务内改写金额并重命名列。切换前暂停写入和后台任务，备份 PostgreSQL 并确认可还原，再用同一版本的迁移、API、Worker、商城和后台完成升级。将所有显式设置的 `DEFAULT_CURRENCY` 改成 `HKD`。本地用 `make migrate-up`。生产的 Compose 配置已经指定港币。

- 商品售价、原价、成本、固定优惠、门槛和待结佣金按旧系统预设的 `880 / 815` 折算，四舍五入到港仙。比例优惠保持不变。
- 港币是默认展示和入账币种。美元订单使用下单时保存的汇率，收款与退款保持美元。原人民币订单和已付款佣金收据仍显示原币。迁移前的订单和佣金会计快照保存在 `currency_archive_30`。
- 开放下单前，确认实际收款渠道可收取 HKD 和 USD，核对两种币种的支付回调，以及各取一笔历史订单、部分结佣和优惠券的金额。渠道配置中的币种列表无法替代服务商实际开通情况。
- 需要回退时，停止写入、还原备份和配套应用版本，并逐笔核对切换后新增的订单和资金流水。换算涉及分币舍入，不能用反向汇率还原原数据。
