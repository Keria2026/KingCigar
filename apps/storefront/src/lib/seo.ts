import { LOCALES, type StoreLocale } from "../i18n/config";
import { BRAND_CONFIG } from "./brand";

/** Builds an absolute canonical URL for a localized storefront route path. */
export function buildCanonicalUrl(locale: StoreLocale, routePath = ""): string {
  const normalized = routePath.replace(/^\/+/, "");
  return normalized
    ? `${BRAND_CONFIG.siteUrl}/${locale}/${normalized}`
    : `${BRAND_CONFIG.siteUrl}/${locale}`;
}

/** Builds hreflang alternate links across all supported storefront locales plus x-default. */
export function buildHreflangAlternates(routePath = ""): Record<string, string> {
  const entries: Record<string, string> = {};
  for (const locale of LOCALES) {
    entries[locale] = buildCanonicalUrl(locale, routePath);
  }
  entries["x-default"] = buildCanonicalUrl("zh", routePath);
  return entries;
}

export interface ProductJsonLdInput {
  slug: string;
  locale: StoreLocale;
  title: string;
  description: string;
  brand: string;
  skuCode: string;
  imageUrl: string;
  priceMinor: number;
  currency: string;
  inStock: boolean;
  ratingTenths: number;
  reviewCount: number;
}

/** Builds Schema.org Product JSON-LD structured data using exact decimal string from integer minor units. */
export function buildProductJsonLd(input: ProductJsonLdInput): Record<string, unknown> {
  const majorString = (input.priceMinor / 100).toFixed(2);
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: input.title,
    description: input.description,
    image: input.imageUrl,
    sku: input.skuCode,
    brand: {
      "@type": "Brand",
      name: input.brand,
    },
    offers: {
      "@type": "Offer",
      url: buildCanonicalUrl(input.locale, `products/${input.slug}`),
      priceCurrency: input.currency,
      price: majorString,
      availability: input.inStock ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
      itemCondition: "https://schema.org/NewCondition",
    },
    ...(input.reviewCount > 0 && {
      aggregateRating: {
        "@type": "AggregateRating",
        ratingValue: (input.ratingTenths / 10).toFixed(1),
        reviewCount: input.reviewCount,
      },
    }),
  };
}

/** Escapes `<` so embedded Schema.org JSON-LD blocks are safe against script breakouts. */
export function serializeJsonLd(data: Record<string, unknown>): string {
  return JSON.stringify(data).replaceAll("<", "\\u003c");
}
