import { GlassTabs, GlassToaster, toast } from "@repo/liquid-glass";
import { Button, formatMinorAmount } from "@repo/ui";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Check, Copy, LayoutDashboard, LogOut, UserPlus } from "lucide-react";
import { useState } from "react";
import { ActionDialog } from "../../components/ui/admin-dialog";
import { Badge } from "../../components/ui/badge";
import { PageGuideButton } from "../../components/ui/page-guide";
import { adminApiClient, STOREFRONT_BASE_URL } from "../../lib/api";
import { ORDER_STATUS_BADGES, statusLabel } from "../../lib/badges";
import { ActionForm, requireSuccess } from "../operations/action-form";
import { PageControls } from "../operations/page-controls";
import { QueryResult } from "../operations/query-result";
import { WorkspaceTable } from "../operations/table";
import {
  AgentFields,
  CommissionRateField,
  readAgentFields,
  readCommissionRate,
} from "./agent-fields";
import { Login } from "./login";
import { agentTokenKey } from "./session";

export function PartnerPage() {
  const [token, setToken] = useState(() => sessionStorage.getItem(agentTokenKey) ?? "");
  if (!token)
    return (
      <Login
        agent
        onLogin={(value) => {
          sessionStorage.setItem(agentTokenKey, value);
          setToken(value);
        }}
      />
    );
  return (
    <PartnerWorkspace
      token={token}
      signOut={() => {
        sessionStorage.removeItem(agentTokenKey);
        setToken("");
      }}
    />
  );
}

