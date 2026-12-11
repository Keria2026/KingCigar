import type { Metadata } from "next";
import { getDictionary, LOCALES, type StoreLocale } from "../i18n/config";
import { BRAND_CONFIG } from "./brand";
import { resolveAbsoluteMediaUrl } from "./media";

const openGraphLocales = { zh: "zh_CN", en: "en_US", ja: "ja_JP", ko: "ko_KR" } as const;
const brandIcon = `${BRAND_CONFIG.siteUrl}/media/brand/cigar-wharf-mark.png`;

function brandNames(locale: StoreLocale): [string, string] {
  const { chineseName, englishName } = BRAND_CONFIG;
  return locale === "zh" ? [chineseName, englishName] : [englishName, chineseName];
}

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

/** Gives search engines and link previews the same localized page identity. */
export function buildStorefrontMetadata(
  locale: StoreLocale,
  routePath = "",
  page: {
    title?: string;
    description?: string;
    imageKey?: string;
    type?: "website" | "article";
  } = {},
): Metadata {
  const names = brandNames(locale);
  const siteName = names.join(" · ");
  const pageTitle = page.title?.trim() ?? "";
  const suffix = names.filter((name) => !pageTitle.toUpperCase().includes(name)).join(" · ");
  const title = [pageTitle, suffix].filter(Boolean).join(" | ");
  const description = `${siteName} — ${page.description?.trim() || getDictionary(locale).seoDescription}`;
  const url = buildCanonicalUrl(locale, routePath);
  const image =
    page.imageKey && !/\.svg(?:[?#]|$)/i.test(page.imageKey)
      ? {
          url: resolveAbsoluteMediaUrl(page.imageKey, BRAND_CONFIG.siteUrl),
          alt: pageTitle || siteName,
        }
      : { url: brandIcon, width: 256, height: 256, alt: siteName };
  return {
    title,
    description,
    applicationName: siteName,
    alternates: { canonical: url, languages: buildHreflangAlternates(routePath) },
    openGraph: {
      type: page.type ?? "website",
      locale: openGraphLocales[locale],
      siteName,
      title,
      description,
      url,
      images: [image],
    },
    twitter: { card: "summary", title, description, images: [image] },
  };
}

/** Identifies the storefront by its Chinese and English names at the site root. */
export function buildWebsiteJsonLd(locale: StoreLocale) {
  const [name, alternateName] = brandNames(locale);
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    url: `${BRAND_CONFIG.siteUrl}/`,
    name,
    alternateName,
    publisher: { "@type": "Organization", name, alternateName, logo: brandIcon },
  };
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
  const [name, alternateName] = brandNames(input.locale);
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
      seller: { "@type": "Organization", name, alternateName },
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
