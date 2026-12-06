import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import type { ReactElement } from "react";
import { ShopBrowser } from "../../../features/catalog/shop-browser";
import { getDictionary, isSupportedLocale } from "../../../i18n/config";
import { fetchCollections, fetchProducts } from "../../../lib/api";
import { CURRENCY_COOKIE_NAME, resolvePreferredCurrency } from "../../../lib/currency";
import { buildCanonicalUrl, buildHreflangAlternates } from "../../../lib/seo";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  if (!isSupportedLocale(locale)) {
    return {};
  }
  const copy = getDictionary(locale);
  return {
    title: copy.shop.title,
    description: copy.shop.subtitle,
    alternates: {
      canonical: buildCanonicalUrl(locale, "shop"),
      languages: buildHreflangAlternates("shop"),
    },
  };
}

export default async function ShopPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{
    q?: string;
    brand?: string;
    origin?: string;
    vitola?: string;
    strength?: string;
    on_sale?: string;
    new?: string;
    sort?: string;
  }>;
}): Promise<ReactElement> {
  const { locale } = await params;
  if (!isSupportedLocale(locale)) {
    notFound();
  }

  const [cookieStore, query] = await Promise.all([cookies(), searchParams]);
  const currency = resolvePreferredCurrency(cookieStore.get(CURRENCY_COOKIE_NAME)?.value, locale);
  const copy = getDictionary(locale);

  const strengthNum = query.strength ? Number.parseInt(query.strength, 10) : 0;
  const parsedStrength = Number.isFinite(strengthNum) && strengthNum > 0 ? strengthNum : 0;
  const onSale = query.on_sale === "1" || query.on_sale === "true";
  const newOnly = query.new === "1" || query.new === "true";
  const sort = query.sort || "featured";

  const [catalog, collections] = await Promise.all([
    fetchProducts({
      locale,
      currency,
      q: query.q,
      brand: query.brand,
      origin: query.origin,
      vitola: query.vitola,
      strength: parsedStrength,
      onSale,
      newOnly,
      sort,
    }),
    fetchCollections(locale),
  ]);

  return (
    <ShopBrowser
      locale={locale}
      title={copy.shop.title}
      subtitle={copy.shop.subtitle}
      basePath={`/${locale}/shop`}
      products={catalog.products}
      facets={catalog.facets}
      filters={{
        q: query.q ?? "",
        brand: query.brand ?? "",
        origin: query.origin ?? "",
        vitola: query.vitola ?? "",
        strength: parsedStrength,
        onSale,
        newOnly,
        sort,
      }}
      collectionLinks={collections.map((col) => ({ slug: col.slug, label: col.title }))}
    />
  );
}
