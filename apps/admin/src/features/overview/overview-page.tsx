import { formatMinorAmount } from "@repo/ui";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { type ReactElement, useEffect } from "react";
import { adminApiClient } from "../../lib/api";
import { statusLabel } from "../../lib/badges";
import { ADMIN_LABELS } from "../../lib/i18n";
import { useAdminLang } from "../layout/admin-shell";
import { QueryResult } from "../operations/query-result";
import { WorkspaceTable } from "../operations/table";
import { readOrderStream } from "./order-stream";

/** Shows operating metrics, low stock, and recent orders. */
export function OverviewPage(): ReactElement {
  const { lang } = useAdminLang();
  const copy = ADMIN_LABELS[lang].overview;
  const zh = lang === "zh";
  const queryClient = useQueryClient();
  const overviewQuery = useQuery({
    queryKey: ["admin-overview", lang],
    queryFn: async () => {
      const result = await adminApiClient.GET("/v1/admin/overview", {
        params: { query: { locale: lang } },
      });
      if (!result.data)
        throw new Error(result.error?.detail ?? (zh ? "总览加载失败" : "Unable to load overview"));
      return result.data;
    },
  });

  useEffect(() => {
    const controller = new AbortController();
    let retry: ReturnType<typeof setTimeout> | undefined;
    function refreshOrders() {
      void queryClient.invalidateQueries({ queryKey: ["admin-overview"] });
      void queryClient.invalidateQueries({ queryKey: ["admin-orders"] });
      void queryClient.invalidateQueries({ queryKey: ["operations", "inventory"] });
    }
    function connect() {
      function reconnect() {
        if (!controller.signal.aborted) retry = setTimeout(connect, 5000);
      }
      void readOrderStream(controller.signal, refreshOrders, refreshOrders).then(
        reconnect,
        reconnect,
      );
    }
    connect();
    return () => {
      controller.abort();
      clearTimeout(retry);
    };
  }, [queryClient]);

  return (
    <section className="space-y-6">
      <h1 className="text-2xl font-semibold">{copy.title}</h1>
      <QueryResult query={overviewQuery}>
        {({ stats, inventory, recent_orders }) => (
          <>
            <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-stone-200 bg-stone-200 sm:grid-cols-3">
              {[
                {
                  label: copy.kpiRevenue,
                  value: formatMinorAmount(stats.paid_revenue_cny_minor, "CNY", lang),
                },
                { label: copy.kpiOrders, value: stats.total_orders },
                { label: copy.kpiPending, value: stats.pending_orders },
                { label: copy.kpiProducts, value: stats.total_products },
                { label: copy.kpiActiveSkus, value: stats.active_skus },
                { label: copy.kpiLowStock, value: stats.low_stock_skus },
              ].map(({ label, value }) => (
                <div key={label} className="min-w-0 bg-white p-4 sm:p-5">
                  <dt className="text-sm text-slate-600">{label}</dt>
                  <dd className="mt-2 break-words text-lg font-semibold tabular-nums sm:text-2xl">
                    {value}
                  </dd>
                </div>
              ))}
            </dl>
            <div className="grid min-w-0 gap-6 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
              <section className="min-w-0 space-y-3">
                <header className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-lg font-semibold">{copy.recentOrdersHeading}</h2>
                  <Link to="/orders" className="text-sm font-semibold underline underline-offset-4">
                    {zh ? "查看订单" : "View orders"}
                  </Link>
                </header>
                <WorkspaceTable
                  rows={recent_orders.slice(0, 8)}
                  rowKey={(row) => row.id}
                  columns={[
                    { label: zh ? "订单号" : "Order", cell: (row) => row.order_number },
                    { label: zh ? "收件人" : "Recipient", cell: (row) => row.customer_name },
                    { label: zh ? "状态" : "Status", cell: (row) => statusLabel(row.status, lang) },
                    {
                      label: zh ? "结算金额" : "Settlement amount",
                      cell: (row) => (
                        <span className="whitespace-nowrap tabular-nums">
                          {formatMinorAmount(row.settlement_cny_minor, "CNY", lang)}
                        </span>
                      ),
                    },
                  ]}
                />
              </section>
              <section className="min-w-0 space-y-3">
                <header className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-lg font-semibold">{copy.lowStockHeading}</h2>
                  <Link to="/skus" className="text-sm font-semibold underline underline-offset-4">
                    {zh ? "查看库存" : "View stock"}
                  </Link>
                </header>
                <WorkspaceTable
                  rows={inventory
                    .filter(
                      (row) => row.is_active && row.available_stock <= row.low_stock_threshold,
                    )
                    .slice(0, 8)}
                  rowKey={(row) => row.sku_id}
                  columns={[
                    { label: "SKU", cell: (row) => row.sku_code },
                    { label: zh ? "商品" : "Product", cell: (row) => row.product_title },
                    { label: zh ? "可售" : "Available", cell: (row) => row.available_stock },
                  ]}
                />
              </section>
            </div>
          </>
        )}
      </QueryResult>
    </section>
  );
}
