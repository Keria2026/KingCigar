import { Switch } from "@repo/ui";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { ActionDialog } from "../../components/ui/admin-dialog";
import { Badge } from "../../components/ui/badge";
import { PageGuideButton } from "../../components/ui/page-guide";
import { adminApiClient } from "../../lib/api";
import { useAdminLang } from "../layout/admin-shell";
import { ActionForm, formText, requireSuccess, TextField } from "./action-form";
import { QueryResult } from "./query-result";
import { StorePages } from "./store-pages";
import { StorefrontVisualEditor } from "./storefront-visual-editor";
import { WorkspaceTable } from "./table";

export function StorefrontSettingsPage() {
  const { lang } = useAdminLang();
  const zh = lang === "zh";

  const channels = useQuery({
    queryKey: ["operations", "channels"],
    queryFn: async () => {
      const result = await adminApiClient.GET("/v1/admin/channels");
      requireSuccess(result);
      return result.data?.channels ?? [];
    },
  });

  return (
    <section className="space-y-8">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold text-[#0f2140]">
          {zh ? "商城装修" : "Storefront editor"}
        </h1>
        <PageGuideButton page="storefront" />
      </div>

      <StorefrontVisualEditor />
      <StorePages />

      <div className="space-y-3">
        <h2 className="text-lg font-semibold text-[#0f2140]">
          {zh ? "销售渠道" : "Sales channels"}
        </h2>
        <QueryResult query={channels} skeletonRows={3} skeletonColumns={4}>
          {(rows) => (
            <WorkspaceTable
              rows={rows}
              rowKey={(r) => r.code}
              columns={[
                {
                  label: zh ? "渠道名称" : "Channel",
                  sortValue: (r) => r.name,
                  cell: (r) => <span className="font-semibold text-[#0f2140]">{r.name}</span>,
                },
                {
                  label: zh ? "类型" : "Type",
                  cell: (r) => <span className="font-mono text-xs">{r.channel_type}</span>,
                },
                {
                  label: zh ? "状态" : "Status",
                  cell: (r) => (
                    <Badge
                      className={
                        r.is_enabled
                          ? "border-emerald-300 bg-emerald-50 text-emerald-900"
                          : "border-slate-300 bg-slate-100 text-slate-600"
                      }
                    >
                      {r.is_enabled ? (zh ? "启用" : "Enabled") : zh ? "已关闭" : "Disabled"}
                    </Badge>
                  ),
                },
                {
                  label: zh ? "管理" : "Manage",
                  align: "right",
                  cell: (r) => (
                    <ActionDialog
                      title={`${zh ? "渠道设置" : "Channel settings"} · ${r.name}`}
                      label={zh ? "渠道设置" : "Configure"}
                    >
                      {(close) => (
                        <ChannelEditorForm
                          channel={r}
                          zh={zh}
                          onSaved={close}
                          refresh={channels.refetch}
                        />
                      )}
                    </ActionDialog>
                  ),
                },
              ]}
            />
          )}
        </QueryResult>
      </div>
    </section>
  );
}

function ChannelEditorForm({
  channel,
  zh,
  onSaved,
  refresh,
}: {
  channel: import("@repo/api-client").components["schemas"]["SalesChannelItem"];
  zh: boolean;
  onSaved: () => void;
  refresh: () => unknown;
}) {
  const [enabled, setEnabled] = useState(channel.is_enabled);
  const [syncStock, setSyncStock] = useState(channel.auto_sync_stock);

  return (
    <ActionForm
      onSuccess={onSaved}
      refresh={refresh}
      action={async (form) => {
        requireSuccess(
          await adminApiClient.PATCH("/v1/admin/channels/{code}", {
            params: { path: { code: channel.code } },
            body: {
              is_enabled: enabled,
              auto_sync_stock: syncStock,
              custom_utm_param: formText(form, "utm"),
            },
          }),
        );
      }}
    >
      <div className="col-span-full flex flex-wrap gap-6">
        <Switch
          checked={enabled}
          onCheckedChange={setEnabled}
          label={zh ? "启用销售渠道" : "Enable channel"}
        />
        <Switch
          checked={syncStock}
          onCheckedChange={setSyncStock}
          label={zh ? "自动同步库存" : "Auto-sync stock"}
        />
      </div>
      <TextField
        name="utm"
        label={zh ? "UTM 归因参数" : "Custom UTM param"}
        value={channel.custom_utm_param}
      />
    </ActionForm>
  );
}
