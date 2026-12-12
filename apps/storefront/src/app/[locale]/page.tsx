import { notFound } from "next/navigation";
import type { ReactElement } from "react";
import { getStoreCurrency } from "@/lib/currency-server";
import { HomepageRenderer } from "../../features/layout/homepage-renderer";
import { getDictionary, isSupportedLocale } from "../../i18n/config";
import { getJournalArticles } from "../../i18n/static-pages";
import { fetchBrands, fetchProducts, fetchReviews } from "../../lib/api";
import { buildWebsiteJsonLd, serializeJsonLd } from "../../lib/seo";

export const dynamic = "force-dynamic";

/** Fetches real catalog and review data, then renders the published homepage section document. */
export default async function HomePage({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<ReactElement> {
  const { locale } = await params;
  if (!isSupportedLocale(locale)) {
    notFound();
  }

  const currency = await getStoreCurrency();
  const [newProducts, promotions, brands, reviews] = await Promise.all([
    fetchProducts({ locale, currency, new_only: true, sort: "date_desc" }),
    fetchProducts({ locale, currency, on_sale: true, sort: "discount_desc" }),
    fetchBrands(locale),
    fetchReviews(locale, 4),
  ]);

  return (
    <>
      <script
        type="application/ld+json"
        // biome-ignore lint/security/noDangerouslySetInnerHtml: serializeJsonLd escapes HTML delimiters.
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(buildWebsiteJsonLd(locale)) }}
      />
      <HomepageRenderer
        locale={locale}
        copy={getDictionary(locale)}
        newProducts={newProducts.products}
        promotions={promotions.products}
        brands={brands}
        reviews={reviews}
        journalArticles={getJournalArticles(locale).slice(0, 4)}
      />
    </>
  );
}
