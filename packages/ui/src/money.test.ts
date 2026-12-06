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
