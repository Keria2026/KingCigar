import { GlassSlideToConfirm, toast } from "@repo/liquid-glass";
import { Button, formatMinorAmount } from "@repo/ui";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { BarChart3, Trash2, UserPlus } from "lucide-react";
import { useEffect, useState } from "react";
import { ActionDialog } from "../../components/ui/admin-dialog";
import { AdminSelect } from "../../components/ui/admin-select";
import { Badge } from "../../components/ui/badge";
import { PageGuideButton } from "../../components/ui/page-guide";
import { adminApiClient } from "../../lib/api";
import { statusLabel } from "../../lib/badges";
import {
  AgentFields,
  CommissionRateField,
  readAgentFields,
  readCommissionRate,
} from "../access/agent-fields";
import { useAdminLang, useAdminSearchTarget, useAdminSession } from "../layout/admin-shell";
import { ActionForm, formText, requireSuccess, SelectField, TextField } from "./action-form";
import { AgentReportDialog } from "./agent-report-dialog";
import { CommissionReviews } from "./commission-reviews";
import { CommissionSettlementDialog } from "./commission-settlement-dialog";
import { PageControls } from "./page-controls";
import { QueryResult } from "./query-result";
import { WorkspaceTable } from "./table";

function formatRateBps(bps: number): string {
  const frac = bps % 100;
  const whole = (bps - frac) / 100;
  return frac === 0 ? `${whole}%` : `${whole}.${String(frac).padStart(2, "0")}%`;
}

