"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useSyncExternalStore } from "react";
import type { StoreLocale } from "../../i18n/config";
import type { ProductCardDTO } from "../../lib/api";
import { ProductCard } from "./product-card";

const phone = "(width < 48rem), (width < 64rem) and (height <= 31.25rem)";
const pageSize = 4;
const pageLabels = {
  zh: ["商品分页", "上一页", "下一页"],
  en: ["Product pages", "Previous", "Next"],
  ja: ["商品ページ", "前へ", "次へ"],
  ko: ["상품 페이지", "이전", "다음"],
} as const;

function watchSize(changed: () => void) {
  const query = window.matchMedia(phone);
  query.addEventListener("change", changed);
  return () => query.removeEventListener("change", changed);
}

const isPhone = () => window.matchMedia(phone).matches;
const serverSnapshot = () => false;

/** Reuse the current history entry so Back from a SKU restores the same four items. */
export function setCatalogPage(index: number) {
  const url = new URL(window.location.href);
  if (index === 0) url.searchParams.delete("page");
  else url.searchParams.set("page", String(index + 1));
  if (url.href !== window.location.href) window.history.replaceState(null, "", url);
}

/** Keep the complete desktop catalog server-rendered. On phones a page is two rows of two. */
export function ProductGrid({
  products,
  locale,
  wide = false,
}: {
  products: ProductCardDTO[];
  locale: StoreLocale;
  wide?: boolean;
}) {
  const compact = useSyncExternalStore(watchSize, isPhone, serverSnapshot);
  const requestedPage = Number(useSearchParams().get("page"));
  const grid = useRef<HTMLDivElement>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const pages = Math.ceil(products.length / pageSize);
  const page =
    Number.isSafeInteger(requestedPage) && requestedPage > 0
      ? Math.min(requestedPage - 1, Math.max(pages - 1, 0))
      : 0;
  const paged = compact && pages > 1;
  const visible = compact ? products.slice(page * pageSize, (page + 1) * pageSize) : products;
  const [label, previous, next] = pageLabels[locale];

  useEffect(() => {
    const node = grid.current;
    if (!paged || !node) return;
    // Claim horizontal gestures before Chromium starts a fling and suppresses
    // the next tap. React's touchmove listener is passive, so scope this to the grid.
    function handleMove(event: TouchEvent) {
      const start = touch.current;
      const point = event.touches[0];
      if (!start || !point || event.touches.length !== 1 || !event.cancelable) return;
      const dx = Math.abs(point.clientX - start.x);
      const dy = Math.abs(point.clientY - start.y);
      if (dx > Math.max(6, dy * 1.6)) event.preventDefault();
    }
    node.addEventListener("touchmove", handleMove, { passive: false });
    return () => node.removeEventListener("touchmove", handleMove);
  }, [paged]);

  function turn(target: number) {
    if (target < 0 || target >= pages) return;
    setCatalogPage(target);
    const top = grid.current?.getBoundingClientRect().top;
    const header = document.querySelector(".store-header")?.getBoundingClientRect().bottom ?? 0;
    if (top !== undefined && top < header)
      window.scrollBy({ top: top - header - 8, behavior: "instant" });
  }

  return (
    <>
      <div
        ref={grid}
        data-paged={paged}
        className={`sku-grid grid grid-cols-2 gap-2.5 md:grid-cols-3 md:gap-5 ${wide ? "lg:grid-cols-5" : "xl:grid-cols-4"}`}
        onTouchStart={(event) => {
          const first = event.touches[0];
          touch.current =
            paged &&
            event.touches.length === 1 &&
            first &&
            first.clientX > 24 &&
            first.clientX < window.innerWidth - 24
              ? { x: first.clientX, y: first.clientY }
              : null;
        }}
        onTouchCancel={() => {
          touch.current = null;
        }}
        onTouchEnd={(event) => {
          const start = touch.current;
          touch.current = null;
          const end = event.changedTouches[0];
          if (!start || !end || !paged) return;
          const dx = end.clientX - start.x;
          if (Math.abs(dx) > Math.max(54, Math.abs(end.clientY - start.y) * 1.6)) {
            if (event.cancelable) event.preventDefault();
            turn(page + (dx < 0 ? 1 : -1));
          }
        }}
      >
        {visible.map((product, index) => (
          <ProductCard
            key={product.id}
            product={product}
            locale={locale}
            eager={index < pageSize}
          />
        ))}
      </div>
      {paged && (
        <nav
          aria-label={label}
          className="mt-3 grid grid-cols-[1fr_auto_1fr] items-center gap-4 text-sm font-semibold text-[#19263f]"
        >
          <button
            type="button"
            disabled={page === 0}
            onClick={() => turn(page - 1)}
            className="kc-pressable flex min-h-11 items-center justify-center gap-1 rounded-xl border border-[#ded8cc] bg-white disabled:opacity-45"
          >
            <ChevronLeft aria-hidden="true" className="size-4" />
            {previous}
          </button>
          <span aria-live="polite" aria-atomic="true" className="min-w-14 text-center tabular-nums">
            {page + 1} / {pages}
          </span>
          <button
            type="button"
            disabled={page + 1 === pages}
            onClick={() => turn(page + 1)}
            className="kc-pressable flex min-h-11 items-center justify-center gap-1 rounded-xl border border-[#ded8cc] bg-white disabled:opacity-45"
          >
            {next}
            <ChevronRight aria-hidden="true" className="size-4" />
          </button>
        </nav>
      )}
    </>
  );
}
