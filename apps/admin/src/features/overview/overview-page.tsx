import { formatMinorAmount, VernierGauge } from "@repo/ui";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { type ReactElement, useEffect } from "react";
import { Badge } from "../../components/ui/badge";
import { PageGuideButton } from "../../components/ui/page-guide";
import { adminApiClient } from "../../lib/api";
import { ORDER_STATUS_BADGES, statusLabel } from "../../lib/badges";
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
      void queryClient.invalidateQueries({ queryKey: ["admin-skus"] });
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
    <section className="space-y-8">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold text-[#0f2140]">{copy.title}</h1>
        <PageGuideButton page="overview" />
      </div>
      <QueryResult query={overviewQuery}>
        {({ stats, inventory, recent_orders }) => (
          <div className="space-y-6">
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
            {(() => {
              const activeSkus = Math.max(1, stats.active_skus);
              const healthySkus = Math.max(0, stats.active_skus - stats.low_stock_skus);
              const healthyPct = Math.min(100, Math.round((healthySkus * 100) / activeSkus));
              return (
                <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-stone-200 bg-white px-5 py-3.5">
                  <div>
                    <p className="text-xs font-semibold text-[#0f2140]">
                      {zh ? "在售 SKU 库存健康度" : "Active SKU stock health"}
                    </p>
                    <p className="text-xs text-slate-600 tabular-nums">
                      {zh
                        ? `库存充足 ${healthySkus} / 共 ${stats.active_skus} 个在售 SKU`
                        : `${healthySkus} healthy of ${stats.active_skus} active SKUs`}
                    </p>
                  </div>
                  <VernierGauge
                    value={healthySkus}
                    min={0}
                    max={activeSkus}
                    totalTicks={30}
                    tone={stats.low_stock_skus > 0 ? "gold" : "olive"}
                    label={zh ? "在售 SKU 库存健康度" : "Active SKU stock health"}
                    readout={`${healthyPct}% (${healthySkus}/${stats.active_skus})`}
                    className="w-full sm:w-80"
                  />
                </div>
              );
            })()}
            <div className="space-y-8">
              <section className="min-w-0 space-y-3.5">
                <header className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex h-8 items-center gap-2.5">
                    <h2 className="text-lg leading-none font-semibold text-[#0f2140]">
                      {copy.recentOrdersHeading}
                    </h2>
                    <span className="inline-flex h-5 items-center rounded-full bg-[#efeae0] px-2.5 text-xs leading-none font-semibold text-[#6a4c28] tabular-nums">
                      {recent_orders.slice(0, 8).length}
                    </span>
                  </div>
                  <Link
                    to="/orders"
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#dfd8ca] bg-white px-3 text-xs leading-none font-semibold text-[#1e3872] shadow-2xs transition hover:border-[#0f2140]/35 hover:bg-[#faf8f4] hover:text-[#0f2140]"
                  >
                    <span>{zh ? "查看全部订单" : "View all orders"}</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </header>
                <WorkspaceTable
                  rows={recent_orders.slice(0, 8)}
                  rowKey={(row) => row.id}
                  columns={[
                    {
                      label: zh ? "订单号" : "Order",
                      sortValue: (row) => row.order_number,
                      cell: (row) => (
                        <span className="whitespace-nowrap font-mono font-semibold text-[#0f2140]">
                          {row.order_number}
                        </span>
                      ),
                    },
                    {
                      label: zh ? "收件人" : "Recipient",
                      cell: (row) => (
                        <div className="min-w-0">
                          <span className="font-medium text-[#0f2140]">{row.customer_name}</span>
                          {row.customer_email ? (
                            <span className="ml-2 text-xs text-slate-500">
                              {row.customer_email}
                            </span>
                          ) : null}
                        </div>
                      ),
                    },
                    {
                      label: zh ? "状态" : "Status",
                      cell: (row) => (
                        <Badge
                          className={
                            ORDER_STATUS_BADGES[row.status] ??
                            "border-stone-200 bg-stone-50 text-slate-700"
                          }
                        >
                          {statusLabel(row.status, lang)}
                        </Badge>
                      ),
                    },
                    {
                      label: zh ? "下单时间" : "Created",
                      sortValue: (row) => row.created_at,
                      cell: (row) => (
                        <span className="whitespace-nowrap font-mono text-xs text-slate-600 tabular-nums">
                          {new Date(row.created_at).toLocaleString(zh ? "zh-CN" : "en-US")}
                        </span>
                      ),
                    },
                    {
                      label: zh ? "结算金额" : "Settlement",
                      align: "right",
                      sortValue: (row) => row.settlement_cny_minor,
                      cell: (row) => (
                        <span className="whitespace-nowrap font-mono font-semibold text-[#0f2140] tabular-nums">
                          {formatMinorAmount(row.settlement_cny_minor, "CNY", lang)}
                        </span>
                      ),
                    },
                  ]}
                />
              </section>

              <section className="min-w-0 space-y-3.5">
                {(() => {
                  const lowStockRows = inventory
                    .filter(
                      (row) => row.is_active && row.available_stock <= row.low_stock_threshold,
                    )
                    .slice(0, 8);
                  return (
                    <>
                      <header className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex h-8 items-center gap-2.5">
                          <h2 className="text-lg leading-none font-semibold text-[#0f2140]">
                            {copy.lowStockHeading}
                          </h2>
                          <span
                            className={`inline-flex h-5 items-center rounded-full px-2.5 text-xs leading-none font-semibold tabular-nums ${
                              lowStockRows.length > 0
                                ? "bg-rose-50 text-[#ab0000]"
                                : "bg-emerald-50 text-emerald-800"
                            }`}
                          >
                            {lowStockRows.length}
                          </span>
                        </div>
                        <Link
                          to="/catalog"
                          search={{ view: "skus", stock: "low" }}
                          className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#dfd8ca] bg-white px-3 text-xs leading-none font-semibold text-[#1e3872] shadow-2xs transition hover:border-[#0f2140]/35 hover:bg-[#faf8f4] hover:text-[#0f2140]"
                        >
                          <span>{zh ? "管理库存" : "Manage stock"}</span>
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </Link>
                      </header>
                      <WorkspaceTable
                        rows={lowStockRows}
                        rowKey={(row) => row.sku_id}
                        emptyTitle={zh ? "当前无低库存预警" : "No low-stock alerts"}
                        emptyDescription={
                          zh
                            ? "所有在售 SKU 均高于安全库存阈值。"
                            : "All active SKUs are above their safety thresholds."
                        }
                        columns={[
                          {
                            label: "SKU",
                            sortValue: (row) => row.sku_code,
                            cell: (row) => (
                              <span className="whitespace-nowrap font-mono font-semibold text-[#0f2140]">
                                {row.sku_code}
                              </span>
                            ),
                          },
                          {
                            label: zh ? "商品" : "Product",
                            sortValue: (row) => row.product_title,
                            cell: (row) => (
                              <span className="font-medium text-[#0f2140]">
                                {row.product_title}
                              </span>
                            ),
                          },
                          {
                            label: zh ? "包装规格" : "Packaging",
                            cell: (row) => (
                              <span className="whitespace-nowrap text-slate-600">
                                {row.packaging_label}
                              </span>
                            ),
                          },
                          {
                            label: zh ? "预警阈值" : "Alert threshold",
                            align: "right",
                            sortValue: (row) => row.low_stock_threshold,
                            cell: (row) => (
                              <span className="font-mono text-slate-500 tabular-nums">
                                {row.low_stock_threshold}
                              </span>
                            ),
                          },
                          {
                            label: zh ? "可售" : "Stock",
                            align: "right",
                            sortValue: (row) => row.available_stock,
                            cell: (row) => (
                              <span className="font-mono font-bold text-[#ab0000] tabular-nums">
                                {row.available_stock}
                              </span>
                            ),
                          },
                        ]}
                      />
                    </>
                  );
                })()}
              </section>
            </div>
          </div>
        )}
      </QueryResult>
    </section>
  );
}
