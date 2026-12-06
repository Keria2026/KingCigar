import { formatMinorAmount } from "@repo/ui";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { ActionDialog } from "../../components/ui/admin-dialog";
import { adminApiClient, STOREFRONT_BASE_URL } from "../../lib/api";
import { statusLabel } from "../../lib/badges";
import { ActionForm, requireSuccess } from "../operations/action-form";
import { QueryResult } from "../operations/query-result";
import { WorkspaceTable } from "../operations/table";
import { AgentFields, readAgentFields } from "./agent-fields";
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
  const [copyStatus, setCopyStatus] = useState("");
  const overview = useQuery({
    queryKey: ["partner", token, "overview"],
    queryFn: async () => {
      const result = await adminApiClient.GET("/v1/agent/overview", { params });
      if (!result.data) throw new Error(result.error?.detail ?? "无法加载代理账户。");
      return result.data;
    },
  });
  const orders = useQuery({
    queryKey: ["partner", token, "orders"],
    enabled: section === "orders",
    queryFn: async () => {
      const result = await adminApiClient.GET("/v1/agent/orders", { params });
      if (!result.data) throw new Error(result.error?.detail ?? "无法加载订单。");
      return result.data.orders;
    },
  });
  const commissions = useQuery({
    queryKey: ["partner", token, "commissions"],
    enabled: section === "commissions",
    queryFn: async () => {
      const result = await adminApiClient.GET("/v1/agent/commissions", { params });
      if (!result.data) throw new Error(result.error?.detail ?? "无法加载佣金。");
      return result.data.commissions;
    },
  });
  const team = useQuery({
    queryKey: ["partner", token, "team"],
    enabled: section === "team" && overview.data?.agent.level === 1,
    queryFn: async () => {
      const result = await adminApiClient.GET("/v1/agent/sub-agents", { params });
      if (!result.data) throw new Error(result.error?.detail ?? "无法加载二级代理。");
      return result.data.sub_agents;
    },
  });

  return (
    <main className="mx-auto max-w-6xl space-y-6 px-5 py-8">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">代理工作台</h1>
        <div className="flex gap-4 text-sm">
          <Link to="/">管理员入口</Link>
          <button type="button" onClick={signOut}>
            退出登录
          </button>
        </div>
      </header>
      <QueryResult query={overview}>
        {({ agent, stats, referral_query }) => {
          const link = `${STOREFRONT_BASE_URL}/zh${referral_query}`;
          return (
            <section className="space-y-4 rounded-xl border border-stone-200 bg-white p-5">
              <h2 className="font-semibold">
                {agent.display_name} · {agent.level} 级代理
              </h2>
              <dl className="grid gap-4 sm:grid-cols-4">
                <div>
                  <dt>直属客户</dt>
                  <dd className="text-xl font-semibold">{stats.direct_customers_count}</dd>
                </div>
                <div>
                  <dt>待确认佣金</dt>
                  <dd className="text-xl font-semibold">
                    {formatMinorAmount(stats.pending_commission_cny_minor, "CNY", "zh")}
                  </dd>
                </div>
                <div>
                  <dt>可结算佣金</dt>
                  <dd className="text-xl font-semibold">
                    {formatMinorAmount(stats.available_commission_cny_minor, "CNY", "zh")}
                  </dd>
                </div>
                <div>
                  <dt>已结算佣金</dt>
                  <dd className="text-xl font-semibold">
                    {formatMinorAmount(stats.settled_commission_cny_minor, "CNY", "zh")}
                  </dd>
                </div>
              </dl>
              <label className="block text-sm">
                推广链接
                <input readOnly className="ops-input mt-1 w-full" value={link} />
              </label>
              <button
                type="button"
                className="ops-button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(link);
                    setCopyStatus("已复制");
                  } catch {
                    setCopyStatus("请选中链接并手动复制");
                  }
                }}
              >
                复制链接
              </button>{" "}
              <span role="status">{copyStatus}</span>
            </section>
          );
        }}
      </QueryResult>
      <nav aria-label="代理工作区" className="admin-filter-bar flex flex-wrap">
        <button
          type="button"
          className="ops-tab"
          aria-pressed={section === "orders"}
          onClick={() => setSection("orders")}
        >
          客户订单
        </button>
        <button
          type="button"
          className="ops-tab"
          aria-pressed={section === "commissions"}
          onClick={() => setSection("commissions")}
        >
          佣金明细
        </button>
        {overview.data?.agent.level === 1 && (
          <button
            type="button"
            className="ops-tab"
            aria-pressed={section === "team"}
            onClick={() => setSection("team")}
          >
            二级代理
          </button>
        )}
      </nav>
      <div key={section} className="admin-view">
        {section === "orders" && (
          <QueryResult query={orders}>
            {(rows) => (
              <WorkspaceTable
                rows={rows}
                rowKey={(r) => r.id}
                columns={[
                  { label: "订单", cell: (r) => r.order_number },
                  { label: "客户", cell: (r) => r.customer_name },
                  {
                    label: "归属",
                    cell: (r) => (r.is_direct_order ? "直属" : r.source_agent_name),
                  },
                  { label: "状态", cell: (r) => statusLabel(r.status) },
                  {
                    label: "金额",
                    cell: (r) => formatMinorAmount(r.settlement_cny_minor, "CNY", "zh"),
                  },
                ]}
              />
            )}
          </QueryResult>
        )}
        {section === "commissions" && (
          <QueryResult query={commissions}>
            {(rows) => (
              <WorkspaceTable
                rows={rows}
                rowKey={(r) => r.id}
                columns={[
                  { label: "订单", cell: (r) => r.order_number },
                  { label: "推广码", cell: (r) => r.source_agent_code },
                  {
                    label: "类型",
                    cell: (r) => (r.commission_type === "direct" ? "直属佣金" : "二级佣金"),
                  },
                  {
                    label: "金额",
                    cell: (r) => formatMinorAmount(r.commission_cny_minor, "CNY", "zh"),
                  },
                  { label: "状态", cell: (r) => statusLabel(r.status) },
                ]}
              />
            )}
          </QueryResult>
        )}
        {section === "team" && (
          <>
            <ActionDialog title="创建二级代理" variant="primary">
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
                  <AgentFields />
                </ActionForm>
              )}
            </ActionDialog>
            <QueryResult query={team}>
              {(rows) => (
                <WorkspaceTable
                  rows={rows}
                  rowKey={(r) => r.id}
                  columns={[
                    { label: "代理", cell: (r) => r.display_name },
                    { label: "推广码", cell: (r) => r.agent_code },
                    { label: "客户数", cell: (r) => r.customer_count },
                    { label: "订单数", cell: (r) => r.orders_count },
                    { label: "状态", cell: (r) => statusLabel(r.status) },
                  ]}
                />
              )}
            </QueryResult>
          </>
        )}
      </div>
    </main>
  );
}
