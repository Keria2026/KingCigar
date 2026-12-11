import { Button } from "@repo/ui";
import { AlertCircle, BookOpen, HelpCircle } from "lucide-react";
import { type ReactElement, useState } from "react";
import { useAdminLang } from "../../features/layout/admin-shell";
import { AdminDialog } from "./admin-dialog";

type PageGuideId =
  | "overview"
  | "orders"
  | "brands"
  | "catalog"
  | "customers"
  | "marketing"
  | "storefront"
  | "agents"
  | "payments"
  | "roles"
  | "audit"
  | "partner";

interface GuideCopy {
  title: string;
  summary: string;
  howTo: readonly string[];
  impacts: readonly string[];
}

const PAGE_GUIDES: Record<PageGuideId, { zh: GuideCopy; en: GuideCopy }> = {
  overview: {
    zh: {
      title: "经营总览",
      summary: "实时查看已付营收、待处理订单与低库存告警，作为每日开班巡检入口。",
      howTo: [
        "顶部指标卡与库存健康游标会随订单 SSE 实时自动刷新，无需手动刷新。",
        "点击「查看全部订单」可直达订单履约与售后处理。",
        "看到「低库存」标红 SKU 时，点击「管理库存」即可直接补货调库存。",
      ],
      impacts: ["本页为纯只读实时看板，不会修改任何业务数据。"],
    },
    en: {
      title: "Overview",
      summary: "Real-time dashboard for paid revenue, pending orders, and low-stock alerts.",
      howTo: [
        "KPI metrics and stock health gauge auto-refresh via live SSE order stream.",
        "Jump straight to Orders or SKUs from each section header.",
        "Watch red low-stock rows to restock before items sell out.",
      ],
      impacts: ["Read-only overview; no business data is modified here."],
    },
  },
  orders: {
    zh: {
      title: "订单与售后",
      summary: "处理买家海淘订单的备货发货、物流单号回填及退换货售后工单。",
      howTo: [
        "通过顶部状态标签或搜索框（订单号/姓名/运单号）快速筛单。",
        "点击「查看订单」推进状态（已付款 → 待发货 → 已发货 → 已签收）并录入国际运单号。",
        "在页面下方「售后退换申请」中审批买家的退货、退款或换货请求。",
      ],
      impacts: [
        "推进状态与录入运单号后，前台「订单追踪页」与买家账户会实时同步。",
        "取消未付订单或勾选「退货回库」会立即释放/补回对应 SKU 库存并记入库存流水。",
        "已付款订单计入经营营收与代理分润核算，不可删除；仅「已取消」的未付作废订单可手动清理删除。",
      ],
    },
    en: {
      title: "Orders & Returns",
      summary: "Fulfill orders, attach tracking numbers, and resolve customer return tickets.",
      howTo: [
        "Filter orders by status tabs or search by order number, recipient, or tracking ID.",
        "Open an order to advance status and save international tracking info.",
        "Review and approve/complete RMA return requests below the order table.",
      ],
      impacts: [
        "Status and tracking updates appear immediately on the storefront Order Tracker.",
        "Cancelling unpaid orders or restocking approved returns updates live SKU inventory.",
        "Paid orders feed directly into revenue KPIs and agent commissions.",
      ],
    },
  },
  brands: {
    zh: {
      title: "品牌管理",
      summary: "维护商城品牌资料。",
      howTo: ["新增品牌或编辑产地与标签。", "点击「查看 SKU」查看该品牌的商品。"],
      impacts: ["商城展示有在售 SKU 的品牌。"],
    },
    en: {
      title: "Brand management",
      summary: "Maintain storefront brand profiles.",
      howTo: [
        "Create brands and edit their origin and tags.",
        "Select View SKUs to see the brand’s listings.",
      ],
      impacts: ["Brands with active SKUs appear in the storefront."],
    },
  },
  catalog: {
    zh: {
      title: "SKU 管理",
      summary: "每个 SKU 都有独立的详情页、售价和库存。",
      howTo: [
        "选择品牌，点击「新增 SKU」填写名称、编码和售价。",
        "在 SKU 行里编辑图片、包装和上架状态，或直接调整库存。",
      ],
      impacts: ["顾客可以按品牌筛选，并直接购买选中的 SKU。"],
    },
    en: {
      title: "SKU management",
      summary: "Each SKU has its own listing, price and inventory.",
      howTo: [
        "Select a brand and use New SKU to enter a name, code and price.",
        "Use the row actions to edit a listing or adjust stock.",
      ],
      impacts: ["Customers can filter by brand and buy the selected SKU."],
    },
  },
  customers: {
    zh: {
      title: "客户管理",
      summary: "查看注册与下单买家的历史消费、联系档案，维护客户标签备注及归属代理。",
      howTo: [
        "通过姓名、邮箱或城市快速搜索客户。",
        "点击客户姓名查看 360° 档案与历史订单明细。",
        "编辑客户备注、标签、归属代理或账户启用状态；无历史订单的测试/垃圾账号可直接「删除」。",
      ],
      impacts: [
        "修改「归属代理」会影响该客户后续新订单的业绩归因与代理提成（不影响已成交旧单）。",
        "停用客户账户后，该客户将无法在前台登录。",
      ],
    },
    en: {
      title: "Customers",
      summary:
        "View customer profiles, spend history, CRM notes, tags, and assigned affiliate partner.",
      howTo: [
        "Search customers by name, email, or city.",
        "Click a customer name to inspect full order history and profile details.",
        "Edit CRM notes, tags, assigned partner, or account status.",
      ],
      impacts: [
        "Updating assigned agent changes attribution for future orders (past orders remain intact).",
        "Disabling an account prevents customer sign-in on the storefront.",
      ],
    },
  },
  marketing: {
    zh: {
      title: "优惠码",
      summary: "管理顾客可在结账时使用的优惠码。",
      howTo: [
        "创建百分比折扣、人民币固定减免或免运费券，并设置最低消费门槛与次数上限。",
        "在优惠码列表中编辑、停用或删除优惠码。",
      ],
      impacts: ["启用的优惠码会立即在商城结账页生效。"],
    },
    en: {
      title: "Discount codes",
      summary: "Manage the codes customers can apply at checkout.",
      howTo: [
        "Create percentage, fixed CNY, or free-shipping codes with minimum spend and usage limits.",
        "Edit, disable, or delete a code from the list.",
      ],
      impacts: ["Active discount codes take effect immediately at checkout."],
    },
  },
  storefront: {
    zh: {
      title: "店铺与渠道",
      summary:
        "通过真实商城预览装修首页页眉、Banner、内容模块与页脚，并管理销售渠道及静态政策正文。",
      howTo: [
        "在 Puck 画布上拖动模块调整顺序，或把图文模块拖到插入线处。点击内容区标题可直接改字。",
        "悬停并点击原文直接输入。图片上的更换按钮可以上传素材，链接图标可修改跳转地址。",
        "点击「保存草稿」保留工作进度，确认影响范围后点击「发布上线」；需要还原时选择「放弃修改」。",
        "在「销售渠道」中控制渠道启停与库存同步，在「服务与保障内容页」维护政策正文。",
      ],
      impacts: [
        "草稿只影响后台预览；发布后才会修改正式首页布局、Banner、公告、页眉页脚与主题。",
        "装修保存带版本校验，若其他管理员已先保存，需要加载最新版本后再继续，避免覆盖他人工作。",
      ],
    },
    en: {
      title: "Store & Channels",
      summary:
        "Visually decorate the homepage header, hero, sections and footer with a real storefront preview, plus channels and policy pages.",
      howTo: [
        "Drag sections on the Puck canvas or drop a content block at an insertion line. Click text to edit in place. Use the image or link controls on the canvas to replace media and destinations.",
        "Edit localized copy, carousel media, links and visibility while the live preview updates immediately.",
        "Save a draft, review the affected regions, then Publish. Discard returns to the published revision.",
        "Manage sales channels and localized policy pages below the visual editor.",
      ],
      impacts: [
        "Drafts only affect the admin preview; publishing updates the public homepage, header, footer and theme.",
        "Revision checks prevent one operator from silently overwriting another operator's saved work.",
      ],
    },
  },
  agents: {
    zh: {
      title: "代理与佣金",
      summary: "管理多级代理关系、返佣比例、逐单毛利报表及佣金结算。",
      howTo: [
        "点击「新增代理」分配专属推荐码与分佣额度。下级成交时，上级获得与直属下级之间的比例差额。",
        "点击任意代理行的「利润报表」，查看该代理名下逐单营收、商品成本、运费、净利润与提成明细。",
        "订单完成付款后，在「佣金流水」或利润报表内点击「结算佣金」标记打款完成。",
      ],
      impacts: [
        "无直属下级、无归因订单及佣金流水的误建代理可直接「删除」；已有业绩的代理请改为「停用」。",
        "代理凭自己账号密码可登录 `/partner` 代理工作台查看个人业绩与佣金。",
      ],
    },
    en: {
      title: "Partners & Commissions",
      summary:
        "Manage multi-level affiliate partners, commission rates, order P&L reports, and payouts.",
      howTo: [
        "Assign a commission budget to each root partner. Each partner can pass part of their rate to a direct child.",
        "Open Profit Report on any partner to audit order revenue, unit cost, net profit, and split.",
        "Mark eligible commissions as settled once paid out.",
      ],
      impacts: [
        "Rate changes apply to new orders only; suspended partners stop accruing new referrals.",
        "Active partners can sign in to /partner to view their own performance.",
      ],
    },
  },
  payments: {
    zh: {
      title: "支付渠道",
      summary: "配置收银台网关参数、沙箱/生产模式，并切换全站默认支付渠道。",
      howTo: [
        "点击「新建支付渠道」或「编辑渠道」配置接口地址、回调签名密钥与支持币种。",
        "修改前可点击「检测连接」验证网关连通性。",
        "点击「设为默认渠道」启用目标支付通道；未激活的自定义渠道可直接「删除」。",
      ],
      impacts: [
        "切换默认支付渠道会立即改变前台结账页拉起的收银台方式。",
        "错误配置密钥会导致支付回调验签失败，建议先在沙箱模式测试通过后再切生产。",
      ],
    },
    en: {
      title: "Payment Gateways",
      summary:
        "Configure checkout payment providers, test connectivity, and switch the active gateway.",
      howTo: [
        "Add or edit provider endpoints, mode (sandbox/live), and webhook settings.",
        "Run Test to validate connectivity before activating.",
        "Click Activate to set the store's default checkout gateway.",
      ],
      impacts: [
        "Switching the active gateway immediately affects how storefront orders collect payment.",
        "Mismatched webhook secrets will reject payment callbacks.",
      ],
    },
  },
  roles: {
    zh: {
      title: "角色与权限",
      summary: "按岗位划分后台功能权限（RBAC），并为运营、仓管、财务等成员分配独立账号。",
      howTo: [
        "在「角色与权限范围」页签新建或编辑角色，按业务模块勾选允许的读写权限。",
        "切换到「管理员账号」页签创建、编辑、重置密码、启停或删除离职员工账号（不可删自己与最后一位超管）。",
        "超级管理员角色受系统保护，始终保留全量权限以防误锁。",
      ],
      impacts: [
        "调整角色权限或停用员工账号后，对应成员下次请求后台接口会立即按新权限拦截并自动隐藏无权访问的侧边栏菜单。",
      ],
    },
    en: {
      title: "Roles & Access",
      summary: "Define fine-grained RBAC roles and manage individual admin staff accounts.",
      howTo: [
        "Create or edit roles and check allowed module permissions under Roles tab.",
        "Create staff logins, assign roles, reset passwords, or disable accounts under Staff tab.",
        "The system Super Admin role is protected against accidental lockout.",
      ],
      impacts: [
        "Permission and status changes apply immediately to both API enforcement and sidebar visibility.",
      ],
    },
  },
  audit: {
    zh: {
      title: "操作记录",
      summary: "不可篡改的后台关键操作审计日志，用于核查改价、调库、履约、权限变更等历史。",
      howTo: [
        "按「操作对象」（订单、SKU、库位、角色等）筛选，或输入关键字检索操作人与变更摘要。",
        "结合时间与实体 ID 追溯任意一次敏感修改。",
      ],
      impacts: ["本页为只读安全审计台账，任何角色均不可编辑或删除记录。"],
    },
    en: {
      title: "Audit Logs",
      summary:
        "Immutable security trail of admin changes across orders, SKUs, stock, roles, and settings.",
      howTo: [
        "Filter by resource type or search by actor, action, or summary keywords.",
        "Use timestamps and entity IDs to investigate any configuration or stock change.",
      ],
      impacts: ["Strictly read-only audit ledger; records cannot be edited or deleted."],
    },
  },
  partner: {
    zh: {
      title: "代理分销工作台",
      summary: "代理个人专属看板，用于复制推广链接、查看直推与下级团队订单及佣金结算进度。",
      howTo: [
        "在顶部复制您的专属推广链接分享给客户，客户访问下单即自动归因。",
        "切换「推广订单」「佣金明细」「直属下级」查看实时业绩。",
        "每位代理可在「直属下级」中创建下级并调整其分佣额度。",
      ],
      impacts: ["新建下级代理后会立即生成其专属推荐码与登录账号；本工作台仅展示您名下数据。"],
    },
    en: {
      title: "Partner Portal",
      summary:
        "Dedicated affiliate portal to share referral links, track orders, commissions, and sub-agents.",
      howTo: [
        "Copy your referral link to attribute storefront orders automatically.",
        "Switch tabs to review orders, commission payouts, and your sub-agent team.",
        "Each partner can invite direct sub-agents and allocate part of their rate.",
      ],
      impacts: ["Only your own attributed orders and team data are accessible here."],
    },
  },
};

