import type { MetadataRoute } from "next";
import { BRAND_CONFIG } from "../lib/brand";

/** Generates robots.txt permitting search crawlers while blocking checkout/tracker dynamic forms. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/"],
        disallow: ["/zh/checkout", "/en/checkout", "/fr/checkout", "/de/checkout"],
      },
    ],
    sitemap: `${BRAND_CONFIG.siteUrl}/sitemap.xml`,
  };
}
