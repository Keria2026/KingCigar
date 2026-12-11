---
version: 1
slug: "src-features-operations-storefront-tsx"
primary_target: "src/features/operations/storefront.tsx"
related_targets: []
---

# Storefront visual editor

## Scope

首页完整装修：页眉、Banner、内容模块与页脚。保留现有静态页面与销售渠道管理。访客模式为 Operate。

## Audience and task

商城运营人员通过模块拖拽、区域点选、属性编辑和语言/设备预览完成首页草稿，并明确发布后影响正式商城。

## Direction contract

THESIS: 三栏装修工作台把“结构、真实效果、属性”放在同一视野，拒绝先用表单保存、再猜测前台效果的割裂流程。

OWN-WORLD: 沿用后台 Porcelain 画布、Geneva Navy 文字与 Heritage Gold 选中态；面板以分隔线和密度区分，不另建视觉体系，不堆叠卡片。

STORY: 运营人员先点选或拖动模块，立即在中央真实商城预览看到位置与选中框，再在右侧修改字段；顶部持续说明草稿状态，发布后正式商城才改变。

FIRST VIEWPORT: 顶部为页面标题、设备/语言控制、放弃草稿与发布主按钮；左侧为页眉、内容模块、页脚结构树，中间为可缩放 iframe 预览，右侧为选中区域属性与影响范围。窄屏改为结构/预览/属性三个页签。

FORM: 在既有店铺管理页内扩展三栏编辑器，保留页面下方销售渠道；seed: none (pinned) “首页完整装修、模块拖拽排序、草稿预览后发布”。

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
