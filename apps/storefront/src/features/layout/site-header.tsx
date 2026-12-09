"use client";

import { GlassSearch, type GlassSearchLayer } from "@repo/liquid-glass";
import { formatMinorAmount, LanguageMenu } from "@repo/ui";
import {
  ChevronDown,
  Flame,
  Folder,
  Globe2,
  Heart,
  Menu,
  PackageSearch,
  ShieldCheck,
  ShoppingBag,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { type FormEvent, type ReactElement, useEffect, useMemo, useRef, useState } from "react";
import { getDictionary, LOCALE_LABELS, LOCALES } from "../../i18n/config";
import type { CollectionSummaryDTO } from "../../lib/api";
import { BRAND_CONFIG } from "../../lib/brand";
import { resolveMediaUrl } from "../../lib/media";
import { useCart } from "../cart/cart-context";
import { fetchStoreSearch } from "./store-search-client";

const CURATED_COLLECTIONS = [
  "new-cigars",
  "promotions",
  "holiday-selection",
  "samplers",
  "accessories",
];

function buildLocaleHref(
  pathname: string | null,
  currentLocale: string,
  nextLocale: string,
): string {
  if (!pathname) {
    return `/${nextLocale}`;
  }
  const prefix = `/${currentLocale}`;
  if (pathname === prefix) {
    return `/${nextLocale}`;
  }
  if (pathname.startsWith(`${prefix}/`)) {
    return `/${nextLocale}${pathname.slice(prefix.length)}`;
  }
  return `/${nextLocale}`;
}

/**
 * Compact Swiss luxury cigar header with dark heritage utility bar, equal-height search/bag controls,
 * Radix currency switcher, path-preserving locale switcher, and hover-intent mega-menu.
 */
export function SiteHeader({
  announcement = "",
  collections,
}: {
  announcement?: string;
  collections: CollectionSummaryDTO[];
}): ReactElement {
  const router = useRouter();
  const pathname = usePathname();
  const { locale, currency, totalUnits, quote, wishlistSlugs, openDrawer } = useCart();
  const copy = getDictionary(locale);

  const [searchTerm, setSearchTerm] = useState("");
  const [megaOpen, setMegaOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const closeTimerRef = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
    },
    [],
  );

  const openMegaMenu = (): void => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    setMegaOpen(true);
  };

  const scheduleCloseMegaMenu = (): void => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
    }
    closeTimerRef.current = window.setTimeout(() => {
      setMegaOpen(false);
      closeTimerRef.current = null;
    }, 140);
  };

  const bySlug = new Map(collections.map((collection) => [collection.slug, collection]));
  const origins = BRAND_CONFIG.categoryStrip.flatMap(({ slug }) => bySlug.get(slug) ?? []);
  const curated = CURATED_COLLECTIONS.flatMap((slug) => bySlug.get(slug) ?? []);
  const featuredOrigin = bySlug.get("cuban-cigars");
  const mobileCollections = [...origins.slice(0, 2), ...curated];
  const hasMegaMenu = origins.length > 0 || curated.length > 0;

  const languageOptions = LOCALES.map((code) => ({
    code,
    label: LOCALE_LABELS[code],
    href: buildLocaleHref(pathname, locale, code),
  }));

  const handleSearch = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const cleaned = searchTerm.trim();
    const target = cleaned ? `/${locale}/shop?q=${encodeURIComponent(cleaned)}` : `/${locale}/shop`;
    setMobileMenuOpen(false);
    router.push(target);
  };

  const searchLayers = useMemo<GlassSearchLayer[]>(
    () => [
      {
        value: "products",
        label:
          locale === "zh"
            ? "雪茄"
            : locale === "ja"
              ? "シガー"
              : locale === "ko"
                ? "시가"
                : "Cigars",
        icon: <Flame className="h-4 w-4" aria-hidden="true" />,
        search: async (query, signal) => {
          const data = await fetchStoreSearch(query, locale, currency, signal);
          if (!data) return [];
          return data.products.map((item) => ({
            value: item.slug,
            label: item.title,
            description: `${item.brand} · ${item.vitola} · ${formatMinorAmount(item.sale_price_minor, item.currency, locale)}`,
            keywords: [item.brand, item.vitola, item.origin_label, item.origin_country],
          }));
        },
      },
      {
        value: "collections",
        label:
          locale === "zh"
            ? "系列"
            : locale === "ja"
              ? "コレクション"
              : locale === "ko"
                ? "컬렉션"
                : "Collections",
        icon: <Folder className="h-4 w-4" aria-hidden="true" />,
        search: async (query, signal) => {
          const data = await fetchStoreSearch(query, locale, currency, signal);
          if (!data) return [];
          return data.collections.map((col) => ({
            value: col.slug,
            label: col.title,
            description:
              locale === "zh"
                ? `${col.product_count} 款在售雪茄`
                : locale === "ja"
                  ? `${col.product_count} 点の商品`
                  : locale === "ko"
                    ? `${col.product_count}개 상품`
                    : `${col.product_count} items`,
            keywords: [col.slug, col.description],
          }));
        },
      },
      {
        value: "origins",
        label:
          locale === "zh"
            ? "产区"
            : locale === "ja"
              ? "産地"
              : locale === "ko"
                ? "산지"
                : "Origins",
        icon: <Globe2 className="h-4 w-4" aria-hidden="true" />,
        search: async (query, signal) => {
          const data = await fetchStoreSearch(query, locale, currency, signal);
          if (!data) return [];
          return data.origins.map((org) => ({
            value: org.collection_slug ? `col:${org.collection_slug}` : `code:${org.code}`,
            label: org.label,
            description:
              locale === "zh"
                ? `${org.label} · ${org.product_count} 款`
                : locale === "ja"
                  ? `${org.label} · ${org.product_count} 点`
                  : locale === "ko"
                    ? `${org.label} · ${org.product_count}개`
                    : `${org.label} · ${org.product_count} products`,
            keywords: [org.code, org.label, org.collection_slug],
          }));
        },
      },
    ],
    [locale, currency],
  );

  return (
    <header className="sticky top-0 z-40 shadow-[0_8px_24px_rgba(10,23,45,0.2)]">
      {/* Row 1: #0a172d Compact Utility & Locale/Currency Bar */}
      <div className="bg-[var(--store-top)] text-white">
        <div className="mc-container flex min-h-9 flex-wrap items-center justify-between gap-2 py-1 text-xs">
          <p className="flex items-center gap-1.5 font-medium tracking-wide text-[#e8e2d5]">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#dcba83]" aria-hidden="true" />
            <span>{announcement || copy.topbarLeft}</span>
          </p>

          <div className="flex items-center gap-3">
            <Link
              href={`/${locale}/account`}
              className="rounded px-1.5 py-1 text-slate-200 hover:bg-white/10 hover:text-[#dcba83]"
            >
              {locale === "zh"
                ? "我的账户"
                : locale === "ja"
                  ? "マイアカウント"
                  : locale === "ko"
                    ? "내 계정"
                    : "My account"}
            </Link>
            <Link
              href={`/${locale}/orders/track`}
              className="hidden items-center gap-1 rounded px-1.5 py-1 text-slate-200 hover:bg-white/10 hover:text-[#dcba83] sm:inline-flex"
            >
              <PackageSearch className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{copy.trackOrder}</span>
            </Link>
            <Link
              href={`/${locale}/pages/shipping-customs`}
              className="hidden rounded px-1.5 py-1 text-slate-200 hover:bg-white/10 hover:text-[#dcba83] md:inline"
            >
              {copy.haitaoGuide}
            </Link>

            <span className="inline-flex h-7 items-center rounded-md border border-white/15 bg-white/5 px-2 text-xs font-semibold text-[#dcba83]">
              ¥ CNY
            </span>

            <LanguageMenu
              label="Language"
              current={locale}
              options={languageOptions}
              variant="dark"
            />
          </div>
        </div>
      </div>

      {/* Row 2: #222f4c Brand Crest, Search & Equal-Height Utility Controls */}
      <div className="border-b border-white/10 bg-[var(--store-main)] text-white">
        <div className="mc-container flex min-h-[68px] items-center justify-between gap-4 py-2">
          {/* Left: Desktop Multi-Layer Liquid Glass Search */}
          <div className="hidden w-full max-w-sm lg:block">
            <GlassSearch
              layers={searchLayers}
              label={copy.searchPlaceholder}
              placeholder={
                locale === "zh"
                  ? "搜索品牌、品型或产区…"
                  : locale === "ja"
                    ? "ブランド・ビトラ・産地を検索…"
                    : locale === "ko"
                      ? "브랜드, 비톨라, 산지 검색…"
                      : "Search brand, vitola, origin…"
              }
              material="tinted"
              tempo="quick"
              layersAfter={1200}
              empty={
                <p className="px-4 py-5 text-center text-xs text-slate-300">
                  {locale === "zh"
                    ? "未找到匹配雪茄，按回车浏览全部目录"
                    : locale === "ja"
                      ? "該当するシガーが見つかりません。Enter で全商品を見る"
                      : locale === "ko"
                        ? "일치하는 시가가 없습니다. Enter를 눌러 전체 목록 보기"
                        : "No matching cigars found"}
                </p>
              }
              className="w-full [&_[data-glass-host]]:border [&_[data-glass-host]]:border-white/20 [&_[data-glass-host]]:bg-[#19263f] [&_[data-glass-host]]:text-white"
              onAction={(item, layer) => {
                if (layer.value === "products") {
                  router.push(`/${locale}/products/${item.value}`);
                  return;
                }
                if (layer.value === "collections") {
                  router.push(`/${locale}/collections/${item.value}`);
                  return;
                }
                if (item.value.startsWith("col:")) {
                  router.push(`/${locale}/collections/${item.value.slice(4)}`);
                  return;
                }
                const code = item.value.replace(/^code:/, "");
                router.push(`/${locale}/shop?origin=${encodeURIComponent(code)}`);
              }}
            />
          </div>

          {/* Mobile Menu Trigger */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-expanded={mobileMenuOpen}
            aria-label="Toggle navigation menu"
            className="kc-pressable inline-flex h-11 w-11 items-center justify-center rounded-xl border border-white/20 text-white hover:border-[#dcba83] hover:text-[#dcba83] lg:hidden"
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
              alt="雪茄码头"
              width={210}
              height={60}
              className="h-11 w-auto sm:h-12"
            />
          </Link>

          {/* Right: Equal-height (h-12 on desktop matching GlassSearch) Wishlist & Bag */}
          <div className="flex items-center justify-end gap-2.5 lg:w-full lg:max-w-sm">
            <Link
              href={`/${locale}/wishlist`}
              className="relative inline-flex h-11 items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3.5 text-xs font-semibold text-slate-100 transition hover:border-[#dcba83]/60 hover:bg-white/10 hover:text-[#dcba83] lg:h-12"
              aria-label={copy.wishlistLabel}
            >
              <Heart className="h-4 w-4 text-[#dcba83]" aria-hidden="true" />
              <span className="hidden sm:inline">{copy.wishlistLabel}</span>
              {wishlistSlugs.length > 0 ? (
                <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[#dcba83] px-1.5 text-xs font-bold text-[#0f2140] tabular-nums">
                  {wishlistSlugs.length}
                </span>
              ) : null}
            </Link>

            <button
              type="button"
              onClick={openDrawer}
              className="kc-pressable inline-flex h-11 cursor-pointer items-center gap-2 rounded-full border border-[#dcba83]/50 bg-[var(--store-nav)] px-4 text-xs font-bold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] transition hover:border-[#dcba83] hover:bg-[#dcba83] hover:text-[#0f2140] lg:h-12"
            >
              <ShoppingBag className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">{copy.cartLabel}</span>
              {quote ? (
                <span className="hidden font-mono text-xs tabular-nums md:inline">
                  {formatMinorAmount(quote.total_minor, quote.currency, locale)}
                </span>
              ) : null}
              <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[#dcba83] px-1.5 text-xs font-bold text-[#0f2140] tabular-nums">
                {totalUnits}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Row 3: #19263f Primary Desktop Nav + Hover-Intent Mega-Menu */}
      <nav
        aria-label="Primary navigation"
        className="relative hidden border-b border-[#dcba83]/20 bg-[var(--store-nav)] text-white lg:block"
        onMouseLeave={scheduleCloseMegaMenu}
        onMouseEnter={() => {
          if (megaOpen && closeTimerRef.current !== null) {
            window.clearTimeout(closeTimerRef.current);
            closeTimerRef.current = null;
          }
        }}
      >
        <div className="mc-container flex flex-wrap items-center justify-center gap-x-7 gap-y-1 py-2 text-sm font-semibold tracking-[0.04em]">
          {hasMegaMenu ? (
            <div className="relative">
              <button
                type="button"
                aria-expanded={megaOpen}
                onMouseEnter={openMegaMenu}
                onClick={() => setMegaOpen((prev) => !prev)}
                className="inline-flex cursor-pointer items-center gap-1 py-0.5 text-[#dcba83] transition hover:text-white"
              >
                <span>{copy.nav.cigars}</span>
                <ChevronDown className="motion-chevron h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          ) : null}

          <Link href={`/${locale}/shop`} className="py-0.5 transition hover:text-[#dcba83]">
            {copy.nav.shopAll}
          </Link>
          {curated.map(({ slug, title }) => (
            <Link
              key={slug}
              href={`/${locale}/collections/${slug}`}
              title={title}
              className={`max-w-44 truncate py-0.5 transition hover:text-[#dcba83] ${
                slug === "promotions" ? "text-[#a9d182]" : ""
              }`}
            >
              {title}
            </Link>
          ))}
          <Link href={`/${locale}/blog`} className="py-0.5 transition hover:text-[#dcba83]">
            {copy.nav.journal}
          </Link>
          <Link
            href={`/${locale}/pages/shipping-customs`}
            className="py-0.5 transition hover:text-[#dcba83]"
          >
            {copy.nav.haitaoGuide}
          </Link>
        </div>

        {/* Mega-Menu Dropdown */}
        {hasMegaMenu ? (
          <div
            data-open={megaOpen}
            inert={!megaOpen}
            className="motion-dropdown absolute inset-x-0 top-full border-t border-[#dcba83]/25 bg-white text-[#0f2140] shadow-[0_24px_48px_rgba(10,23,45,0.18)]"
          >
            <div className="mc-container grid grid-cols-12 gap-8 py-7">
              {origins.length > 0 ? (
                <div className="col-span-5">
                  <p className="mb-3 text-xs font-bold uppercase tracking-[0.14em] text-[#7c6131]">
                    {copy.megaMenu.originsHeading}
                  </p>
                  <div className="space-y-1.5">
                    {origins.map((origin) => (
                      <Link
                        key={origin.slug}
                        href={`/${locale}/collections/${origin.slug}`}
                        onClick={() => setMegaOpen(false)}
                        className="flex items-center justify-between gap-3 rounded-lg border border-transparent px-3 py-2.5 transition hover:border-[#dcba83]/60 hover:bg-[#f8f7f4]"
                      >
                        <div className="min-w-0">
                          <p className="wrap-anywhere font-serif text-base font-semibold text-[#0f2140]">
                            {origin.title}
                          </p>
                          {origin.description ? (
                            <p className="mt-0.5 line-clamp-2 wrap-anywhere text-xs text-slate-600">
                              {origin.description}
                            </p>
                          ) : null}
                        </div>
                        <span className="rounded-md bg-[var(--store-nav)] px-2.5 py-0.5 text-xs font-bold text-[#dcba83] tabular-nums">
                          {origin.product_count}
                        </span>
                      </Link>
                    ))}
                  </div>
                </div>
              ) : null}

              {curated.length > 0 ? (
                <div className="col-span-3 border-l border-[#ece8df] pl-6">
                  <p className="mb-3 text-xs font-bold uppercase tracking-[0.14em] text-[#7c6131]">
                    {copy.megaMenu.curatedHeading}
                  </p>
                  <ul className="space-y-2.5 text-sm">
                    {curated.map((item) => (
                      <li key={item.slug}>
                        <Link
                          href={`/${locale}/collections/${item.slug}`}
                          onClick={() => setMegaOpen(false)}
                          className="wrap-anywhere font-medium text-[#1e3872] transition hover:text-[#7c6131]"
                        >
                          {item.title}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {featuredOrigin ? (
                <div className="col-span-4 rounded-xl bg-[#0f2140] p-6 text-white">
                  <span className="inline-block rounded-md bg-[#dcba83] px-2.5 py-0.5 text-xs font-bold uppercase tracking-widest text-[#0f2140]">
                    INTERTABAK AG
                  </span>
                  <h3 className="mt-3 wrap-anywhere font-serif text-xl font-semibold text-white">
                    {featuredOrigin.title}
                  </h3>
                  {featuredOrigin.description ? (
                    <p className="mt-2 line-clamp-4 wrap-anywhere text-sm leading-relaxed text-slate-200">
                      {featuredOrigin.description}
                    </p>
                  ) : null}
                  <Link
                    href={`/${locale}/collections/${featuredOrigin.slug}`}
                    onClick={() => setMegaOpen(false)}
                    className="mc-btn-gold mt-5 px-4 py-2.5 text-xs"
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
              className="flex-1 rounded-lg border border-white/20 bg-[var(--store-top)] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-300"
            />
            <button type="submit" className="mc-btn-gold px-4 text-sm">
              {copy.searchButton}
            </button>
          </form>

          <div className="grid grid-cols-2 gap-2 text-sm font-medium">
            <Link
              href={`/${locale}/shop`}
              onClick={() => setMobileMenuOpen(false)}
              className="rounded-lg bg-[var(--store-main)] px-3.5 py-2.5"
            >
              {copy.nav.shopAll}
            </Link>
            {mobileCollections.map(({ slug, title }) => (
              <Link
                key={slug}
                href={`/${locale}/collections/${slug}`}
                onClick={() => setMobileMenuOpen(false)}
                className={`rounded-lg bg-[var(--store-main)] px-3.5 py-2.5 wrap-anywhere ${
                  slug === "promotions" ? "text-[#a9d182]" : ""
                }`}
              >
                {title}
              </Link>
            ))}
            <Link
              href={`/${locale}/orders/track`}
              onClick={() => setMobileMenuOpen(false)}
              className="rounded-lg bg-[var(--store-main)] px-3.5 py-2.5"
            >
              {copy.trackOrder}
            </Link>
          </div>
        </div>
      ) : null}
    </header>
  );
}
