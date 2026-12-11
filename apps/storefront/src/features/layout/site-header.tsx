"use client";

import {
  type HeaderNavItem,
  headerNavItems,
  headerNavLabel,
  NAVIGATION_REGION,
} from "@repo/api-client/navigation";
import type { FieldKey } from "@repo/api-client/storefront-fields";
import { formatMinorAmount, LanguageMenu } from "@repo/ui";
import { ChevronDown, Heart, Menu, PackageSearch, ShieldCheck, ShoppingBag, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { type ReactElement, useEffect, useRef, useState } from "react";
import { MediaImage } from "@/components/media-image";
import { getDictionary, LOCALE_LABELS, LOCALES } from "../../i18n/config";
import type { CatalogBrand } from "../../lib/api";
import { brandLabel, discoveryText, groupBrands } from "../../lib/discovery";
import { localizedOverride, storefrontHref } from "../../lib/home-layout";
import { resolveMediaUrl } from "../../lib/media";
import { useCart } from "../cart/cart-context";
import { ImageControl, InlineLink, InlineText, RegionSettings } from "../preview/inline-fields";
import { useVisualPreview } from "../preview/visual-preview";
import { StoreSearch } from "./store-search";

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
  brands,
}: {
  announcement?: string;
  brands: CatalogBrand[];
}): ReactElement {
  const pathname = usePathname();
  const { locale, currency, totalUnits, quote, wishlistSlugs, openDrawer } = useCart();
  const copy = getDictionary(locale);
  const { layout, theme, active: preview, editable, selectedRegion } = useVisualPreview();
  const editingNavigation = preview && selectedRegion.startsWith(NAVIGATION_REGION);
  const header = layout.header;
  const localizedAnnouncement =
    locale === "zh" ? theme?.topbar_zh : locale === "en" ? theme?.topbar_en : "";
  const visibleAnnouncement = theme ? (localizedAnnouncement ?? "") : announcement;

  const label = (key: Exclude<FieldKey<"header">, "logo_key">, fallback: string) =>
    localizedOverride(header.copy?.[key], locale, fallback);
  const text = (key: Exclude<FieldKey<"header">, "logo_key">, fallback: string) => (
    <InlineText field={{ scope: "header", key }} value={label(key, fallback)} label={fallback} />
  );
  const accountLabel = { zh: "我的账户", en: "My account", ja: "マイアカウント", ko: "내 계정" }[
    locale
  ];
  const logo = (
    <MediaImage
      sizes="(min-width: 640px) 175px, 150px"
      loading="eager"
      src={resolveMediaUrl(header.logo_key || "brand/cigar-wharf-logo.png")}
      alt="CIGAR WHARF · 雪茄码头"
      width={250}
      height={80}
      className="h-12 w-auto sm:h-14"
    />
  );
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

  const hasMegaMenu = brands.length > 0;
  const navigation = headerNavItems(header).filter((item) => {
    if (!item.enabled) return false;
    if (item.kind === "brand") return brands.some((brand) => brand.name === item.brand_name);
    return item.kind !== "cigar_menu" || hasMegaMenu;
  });
  const menuVisible = navigation.some((item) => item.kind === "cigar_menu");
  const drawerVisible = mobileMenuOpen || editingNavigation;
  const renderNavEntry = (item: HeaderNavItem, mobile: boolean): ReactElement => {
    const region = NAVIGATION_REGION + item.id;

    const label = headerNavLabel(item, locale);
    const caption = (
      <InlineText
        field={{ scope: "navigation", itemId: item.id, key: "label" }}
        value={label}
        label={locale === "zh" ? "导航名称" : "Navigation label"}
      />
    );
    const selected = editingNavigation && selectedRegion === region;
    const style = `${mobile ? "rounded-lg bg-[var(--store-main)] px-3.5 py-2.5" : "max-w-44 truncate py-0.5 transition hover:text-[#dcba83]"} ${selected ? "outline-2 outline-offset-2 outline-[#dcba83]" : ""}`;
    if (item.kind === "cigar_menu") {
      return (
        <button
          key={item.id}
          type="button"
          data-editor-region={region}
          aria-expanded={megaOpen}
          onMouseEnter={mobile || preview ? undefined : openMegaMenu}
          onClick={(event) => {
            if (!mobile && !preview && event.detail > 0) openMegaMenu();
            else setMegaOpen((open) => !open);
          }}
          className={`${style} inline-flex cursor-pointer items-center gap-1 text-[#dcba83]`}
        >
          {caption}
          <ChevronDown className="motion-chevron h-4 w-4" aria-hidden="true" />
        </button>
      );
    }
    const path =
      item.kind === "brand"
        ? `/shop?brand=${encodeURIComponent(item.brand_name ?? "")}`
        : (item.href ?? "");
    // An unfinished URL in a live draft is selectable while its field is being edited.
    const validPath = path.startsWith("/") && !path.startsWith("//") && !path.includes("\\");
    const href =
      validPath || (path.startsWith("https://") && URL.canParse(path))
        ? storefrontHref(path, locale)
        : "#";
    if (editable && item.kind === "link")
      return (
        <InlineLink
          key={item.id}
          region={region}
          field={{ scope: "navigation", itemId: item.id, key: "href" }}
          href={path}
          locale={locale}
          className={mobile ? style : "inline-flex items-center py-0.5"}
        >
          {caption}
        </InlineLink>
      );
    return (
      <Link
        key={item.id}
        data-editor-region={region}
        href={href}
        title={label}
        onClick={() => {
          setMobileMenuOpen(false);
          setMegaOpen(false);
        }}
        className={style}
      >
        {caption}
      </Link>
    );
  };

  const brandLinks = Array.from(groupBrands(brands), ([letter, group]) => (
    <section key={letter} className="mb-4 break-inside-avoid">
      <h3 className="mb-1 border-b border-current/15 pb-1 text-sm font-bold">{letter}</h3>
      {group.map((brand) => (
        <Link
          key={brand.name}
          href={`/${locale}/shop?brand=${encodeURIComponent(brand.name)}`}
          className="block rounded py-1.5 text-sm hover:underline focus-visible:underline"
          onClick={() => {
            setMegaOpen(false);
            setMobileMenuOpen(false);
          }}
        >
          {brandLabel(brand, locale)}
          {brand.name_en && brand.name_en !== brandLabel(brand, locale) && (
            <small className="block opacity-75">{brand.name_en}</small>
          )}
        </Link>
      ))}
    </section>
  ));
  const languageOptions = LOCALES.map((code) => ({
    code,
    label: LOCALE_LABELS[code],
    href: buildLocaleHref(pathname, locale, code),
  }));

  return (
    <header className="sticky top-0 z-40 shadow-[0_8px_24px_rgba(10,23,45,0.2)]">
      {/* Row 1: #0a172d Compact Utility & Locale/Currency Bar */}
      <div className={`bg-[var(--store-top)] text-white ${header.show_topbar ? "" : "hidden"}`}>
        <div className="mc-container flex min-h-9 flex-wrap items-center justify-between gap-2 py-1 text-xs">
          <p className="flex items-center gap-1.5 font-medium tracking-wide text-[#e8e2d5]">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#dcba83]" aria-hidden="true" />
            <span>{text("announcement", visibleAnnouncement || copy.topbarLeft)}</span>
          </p>

          <div className="flex items-center gap-3">
            {header.show_account ? (
              <Link
                href={`/${locale}/account`}
                className="rounded px-1.5 py-1 text-slate-200 hover:bg-white/10 hover:text-[#dcba83]"
              >
                {text("account", accountLabel)}
              </Link>
            ) : null}
            {header.show_order_tracking ? (
              <Link
                href={`/${locale}/orders/track`}
                className="hidden items-center gap-1 rounded px-1.5 py-1 text-slate-200 hover:bg-white/10 hover:text-[#dcba83] sm:inline-flex"
              >
                <PackageSearch className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{text("tracking", copy.trackOrder)}</span>
              </Link>
            ) : null}
            {header.show_language ? (
              <LanguageMenu
                label="Language"
                current={locale}
                options={languageOptions}
                variant="dark"
              />
            ) : null}
          </div>
        </div>
      </div>

      {/* Row 2: #222f4c Brand Crest, Search & Equal-Height Utility Controls */}
      <div className="border-b border-white/10 bg-[var(--store-main)] text-white">
        <div className="mc-container flex min-h-[68px] flex-wrap lg:flex-nowrap items-center justify-between gap-4 py-2">
          {header.show_search && (
            <StoreSearch
              key={pathname}
              brands={brands}
              locale={locale}
              currency={currency}
              placeholder={label("search", discoveryText[locale].search)}
              inlinePlaceholder={
                editable ? text("search", discoveryText[locale].search) : undefined
              }
              onOpen={() => {
                setMegaOpen(false);
                setMobileMenuOpen(false);
              }}
            />
          )}
          {/* Mobile Menu Trigger */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-expanded={drawerVisible}
            data-editor-region={NAVIGATION_REGION}
            data-inline-control={preview ? "" : undefined}
            aria-label="Toggle navigation menu"
            className="kc-pressable inline-flex h-11 w-11 items-center justify-center rounded-xl border border-white/20 text-white hover:border-[#dcba83] hover:text-[#dcba83] lg:hidden"
          >
            {drawerVisible ? (
              <X className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Menu className="h-5 w-5" aria-hidden="true" />
            )}
          </button>

          {/* Center: CIGAR WHARF anchor-and-cigar emblem */}
          {editable ? (
            <div className="relative flex shrink-0 items-center justify-center">
              {logo}
              <ImageControl
                field={{ scope: "header", key: "logo_key" }}
                label={locale === "zh" ? "更换店铺标志" : "Replace store logo"}
              />
            </div>
          ) : (
            <Link
              href={`/${locale}`}
              className="flex shrink-0 items-center justify-center transition hover:opacity-95"
            >
              {logo}
            </Link>
          )}

          {/* Right: Equal-height (h-12 on desktop matching GlassSearch) Wishlist & Bag */}
          <div className="flex items-center justify-end gap-2.5 lg:w-full lg:max-w-sm">
            {header.show_wishlist ? (
              <Link
                href={`/${locale}/wishlist`}
                className="relative inline-flex h-11 items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3.5 text-xs font-semibold text-slate-100 transition hover:border-[#dcba83]/60 hover:bg-white/10 hover:text-[#dcba83] lg:h-12"
                aria-label={label("wishlist", copy.wishlistLabel)}
              >
                <Heart className="h-4 w-4 text-[#dcba83]" aria-hidden="true" />
                <span className="hidden sm:inline">{text("wishlist", copy.wishlistLabel)}</span>
                {wishlistSlugs.length > 0 ? (
                  <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[#dcba83] px-1.5 text-xs font-bold text-[#0f2140] tabular-nums">
                    {wishlistSlugs.length}
                  </span>
                ) : null}
              </Link>
            ) : null}

            <button
              type="button"
              aria-label={`${label("cart", copy.cartLabel)} (${totalUnits})`}
              aria-haspopup="dialog"
              onClick={openDrawer}
              className="kc-pressable inline-flex h-11 cursor-pointer items-center gap-2 rounded-full border border-[#dcba83]/50 bg-[var(--store-nav)] px-4 text-xs font-bold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] transition hover:border-[#dcba83] hover:bg-[#dcba83] hover:text-[#0f2140] lg:h-12"
            >
              <ShoppingBag className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">{text("cart", copy.cartLabel)}</span>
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
        data-editor-region={NAVIGATION_REGION}
        className={`relative hidden border-b border-[#dcba83]/20 bg-[var(--store-nav)] text-white ${navigation.length ? "lg:block" : ""}`}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) setMegaOpen(false);
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape" && megaOpen) {
            event.currentTarget.querySelector<HTMLButtonElement>("button[aria-expanded]")?.focus();
            setMegaOpen(false);
          }
        }}
        onMouseLeave={scheduleCloseMegaMenu}
        onMouseEnter={() => {
          if (megaOpen && closeTimerRef.current !== null) {
            window.clearTimeout(closeTimerRef.current);
            closeTimerRef.current = null;
          }
        }}
      >
        <div className="mc-container flex flex-wrap items-center justify-center gap-x-7 gap-y-1 py-2 text-sm font-semibold tracking-[0.04em]">
          {navigation.map((item) => renderNavEntry(item, false))}
          <RegionSettings
            region={NAVIGATION_REGION}
            label={locale === "zh" ? "导航设置" : "Navigation settings"}
          />
        </div>

        {/* Mega-Menu Dropdown */}
        {menuVisible ? (
          <div
            data-open={megaOpen}
            inert={!megaOpen}
            className="motion-dropdown absolute inset-x-0 top-full border-t border-[#dcba83]/25 bg-white text-[#0f2140] shadow-[0_24px_48px_rgba(10,23,45,0.18)]"
          >
            <div className="mc-container max-h-[60vh] overflow-y-auto columns-4 gap-8 py-6 xl:columns-6">
              {brandLinks}
            </div>
          </div>
        ) : null}
      </nav>

      {/* Mobile Navigation Drawer */}
      {drawerVisible ? (
        <nav
          aria-label="Mobile navigation"
          data-editor-region={NAVIGATION_REGION}
          className="motion-enter border-t border-white/10 bg-[var(--store-nav)] px-4 pb-5 pt-3 text-white lg:hidden"
        >
          <div className="grid grid-cols-2 gap-2 text-sm font-medium">
            {navigation.map((item) => renderNavEntry(item, true))}
            <RegionSettings
              region={NAVIGATION_REGION}
              label={locale === "zh" ? "导航设置" : "Navigation settings"}
            />
            {menuVisible && megaOpen ? (
              <div className="col-span-2 max-h-[45dvh] overflow-y-auto columns-2 gap-5 border-y border-white/20 px-2 py-2">
                {brandLinks}
              </div>
            ) : null}
            {header.show_order_tracking ? (
              <Link
                href={`/${locale}/orders/track`}
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg bg-[var(--store-main)] px-3.5 py-2.5"
              >
                {text("tracking", copy.trackOrder)}
              </Link>
            ) : null}
          </div>
        </nav>
      ) : null}
    </header>
  );
}