function PartnerWorkspace({ token, signOut }: { token: string; signOut: () => void }) {
  const params = { header: { Authorization: `Bearer ${token}` } };
  const [section, setSection] = useState<"orders" | "commissions" | "team">("orders");
  const [copied, setCopied] = useState(false);

  const overview = useQuery({
    queryKey: ["partner", token, "overview"],
    queryFn: async () => {
      const result = await adminApiClient.GET("/v1/agent/overview", { params });
      if (!result.data) throw new Error(result.error?.detail ?? "无法加载代理账户。");
      return result.data;
    },
  });
  const [orderOffset, setOrderOffset] = useState(0);
  const [ledgerOffset, setLedgerOffset] = useState(0);
  const limit = 50;
  const orders = useQuery({
    queryKey: ["partner", token, "orders", orderOffset],
    enabled: section === "orders",
    queryFn: async () => {
      const result = await adminApiClient.GET("/v1/agent/orders", {
        params: { ...params, query: { limit, offset: orderOffset } },
      });
      if (!result.data) throw new Error(result.error?.detail ?? "无法加载订单。");
      return result.data;
    },
  });
  const commissions = useQuery({
    queryKey: ["partner", token, "commissions", ledgerOffset],
    enabled: section === "commissions",
    queryFn: async () => {
      const result = await adminApiClient.GET("/v1/agent/commissions", {
        params: { ...params, query: { limit, offset: ledgerOffset } },
      });
      if (!result.data) throw new Error(result.error?.detail ?? "无法加载佣金。");
      return result.data;
    },
  });
  const [historyPages, setHistoryPages] = useState<number[]>([0]);
  const history = useQuery({
    queryKey: ["partner", token, "settlements", historyPages.at(-1)],
    enabled: section === "commissions",
    queryFn: async () => {
      const res = await adminApiClient.GET("/v1/agent/settlements", {
        params: { ...params, query: { before: historyPages.at(-1) } },
      });
      if (!res.data) throw Error(res.error?.detail ?? "无法读取付款记录");
      return res.data;
    },
  });
  const team = useQuery({
    queryKey: ["partner", token, "team"],
    enabled: section === "team" && !!overview.data,
    queryFn: async () => {
      const result = await adminApiClient.GET("/v1/agent/sub-agents", { params });
      if (!result.data) throw new Error(result.error?.detail ?? "无法加载下级代理。");
      return result.data.sub_agents;
    },
  });

  const tabOptions = [
    { value: "orders" as const, label: "客户订单" },
    { value: "commissions" as const, label: "佣金明细" },
    { value: "team" as const, label: "直属下级" },
  ];

  return (
    <div className="min-h-screen bg-[#f6f4ef]">
      <header className="border-b border-[#e2ddd2] bg-white px-5 py-3.5 sm:px-8">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="rounded-lg bg-[#0f2140] px-2.5 py-1.5">
              <img
                src="/brand/cigar-wharf-logo.png"
                alt="CIGAR WHARF · 雪茄码头"
                className="h-8 w-auto"
              />
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-lg font-bold text-[#0f2140]">代理分销工作台</h1>
                <PageGuideButton page="partner" />
              </div>
              <p className="text-xs text-slate-600">推广链接、成交归因与港币佣金结算</p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <Link
              to="/"
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[#e2ddd2] bg-[#faf8f4] px-3 text-xs font-semibold text-[#0f2140] transition hover:border-[#0f2140]/40 hover:bg-[#f2eee4]"
            >
              <LayoutDashboard className="h-3.5 w-3.5 text-[#7c6131]" aria-hidden="true" />
              <span>管理员入口</span>
            </Link>
            <Button variant="ghost" size="sm" onClick={signOut}>
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>退出登录</span>
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-5 py-8 sm:px-8">
        <QueryResult query={overview} skeletonRows={2} skeletonColumns={4}>
          {({ agent, stats, referral_query }) => {
            const link = `${STOREFRONT_BASE_URL}/zh${referral_query}`;
            return (
              <section className="space-y-5 rounded-2xl border border-[#e2ddd2] bg-white p-6 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#f0ece3] pb-4">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h2 className="text-lg font-bold text-[#0f2140]">{agent.display_name}</h2>
                    <Badge className="border-[#dcba83] bg-[#fdfaf3] text-[#7c6131]">
                      第 {agent.level} 级代理 · 分佣额度 {agent.direct_commission_bps / 100}%
                    </Badge>
                    <Badge className="border-stone-200 bg-stone-50 text-slate-700 font-mono">
                      {agent.agent_code}
                    </Badge>
                  </div>
                  <span className="text-xs text-slate-600">{agent.email}</span>
                </div>

                <dl className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="rounded-xl border border-[#ece8df] bg-[#faf8f4] p-4">
                    <dt className="text-xs font-medium text-slate-600">直属客户</dt>
                    <dd className="mt-1.5 text-2xl font-bold text-[#0f2140] tabular-nums">
                      {stats.direct_customers_count}
                    </dd>
                  </div>
                  <div className="rounded-xl border border-[#ece8df] bg-[#faf8f4] p-4">
                    <dt className="text-xs font-medium text-slate-600">待确认佣金</dt>
                    <dd className="mt-1.5 text-2xl font-bold text-[#0f2140] tabular-nums">
                      {formatMinorAmount(stats.pending_commission_hkd_minor, "HKD", "zh")}
                    </dd>
                  </div>
                  <div className="rounded-xl border border-[#dcba83]/70 bg-[#fdfaf3] p-4">
                    <dt className="text-xs font-medium text-[#7c6131]">可结算佣金</dt>
                    <dd className="mt-1.5 text-2xl font-bold text-[#0f2140] tabular-nums">
                      {formatMinorAmount(stats.available_commission_hkd_minor, "HKD", "zh")}
                    </dd>
                  </div>
                  <div className="rounded-xl border border-[#ece8df] bg-[#faf8f4] p-4">
                    <dt className="text-xs font-medium text-slate-600">已结算佣金（含抵扣）</dt>
                    <dd className="mt-1.5 text-2xl font-bold text-emerald-800 tabular-nums">
                      {formatMinorAmount(stats.settled_commission_hkd_minor, "HKD", "zh")}
                    </dd>
                  </div>
                </dl>

                <div className="rounded-xl border border-[#e2ddd2] bg-[#faf8f4] p-4">
                  <label className="block text-xs font-semibold text-[#0f2140]">
                    专属推广链接
                    <div className="mt-2 flex flex-wrap gap-2">
                      <input readOnly className="ops-input flex-1 font-mono text-xs" value={link} />
                      <Button
                        variant="primary"
                        onClick={async () => {
                          try {
                            await navigator.clipboard.writeText(link);
                            setCopied(true);
                            toast.success("推广链接已复制", { description: agent.agent_code });
                            window.setTimeout(() => setCopied(false), 1800);
                          } catch {
                            toast.error("浏览器限制剪贴板访问，请手动选中复制");
                          }
                        }}
                      >
                        {copied ? (
                          <Check className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <Copy className="h-4 w-4" aria-hidden="true" />
                        )}
                        <span>{copied ? "已复制" : "复制推广链接"}</span>
                      </Button>
                    </div>
                  </label>
                </div>
              </section>
            );
          }}
        </QueryResult>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <GlassTabs
            aria-label="代理工作区"
            size="md"
            value={section}
            onValueChange={setSection}
            highlightClassName="bg-white shadow-xs ring-1 ring-[#dcba83]/85"
            className="bg-[#eae4d6]"
            options={tabOptions}
          />

          {section === "team" && overview.data ? (
            <ActionDialog
              title="创建下级代理"
              label={
                <>
                  <UserPlus className="h-4 w-4" aria-hidden="true" />
                  <span>创建下级代理</span>
                </>
              }
              variant="primary"
              buttonSize="md"
            >
              {(close) => (
                <ActionForm
                  label="创建代理"
                  onSuccess={close}
                  refresh={() => Promise.all([team.refetch(), overview.refetch()])}
                  action={async (form) => {
                    requireSuccess(
                      await adminApiClient.POST("/v1/agent/sub-agents", {
                        params,
                        body: readAgentFields(form),
                      }),
                    );
                  }}
                >
                  <AgentFields maxBps={overview.data.agent.direct_commission_bps} />
                </ActionForm>
              )}
            </ActionDialog>
          ) : null}
        </div>

        <div key={section} className="admin-view">
          {section === "orders" && (
            <PageControls
              label="订单分页"
              offset={orderOffset}
              onChange={setOrderOffset}
              limit={limit}
              total={orders.data?.matched_count ?? 0}
            />
          )}
          {section === "orders" && (
            <QueryResult query={orders}>
              {({ orders: rows }) => (
                <WorkspaceTable
                  rows={rows}
                  rowKey={(r) => r.id}
                  columns={[
                    {
                      label: "订单",
                      sortValue: (r) => r.order_number,
                      cell: (r) => (
                        <span className="font-mono font-semibold">{r.order_number}</span>
                      ),
                    },
                    {
                      label: "客户",
                      sortValue: (r) => r.customer_name,
                      cell: (r) => r.customer_name,
                    },
                    {
                      label: "订单归属",
                      cell: (r) => (
                        <div>
                          成交 · {r.source_agent_code}（
                          {r.is_direct_order ? "直属" : r.source_agent_name}）
                          <small className="block">首次推荐 · {r.acquisition_code || "—"}</small>
                        </div>
                      ),
                    },
                    {
                      label: "状态",
                      cell: (r) => (
                        <Badge
                          className={
                            ORDER_STATUS_BADGES[r.status] ??
                            "border-stone-200 bg-stone-50 text-slate-700"
                          }
                        >
                          {statusLabel(r.status)}
                        </Badge>
                      ),
                    },
                    {
                      label: "金额 (HKD)",
                      align: "right",
                      sortValue: (r) => r.settlement_hkd_minor,
                      cell: (r) => (
                        <span className="font-semibold">
                          {formatMinorAmount(r.settlement_hkd_minor, "HKD", "zh")}
                        </span>
                      ),
                    },
                  ]}
                />
              )}
            </QueryResult>
          )}
          {section === "commissions" && (
            <section className="space-y-3">
              <h2 className="text-lg font-semibold">我的结算记录</h2>
              <QueryResult query={history}>
                {(data) => (
                  <>
                    <WorkspaceTable
                      rows={data.history}
                      rowKey={(r) => r.id}
                      columns={[
                        { label: "结算周期", cell: (r) => `${r.start_day} — ${r.end_day}` },
                        {
                          label: "方式",
                          cell: (r) => (r.offset_order ? `非现金抵扣 · ${r.offset_order}` : "付款"),
                        },
                        { label: "结算日", cell: (r) => r.paid_day },
                        {
                          label: "结清金额",
                          align: "right",
                          cell: (r) => formatMinorAmount(r.amount_minor, r.currency, "zh"),
                        },
                        { label: "结算单号", cell: (r) => `#${r.id}` },
                      ]}
                    />
                    {(data.next > 0 || historyPages.length > 1) && (
                      <div className="flex gap-2">
                        <Button
                          disabled={historyPages.length === 1}
                          onClick={() => setHistoryPages((p) => p.slice(0, -1))}
                        >
                          上一页
                        </Button>
                        <Button
                          disabled={!data.next}
                          onClick={() => setHistoryPages((p) => [...p, data.next])}
                        >
                          下一页
                        </Button>
                      </div>
                    )}
                  </>
                )}
              </QueryResult>
            </section>
          )}
          {section === "commissions" && (
            <PageControls
              label="佣金分页"
              offset={ledgerOffset}
              onChange={setLedgerOffset}
              limit={limit}
              total={commissions.data?.matched_count ?? 0}
            />
          )}
          {section === "commissions" && (
            <QueryResult query={commissions}>
              {({ commissions: rows }) => (
                <WorkspaceTable
                  rows={rows}
                  rowKey={(r) => r.id}
                  columns={[
                    {
                      label: "订单",
                      sortValue: (r) => r.order_number,
                      cell: (r) => (
                        <span className="font-mono font-semibold">{r.order_number}</span>
                      ),
                    },
                    {
                      label: "推广码",
                      cell: (r) => <span className="font-mono text-xs">{r.source_agent_code}</span>,
                    },
                    {
                      label: "类型",
                      cell: (r) => (r.commission_type === "direct" ? "直属佣金" : "级差佣金"),
                    },
                    {
                      label: "金额 (HKD)",
                      align: "right",
                      sortValue: (r) => r.commission_hkd_minor,
                      cell: (r) => (
                        <span className="font-semibold">
                          {formatMinorAmount(r.commission_hkd_minor, "HKD", "zh")}
                          <small className="block text-slate-600">
                            已结清（含抵扣） {formatMinorAmount(r.paid_hkd_minor, "HKD", "zh")}
                          </small>
                        </span>
                      ),
                    },
                    {
                      label: "状态",
                      cell: (r) => (
                        <Badge className="border-[#e2ddd2] bg-[#faf8f4] text-[#0f2140]">
                          {r.status === "available" && r.paid_hkd_minor > 0
                            ? "部分结清"
                            : statusLabel(r.status)}
                        </Badge>
                      ),
                    },
                  ]}
                />
              )}
            </QueryResult>
          )}
          {section === "team" && (
            <QueryResult query={team}>
              {(rows) => (
                <WorkspaceTable
                  rows={rows}
                  rowKey={(r) => r.id}
                  columns={[
                    {
                      label: "代理",
                      sortValue: (r) => r.display_name,
                      cell: (r) => <span className="font-semibold">{r.display_name}</span>,
                    },
                    {
                      label: "推广码",
                      cell: (r) => <span className="font-mono text-xs">{r.agent_code}</span>,
                    },
                    {
                      label: "分佣额度",
                      cell: (r) => (
                        <ActionDialog
                          title={`调整 ${r.display_name} 的分佣额度`}
                          label={`${r.direct_commission_bps / 100}% · 调整`}
                        >
                          {(close) => (
                            <ActionForm
                              label="保存比例"
                              onSuccess={close}
                              refresh={team.refetch}
                              action={async (form) => {
                                requireSuccess(
                                  await adminApiClient.PATCH("/v1/agent/sub-agents/{id}", {
                                    params: { ...params, path: { id: r.id } },
                                    body: {
                                      direct_commission_bps: readCommissionRate(form, "rate"),
                                    },
                                  }),
                                );
                              }}
                            >
                              <CommissionRateField
                                name="rate"
                                label="下级分佣额度"
                                basisPoints={r.direct_commission_bps}
                                max={(overview.data?.agent.direct_commission_bps ?? 0) / 100}
                              />
                            </ActionForm>
                          )}
                        </ActionDialog>
                      ),
                    },
                    {
                      label: "客户数",
                      align: "right",
                      sortValue: (r) => r.customer_count,
                      cell: (r) => r.customer_count,
                    },
                    {
                      label: "订单数",
                      align: "right",
                      sortValue: (r) => r.orders_count,
                      cell: (r) => r.orders_count,
                    },
                    {
                      label: "状态",
                      cell: (r) => (
                        <Badge className="border-stone-200 bg-stone-50 text-slate-700">
                          {statusLabel(r.status)}
                        </Badge>
                      ),
                    },
                  ]}
                />
              )}
            </QueryResult>
          )}
        </div>
      </main>
      <GlassToaster
        side="top"
        align="end"
        title="代理工作台"
        labels={{ less: "收起", clear: "清空" }}
      />
    </div>
  );
}
