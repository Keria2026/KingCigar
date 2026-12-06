import type { MetadataRoute } from "next";
import { LOCALES } from "../i18n/config";
import { fetchCollections, fetchProducts } from "../lib/api";
import { BRAND_CONFIG } from "../lib/brand";

export const dynamic = "force-dynamic";

/** Generates localized sitemap entries across supported locales, collections, and active cigars. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const entries: MetadataRoute.Sitemap = [];
  const collections = await fetchCollections("zh");
  const catalog = await fetchProducts({ locale: "zh", currency: "CNY" });

  for (const locale of LOCALES) {
    entries.push({
      url: `${BRAND_CONFIG.siteUrl}/${locale}`,
      changeFrequency: "daily",
      priority: locale === "zh" ? 1 : 0.8,
    });
    entries.push({
      url: `${BRAND_CONFIG.siteUrl}/${locale}/shop`,
      changeFrequency: "daily",
      priority: 0.9,
    });
    for (const col of collections) {
      entries.push({
        url: `${BRAND_CONFIG.siteUrl}/${locale}/collections/${col.slug}`,
        changeFrequency: "daily",
        priority: 0.8,
      });
    }
    for (const product of catalog.products) {
      entries.push({
        url: `${BRAND_CONFIG.siteUrl}/${locale}/products/${product.slug}`,
        changeFrequency: "weekly",
        priority: 0.8,
      });
    }
  }

  return entries;
}
