"use client";

import { formatMinorAmount, LanguageMenu } from "@repo/ui";
import {
  ChevronDown,
  Heart,
  Menu,
  PackageSearch,
  Search,
  ShieldCheck,
  ShoppingBag,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, type ReactElement, useEffect, useState } from "react";
import { getDictionary, LOCALE_LABELS, LOCALES } from "../../i18n/config";
import type { CollectionSummaryDTO } from "../../lib/api";
import { BRAND_CONFIG } from "../../lib/brand";
import { resolveMediaUrl } from "../../lib/media";
import { useCart } from "../cart/cart-context";

const CURATED_COLLECTIONS = [
  "new-cigars",
  "promotions",
  "holiday-selection",
  "samplers",
  "accessories",
];

/**
 * Three-row Swiss luxury cigar header replicating Mister Cigar's #0a172d / #222f4c / #19263f
 * navigation hierarchy with Chinese Haitao mega-menu, multi-currency switcher, and live cart total.
 */
export function SiteHeader({
  announcement = "",
  collections,
}: {
  announcement?: string;
  collections: CollectionSummaryDTO[];
}): ReactElement {
  const router = useRouter();
  const {
    locale,
    currency,
    currencies,
    setCurrency,
    totalUnits,
    quote,
    wishlistSlugs,
    openDrawer,
  } = useCart();
  const copy = getDictionary(locale);

  const [searchTerm, setSearchTerm] = useState("");
  const [megaOpen, setMegaOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    const refresh = (): void => router.refresh();
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [router]);

  const bySlug = new Map(collections.map((collection) => [collection.slug, collection]));
  const origins = BRAND_CONFIG.categoryStrip.flatMap(({ slug }) => bySlug.get(slug) ?? []);
  const curated = CURATED_COLLECTIONS.flatMap((slug) => bySlug.get(slug) ?? []);
  const featuredOrigin = bySlug.get("cuban-cigars");
  const mobileCollections = [...origins.slice(0, 2), ...curated];
  const hasMegaMenu = origins.length > 0 || curated.length > 0;

  const languageOptions = LOCALES.map((code) => ({
    code,
    label: LOCALE_LABELS[code],
    href: `/${code}`,
  }));

  const handleSearch = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const cleaned = searchTerm.trim();
    const target = cleaned ? `/${locale}/shop?q=${encodeURIComponent(cleaned)}` : `/${locale}/shop`;
    setMobileMenuOpen(false);
    router.push(target);
  };

  const currencyCodes =
    currencies.length > 0 ? currencies.map((c) => c.code) : ["CNY", "CHF", "USD", "EUR", "HKD"];

  return (
    <header className="sticky top-0 z-40 shadow-md">
      {/* Row 1: #0a172d Top Heritage & Utility Bar */}
      <div className="bg-[var(--store-top)] text-white">
        <div className="mc-container flex min-h-[34px] flex-wrap items-center justify-between gap-2 py-1 text-[11px]">
          <p className="flex items-center gap-1.5 font-medium tracking-wide text-[#e2dccf]">
            <ShieldCheck className="h-3.5 w-3.5 text-[#dcba83]" aria-hidden="true" />
            <span>{announcement || copy.topbarLeft}</span>
          </p>

          <div className="flex items-center gap-3">
            <Link href={`/${locale}/account`} className="text-slate-200 hover:text-[#dcba83]">
              {locale === "zh" ? "我的账户" : "My account"}
            </Link>
            <Link
              href={`/${locale}/orders/track`}
              className="hidden items-center gap-1 text-slate-200 transition hover:text-[#dcba83] sm:inline-flex"
            >
              <PackageSearch className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{copy.trackOrder}</span>
            </Link>
            <Link
              href={`/${locale}/pages/shipping-customs`}
              className="hidden text-slate-200 transition hover:text-[#dcba83] md:inline"
            >
              {copy.haitaoGuide}
            </Link>

            <label className="inline-flex items-center gap-1 text-slate-200">
              <span className="sr-only">Currency</span>
              <select
                aria-label="Currency selector"
                value={currency}
                onChange={(event) => setCurrency(event.target.value)}
                className="cursor-pointer rounded border border-white/15 bg-[var(--store-nav)] px-2 py-0.5 text-[11px] font-bold text-[#dcba83] focus:border-[#dcba83] focus:outline-none"
              >
                {currencyCodes.map((code) => (
                  <option key={code} value={code}>
                    {code}
                  </option>
                ))}
              </select>
            </label>

            <LanguageMenu
              label="Language"
              current={locale}
              options={languageOptions}
              variant="dark"
            />
          </div>
        </div>
      </div>

      {/* Row 2: #222f4c Brand Crest, Search & Bag */}
      <div className="border-b border-white/10 bg-[var(--store-main)] text-white">
        <div className="mc-container flex min-h-[82px] items-center justify-between gap-4 py-2.5 lg:min-h-[92px]">
          {/* Left: Desktop Search */}
          <form onSubmit={handleSearch} className="hidden w-full max-w-xs lg:block">
            <div className="relative flex items-center">
              <input
                type="search"
                value={searchTerm}
                onChange={(event) => setSearchTerm(event.target.value)}
                placeholder={copy.searchPlaceholder}
                aria-label={copy.searchPlaceholder}
                className="w-full rounded-[3px] border border-white/20 bg-[var(--store-nav)]/90 py-2 pl-3 pr-9 text-xs text-white placeholder:text-slate-300/80 focus:border-[#dcba83] focus:outline-none"
              />
              <button
                type="submit"
                aria-label={copy.searchButton}
                className="absolute right-1.5 rounded p-1 text-[#dcba83] transition hover:bg-white/10"
              >
                <Search className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </form>

          {/* Mobile Menu Trigger */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-expanded={mobileMenuOpen}
            aria-label="Toggle navigation menu"
            className="rounded border border-white/20 p-2 text-white hover:border-[#dcba83] hover:text-[#dcba83] lg:hidden"
          >
            {mobileMenuOpen ? (
              <X className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Menu className="h-5 w-5" aria-hidden="true" />
            )}
          </button>

          {/* Center: Geneva Crown Emblem */}
          <Link
            href={`/${locale}`}
            className="flex shrink-0 items-center justify-center transition hover:opacity-95"
          >
            <img
              src={resolveMediaUrl("brand/king-cigar-emblem.svg")}
              alt="KingCigar Genève"
              width={230}
              height={68}
              className="h-12 w-auto sm:h-14 lg:h-16"
            />
          </Link>

          {/* Right: Wishlist & Shopping Bag */}
          <div className="flex items-center justify-end gap-2 sm:gap-4 lg:w-full lg:max-w-xs">
            <Link
              href={`/${locale}/wishlist`}
              className="relative inline-flex items-center gap-1.5 rounded px-2.5 py-2 text-xs font-semibold text-slate-200 transition hover:bg-white/10 hover:text-[#dcba83]"
              aria-label={copy.wishlistLabel}
            >
              <Heart className="h-4 w-4 text-[#dcba83]" aria-hidden="true" />
              <span className="hidden sm:inline">{copy.wishlistLabel}</span>
              {wishlistSlugs.length > 0 ? (
                <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[#dcba83] px-1 text-[10px] font-bold text-[#0f2140]">
                  {wishlistSlugs.length}
                </span>
              ) : null}
            </Link>

            <button
              type="button"
              onClick={openDrawer}
              className="inline-flex items-center gap-2 rounded-[3px] border border-[#dcba83]/45 bg-[var(--store-nav)] px-3 py-2 text-xs font-bold text-white transition hover:border-[#dcba83] hover:bg-[#dcba83] hover:text-[#0f2140]"
            >
              <ShoppingBag className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">{copy.cartLabel}</span>
              {quote ? (
                <span className="hidden md:inline font-mono text-[11px]">
                  {formatMinorAmount(quote.total_minor, quote.currency, locale)}
                </span>
              ) : null}
              <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[#dcba83] px-1.5 text-[11px] font-bold text-[#0f2140]">
                {totalUnits}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Row 3: #19263f Primary Desktop Nav + Interactive Mega-Menu */}
      <nav
        aria-label="Primary navigation"
        className="relative hidden border-b border-[#dcba83]/20 bg-[var(--store-nav)] text-white lg:block"
        onMouseLeave={() => setMegaOpen(false)}
      >
        <div className="mc-container flex flex-wrap items-center justify-center gap-x-7 gap-y-1 py-2.5 text-[13px] font-bold tracking-[0.06em]">
          {hasMegaMenu ? (
            <div className="relative">
              <button
                type="button"
                aria-expanded={megaOpen}
                onMouseEnter={() => setMegaOpen(true)}
                onClick={() => setMegaOpen((prev) => !prev)}
                className="inline-flex items-center gap-1 py-1 text-[#dcba83] transition hover:text-white"
              >
                <span>{copy.nav.cigars}</span>
                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          ) : null}

          <Link href={`/${locale}/shop`} className="py-1 transition hover:text-[#dcba83]">
            {copy.nav.shopAll}
          </Link>
          {curated.map(({ slug, title }) => (
            <Link
              key={slug}
              href={`/${locale}/collections/${slug}`}
              title={title}
              className={`max-w-44 truncate py-1 transition hover:text-[#dcba83] ${
                slug === "promotions" ? "text-[#9ec479]" : ""
              }`}
            >
              {title}
            </Link>
          ))}
          <Link href={`/${locale}/blog`} className="py-1 transition hover:text-[#dcba83]">
            {copy.nav.journal}
          </Link>
          <Link
            href={`/${locale}/pages/shipping-customs`}
            className="py-1 transition hover:text-[#dcba83]"
          >
            {copy.nav.haitaoGuide}
          </Link>
        </div>

        {/* Mega-Menu Dropdown */}
        {hasMegaMenu ? (
          <div
            data-open={megaOpen}
            inert={!megaOpen}
            className="motion-dropdown absolute inset-x-0 top-full border-t border-[#dcba83]/25 bg-white text-[#0f2140] shadow-2xl"
          >
            <div className="mc-container grid grid-cols-12 gap-8 py-7">
              {origins.length > 0 ? (
                <div className="col-span-5">
                  <p className="mb-3 text-[11px] font-bold uppercase tracking-widest text-[#7d7668]">
                    {copy.megaMenu.originsHeading}
                  </p>
                  <div className="space-y-2">
                    {origins.map((origin) => (
                      <Link
                        key={origin.slug}
                        href={`/${locale}/collections/${origin.slug}`}
                        onClick={() => setMegaOpen(false)}
                        className="flex items-center justify-between gap-3 rounded border border-transparent px-3 py-2 transition hover:border-[#dcba83]/50 hover:bg-[#f8f7f4]"
                      >
                        <div className="min-w-0">
                          <p className="wrap-anywhere font-serif text-base font-semibold text-[#0f2140]">
                            {origin.title}
                          </p>
                          {origin.description ? (
                            <p className="line-clamp-2 wrap-anywhere text-[11px] text-[#5b5b5b]">
                              {origin.description}
                            </p>
                          ) : null}
                        </div>
                        <span className="rounded bg-[var(--store-nav)] px-2 py-0.5 text-[11px] font-bold text-[#dcba83]">
                          {origin.product_count}
                        </span>
                      </Link>
                    ))}
                  </div>
                </div>
              ) : null}

              {curated.length > 0 ? (
                <div className="col-span-3 border-l border-[#ece8df] pl-6">
                  <p className="mb-3 text-[11px] font-bold uppercase tracking-widest text-[#7d7668]">
                    {copy.megaMenu.curatedHeading}
                  </p>
                  <ul className="space-y-2.5 text-sm">
                    {curated.map((item) => (
                      <li key={item.slug}>
                        <Link
                          href={`/${locale}/collections/${item.slug}`}
                          onClick={() => setMegaOpen(false)}
                          className="wrap-anywhere font-medium text-[#1e3872] transition hover:text-[#dcba83]"
                        >
                          {item.title}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {featuredOrigin ? (
                <div className="col-span-4 rounded bg-[#0f2140] p-5 text-white">
                  <span className="inline-block rounded bg-[#dcba83] px-2 py-0.5 text-[10px] font-bold uppercase tracking-widest text-[#0f2140]">
                    INTERTABAK AG
                  </span>
                  <h3 className="mt-3 wrap-anywhere font-serif text-xl font-semibold text-white">
                    {featuredOrigin.title}
                  </h3>
                  {featuredOrigin.description ? (
                    <p className="mt-2 line-clamp-4 wrap-anywhere text-xs leading-relaxed text-slate-300">
                      {featuredOrigin.description}
                    </p>
                  ) : null}
                  <Link
                    href={`/${locale}/collections/${featuredOrigin.slug}`}
                    onClick={() => setMegaOpen(false)}
                    className="mc-btn-gold mt-4 px-4 py-2 text-xs"
                  >
                    {copy.megaMenu.featuredOriginCta}
                  </Link>
                </div>
              ) : null}
            </div>
          </div>
        ) : null}
      </nav>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen ? (
        <div className="motion-enter border-t border-white/10 bg-[var(--store-nav)] px-4 pb-5 pt-3 text-white lg:hidden">
          <form onSubmit={handleSearch} className="mb-4 flex gap-2">
            <input
              type="search"
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              placeholder={copy.searchPlaceholder}
              className="flex-1 rounded border border-white/20 bg-[var(--store-top)] px-3 py-2 text-xs text-white placeholder:text-slate-400"
            />
            <button type="submit" className="mc-btn-gold px-3 text-xs">
              {copy.searchButton}
            </button>
          </form>

          <div className="grid grid-cols-2 gap-2 text-xs font-semibold">
            <Link
              href={`/${locale}/shop`}
              onClick={() => setMobileMenuOpen(false)}
              className="rounded bg-[var(--store-main)] px-3 py-2"
            >
              {copy.nav.shopAll}
            </Link>
            {mobileCollections.map(({ slug, title }) => (
              <Link
                key={slug}
                href={`/${locale}/collections/${slug}`}
                onClick={() => setMobileMenuOpen(false)}
                className={`rounded bg-[var(--store-main)] px-3 py-2 wrap-anywhere ${
                  slug === "promotions" ? "text-[#9ec479]" : ""
                }`}
              >
                {title}
              </Link>
            ))}
            <Link
              href={`/${locale}/orders/track`}
              onClick={() => setMobileMenuOpen(false)}
              className="rounded bg-[var(--store-main)] px-3 py-2"
            >
              {copy.trackOrder}
            </Link>
          </div>
        </div>
      ) : null}
    </header>
  );
}
