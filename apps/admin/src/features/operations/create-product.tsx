import { ActionDialog } from "../../components/ui/admin-dialog";
import { adminApiClient } from "../../lib/api";
import { ActionForm, formText, NumberField, requireSuccess, TextField } from "./action-form";

export function CreateProduct({ refresh }: { refresh: () => unknown }) {
  return (
    <ActionDialog title="创建商品草稿" variant="primary">
      {(close) => (
        <ActionForm
          onSuccess={close}
          label="创建草稿"
          refresh={refresh}
          action={async (form) => {
            requireSuccess(
              await adminApiClient.POST("/v1/admin/products", {
                body: {
                  slug: formText(form, "slug"),
                  brand: formText(form, "brand"),
                  manufacturer: formText(form, "manufacturer"),
                  origin_country: formText(form, "origin").toUpperCase(),
                  vitola: formText(form, "vitola"),
                  title_zh: formText(form, "title"),
                  title_en: formText(form, "title_en"),
                  short_description_zh: formText(form, "summary"),
                  description_zh: formText(form, "description"),
                  origin_label_zh: formText(form, "origin"),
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
                  default_price_chf_cents: Number(form.get("price")),
                  default_stock: Number(form.get("stock")),
                },
              }),
            );
          }}
        >
          <TextField name="title" label="中文名称" required />
          <TextField name="title_en" label="英文名称" />
          <TextField name="slug" label="URL 标识" required />
          <TextField name="brand" label="品牌" required />
          <TextField name="manufacturer" label="制造商" required />
          <TextField name="origin" label="产地（ISO 两位码）" required />
          <TextField name="vitola" label="型号" required />
          <TextField name="summary" label="商品摘要" />
          <TextField name="description" label="商品详情" />
          <TextField name="tags" label="标签（逗号分隔）" />
          <NumberField name="ring" label="环径" value={0} />
          <NumberField name="strength" label="浓度（0–5）" value={0} />
          <TextField name="wrapper" label="茄衣产地" />
          <TextField name="binder" label="茄套产地" />
          <TextField name="filler" label="茄芯产地" />
          <TextField name="image" label="主图对象键" />
          <TextField name="sku" label="默认 SKU 编码" required />
          <NumberField name="price" label="价格（CHF 分）" min={100} />
          <NumberField name="stock" label="主仓初始库存" value={0} />
        </ActionForm>
      )}
    </ActionDialog>
  );
}
