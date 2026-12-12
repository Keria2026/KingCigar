import { DialogSkeleton, formatMinorAmount, Switch } from "@repo/ui";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { ActionDialog } from "../../components/ui/admin-dialog";
import { AdminSelect } from "../../components/ui/admin-select";
import { Badge } from "../../components/ui/badge";
import { FilterSearch, ListPanel } from "../../components/ui/list-panel";
import { PageGuideButton } from "../../components/ui/page-guide";
import { adminApiClient } from "../../lib/api";
import { ORDER_STATUS_BADGES, statusLabel } from "../../lib/badges";
import { useAdminLang, useAdminSearchTarget, useAdminSession } from "../layout/admin-shell";
import { ActionForm, formText, requireSuccess, TextField } from "./action-form";
import { PageControls } from "./page-controls";
import { QueryResult } from "./query-result";
import { WorkspaceTable } from "./table";

export function CustomersPage() {
  const { lang } = useAdminLang();
  const { target, clearTarget } = useAdminSearchTarget();
  const zh = lang === "zh";
  const [search, setSearch] = useState("");
  const writable = useAdminSession().can("customers:write");

  useEffect(() => {
    if (target?.layer === "customers") {
      setSearch(target.value);
      clearTarget();
    }
  }, [target, clearTarget]);

  const customers = useQuery({
    queryKey: ["operations", "customers", search],
    placeholderData: keepPreviousData,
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
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-bold text-[#0f2140]">{zh ? "客户管理" : "Customers"}</h1>
          <PageGuideButton page="customers" />
        </div>
      </div>
      <ListPanel
        label={zh ? "客户筛选" : "Customer filters"}
        filters={
          <FilterSearch
            label={zh ? "搜索客户" : "Search customers"}
            placeholder={zh ? "搜索姓名、邮箱或城市…" : "Search name, email, or city…"}
            value={search}
            onChange={setSearch}
          />
        }
      >
        <QueryResult query={customers} skeletonRows={5} skeletonColumns={6}>
          {(rows) => (
            <WorkspaceTable
              rows={rows}
              rowKey={(r) => r.id}
              columns={[
                {
                  label: zh ? "客户" : "Customer",
                  sortValue: (r) => r.full_name || r.email,
                  cell: (r) => (
                    <ActionDialog
                      title={`${zh ? "客户档案" : "Customer profile"} · ${r.full_name || r.email}`}
                      label={r.full_name || r.email}
                      variant="ghost"
                      size="lg"
                    >
                      {(close) => (
                        <CustomerDetail id={r.id} close={close} refresh={customers.refetch} />
                      )}
                    </ActionDialog>
                  ),
                },
                {
                  label: zh ? "邮箱" : "Email",
                  sortValue: (r) => r.email,
                  cell: (r) => <span className="whitespace-nowrap text-slate-700">{r.email}</span>,
                },
                {
                  label: zh ? "订单数" : "Orders",
                  align: "right",
                  sortValue: (r) => r.orders_count,
                  cell: (r) => <span className="font-semibold">{r.orders_count}</span>,
                },
                {
                  label: zh ? "累计消费 (HKD)" : "Lifetime (HKD)",
                  align: "right",
                  sortValue: (r) => r.lifetime_hkd_minor,
                  cell: (r) => (
                    <span className="font-semibold text-[#0f2140]">
                      {formatMinorAmount(r.lifetime_hkd_minor, "HKD", lang)}
                    </span>
                  ),
                },
                {
                  label: zh ? "当前绑定代理" : "Current partner",
                  cell: (r) => (
                    <div>
                      {r.assigned_agent_name || "—"}
                      <span className="block font-mono text-xs text-slate-600">
                        {r.assigned_agent_code}
                      </span>
                    </div>
                  ),
                },
                {
                  label: zh ? "标签" : "Tags",
                  cell: (r) =>
                    r.tags.length > 0 ? (
                      <div className="flex flex-wrap gap-1">
                        {r.tags.map((tag) => (
                          <Badge key={tag} className="border-[#e2ddd2] bg-[#faf8f4] text-[#6a4c28]">
                            {tag}
                          </Badge>
                        ))}
                      </div>
                    ) : (
                      "—"
                    ),
                },
                {
                  label: zh ? "操作" : "Actions",
                  align: "right",
                  cell: (r) => (
                    <div className="inline-flex items-center justify-end gap-1.5 whitespace-nowrap">
                      <ActionDialog
                        title={`${zh ? "客户档案" : "Customer profile"} · ${r.full_name || r.email}`}
                        label={zh ? "档案" : "Profile"}
                        variant="secondary"
                        size="lg"
                      >
                        {(close) => (
                          <CustomerDetail id={r.id} close={close} refresh={customers.refetch} />
                        )}
                      </ActionDialog>
                      {writable && (
                        <ActionDialog
                          title={`${zh ? "删除客户" : "Delete customer"} · ${r.full_name || r.email}`}
                          label={
                            <>
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>{zh ? "删除" : "Delete"}</span>
                            </>
                          }
                          variant="danger"
                          disabled={r.orders_count > 0}
                          buttonTitle={
                            r.orders_count > 0
                              ? zh
                                ? "该客户存在历史订单，不可物理删除，请点「档案」改为停用账户"
                                : "Customers with orders cannot be deleted; disable the account in Profile instead"
                              : undefined
                          }
                        >
                          {(close) => (
                            <ActionForm
                              onSuccess={close}
                              label={zh ? "确认删除客户" : "Confirm delete"}
                              submitVariant="danger"
                              successMessage={zh ? "无单客户账号已删除" : "Customer deleted"}
                              refresh={customers.refetch}
                              action={async () => {
                                requireSuccess(
                                  await adminApiClient.DELETE("/v1/admin/customers/{id}", {
                                    params: { path: { id: r.id } },
                                  }),
                                );
                              }}
                            >
                              <p className="col-span-full text-sm text-slate-700">
                                {zh
                                  ? `确定永久删除无历史订单的客户「${r.full_name || r.email}（${r.email}）」吗？此操作不可撤销。`
                                  : `Permanently delete zero-order customer "${r.full_name || r.email} (${r.email})"? This cannot be undone.`}
                              </p>
                            </ActionForm>
                          )}
                        </ActionDialog>
                      )}
                    </div>
                  ),
                },
              ]}
            />
          )}
        </QueryResult>
      </ListPanel>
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
  const { lang } = useAdminLang();
  const zh = lang === "zh";

  const [offset, setOffset] = useState(0);
  const limit = 15;
  const detail = useQuery({
    queryKey: ["operations", "customer", id, offset],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const result = await adminApiClient.GET("/v1/admin/customers/{id}", {
        params: { path: { id }, query: { offset, limit } },
      });
      requireSuccess(result);
      return result.data;
    },
  });

  if (detail.isPending) {
    return <DialogSkeleton />;
  }

  return (
    <div className="space-y-5">
      <QueryResult query={detail}>
        {({ customer, orders }) => (
          <CustomerDetailContent
            customer={customer}
            orders={orders}
            zh={zh}
            lang={lang}
            close={close}
            onSaved={() => {
              void detail.refetch();
              void refresh();
            }}
          />
        )}
      </QueryResult>
      <PageControls
        label={zh ? "历史订单分页" : "Customer order pages"}
        offset={offset}
        limit={limit}
        total={detail.data?.customer.orders_count ?? 0}
        onChange={setOffset}
        busy={detail.isPlaceholderData}
      />
    </div>
  );
}

function CustomerDetailContent({
  customer,
  orders,
  zh,
  lang,
  close,
  onSaved,
}: {
  customer: import("@repo/api-client").components["schemas"]["CustomerSummary"];
  orders: readonly import("@repo/api-client").components["schemas"]["CustomerOrderMini"][];
  zh: boolean;
  lang: "zh" | "en";
  close: () => void;
  onSaved: () => void;
}) {
  const [isActive, setIsActive] = useState(customer.is_active);
  const writable = useAdminSession().can("customers:write");
  const [assignment, setAssignment] = useState(customer.assigned_agent_id);
  const agents = useQuery({
    queryKey: ["operations", "agents"],
    enabled: writable,
    queryFn: async () => {
      const result = await adminApiClient.GET("/v1/admin/agents");
      requireSuccess(result);
      return result.data?.agents ?? [];
    },
  });

  return (
    <>
      <div className="rounded-xl border border-[#e2ddd2] bg-[#faf8f4] p-4 text-sm">
        <p className="font-semibold text-[#0f2140]">{customer.full_name || customer.email}</p>
        <p className="mt-0.5 text-xs text-slate-600">
          {customer.email} · {customer.phone || (zh ? "未登记联系电话" : "No phone")}
        </p>
        <p className="mt-2 text-sm font-semibold">
          {zh ? "累计消费" : "Lifetime purchases"} ·{" "}
          {formatMinorAmount(customer.lifetime_hkd_minor, "HKD", lang)} · {customer.orders_count}{" "}
          {zh ? "笔订单" : "orders"}
        </p>
        <p className="mt-2">
          {zh ? "首次推荐" : "First referral"} · {customer.referred_by_code || "—"}　
          {zh ? "当前绑定" : "Current partner"} · {customer.assigned_agent_code || "—"}
        </p>
        {!writable && <p>{customer.notes}</p>}
      </div>

      {writable && (
        <ActionForm
          onSuccess={close}
          refresh={onSaved}
          action={async (form) => {
            requireSuccess(
              await adminApiClient.PATCH("/v1/admin/customers/{id}", {
                params: { path: { id: customer.id } },
                body: {
                  notes: formText(form, "note"),
                  tags: formText(form, "tags")
                    .split(/[,，]/)
                    .map((tag) => tag.trim())
                    .filter(Boolean),
                  ...(assignment !== customer.assigned_agent_id
                    ? { assigned_agent_id: assignment }
                    : {}),
                  is_active: isActive,
                },
              }),
            );
          }}
        >
          <div className="col-span-full grid gap-1">
            <QueryResult query={agents} skeletonRows={1}>
              {(items) => (
                <AdminSelect
                  name="agent"
                  label={zh ? "绑定代理" : "Assigned partner"}
                  value={String(assignment)}
                  onValueChange={(value) => setAssignment(Number(value))}
                  options={[
                    { value: "0", label: zh ? "不绑定代理" : "Unassigned" },
                    ...items
                      .filter((a) => a.status === "active" || a.id === customer.assigned_agent_id)
                      .map((a) => ({
                        value: String(a.id),
                        label: `${a.display_name} · ${a.agent_code}`,
                      })),
                  ]}
                />
              )}
            </QueryResult>
            <p className="text-xs text-slate-600">
              {zh
                ? "改绑或解除只影响新订单，首次推荐和历史分佣记录保留。"
                : "Changes affect future orders only. First referral and prior commissions are preserved."}
            </p>
          </div>
          <TextField name="note" label={zh ? "客户备注" : "Notes"} value={customer.notes} />
          <TextField
            name="tags"
            label={zh ? "客户标签（逗号分隔）" : "Tags (comma-separated)"}
            value={customer.tags.join(", ")}
          />
          <div className="col-span-full">
            <Switch
              checked={isActive}
              onCheckedChange={setIsActive}
              label={zh ? "启用客户账户" : "Active customer account"}
            />
          </div>
        </ActionForm>
      )}

      <div className="space-y-2.5">
        <h3 className="text-sm font-semibold text-[#0f2140]">
          {zh ? "历史购买记录" : "Order history"}
        </h3>
        <WorkspaceTable
          rows={orders}
          rowKey={(r) => r.order_number}
          columns={[
            {
              label: zh ? "订单号" : "Order",
              cell: (r) => <span className="font-mono font-semibold">{r.order_number}</span>,
            },
            {
              label: zh ? "状态" : "Status",
              cell: (r) => (
                <Badge
                  className={
                    ORDER_STATUS_BADGES[r.status] ?? "border-stone-200 bg-stone-50 text-slate-700"
                  }
                >
                  {statusLabel(r.status, lang)}
                </Badge>
              ),
            },
            {
              label: zh ? "成交代理" : "Selling partner",
              cell: (r) => r.referral_code || "—",
            },
            {
              label: zh ? "下单日期" : "Date",
              align: "right",
              cell: (r) => new Date(r.created_at).toLocaleDateString(zh ? "zh-CN" : "en-US"),
            },
          ]}
        />
      </div>
    </>
  );
}
