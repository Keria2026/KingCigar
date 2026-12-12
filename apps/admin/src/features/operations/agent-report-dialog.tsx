import { GlassTabs, toast } from "@repo/liquid-glass";
import { Button, DialogSkeleton, formatMinorAmount } from "@repo/ui";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { type ReactElement, useEffect, useState } from "react";
import { AdminDialog } from "../../components/ui/admin-dialog";
import { AdminSelect } from "../../components/ui/admin-select";
import { Badge } from "../../components/ui/badge";
import { type AgentReportOrderItem, adminApiClient } from "../../lib/api";
import { ORDER_STATUS_BADGES, statusLabel } from "../../lib/badges";
import { useAdminLang, useAdminSession } from "../layout/admin-shell";
import { requireSuccess } from "./action-form";
import { PageControls } from "./page-controls";
import { WorkspaceTable } from "./table";

function formatBpsPercent(bps: number): string {
  const negative = bps < 0;
  const abs = Math.abs(Math.trunc(bps));
  const frac = abs % 100;
  const whole = (abs - frac) / 100;
  const prefix = negative ? "-" : "";
  return frac === 0 ? `${prefix}${whole}%` : `${prefix}${whole}.${String(frac).padStart(2, "0")}%`;
}

function CommissionBreakdownCell({
  row,
  canSettle,
  settlingId,
  onSettle,
  lang,
}: {
  row: AgentReportOrderItem;
  canSettle: boolean;
  settlingId: number | null;
  onSettle: (commissionId: number) => void;
  lang: "zh" | "en";
}): ReactElement {
  const zh = lang === "zh";
  const fmt = (minor: number) => formatMinorAmount(minor, "HKD", lang);

  return (
    <div className="space-y-1 text-xs tabular-nums">
      {row.direct_commission_hkd_minor > 0 ? (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-slate-600">
            {zh ? "直推" : "Direct"} ({formatBpsPercent(row.direct_commission_rate_bps)}):
          </span>
          <span className="font-semibold text-[#0f2140]">
            {fmt(row.direct_commission_hkd_minor)}
          </span>
        </div>
      ) : null}
      {row.override_commission_hkd_minor > 0 ? (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-slate-600">
            {zh ? "上级级差佣金" : "Upstream share"} (
            {formatBpsPercent(row.override_commission_rate_bps)}):
          </span>
          <span className="font-semibold text-[#0f2140]">
            {fmt(row.override_commission_hkd_minor)}
          </span>
        </div>
      ) : null}
      {row.total_commission_hkd_minor === 0 ? (
        <span className="text-slate-500">HK$0.00</span>
      ) : null}
      {row.agent_commission_id > 0 ? (
        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
          <Badge className="border-[#e2ddd2] bg-[#faf8f4] text-[#0f2140]">
            {zh ? "本代理：" : "Partner: "}
            {fmt(row.agent_commission_hkd_minor)} · {statusLabel(row.agent_commission_status, lang)}
            {row.agent_paid_minor > 0 &&
              ` · ${zh ? "已结清（含抵扣）" : "Cleared incl. offsets"} ${fmt(row.agent_paid_minor)}`}
          </Badge>
          {row.agent_commission_status === "available" &&
          row.agent_paid_minor === 0 &&
          canSettle ? (
            <Button
              size="sm"
              variant="primary"
              disabled={settlingId === row.agent_commission_id}
              onClick={() => onSettle(row.agent_commission_id)}
              className="min-h-7 px-2.5 text-xs"
            >
              {settlingId === row.agent_commission_id
                ? zh
                  ? "结算中…"
                  : "Settling…"
                : zh
                  ? "确认结算"
                  : "Settle"}
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/** Centered modal displaying per-agent order details, COGS, gross/net profit, and commission splits in HKD. */
export function AgentReportDialog({
  agentId,
  onClose,
}: {
  agentId: number | null;
  onClose: () => void;
}): ReactElement {
  const { lang } = useAdminLang();
  const zh = lang === "zh";
  const { can } = useAdminSession();
  const queryClient = useQueryClient();
  const [scopeFilter, setScopeFilter] = useState<"all" | "direct" | "team">("all");
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [offset, setOffset] = useState(0);
  const limit = 30;
  const [settleError, setSettleError] = useState("");

  const fmt = (minor: number) => formatMinorAmount(minor, "HKD", lang);

  useEffect(() => {
    if (agentId !== null) {
      setOffset(0);
      setScopeFilter("all");
      setStatusFilter("");
      setSettleError("");
    }
  }, [agentId]);

  const reportQuery = useQuery({
    queryKey: ["operations", "agent-report", agentId, scopeFilter, statusFilter, offset],
    placeholderData: (previous, query) =>
      query?.queryKey[2] === agentId ? keepPreviousData(previous) : undefined,
    enabled: agentId !== null,
    queryFn: async () => {
      if (agentId === null) return null;
      const result = await adminApiClient.GET("/v1/admin/agents/{id}/report", {
        params: {
          path: { id: agentId },
          query: { limit, offset, scope: scopeFilter, status: statusFilter },
        },
      });
      requireSuccess(result);
      return result.data ?? null;
    },
  });

  const settleMutation = useMutation({
    mutationFn: async (commissionId: number) => {
      setSettleError("");
      const result = await adminApiClient.POST("/v1/admin/commissions/{id}/settle", {
        params: { path: { id: commissionId } },
      });
      requireSuccess(result);
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["operations", "agent-report", agentId] }),
        queryClient.invalidateQueries({ queryKey: ["operations", "agents"] }),
        queryClient.invalidateQueries({ queryKey: ["operations", "commissions"] }),
      ]);
      toast.success(zh ? "佣金已登记结算" : "Commission settled");
    },
    onError: (err) => {
      const msg =
        err instanceof Error ? err.message : zh ? "结算失败，请重试。" : "Settlement failed.";
      setSettleError(msg);
      toast.error(msg);
    },
  });

  const report = reportQuery.data;

  return (
    <AdminDialog
      open={agentId !== null}
      size="xl"
      title={
        report
          ? `${zh ? "代理订单与利润核算" : "Partner Profit Report"} · ${report.agent.display_name}`
          : zh
            ? "代理订单与利润核算"
            : "Partner Profit Report"
      }
      onClose={onClose}
    >
      {reportQuery.isPending ? (
        <DialogSkeleton />
      ) : reportQuery.isError ? (
        <div role="alert" className="space-y-3 py-4 text-sm text-rose-800">
          <p>{reportQuery.error.message}</p>
          <Button variant="secondary" size="sm" onClick={() => void reportQuery.refetch()}>
            {zh ? "重试" : "Retry"}
          </Button>
        </div>
      ) : report ? (
        <div className="space-y-6">
          <header className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#e2ddd2] bg-[#faf8f4] px-4 py-3.5 text-xs">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <strong className="text-sm text-[#0f2140]">{report.agent.display_name}</strong>
                <Badge className="border-[#dcba83] bg-white font-mono text-[#0f2140]">
                  {report.agent.agent_code}
                </Badge>
                <Badge className="border-stone-200 bg-white text-slate-700">
                  {zh ? `第 ${report.agent.level} 级` : `Level ${report.agent.level}`}
                </Badge>
                <Badge className="border-stone-200 bg-white text-slate-700">
                  {statusLabel(report.agent.status, lang)}
                </Badge>
              </div>
              <p className="text-slate-600">
                {report.agent.email} · {zh ? "分佣额度" : "Direct"}{" "}
                <strong className="text-[#0f2140]">
                  {formatBpsPercent(report.agent.direct_commission_bps)}
                </strong>
                {report.agent.parent_agent_name ? (
                  <>
                    {" "}
                    · {zh ? "上级：" : "Parent: "}
                    {report.agent.parent_agent_name}
                  </>
                ) : null}
              </p>
            </div>
            <div className="text-right text-slate-600">
              <div>
                {zh ? "收款账户：" : "Payout: "}
                {report.agent.payout_account || (zh ? "未登记" : "Not set")}
              </div>
              <div>
                {zh
                  ? `名下客户：${report.agent.customer_count} 位`
                  : `${report.agent.customer_count} customers`}
              </div>
            </div>
          </header>

          <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div className="rounded-xl border border-stone-200 bg-white p-3.5">
              <dt className="text-xs text-slate-600">
                {zh ? "有效成交额（港币）" : "Paid sales (HKD)"}
              </dt>
              <dd className="mt-1.5 text-lg font-bold text-[#0f2140] tabular-nums">
                {fmt(report.summary.paid_sales_hkd_minor)}
              </dd>
              <p className="mt-1 text-xs text-slate-600 tabular-nums">
                {zh
                  ? `已付 ${report.summary.paid_orders_count} / 总计 ${report.summary.total_orders_count} 单`
                  : `${report.summary.paid_orders_count} / ${report.summary.total_orders_count} paid`}
              </p>
            </div>

            <div className="rounded-xl border border-stone-200 bg-white p-3.5">
              <dt className="text-xs text-slate-600">
                {zh ? "SKU 商品成本（COGS）" : "Merchandise COGS"}
              </dt>
              <dd className="mt-1.5 text-lg font-bold text-[#0f2140] tabular-nums">
                {fmt(report.summary.paid_cost_hkd_minor)}
              </dd>
              <p className="mt-1 text-xs text-slate-600 tabular-nums">
                {zh ? "商品净收入" : "Net goods"} {fmt(report.summary.paid_merchandise_hkd_minor)}
              </p>
            </div>

            <div className="rounded-xl border border-stone-200 bg-white p-3.5">
              <dt className="text-xs text-slate-600">
                {zh ? "商品毛利（扣成本）" : "Gross profit"}
              </dt>
              <dd className="mt-1.5 text-lg font-bold text-[#0f2140] tabular-nums">
                {fmt(report.summary.paid_gross_profit_hkd_minor)}
              </dd>
              <p className="mt-1 text-xs text-slate-600">
                {zh ? "已付款及履约订单合计" : "Paid & fulfilling orders"}
              </p>
            </div>

            <div className="rounded-xl border border-stone-200 bg-white p-3.5">
              <dt className="text-xs text-slate-600">
                {zh ? "提成分配支出（全链路）" : "Total commissions"}
              </dt>
              <dd className="mt-1.5 text-lg font-bold text-[#0f2140] tabular-nums">
                {fmt(report.summary.paid_total_commission_hkd_minor)}
              </dd>
              <p className="mt-1 text-xs text-slate-600 tabular-nums">
                {zh ? "待结" : "Due"} {fmt(report.summary.agent_available_commission_hkd_minor)} ·{" "}
                {zh ? "已结（含抵扣）" : "Cleared incl. offsets"}{" "}
                {fmt(report.summary.agent_settled_commission_hkd_minor)}
              </p>
            </div>

            <div className="rounded-xl border border-[#dcba83]/70 bg-[#fdfaf3] p-3.5">
              <dt className="text-xs font-medium text-[#6a4c28]">
                {zh ? "平台净利润 & 净利率" : "Platform net profit"}
              </dt>
              <dd
                className={`mt-1.5 text-lg font-bold tabular-nums ${
                  report.summary.paid_net_profit_hkd_minor >= 0
                    ? "text-emerald-800"
                    : "text-rose-700"
                }`}
              >
                {fmt(report.summary.paid_net_profit_hkd_minor)}
              </dd>
              <p className="mt-1 text-xs font-semibold text-[#6a4c28] tabular-nums">
                {zh ? "净利率" : "Margin"} {formatBpsPercent(report.summary.net_margin_bps)}
              </p>
            </div>
          </dl>

          {report.sub_agents.length > 0 ? (
            <section className="space-y-2.5">
              <h3 className="text-sm font-semibold text-[#0f2140]">
                {zh ? "直属下级业绩与分成明细" : "Sub-partner performance breakdown"}
              </h3>
              <WorkspaceTable
                rows={report.sub_agents}
                rowKey={(sub) => sub.id}
                columns={[
                  {
                    label: zh ? "直属下级" : "Sub-partner",
                    cell: (sub) => (
                      <div>
                        <strong className="text-[#0f2140]">{sub.display_name}</strong>
                        <div className="text-xs text-slate-600">
                          {sub.agent_code} · {formatBpsPercent(sub.direct_commission_bps)}
                        </div>
                      </div>
                    ),
                  },
                  {
                    label: zh ? "订单（已付/总）" : "Orders (Paid/All)",
                    align: "right",
                    cell: (sub) => `${sub.paid_orders_count} / ${sub.direct_orders_count}`,
                  },
                  {
                    label: zh ? "有效成交额" : "Sales",
                    align: "right",
                    sortValue: (sub) => sub.paid_sales_hkd_minor,
                    cell: (sub) => fmt(sub.paid_sales_hkd_minor),
                  },
                  {
                    label: zh ? "商品成本" : "COGS",
                    align: "right",
                    sortValue: (sub) => sub.paid_cost_hkd_minor,
                    cell: (sub) => fmt(sub.paid_cost_hkd_minor),
                  },
                  {
                    label: zh ? "下级直推提成" : "Direct comm.",
                    align: "right",
                    cell: (sub) => fmt(sub.direct_commission_hkd_minor),
                  },
                  {
                    label: zh ? "本代理级差佣金" : "Upstream share",
                    align: "right",
                    cell: (sub) => (
                      <span className="font-medium text-[#6a4c28]">
                        {fmt(sub.override_commission_hkd_minor)}
                      </span>
                    ),
                  },
                  {
                    label: zh ? "平台净利" : "Net profit",
                    align: "right",
                    sortValue: (sub) => sub.net_profit_hkd_minor,
                    cell: (sub) => (
                      <span
                        className={`font-semibold ${
                          sub.net_profit_hkd_minor >= 0 ? "text-emerald-800" : "text-rose-700"
                        }`}
                      >
                        {fmt(sub.net_profit_hkd_minor)}
                      </span>
                    ),
                  },
                ]}
              />
            </section>
          ) : null}

          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-sm font-semibold text-[#0f2140]">
                {zh ? "逐单营收、成本、利润与提成明细" : "Order-level P&L and commissions"}
              </h3>
              <div className="flex flex-wrap items-center gap-2.5">
                <GlassTabs
                  aria-label={zh ? "订单归属筛选" : "Filter order scope"}
                  size="sm"
                  value={scopeFilter}
                  onValueChange={(value) => {
                    setOffset(0);
                    setScopeFilter(value);
                  }}
                  highlightClassName="bg-white shadow-xs ring-1 ring-[#dcba83]/85"
                  className="bg-[#eee9dd]"
                  options={[
                    {
                      value: "all" as const,
                      label: `${zh ? "全部" : "All"} (${report.summary.total_orders_count})`,
                    },
                    {
                      value: "direct" as const,
                      label: `${zh ? "直推" : "Direct"} (${report.agent.direct_orders_count})`,
                    },
                    {
                      value: "team" as const,
                      label: `${zh ? "下级团队" : "Team"} (${report.agent.team_orders_count})`,
                    },
                  ]}
                />
                <AdminSelect
                  label={zh ? "按订单状态筛选" : "Filter by status"}
                  hideLabel
                  className="w-40"
                  value={statusFilter}
                  onValueChange={(value) => {
                    setOffset(0);
                    setStatusFilter(value);
                  }}
                  options={[
                    { value: "", label: zh ? "全部订单状态" : "All statuses" },
                    { value: "paid", label: statusLabel("paid", lang) },
                    { value: "processing", label: statusLabel("processing", lang) },
                    { value: "shipped", label: statusLabel("shipped", lang) },
                    { value: "delivered", label: statusLabel("delivered", lang) },
                    { value: "pending_payment", label: statusLabel("pending_payment", lang) },
                    { value: "cancelled", label: statusLabel("cancelled", lang) },
                    { value: "refunded", label: statusLabel("refunded", lang) },
                  ]}
                />
              </div>
            </div>

            {settleError ? (
              <p role="alert" className="text-sm font-medium text-rose-700">
                {settleError}
              </p>
            ) : null}

            <PageControls
              label={zh ? "代理订单分页" : "Partner order pages"}
              total={report.matched_count}
              offset={offset}
              onChange={setOffset}
              limit={limit}
              busy={reportQuery.isPlaceholderData}
            />
            <WorkspaceTable
              rows={report.orders}
              rowKey={(row) => row.id}
              columns={[
                {
                  label: zh ? "订单 / 状态" : "Order / Status",
                  sortValue: (row) => row.created_at,
                  cell: (row) => (
                    <div className="space-y-1">
                      <div className="font-mono text-xs font-semibold text-[#0f2140]">
                        {row.order_number}
                      </div>
                      <div className="text-xs text-slate-600">
                        {new Date(row.created_at).toLocaleString(zh ? "zh-CN" : "en-US")}
                      </div>
                      <Badge
                        className={
                          ORDER_STATUS_BADGES[row.status] ??
                          "border-stone-200 bg-stone-50 text-slate-700"
                        }
                      >
                        {statusLabel(row.status, lang)}
                      </Badge>
                    </div>
                  ),
                },
                {
                  label: zh ? "客户与归属" : "Customer",
                  cell: (row) => (
                    <div className="space-y-0.5 text-xs">
                      <div className="font-semibold text-[#0f2140]">{row.customer_name}</div>
                      <div className="text-slate-600">{row.customer_email}</div>
                      <div>
                        {zh ? "首次推荐" : "First referral"} · {row.acquisition_code || "—"}
                      </div>
                      <div className="font-medium text-[#1e3872]">
                        {row.is_direct_order
                          ? zh
                            ? `直推订单 · ${row.source_agent_code}`
                            : `Direct · ${row.source_agent_code}`
                          : `${zh ? "团队下级" : "Sub"} · ${row.source_agent_name} (${row.source_agent_code})`}
                      </div>
                    </div>
                  ),
                },
                {
                  label: zh ? "购买明细" : "Items",
                  cell: (row) => (
                    <div className="max-w-xs space-y-0.5 text-xs text-slate-700">
                      <div className="line-clamp-2">{row.items_summary || "—"}</div>
                      <div className="text-slate-600 tabular-nums">
                        {zh ? `共 ${row.total_units} 件` : `${row.total_units} units`}
                      </div>
                    </div>
                  ),
                },
                {
                  label: zh ? "成交额 (HKD)" : "Sales (HKD)",
                  align: "right",
                  sortValue: (row) => row.settlement_hkd_minor,
                  cell: (row) => (
                    <div className="space-y-0.5 text-xs">
                      <div className="font-semibold text-[#0f2140]">
                        {fmt(row.settlement_hkd_minor)}
                      </div>
                      {row.shipping_hkd_minor > 0 ? (
                        <div className="text-slate-600">
                          {zh ? "含运费" : "Ship"} {fmt(row.shipping_hkd_minor)}
                        </div>
                      ) : null}
                    </div>
                  ),
                },
                {
                  label: zh ? "商品成本" : "COGS",
                  align: "right",
                  sortValue: (row) => row.cost_hkd_minor,
                  cell: (row) => (
                    <span className="text-xs text-slate-700">{fmt(row.cost_hkd_minor)}</span>
                  ),
                },
                {
                  label: zh ? "商品毛利" : "Gross",
                  align: "right",
                  sortValue: (row) => row.gross_profit_hkd_minor,
                  cell: (row) => (
                    <span className="text-xs font-medium text-[#0f2140]">
                      {fmt(row.gross_profit_hkd_minor)}
                    </span>
                  ),
                },
                {
                  label: zh ? "提成分配与结算" : "Commission",
                  cell: (row) => (
                    <CommissionBreakdownCell
                      row={row}
                      lang={lang}
                      canSettle={can("commissions:settle")}
                      settlingId={
                        settleMutation.isPending ? (settleMutation.variables ?? null) : null
                      }
                      onSettle={(commissionId) => settleMutation.mutate(commissionId)}
                    />
                  ),
                },
                {
                  label: zh ? "平台净利" : "Net profit",
                  align: "right",
                  sortValue: (row) => row.net_profit_hkd_minor,
                  cell: (row) => (
                    <span
                      className={`text-xs font-bold ${
                        row.net_profit_hkd_minor >= 0 ? "text-emerald-800" : "text-rose-700"
                      }`}
                    >
                      {fmt(row.net_profit_hkd_minor)}
                    </span>
                  ),
                },
              ]}
            />

            <p className="text-xs leading-relaxed text-slate-600">
              {zh
                ? "口径说明：汇总 KPI 统计「已付款 / 待发货 / 已发货 / 已送达」订单；商品净收入 = 实付港币金额 - 运费，商品毛利 = 商品净收入 - 下单时点 SKU 成本快照，平台净利 = 商品毛利 - 订单直推与上级级差佣金合计。"
                : "KPI totals include paid, processing, shipped, and delivered orders. Net profit = (Paid HKD - Shipping - SKU COGS snapshot) - Total direct & override commissions."}
            </p>
          </section>
        </div>
      ) : null}
    </AdminDialog>
  );
}
