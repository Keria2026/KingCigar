type CartQuantity = { skuId: number; bundleQty: number; quantity: number };

/** The order API accepts up to 50 bundles per line. All bundle sizes share the SKU's stock. */
export function additionalBundles(
  items: readonly CartQuantity[],
  skuId: number,
  bundleQty: number,
  stock?: number,
): number {
  let remainingUnits = stock ?? Number.POSITIVE_INFINITY;
  let remainingOnLine = 50;
  for (const item of items) {
    if (item.skuId !== skuId) continue;
    remainingUnits -= item.bundleQty * item.quantity;
    if (item.bundleQty === bundleQty) remainingOnLine -= item.quantity;
  }
  return Math.max(0, Math.min(remainingOnLine, Math.floor(remainingUnits / bundleQty)));
}
