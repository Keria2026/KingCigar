import { describe, expect, test } from "bun:test";
import { periodStart, shanghaiDay, shiftPeriod } from "./report-dates";

describe("reporting calendar", () => {
  test("uses the Shanghai business day across UTC midnight", () => {
    expect(shanghaiDay(new Date("2026-12-31T15:59:59Z"))).toBe("2026-12-31");
    expect(shanghaiDay(new Date("2026-12-31T16:00:00Z"))).toBe("2027-01-01");
  });

  test("keeps a Monday–Sunday week together across the year boundary", () => {
    expect(periodStart("2027-01-03", "week")).toBe("2026-12-28");
    expect(shiftPeriod("2026-12-28", "week", 1)).toBe("2027-01-04");
  });

  test("changes months without overflowing from a long month and includes leap day", () => {
    expect(shiftPeriod("2024-03-31", "month", -1)).toBe("2024-02-01");
    expect(shiftPeriod("2024-03-01", "day", -1)).toBe("2024-02-29");
  });
});
