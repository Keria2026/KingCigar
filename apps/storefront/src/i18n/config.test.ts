import { describe, expect, test } from "bun:test";
import {
  formatStoreDate,
  getDictionary,
  isSupportedLocale,
  LOCALE_LABELS,
  LOCALES,
  resolveLocale,
} from "./config";
import { getJournalArticles, getStaticPageBySlug } from "./static-pages";

const STATIC_SLUGS = [
  "shipping-customs",
  "authenticity",
  "humidity-guarantee",
  "about",
  "privacy",
  "terms",
] as const;

describe("storefront i18n config", () => {
  test("defaults to zh and supports zh, en, ja, ko while rejecting fr and de", () => {
    expect(LOCALES).toEqual(["zh", "en", "ja", "ko"]);
    expect(LOCALE_LABELS).toEqual({
      zh: "中文",
      en: "English",
      ja: "日本語",
      ko: "한국어",
    });

    expect(resolveLocale(undefined)).toBe("zh");
    expect(resolveLocale("zh-CN")).toBe("zh");
    expect(resolveLocale("en-US")).toBe("en");
    expect(resolveLocale("ja-JP")).toBe("ja");
    expect(resolveLocale("ko-KR")).toBe("ko");
    expect(resolveLocale("fr-FR")).toBe("zh");
    expect(resolveLocale("de-CH")).toBe("zh");

    expect(isSupportedLocale("zh")).toBe(true);
    expect(isSupportedLocale("en")).toBe(true);
    expect(isSupportedLocale("ja")).toBe(true);
    expect(isSupportedLocale("ko")).toBe(true);
    expect(isSupportedLocale("fr")).toBe(false);
    expect(isSupportedLocale("de")).toBe(false);
  });

  test("contains complete dictionaries for all 4 locales without English fallback", () => {
    const zh = getDictionary("zh");
    const en = getDictionary("en");
    const ja = getDictionary("ja");
    const ko = getDictionary("ko");

    expect(zh.topbarLeft).toContain("自 2005 年起");
    expect(Object.keys(zh.pdp.specRows)).toHaveLength(14);
    expect(zh.pdp.specRows.wrapper).toContain("斗篷叶");

    // Japanese must contain real Japanese script and differ from English across core sections
    expect(Object.keys(ja.pdp.specRows)).toHaveLength(14);
    expect(ja.nav.shopAll).not.toBe(en.nav.shopAll);
    expect(ja.cart.checkoutButton).not.toBe(en.cart.checkoutButton);
    expect(ja.checkout.submitOrder).not.toBe(en.checkout.submitOrder);
    expect(ja.tracker.title).not.toBe(en.tracker.title);
    expect(ja.pdp.addToCart).not.toBe(en.pdp.addToCart);
    expect(/[\u3040-\u30ff]/.test(ja.topbarLeft)).toBe(true);

    // Korean must contain real Hangul script and differ from English across core sections
    expect(Object.keys(ko.pdp.specRows)).toHaveLength(14);
    expect(ko.nav.shopAll).not.toBe(en.nav.shopAll);
    expect(ko.cart.checkoutButton).not.toBe(en.cart.checkoutButton);
    expect(ko.checkout.submitOrder).not.toBe(en.checkout.submitOrder);
    expect(ko.tracker.title).not.toBe(en.tracker.title);
    expect(ko.pdp.addToCart).not.toBe(en.pdp.addToCart);
    expect(/[\uac00-\ud7af]/.test(ko.topbarLeft)).toBe(true);
  });

  test("provides localized journal articles and static policy pages for ja and ko", () => {
    const jaArticles = getJournalArticles("ja");
    const koArticles = getJournalArticles("ko");
    expect(jaArticles).toHaveLength(4);
    expect(koArticles).toHaveLength(4);
    expect(/[\u3040-\u30ff]/.test(jaArticles[0]?.title ?? "")).toBe(true);
    expect(/[\uac00-\ud7af]/.test(koArticles[0]?.title ?? "")).toBe(true);

    for (const slug of STATIC_SLUGS) {
      const jaPage = getStaticPageBySlug(slug, "ja");
      const koPage = getStaticPageBySlug(slug, "ko");
      expect(jaPage).toBeDefined();
      expect(koPage).toBeDefined();
      expect(/[\u3040-\u30ff]/.test(jaPage?.title ?? "")).toBe(true);
      expect(/[\uac00-\ud7af]/.test(koPage?.title ?? "")).toBe(true);
    }
  });

  test("formats ISO dates according to storefront locale", () => {
    expect(formatStoreDate("2026-11-28", "zh")).toContain("2026");
    expect(formatStoreDate("2026-11-28", "en")).toContain("2026");
    expect(formatStoreDate("2026-11-28", "ja")).toContain("2026");
    expect(formatStoreDate("2026-11-28", "ko")).toContain("2026");
  });
});
