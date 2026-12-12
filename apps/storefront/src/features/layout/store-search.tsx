"use client";

import { GlassLayer } from "@repo/liquid-glass";
import { formatMinorAmount } from "@repo/ui";
import { Search } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { getDictionary, type StoreLocale } from "../../i18n/config";
import { type CatalogBrand, getStoreApiClient, type StoreSearchResultDTO } from "../../lib/api";
import { brandLabel, discoveryText } from "../../lib/discovery";

export function StoreSearch({
  brands,
  locale,
  currency,
  placeholder,
  inlinePlaceholder,
  onOpen,
}: {
  brands: CatalogBrand[];
  locale: StoreLocale;
  currency: string;
  placeholder: string;
  inlinePlaceholder?: ReactNode;
  onOpen: () => void;
}) {
  const text = discoveryText[locale],
    copy = getDictionary(locale);
  const router = useRouter();
  const [input, setInput] = useState("");
  const [open, setOpen] = useState(false);
  const [response, setResponse] = useState<{
    key: string;
    data: StoreSearchResultDTO | null;
  } | null>(null);
  const form = useRef<HTMLFormElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const query = input.trim();
  const key = JSON.stringify([locale, currency, query]);
  const href = `/${locale}/shop${query ? `?q=${encodeURIComponent(query)}` : ""}`;
  useEffect(() => {
    if (!open || !query) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      let data: StoreSearchResultDTO | null = null;
      try {
        const res = await getStoreApiClient().GET("/v1/store/search", {
          params: { query: { q: query, locale, currency, limit: 5 } },
          signal: controller.signal,
        });
        data = res.data ?? null;
      } catch {
        /* Keep the full results link available when suggestions fail. */
      }
      if (!controller.signal.aborted) setResponse({ key, data });
    }, 180);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, locale, currency, open, key]);
  const results = response?.key === key ? response.data : undefined;
  const terms = query.toLowerCase().split(/\s+/);
  const matched = brands
    .filter((b) => {
      const values = [b.name, b.name_zh, b.name_en, b.origin, ...(b.tags ?? [])]
        .join(" ")
        .toLowerCase();
      return terms.every((term) => values.includes(term));
    })
    .slice(0, 4);
  const row =
    "block min-h-11 rounded px-2 py-2.5 text-sm lg:min-h-0 lg:py-2 text-[#19263f] hover:bg-stone-100 focus-visible:bg-stone-100";
  const heading = "px-2 pt-2 text-xs font-semibold text-stone-500";
  return (
    <search className="relative z-20 order-last w-full lg:order-first lg:max-w-sm">
      <form
        ref={form}
        action={`/${locale}/shop`}
        onSubmit={(e) => {
          e.preventDefault();
          setOpen(false);
          router.push(href);
        }}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
        }}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return;
          if (e.key === "Escape") {
            field.current?.focus();
            setOpen(false);
            return;
          }
          if (open && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
            const links = Array.from(form.current?.querySelectorAll("a") ?? []);
            if (!links.length) return;
            const active = document.activeElement;
            const index = active instanceof HTMLAnchorElement ? links.indexOf(active) : -1;
            e.preventDefault();
            if (e.key === "ArrowUp" && index <= 0) field.current?.focus();
            else
              links[Math.min(index + (e.key === "ArrowDown" ? 1 : -1), links.length - 1)]?.focus();
          }
        }}
      >
        <div
          data-glass-host=""
          className="store-search-field relative flex items-center overflow-clip rounded-xl border border-white/25 bg-white text-[#19263f]"
        >
          <GlassLayer material="tinted" swell={false} />
          {inlinePlaceholder ? (
            <span className="min-w-0 flex-1 px-3 py-2.5 text-sm text-slate-600">
              {inlinePlaceholder}
            </span>
          ) : (
            <input
              type="search"
              ref={field}
              name="q"
              aria-label={placeholder}
              placeholder={placeholder}
              maxLength={100}
              autoComplete="off"
              value={input}
              onFocus={() => {
                onOpen();
                setOpen(true);
              }}
              onChange={(e) => {
                setInput(e.target.value);
                setOpen(true);
              }}
              className="min-w-0 flex-1 bg-transparent px-3 py-2.5 text-sm outline-none"
            />
          )}
          <button
            aria-label={copy.searchButton}
            className="grid size-11 shrink-0 place-items-center"
            type="submit"
          >
            <Search className="size-5" />
          </button>
        </div>
        {open && query && (
          <div className="absolute top-full mt-1 max-h-[min(55dvh,calc(100dvh-164px))] w-full overflow-y-auto overscroll-contain wrap-anywhere rounded-lg border border-stone-200 bg-white p-2 text-[#19263f] shadow-xl">
            {results?.products.length ? (
              <>
                <p className={heading}>{text.products}</p>
                {results.products.map((p) => (
                  <Link
                    onClick={() => setOpen(false)}
                    key={p.slug}
                    className={row}
                    href={`/${locale}/products/${p.slug}`}
                  >
                    <strong>{p.title}</strong>
                    <span className="block text-xs text-stone-600">
                      {[
                        p.packaging_label,
                        p.sku_code,
                        formatMinorAmount(p.sale_price_minor, p.currency, locale),
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </Link>
                ))}
              </>
            ) : null}
            {matched.length > 0 && (
              <>
                <p className={heading}>{copy.shop.brandLabel}</p>
                {matched.map((b) => (
                  <Link
                    onClick={() => setOpen(false)}
                    key={b.name}
                    className={row}
                    href={`/${locale}/shop?brand=${encodeURIComponent(b.name)}`}
                  >
                    {brandLabel(b, locale)}
                  </Link>
                ))}
              </>
            )}
            {results?.origins.length ? (
              <>
                <p className={heading}>{copy.shop.originLabel}</p>
                {results.origins.map((o) => (
                  <Link
                    onClick={() => setOpen(false)}
                    key={o.code}
                    className={row}
                    href={`/${locale}/shop?origin=${encodeURIComponent(o.code)}`}
                  >
                    {o.label} · {o.product_count}
                  </Link>
                ))}
              </>
            ) : null}
            <p role="status" className="px-2 text-xs text-stone-600">
              {results === undefined
                ? text.loading
                : results === null
                  ? text.failed
                  : !results.products.length && !results.origins.length && !matched.length
                    ? text.empty
                    : ""}
            </p>
            <Link
              onClick={() => setOpen(false)}
              href={href}
              className="mt-1 block border-t px-2 py-2 text-sm font-semibold text-[#644a23]"
            >
              {text.all}
            </Link>
          </div>
        )}
      </form>
    </search>
  );
}