/** Compact "? 使用说明" button placed beside every Admin page title, opening a concise usage & impact dialog. */
export function PageGuideButton({ page }: { page: PageGuideId }): ReactElement {
  const { lang } = useAdminLang();
  const zh = lang === "zh";
  const [open, setOpen] = useState(false);
  const guide = PAGE_GUIDES[page][lang];

  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-label={`${guide.title} ${zh ? "使用说明" : "guide"}`}
        onClick={() => setOpen(true)}
        className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-full border border-[#dfd8ca] bg-[#faf8f4] px-2.5 text-xs font-medium text-[#6a4c28] transition hover:border-[#0f2140]/35 hover:bg-white hover:text-[#0f2140] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#806037]"
      >
        <HelpCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>{zh ? "使用说明" : "Guide"}</span>
      </button>

      <AdminDialog
        open={open}
        onClose={() => setOpen(false)}
        title={`${guide.title} · ${zh ? "使用说明" : "Quick Guide"}`}
        size="md"
      >
        <div className="space-y-4 text-sm text-slate-700">
          <p className="rounded-xl border border-[#e5dfd3] bg-[#faf8f4] px-4 py-3 font-medium text-[#0f2140]">
            {guide.summary}
          </p>

          <section className="space-y-2">
            <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[#6a4c28]">
              <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{zh ? "怎么用" : "How to use"}</span>
            </h3>
            <ol className="space-y-2">
              {guide.howTo.map((step, index) => (
                <li key={step} className="flex items-start gap-2.5 leading-relaxed">
                  <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#0f2140] text-[11px] font-bold text-[#dcba83] tabular-nums">
                    {index + 1}
                  </span>
                  <span>{step}</span>
                </li>
              ))}
            </ol>
          </section>

          <section className="space-y-2 rounded-xl border border-amber-200/80 bg-amber-50/60 px-4 py-3">
            <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-amber-900">
              <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{zh ? "会影响什么" : "What it affects"}</span>
            </h3>
            <ul className="space-y-1.5 text-amber-950/90">
              {guide.impacts.map((impact) => (
                <li key={impact} className="flex items-start gap-2 leading-relaxed">
                  <span
                    className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-700"
                    aria-hidden="true"
                  />
                  <span>{impact}</span>
                </li>
              ))}
            </ul>
          </section>

          <div className="flex justify-end border-t border-stone-200 pt-3">
            <Button variant="primary" size="sm" onClick={() => setOpen(false)}>
              {zh ? "知道了" : "Got it"}
            </Button>
          </div>
        </div>
      </AdminDialog>
    </>
  );
}
