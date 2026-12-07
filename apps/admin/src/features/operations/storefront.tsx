import { Switch } from "@repo/ui";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { ActionDialog } from "../../components/ui/admin-dialog";
import { Badge } from "../../components/ui/badge";
import { PageGuideButton } from "../../components/ui/page-guide";
import { adminApiClient } from "../../lib/api";
import { useAdminLang } from "../layout/admin-shell";
import {
  ActionForm,
  actionLabel,
  formText,
  requireSuccess,
  SelectField,
  TextField,
} from "./action-form";
import { QueryResult } from "./query-result";
import { StorePages } from "./store-pages";
import { WorkspaceTable } from "./table";

export function StorefrontSettingsPage() {
  const { lang } = useAdminLang();
  const zh = lang === "zh";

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

  const toggleDefs = [
    ["show_quick_strip", zh ? "首页服务亮点栏" : "Quick service strip"],
    ["show_editorial", zh ? "品牌溯源介绍区" : "Editorial provenance"],
    ["show_reviews", zh ? "精选顾客评价区" : "Customer reviews"],
    ["show_journal", zh ? "雪茄志资讯区" : "Cigar journal"],
  ] as const;

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold text-[#0f2140]">
          {zh ? "店铺与销售渠道" : "Storefront & Channels"}
        </h1>
        <PageGuideButton page="storefront" />
      </div>

      <div className="ops-panel space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-[#0f2140]">
              {zh ? "商城外观与首屏配置" : "Storefront Appearance"}
            </h2>
            <p className="text-xs text-slate-600">
              {zh
                ? "实时控制前台主题配色、顶栏公告、主标题及首页展示模块。"
                : "Configure storefront palette, topbar announcements, and visible homepage sections."}
            </p>
          </div>
          {settings.data
            ? (() => {
                const activeTheme = settings.data;
                return (
                  <ActionDialog
                    title={zh ? "编辑商城外观" : "Edit storefront theme"}
                    variant="primary"
                    buttonSize="md"
                  >
                    {(close) => (
                      <ThemeEditorForm
                        theme={activeTheme}
                        toggleDefs={toggleDefs}
                        zh={zh}
                        onSaved={close}
                        refresh={settings.refetch}
                      />
                    )}
                  </ActionDialog>
                );
              })()
            : null}
        </div>

        <QueryResult query={settings} skeletonRows={2} skeletonColumns={4}>
          {(theme) => (
            <dl className="grid gap-3 rounded-xl border border-[#ece8df] bg-[#faf8f4] p-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <dt className="text-xs text-slate-600">{zh ? "当前主题" : "Theme preset"}</dt>
                <dd className="mt-1 font-semibold text-[#0f2140]">
                  {actionLabel(theme.theme_preset, lang)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-600">{zh ? "中文公告" : "ZH announcement"}</dt>
                <dd className="mt-1 truncate font-medium text-[#0f2140]">
                  {theme.topbar_zh || "—"}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-600">{zh ? "强调色" : "Accent hex"}</dt>
                <dd className="mt-1 flex items-center gap-2 font-mono text-xs font-semibold">
                  <span
                    aria-hidden="true"
                    className="inline-block h-4 w-4 rounded-full border border-stone-300"
                    style={{ backgroundColor: theme.accent_gold_hex || "#dcba83" }}
                  />
                  <span>{theme.accent_gold_hex || "#dcba83"}</span>
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-600">{zh ? "已开启模块" : "Active sections"}</dt>
                <dd className="mt-1 flex flex-wrap gap-1">
                  {toggleDefs
                    .filter(([key]) => theme[key])
                    .map(([key, label]) => (
                      <Badge key={key} className="border-[#e2ddd2] bg-white text-[#0f2140]">
                        {label}
                      </Badge>
                    ))}
                </dd>
              </div>
            </dl>
          )}
        </QueryResult>
      </div>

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

function ThemeEditorForm({
  theme,
  toggleDefs,
  zh,
  onSaved,
  refresh,
}: {
  theme: import("@repo/api-client").components["schemas"]["ThemeSettings"];
  toggleDefs: readonly (readonly [
    "show_quick_strip" | "show_editorial" | "show_reviews" | "show_journal",
    string,
  ])[];
  zh: boolean;
  onSaved: () => void;
  refresh: () => unknown;
}) {
  const [flags, setFlags] = useState({
    show_quick_strip: theme.show_quick_strip,
    show_editorial: theme.show_editorial,
    show_reviews: theme.show_reviews,
    show_journal: theme.show_journal,
  });

  return (
    <ActionForm
      onSuccess={onSaved}
      refresh={refresh}
      action={async (form) => {
        const accent = formText(form, "accent");
        if (accent && !/^#[\da-f]{6}$/i.test(accent))
          throw new Error(
            zh ? "请输入六位十六进制颜色（如 #dcba83）。" : "Enter a valid #RRGGBB hex color.",
          );
        requireSuccess(
          await adminApiClient.PUT("/v1/admin/storefront/settings", {
            body: {
              ...theme,
              theme_preset: formText(form, "preset"),
              topbar_zh: formText(form, "topbar_zh"),
              topbar_en: formText(form, "topbar_en"),
              hero_headline_override: formText(form, "headline"),
              accent_gold_hex: accent,
              ...flags,
            },
          }),
        );
      }}
    >
      <SelectField
        name="preset"
        label={zh ? "主题配色" : "Theme preset"}
        items={["classic_navy_gold", "midnight_obsidian", "bordeaux_reserve"]}
        value={theme.theme_preset}
      />
      <TextField
        name="topbar_zh"
        label={zh ? "中文顶栏公告" : "Chinese announcement"}
        value={theme.topbar_zh}
      />
      <TextField
        name="topbar_en"
        label={zh ? "英文顶栏公告" : "English announcement"}
        value={theme.topbar_en}
      />
      <TextField
        name="headline"
        label={zh ? "首页主标题覆盖" : "Hero headline override"}
        value={theme.hero_headline_override}
      />
      <TextField
        name="accent"
        label={zh ? "强调色（#RRGGBB）" : "Accent hex (#RRGGBB)"}
        value={theme.accent_gold_hex}
      />
      <div className="col-span-full grid gap-3 rounded-xl border border-[#ece8df] bg-[#faf8f4] p-4 sm:grid-cols-2">
        {toggleDefs.map(([key, label]) => (
          <Switch
            key={key}
            checked={flags[key]}
            onCheckedChange={(checked) => setFlags((prev) => ({ ...prev, [key]: checked }))}
            label={label}
          />
        ))}
      </div>
    </ActionForm>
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
