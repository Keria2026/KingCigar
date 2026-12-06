import { formatMinorAmount } from "@repo/ui";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { type ReactElement, useState } from "react";
import { AdminSelect } from "../../components/ui/admin-select";
import { Card } from "../../components/ui/card";
import { Input } from "../../components/ui/input";
import { adminApiClient } from "../../lib/api";
import { PACKING_PREF_LABELS, statusLabel } from "../../lib/badges";
import { ADMIN_LABELS } from "../../lib/i18n";
import { useAdminLang } from "../layout/admin-shell";
import { QueryResult } from "../operations/query-result";
import { ReturnsSection } from "../operations/returns";
import { OrderDetailDialog } from "./order-detail-dialog";

/** Admin Haitao orders console with status counters, phone/tracking search, and fulfillment dialog. */
export function OrdersPage(): ReactElement {
  const { lang } = useAdminLang();
  const copy = ADMIN_LABELS[lang].orders;
  const zh = lang === "zh";
  const [statusFilter, setStatusFilter] = useState("");
  const [queryText, setQueryText] = useState("");
  const [selectedOrderNumber, setSelectedOrderNumber] = useState<string | null>(null);

  const ordersQuery = useQuery({
    queryKey: ["admin-orders", statusFilter, queryText],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const res = await adminApiClient.GET("/v1/admin/orders", {
        params: {
          query: {
            ...(statusFilter ? { status: statusFilter } : {}),
            ...(queryText.trim() ? { q: queryText.trim() } : {}),
            limit: 100,
          },
        },
      });
      if (res.error || !res.data) {
        throw new Error(res.error?.detail ?? "Failed to load orders");
      }
      return res.data;
    },
  });

  const data = ordersQuery.data;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-[#0f2140]">{copy.title}</h1>
      </div>

      <Card>
        <div className="admin-filter-bar mb-4 flex flex-wrap">
          <AdminSelect
            label={zh ? "按订单状态筛选" : "Filter orders by status"}
            hideLabel
            className="w-full sm:w-52"
            value={statusFilter}
            onValueChange={setStatusFilter}
            options={[
              { value: "", label: zh ? "全部状态" : "All statuses" },
              ...(data?.status_counts ?? []).map((row) => ({
                value: row.status,
                label: `${statusLabel(row.status, lang)}（${row.count}）`,
              })),
            ]}
          />

          <Input
            type="search"
            aria-label={zh ? "搜索订单" : "Search orders"}
            value={queryText}
            onChange={(event) => setQueryText(event.target.value)}
            placeholder={copy.searchPlaceholder}
            className="max-w-sm"
          />
        </div>

        {ordersQuery.isPlaceholderData ? (
          <p role="status" className="py-4 text-sm">
            {zh ? "正在筛选…" : "Filtering…"}
          </p>
        ) : (
          <QueryResult
            query={ordersQuery}
            transitionKey={JSON.stringify([statusFilter, queryText])}
          >
            {({ orders }) =>
              orders.length ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#ece8df] text-slate-500">
                        <th className="pb-2">{zh ? "订单号" : "Order"}</th>
                        <th className="hidden pb-2 sm:table-cell">
                          {zh ? "收件人" : "Recipient / Contact"}
                        </th>
                        <th className="hidden pb-2 lg:table-cell">
                          {zh ? "包装方式" : "Packing Mode"}
                        </th>
                        <th className="whitespace-nowrap px-2 pb-2">{zh ? "状态" : "Status"}</th>
                        <th className="hidden pb-2 lg:table-cell">{zh ? "运单号" : "Tracking"}</th>
                        <th className="whitespace-nowrap pb-2 text-right">
                          {zh ? "结算金额" : "Settlement amount"}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#f2efe8]">
                      {orders.map((ord) => (
                        <tr key={ord.id}>
                          <td className="py-3">
                            <button
                              type="button"
                              className="whitespace-nowrap font-semibold underline underline-offset-4"
                              aria-haspopup="dialog"
                              aria-label={`${copy.viewButton} ${ord.order_number}`}
                              onClick={() => setSelectedOrderNumber(ord.order_number)}
                            >
                              {ord.order_number}
                            </button>
                            <p className="mt-1 text-slate-600 sm:hidden">{ord.customer_name}</p>
                          </td>
                          <td className="hidden py-3 sm:table-cell">
                            <p className="font-semibold text-[#0f2140]">{ord.customer_name}</p>
                            <p className="text-[11px] text-slate-500">
                              {ord.customer_phone} · {ord.shipping_city}
                            </p>
                          </td>
                          <td className="hidden py-3 text-[11px] lg:table-cell">
                            {PACKING_PREF_LABELS[ord.shipping_preference] ??
                              ord.shipping_preference}
                          </td>
                          <td className="whitespace-nowrap px-2 py-3">
                            {statusLabel(ord.status, lang)}
                          </td>
                          <td className="hidden py-3 font-mono text-[11px] lg:table-cell">
                            {ord.tracking_number || "—"}
                          </td>
                          <td className="whitespace-nowrap py-3 text-right font-semibold text-[#0f2140] tabular-nums">
                            {formatMinorAmount(ord.settlement_cny_minor, "CNY", lang)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="py-5 text-sm text-slate-600">
                  {zh ? "没有匹配的订单。" : "No matching orders."}
                </p>
              )
            }
          </QueryResult>
        )}
      </Card>

      <OrderDetailDialog
        orderNumber={selectedOrderNumber}
        onClose={() => setSelectedOrderNumber(null)}
      />
      <ReturnsSection />
    </div>
  );
}
