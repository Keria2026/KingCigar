"use client";

import { Heart } from "lucide-react";
import Link from "next/link";
import type { ReactElement } from "react";
import { getDictionary, type StoreLocale } from "../../i18n/config";
import type { ProductCardDTO } from "../../lib/api";
import { useCart } from "../cart/cart-context";
import { ProductCard } from "./product-card";

/** Client-filtered wishlist grid syncing with localStorage slugs and live backend prices. */
export function WishlistBrowser({
  locale,
  allProducts,
}: {
  locale: StoreLocale;
  allProducts: ProductCardDTO[];
}): ReactElement {
  const { wishlistSlugs } = useCart();
  const copy = getDictionary(locale);

  const savedProducts = allProducts.filter((product) => wishlistSlugs.includes(product.slug));

  if (savedProducts.length === 0) {
    return (
      <div className="rounded border border-[#e5e1d8] bg-[#faf8f4] p-12 text-center">
        <Heart className="mx-auto h-10 w-10 text-[#dcba83]" aria-hidden="true" />
        <h2 className="mt-4 font-serif text-xl font-semibold text-[#0f2140]">
          {copy.wishlist.emptyTitle}
        </h2>
        <p className="mt-2 text-sm text-[#5b5b5b]">{copy.wishlist.emptyBody}</p>
        <Link href={`/${locale}/shop`} className="mc-btn-primary mt-6 px-6 py-2.5 text-xs">
          {copy.cart.browseButton}
        </Link>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5">
      {savedProducts.map((product) => (
        <ProductCard key={product.id} product={product} locale={locale} />
      ))}
    </div>
  );
}
