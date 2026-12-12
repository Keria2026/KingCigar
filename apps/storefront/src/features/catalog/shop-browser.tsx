"use client";

import { Button, Checkbox, EmptyState, formatMinorAmount, Modal, Select } from "@repo/ui";
import { Filter, RotateCcw, Search, SlidersHorizontal, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  type FormEvent,
  type ReactElement,
  useEffect,
  useId,
  useMemo,
  useOptimistic,
  useRef,
  useState,
  useTransition,
} from "react";
import { MediaImage } from "@/components/media-image";
import { getDictionary, type StoreLocale } from "../../i18n/config";
import type { CatalogBrand, FilterFacetsDTO, ProductCardDTO } from "../../lib/api";
import { brandLabel, defaultCatalogSort, discoveryText } from "../../lib/discovery";
import { resolveMediaUrl } from "../../lib/media";
import { useCart } from "../cart/cart-context";
import { ProductGrid, setCatalogPage } from "./product-grid";

export interface ShopFilterState {
  q: string;
  brand: string;
  origin: string;
  vitola: string;
  onSale: boolean;
  newOnly: boolean;
  sort: string;
}

function shopParams(filters: ShopFilterState, next: Partial<ShopFilterState>) {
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
  if (merged.onSale) {
    params.set("on_sale", "1");
  }
  if (merged.newOnly) {
    params.set("new", "1");
  }
  const defaultSort = defaultCatalogSort(merged.onSale, merged.newOnly);
  const previousDefault = defaultCatalogSort(filters.onSale, filters.newOnly);
  if (merged.sort !== defaultSort && (next.sort || merged.sort !== previousDefault)) {
    params.set("sort", merged.sort);
  }
  return params;
}

/**
 * Faceted luxury cigar catalog browser with localized origin labels, Radix Checkbox/Select,
 * removable filter chips, budget slider, mobile filter toggle, and transition feedback.
 */
