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

/** Simplified 2-section cigar creation dialog: essential product fields + default SKU pricing/stock, with optional specs collapsed. */
export function CreateProduct({ refresh }: { refresh: () => unknown }) {
  const { lang } = useAdminLang();
  const zh = lang === "zh";

  return (
    <ActionDialog
      title={zh ? "新增商品（含首个包装规格）" : "New product & default SKU"}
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
          label={zh ? "创建商品草稿" : "Create draft"}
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
            const brand = formText(form, "brand");
            const manufacturer = formText(form, "manufacturer") || brand;
            const originCode = formText(form, "origin").toUpperCase();
            const originOption = ORIGIN_OPTIONS.find((item) => item.value === originCode);
            requireSuccess(
              await adminApiClient.POST("/v1/admin/products", {
                body: {
                  slug: formText(form, "slug"),
                  brand,
                  manufacturer,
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
                  ring_gauge: Number(form.get("ring")) || 0,
                  strength_level: Number(form.get("strength")) || 0,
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
                  default_stock: Number(form.get("stock")) || 0,
                },
              }),
            );
          }}
        >
          <p className="col-span-full text-xs font-bold uppercase tracking-wide text-[#6a4c28]">
            {zh ? "第一步 · 商品基本信息" : "Step 1 · Product Basics"}
          </p>
          <TextField
            name="title"
            label={zh ? "商品中文名称" : "Chinese title"}
            placeholder={zh ? "例如：高希霸 世纪六号" : "e.g. Cohiba Siglo VI"}
            required
          />
          <TextField
            name="slug"
            label={zh ? "页面路径标识 (slug)" : "URL slug"}
            placeholder="cohiba-siglo-vi"
            required
          />
          <TextField name="brand" label={zh ? "品牌" : "Brand"} required />
          <AdminSelect
            name="origin"
            label={zh ? "原产国 / 产区" : "Origin country"}
            defaultValue="CU"
            options={ORIGIN_OPTIONS.map((item) => ({
              value: item.value,
              label: zh ? item.labelZh : item.labelEn,
            }))}
          />
          <TextField
            name="vitola"
            label={zh ? "型号 (Vitola)" : "Vitola"}
            placeholder={zh ? "例如：Robusto / Toro" : "Robusto / Toro"}
            required
          />
          <TextField name="tags" label={zh ? "标签（逗号分隔，选填）" : "Tags (optional)"} />
          <TextField name="summary" label={zh ? "一句话卖点（选填）" : "Short summary"} />

          <p className="col-span-full mt-2 border-t border-stone-200 pt-3 text-xs font-bold uppercase tracking-wide text-[#6a4c28]">
            {zh
              ? "第二步 · 首个默认包装规格（创建后可展开继续添加其他规格）"
              : "Step 2 · Default Packaging SKU"}
          </p>
          <TextField
            name="sku"
            label={zh ? "默认 SKU 编码" : "Default SKU code"}
            placeholder="COH-SIG6-BOX25"
            required
          />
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
          <NumberField name="stock" label={zh ? "初始可售库存" : "Initial stock"} value={10} />

          <details className="col-span-full rounded-xl border border-[#e5dfd3] bg-[#faf8f4] px-4 py-3 text-xs">
            <summary className="cursor-pointer font-semibold text-[#0f2140]">
              {zh
                ? "更多雪茄专业参数（选填：英文名、制造商、环径、浓度、烟叶产地、详情与主图）"
                : "Optional cigar details (English title, manufacturer, ring gauge, tobacco origins)"}
            </summary>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <TextField name="title_en" label={zh ? "英文名称" : "English title"} />
              <TextField
                name="manufacturer"
                label={zh ? "制造商（留空默认同品牌）" : "Manufacturer (defaults to brand)"}
              />
              <NumberField name="ring" label={zh ? "环径 (Ring Gauge)" : "Ring gauge"} value={0} />
              <NumberField
                name="strength"
                label={zh ? "浓度（0–5）" : "Strength (0–5)"}
                value={0}
              />
              <TextField name="wrapper" label={zh ? "茄衣产地" : "Wrapper"} />
              <TextField name="binder" label={zh ? "茄套产地" : "Binder"} />
              <TextField name="filler" label={zh ? "茄芯产地" : "Filler"} />
              <TextField name="image" label={zh ? "主图对象 Key" : "Primary image key"} />
              <TextField name="description" label={zh ? "详细介绍" : "Full description"} />
            </div>
          </details>
        </ActionForm>
      )}
    </ActionDialog>
  );
}
