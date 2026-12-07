import { Button } from "@repo/ui";
import { AlertCircle, BookOpen, HelpCircle } from "lucide-react";
import { type ReactElement, useState } from "react";
import { useAdminLang } from "../../features/layout/admin-shell";
import { AdminDialog } from "./admin-dialog";

type PageGuideId =
  | "overview"
  | "orders"
  | "catalog"
  | "collections"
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
  catalog: {
    zh: {
      title: "商品与规格",
      summary:
        "一站式管理雪茄商品、各包装规格（SKU）、图片主图与可售库存：系列（分类）→ 商品（款式）→ SKU（包装/价格/库存）。",
      howTo: [
        "点击「新增商品」两步即可建好商品和首个包装规格；直接在每行点击「上架 / 下架」控制前台显示。",
        "点击每行的「N 个规格 ▾」直接展开该雪茄的所有包装规格，在行内完成调库存、换主图、改价或「+ 新增包装规格」。",
        "切换到「全部规格与低库存」页签可跨商品快速筛查低库存/缺货 SKU。",
      ],
      impacts: [
        "「上架/下架」、售价、主图与库存变动会立即同步到前台商品页与结账报价。",
        "存在历史订单的商品/规格受保护不可删，可改为「下架/归档」；无历史订单的可直接删除。",
      ],
    },
    en: {
      title: "Products & SKUs",
      summary:
        "Manage cigars alongside their packaging SKUs, images, prices, and stock in one unified workspace.",
      howTo: [
        "Click New Product to create a cigar with its default SKU, and toggle On/Off right in the row.",
        "Click the N SKUs button on any row to expand its packaging variants inline for pricing, media, and stock.",
        "Switch to All SKUs & Stock to screen low-stock or out-of-stock variants store-wide.",
      ],
      impacts: [
        "Visibility, prices, primary images, and stock immediately update the storefront and checkout.",
        "Products/SKUs referenced by historical orders cannot be deleted; unpublish or archive them instead.",
      ],
    },
  },
  collections: {
    zh: {
      title: "商品系列",
      summary:
        "商品系列就是前台的分类/专题分组（如「古巴雪茄」「特别促销」），用来把商品整理展示给买家。",
      howTo: [
        "点击「创建系列」或「编辑系列」，默认直接勾选包含哪些雪茄商品（简单直观）。",
        "如需按产区、品牌或价格上限动态收录，可将选品方式切到「按条件自动收录（高级）」。",
        "通过「前台启用显示」控制展示与隐藏，不再需要的系列可直接「删除」。",
      ],
      impacts: [
        "直接控制前台菜单分类与对应 `/collections/{slug}` 专区的商品列表。",
        "一个商品可同时加入多个系列；删除系列只删分组本身，绝不会删除任何商品。",
      ],
    },
    en: {
      title: "Collections",
      summary: "Storefront categories and curated themes that group products for shoppers.",
      howTo: [
        "Create or edit a collection and check the cigars to include using the visual picker.",
        "Optionally switch to Automated rules (Advanced) for dynamic origin/brand/price matching.",
        "Toggle visibility or delete unused collections anytime.",
      ],
      impacts: [
        "Directly controls storefront navigation and collection landing pages.",
        "Deleting a collection removes only the grouping — never the products inside.",
      ],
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
      title: "营销与折扣",
      summary: "创建前台结账优惠码与 UTM 推广活动，追踪各渠道带来的成交额。",
      howTo: [
        "在「优惠码」区创建百分比折扣、人民币固定减免或免运费券，并设置最低消费门槛与次数上限。",
        "在「营销活动」区绑定推广渠道、优惠码、人民币预算与 UTM 参数，复制推广链接投放。",
        "可随时停用/删除优惠码；尚无归因订单的营销活动可直接「删除」，有归因订单的活动请改为暂停/已结束。",
      ],
      impacts: [
        "启用中的优惠码可立即在前台结账页输入生效，按人民币精确抵扣订单金额。",
        "买家通过带 `utm_campaign` 的推广链接下单后，成交单数与归因销售额会自动累计到对应活动。",
      ],
    },
    en: {
      title: "Marketing & Discounts",
      summary: "Manage storefront promo codes and UTM campaigns with live revenue attribution.",
      howTo: [
        "Create percentage, fixed CNY, or free-shipping codes with min spend and usage caps.",
        "Set up campaigns with CNY budgets, channels, and UTM tags; share the generated landing link.",
        "Disable codes or pause campaigns at any time.",
      ],
      impacts: [
        "Active discount codes immediately work at storefront checkout.",
        "Orders placed via UTM links attribute revenue and order count to the matching campaign.",
      ],
    },
  },
  storefront: {
    zh: {
      title: "店铺与渠道",
      summary: "配置前台主题配色、顶部公告、首页模块显隐、销售渠道同步及静态政策正文。",
      howTo: [
        "点击「编辑商城外观」调整主题风格、中英文顶栏公告、主视觉标题及首页 4 个区块开关。",
        "在「销售渠道」中控制线上商城、线下 POS 等渠道的启停与库存同步。",
        "在「服务与保障内容页」按语言自定义海淘清关、正品保证、湿度保障等正文，可随时恢复默认。",
      ],
      impacts: ["保存后立即影响前台商城首页布局、公告条、色系及对应 `/pages/{slug}` 政策页展示。"],
    },
    en: {
      title: "Store & Channels",
      summary:
        "Customize storefront theme, announcements, homepage sections, channels, and policy pages.",
      howTo: [
        "Click Edit storefront appearance to toggle homepage sections and update announcements.",
        "Manage channel activation and stock sync flags under Sales Channels.",
        "Override localized policy pages (shipping, authenticity, etc.) or reset to built-in copy.",
      ],
      impacts: [
        "Changes take effect immediately across the storefront layout, banners, and policy pages.",
      ],
    },
  },
  agents: {
    zh: {
      title: "代理与佣金",
      summary: "管理一级/二级分销代理架构、返佣比例、逐单毛利报表及佣金结算。",
      howTo: [
        "点击「新增代理」分配专属推荐码与直推/二级团队提成比例（支持设置上下级关系）。",
        "点击任意代理行的「利润报表」，查看该代理名下逐单营收、商品成本、运费、净利润与提成明细。",
        "订单完成付款后，在「佣金流水」或利润报表内点击「结算佣金」标记打款完成。",
      ],
      impacts: [
        "无二级下级、无归因订单及佣金流水的误建代理可直接「删除」；已有业绩的代理请改为「停用」。",
        "代理凭自己账号密码可登录 `/partner` 代理工作台查看个人业绩与佣金。",
      ],
    },
    en: {
      title: "Partners & Commissions",
      summary:
        "Manage two-tier affiliate partners, commission rates, order P&L reports, and payouts.",
      howTo: [
        "Create Level-1 or Level-2 partners with referral codes and commission basis points.",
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
      summary: "代理个人专属看板，用于复制推广链接、查看直推与二级团队订单及佣金结算进度。",
      howTo: [
        "在顶部复制您的专属推广链接分享给客户，客户访问下单即自动归因。",
        "切换「推广订单」「佣金明细」「二级团队」查看实时业绩。",
        "一级代理可在「二级团队」中发展下级代理。",
      ],
      impacts: ["新建二级代理后会立即生成其专属推荐码与登录账号；本工作台仅展示您名下数据。"],
    },
    en: {
      title: "Partner Portal",
      summary:
        "Dedicated affiliate portal to share referral links, track orders, commissions, and sub-agents.",
      howTo: [
        "Copy your referral link to attribute storefront orders automatically.",
        "Switch tabs to review orders, commission payouts, and your sub-agent team.",
        "Level-1 partners can invite Level-2 sub-agents directly.",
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
