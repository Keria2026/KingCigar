import type { components } from "@repo/api-client";
import type { SKUItem } from "../../lib/api";
import { buildOrderedSkuImages } from "./sku-media-manager";

type Changes = Omit<components["schemas"]["UpdateSKUInput"], "expected_updated_at" | "$schema">;
type Field = keyof Changes;

function initialFields(sku: SKUItem): Changes {
  const primary = sku.image_key || sku.product_image_key;
  return {
    specifications: sku.specifications,
    title: sku.product_title,
    brand: sku.product_brand,
    sku_code: sku.sku_code,
    sticks_count: sku.sticks_count,
    packaging_label_zh: sku.packaging_label_zh,
    packaging_label_en: sku.packaging_label_en,
    base_price_hkd_minor: sku.base_price_hkd_minor,
    compare_at_hkd_minor: sku.compare_at_hkd_minor,
    cost_hkd_minor: sku.cost_hkd_minor,
    available_stock: sku.available_stock,
    low_stock_threshold: sku.low_stock_threshold,
    image_key: primary,
    gallery_image_keys: buildOrderedSkuImages(primary, sku.gallery_image_keys),
    image_width: sku.image_width || 800,
    image_height: sku.image_height || 800,
    is_active: sku.is_active,
  };
}

function same(a: Changes[Field], b: Changes[Field]) {
  if (typeof a !== "object" || typeof b !== "object") return a === b;
  if (Array.isArray(a) || Array.isArray(b)) return JSON.stringify(a) === JSON.stringify(b);
  return JSON.stringify(a, Object.keys(a).sort()) === JSON.stringify(b, Object.keys(b).sort());
}

// Rebase only independent edits. Artwork and specifications are atomic groups.
export function skuChanges(original: SKUItem, draft: Changes, latest: SKUItem) {
  const before = initialFields(original);
  const current = initialFields(latest);
  const keys = Object.keys(draft) as Field[];
  const changed = keys.filter((key) => !same(before[key], draft[key]));
  const patch: Changes = {};
  const media: Field[] = ["image_key", "image_width", "image_height", "gallery_image_keys"];
  const artwork = changed.some((field) => media.includes(field));
  for (const key of keys) {
    if (!changed.includes(key) && !(artwork && media.includes(key))) continue;
    if (!same(before[key], current[key]) && !same(draft[key], current[key]))
      return { conflict: key };
    if (!same(current[key], draft[key])) Object.assign(patch, { [key]: draft[key] });
  }
  return { patch: { ...patch, expected_updated_at: latest.updated_at } };
}
