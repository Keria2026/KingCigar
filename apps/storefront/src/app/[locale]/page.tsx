import { notFound } from "next/navigation";
import type { ReactElement } from "react";
import { HomepageRenderer } from "../../features/layout/homepage-renderer";
import { getDictionary, isSupportedLocale } from "../../i18n/config";
import { getJournalArticles } from "../../i18n/static-pages";
import { fetchBrands, fetchProducts, fetchReviews } from "../../lib/api";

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

  const [newProducts, promotions, brands, reviews] = await Promise.all([
    fetchProducts({ locale, currency: "CNY", newOnly: true }),
    fetchProducts({ locale, currency: "CNY", onSale: true }),
    fetchBrands(),
    fetchReviews(locale, 4),
  ]);

  return (
    <HomepageRenderer
      locale={locale}
      copy={getDictionary(locale)}
      newProducts={newProducts.products}
      promotions={promotions.products}
      brands={brands}
      reviews={reviews}
      journalArticles={getJournalArticles(locale).slice(0, 4)}
    />
  );
}
