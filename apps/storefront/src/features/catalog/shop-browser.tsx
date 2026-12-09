"use client";

import { RangeSlider } from "@repo/liquid-glass";
import { Button, Checkbox, EmptyState, formatMinorAmount, Select } from "@repo/ui";
import { Filter, RotateCcw, Search, SlidersHorizontal, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, type ReactElement, useId, useMemo, useState, useTransition } from "react";
import { getDictionary, type StoreLocale } from "../../i18n/config";
import type { FilterFacetsDTO, ProductCardDTO } from "../../lib/api";
import { ProductCard } from "./product-card";
import { StrengthDots } from "./strength-dots";

export interface ShopFilterState {
  q: string;
  brand: string;
  origin: string;
  vitola: string;
  strength: number;
  onSale: boolean;
  newOnly: boolean;
  sort: string;
}

const ORIGIN_LABELS_ZH: Record<string, string> = {
  CU: "古巴",
  DO: "多米尼加",
  NI: "尼加拉瓜",
  HN: "洪都拉斯",
  FR: "法国",
  CH: "瑞士",
  MX: "墨西哥",
  EC: "厄瓜多尔",
  CR: "哥斯达黎加",
  US: "美国",
  IT: "意大利",
};

const ORIGIN_LABELS_EN: Record<string, string> = {
  CU: "Cuba",
  DO: "Dominican Republic",
  NI: "Nicaragua",
  HN: "Honduras",
  FR: "France",
  CH: "Switzerland",
  MX: "Mexico",
  EC: "Ecuador",
  CR: "Costa Rica",
  US: "United States",
  IT: "Italy",
};

const ORIGIN_LABELS_JA: Record<string, string> = {
  CU: "キューバ",
  DO: "ドミニカ共和国",
  NI: "ニカラグア",
  HN: "ホンジュラス",
  FR: "フランス",
  CH: "スイス",
  MX: "メキシコ",
  EC: "エクアドル",
  CR: "コスタリカ",
  US: "アメリカ",
  IT: "イタリア",
};

const ORIGIN_LABELS_KO: Record<string, string> = {
  CU: "쿠바",
  DO: "도미니카 공화국",
  NI: "니카라과",
  HN: "온두라스",
  FR: "프랑스",
  CH: "스위스",
  MX: "멕시코",
  EC: "에콰도르",
  CR: "코스타리카",
  US: "미국",
  IT: "이탈리아",
};

function formatOriginName(code: string, locale: StoreLocale): string {
  const upper = code.trim().toUpperCase();
  if (locale === "zh") {
    return ORIGIN_LABELS_ZH[upper] ?? code;
  }
  if (locale === "ja") {
    return ORIGIN_LABELS_JA[upper] ?? code;
  }
  if (locale === "ko") {
    return ORIGIN_LABELS_KO[upper] ?? code;
  }
  return ORIGIN_LABELS_EN[upper] ?? code;
}

/**
 * Faceted luxury cigar catalog browser with localized origin labels, Radix Checkbox/Select,
 * removable filter chips, WebGL2 RangeSlider budget filter, mobile filter toggle, and transition feedback.
 */