export function ShopBrowser({
  locale,
  title,
  subtitle,
  basePath,
  products,
  facets,
  filters,
  brands,
}: {
  locale: StoreLocale;
  title: string;
  subtitle: string;
  basePath: string;
  products: ProductCardDTO[];
  facets: FilterFacetsDTO;
  filters: ShopFilterState;
  brands: CatalogBrand[];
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
  const text = discoveryText[locale];
  const selectedOriginLabel =
    facets.origins.find((origin) => origin.value.toLowerCase() === filters.origin.toLowerCase())
      ?.label ??
    (/^[a-z]{2}$/i.test(filters.origin)
      ? new Intl.DisplayNames([locale], { type: "region" }).of(filters.origin.toUpperCase())
      : filters.origin) ??
    filters.origin;
  const brandByKey = new Map(brands.map((b) => [b.name, b]));
  const displayBrand = (key: string) => {
    const b = brandByKey.get(key);
    return b ? brandLabel(b, locale) : key;
  };
  const searchInputId = useId();
  // Native GET and the hydrated router share the same filter serialization.
  const searchField = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState<{ query: string; text: string } | null>(null);
  const searchParams = shopParams(filters, { q: "" });
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  useEffect(() => {
    if (!mobileFiltersOpen) return;
    const desktop = window.matchMedia("(min-width: 64rem)");
    const close = () => setMobileFiltersOpen(false);
    desktop.addEventListener("change", close);
    return () => desktop.removeEventListener("change", close);
  }, [mobileFiltersOpen]);
  const [isPending, startTransition] = useTransition();
  const [selectedSort, setSelectedSort] = useOptimistic(filters.sort);

  // Compute integer budget ceiling from displayed catalog currency (strict zero-float arithmetic).
  const { currency: displayCurrency } = useCart();
  const highestPrice = Math.ceil(facets.max_price_minor / 100);
  const budgetStep = highestPrice >= 100 ? 50 : 1;
  const maxCatalogMajor = Math.ceil(highestPrice / budgetStep) * budgetStep;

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
    const qs = shopParams(filters, next).toString();
    startTransition(() => {
      if (next.sort) setSelectedSort(next.sort);
      router.push(qs ? `${basePath}?${qs}` : basePath, { scroll: false });
    });
  };

  const resetAllFilters = (): void => {
    setDraft(null);
    if (searchField.current) searchField.current.value = "";
    setBudgetCapMajor(null);
    startTransition(() => {
      router.push(basePath);
    });
  };

  const handleSearchSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const q = new FormData(event.currentTarget).get("q");
    if (typeof q !== "string") return;
    setDraft(null);
    navigateWith({ q });
  };

  const showOriginCards =
    effectiveBudgetCap === null &&
    !filters.origin &&
    !filters.brand &&
    !filters.q &&
    facets.origins.length > 0;
  const showBrandChoices =
    effectiveBudgetCap === null && !!filters.origin && !filters.brand && facets.brands.length > 0;
  const locationTitle = filters.brand
    ? displayBrand(filters.brand)
    : filters.origin
      ? selectedOriginLabel
      : title;
  const activeChips: Array<{ id: string; label: string; onRemove: () => void }> = [];
  if (filters.q) {
    activeChips.push({
      id: "q",
      label: `${copy.shop.searchLabel}: ${filters.q}`,
      onRemove: () => navigateWith({ q: "" }),
    });
  }
  if (filters.origin) {
    activeChips.push({
      id: "origin",
      label: `${copy.shop.originLabel}: ${selectedOriginLabel}`,
      onRemove: () => navigateWith({ origin: "" }),
    });
  }
  if (filters.brand) {
    activeChips.push({
      id: "brand",
      label: `${copy.shop.brandLabel}: ${displayBrand(filters.brand)}`,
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
      onRemove: () => {
        setCatalogPage(0);
        setBudgetCapMajor(null);
      },
    });
  }

  const filterContent = (
    <div className="shop-filters bg-[#faf8f4] px-4 pb-3 lg:rounded-xl lg:border lg:border-[#e5e1d8] lg:p-4.5">
      <div className="sticky top-0 z-10 flex items-center justify-between gap-1 border-b border-[#e5e1d8] bg-[#faf8f4] py-2 lg:static lg:pt-0 lg:pb-3">
        <h2 className="flex items-center gap-2 font-serif text-base font-semibold text-[#0f2140]">
          <Filter className="h-4 w-4 text-[#7c6131]" aria-hidden="true" />
          <span>{copy.shop.filterHeading}</span>
        </h2>
        {activeChips.length > 0 ? (
          <button
            type="button"
            onClick={resetAllFilters}
            className="ml-auto inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-[#1e3872] hover:text-[#ab0000]"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{copy.shop.clearFilters}</span>
          </button>
        ) : null}
        {mobileFiltersOpen && (
          <button
            type="button"
            className="grid size-11 shrink-0 place-items-center rounded-full border border-stone-200 bg-white"
            aria-label={
              { zh: "关闭筛选", en: "Close filters", ja: "絞り込みを閉じる", ko: "필터 닫기" }[
                locale
              ]
            }
            onClick={() => setMobileFiltersOpen(false)}
          >
            <X aria-hidden="true" className="size-5" />
          </button>
        )}
      </div>

      {/* Keyword search inside catalog */}
      <form action={basePath} method="get" onSubmit={handleSearchSubmit} className="mt-4">
        {Array.from(searchParams, ([name, value]) => (
          <input type="hidden" key={name} name={name} value={value} />
        ))}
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
            ref={searchField}
            key={filters.q}
            name="q"
            defaultValue={draft?.query === filters.q ? draft.text : filters.q}
            onChange={(event) => setDraft({ query: filters.q, text: event.currentTarget.value })}
            placeholder={text.search}
            className="min-h-11 min-w-0 flex-1 rounded-lg border border-[#d6d0c4] bg-white px-3 text-sm text-[#0f2140] focus:border-[#0f2140] focus:outline-none"
          />
          <Button
            type="submit"
            size="sm"
            aria-label={copy.searchButton}
            className="min-h-11 min-w-11 shrink-0 overflow-clip px-3"
          >
            <Search className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>
      </form>

      {/* Origin Facets (Localized Human Names) */}
      {facets.origins.length > 0 ? (
        <fieldset className="mt-4 min-w-0 border-t border-[#e8e3d9] pt-4">
          <legend className="float-left mb-2 w-full text-xs font-bold tracking-wider text-[#0f2140]">
            {copy.shop.originLabel}
          </legend>
          <div className="clear-both max-h-52 space-y-1 overflow-y-auto text-sm">
            {facets.origins.map((origin) => {
              const active = filters.origin.toLowerCase() === origin.value.toLowerCase();
              return (
                <button
                  key={origin.value}
                  aria-pressed={active}
                  type="button"
                  onClick={() => navigateWith({ origin: active ? "" : origin.value })}
                  className={`flex min-h-9 w-full cursor-pointer items-center justify-between rounded-lg px-2.5 text-left transition ${
                    active
                      ? "bg-[#19263f] font-semibold text-[#dcba83]"
                      : "text-slate-700 hover:bg-white hover:text-[#0f2140]"
                  }`}
                >
                  <span>{origin.label || origin.value}</span>
                  <span className="text-xs tabular-nums opacity-80">{origin.count}</span>
                </button>
              );
            })}
          </div>
        </fieldset>
      ) : null}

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

      {/* Budget cap in whole currency units */}
      {maxCatalogMajor > 0 ? (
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
          <input
            type="range"
            aria-label={maxBudgetLabel}
            aria-valuetext={
              effectiveBudgetCap === null
                ? anyLabel
                : formatMinorAmount(effectiveBudgetCap * 100, displayCurrency, locale)
            }
            min={0}
            max={maxCatalogMajor}
            step={budgetStep}
            value={effectiveBudgetCap ?? maxCatalogMajor}
            onChange={(event) => {
              const limit = event.currentTarget.valueAsNumber;
              setCatalogPage(0);
              setBudgetCapMajor(limit >= maxCatalogMajor ? null : limit);
            }}
            className="block h-8 w-full cursor-pointer appearance-auto accent-[#19263f] focus-visible:outline-2 focus-visible:outline-offset-2"
          />
          <div
            aria-hidden="true"
            className="flex justify-between text-xs tabular-nums text-stone-600"
          >
            <span>{formatMinorAmount(0, displayCurrency, locale)}</span>
            <span>{formatMinorAmount(maxCatalogMajor * 100, displayCurrency, locale)}</span>
          </div>
        </fieldset>
      ) : null}

      {/* Brand Facets */}
      {(mobileFiltersOpen || !showBrandChoices) && facets.brands.length > 0 ? (
        <div className="mt-4 border-t border-[#e8e3d9] pt-4">
          <p className="mb-2 text-xs font-bold tracking-wider text-[#0f2140]">
            {copy.shop.brandLabel}
          </p>
          <div className="max-h-52 space-y-1 overflow-y-auto pr-1 text-sm">
            {facets.brands.map((brand) => {
              const active = filters.brand === brand.value;
              const info = brandByKey.get(brand.value);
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
                  <span className="text-left">
                    {displayBrand(brand.value)}
                    <small className="block">
                      {[
                        info?.name_en !== displayBrand(brand.value) && info?.name_en,
                        info?.origin,
                        ...(info?.tags ?? []),
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </small>
                  </span>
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
    </div>
  );

  return (
    <div>
      {/* Title Header Band */}
      <section className="shop-heading bg-[#203156] py-2 text-white lg:py-10">
        <div className="mc-container flex items-center justify-between gap-2 lg:block">
          <nav
            aria-label="Breadcrumb"
            className="mb-3 hidden items-center gap-2 text-xs text-[#dcba83] lg:flex"
          >
            <Link href={`/${locale}`} className="hover:underline">
              {copy.shop.breadcrumbHome}
            </Link>
            <span aria-hidden="true">/</span>
            {filters.brand || filters.origin ? (
              <>
                <Link className="hover:underline" href={basePath}>
                  {title}
                </Link>
                <span aria-hidden="true">/</span>
              </>
            ) : null}
            {filters.origin && filters.brand ? (
              <>
                <Link
                  className="hover:underline"
                  href={`${basePath}?origin=${encodeURIComponent(filters.origin)}`}
                >
                  {selectedOriginLabel}
                </Link>
                <span aria-hidden="true">/</span>
              </>
            ) : null}
            <span className="min-w-0 wrap-anywhere text-slate-200">{locationTitle}</span>
          </nav>
          <h1 className="min-w-0 wrap-anywhere font-serif text-lg font-semibold leading-tight tracking-wide text-white lg:text-4xl">
            {locationTitle}
          </h1>
          <p className="shrink-0 text-xs text-slate-100 tabular-nums lg:hidden" role="status">
            {isPending ? updatingLabel : `${visibleProducts.length} ${copy.shop.resultsCount}`}
          </p>
          {subtitle && !filters.origin && !filters.brand ? (
            <p className="mt-2 hidden max-w-2xl wrap-anywhere text-sm leading-relaxed text-slate-200 lg:block">
              {subtitle}
            </p>
          ) : null}
        </div>
      </section>

      <div className="mc-container pt-2 pb-8 lg:pt-8">
        <div className="grid gap-8 lg:grid-cols-12">
          <aside className="hidden lg:col-span-3 lg:block">
            {!mobileFiltersOpen && filterContent}
          </aside>
          <Modal
            open={mobileFiltersOpen}
            label={copy.shop.filterHeading}
            placement="end"
            onClose={() => setMobileFiltersOpen(false)}
          >
            <div className="flex h-full w-full flex-col bg-[#faf8f4]">
              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
                {mobileFiltersOpen && filterContent}
              </div>
              <div className="border-t border-[#e5e1d8] bg-white p-3 pb-[max(12px,env(safe-area-inset-bottom))]">
                <Button
                  className="min-h-12 w-full"
                  disabled={isPending}
                  onClick={() => setMobileFiltersOpen(false)}
                >
                  {isPending
                    ? updatingLabel
                    : `${{ zh: "查看", en: "Show", ja: "表示", ko: "보기" }[locale]} ${visibleProducts.length} ${copy.shop.resultsCount}`}
                </Button>
              </div>
            </div>
          </Modal>

          {/* Right Product Grid & Sort Controls */}
          <div className="min-w-0 lg:col-span-9">
            {showOriginCards && (
              <section aria-label={text.origins} className="mb-6 hidden lg:block">
                <h2 className="mb-3 font-serif text-xl font-semibold">{text.origins}</h2>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5">
                  {facets.origins.map((origin) => {
                    const sample = products.find(
                      (p) => p.origin_country === origin.value && p.primary_image_key,
                    );
                    return (
                      <button
                        type="button"
                        key={origin.value}
                        onClick={() => navigateWith({ origin: origin.value })}
                        className="group flex min-h-20 items-center gap-2 overflow-hidden rounded-lg border border-[#ded8cc] bg-[#faf8f4] px-2 text-left hover:border-[#947447] focus-visible:outline-2"
                      >
                        {sample && (
                          <MediaImage
                            src={resolveMediaUrl(sample.primary_image_key)}
                            alt=""
                            width={48}
                            height={64}
                            className="h-16 w-12 shrink-0 object-contain"
                          />
                        )}
                        <span>
                          <strong className="block text-sm text-[#19263f]">
                            {origin.label || origin.value}
                          </strong>
                          <small className="text-stone-600">
                            {origin.count} {copy.shop.resultsCount}
                          </small>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>
            )}
            {showBrandChoices && (
              <section aria-label={text.brands} className="mb-5 hidden lg:block">
                <h2 className="mb-3 font-serif text-xl font-semibold">{text.brands}</h2>
                <div className="flex flex-wrap gap-2">
                  {facets.brands.map((b) => (
                    <button
                      type="button"
                      key={b.value}
                      onClick={() => navigateWith({ brand: b.value })}
                      className="rounded-lg border border-[#d9d2c5] bg-white px-3 py-2 text-sm font-semibold hover:border-[#947447]"
                    >
                      {displayBrand(b.value)}{" "}
                      <span className="ml-1 font-normal text-stone-600">{b.count}</span>
                    </button>
                  ))}
                </div>
              </section>
            )}
            <div className="shop-tools mb-2 flex items-center justify-between gap-2 lg:mb-4 lg:flex-wrap lg:gap-3 lg:border-b lg:border-[#e5e1d8] lg:pb-4">
              <Button
                variant="secondary"
                className="min-h-11 min-w-0 shrink-0 px-2.5 lg:hidden"
                aria-haspopup="dialog"
                size="sm"
                aria-expanded={mobileFiltersOpen}
                onClick={() => setMobileFiltersOpen(true)}
              >
                <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
                <span>{copy.shop.filterHeading}</span>
                {activeChips.length > 0 ? (
                  <span className="rounded-full bg-[#0f2140] px-1.5 py-0.5 text-xs font-bold text-[#dcba83] tabular-nums">
                    {activeChips.length}
                  </span>
                ) : null}
              </Button>
              <div className="hidden items-center gap-3 lg:flex">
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

              <div className="flex min-w-0 items-center gap-2.5">
                <span className="hidden text-xs font-semibold text-slate-600 lg:inline">
                  {copy.shop.sortLabel}
                </span>
                <Select
                  ariaLabel={copy.shop.sortLabel}
                  size="sm"
                  value={selectedSort}
                  onValueChange={(value) => navigateWith({ sort: value })}
                  options={copy.shop.sortOptions.map((opt) => ({
                    value: opt.value,
                    label: opt.label,
                  }))}
                  className="min-h-11 min-w-0 overflow-clip lg:min-h-8 lg:min-w-44"
                />
              </div>
            </div>

            {/* Active Filter Chips Bar */}
            {activeChips.length > 0 ? (
              <div className="mb-2 flex flex-wrap items-center gap-1.5 lg:mb-5 lg:gap-2">
                {activeChips.map((chip) => (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={chip.onRemove}
                    className="inline-flex min-h-10 min-w-0 cursor-pointer items-center gap-1.5 wrap-anywhere rounded-full lg:min-h-0 border border-[#d9d2c5] bg-[#faf8f4] px-3 py-1 text-xs font-medium text-[#0f2140] transition hover:border-[#0f2140] hover:bg-white"
                  >
                    <span>{chip.label}</span>
                    <X className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                  </button>
                ))}
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="min-h-10 cursor-pointer px-2 py-1 text-xs lg:min-h-0 font-semibold text-[#1e3872] hover:text-[#ab0000]"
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
                <ProductGrid
                  key={JSON.stringify([filters, effectiveBudgetCap])}
                  products={visibleProducts}
                  locale={locale}
                />
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
