# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- 商城运营人员：在独立管理后台维护 CIGAR WHARF 商城首页，需要无需修改代码即可调整页面结构与内容。
- 店铺管理员：负责审核并将装修草稿发布到正式商城。

## Product Purpose

将原有店铺外观设置升级为首页可视化装修工作台，让运营人员通过模块拖拽、区域点选和属性编辑直观完成首页装修，并在发布前准确知道修改会影响哪里。

## Operating Context

- 首版范围为首页完整装修：页眉、页脚、Banner 与首页内容模块。
- 采用预设模块拖拽排序，而非像素级自由画布，以保证移动端与桌面端的稳定适配。
- 修改实时显示在后台预览中，先形成草稿；只有明确执行发布后，才影响正式商城。
- 现有销售渠道、静态页面和其他后台运营功能保持独立，不被装修工作台替代。

## Capabilities and Constraints

- 支持模块排序、显示/隐藏、点选编辑、未保存状态与发布状态反馈。
- 预览应复用真实商城配置和模块数据，避免与正式前台效果脱节。
- 使用现有 Bun、React、TanStack Query、Go、Huma、PostgreSQL 与强类型 API 契约链路。
- 金额继续使用整数最小货币单位，不引入浮点金额计算。
- 首页之外的页面装修暂未纳入首版，属于开放决策。

## Brand Commitments

- 品牌英文名统一为 CIGAR WHARF，中文名为雪茄码头。
- 使用用户提供的船锚雪茄 Logo 与现有商城品牌资产。

## Evidence on Hand

- 现有店铺主题设置：`apps/admin/src/features/operations/storefront.tsx`。
- 真实商城首页与主题消费链路：`apps/storefront/src/app/[locale]/page.tsx`、`apps/storefront/src/app/[locale]/layout.tsx`。
- 已确认的交互决策：首页完整装修、模块拖拽排序、草稿预览后发布。

## Product Principles

1. 所见即所得：每次修改都应立即映射到明确的商城区域。
2. 发布有边界：草稿与正式配置隔离，发布动作必须清晰可追踪。
3. 结构优先于自由绝对定位：用可靠模块保证响应式质量。
4. 复用真实数据与契约：编辑器与正式商城共享同一配置来源。

## Accessibility & Inclusion

遵循仓库 WCAG 2.2 AA 要求；拖拽操作同时提供键盘可用的上移、下移替代操作，选中、错误和发布状态不能只依赖颜色表达。
