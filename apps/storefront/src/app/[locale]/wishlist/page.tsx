import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactElement } from "react";
import { getStoreCurrency } from "@/lib/currency-server";
import { WishlistBrowser } from "../../../features/catalog/wishlist-browser";
import { getDictionary, isSupportedLocale } from "../../../i18n/config";
import { fetchProducts } from "../../../lib/api";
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
  return buildStorefrontMetadata(locale, "wishlist", {
    title: copy.wishlist.title,
    description: copy.wishlist.subtitle,
  });
}

export default async function WishlistPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<ReactElement> {
  const { locale } = await params;
  if (!isSupportedLocale(locale)) {
    notFound();
  }
  const copy = getDictionary(locale);
  const catalog = await fetchProducts({ locale, currency: await getStoreCurrency() });

  return (
    <div className="mc-container py-10">
      <div className="mb-8 border-b border-[#e5e1d8] pb-4">
        <h1 className="font-serif text-3xl font-semibold text-[#0f2140]">{copy.wishlist.title}</h1>
        <p className="mt-1.5 text-sm text-[#5b5b5b]">{copy.wishlist.subtitle}</p>
      </div>
      <WishlistBrowser locale={locale} allProducts={catalog.products} />
    </div>
  );
}
