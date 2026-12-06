import { useQuery } from "@tanstack/react-query";
import { type ReactElement, useState } from "react";
import { AdminSelect } from "../../components/ui/admin-select";
import { Card } from "../../components/ui/card";
import { adminApiClient } from "../../lib/api";
import { ADMIN_LABELS } from "../../lib/i18n";
import { useAdminLang } from "../layout/admin-shell";
import { QueryResult } from "../operations/query-result";

/** Immutable operator audit log viewer with entity type filters. */
export function AuditPage(): ReactElement {
  const { lang } = useAdminLang();
  const copy = ADMIN_LABELS[lang].audit;
  const zh = lang === "zh";
  const [entityType, setEntityType] = useState("");

  const logsQuery = useQuery({
    queryKey: ["admin-audit-logs", entityType],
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
        throw new Error(res.error?.detail ?? "Failed to load audit logs");
      }
      return res.data.logs;
    },
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-[#0f2140]">
            <span>{copy.title}</span>
          </h1>
        </div>
      </div>

      <Card>
        <div className="admin-filter-bar mb-4">
          <AdminSelect
            label={zh ? "按操作对象筛选" : "Filter by resource"}
            hideLabel
            className="w-full sm:w-52"
            value={entityType}
            onValueChange={setEntityType}
            options={[
              { value: "", label: zh ? "全部对象" : "All entities" },
              { value: "sku", label: "SKU" },
              { value: "order", label: zh ? "订单" : "Orders" },
              { value: "payment_provider", label: zh ? "支付渠道" : "Payment channels" },
              { value: "media_asset", label: zh ? "媒体" : "Media" },
            ]}
          />
        </div>
        <QueryResult query={logsQuery} transitionKey={entityType}>
          {(logs) =>
            logs.length ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#ece8df] text-slate-500">
                      <th className="pb-2">Time</th>
                      <th className="pb-2">Actor</th>
                      <th className="pb-2">Entity</th>
                      <th className="pb-2">Action</th>
                      <th className="pb-2">Summary</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#f2efe8]">
                    {logs.map((entry) => (
                      <tr key={entry.id}>
                        <td className="py-2.5 font-mono text-[11px] text-slate-500">
                          {new Date(entry.created_at).toLocaleString()}
                        </td>
                        <td className="py-2.5 font-semibold text-[#0f2140]">{entry.actor}</td>
                        <td className="py-2.5">
                          {entry.entity_type} · {entry.entity_id}
                        </td>
                        <td className="py-2.5 font-mono font-semibold text-[#1e3872]">
                          {entry.action}
                        </td>
                        <td className="py-2.5 text-slate-700">{entry.summary}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="py-5 text-sm text-slate-600">
                {zh ? "没有匹配的操作记录。" : "No matching activity."}
              </p>
            )
          }
        </QueryResult>
      </Card>
    </div>
  );
}