export function AgentsPage() {
  const { lang } = useAdminLang();
  const zh = lang === "zh";
  const { can } = useAdminSession();
  const { target, clearTarget } = useAdminSearchTarget();
  const [reportAgentId, setReportAgentId] = useState<number | null>(null);
  const [settlementAgent, setSettlementAgent] = useState<{ id: number; name: string } | null>(null);
  const [parentId, setParentId] = useState(0);
  const canWriteAgents = can("agents:write");
  const canSettleCommissions = can("commissions:settle");

  useEffect(() => {
    if (target?.layer === "agents") {
      const parsed = Number.parseInt(target.value, 10);
      if (Number.isFinite(parsed) && parsed > 0) {
        setReportAgentId(parsed);
      }
      clearTarget();
    }
  }, [target, clearTarget]);

  const agents = useQuery({
    queryKey: ["operations", "agents"],
    queryFn: async () => {
      const result = await adminApiClient.GET("/v1/admin/agents");
      requireSuccess(result);
      return result.data?.agents ?? [];
    },
  });
  const [ledgerOffset, setLedgerOffset] = useState(0);
  const limit = 50;
  const ledger = useQuery({
    queryKey: ["operations", "commissions", ledgerOffset],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const result = await adminApiClient.GET("/v1/admin/commissions", {
        params: { query: { offset: ledgerOffset, limit } },
      });
      requireSuccess(result);
      return result.data;
    },
  });

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-bold text-[#0f2140]">
            {zh ? "代理与佣金核算" : "Partners & Commissions"}
          </h1>
          <PageGuideButton page="agents" />
        </div>
        {canWriteAgents ? (
          <ActionDialog
            title={zh ? "新增代理账号" : "New partner account"}
            label={
              <>
                <UserPlus className="h-4 w-4" aria-hidden="true" />
                <span>{zh ? "新增代理账号" : "New partner"}</span>
              </>
            }
            variant="primary"
            buttonSize="md"
          >
            {(close) => (
              <ActionForm
                onSuccess={close}
                label={zh ? "创建代理" : "Create partner"}
                refresh={agents.refetch}
                action={async (form) => {
                  const parent = Number(form.get("parent"));
                  requireSuccess(
                    await adminApiClient.POST("/v1/admin/agents", {
                      body: {
                        ...readAgentFields(form),
                        level: parent
                          ? (agents.data?.find((a) => a.id === parent)?.level ?? 0) + 1
                          : 1,
                        ...(parent ? { parent_agent_id: parent } : {}),
                      },
                    }),
                  );
                }}
              >
                <AgentFields
                  maxBps={
                    agents.data?.find((a) => a.id === parentId)?.direct_commission_bps ?? 10000
                  }
                />
                <AdminSelect
                  name="parent"
                  value={parentId}
                  onValueChange={setParentId}
                  label={zh ? "上级代理" : "Parent partner"}
                  options={[
                    { value: 0, label: zh ? "无（一级代理）" : "None (Level 1)" },
                    ...(agents.data ?? [])
                      .filter((agent) => agent.status === "active")
                      .map((agent) => ({ value: agent.id, label: agent.display_name })),
                  ]}
                />
              </ActionForm>
            )}
          </ActionDialog>
        ) : null}
      </div>

      <QueryResult query={agents} skeletonRows={4} skeletonColumns={8}>
        {(rows) => (
          <WorkspaceTable
            rows={rows}
            rowKey={(r) => r.id}
            columns={[
              {
                label: zh ? "代理" : "Partner",
                sortValue: (r) => r.display_name,
                cell: (r) => (
                  <div>
                    <strong className="text-[#0f2140]">{r.display_name}</strong>
                    <div className="text-xs text-slate-600">
                      {r.email} · <span className="font-mono">{r.agent_code}</span>
                    </div>
                  </div>
                ),
              },
              {
                label: zh ? "级别 / 上级" : "Tier",
                cell: (r) => (
                  <div className="text-xs">
                    <Badge className="border-stone-200 bg-stone-50 text-slate-700">
                      {zh ? `第 ${r.level} 级` : `Level ${r.level}`}
                    </Badge>
                    {r.parent_agent_name ? (
                      <div className="mt-1 text-slate-600">
                        {zh ? "上级：" : "Parent: "}
                        {r.parent_agent_name}
                      </div>
                    ) : null}
                  </div>
                ),
              },
              {
                label: zh ? "佣金比例" : "Rates",
                cell: (r) => (
                  <div className="text-xs tabular-nums">
                    <div>
                      {zh ? "额度" : "Allocated"} {formatRateBps(r.direct_commission_bps)}
                    </div>
                  </div>
                ),
              },
              {
                label: zh ? "已付成交" : "Orders",
                align: "right",
                sortValue: (r) => r.paid_orders_count,
                cell: (r) => (
                  <div className="text-xs">
                    <div className="font-semibold text-[#0f2140]">{r.paid_orders_count}</div>
                    <div className="text-slate-600">
                      {zh ? "直推" : "Dir"} {r.direct_orders_count}
                      {r.team_orders_count > 0
                        ? ` · ${zh ? "团" : "Tm"} ${r.team_orders_count}`
                        : ""}
                    </div>
                  </div>
                ),
              },
              {
                label: zh ? "有效成交额" : "Paid sales",
                align: "right",
                sortValue: (r) => r.paid_sales_hkd_minor,
                cell: (r) => (
                  <span className="whitespace-nowrap font-semibold text-[#0f2140]">
                    {formatMinorAmount(r.paid_sales_hkd_minor, "HKD", lang)}
                  </span>
                ),
              },
              {
                label: zh ? "估算净利" : "Net profit",
                align: "right",
                sortValue: (r) => r.estimated_net_profit_hkd_minor,
                cell: (r) => (
                  <span
                    className={`whitespace-nowrap font-semibold ${
                      r.estimated_net_profit_hkd_minor >= 0 ? "text-emerald-800" : "text-rose-700"
                    }`}
                  >
                    {formatMinorAmount(r.estimated_net_profit_hkd_minor, "HKD", lang)}
                  </span>
                ),
              },
              {
                label: zh ? "累计提成" : "Commission",
                align: "right",
                sortValue: (r) => r.total_commission_hkd_minor,
                cell: (r) => (
                  <div className="text-xs">
                    <div className="font-semibold text-[#0f2140]">
                      {formatMinorAmount(r.total_commission_hkd_minor, "HKD", lang)}
                    </div>
                    {r.available_commission_hkd_minor > 0 ? (
                      <div className="font-medium text-amber-800">
                        {zh ? "待结" : "Due"}{" "}
                        {formatMinorAmount(r.available_commission_hkd_minor, "HKD", lang)}
                      </div>
                    ) : null}
                  </div>
                ),
              },
              {
                label: zh ? "状态" : "Status",
                cell: (r) => (
                  <Badge
                    className={
                      r.status === "active"
                        ? "border-emerald-300 bg-emerald-50 text-emerald-900"
                        : "border-slate-300 bg-slate-100 text-slate-600"
                    }
                  >
                    {statusLabel(r.status, lang)}
                  </Badge>
                ),
              },
              {
                label: zh ? "操作" : "Actions",
                align: "right",
                cell: (r) => (
                  <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                    <Button
                      variant="secondary"
                      size="sm"
                      aria-haspopup="dialog"
                      onClick={() => setReportAgentId(r.id)}
                    >
                      <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{zh ? "利润报表" : "Report"}</span>
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => setSettlementAgent({ id: r.id, name: r.display_name })}
                    >
                      {zh ? "佣金结算" : "Settlements"}
                    </Button>
                    {canWriteAgents ? (
                      <ActionDialog
                        title={`${zh ? "编辑代理" : "Edit partner"} · ${r.display_name}`}
                        label={zh ? "编辑" : "Edit"}
                      >
                        {(close) => (
                          <ActionForm
                            onSuccess={close}
                            refresh={agents.refetch}
                            action={async (form) => {
                              requireSuccess(
                                await adminApiClient.PATCH("/v1/admin/agents/{id}", {
                                  params: { path: { id: r.id } },
                                  body: {
                                    display_name: formText(form, "name"),
                                    phone: r.phone,
                                    wechat_id: r.wechat_id,
                                    direct_commission_bps: readCommissionRate(form, "direct"),
                                    status:
                                      form.get("status") === "suspended" ? "suspended" : "active",
                                    payout_account: r.payout_account,
                                    new_password: "",
                                  },
                                }),
                              );
                            }}
                          >
                            <TextField
                              name="name"
                              label={zh ? "姓名" : "Name"}
                              value={r.display_name}
                              required
                            />
                            <CommissionRateField
                              name="direct"
                              label={zh ? "分佣额度" : "Allocated rate"}
                              basisPoints={r.direct_commission_bps}
                              max={
                                (agents.data?.find((a) => a.id === r.parent_agent_id)
                                  ?.direct_commission_bps ?? 10000) / 100
                              }
                            />
                            <SelectField
                              name="status"
                              label={zh ? "状态" : "Status"}
                              items={["active", "suspended"]}
                              value={r.status}
                            />
                          </ActionForm>
                        )}
                      </ActionDialog>
                    ) : null}
                    {canWriteAgents ? (
                      <ActionDialog
                        title={`${zh ? "删除代理账号" : "Delete partner"} · ${r.display_name}`}
                        label={
                          <>
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{zh ? "删除" : "Delete"}</span>
                          </>
                        }
                        variant="danger"
                      >
                        {(close) => (
                          <ActionForm
                            onSuccess={close}
                            label={zh ? "确认删除代理" : "Confirm delete"}
                            submitVariant="danger"
                            successMessage={zh ? "代理账号已删除" : "Partner account deleted"}
                            refresh={() => Promise.all([agents.refetch(), ledger.refetch()])}
                            action={async () => {
                              requireSuccess(
                                await adminApiClient.DELETE("/v1/admin/agents/{id}", {
                                  params: { path: { id: r.id } },
                                }),
                              );
                            }}
                          >
                            <p className="col-span-full text-sm text-slate-700">
                              {zh
                                ? `确定永久删除代理「${r.display_name}（${r.agent_code}）」吗？若该代理名下仍有直属下级、归因订单或佣金流水，系统将自动拦截删除并建议改为停用。`
                                : `Permanently delete partner "${r.display_name} (${r.agent_code})"? Partners with sub-agents, attributed orders, or commission history are protected and should be suspended instead.`}
                            </p>
                          </ActionForm>
                        )}
                      </ActionDialog>
                    ) : null}
                  </div>
                ),
              },
            ]}
          />
        )}
      </QueryResult>

      <CommissionReviews writable={canSettleCommissions} />
      <div className="space-y-3">
        <h2 className="text-lg font-semibold text-[#0f2140]">
          {zh ? "佣金结算流水" : "Commission Ledger"}
        </h2>
        <PageControls
          label={zh ? "佣金分页" : "Commission pages"}
          total={ledger.data?.matched_count ?? 0}
          offset={ledgerOffset}
          onChange={setLedgerOffset}
          limit={limit}
          busy={ledger.isPlaceholderData}
        />
        <QueryResult query={ledger} skeletonRows={4} skeletonColumns={6}>
          {({ commissions: rows }) => (
            <WorkspaceTable
              rows={rows}
              rowKey={(r) => r.id}
              columns={[
                {
                  label: zh ? "订单号" : "Order",
                  sortValue: (r) => r.order_number,
                  cell: (r) => <span className="font-mono font-semibold">{r.order_number}</span>,
                },
                {
                  label: zh ? "收款代理" : "Beneficiary",
                  sortValue: (r) => r.beneficiary_agent_name,
                  cell: (r) => r.beneficiary_agent_name,
                },
                {
                  label: zh ? "类型 / 比例" : "Type / Rate",
                  cell: (r) =>
                    `${
                      r.commission_type === "direct"
                        ? zh
                          ? "直推"
                          : "Direct"
                        : zh
                          ? "级差佣金"
                          : "Upstream share"
                    } · ${formatRateBps(r.rate_bps)}`,
                },
                {
                  label: zh ? "佣金 (HKD)" : "Commission",
                  align: "right",
                  sortValue: (r) => r.commission_hkd_minor,
                  cell: (r) => (
                    <span className="font-semibold text-[#0f2140]">
                      {formatMinorAmount(r.commission_hkd_minor, "HKD", lang)}
                      {r.paid_hkd_minor > 0 && (
                        <small className="block text-slate-600">
                          {zh ? "已结清（含抵扣）" : "Cleared incl. offsets"}{" "}
                          {formatMinorAmount(r.paid_hkd_minor, "HKD", lang)}
                        </small>
                      )}
                    </span>
                  ),
                },
                {
                  label: zh ? "状态" : "Status",
                  cell: (r) => (
                    <Badge className="border-[#e2ddd2] bg-[#faf8f4] text-[#0f2140]">
                      {r.status === "available" && r.paid_hkd_minor > 0
                        ? zh
                          ? "部分结清"
                          : "Partially cleared"
                        : statusLabel(r.status, lang)}
                    </Badge>
                  ),
                },
                {
                  label: zh ? "结算" : "Payout",
                  align: "right",
                  cell: (r) =>
                    r.status === "available" && r.paid_hkd_minor > 0 && canSettleCommissions ? (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() =>
                          setSettlementAgent({
                            id: r.beneficiary_agent_id,
                            name: r.beneficiary_agent_name,
                          })
                        }
                      >
                        {zh ? "结算余款" : "Settle balance"}
                      </Button>
                    ) : r.status === "available" && canSettleCommissions ? (
                      <ActionDialog
                        title={`${zh ? "登记佣金付款" : "Settle commission"} · ${r.order_number}`}
                        label={zh ? "登记付款" : "Settle"}
                      >
                        {(close) => (
                          <div className="space-y-4">
                            <div className="rounded-xl border border-stone-200 bg-[#faf8f4] p-4 text-sm">
                              <p className="font-semibold text-[#0f2140]">
                                {zh ? "收款代理：" : "Partner: "}
                                {r.beneficiary_agent_name}
                              </p>
                              <p className="mt-1 text-xs text-slate-600 tabular-nums">
                                {zh ? "订单" : "Order"} {r.order_number} ·{" "}
                                {zh ? "结算金额" : "Amount"}{" "}
                                <strong className="text-[#0f2140]">
                                  {formatMinorAmount(r.commission_hkd_minor, "HKD", lang)}
                                </strong>
                              </p>
                            </div>
                            <GlassSlideToConfirm
                              size="md"
                              fillClassName="bg-[#0f2140] text-[#dcba83]"
                              pendingLabel={zh ? "结算登记中…" : "Settling…"}
                              successLabel={zh ? "已登记付款" : "Settled"}
                              errorLabel={zh ? "结算失败，请右滑重试" : "Failed — slide to retry"}
                              className="w-full"
                              onConfirm={async () => {
                                requireSuccess(
                                  await adminApiClient.POST("/v1/admin/commissions/{id}/settle", {
                                    params: { path: { id: r.id } },
                                  }),
                                );
                                await Promise.all([ledger.refetch(), agents.refetch()]);
                                toast.success(zh ? "佣金付款已登记" : "Commission settled", {
                                  description: `${r.order_number} · ${formatMinorAmount(r.commission_hkd_minor, "HKD", lang)}`,
                                });
                                window.setTimeout(close, 260);
                              }}
                              onConfirmError={(err) => {
                                toast.error(
                                  err instanceof Error
                                    ? err.message
                                    : zh
                                      ? "佣金结算失败"
                                      : "Settlement failed",
                                );
                              }}
                            >
                              {zh
                                ? `右滑确认已付 ${formatMinorAmount(r.commission_hkd_minor, "HKD", lang)}`
                                : `Slide to settle ${formatMinorAmount(r.commission_hkd_minor, "HKD", lang)}`}
                            </GlassSlideToConfirm>
                          </div>
                        )}
                      </ActionDialog>
                    ) : (
                      <span className="text-xs text-slate-500">—</span>
                    ),
                },
              ]}
            />
          )}
        </QueryResult>
      </div>

      {settlementAgent && (
        <CommissionSettlementDialog
          agent={settlementAgent.id}
          name={settlementAgent.name}
          writable={canSettleCommissions}
          onClose={() => setSettlementAgent(null)}
        />
      )}
      <AgentReportDialog agentId={reportAgentId} onClose={() => setReportAgentId(null)} />
    </section>
  );
}
