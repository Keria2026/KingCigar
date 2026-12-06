import { formatMinorAmount } from "@repo/ui";
import { useQuery } from "@tanstack/react-query";
import { ActionDialog } from "../../components/ui/admin-dialog";
import { AdminSelect } from "../../components/ui/admin-select";
import { adminApiClient } from "../../lib/api";
import { statusLabel } from "../../lib/badges";
import {
  AgentFields,
  CommissionRateField,
  readAgentFields,
  readCommissionRate,
} from "../access/agent-fields";
import { ActionForm, formText, requireSuccess, SelectField, TextField } from "./action-form";
import { QueryResult } from "./query-result";
import { WorkspaceTable } from "./table";

export function AgentsPage() {
  const agents = useQuery({
    queryKey: ["operations", "agents"],
    queryFn: async () => {
      const result = await adminApiClient.GET("/v1/admin/agents");
      requireSuccess(result);
      return result.data?.agents ?? [];
    },
  });
  const ledger = useQuery({
    queryKey: ["operations", "commissions"],
    queryFn: async () => {
      const result = await adminApiClient.GET("/v1/admin/commissions");
      requireSuccess(result);
      return result.data?.commissions ?? [];
    },
  });

  return (
    <section className="space-y-5">
      <h1 className="text-2xl font-semibold">代理与佣金</h1>
      <ActionDialog title="新增代理账号" variant="primary">
        {(close) => (
          <ActionForm
            onSuccess={close}
            label="创建代理"
            refresh={agents.refetch}
            action={async (form) => {
              const parent = Number(form.get("parent"));
              requireSuccess(
                await adminApiClient.POST("/v1/admin/agents", {
                  body: {
                    ...readAgentFields(form),
                    level: parent ? 2 : 1,
                    ...(parent ? { parent_agent_id: parent } : {}),
                    override_commission_bps: parent ? 0 : readCommissionRate(form, "override"),
                  },
                }),
              );
            }}
          >
            <AgentFields />
            <AdminSelect
              name="parent"
              label="上级代理"
              options={[
                { value: 0, label: "无（一级代理）" },
                ...(agents.data ?? [])
                  .filter((agent) => agent.level === 1)
                  .map((agent) => ({ value: agent.id, label: agent.display_name })),
              ]}
            />
            <CommissionRateField name="override" label="二级返佣率" basisPoints={300} max={30} />
          </ActionForm>
        )}
      </ActionDialog>
      <QueryResult query={agents}>
        {(rows) => (
          <WorkspaceTable
            rows={rows}
            rowKey={(r) => r.id}
            columns={[
              {
                label: "代理",
                cell: (r) => (
                  <>
                    <strong>{r.display_name}</strong>
                    <div>{r.email}</div>
                  </>
                ),
              },
              { label: "推广码", cell: (r) => r.agent_code },
              { label: "级别", cell: (r) => r.parent_agent_name || `${r.level} 级` },
              { label: "状态", cell: (r) => statusLabel(r.status) },
              {
                label: "佣金设置",
                cell: (r) => (
                  <ActionDialog title={`编辑代理 · ${r.display_name}`} label="编辑代理">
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
                                override_commission_bps: readCommissionRate(form, "override"),
                                status: form.get("status") === "suspended" ? "suspended" : "active",
                                payout_account: r.payout_account,
                                new_password: "",
                              },
                            }),
                          );
                        }}
                      >
                        <TextField name="name" label="姓名" value={r.display_name} required />
                        <CommissionRateField
                          name="direct"
                          label="直属佣金率"
                          basisPoints={r.direct_commission_bps}
                          max={50}
                        />
                        <CommissionRateField
                          name="override"
                          label="二级返佣率"
                          basisPoints={r.override_commission_bps}
                          max={30}
                        />
                        <SelectField
                          name="status"
                          label="状态"
                          items={["active", "suspended"]}
                          value={r.status}
                        />
                      </ActionForm>
                    )}
                  </ActionDialog>
                ),
              },
            ]}
          />
        )}
      </QueryResult>
      <h2 className="text-lg font-semibold">佣金流水</h2>
      <QueryResult query={ledger}>
        {(rows) => (
          <WorkspaceTable
            rows={rows}
            rowKey={(r) => r.id}
            columns={[
              { label: "订单", cell: (r) => r.order_number },
              { label: "收款代理", cell: (r) => r.beneficiary_agent_name },
              {
                label: "佣金",
                cell: (r) => formatMinorAmount(r.commission_cny_minor, "CNY", "zh"),
              },
              { label: "状态", cell: (r) => statusLabel(r.status) },
              {
                label: "结算",
                cell: (r) =>
                  r.status === "available" ? (
                    <ActionDialog title={`登记佣金付款 · ${r.order_number}`} label="登记付款">
                      {(close) => (
                        <ActionForm
                          onSuccess={close}
                          label={`确认已付 ${formatMinorAmount(r.commission_cny_minor, "CNY", "zh")}`}
                          refresh={ledger.refetch}
                          action={async () => {
                            requireSuccess(
                              await adminApiClient.POST("/v1/admin/commissions/{id}/settle", {
                                params: { path: { id: r.id } },
                              }),
                            );
                          }}
                        />
                      )}
                    </ActionDialog>
                  ) : (
                    "—"
                  ),
              },
            ]}
          />
        )}
      </QueryResult>
    </section>
  );
}
