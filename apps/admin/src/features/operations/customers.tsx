import { formatMinorAmount } from "@repo/ui";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { ActionDialog } from "../../components/ui/admin-dialog";
import { Input } from "../../components/ui/input";
import { adminApiClient } from "../../lib/api";
import { statusLabel } from "../../lib/badges";
import { ActionForm, formText, requireSuccess, TextField } from "./action-form";
import { QueryResult } from "./query-result";
import { WorkspaceTable } from "./table";

export function CustomersPage() {
  const [search, setSearch] = useState("");
  const customers = useQuery({
    queryKey: ["operations", "customers", search],
    queryFn: async () => {
      const result = await adminApiClient.GET("/v1/admin/customers", {
        params: { query: { q: search } },
      });
      requireSuccess(result);
      return result.data?.customers ?? [];
    },
  });
  return (
    <section className="space-y-5">
      <h1 className="text-2xl font-semibold">客户管理</h1>
      <div className="admin-filter-bar">
        <Input
          type="search"
          aria-label="搜索客户"
          placeholder="搜索客户"
          className="sm:max-w-xs"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      </div>
      <QueryResult query={customers} transitionKey={search}>
        {(rows) => (
          <WorkspaceTable
            rows={rows}
            rowKey={(r) => r.id}
            columns={[
              {
                label: "客户",
                cell: (r) => (
                  <ActionDialog
                    title={`客户档案 · ${r.full_name || r.email}`}
                    label={r.full_name || r.email}
                    variant="ghost"
                  >
                    {(close) => (
                      <CustomerDetail id={r.id} close={close} refresh={customers.refetch} />
                    )}
                  </ActionDialog>
                ),
              },
              { label: "邮箱", cell: (r) => r.email },
              { label: "订单数", cell: (r) => r.orders_count },
              {
                label: "累计消费",
                cell: (r) => formatMinorAmount(r.lifetime_cny_minor, "CNY", "zh"),
              },
              { label: "代理", cell: (r) => r.assigned_agent_name || "—" },
              { label: "标签", cell: (r) => r.tags.join("、") || "—" },
            ]}
          />
        )}
      </QueryResult>
    </section>
  );
}

function CustomerDetail({
  id,
  close,
  refresh,
}: {
  id: number;
  close: () => void;
  refresh: () => unknown;
}) {
  const detail = useQuery({
    queryKey: ["operations", "customer", id],
    queryFn: async () => {
      const result = await adminApiClient.GET("/v1/admin/customers/{id}", {
        params: { path: { id } },
      });
      requireSuccess(result);
      return result.data;
    },
  });
  return (
    <div className="space-y-4">
      <QueryResult query={detail}>
        {({ customer, orders }) => (
          <>
            <p>
              {customer.full_name} · {customer.email} · {customer.phone || "无联系电话"}
            </p>
            <ActionForm
              onSuccess={close}
              refresh={() => {
                void detail.refetch();
                void refresh();
              }}
              action={async (form) => {
                requireSuccess(
                  await adminApiClient.PATCH("/v1/admin/customers/{id}", {
                    params: { path: { id } },
                    body: {
                      notes: formText(form, "note"),
                      tags: formText(form, "tags")
                        .split(/[,，]/)
                        .map((tag) => tag.trim())
                        .filter(Boolean),
                      ...(customer.assigned_agent_id
                        ? { assigned_agent_id: customer.assigned_agent_id }
                        : {}),
                      is_active: form.has("active"),
                    },
                  }),
                );
              }}
            >
              <TextField name="note" label="售后备注" value={customer.notes} />
              <TextField name="tags" label="标签（逗号分隔）" value={customer.tags.join(", ")} />
              <label>
                启用账户
                <input
                  type="checkbox"
                  className="admin-switch"
                  name="active"
                  defaultChecked={customer.is_active}
                />
              </label>
            </ActionForm>
            <h3 className="font-semibold">购买记录</h3>
            <WorkspaceTable
              rows={orders}
              rowKey={(r) => r.order_number}
              columns={[
                { label: "订单", cell: (r) => r.order_number },
                { label: "状态", cell: (r) => statusLabel(r.status) },
                { label: "日期", cell: (r) => new Date(r.created_at).toLocaleDateString("zh-CN") },
              ]}
            />
          </>
        )}
      </QueryResult>
    </div>
  );
}
