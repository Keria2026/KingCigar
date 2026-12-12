import type { MetadataRoute } from "next";
import { LOCALES } from "../i18n/config";
import { BRAND_CONFIG } from "../lib/brand";

/** Generates robots.txt permitting search crawlers while blocking checkout/tracker dynamic forms. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/"],
        disallow: LOCALES.map((locale) => `/${locale}/checkout`),
      },
    ],
    sitemap: `${BRAND_CONFIG.siteUrl}/sitemap.xml`,
  };
}
