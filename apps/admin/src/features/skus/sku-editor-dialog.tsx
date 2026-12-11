import { toast } from "@repo/liquid-glass";
import { Button, formatMinorAmount, Switch } from "@repo/ui";
import { useQueryClient } from "@tanstack/react-query";
import { type FormEvent, type ReactElement, useEffect, useState } from "react";
import { AdminDialog } from "../../components/ui/admin-dialog";
import { AdminSelect } from "../../components/ui/admin-select";

import { ADMIN_INPUT_CLASS } from "../../components/ui/input";
import { adminApiClient, type SKUItem } from "../../lib/api";
import { formatMinorToMajorInput, parseMajorToMinor } from "../../lib/money-input";
import { useAdminLang } from "../layout/admin-shell";
import { buildOrderedSkuImages, SkuMediaManager } from "./sku-media-manager";

import { readSpecifications, SkuSpecificationFields } from "./sku-specification-fields";

/** Centered dialog form for creating or editing a cigar SKU variant with strict integer CNY math and live margin preview. */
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
  const [saleMajor, setSaleMajor] = useState("0.00");
  const [compareMajor, setCompareMajor] = useState("0.00");
  const [costMajor, setCostMajor] = useState("0.00");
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
      setSaleMajor(formatMinorToMajorInput(sku.base_price_chf_cents));
      setCompareMajor(formatMinorToMajorInput(sku.compare_at_chf_cents));
      setCostMajor(formatMinorToMajorInput(sku.cost_chf_cents));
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
      setSaleMajor("");
      setCompareMajor("");
      setCostMajor("0");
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

  // Strict integer-minor margin preview (no floating point currency math).
  const parsedSale = parseMajorToMinor(saleMajor);
  const parsedCost = parseMajorToMinor(costMajor);
  const parsedCompare = parseMajorToMinor(compareMajor || saleMajor);
  const grossProfitCents =
    parsedSale !== null && parsedCost !== null ? parsedSale - parsedCost : null;
  const marginBps =
    grossProfitCents !== null && parsedSale !== null && parsedSale > 0
      ? Math.round((grossProfitCents * 10000) / parsedSale)
      : null;
  const discountPct =
    parsedCompare !== null && parsedSale !== null && parsedCompare > parsedSale && parsedCompare > 0
      ? Math.round(((parsedCompare - parsedSale) * 100) / parsedCompare)
      : 0;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    const saleCents = parseMajorToMinor(saleMajor);
    const compareCents = parseMajorToMinor(compareMajor || saleMajor);
    const costCents = parseMajorToMinor(costMajor);
    if (saleCents === null || compareCents === null || costCents === null) {
      setErrorMsg(
        zh ? "人民币金额格式无效（示例：3200.00）" : "Invalid CNY amount format (use e.g. 3200.00)",
      );
      return;
    }
    const sticks = Number.parseInt(sticksCount, 10) || 1;
    const stock = Number.parseInt(availableStock, 10) || 0;
    const threshold = Number.parseInt(lowStockThreshold || "5", 10);

    const specifications = readSpecifications(new FormData(event.currentTarget));
    setSaving(true);
    setErrorMsg(null);
    try {
      if (isEditing && sku) {
        const res = await adminApiClient.PATCH("/v1/admin/skus/{id}", {
          params: { path: { id: sku.id }, query: { locale: lang } },
          body: {
            ...(Object.keys(specifications).some((key) => {
              const field = key as keyof typeof specifications;
              return specifications[field] !== sku.specifications[field];
            })
              ? { specifications }
              : {}),
            title: title.trim(),
            brand: brand.trim(),
            sku_code: skuCode.trim().toUpperCase(),
            sticks_count: sticks,
            packaging_label_zh: packagingLabelZh.trim(),
            packaging_label_en: packagingLabelEn.trim(),
            base_price_chf_cents: saleCents,
            compare_at_chf_cents: compareCents,
            cost_chf_cents: costCents,
            ...(stock !== sku.available_stock ? { available_stock: stock } : {}),
            low_stock_threshold: threshold,
            image_key: imageKey.trim(),
            gallery_image_keys: buildOrderedSkuImages(imageKey, galleryKeys),
            image_width: imageWidth,
            image_height: imageHeight,

            ...(isActive !== sku.is_active ? { is_active: isActive } : {}),
          },
        });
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
            packaging_label_fr: packagingLabelEn.trim(),
            packaging_label_de: packagingLabelEn.trim(),
            base_price_chf_cents: saleCents,
            compare_at_chf_cents: compareCents,
            cost_chf_cents: costCents,
            available_stock: stock,
            low_stock_threshold: threshold,
            weight_grams: 680,
            image_key: imageKey.trim(),
            gallery_image_keys: buildOrderedSkuImages(imageKey, galleryKeys),
            image_width: imageWidth,
            image_height: imageHeight,

            is_active: isActive,
            spec_attributes: {},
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

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <label className="block">
            <span className="font-semibold text-[#0f2140]">
              {zh ? "销售价（人民币 ¥）*" : "Sale price (CNY ¥) *"}
            </span>
            <input
              required
              value={saleMajor}
              onChange={(event) => setSaleMajor(event.target.value)}
              className={`${ADMIN_INPUT_CLASS} mt-1 font-mono tabular-nums`}
            />
          </label>
          <label className="block">
            <span className="font-semibold text-[#0f2140]">
              {zh ? "原价（选填）" : "Compare-at (optional)"}
            </span>
            <input
              placeholder={saleMajor}
              value={compareMajor}
              onChange={(event) => setCompareMajor(event.target.value)}
              className={`${ADMIN_INPUT_CLASS} mt-1 font-mono tabular-nums`}
            />
          </label>
          <label className="block">
            <span className="font-semibold text-[#0f2140]">
              {zh ? "采购成本（人民币 ¥）" : "Unit cost (CNY ¥)"}
            </span>
            <input
              value={costMajor}
              onChange={(event) => setCostMajor(event.target.value)}
              className={`${ADMIN_INPUT_CLASS} mt-1 font-mono tabular-nums`}
            />
          </label>
        </div>

        {grossProfitCents !== null && marginBps !== null ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#e2ddd2] bg-[#faf8f4] px-4 py-2.5 text-xs tabular-nums">
            <span className="font-medium text-slate-700">
              {zh ? "预估单件毛利：" : "Est. gross margin: "}
              <strong className={grossProfitCents >= 0 ? "text-emerald-800" : "text-rose-700"}>
                {formatMinorAmount(grossProfitCents, "CNY", lang)} ({Math.trunc(marginBps / 100)}.
                {String(Math.abs(marginBps) % 100).padStart(2, "0")}%)
              </strong>
            </span>
            {discountPct > 0 ? (
              <span className="font-semibold text-[#5f7d41]">
                {zh ? `前台展示折扣：-${discountPct}%` : `Storefront discount: -${discountPct}%`}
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
          <Button type="submit" disabled={saving}>
            {saving ? (zh ? "保存中…" : "Saving…") : zh ? "保存 SKU 规格" : "Save SKU"}
          </Button>
        </div>
      </form>
    </AdminDialog>
  );
}
