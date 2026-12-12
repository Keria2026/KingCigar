"use client";

import {
  type HeaderNavItem,
  headerNavItems,
  headerNavLabel,
  NAVIGATION_REGION,
} from "@repo/api-client/navigation";
import type { FieldKey } from "@repo/api-client/storefront-fields";
import { formatMinorAmount, LanguageMenu, Select } from "@repo/ui";
import { ChevronDown, Heart, Menu, PackageSearch, ShieldCheck, ShoppingBag, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { type ReactElement, useEffect, useRef, useState } from "react";
import { MediaImage } from "@/components/media-image";
import { getDictionary, LOCALE_LABELS, LOCALES } from "../../i18n/config";
import type { CatalogBrand, CatalogOrigin } from "../../lib/api";
import { currencyOptions } from "../../lib/currency";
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
 * Currency selector, path-preserving locale switcher, and hover-intent mega-menu.
 */
export function SiteHeader({
  announcement = "",
  brands,
  origins,
}: {
  announcement?: string;
  brands: CatalogBrand[];
  origins: CatalogOrigin[];
}): ReactElement {
  const pathname = usePathname();
  const query = useSearchParams();
  const {
    locale,
    currency,
    changingCurrency,
    selectCurrency,
    totalUnits,
    quote,
    wishlistSlugs,
    openDrawer,
  } = useCart();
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
  const logo = (
    <MediaImage
      sizes="(min-width: 640px) 175px, 150px"
      loading="eager"
      src={resolveMediaUrl(header.logo_key || "brand/cigar-wharf-logo.png")}
      alt="CIGAR WHARF · 雪茄码头"
      width={250}
      height={80}
      className="h-auto max-h-11 w-auto object-contain lg:max-h-14"
    />
  );
  type Directory = "cigar_menu" | "origin_menu";
  const [menu, setMenu] = useState<Directory | null>(null);
  const headerRef = useRef<HTMLElement>(null);
  const mobileTrigger = useRef<HTMLButtonElement>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const dismiss = () => {
    setMobileMenuOpen(false);
    setMenu(null);
  };
  const closeTimerRef = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
    },
    [],
  );

  useEffect(() => {
    if (!mobileMenuOpen && !menu) return;
    function outside(event: Event) {
      if (event.target instanceof Node && !headerRef.current?.contains(event.target)) {
        setMobileMenuOpen(false);
        setMenu(null);
      }
    }
    function handleEscape(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      if (mobileMenuOpen) {
        setMobileMenuOpen(false);
        mobileTrigger.current?.focus();
      } else {
        headerRef.current
          ?.querySelector<HTMLButtonElement>('nav button[aria-expanded="true"]')
          ?.focus();
      }
      setMenu(null);
    }
    const breakpoint = window.matchMedia("(min-width: 1024px)");
    function reset() {
      setMenu(null);
      setMobileMenuOpen(false);
    }
    breakpoint.addEventListener("change", reset);
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      breakpoint.removeEventListener("change", reset);
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [menu, mobileMenuOpen]);

  const openMegaMenu = (kind: Directory): void => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    setMenu(kind);
  };

  const scheduleCloseMegaMenu = (): void => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
    }
    closeTimerRef.current = window.setTimeout(() => {
      setMenu(null);
      closeTimerRef.current = null;
    }, 140);
  };

  const navigation = headerNavItems(header).filter((item) => {
    if (!item.enabled) return false;
    if (item.kind === "brand") return brands.some((brand) => brand.name === item.brand_name);
    if (item.kind === "origin_menu") return origins.length > 0;
    return item.kind !== "cigar_menu" || brands.length > 0;
  });
  const shop = navigation.find((item) => item.kind === "link" && item.href === "/shop");
  const mobileItems = navigation.filter((item) => item !== shop);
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
    const style = `${mobile ? "flex min-h-12 min-w-0 items-center rounded-lg border border-white/10 bg-[var(--store-main)] px-3 py-2 text-left wrap-anywhere active:bg-white/15" : "max-w-44 truncate py-0.5 transition hover:text-[#dcba83]"} ${selected ? "outline-2 outline-offset-2 outline-[#dcba83]" : ""}`;
    const { kind } = item;
    if (kind === "cigar_menu" || kind === "origin_menu") {
      return (
        <button
          key={item.id}
          type="button"
          data-editor-region={region}
          aria-expanded={menu === kind}
          aria-controls={mobile ? "mobile-directory" : "desktop-directory"}
          onPointerEnter={
            mobile || preview
              ? undefined
              : (event) => {
                  if (event.pointerType === "mouse") openMegaMenu(kind);
                }
          }
          onClick={(event) => {
            if (
              !mobile &&
              !preview &&
              event.detail > 0 &&
              window.matchMedia("(hover: hover)").matches
            )
              openMegaMenu(kind);
            else setMenu((current) => (current === kind ? null : kind));
          }}
          className={`${style} inline-flex cursor-pointer items-center gap-1 ${mobile ? "justify-between" : ""} ${menu === kind ? "text-[#f3d59f] border-[#dcba83]/55" : "text-[#dcba83]"}`}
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
        onClick={dismiss}
        onPointerEnter={mobile ? undefined : () => setMenu(null)}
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
          className="block min-h-11 wrap-anywhere rounded py-2.5 text-sm hover:underline focus-visible:underline lg:min-h-0 lg:py-1.5"
          onClick={dismiss}
        >
          {brandLabel(brand, locale)}
          {brand.name_en && brand.name_en !== brandLabel(brand, locale) && (
            <small className="block opacity-75">{brand.name_en}</small>
          )}
        </Link>
      ))}
    </section>
  ));
  const directory =
    menu === "origin_menu" ? (
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-5">
        {origins.map((origin) => (
          <Link
            key={origin.code}
            onClick={dismiss}
            href={`/${locale}/shop?origin=${encodeURIComponent(origin.code)}`}
            className="flex min-h-12 min-w-0 items-center justify-between gap-1 rounded-lg border border-current/15 px-3 py-2 text-sm hover:bg-current/5 focus-visible:underline"
          >
            <span className="wrap-anywhere">{origin.label || origin.code}</span>
            <span className="text-xs tabular-nums opacity-80">{origin.product_count}</span>
          </Link>
        ))}
      </div>
    ) : (
      <div className="columns-2 gap-5 lg:columns-4 lg:gap-8 xl:columns-6">{brandLinks}</div>
    );
  const languageOptions = LOCALES.map((code) => ({
    code,
    label: LOCALE_LABELS[code],
    href:
      buildLocaleHref(pathname, locale, code) +
      (pathname === `/${locale}/shop` && query.size ? `?${query}` : ""),
  }));

  return (
    <header
      ref={headerRef}
      data-utility={header.show_topbar}
      className="store-header sticky top-0 z-40 shadow-[0_4px_14px_rgba(10,23,45,0.12)]"
    >
      {/* Row 1: #0a172d Compact Utility & Locale/Currency Bar */}
      <div className={`bg-[var(--store-top)] text-white ${header.show_topbar ? "" : "hidden"}`}>
        <div className="mc-container store-utility flex min-h-9 flex-wrap items-center justify-between gap-2 py-1 text-xs">
          <p className="hidden lg:flex items-center gap-1.5 font-medium tracking-wide text-[#e8e2d5]">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#dcba83]" aria-hidden="true" />
            <span>{text("announcement", visibleAnnouncement || copy.topbarLeft)}</span>
          </p>

          <div className="store-tools ml-auto flex items-center justify-end gap-1 lg:gap-3">
            {header.show_account ? (
              <Link
                onClick={dismiss}
                href={`/${locale}/account`}
                className="mr-auto flex min-w-0 items-center rounded px-1 py-1 text-slate-200 hover:bg-white/10 hover:text-[#dcba83]"
              >
                {text("account", copy.accountLabel)}
              </Link>
            ) : null}
            {header.show_order_tracking ? (
              <Link
                href={`/${locale}/orders/track`}
                className="hidden items-center gap-1 rounded px-1.5 py-1 text-slate-200 hover:bg-white/10 hover:text-[#dcba83] lg:inline-flex"
              >
                <PackageSearch className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{text("tracking", copy.trackOrder)}</span>
              </Link>
            ) : null}
            <Select
              size="sm"
              tone="dark"
              ariaLabel={{ zh: "计价币种", en: "Currency", ja: "表示通貨", ko: "통화" }[locale]}
              value={currency}
              onValueChange={selectCurrency}
              disabled={changingCurrency}
              options={currencyOptions}
              className="w-[6.75rem] shrink-0 rounded-full border-white/15 bg-white/5 font-semibold tabular-nums hover:bg-white/10"
            />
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
        <div className="mc-container store-masthead flex lg:min-h-[68px] items-center justify-between gap-4 py-2">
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
              onOpen={dismiss}
            />
          )}
          {/* Mobile Menu Trigger */}
          <button
            type="button"
            ref={mobileTrigger}
            aria-controls="mobile-navigation"
            onClick={() => {
              setMenu(null);
              setMobileMenuOpen((prev) => !prev);
            }}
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
            <div className="store-logo relative flex min-w-0 items-center justify-center">
              {logo}
              <ImageControl
                field={{ scope: "header", key: "logo_key" }}
                label={locale === "zh" ? "更换店铺标志" : "Replace store logo"}
              />
            </div>
          ) : (
            <Link
              href={`/${locale}`}
              onClick={dismiss}
              className="store-logo flex min-w-0 items-center justify-center transition hover:opacity-95"
            >
              {logo}
            </Link>
          )}

          {/* Right: Equal-height (h-12 on desktop matching GlassSearch) Wishlist & Bag */}
          <div className="store-actions flex items-center justify-end gap-1 lg:gap-2.5 lg:w-full lg:max-w-sm">
            {header.show_wishlist ? (
              <Link
                onClick={dismiss}
                href={`/${locale}/wishlist`}
                className="relative inline-flex h-11 items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3.5 text-xs font-semibold text-slate-100 transition hover:border-[#dcba83]/60 hover:bg-white/10 hover:text-[#dcba83] lg:h-12"
                aria-label={label("wishlist", copy.wishlistLabel)}
              >
                <Heart className="h-4 w-4 text-[#dcba83]" aria-hidden="true" />
                <span className="hidden lg:inline">{text("wishlist", copy.wishlistLabel)}</span>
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
              onClick={() => {
                dismiss();
                openDrawer();
              }}
              className="kc-pressable inline-flex h-11 cursor-pointer items-center gap-2 rounded-full border border-[#dcba83]/50 bg-[var(--store-nav)] px-4 text-xs font-bold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] transition hover:border-[#dcba83] hover:bg-[#dcba83] hover:text-[#0f2140] lg:h-12"
            >
              <ShoppingBag className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="hidden lg:inline">{text("cart", copy.cartLabel)}</span>
              {quote ? (
                <span className="hidden font-mono text-xs tabular-nums lg:inline">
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
          if (!event.currentTarget.contains(event.relatedTarget)) setMenu(null);
        }}
        onMouseLeave={scheduleCloseMegaMenu}
        onMouseEnter={() => {
          if (menu && closeTimerRef.current !== null) {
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

        <div
          id="desktop-directory"
          data-open={!!menu}
          inert={!menu}
          className="motion-dropdown absolute inset-x-0 top-full border-t border-[#dcba83]/25 bg-white text-[#0f2140] shadow-[0_24px_48px_rgba(10,23,45,0.18)]"
        >
          <div className="mc-container max-h-[60dvh] overflow-y-auto overscroll-contain py-6">
            {directory}
          </div>
        </div>
      </nav>

      {mobileMenuOpen && !editingNavigation && (
        <button
          type="button"
          tabIndex={-1}
          aria-label={
            { zh: "关闭导航", en: "Close navigation", ja: "メニューを閉じる", ko: "메뉴 닫기" }[
              locale
            ]
          }
          onClick={dismiss}
          className="absolute inset-x-0 top-full h-dvh bg-[#0a172d]/30 lg:hidden"
        />
      )}
      <nav
        aria-label="Mobile navigation"
        id="mobile-navigation"
        data-editor-region={NAVIGATION_REGION}
        data-open={drawerVisible}
        inert={!drawerVisible}
        className="motion-dropdown absolute inset-x-0 top-full max-h-[calc(100dvh-100%)] overflow-y-auto overscroll-contain border-t border-white/10 bg-[var(--store-nav)] text-white shadow-xl lg:hidden"
      >
        {drawerVisible && (
          <div className="mc-container grid grid-cols-2 gap-2 py-3 text-sm font-medium">
            {mobileItems.map((item) => renderNavEntry(item, true))}
            <RegionSettings
              region={NAVIGATION_REGION}
              label={locale === "zh" ? "导航设置" : "Navigation settings"}
            />
            <div
              id="mobile-directory"
              className={
                menu
                  ? "col-span-2 max-h-[min(34dvh,20rem)] overflow-y-auto overscroll-contain border-y border-white/15 py-2"
                  : "hidden"
              }
            >
              {menu && directory}
            </div>
            {header.show_order_tracking && (
              <Link
                href={`/${locale}/orders/track`}
                onClick={dismiss}
                className="col-start-1 flex min-h-12 items-center gap-1.5 rounded-lg border border-white/15 px-3 py-2"
              >
                <PackageSearch className="size-4 shrink-0 text-[#dcba83]" aria-hidden="true" />
                {text("tracking", copy.trackOrder)}
              </Link>
            )}
            {shop && (
              <div className="col-start-2 grid min-w-0 [&>a]:justify-center [&>a]:border-[#dcba83]/50 [&>a]:text-[#f2d29b]">
                {renderNavEntry(shop, true)}
              </div>
            )}
            {header.show_topbar && (
              <p className="col-span-2 mt-1 flex items-center gap-2 wrap-anywhere px-1 py-1 text-xs leading-relaxed text-slate-300">
                <ShieldCheck aria-hidden="true" className="size-4 shrink-0 text-[#dcba83]" />
                {text("announcement", visibleAnnouncement || copy.topbarLeft)}
              </p>
            )}
          </div>
        )}
      </nav>
    </header>
  );
}
