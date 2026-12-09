"use client";

import {
  GlassButton,
  GlassButtonGroup,
  GlassButtonGroupItem,
  GlassButtonGroupSeparator,
} from "@repo/liquid-glass";
import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { type ReactElement, useEffect, useState } from "react";
import { getDictionary, type StoreLocale } from "../../i18n/config";
import type { CollectionSummaryDTO } from "../../lib/api";
import { resolveMediaUrl } from "../../lib/media";

const COLLECTION_PATH = "/collections/";

/** Full-bleed architectural hero stage with calm nameplate, optical legibility scrim, and rounded WebGL2 CTAs. */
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

  const originTag =
    locale === "zh"
      ? "日内瓦保税恒湿仓"
      : locale === "ja"
        ? "ジュネーブ保税恒湿庫"
        : locale === "ko"
          ? "제네바 보세 항습 금고"
          : "GENÈVE VAULT";

  return (
    <section className="relative overflow-hidden bg-[#0a172d] text-white">
      <div className="relative min-h-[420px] sm:min-h-[480px] lg:min-h-[520px]">
        <img
          src={resolveMediaUrl(current.imageKey)}
          alt=""
          key={current.imageKey}
          className="absolute inset-0 h-full w-full object-cover object-right opacity-90 kc-hero-fade"
        />
        <div aria-hidden="true" className="dg-scrim-hero absolute inset-0" />

        <div className="mc-container relative z-10 flex min-h-[420px] items-center py-12 sm:min-h-[480px] lg:min-h-[520px]">
          <div className="min-w-0 max-w-2xl">
            <div className="inline-flex flex-wrap items-center gap-2.5 rounded-full border border-[#dcba83]/35 bg-[#0f2140]/80 px-3.5 py-1.5 backdrop-blur-sm">
              <span className="h-1.5 w-1.5 rounded-full bg-[#dcba83]" aria-hidden="true" />
              <span className="text-xs font-semibold tracking-[0.14em] text-[#dcba83]">
                {originTag}
              </span>
              <span className="text-xs text-white/35" aria-hidden="true">
                ·
              </span>
              <span className="text-xs font-medium tracking-[0.08em] text-[#f2e8d4]">
                {current.badge}
              </span>
            </div>

            <h1 className="mt-5 wrap-anywhere font-serif text-3xl font-semibold leading-tight tracking-wide text-white sm:text-5xl">
              {current.headline}
            </h1>
            {current.subheadline ? (
              <p className="mt-4 line-clamp-4 max-w-xl wrap-anywhere text-sm leading-relaxed text-slate-200 sm:text-base">
                {current.subheadline}
              </p>
            ) : null}

            <div className="mt-8 flex flex-wrap items-center gap-3.5">
              <GlassButton
                asChild
                material="tinted"
                size="lg"
                tempo="quick"
                className="rounded-xl bg-[#dcba83] text-sm font-bold tracking-wider text-[#0f2140]"
              >
                <Link href={`/${locale}${current.ctaHref}`}>{current.ctaLabel}</Link>
              </GlassButton>
              {current.secondaryCtaLabel ? (
                <GlassButton
                  asChild
                  material="clear"
                  size="lg"
                  tempo="quick"
                  className="rounded-xl text-sm font-semibold tracking-wider text-white"
                >
                  <Link href={`/${locale}${current.secondaryCtaHref}`}>
                    {current.secondaryCtaLabel}
                  </Link>
                </GlassButton>
              ) : null}
            </div>
          </div>
        </div>

        {/* Shared Glass Slide Controls */}
        {slides.length > 1 ? (
          <div className="absolute bottom-5 right-5 z-20">
            <GlassButtonGroup
              material="clear"
              size="md"
              tempo="quick"
              aria-label={
                locale === "zh"
                  ? "幻灯片切换"
                  : locale === "ja"
                    ? "スライド切り替え"
                    : locale === "ko"
                      ? "슬라이드 전환"
                      : "Slide navigation"
              }
            >
              <GlassButtonGroupItem
                aria-label="Previous slide"
                onClick={() => setActiveIndex((prev) => (prev - 1 + slides.length) % slides.length)}
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              </GlassButtonGroupItem>
              <GlassButtonGroupSeparator />
              <GlassButtonGroupItem
                aria-label="Next slide"
                onClick={() => setActiveIndex((prev) => (prev + 1) % slides.length)}
              >
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </GlassButtonGroupItem>
            </GlassButtonGroup>
          </div>
        ) : null}

        {/* Bottom Slide Dots */}
        <div className="absolute bottom-5 left-1/2 z-20 flex -translate-x-1/2 items-center gap-2">
          {slides.map((slide, index) => (
            <button
              key={slide.id}
              type="button"
              aria-label={`Slide ${index + 1}: ${slide.headline}`}
              onClick={() => setActiveIndex(index)}
              className={`h-2 w-6 origin-center cursor-pointer rounded-full transition-[transform,background-color] duration-200 ease-out ${
                index === visibleIndex
                  ? "scale-x-100 bg-[#dcba83]"
                  : "scale-x-[0.35] bg-white/45 hover:bg-white/75"
              }`}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