export function ShopBrowser({
  locale,
  title,
  subtitle,
  basePath,
  products,
  facets,
  filters,
  collectionLinks,
}: {
  locale: StoreLocale;
  title: string;
  subtitle: string;
  basePath: string;
  products: ProductCardDTO[];
  facets: FilterFacetsDTO;
  filters: ShopFilterState;
  collectionLinks?: { slug: string; label: string }[];
}): ReactElement {
  const router = useRouter();
  const copy = getDictionary(locale);
  const maxBudgetLabel =
    locale === "zh"
      ? "预算上限"
      : locale === "ja"
        ? "予算上限"
        : locale === "ko"
          ? "최대 예산"
          : "Max budget";
  const maxShortLabel =
    locale === "zh" ? "预算上限" : locale === "ja" ? "上限" : locale === "ko" ? "상한" : "Max";
  const anyLabel =
    locale === "zh" ? "不限" : locale === "ja" ? "指定なし" : locale === "ko" ? "제한 없음" : "Any";
  const updatingLabel =
    locale === "zh"
      ? "正在更新目录…"
      : locale === "ja"
        ? "カタログを更新中…"
        : locale === "ko"
          ? "목록 업데이트 중…"
          : "Updating…";
  const searchInputId = useId();
  const [searchInput, setSearchInput] = useState(filters.q);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [isPending, startTransition] = useTransition();

  // Compute integer budget ceiling from displayed catalog currency (strict zero-float arithmetic).
  const displayCurrency = products[0]?.currency ?? "CNY";
  const maxCatalogMinor = useMemo(
    () => products.reduce((highest, item) => Math.max(highest, item.sale_price_minor), 0),
    [products],
  );
  const maxCatalogMajor = useMemo(() => {
    if (maxCatalogMinor <= 0) return 0;
    const rawMajor = Math.ceil(maxCatalogMinor / 100);
    return Math.ceil(rawMajor / 50) * 50;
  }, [maxCatalogMinor]);

  const [budgetCapMajor, setBudgetCapMajor] = useState<number | null>(null);
  const effectiveBudgetCap =
    budgetCapMajor !== null && maxCatalogMajor > 0 && budgetCapMajor < maxCatalogMajor
      ? budgetCapMajor
      : null;

  const visibleProducts = useMemo(() => {
    if (effectiveBudgetCap === null) {
      return products;
    }
    const maxMinor = effectiveBudgetCap * 100;
    return products.filter((item) => item.sale_price_minor <= maxMinor);
  }, [products, effectiveBudgetCap]);

  const navigateWith = (next: Partial<ShopFilterState>): void => {
    const merged: ShopFilterState = { ...filters, ...next };
    const params = new URLSearchParams();
    if (merged.q.trim()) {
      params.set("q", merged.q.trim());
    }
    if (merged.brand) {
      params.set("brand", merged.brand);
    }
    if (merged.origin) {
      params.set("origin", merged.origin);
    }
    if (merged.vitola) {
      params.set("vitola", merged.vitola);
    }
    if (merged.strength > 0) {
      params.set("strength", String(merged.strength));
    }
    if (merged.onSale) {
      params.set("on_sale", "1");
    }
    if (merged.newOnly) {
      params.set("new", "1");
    }
    if (merged.sort && merged.sort !== "featured") {
      params.set("sort", merged.sort);
    }
    const qs = params.toString();
    startTransition(() => {
      router.push(qs ? `${basePath}?${qs}` : basePath);
    });
  };

  const resetAllFilters = (): void => {
    setSearchInput("");
    setBudgetCapMajor(null);
    startTransition(() => {
      router.push(basePath);
    });
  };

  const handleSearchSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    navigateWith({ q: searchInput });
  };

  const activeChips: Array<{ id: string; label: string; onRemove: () => void }> = [];
  if (filters.q) {
    activeChips.push({
      id: "q",
      label: `${copy.shop.searchLabel}: ${filters.q}`,
      onRemove: () => {
        setSearchInput("");
        navigateWith({ q: "" });
      },
    });
  }
  if (filters.origin) {
    activeChips.push({
      id: "origin",
      label: `${copy.shop.originLabel}: ${formatOriginName(filters.origin, locale)}`,
      onRemove: () => navigateWith({ origin: "" }),
    });
  }
  if (filters.brand) {
    activeChips.push({
      id: "brand",
      label: `${copy.shop.brandLabel}: ${filters.brand}`,
      onRemove: () => navigateWith({ brand: "" }),
    });
  }
  if (filters.vitola) {
    activeChips.push({
      id: "vitola",
      label: `${copy.shop.vitolaLabel}: ${filters.vitola}`,
      onRemove: () => navigateWith({ vitola: "" }),
    });
  }
  if (filters.strength > 0) {
    activeChips.push({
      id: "strength",
      label: `${copy.shop.strengthLabel}: ${filters.strength}+`,
      onRemove: () => navigateWith({ strength: 0 }),
    });
  }
  if (filters.onSale) {
    activeChips.push({
      id: "onSale",
      label: copy.shop.onSaleOnly,
      onRemove: () => navigateWith({ onSale: false }),
    });
  }
  if (filters.newOnly) {
    activeChips.push({
      id: "newOnly",
      label: copy.shop.newOnlyLabel,
      onRemove: () => navigateWith({ newOnly: false }),
    });
  }
  if (effectiveBudgetCap !== null) {
    activeChips.push({
      id: "budget",
      label: `${maxShortLabel}: ${formatMinorAmount(effectiveBudgetCap * 100, displayCurrency, locale)}`,
      onRemove: () => setBudgetCapMajor(null),
    });
  }

  return (
    <div>
      {/* Title Header Band */}
      <section className="bg-[#203156] py-10 text-white">
        <div className="mc-container">
          <nav
            aria-label="Breadcrumb"
            className="mb-3 flex items-center gap-2 text-xs text-[#dcba83]"
          >
            <Link href={`/${locale}`} className="hover:underline">
              {copy.shop.breadcrumbHome}
            </Link>
            <span aria-hidden="true">/</span>
            <span className="min-w-0 wrap-anywhere text-slate-200">{title}</span>
          </nav>
          <h1 className="wrap-anywhere font-serif text-3xl font-semibold tracking-wide text-white sm:text-4xl">
            {title}
          </h1>
          {subtitle ? (
            <p className="mt-2 max-w-2xl wrap-anywhere text-sm leading-relaxed text-slate-200">
              {subtitle}
            </p>
          ) : null}
        </div>
      </section>

      <div className="mc-container py-8">
        {/* Mobile Filter Trigger */}
        <div className="mb-4 flex items-center justify-between gap-3 lg:hidden">
          <Button
            variant="secondary"
            size="sm"
            aria-expanded={mobileFiltersOpen}
            onClick={() => setMobileFiltersOpen((prev) => !prev)}
          >
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
            <span>{copy.shop.filterHeading}</span>
            {activeChips.length > 0 ? (
              <span className="rounded-full bg-[#0f2140] px-1.5 py-0.5 text-xs font-bold text-[#dcba83] tabular-nums">
                {activeChips.length}
              </span>
            ) : null}
          </Button>
          <p className="text-sm font-semibold text-[#0f2140] tabular-nums">
            {visibleProducts.length} {copy.shop.resultsCount}
          </p>
        </div>

        <div className="grid gap-8 lg:grid-cols-12">
          {/* Left Filter Sidebar (collapsible on mobile, persistent on desktop) */}
          <aside
            className={`space-y-6 lg:col-span-3 ${mobileFiltersOpen ? "block" : "hidden lg:block"}`}
          >
            <div className="rounded-xl border border-[#e5e1d8] bg-[#faf8f4] p-4.5">
              <div className="flex items-center justify-between border-b border-[#e5e1d8] pb-3">
                <h2 className="flex items-center gap-2 font-serif text-base font-semibold text-[#0f2140]">
                  <Filter className="h-4 w-4 text-[#7c6131]" aria-hidden="true" />
                  <span>{copy.shop.filterHeading}</span>
                </h2>
                {activeChips.length > 0 ? (
                  <button
                    type="button"
                    onClick={resetAllFilters}
                    className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-[#1e3872] hover:text-[#ab0000]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{copy.shop.clearFilters}</span>
                  </button>
                ) : null}
              </div>

              {/* Keyword search inside catalog */}
              <form onSubmit={handleSearchSubmit} className="mt-4">
                <label
                  htmlFor={searchInputId}
                  className="block text-xs font-bold tracking-wider text-[#0f2140]"
                >
                  {copy.shop.searchLabel}
                </label>
                <div className="mt-1.5 flex gap-1.5">
                  <input
                    id={searchInputId}
                    type="search"
                    value={searchInput}
                    onChange={(event) => setSearchInput(event.target.value)}
                    placeholder={copy.searchPlaceholder}
                    className="min-h-10 w-full rounded-lg border border-[#d6d0c4] bg-white px-3 text-sm text-[#0f2140] focus:border-[#0f2140] focus:outline-none"
                  />
                  <Button
                    type="submit"
                    size="sm"
                    aria-label={copy.searchButton}
                    className="min-h-10 shrink-0 px-3"
                  >
                    <Search className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </div>
              </form>

              {/* Quick Boolean Flags */}
              <div className="mt-4 space-y-1 border-t border-[#e8e3d9] pt-4">
                <Checkbox
                  className="flex w-full"
                  checked={filters.onSale}
                  onCheckedChange={(checked) => navigateWith({ onSale: checked })}
                  label={copy.shop.onSaleOnly}
                />
                <Checkbox
                  className="flex w-full"
                  checked={filters.newOnly}
                  onCheckedChange={(checked) => navigateWith({ newOnly: checked })}
                  label={copy.shop.newOnlyLabel}
                />
              </div>

              {/* Liquid Glass Budget Cap Slider */}
              {maxCatalogMajor >= 100 ? (
                <fieldset
                  aria-label={maxBudgetLabel}
                  className="m-0 mt-4 min-w-0 border-0 border-t border-[#e8e3d9] px-0 pb-0 pt-4"
                >
                  <div className="mb-2 flex items-baseline justify-between gap-2">
                    <span className="text-xs font-bold tracking-wider text-[#0f2140]">
                      {maxBudgetLabel}
                    </span>
                    <span className="text-xs font-semibold text-[#7c6131] tabular-nums">
                      {effectiveBudgetCap !== null
                        ? formatMinorAmount(effectiveBudgetCap * 100, displayCurrency, locale)
                        : anyLabel}
                    </span>
                  </div>
                  <RangeSlider
                    value={effectiveBudgetCap ?? maxCatalogMajor}
                    onChange={(val) => {
                      const snapped = Math.round(val);
                      setBudgetCapMajor(snapped >= maxCatalogMajor ? null : snapped);
                    }}
                    min={50}
                    max={maxCatalogMajor}
                    step={50}
                    size="sm"
                    color="#0f2140"
                    showValue={false}
                    label=""
                  />
                </fieldset>
              ) : null}

              {/* Origin Facets (Localized Human Names) */}
              {facets.origins.length > 0 ? (
                <div className="mt-4 border-t border-[#e8e3d9] pt-4">
                  <p className="mb-2 text-xs font-bold tracking-wider text-[#0f2140]">
                    {copy.shop.originLabel}
                  </p>
                  <div className="space-y-1 text-sm">
                    {facets.origins.map((origin) => {
                      const active = filters.origin === origin.value;
                      return (
                        <button
                          key={origin.value}
                          type="button"
                          onClick={() => navigateWith({ origin: active ? "" : origin.value })}
                          className={`flex min-h-9 w-full cursor-pointer items-center justify-between rounded-lg px-2.5 text-left transition ${
                            active
                              ? "bg-[#19263f] font-semibold text-[#dcba83]"
                              : "text-slate-700 hover:bg-white hover:text-[#0f2140]"
                          }`}
                        >
                          <span>{formatOriginName(origin.value, locale)}</span>
                          <span className="text-xs tabular-nums opacity-80">{origin.count}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}

              {/* Brand Facets */}
              {facets.brands.length > 0 ? (
                <div className="mt-4 border-t border-[#e8e3d9] pt-4">
                  <p className="mb-2 text-xs font-bold tracking-wider text-[#0f2140]">
                    {copy.shop.brandLabel}
                  </p>
                  <div className="max-h-52 space-y-1 overflow-y-auto pr-1 text-sm">
                    {facets.brands.map((brand) => {
                      const active = filters.brand === brand.value;
                      return (
                        <button
                          key={brand.value}
                          type="button"
                          onClick={() => navigateWith({ brand: active ? "" : brand.value })}
                          className={`flex min-h-9 w-full cursor-pointer items-center justify-between rounded-lg px-2.5 text-left transition ${
                            active
                              ? "bg-[#19263f] font-semibold text-[#dcba83]"
                              : "text-slate-700 hover:bg-white hover:text-[#0f2140]"
                          }`}
                        >
                          <span className="truncate">{brand.value}</span>
                          <span className="text-xs tabular-nums opacity-80">{brand.count}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}

              {/* Vitola Facets */}
              {facets.vitolas.length > 0 ? (
                <div className="mt-4 border-t border-[#e8e3d9] pt-4">
                  <p className="mb-2 text-xs font-bold tracking-wider text-[#0f2140]">
                    {copy.shop.vitolaLabel}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {facets.vitolas.map((vitola) => {
                      const active = filters.vitola === vitola.value;
                      return (
                        <button
                          key={vitola.value}
                          type="button"
                          onClick={() => navigateWith({ vitola: active ? "" : vitola.value })}
                          className={`min-h-8 cursor-pointer rounded-lg border px-2.5 text-xs transition ${
                            active
                              ? "border-[#0f2140] bg-[#0f2140] font-semibold text-[#dcba83]"
                              : "border-[#dcd6c9] bg-white text-slate-700 hover:border-[#0f2140]"
                          }`}
                        >
                          {vitola.value} ({vitola.count})
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}

              {/* Strength 1-5 */}
              <div className="mt-4 border-t border-[#e8e3d9] pt-4">
                <p className="mb-2 text-xs font-bold tracking-wider text-[#0f2140]">
                  {copy.shop.strengthLabel}
                </p>
                <div className="space-y-1">
                  {[5, 4, 3, 2].map((lvl) => {
                    const active = filters.strength === lvl;
                    return (
                      <button
                        key={lvl}
                        type="button"
                        onClick={() => navigateWith({ strength: active ? 0 : lvl })}
                        className={`flex min-h-9 w-full cursor-pointer items-center justify-between rounded-lg px-2.5 text-xs transition ${
                          active ? "bg-[#e9e3d7] font-bold text-[#0f2140]" : "hover:bg-white"
                        }`}
                      >
                        <StrengthDots level={lvl} label={copy.shop.strengthLabel} />
                        <span className="text-xs text-slate-600 tabular-nums">{lvl}+</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {collectionLinks && collectionLinks.length > 0 ? (
              <div className="rounded-xl border border-[#e5e1d8] bg-white p-4.5">
                <p className="mb-2.5 text-xs font-bold tracking-wider text-[#0f2140]">
                  {copy.megaMenu.curatedHeading}
                </p>
                <ul className="space-y-2 text-sm">
                  {collectionLinks.map((col) => (
                    <li key={col.slug}>
                      <Link
                        href={`/${locale}/collections/${col.slug}`}
                        className="text-[#1e3872] hover:text-[#7c6131]"
                      >
                        {col.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </aside>

          {/* Right Product Grid & Sort Controls */}
          <div className="lg:col-span-9">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-[#e5e1d8] pb-4">
              <div className="flex items-center gap-3">
                <p className="text-sm font-semibold text-[#0f2140] tabular-nums">
                  {visibleProducts.length} {copy.shop.resultsCount}
                </p>
                {isPending ? (
                  <span
                    role="status"
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#faf8f4] px-2.5 py-0.5 text-xs font-medium text-[#7c6131]"
                  >
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#7c6131]" />
                    {updatingLabel}
                  </span>
                ) : null}
              </div>

              <div className="flex items-center gap-2.5">
                <span className="text-xs font-semibold text-slate-600">{copy.shop.sortLabel}</span>
                <Select
                  ariaLabel={copy.shop.sortLabel}
                  size="sm"
                  value={filters.sort}
                  onValueChange={(value) => navigateWith({ sort: value })}
                  options={copy.shop.sortOptions.map((opt) => ({
                    value: opt.value,
                    label: opt.label,
                  }))}
                  className="min-w-44"
                />
              </div>
            </div>

            {/* Active Filter Chips Bar */}
            {activeChips.length > 0 ? (
              <div className="mb-5 flex flex-wrap items-center gap-2">
                {activeChips.map((chip) => (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={chip.onRemove}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#d9d2c5] bg-[#faf8f4] px-3 py-1 text-xs font-medium text-[#0f2140] transition hover:border-[#0f2140] hover:bg-white"
                  >
                    <span>{chip.label}</span>
                    <X className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                  </button>
                ))}
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="cursor-pointer px-2 py-1 text-xs font-semibold text-[#1e3872] hover:text-[#ab0000]"
                >
                  {copy.shop.clearFilters}
                </button>
              </div>
            ) : null}

            <div
              className={`transition-opacity duration-200 ${isPending ? "pointer-events-none opacity-55" : "opacity-100"}`}
            >
              {visibleProducts.length === 0 ? (
                <EmptyState
                  icon={<Search className="h-5 w-5" aria-hidden="true" />}
                  title={copy.shop.emptyTitle}
                  description={copy.shop.emptyBody}
                  action={
                    <Button onClick={resetAllFilters} size="sm">
                      {copy.shop.clearFilters}
                    </Button>
                  }
                />
              ) : (
                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4">
                  {visibleProducts.map((product) => (
                    <ProductCard key={product.id} product={product} locale={locale} />
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
