"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { type ReactElement, useEffect, useState } from "react";
import { getDictionary, type StoreLocale } from "../../i18n/config";
import type { CollectionSummaryDTO } from "../../lib/api";
import { resolveMediaUrl } from "../../lib/media";

const COLLECTION_PATH = "/collections/";

/** Full-bleed hero carousel replicating Mister Cigar's dark architectural luxury stage. */
export function HeroSlider({
  locale,
  headline = "",
  collections,
}: {
  locale: StoreLocale;
  headline?: string;
  collections: CollectionSummaryDTO[];
}): ReactElement {
  const copy = getDictionary(locale);
  const byPath = new Map(
    collections.map((collection) => [`${COLLECTION_PATH}${collection.slug}`, collection]),
  );
  const slides = copy.heroSlides.flatMap((slide) => {
    const collection = byPath.get(slide.ctaHref);
    if (slide.ctaHref.startsWith(COLLECTION_PATH) && !collection) return [];

    const secondaryCollection = byPath.get(slide.secondaryCtaHref);
    return {
      ...slide,
      headline: collection?.title ?? (headline || slide.headline),
      subheadline: collection?.description ?? slide.subheadline,
      ctaLabel: collection ? copy.home.viewAll : slide.ctaLabel,
      secondaryCtaLabel: slide.secondaryCtaHref.startsWith(COLLECTION_PATH)
        ? secondaryCollection?.title
        : slide.secondaryCtaLabel,
    };
  });
  const [activeIndex, setActiveIndex] = useState(0);
  const visibleIndex = slides.length > 0 ? activeIndex % slides.length : 0;

  useEffect(() => {
    if (slides.length <= 1 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return;
    }
    const timer = window.setInterval(() => {
      if (document.hidden) return;
      setActiveIndex((prev) => (prev + 1) % slides.length);
    }, 6500);
    return () => window.clearInterval(timer);
  }, [slides.length]);

  const current = slides[visibleIndex];
  if (!current) {
    return <div />;
  }

  return (
    <section className="relative overflow-hidden bg-[#0a172d] text-white">
      <div className="relative min-h-[420px] sm:min-h-[490px] lg:min-h-[540px]">
        <img
          src={resolveMediaUrl(current.imageKey)}
          alt=""
          key={current.imageKey}
          className="absolute inset-0 h-full w-full object-cover object-right opacity-90 kc-page-enter"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#0a172d] via-[#0a172d]/90 to-transparent"
        />

        <div className="mc-container relative z-10 flex min-h-[420px] items-center py-12 sm:min-h-[490px] lg:min-h-[540px]">
          <div className="min-w-0 max-w-2xl">
            <span className="inline-block rounded border border-[#dcba83]/50 bg-[#19263f]/90 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.18em] text-[#dcba83]">
              {current.badge}
            </span>
            <h1 className="mt-4 wrap-anywhere font-serif text-3xl font-semibold leading-tight tracking-wide text-white sm:text-5xl">
              {current.headline}
            </h1>
            {current.subheadline ? (
              <p className="mt-4 line-clamp-4 max-w-xl wrap-anywhere text-sm leading-relaxed text-slate-200 sm:text-base">
                {current.subheadline}
              </p>
            ) : null}
            <div className="mt-7 flex flex-wrap gap-3">
              <Link
                href={`/${locale}${current.ctaHref}`}
                className="mc-btn-gold px-6 py-3 text-xs uppercase sm:text-sm"
              >
                {current.ctaLabel}
              </Link>
              {current.secondaryCtaLabel ? (
                <Link
                  href={`/${locale}${current.secondaryCtaHref}`}
                  className="inline-flex min-w-0 items-center justify-center rounded-[3px] border border-white/30 bg-white/10 px-6 py-3 text-xs font-bold tracking-wider text-white backdrop-blur-sm transition hover:border-[#dcba83] hover:text-[#dcba83] sm:text-sm"
                >
                  <span className="wrap-anywhere">{current.secondaryCtaLabel}</span>
                </Link>
              ) : null}
            </div>
          </div>
        </div>

        {/* Navigation Arrows */}
        {slides.length > 1 ? (
          <>
            <button
              type="button"
              aria-label="Previous slide"
              onClick={() => setActiveIndex((prev) => (prev - 1 + slides.length) % slides.length)}
              className="absolute left-3 top-1/2 z-20 -translate-y-1/2 rounded-full border border-white/20 bg-[#0a172d]/70 p-2 text-white transition hover:border-[#dcba83] hover:text-[#dcba83]"
            >
              <ChevronLeft className="h-5 w-5" aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="Next slide"
              onClick={() => setActiveIndex((prev) => (prev + 1) % slides.length)}
              className="absolute right-3 top-1/2 z-20 -translate-y-1/2 rounded-full border border-white/20 bg-[#0a172d]/70 p-2 text-white transition hover:border-[#dcba83] hover:text-[#dcba83]"
            >
              <ChevronRight className="h-5 w-5" aria-hidden="true" />
            </button>
          </>
        ) : null}

        {/* Bottom Slide Dots */}
        <div className="absolute bottom-5 left-1/2 z-20 flex -translate-x-1/2 items-center gap-2">
          {slides.map((slide, index) => (
            <button
              key={slide.id}
              type="button"
              aria-label={`Slide ${index + 1}: ${slide.headline}`}
              onClick={() => setActiveIndex(index)}
              className={`h-2 rounded-full transition-all ${
                index === visibleIndex ? "w-7 bg-[#dcba83]" : "w-2 bg-white/40 hover:bg-white/70"
              }`}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
