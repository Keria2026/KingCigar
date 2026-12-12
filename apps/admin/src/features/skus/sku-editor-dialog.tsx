import { toast } from "@repo/liquid-glass";
import { Button, formatMinorAmount, Switch } from "@repo/ui";
import { useQueryClient } from "@tanstack/react-query";
import { type FormEvent, type ReactElement, useEffect, useState } from "react";
import { AdminDialog } from "../../components/ui/admin-dialog";
import { AdminSelect } from "../../components/ui/admin-select";

import { ADMIN_INPUT_CLASS } from "../../components/ui/input";
import { adminApiClient, type SKUItem } from "../../lib/api";
import { skuPriceMetrics } from "../../lib/money-input";
import { useAdminLang } from "../layout/admin-shell";
import { skuChanges } from "./sku-edit";
import { buildOrderedSkuImages, SkuMediaManager } from "./sku-media-manager";
import { SkuPriceEntry, useSkuPriceEntry } from "./sku-price-entry";
import { readSpecifications, SkuSpecificationFields } from "./sku-specification-fields";

/** Centered dialog form for creating or editing a cigar SKU variant with strict integer HKD math and live margin preview. */
export function SkuEditorDialog({
  open,
  sku,
  brands,
  initialBrand,
  onClose,
}: {
  open: boolean;
  sku: SKUItem | null;
  brands: readonly { value: string; label: string; origin: string }[];
  initialBrand: string;
  onClose: () => void;
}): ReactElement {
  const { lang } = useAdminLang();
  const zh = lang === "zh";
  const queryClient = useQueryClient();
  const isEditing = sku !== null;

  const [brand, setBrand] = useState("");
  const selectedBrand = brands.find((item) => item.value === brand);
  const [title, setTitle] = useState("");
  const [skuCode, setSkuCode] = useState("");
  const [sticksCount, setSticksCount] = useState("25");
  const [packagingLabelZh, setPackagingLabelZh] = useState("");
  const [packagingLabelEn, setPackagingLabelEn] = useState("");
  const prices = useSkuPriceEntry(open, sku);
  const [availableStock, setAvailableStock] = useState("20");
  const [lowStockThreshold, setLowStockThreshold] = useState("5");
  const [imageKey, setImageKey] = useState("");
  const [galleryKeys, setGalleryKeys] = useState<string[]>([]);
  const [imageWidth, setImageWidth] = useState(800);
  const [imageHeight, setImageHeight] = useState(800);

  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      return;
    }
    if (sku) {
      setBrand(sku.product_brand);
      setTitle(sku.product_title);
      setSkuCode(sku.sku_code);
      setSticksCount(String(sku.sticks_count));
      setPackagingLabelZh(sku.packaging_label_zh);
      setPackagingLabelEn(sku.packaging_label_en);
      setAvailableStock(String(sku.available_stock));
      setLowStockThreshold(String(sku.low_stock_threshold));
      const initialPrimary = sku.image_key || sku.product_image_key;
      setImageKey(initialPrimary);
      setGalleryKeys(buildOrderedSkuImages(initialPrimary, sku.gallery_image_keys));
      setImageWidth(sku.image_width || 800);
      setImageHeight(sku.image_height || 800);

      setIsActive(sku.is_active);
    } else {
      setBrand(initialBrand);
      setTitle("");
      setSkuCode("");
      setSticksCount("25");
      setPackagingLabelZh("原装 25 支木盒");
      setPackagingLabelEn("Box of 25");
      setAvailableStock("0");
      setLowStockThreshold("5");
      setImageKey("");
      setGalleryKeys([]);
      setImageWidth(800);
      setImageHeight(800);

      setIsActive(true);
    }
    setErrorMsg(null);
  }, [sku, initialBrand, open]);

  const metrics = skuPriceMetrics(prices.hkd);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (!prices.hkd || !prices.draft.sale_minor) {
      setErrorMsg(
        zh
          ? prices.currency === "HKD"
            ? "港币金额格式无效（示例：3200.00）"
            : "请检查美元金额，等待港币换算完成。"
          : "Enter a valid amount and wait for the HKD conversion.",
      );
      return;
    }
    const {
      sale_minor: saleCents,
      compare_minor: compareCents,
      cost_minor: costCents,
    } = prices.hkd;
    const sticks = Number.parseInt(sticksCount, 10) || 1;
    const stock = Number.parseInt(availableStock, 10) || 0;
    const threshold = Number.parseInt(lowStockThreshold || "5", 10);

    const specifications = readSpecifications(new FormData(event.currentTarget));
    setSaving(true);
    setErrorMsg(null);
    try {
      if (isEditing && sku) {
        const draft = {
          specifications,
          title: title.trim(),
          brand: brand.trim(),
          sku_code: skuCode.trim().toUpperCase(),
          sticks_count: sticks,
          packaging_label_zh: packagingLabelZh.trim(),
          packaging_label_en: packagingLabelEn.trim(),
          base_price_hkd_minor: saleCents,
          compare_at_hkd_minor: compareCents,
          cost_hkd_minor: costCents,
          available_stock: stock,
          low_stock_threshold: threshold,
          image_key: imageKey.trim(),
          gallery_image_keys: buildOrderedSkuImages(imageKey, galleryKeys),
          image_width: imageWidth,
          image_height: imageHeight,
          is_active: isActive,
        };
        const params = { path: { id: sku.id }, query: { locale: lang } };
        const fresh = await adminApiClient.GET("/v1/admin/skus/{id}", { params });
        if (!fresh.data)
          throw new Error(
            fresh.error?.detail ?? (zh ? "无法读取最新 SKU" : "Could not load the latest SKU"),
          );
        const edit = skuChanges(sku, draft, fresh.data);
        if (!edit.patch) {
          await queryClient.invalidateQueries({ queryKey: ["admin-skus"] });
          const name =
            edit.conflict === "available_stock"
              ? zh
                ? "可售库存"
                : "Available stock"
              : edit.conflict?.endsWith("_minor")
                ? zh
                  ? "价格或成本"
                  : "Price or cost"
                : zh
                  ? "商品资料"
                  : "Product details";
          throw new Error(
            zh
              ? `${name}已被他人修改，本次未保存。请关闭并重新打开核对最新内容。`
              : `${name} changed while editing. Reopen the SKU to review it before saving.`,
          );
        }
        const res = await adminApiClient.PATCH("/v1/admin/skus/{id}", { params, body: edit.patch });
        if (res.error) {
          setErrorMsg(res.error.detail ?? (zh ? "更新 SKU 失败" : "Failed to update SKU"));
          return;
        }
      } else {
        const res = await adminApiClient.POST("/v1/admin/skus", {
          params: { query: { locale: lang } },
          body: {
            specifications,
            title: title.trim(),
            brand: brand.trim(),
            sku_code: skuCode.trim().toUpperCase(),
            sticks_count: sticks,
            packaging_label_zh: packagingLabelZh.trim(),
            packaging_label_en: packagingLabelEn.trim(),
            base_price_hkd_minor: saleCents,
            compare_at_hkd_minor: compareCents,
            cost_hkd_minor: costCents,
            available_stock: stock,
            low_stock_threshold: threshold,
            image_key: imageKey.trim(),
            gallery_image_keys: buildOrderedSkuImages(imageKey, galleryKeys),
            image_width: imageWidth,
            image_height: imageHeight,

            is_active: isActive,
          },
        });
        if (res.error) {
          setErrorMsg(res.error.detail ?? (zh ? "创建 SKU 失败" : "Failed to create SKU"));
          return;
        }
      }
      await queryClient.invalidateQueries({ queryKey: ["admin-skus"] });
      await queryClient.invalidateQueries({ queryKey: ["catalog-brands"] });
      await queryClient.invalidateQueries({ queryKey: ["admin-overview"] });
      await queryClient.invalidateQueries({ queryKey: ["operations", "catalog"] });
      toast.success(
        isEditing ? (zh ? "SKU 规格已更新" : "SKU updated") : zh ? "SKU 规格已创建" : "SKU created",
        { description: skuCode.trim().toUpperCase() },
      );
      onClose();
    } catch (error) {
      setErrorMsg(error instanceof Error ? error.message : zh ? "保存失败" : "Save failed");
    } finally {
      setSaving(false);
    }
  };

  return (
    <AdminDialog
      open={open}
      onClose={onClose}
      size="lg"
      title={
        isEditing
          ? `${zh ? "编辑 SKU" : "Edit SKU"} · ${sku?.sku_code ?? ""}`
          : zh
            ? "新增 SKU"
            : "New SKU"
      }
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4 text-sm">
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <AdminSelect
              required
              label={zh ? "品牌" : "Brand"}
              value={brand}
              onValueChange={setBrand}
              options={[{ value: "", label: zh ? "选择品牌" : "Choose a brand" }, ...brands]}
            />
            {selectedBrand && (
              <small className="mt-1 block text-slate-600">
                {zh ? "品牌产地" : "Brand origin"} ·{" "}
                {selectedBrand.origin || (zh ? "未设置" : "Unspecified")}
              </small>
            )}
          </div>
          <label>
            {zh ? "SKU 展示名称" : "SKU display name"}
            <input
              required
              maxLength={160}
              className={ADMIN_INPUT_CLASS}
              value={title}
              onChange={(event) => setTitle(event.target.value)}
            />
          </label>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="font-semibold text-[#0f2140]">{zh ? "SKU 编码 *" : "SKU Code *"}</span>
            <input
              required
              value={skuCode}
              onChange={(event) => setSkuCode(event.target.value)}
              className={`${ADMIN_INPUT_CLASS} mt-1 font-mono`}
            />
          </label>
          <label className="block">
            <span className="font-semibold text-[#0f2140]">
              {zh ? "单件含支数" : "Sticks per unit"}
            </span>
            <input
              type="number"
              min="1"
              required
              value={sticksCount}
              onChange={(event) => setSticksCount(event.target.value)}
              className={`${ADMIN_INPUT_CLASS} mt-1 tabular-nums`}
            />
          </label>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="font-semibold text-[#0f2140]">
              {zh ? "中文包装名称 *" : "Chinese packaging label *"}
            </span>
            <input
              required
              value={packagingLabelZh}
              onChange={(event) => setPackagingLabelZh(event.target.value)}
              className={`${ADMIN_INPUT_CLASS} mt-1`}
            />
          </label>
          <label className="block">
            <span className="font-semibold text-[#0f2140]">
              {zh ? "英文包装名称 *" : "English packaging label *"}
            </span>
            <input
              required
              value={packagingLabelEn}
              onChange={(event) => setPackagingLabelEn(event.target.value)}
              className={`${ADMIN_INPUT_CLASS} mt-1`}
            />
          </label>
        </div>

        <SkuPriceEntry entry={prices} lang={lang} />
        {metrics ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#e2ddd2] bg-[#faf8f4] px-4 py-2.5 text-xs tabular-nums">
            <span className="font-medium text-slate-700">
              {zh ? "预估单件毛利：" : "Est. gross margin: "}
              <strong className={metrics.profit >= 0 ? "text-emerald-800" : "text-rose-700"}>
                {formatMinorAmount(metrics.profit, "HKD", lang)} ({metrics.margin})
              </strong>
            </span>
            {metrics.discount > 0 ? (
              <span className="font-semibold text-[#5f7d41]">
                {zh
                  ? `前台展示折扣：-${metrics.discount}%`
                  : `Storefront discount: -${metrics.discount}%`}
              </span>
            ) : null}
          </div>
        ) : null}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="font-semibold text-[#0f2140]">
              {zh ? "可售库存" : "Available stock"}
            </span>
            <input
              type="number"
              min="0"
              value={availableStock}
              onChange={(event) => setAvailableStock(event.target.value)}
              className={`${ADMIN_INPUT_CLASS} mt-1 tabular-nums`}
            />
          </label>
          <label className="block">
            <span className="font-semibold text-[#0f2140]">
              {zh ? "预警阈值" : "Low-stock alert"}
            </span>
            <input
              type="number"
              min="0"
              value={lowStockThreshold}
              onChange={(event) => setLowStockThreshold(event.target.value)}
              className={`${ADMIN_INPUT_CLASS} mt-1 tabular-nums`}
            />
          </label>
        </div>

        {open && (
          <SkuSpecificationFields key={sku?.id ?? "new"} specs={sku?.specifications} zh={zh} />
        )}

        <SkuMediaManager
          imageKey={imageKey}
          galleryKeys={galleryKeys}
          onChangeImageKey={setImageKey}
          onChangeGalleryKeys={setGalleryKeys}
          onUploadedDimensions={(w, h) => {
            setImageWidth(w);
            setImageHeight(h);
          }}
        />

        <div className="flex flex-wrap items-center gap-6 pt-1">
          <Switch
            checked={isActive}
            onCheckedChange={setIsActive}
            label={zh ? "上架销售" : "Active for sale"}
          />
        </div>

        {errorMsg ? (
          <p
            role="alert"
            className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs font-semibold text-rose-800"
          >
            {errorMsg}
          </p>
        ) : null}

        <div className="flex justify-end gap-2.5 border-t border-[#e2ddd2] pt-4">
          <Button type="button" variant="secondary" onClick={onClose} disabled={saving}>
            {zh ? "取消" : "Cancel"}
          </Button>
          <Button
            type="submit"
            disabled={saving || (prices.currency === "USD" && !!prices.input && !prices.hkd)}
          >
            {saving ? (zh ? "保存中…" : "Saving…") : zh ? "保存 SKU 规格" : "Save SKU"}
          </Button>
        </div>
      </form>
    </AdminDialog>
  );
}
