import { describe, expect, test } from "bun:test";
import { getDictionary, isSupportedLocale, LOCALES, resolveLocale } from "./config";

describe("storefront i18n config", () => {
  test("defaults to zh and supports zh, en, fr, de", () => {
    expect(LOCALES).toEqual(["zh", "en", "fr", "de"]);
    expect(resolveLocale(undefined)).toBe("zh");
    expect(resolveLocale("zh-CN")).toBe("zh");
    expect(resolveLocale("en-US")).toBe("en");
    expect(isSupportedLocale("zh")).toBe(true);
    expect(isSupportedLocale("ja")).toBe(false);
  });

  test("contains complete Mister Cigar Chinese labels including 14 spec rows", () => {
    const zh = getDictionary("zh");
    expect(zh.topbarLeft).toContain("自 2005 年起");
    expect(Object.keys(zh.pdp.specRows)).toHaveLength(14);
    expect(zh.pdp.specRows.wrapper).toContain("斗篷叶");
  });
});
