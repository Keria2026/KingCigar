import { describe, expect, test } from "bun:test";
import {
  formatMinorToMajorInput,
  parseMajorToMinor,
  preserveEnteredPrices,
  skuPriceMetrics,
} from "./money-input";

describe("admin money-input helpers", () => {
  test("parses major HKD strings strictly into integer minor units", () => {
    expect(parseMajorToMinor("814.00")).toBe(81400);
    expect(parseMajorToMinor("19.9")).toBe(1990);
    expect(parseMajorToMinor("44")).toBe(4400);
    expect(parseMajorToMinor("19.999")).toBeNull();
    expect(parseMajorToMinor("-10.00")).toBeNull();
  });

  test("formats integer cents cleanly back into editable decimal string", () => {
    expect(formatMinorToMajorInput(81400)).toBe("814.00");
    expect(formatMinorToMajorInput(4405)).toBe("44.05");
  });
});

test("stays exact at the JSON integer limit and rejects lost cents", () => {
  expect(formatMinorToMajorInput(Number.MAX_SAFE_INTEGER)).toBe("90071992547409.91");
  expect(parseMajorToMinor("90071992547409.91")).toBe(Number.MAX_SAFE_INTEGER);
  expect(parseMajorToMinor("90071992547409.92")).toBeNull();
});

test("price entry preserves untouched HKD amounts when editing only the USD cost", () => {
  const original = {
    currency: "HKD" as const,
    sale_minor: 19800,
    compare_minor: 19801,
    cost_minor: 1,
  };
  const usd = { currency: "USD" as const, sale_minor: 2543, compare_minor: 2543, cost_minor: 1 };
  const converted = { ...original, sale_minor: 19804, compare_minor: 19804, cost_minor: 880 };
  expect(
    preserveEnteredPrices({ ...usd, cost_minor: 113 }, converted, {
      input: original,
      converted: usd,
    }),
  ).toEqual({ ...original, cost_minor: 880 });
  expect(preserveEnteredPrices(usd, converted)).toEqual(converted);
  expect(
    skuPriceMetrics({ ...original, sale_minor: 10000, cost_minor: 10001, compare_minor: 15000 }),
  ).toEqual({ profit: -1, margin: "-0.01%", discount: 33 });
  expect(skuPriceMetrics({ ...original, sale_minor: 0 })).toBeNull();
});
