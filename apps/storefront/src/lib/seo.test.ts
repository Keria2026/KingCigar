import { describe, expect, test } from "bun:test";
import { LOCALES } from "../i18n/config";
import {
  buildCanonicalUrl,
  buildHreflangAlternates,
  buildProductJsonLd,
  buildStorefrontMetadata,
  buildWebsiteJsonLd,
} from "./seo";

describe("seo helpers", () => {
  test.each(LOCALES)("uses both brand names consistently on the %s homepage", (locale) => {
    const names = locale === "zh" ? ["雪茄码头", "CIGAR WHARF"] : ["CIGAR WHARF", "雪茄码头"];
    const title = names.join(" · ");
    const meta = buildStorefrontMetadata(locale);
    expect(meta).toMatchObject({
      title,
      applicationName: title,
      openGraph: {
        title,
        siteName: title,
        description: meta.description,
        url: buildCanonicalUrl(locale),
      },
      twitter: { title, description: meta.description },
    });
    expect(meta.description).toContain(title);
    expect(buildWebsiteJsonLd(locale)).toMatchObject({ name: names[0], alternateName: names[1] });
  });

  test("a shared article keeps its own headline, excerpt, language links and URL", () => {
    const meta = buildStorefrontMetadata("en", "blog/storage", {
      title: "Cigar storage",
      description: "How to store cigars.",
      type: "article",
    });
    const title = "Cigar storage | CIGAR WHARF · 雪茄码头";
    const url = buildCanonicalUrl("en", "blog/storage");
    expect(meta).toMatchObject({
      title,
      alternates: { canonical: url, languages: { zh: buildCanonicalUrl("zh", "blog/storage") } },
      openGraph: { type: "article", title, url, description: meta.description },
      twitter: { title, description: meta.description },
    });
    expect(meta.description).toContain("How to store cigars.");
    expect(buildStorefrontMetadata("en", "pages/about", { title: "About CIGAR WHARF" }).title).toBe(
      "About CIGAR WHARF | 雪茄码头",
    );
  });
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
      imageUrl: "https://cigarwharf.example/media/products/cohiba-siglo-vi.svg",
      priceMinor: 1996750,
      currency: "CNY",
      inStock: true,
      ratingTenths: 50,
      reviewCount: 52,
    });
    expect(ld["@type"]).toBe("Product");
    expect(ld).toMatchObject({
      brand: { name: "Cohiba" },
      offers: { seller: { name: "雪茄码头", alternateName: "CIGAR WHARF" } },
    });
    expect((ld.offers as { price: string }).price).toBe("19967.50");
  });
});
