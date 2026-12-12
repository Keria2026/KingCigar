import type { components } from "@repo/api-client";

type Prices = components["schemas"]["SKUPriceAmounts"];

/**
 * Parses a decimal amount (e.g. "3200.00") strictly into integer cents (320000)
 * using string splitting to avoid IEEE-754 floating-point precision drift.
 */
export function parseMajorToMinor(raw: string): number | null {
  const trimmed = raw.trim();
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) {
    return null;
  }
  const parts = trimmed.split(".");
  const majorStr = parts[0] ?? "0";
  const fracStr = (parts[1] ?? "").padEnd(2, "0");
  const total = Number(majorStr + fracStr);
  if (!Number.isSafeInteger(total)) {
    return null;
  }
  return total;
}

/** Converts integer cents into a normalized major-unit decimal string without floats. */
export function formatMinorToMajorInput(cents: number): string {
  if (!Number.isSafeInteger(cents) || cents < 0) {
    return "0.00";
  }
  const digits = String(cents).padStart(3, "0");
  return `${digits.slice(0, -2)}.${digits.slice(-2)}`;
}

// Do not round-trip untouched HKD amounts through the coarser USD cent.
export function preserveEnteredPrices(
  input: Prices,
  converted: Prices,
  previous?: { input: Prices; converted: Prices },
): Prices {
  if (!previous || input.currency !== previous.converted.currency) return converted;
  const result = { ...converted };
  for (const key of ["sale_minor", "compare_minor", "cost_minor"] as const) {
    if (input[key] === previous.converted[key]) result[key] = previous.input[key];
  }
  return result;
}

/** Ratios in the catalog's saved denomination. Match DiscountPercent in Go. */
export function skuPriceMetrics(prices: Prices | null) {
  if (!prices || prices.sale_minor <= 0) return null;
  const sale = BigInt(prices.sale_minor);
  const compare = BigInt(prices.compare_minor);
  const profit = prices.sale_minor - prices.cost_minor;
  const bps = (BigInt(Math.abs(profit)) * 10000n + sale / 2n) / sale;
  const sign = profit < 0 && bps !== 0n ? "-" : "";
  return {
    profit,
    margin: `${sign}${bps / 100n}.${String(bps % 100n).padStart(2, "0")}%`,
    discount: compare > sale ? Number(((compare - sale) * 100n) / compare) : 0,
  };
}
