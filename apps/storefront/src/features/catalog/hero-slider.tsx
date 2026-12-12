"use client";

import type { FieldKey } from "@repo/api-client/storefront-fields";
import {
  GlassButton,
  GlassButtonGroup,
  GlassButtonGroupItem,
  GlassButtonGroupSeparator,
} from "@repo/liquid-glass";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { type ReactElement, useContext, useEffect, useState } from "react";
import { MediaImage } from "@/components/media-image";
import { getDictionary, type StoreLocale } from "../../i18n/config";
import { type HomeBannerSlide, type HomeSection, localizedOverride } from "../../lib/home-layout";
import { resolveMediaUrl } from "../../lib/media";
import {
  ImageControl,
  InlineLink,
  InlinePortalContext,
  InlineText,
} from "../preview/inline-fields";

import { useVisualPreview } from "../preview/visual-preview";

/** Full-bleed architectural hero stage with calm nameplate, optical legibility scrim, and rounded WebGL2 CTAs. */
export function HeroSlider({
  locale,
  headline = "",
  section,
}: {
  locale: StoreLocale;
  headline?: string;
  section?: HomeSection;
}): ReactElement {
  const { active: preview, editable, slideId, chooseSlide } = useVisualPreview();
  const register = useContext(InlinePortalContext);
  const copy = getDictionary(locale);
  const configuredSlides: HomeBannerSlide[] = section?.slides?.length
    ? section.slides
    : copy.heroSlides.map((slide) => ({ id: slide.id, enabled: true }));
  const slides = configuredSlides.flatMap((slide) => {
    if (!slide.enabled && !(editable && slide.id === slideId)) return [];
    const baseSlide = copy.heroSlides.find((item) => item.id === slide.id);
    const ctaHref = slide.cta_href || baseSlide?.ctaHref || "/shop";
    const secondaryCtaHref = slide.secondary_cta_href || baseSlide?.secondaryCtaHref || "";

    const resolvedHeadline = localizedOverride(
      slide.headline,
      locale,
      headline || baseSlide?.headline || "",
    );
    if (!editable && !baseSlide && !resolvedHeadline) return [];

    return {
      id: slide.id,
      badge: localizedOverride(slide.badge, locale, baseSlide?.badge ?? ""),
      headline: resolvedHeadline,
      subheadline: localizedOverride(slide.subheadline, locale, baseSlide?.subheadline ?? ""),
      ctaLabel: localizedOverride(
        slide.cta_label,
        locale,
        baseSlide?.ctaLabel ?? copy.home.viewAll,
      ),
      ctaHref,
      secondaryCtaLabel: localizedOverride(
        slide.secondary_cta_label,
        locale,
        baseSlide?.secondaryCtaLabel ?? "",
      ),
      secondaryCtaHref,
      imageKey: slide.image_key || baseSlide?.imageKey || "hero/swiss-bonded-vault.svg",
    };
  });
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const visibleIndex = preview
    ? Math.max(
        0,
        slides.findIndex((slide) => slide.id === slideId),
      )
    : activeIndex % (slides.length || 1);

  useEffect(() => {
    if (
      preview ||
      paused ||
      slides.length <= 1 ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }
    const timer = window.setInterval(() => {
      if (document.hidden) return;
      setActiveIndex((prev) => (prev + 1) % slides.length);
    }, 6500);
    return () => window.clearInterval(timer);
  }, [slides.length, preview, paused]);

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

  const sectionId = section?.id ?? "banner";
  const field = (key: FieldKey<"slide">) => ({
    scope: "slide" as const,
    sectionId,
    itemId: current.id,
    key,
  });
  const text = (key: FieldKey<"slide">, value: string, label: string, multiline = false) => (
    <InlineText field={field(key)} value={value} label={label} multiline={multiline} />
  );
  const goto = (index: number) => {
    const i = (index + slides.length) % slides.length;
    const next = slides[i];
    if (preview && next) chooseSlide(next.id);
    else setActiveIndex(i);
  };
  const zh = locale === "zh";
  const cta = (secondary: boolean) => {
    const label = secondary ? current.secondaryCtaLabel : current.ctaLabel;
    const href = secondary ? current.secondaryCtaHref : current.ctaHref;
    if (secondary && !editable && !(label && href)) return null;
    const colors = secondary ? "text-white border border-white/30" : "bg-[#dcba83] text-[#0f2140]";
    const link = (
      <InlineLink
        field={field(secondary ? "secondary_cta_href" : "cta_href")}
        href={href}
        locale={locale}
        className={
          editable
            ? `inline-flex items-center rounded-xl px-6 py-3 text-sm font-semibold tracking-wider ${colors}`
            : undefined
        }
      >
        {text(
          secondary ? "secondary_cta_label" : "cta_label",
          label,
          secondary
            ? zh
              ? "次按钮文案"
              : "Secondary button label"
            : zh
              ? "主按钮文案"
              : "Primary button label",
        )}
      </InlineLink>
    );
    return editable ? (
      link
    ) : (
      <GlassButton
        asChild
        material={secondary ? "clear" : "tinted"}
        size="lg"
        tempo="quick"
        className={`rounded-xl text-sm font-semibold tracking-wider ${colors}`}
      >
        {link}
      </GlassButton>
    );
  };
  return (
    <section
      className="store-hero relative overflow-clip bg-[#0a172d] text-white"
      onFocusCapture={() => setPaused(true)}
      onTouchStart={() => setPaused(true)}
    >
      <div className="relative min-h-[356px] sm:min-h-[480px] lg:min-h-[520px]">
        <MediaImage
          fill
          sizes="100vw"
          preload={activeIndex === 0}
          src={resolveMediaUrl(current.imageKey)}
          alt=""
          key={current.imageKey}
          className="absolute inset-0 h-full w-full object-cover object-right opacity-90 kc-hero-fade"
        />
        <div aria-hidden="true" className="dg-scrim-hero absolute inset-0" />
        <ImageControl
          field={field("image_key")}
          label={zh ? "更换轮播图片" : "Replace slide image"}
        />

        <div
          className={`mc-container relative z-10 flex min-h-[356px] items-center pt-6 pb-20 sm:py-12 sm:min-h-[480px] lg:min-h-[520px] ${editable ? "cw-editing-hero" : ""}`}
        >
          <div className="min-w-0 max-w-2xl">
            <div className="inline-flex max-w-full flex-wrap items-center gap-x-2 gap-y-0.5 wrap-anywhere rounded-xl sm:rounded-full border border-[#dcba83]/35 bg-[#0f2140]/80 px-3.5 py-1.5 backdrop-blur-sm">
              <span className="h-1.5 w-1.5 rounded-full bg-[#dcba83]" aria-hidden="true" />
              <span className="text-xs font-semibold tracking-[0.14em] text-[#dcba83]">
                <InlineText
                  field={{ scope: "section", sectionId, key: "eyebrow" }}
                  value={localizedOverride(section?.eyebrow, locale, originTag)}
                  label={zh ? "轮播标语" : "Banner strapline"}
                />
              </span>
              <span className="text-xs text-white/35" aria-hidden="true">
                ·
              </span>
              <span className="text-xs font-medium tracking-[0.08em] text-[#f2e8d4]">
                {text("badge", current.badge, zh ? "轮播徽章" : "Slide badge")}
              </span>
            </div>

            <h1 className="mt-4 wrap-anywhere font-serif text-[clamp(1.5rem,6.8vw,1.875rem)] font-semibold leading-tight tracking-wide text-white sm:text-5xl">
              {text("headline", current.headline, zh ? "轮播主标题" : "Slide headline")}
            </h1>
            {current.subheadline || editable ? (
              <p className="mt-3 line-clamp-4 max-w-xl wrap-anywhere text-sm leading-relaxed text-slate-200 sm:text-base">
                {text(
                  "subheadline",
                  current.subheadline,
                  zh ? "轮播副标题" : "Slide subtitle",
                  true,
                )}
              </p>
            ) : null}

            <div className="hero-links mt-5 flex flex-wrap items-center gap-2 sm:mt-8 sm:gap-3.5">
              {cta(false)}
              {cta(true)}
            </div>
          </div>
        </div>

        {/* Shared Glass Slide Controls */}
        {slides.length > 1 ? (
          <div className="hero-controls absolute bottom-2 right-3 z-20 sm:bottom-5 sm:right-5">
            {preview ? (
              <div
                ref={register}
                data-inline-control=""
                className="flex items-center divide-x divide-white/30 rounded-full border border-white/35 bg-slate-950/70"
              >
                <button
                  type="button"
                  aria-label="Previous slide"
                  className="cursor-pointer px-3 py-2"
                  onClickCapture={(event) => {
                    event.stopPropagation();
                    goto(visibleIndex - 1);
                  }}
                >
                  <ChevronLeft size={16} />
                </button>
                <button
                  type="button"
                  aria-label="Next slide"
                  className="cursor-pointer px-3 py-2"
                  onClickCapture={(event) => {
                    event.stopPropagation();
                    goto(visibleIndex + 1);
                  }}
                >
                  <ChevronRight size={16} />
                </button>
              </div>
            ) : (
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
                  onClick={() => {
                    goto(visibleIndex - 1);
                  }}
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                </GlassButtonGroupItem>
                <GlassButtonGroupSeparator />
                <GlassButtonGroupItem
                  aria-label="Next slide"
                  onClick={() => {
                    goto(visibleIndex + 1);
                  }}
                >
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </GlassButtonGroupItem>
              </GlassButtonGroup>
            )}
          </div>
        ) : null}

        {/* Bottom Slide Dots */}
        <div
          ref={preview ? register : undefined}
          className="hero-dots absolute bottom-2 left-3 z-20 flex max-w-[calc(100%-9rem)] items-center overflow-x-auto sm:bottom-4 sm:left-1/2 sm:-translate-x-1/2"
        >
          {slides.map((slide, index) => (
            <button
              key={slide.id}
              type="button"
              aria-label={`Slide ${index + 1}: ${slide.headline}`}
              data-inline-control={preview ? "" : undefined}
              onClickCapture={(event) => {
                if (preview) event.stopPropagation();
                goto(index);
              }}
              aria-current={index === visibleIndex ? "true" : undefined}
              className="group grid size-11 shrink-0 cursor-pointer place-items-center sm:w-8"
            >
              <span
                aria-hidden="true"
                className={`h-2 w-6 rounded-full transition-[transform,background-color] duration-200 ease-out motion-reduce:transition-none ${index === visibleIndex ? "bg-[#dcba83]" : "scale-x-[0.35] bg-white/55 group-hover:bg-white/80"}`}
              />
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
