import { GlassTabs } from "@repo/liquid-glass";
import { Button, formatMinorAmount } from "@repo/ui";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { type ReactElement, useEffect, useState } from "react";
import { ActionDialog } from "../../components/ui/admin-dialog";
import { Badge } from "../../components/ui/badge";
import { FilterSearch, ListPanel } from "../../components/ui/list-panel";
import { PageGuideButton } from "../../components/ui/page-guide";
import { adminApiClient } from "../../lib/api";
import { ORDER_STATUS_BADGES, packingPrefLabel, statusLabel } from "../../lib/badges";
import { ADMIN_LABELS } from "../../lib/i18n";
import { useAdminLang, useAdminSearchTarget } from "../layout/admin-shell";
import { ActionForm, requireSuccess } from "../operations/action-form";
import { PageControls } from "../operations/page-controls";
import { QueryResult } from "../operations/query-result";
import { ReturnsSection } from "../operations/returns";
import { WorkspaceTable } from "../operations/table";
import { OrderDetailDialog } from "./order-detail-dialog";

const QUICK_STATUS_ORDER = [
  "pending_payment",
  "paid",
  "processing",
  "shipped",
  "delivered",
  "cancelled",
  "refunded",
] as const;

/** Admin Haitao orders console with live-count GlassTabs status rail, deep-link search, and unified WorkspaceTable. */
export function OrdersPage(): ReactElement {
  const { lang } = useAdminLang();
  const { target, clearTarget } = useAdminSearchTarget();
  const queryClient = useQueryClient();
  const copy = ADMIN_LABELS[lang].orders;
  const zh = lang === "zh";
  const [offset, setOffset] = useState(0);
  const limit = 50;
  const [statusFilter, setStatusFilter] = useState("");
  const [queryText, setQueryText] = useState("");
  const [selectedOrderNumber, setSelectedOrderNumber] = useState<string | null>(null);

  useEffect(() => {
    if (target?.layer === "orders") {
      setOffset(0);
      setStatusFilter("");
      setQueryText(target.value);
      setSelectedOrderNumber(target.value);
      clearTarget();
    }
  }, [target, clearTarget]);

  const ordersQuery = useQuery({
    queryKey: ["admin-orders", statusFilter, queryText, offset],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const res = await adminApiClient.GET("/v1/admin/orders", {
        params: {
          query: {
            ...(statusFilter ? { status: statusFilter } : {}),
            ...(queryText.trim() ? { q: queryText.trim() } : {}),
            limit,
            offset,
          },
        },
      });
      if (res.error || !res.data) {
        throw new Error(res.error?.detail ?? (zh ? "订单加载失败" : "Failed to load orders"));
      }
      return res.data;
    },
  });

  const data = ordersQuery.data;
  const countMap = new Map((data?.status_counts ?? []).map((row) => [row.status, row.count]));
  const totalCount = (data?.status_counts ?? []).reduce((sum, row) => sum + row.count, 0);

  const statusTabs = [
    {
      value: "",
      label: `${zh ? "全部" : "All"} (${totalCount})`,
    },
    ...QUICK_STATUS_ORDER.map((status) => ({
      value: status,
      label: `${statusLabel(status, lang)} (${countMap.get(status) ?? 0})`,
    })),
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-bold text-[#0f2140]">{copy.title}</h1>
          <PageGuideButton page="orders" />
          {ordersQuery.dataUpdatedAt > 0 && (
            <span className="text-xs tabular-nums text-slate-500">
              {zh ? "上次同步" : "Last synced"} ·{" "}
              {new Date(ordersQuery.dataUpdatedAt).toLocaleTimeString()}
            </span>
          )}
        </div>
      </div>

      <ListPanel
        label={zh ? "订单筛选" : "Order filters"}
        filters={
          <>
            <FilterSearch
              label={zh ? "搜索订单" : "Search orders"}
              value={queryText}
              onChange={(q) => {
                setQueryText(q);
                setOffset(0);
              }}
              placeholder={copy.searchPlaceholder}
            />
            <div className="kc-tabs-rail col-span-full min-w-0 -mx-2 -my-1 px-2 py-1">
              <GlassTabs
                aria-label={zh ? "按订单状态筛选" : "Filter orders by status"}
                size="sm"
                value={statusFilter}
                onValueChange={(status) => {
                  setStatusFilter(status);
                  setOffset(0);
                }}
                highlightClassName="bg-white shadow-xs ring-1 ring-[#dcba83]/85"
                className="w-max min-w-full whitespace-nowrap bg-[#eee9dd]"
                options={statusTabs}
              />
            </div>
          </>
        }
      >
        <PageControls
          label={zh ? "订单分页" : "Order pages"}
          total={data?.matched_count ?? 0}
          offset={offset}
          onChange={setOffset}
          limit={limit}
          busy={ordersQuery.isPlaceholderData}
        />
        <QueryResult query={ordersQuery} skeletonRows={6} skeletonColumns={6}>
          {({ orders }) => (
            <WorkspaceTable
              rows={orders}
              rowKey={(ord) => ord.id}
              emptyTitle={zh ? "没有匹配的订单" : "No matching orders"}
              emptyDescription={
                zh ? "尝试切换状态标签或清空搜索关键字。" : "Switch status tabs or clear search."
              }
              columns={[
                {
                  label: zh ? "订单号" : "Order",
                  sortValue: (ord) => ord.order_number,
                  cell: (ord) => (
                    <div>
                      <button
                        type="button"
                        className="cursor-pointer whitespace-nowrap font-mono font-semibold text-[#0f2140] underline decoration-[#dcba83] underline-offset-4 hover:text-[#1e3872]"
                        aria-haspopup="dialog"
                        aria-label={`${copy.viewButton} ${ord.order_number}`}
                        onClick={() => setSelectedOrderNumber(ord.order_number)}
                      >
                        {ord.order_number}
                      </button>
                      {ord.payment_reported && (
                        <span className="block text-xs font-semibold text-amber-800">
                          {zh ? "到账待核实" : "Verify payment"}
                        </span>
                      )}
                      <p className="mt-0.5 text-xs text-slate-600 sm:hidden">{ord.customer_name}</p>
                    </div>
                  ),
                },
                {
                  label: zh ? "收件人" : "Recipient",
                  sortValue: (ord) => ord.customer_name,
                  cell: (ord) => (
                    <div>
                      <p className="font-semibold text-[#0f2140]">{ord.customer_name}</p>
                      <p className="text-xs text-slate-600">
                        {ord.customer_phone} · {ord.shipping_city}
                      </p>
                    </div>
                  ),
                },
                {
                  label: zh ? "包装方式" : "Packing",
                  cell: (ord) => (
                    <span className="text-xs text-slate-700">
                      {packingPrefLabel(ord.shipping_preference, lang)}
                    </span>
                  ),
                },
                {
                  label: zh ? "状态" : "Status",
                  sortValue: (ord) => ord.status,
                  cell: (ord) => (
                    <Badge
                      className={
                        ORDER_STATUS_BADGES[ord.status] ??
                        "border-stone-200 bg-stone-50 text-slate-700"
                      }
                    >
                      {statusLabel(ord.status, lang)}
                    </Badge>
                  ),
                },
                {
                  label: zh ? "运单号" : "Tracking",
                  cell: (ord) => (
                    <span className="font-mono text-xs text-slate-700">
                      {ord.tracking_number || "—"}
                    </span>
                  ),
                },
                {
                  label: zh ? "结算金额" : "Settlement",
                  align: "right",
                  sortValue: (ord) => ord.settlement_hkd_minor,
                  cell: (ord) => (
                    <span className="font-semibold text-[#0f2140]">
                      {formatMinorAmount(ord.settlement_hkd_minor, "HKD", lang)}
                      {ord.display_currency !== "HKD" && (
                        <span className="block text-xs font-normal text-slate-600">
                          {formatMinorAmount(ord.total_minor, ord.display_currency, lang)}
                        </span>
                      )}
                    </span>
                  ),
                },
                {
                  label: zh ? "操作" : "Actions",
                  align: "right",
                  cell: (ord) => (
                    <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                      <Button
                        variant="secondary"
                        size="sm"
                        aria-haspopup="dialog"
                        onClick={() => setSelectedOrderNumber(ord.order_number)}
                      >
                        {zh ? "处理" : "Manage"}
                      </Button>
                      {ord.status === "cancelled" ? (
                        <ActionDialog
                          title={`${zh ? "删除已取消订单" : "Delete cancelled order"} · ${ord.order_number}`}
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
                              label={zh ? "确认删除作废单" : "Confirm delete"}
                              submitVariant="danger"
                              successMessage={
                                zh ? "已取消作废订单已删除" : "Cancelled order deleted"
                              }
                              refresh={() =>
                                Promise.all([
                                  queryClient.invalidateQueries({ queryKey: ["admin-orders"] }),
                                  queryClient.invalidateQueries({ queryKey: ["admin-overview"] }),
                                ])
                              }
                              action={async () => {
                                requireSuccess(
                                  await adminApiClient.DELETE("/v1/admin/orders/{order_number}", {
                                    params: { path: { order_number: ord.order_number } },
                                  }),
                                );
                              }}
                            >
                              <p className="col-span-full text-sm text-slate-700">
                                {zh
                                  ? `确定永久删除已取消订单「${ord.order_number}」（${ord.customer_name}）吗？仅支持清理未付作废单，此操作不可撤销。`
                                  : `Permanently delete cancelled order "${ord.order_number}" (${ord.customer_name})? This cannot be undone.`}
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
        <PageControls
          label={zh ? "订单底部分页" : "Order pages below"}
          total={data?.matched_count ?? 0}
          offset={offset}
          onChange={(next) => {
            setOffset(next);
            window.scrollTo({ top: 0 });
          }}
          limit={limit}
          busy={ordersQuery.isPlaceholderData}
        />
      </ListPanel>

      <OrderDetailDialog
        orderNumber={selectedOrderNumber}
        onClose={() => setSelectedOrderNumber(null)}
      />
      <ReturnsSection onInspectOrder={(orderNo) => setSelectedOrderNumber(orderNo)} />
    </div>
  );
}
