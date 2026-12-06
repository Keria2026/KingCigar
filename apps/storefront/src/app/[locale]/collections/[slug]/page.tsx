import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import type { ReactElement } from "react";
import { ShopBrowser } from "../../../../features/catalog/shop-browser";
import { isSupportedLocale } from "../../../../i18n/config";
import { fetchCollectionDetail, fetchCollections, fetchProducts } from "../../../../lib/api";
import { CURRENCY_COOKIE_NAME, resolvePreferredCurrency } from "../../../../lib/currency";
import { buildCanonicalUrl, buildHreflangAlternates } from "../../../../lib/seo";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}): Promise<Metadata> {
  const { locale, slug } = await params;
  if (!isSupportedLocale(locale)) {
    return {};
  }
  const detail = await fetchCollectionDetail(slug, locale, locale === "zh" ? "CNY" : "CHF");
  return {
    title: detail?.collection.title ?? slug,
    description: detail?.collection.description ?? "",
    alternates: {
      canonical: buildCanonicalUrl(locale, `collections/${slug}`),
      languages: buildHreflangAlternates(`collections/${slug}`),
    },
  };
}

export default async function CollectionPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; slug: string }>;
  searchParams: Promise<{
    q?: string;
    brand?: string;
    origin?: string;
    vitola?: string;
    strength?: string;
    sort?: string;
  }>;
}): Promise<ReactElement> {
  const { locale, slug } = await params;
  if (!isSupportedLocale(locale)) {
    notFound();
  }

  const [cookieStore, query] = await Promise.all([cookies(), searchParams]);
  const currency = resolvePreferredCurrency(cookieStore.get(CURRENCY_COOKIE_NAME)?.value, locale);
  const sort = query.sort || "featured";

  const [detail, catalog, collections] = await Promise.all([
    fetchCollectionDetail(slug, locale, currency, sort),
    fetchProducts({ locale, currency, sort }),
    fetchCollections(locale),
  ]);

  if (!detail) {
    notFound();
  }

  const strengthNum = query.strength ? Number.parseInt(query.strength, 10) : 0;
  const parsedStrength = Number.isFinite(strengthNum) && strengthNum > 0 ? strengthNum : 0;

  let filtered = detail.products;
  if (query.q?.trim()) {
    const qLower = query.q.trim().toLowerCase();
    filtered = filtered.filter(
      (p) =>
        p.title.toLowerCase().includes(qLower) ||
        p.brand.toLowerCase().includes(qLower) ||
        p.vitola.toLowerCase().includes(qLower),
    );
  }
  if (query.brand) {
    filtered = filtered.filter((p) => p.brand === query.brand);
  }
  if (query.origin) {
    filtered = filtered.filter((p) => p.origin_country === query.origin);
  }
  if (query.vitola) {
    filtered = filtered.filter((p) => p.vitola === query.vitola);
  }
  if (parsedStrength > 0) {
    filtered = filtered.filter((p) => p.strength_level >= parsedStrength);
  }

  return (
    <ShopBrowser
      locale={locale}
      title={detail.collection.title}
      subtitle={detail.collection.description}
      basePath={`/${locale}/collections/${slug}`}
      products={filtered}
      facets={catalog.facets}
      filters={{
        q: query.q ?? "",
        brand: query.brand ?? "",
        origin: query.origin ?? "",
        vitola: query.vitola ?? "",
        strength: parsedStrength,
        onSale: false,
        newOnly: false,
        sort,
      }}
      collectionLinks={collections.map((col) => ({ slug: col.slug, label: col.title }))}
    />
  );
}
