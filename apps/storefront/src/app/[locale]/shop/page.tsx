import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactElement } from "react";
import { ShopBrowser } from "../../../features/catalog/shop-browser";
import { getDictionary, isSupportedLocale } from "../../../i18n/config";
import { fetchBrands, fetchProducts } from "../../../lib/api";
import { defaultCatalogSort } from "../../../lib/discovery";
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
    on_sale?: string;
    new?: string;
    sort?: string;
  }>;
}): Promise<ReactElement> {
  const { locale } = await params;
  if (!isSupportedLocale(locale)) {
    notFound();
  }

  const query = await searchParams;
  const copy = getDictionary(locale);

  const onSale = query.on_sale === "1" || query.on_sale === "true";
  const newOnly = query.new === "1" || query.new === "true";
  const sort = query.sort || defaultCatalogSort(onSale, newOnly);

  const [catalog, brands] = await Promise.all([
    fetchProducts({
      locale,
      currency: "CNY",
      q: query.q,
      brand: query.brand,
      origin: query.origin,
      vitola: query.vitola,
      onSale,
      newOnly,
      sort,
    }),
    fetchBrands(),
  ]);

  return (
    <ShopBrowser
      locale={locale}
      title={onSale ? copy.nav.deals : newOnly ? copy.nav.arrivals : copy.shop.title}
      subtitle={copy.shop.subtitle}
      basePath={`/${locale}/shop`}
      products={catalog.products}
      facets={catalog.facets}
      filters={{
        q: query.q ?? "",
        brand: query.brand ?? "",
        origin: query.origin ?? "",
        vitola: query.vitola ?? "",
        onSale,
        newOnly,
        sort,
      }}
      brands={brands}
    />
  );
}
