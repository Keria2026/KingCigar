"use client";

import { Filter, RotateCcw, Search } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, type ReactElement, useId, useState } from "react";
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

/**
 * Replicates Mister Cigar's #203156 title band, left facet filter column (origin, brand, vitola, strength),
 * sort dropdown, and 4-column luxury product grid.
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
  const searchInputId = useId();
  const [searchInput, setSearchInput] = useState(filters.q);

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
    router.push(qs ? `${basePath}?${qs}` : basePath);
  };

  const handleSearchSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    navigateWith({ q: searchInput });
  };

  return (
    <div>
      {/* Mister Cigar #203156 Title Header Band */}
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
            <p className="mt-2 max-w-2xl wrap-anywhere text-sm text-slate-200">{subtitle}</p>
          ) : null}
        </div>
      </section>

      <div className="mc-container py-8">
        <div className="grid gap-8 lg:grid-cols-12">
          {/* Left Filter Sidebar */}
          <aside className="space-y-6 lg:col-span-3">
            <div className="rounded border border-[#e5e1d8] bg-[#faf8f4] p-4">
              <div className="flex items-center justify-between border-b border-[#e5e1d8] pb-3">
                <h2 className="flex items-center gap-2 font-serif text-base font-semibold text-[#0f2140]">
                  <Filter className="h-4 w-4 text-[#dcba83]" aria-hidden="true" />
                  <span>{copy.shop.filterHeading}</span>
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    setSearchInput("");
                    router.push(basePath);
                  }}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1e3872] hover:text-[#ab0000]"
                >
                  <RotateCcw className="h-3 w-3" aria-hidden="true" />
                  <span>{copy.shop.clearFilters}</span>
                </button>
              </div>

              {/* Keyword search inside catalog */}
              <form onSubmit={handleSearchSubmit} className="mt-4">
                <label
                  htmlFor={searchInputId}
                  className="block text-[11px] font-bold uppercase tracking-wider text-[#0f2140]"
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
                    className="w-full rounded border border-[#d6d0c4] bg-white px-2.5 py-1.5 text-xs text-[#0f2140]"
                  />
                  <button
                    type="submit"
                    aria-label={copy.searchButton}
                    className="rounded bg-[#19263f] px-2.5 text-white hover:bg-[#dcba83] hover:text-[#0f2140]"
                  >
                    <Search className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </form>

              {/* Quick Boolean Flags */}
              <div className="mt-4 space-y-2 border-t border-[#e8e3d9] pt-4 text-xs">
                <label className="flex cursor-pointer items-center gap-2 font-medium text-[#0f2140]">
                  <input
                    type="checkbox"
                    checked={filters.onSale}
                    onChange={(event) => navigateWith({ onSale: event.target.checked })}
                    className="rounded border-[#d6d0c4]"
                  />
                  <span>{copy.shop.onSaleOnly}</span>
                </label>
                <label className="flex cursor-pointer items-center gap-2 font-medium text-[#0f2140]">
                  <input
                    type="checkbox"
                    checked={filters.newOnly}
                    onChange={(event) => navigateWith({ newOnly: event.target.checked })}
                    className="rounded border-[#d6d0c4]"
                  />
                  <span>{copy.shop.newOnlyLabel}</span>
                </label>
              </div>

              {/* Origin Facets */}
              {facets.origins.length > 0 ? (
                <div className="mt-4 border-t border-[#e8e3d9] pt-4">
                  <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[#0f2140]">
                    {copy.shop.originLabel}
                  </p>
                  <div className="space-y-1 text-xs">
                    {facets.origins.map((origin) => {
                      const active = filters.origin === origin.value;
                      return (
                        <button
                          key={origin.value}
                          type="button"
                          onClick={() => navigateWith({ origin: active ? "" : origin.value })}
                          className={`flex w-full items-center justify-between rounded px-2 py-1 text-left transition ${
                            active
                              ? "bg-[#19263f] font-bold text-[#dcba83]"
                              : "text-[#5b5b5b] hover:bg-white hover:text-[#0f2140]"
                          }`}
                        >
                          <span>{origin.value}</span>
                          <span className="text-[11px] opacity-80">{origin.count}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}

              {/* Brand Facets */}
              {facets.brands.length > 0 ? (
                <div className="mt-4 border-t border-[#e8e3d9] pt-4">
                  <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[#0f2140]">
                    {copy.shop.brandLabel}
                  </p>
                  <div className="max-h-48 space-y-1 overflow-y-auto pr-1 text-xs">
                    {facets.brands.map((brand) => {
                      const active = filters.brand === brand.value;
                      return (
                        <button
                          key={brand.value}
                          type="button"
                          onClick={() => navigateWith({ brand: active ? "" : brand.value })}
                          className={`flex w-full items-center justify-between rounded px-2 py-1 text-left transition ${
                            active
                              ? "bg-[#19263f] font-bold text-[#dcba83]"
                              : "text-[#5b5b5b] hover:bg-white hover:text-[#0f2140]"
                          }`}
                        >
                          <span className="truncate">{brand.value}</span>
                          <span className="text-[11px] opacity-80">{brand.count}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}

              {/* Vitola Facets */}
              {facets.vitolas.length > 0 ? (
                <div className="mt-4 border-t border-[#e8e3d9] pt-4">
                  <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[#0f2140]">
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
                          className={`rounded border px-2 py-1 text-[11px] transition ${
                            active
                              ? "border-[#0f2140] bg-[#0f2140] font-bold text-[#dcba83]"
                              : "border-[#dcd6c9] bg-white text-[#5b5b5b] hover:border-[#0f2140]"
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
                <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[#0f2140]">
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
                        className={`flex w-full items-center justify-between rounded px-2 py-1 text-xs ${
                          active ? "bg-[#e9e3d7] font-bold" : "hover:bg-white"
                        }`}
                      >
                        <StrengthDots level={lvl} label={copy.shop.strengthLabel} />
                        <span className="text-[11px] text-[#5b5b5b]">{lvl}+</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {collectionLinks && collectionLinks.length > 0 ? (
              <div className="rounded border border-[#e5e1d8] bg-white p-4">
                <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[#0f2140]">
                  {copy.megaMenu.curatedHeading}
                </p>
                <ul className="space-y-1.5 text-xs">
                  {collectionLinks.map((col) => (
                    <li key={col.slug}>
                      <Link
                        href={`/${locale}/collections/${col.slug}`}
                        className="text-[#1e3872] hover:text-[#dcba83]"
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
            <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-[#e5e1d8] pb-4">
              <p className="text-sm font-semibold text-[#0f2140]">
                {products.length} {copy.shop.resultsCount}
              </p>

              <label className="inline-flex items-center gap-2 text-xs">
                <span className="font-semibold text-[#5b5b5b]">{copy.shop.sortLabel}:</span>
                <select
                  value={filters.sort}
                  onChange={(event) => navigateWith({ sort: event.target.value })}
                  className="rounded border border-[#d6d0c4] bg-white px-3 py-1.5 text-xs font-semibold text-[#0f2140]"
                >
                  {copy.shop.sortOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {products.length === 0 ? (
              <div className="rounded border border-[#e5e1d8] bg-[#faf8f4] p-10 text-center">
                <h2 className="font-serif text-xl font-semibold text-[#0f2140]">
                  {copy.shop.emptyTitle}
                </h2>
                <p className="mt-2 text-sm text-[#5b5b5b]">{copy.shop.emptyBody}</p>
                <button
                  type="button"
                  onClick={() => {
                    setSearchInput("");
                    router.push(basePath);
                  }}
                  className="mc-btn-primary mt-5 px-5 py-2 text-xs"
                >
                  {copy.shop.clearFilters}
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4">
                {products.map((product) => (
                  <ProductCard key={product.id} product={product} locale={locale} />
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
