import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactElement } from "react";
import { getStoreCurrency } from "@/lib/currency-server";
import { ShopBrowser } from "../../../features/catalog/shop-browser";
import { getDictionary, isSupportedLocale } from "../../../i18n/config";
import { fetchBrands, fetchProducts } from "../../../lib/api";
import { defaultCatalogSort } from "../../../lib/discovery";
import { singleValueQuery } from "../../../lib/page-query";
import { buildStorefrontMetadata } from "../../../lib/seo";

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
  return buildStorefrontMetadata(locale, "shop", {
    title: copy.shop.title,
    description: copy.shop.subtitle,
  });
}

export default async function ShopPage({
  params,
  searchParams,
}: PageProps<"/[locale]/shop">): Promise<ReactElement> {
  const { locale } = await params;
  if (!isSupportedLocale(locale)) {
    notFound();
  }

  const query = singleValueQuery(await searchParams);
  const copy = getDictionary(locale);

  const onSale = query.on_sale === "1" || query.on_sale === "true";
  const newOnly = query.new === "1" || query.new === "true";
  const sort =
    copy.shop.sortOptions.find((option) => option.value === query.sort)?.value ??
    defaultCatalogSort(onSale, newOnly);

  const [catalog, brands] = await Promise.all([
    fetchProducts({
      locale,
      currency: await getStoreCurrency(),
      q: query.q,
      brand: query.brand,
      origin: query.origin,
      vitola: query.vitola,
      on_sale: onSale,
      new_only: newOnly,
      sort,
    }),
    fetchBrands(locale),
  ]);

  return (
    <ShopBrowser
      key={catalog.currency}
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
