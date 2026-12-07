import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { type ReactElement, useState } from "react";
import { AdminSelect } from "../../components/ui/admin-select";
import { Badge } from "../../components/ui/badge";
import { Card } from "../../components/ui/card";
import { Input } from "../../components/ui/input";
import { PageGuideButton } from "../../components/ui/page-guide";
import { adminApiClient } from "../../lib/api";
import { ADMIN_LABELS } from "../../lib/i18n";
import { useAdminLang } from "../layout/admin-shell";
import { QueryResult } from "../operations/query-result";
import { WorkspaceTable } from "../operations/table";

const ENTITY_LABELS: Record<string, { zh: string; en: string }> = {
  sku: { zh: "SKU 规格", en: "SKU" },
  order: { zh: "海淘订单", en: "Order" },
  payment_provider: { zh: "支付渠道", en: "Payment" },
  media_asset: { zh: "媒体素材", en: "Media" },
  role: { zh: "角色权限", en: "Role" },
  admin_user: { zh: "管理员账号", en: "Admin staff" },
  product: { zh: "商品", en: "Product" },
  collection: { zh: "商品系列", en: "Collection" },
  customer: { zh: "客户", en: "Customer" },
  discount: { zh: "优惠码", en: "Discount" },
  campaign: { zh: "营销活动", en: "Campaign" },
  agent: { zh: "代理", en: "Partner" },
};

function entityLabel(code: string, lang: "zh" | "en"): string {
  const entry = ENTITY_LABELS[code];
  return entry ? entry[lang] : code;
}

/** Immutable operator audit log viewer with bilingual headers, entity filter, and keyword search. */
export function AuditPage(): ReactElement {
  const { lang } = useAdminLang();
  const copy = ADMIN_LABELS[lang].audit;
  const zh = lang === "zh";
  const [entityType, setEntityType] = useState("");
  const [keyword, setKeyword] = useState("");

  const logsQuery = useQuery({
    queryKey: ["admin-audit-logs", entityType],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const res = await adminApiClient.GET("/v1/admin/audit-logs", {
        params: {
          query: {
            ...(entityType ? { entity_type: entityType } : {}),
            limit: 100,
          },
        },
      });
      if (res.error || !res.data) {
        throw new Error(
          res.error?.detail ?? (zh ? "操作日志加载失败" : "Failed to load audit logs"),
        );
      }
      return res.data.logs;
    },
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-bold text-[#0f2140]">{copy.title}</h1>
          <PageGuideButton page="audit" />
        </div>
      </div>

      <Card className="space-y-4">
        <div className="admin-filter-bar flex flex-wrap items-center gap-3">
          <AdminSelect
            label={zh ? "按操作对象筛选" : "Filter by resource"}
            hideLabel
            className="w-full sm:w-52"
            value={entityType}
            onValueChange={setEntityType}
            options={[
              { value: "", label: zh ? "全部操作对象" : "All entities" },
              { value: "order", label: zh ? "订单" : "Orders" },
              { value: "product", label: zh ? "商品" : "Products" },
              { value: "collection", label: zh ? "商品系列" : "Collections" },
              { value: "sku", label: zh ? "SKU 规格" : "SKU" },
              { value: "customer", label: zh ? "客户" : "Customers" },
              { value: "discount", label: zh ? "优惠码" : "Discounts" },
              { value: "campaign", label: zh ? "营销活动" : "Campaigns" },
              { value: "agent", label: zh ? "代理" : "Partners" },
              { value: "payment_provider", label: zh ? "支付渠道" : "Payment channels" },
              { value: "admin_user", label: zh ? "管理员账号" : "Admin staff" },
              { value: "role", label: zh ? "角色权限" : "Roles" },
              { value: "media_asset", label: zh ? "媒体素材" : "Media" },
            ]}
          />
          <Input
            type="search"
            aria-label={zh ? "检索操作人或摘要" : "Search actor or summary"}
            placeholder={zh ? "过滤操作人、动作或摘要…" : "Filter actor, action, or summary…"}
            value={keyword}
            onChange={(event) => setKeyword(event.target.value)}
            className="w-full sm:w-72"
          />
        </div>

        <QueryResult query={logsQuery}>
          {(logs) => {
            const q = keyword.trim().toLowerCase();
            const filtered = q
              ? logs.filter(
                  (entry) =>
                    entry.actor.toLowerCase().includes(q) ||
                    entry.action.toLowerCase().includes(q) ||
                    entry.summary.toLowerCase().includes(q) ||
                    entry.entity_id.toLowerCase().includes(q),
                )
              : logs;

            return (
              <WorkspaceTable
                rows={filtered}
                rowKey={(entry) => entry.id}
                emptyTitle={zh ? "没有匹配的操作记录" : "No matching activity"}
                columns={[
                  {
                    label: zh ? "时间" : "Time",
                    sortValue: (entry) => entry.created_at,
                    cell: (entry) => (
                      <span className="whitespace-nowrap font-mono text-xs text-slate-600 tabular-nums">
                        {new Date(entry.created_at).toLocaleString(zh ? "zh-CN" : "en-US")}
                      </span>
                    ),
                  },
                  {
                    label: zh ? "操作人" : "Actor",
                    sortValue: (entry) => entry.actor,
                    cell: (entry) => (
                      <span className="font-semibold text-[#0f2140]">{entry.actor}</span>
                    ),
                  },
                  {
                    label: zh ? "操作对象" : "Entity",
                    cell: (entry) => (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge className="border-stone-200 bg-stone-50 text-slate-700">
                          {entityLabel(entry.entity_type, lang)}
                        </Badge>
                        <span className="font-mono text-xs text-slate-600">{entry.entity_id}</span>
                      </div>
                    ),
                  },
                  {
                    label: zh ? "动作" : "Action",
                    cell: (entry) => (
                      <span className="font-mono text-xs font-semibold text-[#1e3872]">
                        {entry.action}
                      </span>
                    ),
                  },
                  {
                    label: zh ? "变更摘要" : "Summary",
                    cell: (entry) => <span className="text-slate-700">{entry.summary}</span>,
                  },
                ]}
              />
            );
          }}
        </QueryResult>
      </Card>
    </div>
  );
}
