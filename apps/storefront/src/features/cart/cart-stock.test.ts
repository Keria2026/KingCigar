import { expect, test } from "bun:test";
import { additionalBundles, orderLines } from "./cart-stock";

test("the line limit and remaining stock both apply across bundle sizes", () => {
  const items = [
    { skuId: 1, bundleQty: 1, quantity: 48 },
    { skuId: 1, bundleQty: 3, quantity: 1 },
    { skuId: 2, bundleQty: 1, quantity: 10 },
  ];
  expect(additionalBundles([], 1, 1, 0)).toBe(0);
  expect(additionalBundles([], 1, 1, 1)).toBe(1);
  expect(additionalBundles([], 1, 1, 51)).toBe(50);
  expect(additionalBundles(items, 1, 1, 100)).toBe(2);
  expect(additionalBundles(items, 1, 3, 53)).toBe(0);
  expect(additionalBundles(items, 1, 3, 54)).toBe(1);
});

test("a full cart can adjust an existing line but cannot add a 26th line", () => {
  const items = Array.from({ length: 25 }, (_, i) => ({ skuId: i + 1, bundleQty: 1, quantity: 1 }));
  expect(additionalBundles(items, 1, 1, 10)).toBe(9);
  expect(additionalBundles(items, 1, 2, 10)).toBe(0);
  expect(additionalBundles(items, 26, 1, 10)).toBe(0);
  expect(additionalBundles(items.slice(1), 26, 1, 10)).toBe(10);
  expect(orderLines(items)[0]).toEqual({ sku_id: 1, bundle_qty: 1, quantity: 1 });
});
