import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import type { ReactElement } from "react";
import { WishlistBrowser } from "../../../features/catalog/wishlist-browser";
import { getDictionary, isSupportedLocale } from "../../../i18n/config";
import { fetchProducts } from "../../../lib/api";
import { CURRENCY_COOKIE_NAME, resolvePreferredCurrency } from "../../../lib/currency";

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
  return { title: copy.wishlist.title };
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
  const cookieStore = await cookies();
  const currency = resolvePreferredCurrency(cookieStore.get(CURRENCY_COOKIE_NAME)?.value, locale);
  const copy = getDictionary(locale);
  const catalog = await fetchProducts({ locale, currency });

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
