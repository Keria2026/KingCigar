import { describe, expect, it } from "bun:test";
import { buildVernierTicks } from "./vernier-gauge";

describe("buildVernierTicks", () => {
  it("marks every 5th tick as major and clamps out-of-range ratios", () => {
    const low = buildVernierTicks(20, -0.5);
    expect(low).toHaveLength(20);
    expect(low.filter((t) => t.isMajor).map((t) => t.index)).toEqual([0, 5, 10, 15]);
    expect(low.every((t) => !t.isFilled)).toBe(true);

    const high = buildVernierTicks(21, 1.8);
    expect(high).toHaveLength(21);
    expect(high.every((t) => t.isFilled)).toBe(true);
    expect(high.every((t) => t.distanceOpacity >= 0.22 && t.distanceOpacity <= 1)).toBe(true);
  });

  it("fills ticks proportionally and tapers outer ends cleanly", () => {
    const mid = buildVernierTicks(21, 0.5);
    const filledCount = mid.filter((t) => t.isFilled).length;
    expect(filledCount).toBe(11);
    expect(mid[10]?.distanceOpacity).toBeGreaterThan(mid[0]?.distanceOpacity ?? 1);
  });
});
