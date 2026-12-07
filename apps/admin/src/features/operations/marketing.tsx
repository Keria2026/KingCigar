import type { components } from "@repo/api-client";
import { formatMinorAmount } from "@repo/ui";
import { useQuery } from "@tanstack/react-query";
import { ExternalLink, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { ActionDialog } from "../../components/ui/admin-dialog";
import { Badge } from "../../components/ui/badge";
import { PageGuideButton } from "../../components/ui/page-guide";
import { adminApiClient, STOREFRONT_BASE_URL } from "../../lib/api";
import { statusLabel } from "../../lib/badges";
import { formatMinorToMajorInput, parseMajorToMinor } from "../../lib/money-input";
import { useAdminLang } from "../layout/admin-shell";
import {
  ActionForm,
  formText,
  NumberField,
  requireSuccess,
  SelectField,
  TextField,
} from "./action-form";
import { QueryResult } from "./query-result";
import { WorkspaceTable } from "./table";

const discountTypes = ["percentage_bps", "fixed_chf_cents", "free_shipping"] as const;
const campaignStatuses = ["active", "paused", "completed"] as const;

export function MarketingPage() {
  const { lang } = useAdminLang();
  const zh = lang === "zh";

  const coupons = useQuery({
    queryKey: ["operations", "discounts"],
    queryFn: async () => {
      const result = await adminApiClient.GET("/v1/admin/discounts");
      requireSuccess(result);
      return result.data?.discounts ?? [];
    },
  });
  const campaigns = useQuery({
    queryKey: ["operations", "campaigns"],
    queryFn: async () => {
      const result = await adminApiClient.GET("/v1/admin/campaigns");
      requireSuccess(result);
      return result.data?.campaigns ?? [];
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

  return (
    <section className="space-y-7">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold text-[#0f2140]">
          {zh ? "营销与折扣" : "Marketing & Discounts"}
        </h1>
        <PageGuideButton page="marketing" />
      </div>

      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-[#0f2140]">
            {zh ? "优惠码" : "Discount codes"}
          </h2>
          <ActionDialog
            title={zh ? "新增优惠码" : "New discount code"}
            label={
              <>
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>{zh ? "新增优惠码" : "New code"}</span>
              </>
            }
            variant="primary"
            buttonSize="md"
          >
            {(close) => <DiscountEditor onSaved={close} refresh={coupons.refetch} />}
          </ActionDialog>
        </div>

        <QueryResult query={coupons} skeletonRows={4} skeletonColumns={4}>
          {(rows) => (
            <WorkspaceTable
              rows={rows}
              rowKey={(r) => r.id}
              columns={[
                {
                  label: zh ? "优惠码" : "Code",
                  sortValue: (r) => r.code,
                  cell: (r) => (
                    <div>
                      <strong className="font-mono text-[#0f2140]">{r.code}</strong>
                      <div className="text-xs text-slate-600">{r.title}</div>
                    </div>
                  ),
                },
                {
                  label: zh ? "状态" : "Status",
                  sortValue: (r) => r.status,
                  cell: (r) => (
                    <Badge
                      className={
                        r.status === "active"
                          ? "border-emerald-300 bg-emerald-50 text-emerald-900"
                          : "border-slate-300 bg-slate-100 text-slate-600"
                      }
                    >
                      {statusLabel(r.status, lang)}
                    </Badge>
                  ),
                },
                {
                  label: zh ? "已使用次数" : "Uses",
                  align: "right",
                  sortValue: (r) => r.used_count,
                  cell: (r) => <span className="font-semibold">{r.used_count}</span>,
                },
                {
                  label: zh ? "管理" : "Manage",
                  align: "right",
                  cell: (r) => (
                    <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                      <ActionDialog
                        title={`${zh ? "编辑优惠码" : "Edit discount"} · ${r.title}`}
                        label={zh ? "编辑" : "Edit"}
                      >
                        {(close) => (
                          <DiscountEditor onSaved={close} current={r} refresh={coupons.refetch} />
                        )}
                      </ActionDialog>
                      <ActionDialog
                        title={`${zh ? "删除优惠码" : "Delete discount"} · ${r.code}`}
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
                            label={zh ? "确认删除优惠码" : "Confirm delete"}
                            submitVariant="danger"
                            successMessage={zh ? "优惠码已删除" : "Discount deleted"}
                            refresh={coupons.refetch}
                            action={async () => {
                              requireSuccess(
                                await adminApiClient.DELETE("/v1/admin/discounts/{id}", {
                                  params: { path: { id: r.id } },
                                }),
                              );
                            }}
                          >
                            <p className="col-span-full text-sm text-slate-700">
                              {zh
                                ? `确定删除优惠码「${r.code}（${r.title}）」吗？删除后前台结账将立即失效，已成交历史订单金额不受影响。`
                                : `Delete promo code "${r.code} (${r.title})"? It will immediately stop working at checkout without affecting past orders.`}
                            </p>
                          </ActionForm>
                        )}
                      </ActionDialog>
                    </div>
                  ),
                },
              ]}
            />
          )}
        </QueryResult>
      </div>

      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-[#0f2140]">{zh ? "营销活动" : "Campaigns"}</h2>
          <ActionDialog
            title={zh ? "新增营销活动" : "New campaign"}
            label={
              <>
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>{zh ? "新增营销活动" : "New campaign"}</span>
              </>
            }
            variant="primary"
            buttonSize="md"
          >
            {(close) => (
              <CampaignEditor
                onSaved={close}
                channels={channels.data?.map((c) => c.code) ?? ["online_store"]}
                refresh={campaigns.refetch}
              />
            )}
          </ActionDialog>
        </div>

        <QueryResult query={campaigns} skeletonRows={4} skeletonColumns={7}>
          {(rows) => (
            <WorkspaceTable
              rows={rows}
              rowKey={(r) => r.id}
              columns={[
                {
                  label: zh ? "活动名称" : "Campaign",
                  sortValue: (r) => r.name,
                  cell: (r) => <span className="font-semibold text-[#0f2140]">{r.name}</span>,
                },
                {
                  label: zh ? "渠道" : "Channel",
                  cell: (r) => <span className="font-mono text-xs">{r.channel_code}</span>,
                },
                {
                  label: zh ? "优惠码" : "Code",
                  cell: (r) => <span className="font-mono text-xs">{r.discount_code || "—"}</span>,
                },
                {
                  label: zh ? "状态" : "Status",
                  sortValue: (r) => r.status,
                  cell: (r) => (
                    <Badge className="border-stone-200 bg-stone-50 text-slate-700">
                      {statusLabel(r.status, lang)}
                    </Badge>
                  ),
                },
                {
                  label: zh ? "已付订单" : "Paid orders",
                  align: "right",
                  sortValue: (r) => r.attributed_orders,
                  cell: (r) => r.attributed_orders,
                },
                {
                  label: zh ? "归因销售额 (CNY)" : "Revenue (CNY)",
                  align: "right",
                  sortValue: (r) => r.attributed_revenue_cny_minor,
                  cell: (r) => (
                    <span className="font-semibold">
                      {formatMinorAmount(r.attributed_revenue_cny_minor, "CNY", lang)}
                    </span>
                  ),
                },
                {
                  label: zh ? "推广入口" : "Landing",
                  cell: (r) =>
                    r.utm_campaign ? (
                      <a
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#1e3872] hover:text-[#7c6131] hover:underline"
                        target="_blank"
                        rel="noreferrer"
                        href={`${STOREFRONT_BASE_URL}/${lang}?utm_campaign=${encodeURIComponent(r.utm_campaign)}`}
                      >
                        <span>{zh ? "打开链接" : "Open link"}</span>
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </a>
                    ) : (
                      "—"
                    ),
                },
                {
                  label: zh ? "管理" : "Manage",
                  align: "right",
                  cell: (r) => (
                    <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                      <ActionDialog
                        title={`${zh ? "编辑活动" : "Edit campaign"} · ${r.name}`}
                        label={zh ? "编辑" : "Edit"}
                      >
                        {(close) => (
                          <CampaignEditor
                            onSaved={close}
                            current={r}
                            channels={channels.data?.map((c) => c.code) ?? [r.channel_code]}
                            refresh={campaigns.refetch}
                          />
                        )}
                      </ActionDialog>
                      <ActionDialog
                        title={`${zh ? "删除营销活动" : "Delete campaign"} · ${r.name}`}
                        label={
                          <>
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{zh ? "删除" : "Delete"}</span>
                          </>
                        }
                        variant="danger"
                        disabled={r.attributed_orders > 0}
                        buttonTitle={
                          r.attributed_orders > 0
                            ? zh
                              ? "该活动已有归因成交订单不可删除，请编辑改为暂停或已结束"
                              : "Campaigns with attributed orders cannot be deleted; pause or complete instead"
                            : undefined
                        }
                      >
                        {(close) => (
                          <ActionForm
                            onSuccess={close}
                            label={zh ? "确认删除活动" : "Confirm delete"}
                            submitVariant="danger"
                            successMessage={zh ? "营销活动已删除" : "Campaign deleted"}
                            refresh={campaigns.refetch}
                            action={async () => {
                              requireSuccess(
                                await adminApiClient.DELETE("/v1/admin/campaigns/{id}", {
                                  params: { path: { id: r.id } },
                                }),
                              );
                            }}
                          >
                            <p className="col-span-full text-sm text-slate-700">
                              {zh
                                ? `确定删除营销活动「${r.name}」吗？仅允许删除尚无归因订单的活动，此操作不可撤销。`
                                : `Delete marketing campaign "${r.name}"? Only campaigns without attributed orders can be deleted.`}
                            </p>
                          </ActionForm>
                        )}
                      </ActionDialog>
                    </div>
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

function DiscountEditor({
  current,
  refresh,
  onSaved,
}: {
  current?: components["schemas"]["DiscountItem"];
  refresh: () => unknown;
  onSaved: () => void;
}) {
  const { lang } = useAdminLang();
  const zh = lang === "zh";
  const [discountType, setDiscountType] = useState<(typeof discountTypes)[number]>(
    discountTypes.find((type) => type === current?.discount_type) ?? discountTypes[0],
  );
  return (
    <ActionForm
      onSuccess={onSaved}
      refresh={refresh}
      action={async (form) => {
        const value =
          discountType === "free_shipping" ? 0 : parseMajorToMinor(formText(form, "value"));
        const threshold = parseMajorToMinor(formText(form, "threshold"));
        if (value === null || threshold === null)
          throw new Error(
            zh
              ? "请输入有效的金额或百分比，最多保留两位小数。"
              : "Enter a valid amount or percentage (up to 2 decimal places).",
          );
        const body = {
          code: formText(form, "code"),
          title: formText(form, "title"),
          discount_type: discountType,
          value_int: value,
          min_order_chf_cents: threshold,
          max_uses: Number(form.get("limit")),
          is_automatic: current?.is_automatic ?? false,
          status: form.get("status") === "disabled" ? ("disabled" as const) : ("active" as const),
        };
        requireSuccess(
          current
            ? await adminApiClient.PATCH("/v1/admin/discounts/{id}", {
                params: { path: { id: current.id } },
                body,
              })
            : await adminApiClient.POST("/v1/admin/discounts", { body }),
        );
      }}
    >
      <TextField name="code" label={zh ? "优惠码" : "Code"} value={current?.code ?? ""} required />
      <TextField name="title" label={zh ? "名称" : "Title"} value={current?.title ?? ""} required />
      <SelectField
        name="type"
        label={zh ? "优惠类型" : "Discount type"}
        items={discountTypes}
        value={discountType}
        onChange={setDiscountType}
      />
      {discountType !== "free_shipping" && (
        <label key={discountType} className="admin-result">
          <span className="font-medium text-[#0f2140]">
            {discountType === "percentage_bps"
              ? zh
                ? "减免比例（%）"
                : "Percentage (%)"
              : zh
                ? "减免金额（人民币 ¥）"
                : "Fixed discount (CNY ¥)"}
          </span>
          <input
            className="ops-input tabular-nums"
            name="value"
            type="number"
            min={0}
            max={discountType === "percentage_bps" ? 100 : undefined}
            step="0.01"
            required
            defaultValue={formatMinorToMajorInput(
              discountType === current?.discount_type ? current.value_int : 0,
            )}
          />
        </label>
      )}
      <label>
        <span className="font-medium text-[#0f2140]">
          {zh ? "最低消费门槛（人民币 ¥）" : "Minimum order (CNY ¥)"}
        </span>
        <input
          className="ops-input tabular-nums"
          name="threshold"
          type="number"
          min={0}
          step="0.01"
          required
          defaultValue={formatMinorToMajorInput(current?.min_order_chf_cents ?? 0)}
        />
      </label>
      <NumberField
        name="limit"
        label={zh ? "次数上限（0 为不限）" : "Max uses (0 = unlimited)"}
        value={current?.max_uses ?? 0}
      />
      <SelectField
        name="status"
        label={zh ? "状态" : "Status"}
        items={["active", "disabled"]}
        value={current?.status ?? "active"}
      />
    </ActionForm>
  );
}

function CampaignEditor({
  current,
  channels,
  refresh,
  onSaved,
}: {
  current?: components["schemas"]["CampaignItem"];
  channels: string[];
  refresh: () => unknown;
  onSaved: () => void;
}) {
  const { lang } = useAdminLang();
  const zh = lang === "zh";

  return (
    <ActionForm
      onSuccess={onSaved}
      refresh={refresh}
      action={async (form) => {
        const status = campaignStatuses.find((item) => item === form.get("status"));
        if (!status) throw new Error(zh ? "请选择活动状态。" : "Select a campaign status.");
        const budgetCents = parseMajorToMinor(formText(form, "budget"));
        if (budgetCents === null) {
          throw new Error(
            zh
              ? "请输入有效的人民币预算金额（如 5000.00）。"
              : "Enter a valid CNY budget (e.g. 5000.00).",
          );
        }
        const body = {
          name: formText(form, "name"),
          channel_code: formText(form, "channel"),
          discount_code: formText(form, "code"),
          utm_campaign: formText(form, "utm"),
          banner_title: formText(form, "banner"),
          budget_chf_cents: budgetCents,
          status,
        };
        requireSuccess(
          current
            ? await adminApiClient.PATCH("/v1/admin/campaigns/{id}", {
                params: { path: { id: current.id } },
                body,
              })
            : await adminApiClient.POST("/v1/admin/campaigns", { body }),
        );
      }}
    >
      <TextField
        name="name"
        label={zh ? "活动名称" : "Campaign name"}
        value={current?.name ?? ""}
        required
      />
      <SelectField
        name="channel"
        label={zh ? "销售渠道" : "Channel"}
        items={channels}
        value={current?.channel_code ?? "online_store"}
      />
      <TextField
        name="code"
        label={zh ? "关联优惠码" : "Discount code"}
        value={current?.discount_code ?? ""}
      />
      <TextField name="utm" label="UTM Campaign" value={current?.utm_campaign ?? ""} />
      <TextField
        name="banner"
        label={zh ? "活动文案" : "Banner copy"}
        value={current?.banner_title ?? ""}
      />
      <label>
        <span className="font-medium text-[#0f2140]">
          {zh ? "活动预算（人民币 ¥）" : "Budget (CNY ¥)"}
        </span>
        <input
          className="ops-input tabular-nums"
          name="budget"
          type="number"
          min={0}
          step="0.01"
          required
          defaultValue={formatMinorToMajorInput(current?.budget_chf_cents ?? 0)}
        />
      </label>
      <SelectField
        name="status"
        label={zh ? "状态" : "Status"}
        items={campaignStatuses}
        value={current?.status ?? "active"}
      />
    </ActionForm>
  );
}
