import { describe, expect, test } from "bun:test";
import { buildCanonicalUrl, buildHreflangAlternates, buildProductJsonLd } from "./seo";

describe("seo helpers", () => {
  test("builds canonical and hreflang alternates defaulting x-default to zh", () => {
    expect(buildCanonicalUrl("zh", "shop").endsWith("/zh/shop")).toBe(true);
    const alternates = buildHreflangAlternates("products/cohiba-siglo-vi");
    expect(alternates.zh?.endsWith("/zh/products/cohiba-siglo-vi")).toBe(true);
    expect(alternates.en?.endsWith("/en/products/cohiba-siglo-vi")).toBe(true);
    expect(alternates.ja?.endsWith("/ja/products/cohiba-siglo-vi")).toBe(true);
    expect(alternates.ko?.endsWith("/ko/products/cohiba-siglo-vi")).toBe(true);
    expect(alternates.fr).toBeUndefined();
    expect(alternates.de).toBeUndefined();
    expect(alternates["x-default"]?.endsWith("/zh/products/cohiba-siglo-vi")).toBe(true);
  });

  test("formats Product JSON-LD price cleanly from integer minor units", () => {
    const ld = buildProductJsonLd({
      slug: "cohiba-siglo-vi",
      locale: "zh",
      title: "高希霸 世纪六号",
      description: "瑞士官方授权正宗古巴雪茄",
      brand: "Cohiba",
      skuCode: "COH-S6-25",
      imageUrl: "https://cigarharbor.example/media/products/cohiba-siglo-vi.svg",
      priceMinor: 1996750,
      currency: "CNY",
      inStock: true,
      ratingTenths: 50,
      reviewCount: 52,
    });
    expect(ld["@type"]).toBe("Product");
    expect((ld.offers as { price: string }).price).toBe("19967.50");
  });
});
