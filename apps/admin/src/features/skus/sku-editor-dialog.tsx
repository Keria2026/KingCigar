import { Button } from "@repo/ui";
import { useQueryClient } from "@tanstack/react-query";
import { type FormEvent, type ReactElement, useEffect, useState } from "react";
import { AdminDialog } from "../../components/ui/admin-dialog";
import { AdminSelect } from "../../components/ui/admin-select";
import { ADMIN_INPUT_CLASS } from "../../components/ui/input";
import { adminApiClient, type ProductSummary, type SKUItem } from "../../lib/api";
import { formatMinorToMajorInput, parseMajorToMinor } from "../../lib/money-input";
import { SkuMediaManager } from "./sku-media-manager";

/** Dialog form for creating or editing a cigar SKU variant using strict integer CHF cents. */
export function SkuEditorDialog({
  open,
  sku,
  products,
  onClose,
}: {
  open: boolean;
  sku: SKUItem | null;
  products: ProductSummary[];
  onClose: () => void;
}): ReactElement {
  const queryClient = useQueryClient();
  const isEditing = sku !== null;

  const [productId, setProductId] = useState<number>(products[0]?.id ?? 1);
  const [skuCode, setSkuCode] = useState("");
  const [barcode, setBarcode] = useState("");
  const [packagingCode, setPackagingCode] = useState("box_25");
  const [sticksCount, setSticksCount] = useState("25");
  const [packagingLabelZh, setPackagingLabelZh] = useState("");
  const [packagingLabelEn, setPackagingLabelEn] = useState("");
  const [saleMajor, setSaleMajor] = useState("0.00");
  const [compareMajor, setCompareMajor] = useState("0.00");
  const [costMajor, setCostMajor] = useState("0.00");
  const [availableStock, setAvailableStock] = useState("20");
  const [lowStockThreshold, setLowStockThreshold] = useState("5");
  const [weightGrams, setWeightGrams] = useState("650");
  const [imageKey, setImageKey] = useState("");
  const [galleryKeys, setGalleryKeys] = useState<string[]>([]);
  const [imageWidth, setImageWidth] = useState(800);
  const [imageHeight, setImageHeight] = useState(800);
  const [isDefault, setIsDefault] = useState(false);
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      return;
    }
    if (sku) {
      setProductId(sku.product_id);
      setSkuCode(sku.sku_code);
      setBarcode(sku.barcode);
      setPackagingCode(sku.packaging_code);
      setSticksCount(String(sku.sticks_count));
      setPackagingLabelZh(sku.packaging_label_zh);
      setPackagingLabelEn(sku.packaging_label_en);
      setSaleMajor(formatMinorToMajorInput(sku.base_price_chf_cents));
      setCompareMajor(formatMinorToMajorInput(sku.compare_at_chf_cents));
      setCostMajor(formatMinorToMajorInput(sku.cost_chf_cents));
      setAvailableStock(String(sku.available_stock));
      setLowStockThreshold(String(sku.low_stock_threshold));
      setWeightGrams(String(sku.weight_grams));
      setImageKey(sku.image_key || sku.product_image_key);
      setGalleryKeys(sku.gallery_image_keys);
      setImageWidth(sku.image_width || 800);
      setImageHeight(sku.image_height || 800);
      setIsDefault(sku.is_default);
      setIsActive(sku.is_active);
    } else {
      const firstProd = products[0];
      setProductId(firstProd?.id ?? 1);
      setSkuCode("");
      setBarcode("");
      setPackagingCode("box_25");
      setSticksCount("25");
      setPackagingLabelZh("原装 25 支木盒");
      setPackagingLabelEn("Box of 25");
      setSaleMajor("400.00");
      setCompareMajor("450.00");
      setCostMajor("240.00");
      setAvailableStock("15");
      setLowStockThreshold("5");
      setWeightGrams("680");
      setImageKey(firstProd?.primary_image_key ?? "");
      setGalleryKeys([]);
      setImageWidth(800);
      setImageHeight(800);
      setIsDefault(false);
      setIsActive(true);
    }
    setErrorMsg(null);
  }, [sku, products, open]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    const saleCents = parseMajorToMinor(saleMajor);
    const compareCents = parseMajorToMinor(compareMajor);
    const costCents = parseMajorToMinor(costMajor);
    if (saleCents === null || compareCents === null || costCents === null) {
      setErrorMsg("Invalid CHF amount format (use e.g. 814.00)");
      return;
    }
    const sticks = Number.parseInt(sticksCount, 10) || 1;
    const stock = Number.parseInt(availableStock, 10) || 0;
    const threshold = Number.parseInt(lowStockThreshold, 10) || 5;
    const weight = Number.parseInt(weightGrams, 10) || 320;

    setSaving(true);
    setErrorMsg(null);
    try {
      if (isEditing && sku) {
        const res = await adminApiClient.PATCH("/v1/admin/skus/{id}", {
          params: { path: { id: sku.id }, query: { locale: "zh" } },
          body: {
            sku_code: skuCode.trim().toUpperCase(),
            barcode: barcode.trim(),
            packaging_code: packagingCode.trim(),
            sticks_count: sticks,
            packaging_label_zh: packagingLabelZh.trim(),
            packaging_label_en: packagingLabelEn.trim(),
            base_price_chf_cents: saleCents,
            compare_at_chf_cents: compareCents,
            cost_chf_cents: costCents,
            available_stock: stock,
            low_stock_threshold: threshold,
            weight_grams: weight,
            image_key: imageKey.trim(),
            gallery_image_keys: galleryKeys,
            image_width: imageWidth,
            image_height: imageHeight,
            is_default: isDefault,
            is_active: isActive,
          },
        });
        if (res.error) {
          setErrorMsg(res.error.detail ?? "Failed to update SKU");
          return;
        }
      } else {
        const res = await adminApiClient.POST("/v1/admin/skus", {
          params: { query: { locale: "zh" } },
          body: {
            product_id: productId,
            sku_code: skuCode.trim().toUpperCase(),
            barcode: barcode.trim(),
            packaging_code: packagingCode.trim(),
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
            weight_grams: weight,
            image_key: imageKey.trim(),
            gallery_image_keys: galleryKeys,
            image_width: imageWidth,
            image_height: imageHeight,
            is_default: isDefault,
            is_active: isActive,
            spec_attributes: {},
          },
        });
        if (res.error) {
          setErrorMsg(res.error.detail ?? "Failed to create SKU");
          return;
        }
      }
      await queryClient.invalidateQueries({ queryKey: ["admin-skus"] });
      await queryClient.invalidateQueries({ queryKey: ["admin-overview"] });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <AdminDialog
      open={open}
      onClose={onClose}
      title={isEditing ? `编辑 SKU · ${sku?.sku_code ?? ""}` : "新增雪茄包装 SKU"}
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4 text-xs">
        {!isEditing ? (
          <AdminSelect
            label="所属雪茄品系"
            value={productId}
            onValueChange={setProductId}
            options={products.map((prod) => ({
              value: prod.id,
              label: `${prod.title} (${prod.brand})`,
            }))}
          />
        ) : null}

        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className="font-semibold text-[#0f2140]">SKU 编码 *</span>
            <input
              required
              value={skuCode}
              onChange={(event) => setSkuCode(event.target.value)}
              className={`${ADMIN_INPUT_CLASS} mt-1`}
            />
          </label>
          <label className="block">
            <span className="font-semibold text-[#0f2140]">条形码 / EAN</span>
            <input
              value={barcode}
              onChange={(event) => setBarcode(event.target.value)}
              className={`${ADMIN_INPUT_CLASS} mt-1`}
            />
          </label>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className="font-semibold text-[#0f2140]">包装编码 (packaging_code)</span>
            <input
              required
              value={packagingCode}
              onChange={(event) => setPackagingCode(event.target.value)}
              className={`${ADMIN_INPUT_CLASS} mt-1`}
            />
          </label>
          <label className="block">
            <span className="font-semibold text-[#0f2140]">单件含支数 (sticks)</span>
            <input
              type="number"
              min="1"
              required
              value={sticksCount}
              onChange={(event) => setSticksCount(event.target.value)}
              className={`${ADMIN_INPUT_CLASS} mt-1`}
            />
          </label>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className="font-semibold text-[#0f2140]">中文包装名称 *</span>
            <input
              required
              value={packagingLabelZh}
              onChange={(event) => setPackagingLabelZh(event.target.value)}
              className={`${ADMIN_INPUT_CLASS} mt-1`}
            />
          </label>
          <label className="block">
            <span className="font-semibold text-[#0f2140]">英文包装名称 *</span>
            <input
              required
              value={packagingLabelEn}
              onChange={(event) => setPackagingLabelEn(event.target.value)}
              className={`${ADMIN_INPUT_CLASS} mt-1`}
            />
          </label>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <label className="block">
            <span className="font-semibold text-[#0f2140]">CHF 销售价 *</span>
            <input
              required
              value={saleMajor}
              onChange={(event) => setSaleMajor(event.target.value)}
              className={`${ADMIN_INPUT_CLASS} mt-1 font-mono`}
            />
          </label>
          <label className="block">
            <span className="font-semibold text-[#0f2140]">CHF 原价 *</span>
            <input
              required
              value={compareMajor}
              onChange={(event) => setCompareMajor(event.target.value)}
              className={`${ADMIN_INPUT_CLASS} mt-1 font-mono`}
            />
          </label>
          <label className="block">
            <span className="font-semibold text-[#0f2140]">CHF 采购成本</span>
            <input
              value={costMajor}
              onChange={(event) => setCostMajor(event.target.value)}
              className={`${ADMIN_INPUT_CLASS} mt-1 font-mono`}
            />
          </label>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <label className="block">
            <span className="font-semibold text-[#0f2140]">可售库存</span>
            <input
              type="number"
              min="0"
              value={availableStock}
              onChange={(event) => setAvailableStock(event.target.value)}
              className={`${ADMIN_INPUT_CLASS} mt-1`}
            />
          </label>
          <label className="block">
            <span className="font-semibold text-[#0f2140]">预警阈值</span>
            <input
              type="number"
              min="0"
              value={lowStockThreshold}
              onChange={(event) => setLowStockThreshold(event.target.value)}
              className={`${ADMIN_INPUT_CLASS} mt-1`}
            />
          </label>
          <label className="block">
            <span className="font-semibold text-[#0f2140]">重量 (g)</span>
            <input
              type="number"
              min="1"
              value={weightGrams}
              onChange={(event) => setWeightGrams(event.target.value)}
              className={`${ADMIN_INPUT_CLASS} mt-1`}
            />
          </label>
        </div>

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

        <div className="flex flex-wrap items-center gap-4 pt-1">
          <label className="flex items-center gap-2 font-semibold text-[#0f2140]">
            <input
              type="checkbox"
              className="admin-switch"
              checked={isActive}
              onChange={(event) => setIsActive(event.target.checked)}
            />
            <span>上架销售</span>
          </label>
          <label className="flex items-center gap-2 font-semibold text-[#0f2140]">
            <input
              type="checkbox"
              className="admin-switch"
              checked={isDefault}
              onChange={(event) => setIsDefault(event.target.checked)}
            />
            <span>设为主图默认规格</span>
          </label>
        </div>

        {errorMsg ? (
          <p className="rounded bg-rose-50 p-2.5 text-xs font-semibold text-[#ab0000]">
            {errorMsg}
          </p>
        ) : null}

        <div className="flex justify-end gap-2 border-t border-[#e2ddd2] pt-4">
          <Button type="button" variant="secondary" onClick={onClose}>
            取消
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? "保存中..." : "保存 SKU 规格"}
          </Button>
        </div>
      </form>
    </AdminDialog>
  );
}
