import { GlassTabs } from "@repo/liquid-glass";
import { formatMinorAmount } from "@repo/ui";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { type ReactElement, useEffect, useState } from "react";
import { Badge } from "../../components/ui/badge";
import { Card } from "../../components/ui/card";
import { Input } from "../../components/ui/input";
import { adminApiClient } from "../../lib/api";
import { ORDER_STATUS_BADGES, packingPrefLabel, statusLabel } from "../../lib/badges";
import { ADMIN_LABELS } from "../../lib/i18n";
import { useAdminLang, useAdminSearchTarget } from "../layout/admin-shell";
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
  const copy = ADMIN_LABELS[lang].orders;
  const zh = lang === "zh";
  const [statusFilter, setStatusFilter] = useState("");
  const [queryText, setQueryText] = useState("");
  const [selectedOrderNumber, setSelectedOrderNumber] = useState<string | null>(null);

  useEffect(() => {
    if (target?.layer === "orders") {
      setStatusFilter("");
      setQueryText(target.value);
      setSelectedOrderNumber(target.value);
      clearTarget();
    }
  }, [target, clearTarget]);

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
        <h1 className="text-2xl font-bold text-[#0f2140]">{copy.title}</h1>
        <Input
          type="search"
          aria-label={zh ? "搜索订单" : "Search orders"}
          value={queryText}
          onChange={(event) => setQueryText(event.target.value)}
          placeholder={copy.searchPlaceholder}
          className="w-full sm:w-80"
        />
      </div>

      <Card className="space-y-4">
        <div className="kc-tabs-rail -mx-3 -my-2 px-3 py-2">
          <GlassTabs
            aria-label={zh ? "按订单状态筛选" : "Filter orders by status"}
            size="sm"
            value={statusFilter}
            onValueChange={setStatusFilter}
            highlightClassName="bg-white shadow-xs ring-1 ring-[#dcba83]/85"
            className="w-max min-w-full whitespace-nowrap bg-[#eee9dd]"
            options={statusTabs}
          />
        </div>

        <div className={ordersQuery.isPlaceholderData ? "opacity-60 transition-opacity" : ""}>
          <QueryResult
            query={ordersQuery}
            transitionKey={JSON.stringify([statusFilter, queryText])}
            skeletonRows={6}
            skeletonColumns={6}
          >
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
                        <p className="mt-0.5 text-xs text-slate-600 sm:hidden">
                          {ord.customer_name}
                        </p>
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
                    sortValue: (ord) => ord.settlement_cny_minor,
                    cell: (ord) => (
                      <span className="font-semibold text-[#0f2140]">
                        {formatMinorAmount(ord.settlement_cny_minor, "CNY", lang)}
                      </span>
                    ),
                  },
                ]}
              />
            )}
          </QueryResult>
        </div>
      </Card>

      <OrderDetailDialog
        orderNumber={selectedOrderNumber}
        onClose={() => setSelectedOrderNumber(null)}
      />
      <ReturnsSection onInspectOrder={(orderNo) => setSelectedOrderNumber(orderNo)} />
    </div>
  );
}
