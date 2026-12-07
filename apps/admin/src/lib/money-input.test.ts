import { describe, expect, test } from "bun:test";
import { formatMinorToMajorInput, parseMajorToMinor } from "./money-input";

describe("admin money-input helpers", () => {
  test("parses major CNY strings strictly into integer minor units", () => {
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
