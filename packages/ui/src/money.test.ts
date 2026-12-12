import { describe, expect, it } from "bun:test";
import { formatMinorAmount } from "./money";

describe("formatMinorAmount", () => {
  it("formats integer minor units accurately for CNY and CHF", () => {
    expect(formatMinorAmount(663410, "CNY", "zh")).toContain("6,634.10");
    expect(formatMinorAmount(81400, "CHF", "zh")).toContain("814.00");
  });

  it("rejects non-integer floating amounts", () => {
    expect(() => formatMinorAmount(12.34, "CNY", "zh")).toThrow(RangeError);
  });
});

it("disambiguates HKD and USD including negative sub-dollar values and large integers", () => {
  for (const locale of ["zh", "en"]) {
    expect(formatMinorAmount(1, "HKD", locale)).toBe("HK$0.01");
    expect(formatMinorAmount(-5, "USD", locale)).toBe("-US$0.05");
    expect(formatMinorAmount(Number.MAX_SAFE_INTEGER, "HKD", locale)).toBe(
      "HK$90,071,992,547,409.91",
    );
  }
});
