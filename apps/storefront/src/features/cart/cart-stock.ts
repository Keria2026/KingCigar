import type { components } from "@repo/api-client";

export const MAX_CART_LINES = 25;

export type CartQuantity = { skuId: number; bundleQty: number; quantity: number };

/** The order API accepts up to 50 bundles per line. All bundle sizes share the SKU's stock. */
export function additionalBundles(
  items: readonly CartQuantity[],
  skuId: number,
  bundleQty: number,
  stock: number,
): number {
  let remainingUnits = stock;
  let remainingOnLine = 50;
  for (const item of items) {
    if (item.skuId !== skuId) continue;
    remainingUnits -= item.bundleQty * item.quantity;
    if (item.bundleQty === bundleQty) remainingOnLine -= item.quantity;
  }
  if (items.length >= MAX_CART_LINES && remainingOnLine === 50) return 0;
  return Math.max(0, Math.min(remainingOnLine, Math.floor(remainingUnits / bundleQty)));
}

export function orderLines(
  items: readonly CartQuantity[],
): components["schemas"]["CartItemInput"][] {
  return items.map(({ skuId, bundleQty, quantity }) => ({
    sku_id: skuId,
    bundle_qty: bundleQty,
    quantity,
  }));
}
