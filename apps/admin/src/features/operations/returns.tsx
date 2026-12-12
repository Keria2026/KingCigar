import { Checkbox, formatMinorAmount } from "@repo/ui";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ActionDialog } from "../../components/ui/admin-dialog";
import { AdminSelect } from "../../components/ui/admin-select";
import { Badge } from "../../components/ui/badge";
import { FilterSearch, ListPanel } from "../../components/ui/list-panel";
import { adminApiClient } from "../../lib/api";
import { statusLabel } from "../../lib/badges";
import { useAdminLang } from "../layout/admin-shell";
import { ActionForm, formText, requireSuccess, SelectField, TextField } from "./action-form";
import { PageControls } from "./page-controls";
import { QueryResult } from "./query-result";
import { WorkspaceTable } from "./table";

const statuses = ["requested", "approved", "completed", "rejected"] as const;

const RETURN_BADGE_TONES: Record<string, string> = {
  requested: "border-amber-200 bg-amber-50 text-amber-900",
  approved: "border-sky-200 bg-sky-50 text-sky-900",
  completed: "border-emerald-200 bg-emerald-50 text-emerald-900",
  rejected: "border-rose-200 bg-rose-50 text-rose-800",
};

export function ReturnsSection({
  onInspectOrder,
}: {
  onInspectOrder?: (orderNumber: string) => void;
}) {
  const { lang } = useAdminLang();
  const zh = lang === "zh";
  const client = useQueryClient();

  const [offset, setOffset] = useState(0);
  const limit = 50;
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("");
  const returns = useQuery({
    queryKey: ["operations", "returns", query, filter, offset],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const result = await adminApiClient.GET("/v1/admin/returns", {
        params: { query: { offset, limit, q: query, status: filter } },
      });
      requireSuccess(result);
      return result.data;
    },
  });

  return (
    <section className="space-y-3">
      <h2 className="text-lg font-semibold text-[#0f2140]">{zh ? "退换货售后" : "Returns"}</h2>
      <ListPanel
        label={zh ? "售后筛选" : "Return filters"}
        filters={
          <>
            <FilterSearch
              label={zh ? "搜索售后" : "Search returns"}
              placeholder={
                zh
                  ? "售后单号、订单号、邮箱或补发单号"
                  : "Ticket, order, email or replacement tracking"
              }
              value={query}
              onChange={(q) => {
                setQuery(q);
                setOffset(0);
              }}
            />
            <AdminSelect
              label={zh ? "售后筛选" : "Filter returns"}
              value={filter}
              onValueChange={(value) => {
                setFilter(value);
                setOffset(0);
              }}
              options={[
                { value: "", label: zh ? "全部售后" : "All returns" },
                {
                  value: "open",
                  label: `${zh ? "待跟进" : "Open"} (${returns.data?.pending_count ?? 0})`,
                },
                ...statuses.map((value) => ({ value, label: statusLabel(value, lang) })),
              ]}
            />
          </>
        }
      >
        <PageControls
          label={zh ? "售后分页" : "Return pages"}
          offset={offset}
          limit={limit}
          total={returns.data?.matched_count ?? 0}
          onChange={setOffset}
          busy={returns.isPlaceholderData}
        />
        <QueryResult query={returns} skeletonRows={3} skeletonColumns={6}>
          {({ returns: rows }) => (
            <WorkspaceTable
              rows={rows}
              rowKey={(r) => r.id}
              emptyTitle={zh ? "暂无售后申请" : "No return requests"}
              emptyDescription={
                zh
                  ? "客户在个人中心提交退换货申请后会出现在此处。"
                  : "Customer return tickets appear here."
              }
              columns={[
                {
                  label: zh ? "售后单 / 订单" : "Ticket / Order",
                  sortValue: (r) => r.return_number,
                  cell: (r) => (
                    <div>
                      <p className="font-mono font-semibold text-[#0f2140]">{r.return_number}</p>
                      {onInspectOrder ? (
                        <button
                          type="button"
                          onClick={() => onInspectOrder(r.order_number)}
                          className="mt-0.5 cursor-pointer font-mono text-xs text-[#1e3872] underline underline-offset-2 hover:text-[#7c6131]"
                        >
                          {r.order_number}
                        </button>
                      ) : (
                        <div className="mt-0.5 font-mono text-xs text-slate-600">
                          {r.order_number}
                        </div>
                      )}
                    </div>
                  ),
                },
                {
                  label: zh ? "类型" : "Type",
                  cell: (r) =>
                    r.return_type === "refund"
                      ? zh
                        ? "退款"
                        : "Refund"
                      : zh
                        ? "换货"
                        : "Exchange",
                },
                {
                  label: zh ? "退款金额" : "Refund",
                  align: "right",
                  sortValue: (r) => r.refund_hkd_minor,
                  cell: (r) =>
                    r.return_type === "refund" ? (
                      <span className="font-semibold tabular-nums">
                        {formatMinorAmount(r.refund_hkd_minor, "HKD", lang)}
                        {r.currency !== "HKD" && (
                          <span className="block text-xs font-normal text-slate-600">
                            {formatMinorAmount(r.refund_minor, r.currency, lang)}
                          </span>
                        )}
                      </span>
                    ) : (
                      "—"
                    ),
                },
                { label: zh ? "申请原因" : "Reason", cell: (r) => r.reason },
                {
                  label: zh ? "状态" : "Status",
                  sortValue: (r) => r.status,
                  cell: (r) => (
                    <Badge
                      className={
                        RETURN_BADGE_TONES[r.status] ??
                        "border-stone-200 bg-stone-50 text-slate-700"
                      }
                    >
                      {statusLabel(r.status, lang)}
                    </Badge>
                  ),
                },
                {
                  label: zh ? "处理" : "Action",
                  align: "right",
                  cell: (r) =>
                    r.status === "completed" || r.status === "rejected" ? (
                      <div className="max-w-56 whitespace-normal text-xs text-slate-600">
                        {r.replacement_tracking && (
                          <strong className="block break-all">
                            {r.replacement_carrier} · {r.replacement_tracking}
                          </strong>
                        )}
                        {r.status === "completed" && (
                          <p>
                            {r.restock_items
                              ? zh
                                ? "已回库"
                                : "Restocked"
                              : zh
                                ? "未回库"
                                : "Not restocked"}
                          </p>
                        )}
                        {r.admin_note}
                      </div>
                    ) : (
                      <ActionDialog
                        title={`${zh ? "处理售后" : "Process return"} · ${r.return_number}`}
                        label={zh ? "处理售后" : "Process"}
                      >
                        {(close) => (
                          <div className="space-y-3">
                            {r.return_type === "refund" && r.currency !== "HKD" && (
                              <p className="rounded-lg bg-[#faf8f4] px-3 py-2 text-sm tabular-nums">
                                {zh ? "原币退款额：" : "Original refund: "}
                                <strong>
                                  {formatMinorAmount(r.refund_minor, r.currency, lang)}
                                </strong>
                              </p>
                            )}
                            <ActionForm
                              onSuccess={close}
                              label={zh ? "保存售后状态" : "Save return"}
                              refresh={() => client.invalidateQueries({ queryKey: ["operations"] })}
                              action={async (form) => {
                                const status = statuses.find((item) => item === form.get("status"));
                                if (!status)
                                  throw new Error(
                                    zh ? "请选择售后状态。" : "Select a return status.",
                                  );
                                requireSuccess(
                                  await adminApiClient.PATCH("/v1/admin/returns/{id}", {
                                    params: { path: { id: r.id } },
                                    body: {
                                      status,
                                      admin_note: formText(form, "note"),
                                      restock_items: form.has("restock"),
                                      ...(r.return_type === "exchange" && status === "completed"
                                        ? {
                                            replacement_carrier: formText(form, "carrier"),
                                            replacement_tracking: formText(form, "tracking"),
                                          }
                                        : {}),
                                    },
                                  }),
                                );
                                if (status !== r.status) {
                                  await Promise.all([
                                    client.invalidateQueries({ queryKey: ["admin-orders"] }),
                                    client.invalidateQueries({
                                      queryKey: ["admin-order-detail", r.order_number],
                                    }),
                                    client.invalidateQueries({ queryKey: ["admin-skus"] }),
                                    client.invalidateQueries({ queryKey: ["admin-overview"] }),
                                    client.invalidateQueries({ queryKey: ["operating-report"] }),
                                  ]);
                                }
                              }}
                            >
                              <SelectField
                                name="status"
                                label={zh ? "售后状态" : "Return status"}
                                items={statuses.filter((status) =>
                                  r.status === "requested"
                                    ? status !== "completed"
                                    : status !== "requested",
                                )}
                                value={r.status}
                                labels={{
                                  completed:
                                    r.return_type === "refund"
                                      ? zh
                                        ? "登记已退款"
                                        : "Mark refunded"
                                      : zh
                                        ? "登记已换货"
                                        : "Mark exchanged",
                                }}
                              />
                              <TextField
                                name="note"
                                label={zh ? "处理备注" : "Admin note"}
                                value={r.admin_note}
                              />
                              {r.return_type === "exchange" && r.status === "approved" && (
                                <>
                                  <p className="col-span-full rounded-xl bg-amber-50 p-3 text-sm text-amber-950">
                                    {zh
                                      ? "原订单发货后，填写补发物流完成整单同款换货。补发会按原数量扣库存，验收入库单独记录。"
                                      : "After original dispatch, enter replacement tracking. Replacements deduct the original quantities. Returns to stock are logged separately."}
                                  </p>
                                  <TextField
                                    name="carrier"
                                    label={zh ? "补发承运商" : "Replacement carrier"}
                                    value=""
                                  />
                                  <TextField
                                    name="tracking"
                                    label={zh ? "补发运单号" : "Replacement tracking"}
                                    value=""
                                  />
                                </>
                              )}
                              <div className="col-span-full">
                                <Checkbox
                                  name="restock"
                                  defaultChecked={r.restock_items}
                                  label={zh ? "收货验真后自动补回库存" : "Restock items on receipt"}
                                />
                              </div>
                            </ActionForm>
                          </div>
                        )}
                      </ActionDialog>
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
