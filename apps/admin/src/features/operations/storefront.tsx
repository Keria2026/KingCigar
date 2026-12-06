import { useQuery } from "@tanstack/react-query";
import { ActionDialog } from "../../components/ui/admin-dialog";
import { adminApiClient } from "../../lib/api";
import { ActionForm, formText, requireSuccess, SelectField, TextField } from "./action-form";
import { QueryResult } from "./query-result";
import { StorePages } from "./store-pages";
import { WorkspaceTable } from "./table";

export function StorefrontSettingsPage() {
  const settings = useQuery({
    queryKey: ["operations", "theme"],
    queryFn: async () => {
      const result = await adminApiClient.GET("/v1/admin/storefront/settings");
      requireSuccess(result);
      return result.data;
    },
  });
  const channels = useQuery({
    queryKey: ["operations", "channels"],
    queryFn: async () => {
      const result = await adminApiClient.GET("/v1/admin/channels");
      requireSuccess(result);
      return result.data?.channels ?? [];
    },
  });
  const toggles = [
    ["show_quick_strip", "服务亮点"],
    ["show_editorial", "品牌介绍"],
    ["show_reviews", "顾客评价"],
    ["show_journal", "雪茄志"],
  ] as const;
  return (
    <section className="space-y-5">
      <h1 className="text-2xl font-semibold">店铺与销售渠道</h1>
      <div className="ops-panel space-y-4">
        <h2 className="text-lg font-semibold">商城外观</h2>
        <QueryResult query={settings}>
          {(theme) => (
            <ActionDialog title="编辑商城外观">
              {(close) => (
                <ActionForm
                  onSuccess={close}
                  refresh={settings.refetch}
                  action={async (form) => {
                    const accent = formText(form, "accent");
                    if (accent && !/^#[\da-f]{6}$/i.test(accent))
                      throw new Error("请输入六位十六进制颜色。");
                    requireSuccess(
                      await adminApiClient.PUT("/v1/admin/storefront/settings", {
                        body: {
                          ...theme,
                          theme_preset: formText(form, "preset"),
                          topbar_zh: formText(form, "topbar_zh"),
                          topbar_en: formText(form, "topbar_en"),
                          hero_headline_override: formText(form, "headline"),
                          accent_gold_hex: accent,
                          show_quick_strip: form.has("show_quick_strip"),
                          show_editorial: form.has("show_editorial"),
                          show_reviews: form.has("show_reviews"),
                          show_journal: form.has("show_journal"),
                        },
                      }),
                    );
                  }}
                >
                  <SelectField
                    name="preset"
                    label="主题"
                    items={["classic_navy_gold", "midnight_obsidian", "bordeaux_reserve"]}
                    value={theme.theme_preset}
                  />
                  <TextField name="topbar_zh" label="中文公告" value={theme.topbar_zh} />
                  <TextField name="topbar_en" label="英文公告" value={theme.topbar_en} />
                  <TextField
                    name="headline"
                    label="首页主标题"
                    value={theme.hero_headline_override}
                  />
                  <TextField
                    name="accent"
                    label="强调色（#RRGGBB）"
                    value={theme.accent_gold_hex}
                  />
                  {toggles.map(([key, label]) => (
                    <label key={key}>
                      {label}
                      <input
                        type="checkbox"
                        className="admin-switch"
                        name={key}
                        defaultChecked={theme[key]}
                      />
                    </label>
                  ))}
                </ActionForm>
              )}
            </ActionDialog>
          )}
        </QueryResult>
      </div>
      <StorePages />
      <h2 className="text-lg font-semibold">销售渠道</h2>
      <QueryResult query={channels}>
        {(rows) => (
          <WorkspaceTable
            rows={rows}
            rowKey={(r) => r.code}
            columns={[
              { label: "渠道", cell: (r) => r.name },
              { label: "类型", cell: (r) => r.channel_type },
              { label: "状态", cell: (r) => (r.is_enabled ? "启用" : "关闭") },
              {
                label: "管理",
                cell: (r) => (
                  <ActionDialog title={`渠道设置 · ${r.name}`} label="渠道设置">
                    {(close) => (
                      <ActionForm
                        onSuccess={close}
                        refresh={channels.refetch}
                        action={async (form) => {
                          requireSuccess(
                            await adminApiClient.PATCH("/v1/admin/channels/{code}", {
                              params: { path: { code: r.code } },
                              body: {
                                is_enabled: form.has("enabled"),
                                auto_sync_stock: form.has("sync"),
                                custom_utm_param: formText(form, "utm"),
                              },
                            }),
                          );
                        }}
                      >
                        <label>
                          启用渠道
                          <input
                            type="checkbox"
                            className="admin-switch"
                            name="enabled"
                            defaultChecked={r.is_enabled}
                          />
                        </label>
                        <label>
                          自动同步库存
                          <input
                            type="checkbox"
                            className="admin-switch"
                            name="sync"
                            defaultChecked={r.auto_sync_stock}
                          />
                        </label>
                        <TextField name="utm" label="UTM 参数" value={r.custom_utm_param} />
                      </ActionForm>
                    )}
                  </ActionDialog>
                ),
              },
            ]}
          />
        )}
      </QueryResult>
    </section>
  );
}
