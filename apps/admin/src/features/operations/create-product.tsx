import { Plus } from "lucide-react";
import { ActionDialog } from "../../components/ui/admin-dialog";
import { AdminSelect } from "../../components/ui/admin-select";
import { adminApiClient } from "../../lib/api";
import { parseMajorToMinor } from "../../lib/money-input";
import { useAdminLang } from "../layout/admin-shell";
import { ActionForm, formText, NumberField, requireSuccess, TextField } from "./action-form";

const ORIGIN_OPTIONS = [
  { value: "CU", labelZh: "古巴 (CU)", labelEn: "Cuba (CU)" },
  { value: "DO", labelZh: "多米尼加 (DO)", labelEn: "Dominican Republic (DO)" },
  { value: "NI", labelZh: "尼加拉瓜 (NI)", labelEn: "Nicaragua (NI)" },
  { value: "HN", labelZh: "洪都拉斯 (HN)", labelEn: "Honduras (HN)" },
  { value: "MX", labelZh: "墨西哥 (MX)", labelEn: "Mexico (MX)" },
  { value: "CH", labelZh: "瑞士 (CH)", labelEn: "Switzerland (CH)" },
  { value: "FR", labelZh: "法国 (FR)", labelEn: "France (FR)" },
] as const;

export function CreateProduct({ refresh }: { refresh: () => unknown }) {
  const { lang } = useAdminLang();
  const zh = lang === "zh";

  return (
    <ActionDialog
      title={zh ? "创建商品草稿" : "Create product draft"}
      label={
        <>
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>{zh ? "新增商品" : "New product"}</span>
        </>
      }
      variant="primary"
      buttonSize="md"
      size="lg"
    >
      {(close) => (
        <ActionForm
          onSuccess={close}
          label={zh ? "创建草稿" : "Create draft"}
          refresh={refresh}
          action={async (form) => {
            const priceCents = parseMajorToMinor(formText(form, "price"));
            if (priceCents === null || priceCents < 100) {
              throw new Error(
                zh
                  ? "请输入有效的默认售价（至少 1.00 元人民币，例如 1500.00）。"
                  : "Enter a valid CNY price (at least 1.00, e.g. 1500.00).",
              );
            }
            const originCode = formText(form, "origin").toUpperCase();
            const originOption = ORIGIN_OPTIONS.find((item) => item.value === originCode);
            requireSuccess(
              await adminApiClient.POST("/v1/admin/products", {
                body: {
                  slug: formText(form, "slug"),
                  brand: formText(form, "brand"),
                  manufacturer: formText(form, "manufacturer"),
                  origin_country: originCode,
                  vitola: formText(form, "vitola"),
                  title_zh: formText(form, "title"),
                  title_en: formText(form, "title_en"),
                  short_description_zh: formText(form, "summary"),
                  description_zh: formText(form, "description"),
                  origin_label_zh: originOption
                    ? originOption.labelZh.replace(/\s*\([A-Z]{2}\)$/, "")
                    : originCode,
                  terroir_label_zh: "",
                  ring_gauge: Number(form.get("ring")),
                  strength_level: Number(form.get("strength")),
                  wrapper_origin: formText(form, "wrapper"),
                  binder_origin: formText(form, "binder"),
                  filler_origin: formText(form, "filler"),
                  smoking_duration: "",
                  aficionado_score: 0,
                  journal_score: 0,
                  primary_image_key: formText(form, "image"),
                  status: "draft",
                  tags: formText(form, "tags")
                    .split(/[,，]/)
                    .map((tag) => tag.trim())
                    .filter(Boolean),
                  is_featured: false,
                  is_new_arrival: false,
                  default_sku_code: formText(form, "sku"),
                  default_price_chf_cents: priceCents,
                  default_stock: Number(form.get("stock")),
                },
              }),
            );
          }}
        >
          <TextField name="title" label={zh ? "中文名称" : "Chinese title"} required />
          <TextField name="title_en" label={zh ? "英文名称" : "English title"} />
          <TextField name="slug" label={zh ? "URL 标识 (slug)" : "URL slug"} required />
          <TextField name="brand" label={zh ? "品牌" : "Brand"} required />
          <TextField name="manufacturer" label={zh ? "制造商" : "Manufacturer"} required />
          <AdminSelect
            name="origin"
            label={zh ? "原产国 / 产区" : "Origin country"}
            defaultValue="CU"
            options={ORIGIN_OPTIONS.map((item) => ({
              value: item.value,
              label: zh ? item.labelZh : item.labelEn,
            }))}
          />
          <TextField name="vitola" label={zh ? "型号 (Vitola)" : "Vitola"} required />
          <TextField name="summary" label={zh ? "商品摘要" : "Summary"} />
          <TextField name="description" label={zh ? "商品详情" : "Description"} />
          <TextField name="tags" label={zh ? "标签（逗号分隔）" : "Tags (comma-separated)"} />
          <NumberField name="ring" label={zh ? "环径 (Ring Gauge)" : "Ring gauge"} value={0} />
          <NumberField name="strength" label={zh ? "浓度（0–5）" : "Strength (0–5)"} value={0} />
          <TextField name="wrapper" label={zh ? "茄衣产地" : "Wrapper"} />
          <TextField name="binder" label={zh ? "茄套产地" : "Binder"} />
          <TextField name="filler" label={zh ? "茄芯产地" : "Filler"} />
          <TextField name="image" label={zh ? "主图对象键" : "Primary image key"} />
          <TextField name="sku" label={zh ? "默认 SKU 编码" : "Default SKU code"} required />
          <label>
            <span className="font-medium text-[#0f2140]">
              {zh ? "默认售价（人民币 ¥）" : "Default price (CNY ¥)"}
            </span>
            <input
              className="ops-input tabular-nums"
              name="price"
              type="number"
              min={1}
              step="0.01"
              defaultValue="1500.00"
              required
            />
          </label>
          <NumberField name="stock" label={zh ? "主仓初始库存" : "Initial stock"} value={0} />
        </ActionForm>
      )}
    </ActionDialog>
  );
}
