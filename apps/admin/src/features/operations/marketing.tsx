import type { components } from "@repo/api-client";
import { formatMinorAmount } from "@repo/ui";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { ActionDialog } from "../../components/ui/admin-dialog";
import { adminApiClient, STOREFRONT_BASE_URL } from "../../lib/api";
import { statusLabel } from "../../lib/badges";
import { formatMinorToMajorInput, parseMajorToMinor } from "../../lib/money-input";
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
    <section className="space-y-5">
      <h1 className="text-2xl font-semibold">营销与折扣</h1>
      <h2 className="text-lg font-semibold">优惠码</h2>
      <ActionDialog title="新增优惠码" variant="primary">
        {(close) => <DiscountEditor onSaved={close} refresh={coupons.refetch} />}
      </ActionDialog>
      <QueryResult query={coupons}>
        {(rows) => (
          <WorkspaceTable
            rows={rows}
            rowKey={(r) => r.id}
            columns={[
              {
                label: "优惠码",
                cell: (r) => (
                  <>
                    <strong>{r.code}</strong>
                    <div>{r.title}</div>
                  </>
                ),
              },
              { label: "状态", cell: (r) => statusLabel(r.status) },
              { label: "已使用", cell: (r) => r.used_count },
              {
                label: "管理",
                cell: (r) => (
                  <ActionDialog title={`编辑优惠码 · ${r.title}`} label="编辑优惠码">
                    {(close) => (
                      <DiscountEditor onSaved={close} current={r} refresh={coupons.refetch} />
                    )}
                  </ActionDialog>
                ),
              },
            ]}
          />
        )}
      </QueryResult>
      <h2 className="text-lg font-semibold">营销活动</h2>
      <ActionDialog title="新增营销活动" variant="primary">
        {(close) => (
          <CampaignEditor
            onSaved={close}
            channels={channels.data?.map((c) => c.code) ?? ["online_store"]}
            refresh={campaigns.refetch}
          />
        )}
      </ActionDialog>
      <QueryResult query={campaigns}>
        {(rows) => (
          <WorkspaceTable
            rows={rows}
            rowKey={(r) => r.id}
            columns={[
              { label: "活动", cell: (r) => r.name },
              { label: "渠道", cell: (r) => r.channel_code },
              { label: "优惠码", cell: (r) => r.discount_code || "—" },
              { label: "状态", cell: (r) => statusLabel(r.status) },
              { label: "已付订单", cell: (r) => r.attributed_orders },
              {
                label: "归因销售额",
                cell: (r) => formatMinorAmount(r.attributed_revenue_cny_minor, "CNY", "zh"),
              },
              {
                label: "入口",
                cell: (r) =>
                  r.utm_campaign ? (
                    <a
                      className="underline"
                      target="_blank"
                      rel="noreferrer"
                      href={`${STOREFRONT_BASE_URL}/zh?utm_campaign=${encodeURIComponent(r.utm_campaign)}`}
                    >
                      推广链接
                    </a>
                  ) : (
                    "—"
                  ),
              },
              {
                label: "管理",
                cell: (r) => (
                  <ActionDialog title={`编辑活动 · ${r.name}`} label="编辑活动">
                    {(close) => (
                      <CampaignEditor
                        onSaved={close}
                        current={r}
                        channels={channels.data?.map((c) => c.code) ?? [r.channel_code]}
                        refresh={campaigns.refetch}
                      />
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

function DiscountEditor({
  current,
  refresh,
  onSaved,
}: {
  current?: components["schemas"]["DiscountItem"];
  refresh: () => unknown;
  onSaved: () => void;
}) {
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
          throw new Error("请输入有效的金额或百分比，最多保留两位小数。");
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
      <TextField name="code" label="优惠码" value={current?.code ?? ""} required />
      <TextField name="title" label="名称" value={current?.title ?? ""} required />
      <SelectField
        name="type"
        label="优惠类型"
        items={discountTypes}
        value={discountType}
        onChange={setDiscountType}
      />
      {discountType !== "free_shipping" && (
        <label key={discountType} className="admin-result">
          {discountType === "percentage_bps" ? "减免比例（%）" : "减免额（CHF）"}
          <input
            className="ops-input"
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
        最低消费（CHF）
        <input
          className="ops-input"
          name="threshold"
          type="number"
          min={0}
          step="0.01"
          required
          defaultValue={formatMinorToMajorInput(current?.min_order_chf_cents ?? 0)}
        />
      </label>
      <NumberField name="limit" label="次数上限（0 为不限）" value={current?.max_uses ?? 0} />
      <SelectField
        name="status"
        label="状态"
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
  return (
    <ActionForm
      onSuccess={onSaved}
      refresh={refresh}
      action={async (form) => {
        const status = campaignStatuses.find((item) => item === form.get("status"));
        if (!status) throw new Error("请选择活动状态。");
        const body = {
          name: formText(form, "name"),
          channel_code: formText(form, "channel"),
          discount_code: formText(form, "code"),
          utm_campaign: formText(form, "utm"),
          banner_title: formText(form, "banner"),
          budget_chf_cents: Number(form.get("budget")),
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
      <TextField name="name" label="活动名称" value={current?.name ?? ""} required />
      <SelectField
        name="channel"
        label="销售渠道"
        items={channels}
        value={current?.channel_code ?? "online_store"}
      />
      <TextField name="code" label="优惠码" value={current?.discount_code ?? ""} />
      <TextField name="utm" label="UTM Campaign" value={current?.utm_campaign ?? ""} />
      <TextField name="banner" label="活动文案" value={current?.banner_title ?? ""} />
      <NumberField name="budget" label="预算（CHF 分）" value={current?.budget_chf_cents ?? 0} />
      <SelectField
        name="status"
        label="状态"
        items={campaignStatuses}
        value={current?.status ?? "active"}
      />
    </ActionForm>
  );
}
