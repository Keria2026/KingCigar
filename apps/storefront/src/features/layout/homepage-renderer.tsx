"use client";

import type { FieldKey } from "@repo/api-client/storefront-fields";
import { ArrowRight, BookOpen, ShieldCheck, Star } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import type { ReactNode } from "react";
import { MediaImage } from "@/components/media-image";
import { formatStoreDate, type StoreLocale } from "../../i18n/config";
import type { getJournalArticles } from "../../i18n/static-pages";
import type { StorefrontCopy } from "../../i18n/types";
import type { CatalogBrand, ProductCardDTO, ReviewDTO } from "../../lib/api";
import { type HomeSection, localizedOverride, sectionLabel } from "../../lib/home-layout";
import { resolveMediaUrl } from "../../lib/media";
import { HeroSlider } from "../catalog/hero-slider";
import { ProductCard } from "../catalog/product-card";
import { ImageControl, InlineLink, InlineText } from "../preview/inline-fields";
import { PreviewRegion, useVisualPreview } from "../preview/visual-preview";

const PuckCanvas = dynamic(() => import("../preview/puck-canvas"), { ssr: false });

interface HomepageRendererProps {
  locale: StoreLocale;
  copy: StorefrontCopy;
  newProducts: ProductCardDTO[];
  promotions: ProductCardDTO[];
  brands: CatalogBrand[];
  reviews: ReviewDTO[];
  journalArticles: ReturnType<typeof getJournalArticles>;
}

/** Shared public and draft homepage renderer driven by the published section document. */
export function HomepageRenderer({
  locale,
  copy,
  newProducts,
  promotions,
  brands,
  reviews,
  journalArticles,
}: HomepageRendererProps) {
  const { layout, theme, active, editable, revision } = useVisualPreview();
  const defaultTitles: Partial<Record<HomeSection["kind"], string>> = {
    editorial: copy.editorial.title,
    new_products: copy.nav.arrivals,
    promotions: copy.nav.deals,
    categories: copy.shop.brandLabel,
    value_pillars: copy.home.valuePillarsTitle,
    reviews: copy.home.reviewsTitle,
    journal: copy.home.journalTitle,
    custom: locale === "zh" ? "自定义内容" : "Custom content",
  };
  const titleFor = (section: HomeSection) =>
    localizedOverride(section.title, locale, defaultTitles[section.kind] ?? "");
  const zh = locale === "zh";
  const renderSection = (section: HomeSection): ReactNode => {
    if (!section.enabled) {
      return null;
    }

    const sectionId = section.id;
    const sectionField = (key: FieldKey<"section">) => ({
      scope: "section" as const,
      sectionId,
      key,
    });
    const text = (
      key: "eyebrow" | "title" | "subtitle" | "body" | "cta_label",
      fallback: string,
      label: string,
    ) => (
      <InlineText
        field={sectionField(key)}
        value={localizedOverride(section[key], locale, fallback)}
        label={label}
        multiline={key === "body" || key === "subtitle"}
      />
    );
    const cardField = (itemId: string, key: FieldKey<"card">) => ({
      scope: "card" as const,
      sectionId,
      itemId,
      key,
    });
    const cardText = (id: string, key: "badge" | "title" | "body", fallback: string) => (
      <InlineText
        field={cardField(id, key)}
        value={localizedOverride(section.cards?.[id]?.[key], locale, fallback)}
        label={fallback}
        multiline={key === "body"}
      />
    );
    const heading = text(
      "title",
      defaultTitles[section.kind] ?? "",
      zh ? "模块标题" : "Section title",
    );
    const subtitle = (fallback = "") =>
      text("subtitle", fallback, zh ? "模块副标题" : "Section subtitle");
    const button = (fallback: string) =>
      text("cta_label", fallback, zh ? "按钮文案" : "Button label");
    switch (section.kind) {
      case "hero":
        return (
          <HeroSlider
            locale={locale}
            headline={theme?.hero_headline_override ?? ""}
            section={section}
          />
        );
      case "quick_strip":
        return (
          <section className="border-b border-[#e5e1d8] bg-[#faf8f4]">
            <div className="mc-container grid divide-y divide-[#e5e1d8] md:grid-cols-3 md:divide-x md:divide-y-0">
              {copy.quickStrip.map((card, index) => {
                const id = `service-${index + 1}`;
                return (
                  <InlineLink
                    block
                    locale={locale}
                    field={cardField(id, "href")}
                    key={id}
                    href={section.cards?.[id]?.href || card.href}
                    className="group block px-1 py-3 transition hover:bg-white/70 md:px-6 md:py-6"
                  >
                    <span className="text-xs font-bold uppercase tracking-[0.16em] text-[#7c6131]">
                      {cardText(id, "badge", card.badge)}
                    </span>
                    <h2 className="mt-1.5 font-serif text-lg font-semibold text-[#0f2140] group-hover:text-[#1e3872]">
                      {cardText(id, "title", card.title)}
                    </h2>
                    <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                      {cardText(id, "body", card.subtitle)}
                    </p>
                  </InlineLink>
                );
              })}
            </div>
          </section>
        );
      case "editorial":
        return (
          <section className="bg-white py-8 sm:py-16">
            <div className="mc-container grid items-center gap-10 lg:grid-cols-12">
              <div className="lg:col-span-7">
                <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#7c6131]">
                  {text(
                    "eyebrow",
                    copy.editorial.eyebrow,
                    zh ? "品牌介绍眉题" : "Editorial eyebrow",
                  )}
                </p>
                <h2 className="mt-2 font-serif text-2xl font-semibold text-[#0f2140] sm:text-4xl">
                  {heading}
                </h2>
                <p className="mt-3 font-serif text-lg leading-relaxed text-[#1e3872]">
                  {subtitle(copy.editorial.lead)}
                </p>
                <p className="mt-3 text-sm leading-7 text-slate-700">
                  {text("body", copy.editorial.body, zh ? "品牌介绍正文" : "Editorial body")}
                </p>
                <InlineLink
                  field={sectionField("cta_href")}
                  locale={locale}
                  href={section.cta_href || copy.editorial.ctaHref}
                  className="mc-btn-primary mt-6 gap-2 px-6 py-3 text-sm"
                >
                  <span>{button(copy.editorial.ctaLabel)}</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </InlineLink>
              </div>
              <div className="grid grid-cols-2 gap-3.5 lg:col-span-5">
                {copy.editorial.guarantees.map((item, index) => (
                  <div
                    key={item.title}
                    className="rounded-xl border border-[#e5e1d8] bg-[#faf8f4] p-4.5"
                  >
                    <ShieldCheck className="h-5 w-5 text-[#5f7d41]" aria-hidden="true" />
                    <h3 className="mt-2.5 font-serif text-base font-semibold text-[#0f2140]">
                      {cardText(`guarantee-${index + 1}`, "title", item.title)}
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">
                      {cardText(`guarantee-${index + 1}`, "body", item.detail)}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </section>
        );
      case "new_products":
      case "promotions": {
        const isNew = section.kind === "new_products";
        const products = isNew ? newProducts : promotions;
        if (!products.length && !editable) return null;
        return (
          <section
            className={`border-t border-[#ece8df] py-12 ${
              section.kind === "new_products" ? "bg-[#faf8f4]" : "bg-white"
            }`}
          >
            <div className="mc-container">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2 sm:mb-7 sm:gap-4">
                <div className="min-w-0">
                  <h2 className="wrap-anywhere font-serif text-2xl font-semibold text-[#0f2140] sm:text-3xl">
                    {heading}
                  </h2>
                  {editable || localizedOverride(section.subtitle, locale, "") ? (
                    <p className="mt-1.5 max-w-prose wrap-anywhere text-sm text-slate-600">
                      {subtitle()}
                    </p>
                  ) : null}
                </div>
                <InlineLink
                  field={sectionField("cta_href")}
                  locale={locale}
                  href={section.cta_href || `/shop?${isNew ? "new" : "on_sale"}=1`}
                  className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-[#1e3872] hover:text-[#7c6131]"
                >
                  <span>{button(copy.home.viewAll)}</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </InlineLink>
              </div>
              <div className="sku-grid grid grid-cols-2 gap-2.5 md:grid-cols-3 md:gap-4 lg:grid-cols-5">
                {products.slice(0, 5).map((product) => (
                  <ProductCard key={product.id} product={product} locale={locale} />
                ))}
              </div>
            </div>
          </section>
        );
      }
      case "categories":
        return brands.length || editable ? (
          <section className="mc-container py-12">
            <h2 className="font-serif text-2xl font-semibold">{heading}</h2>
            {(editable || section.subtitle?.[locale]) && <p>{subtitle()}</p>}
            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              {brands.map((brand) => (
                <Link
                  key={brand.name}
                  href={`/${locale}/shop?brand=${encodeURIComponent(brand.name)}`}
                  className="rounded-lg border border-[#e5e1d8] p-4 hover:underline"
                >
                  <strong>{brand.name}</strong>
                  <p className="text-sm">
                    {[brand.origin, ...(brand.tags ?? [])].filter(Boolean).join(" · ")}
                  </p>
                </Link>
              ))}
            </div>
          </section>
        ) : null;
      case "value_pillars":
        return (
          <section className="bg-[#19263f] py-14 text-white">
            <div className="mc-container">
              <h2 className="mb-8 text-center font-serif text-2xl font-semibold text-[#dcba83] sm:text-3xl">
                {heading}
              </h2>
              <div className="grid gap-6 md:grid-cols-3">
                {copy.home.valuePillars.map((pillar, idx) => (
                  <div
                    key={pillar.title}
                    className="rounded-xl border border-white/15 bg-[#222f4c]/70 p-6"
                  >
                    <span className="font-serif text-2xl font-bold text-[#dcba83] tabular-nums">
                      0{idx + 1}
                    </span>
                    <h3 className="mt-2 font-serif text-xl font-semibold text-white">
                      {cardText(`pillar-${idx + 1}`, "title", pillar.title)}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-slate-200">
                      {cardText(`pillar-${idx + 1}`, "body", pillar.desc)}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </section>
        );
      case "reviews":
        return reviews.length > 0 || editable ? (
          <section className="bg-white py-14">
            <div className="mc-container">
              <div className="mb-8 text-center">
                <h2 className="font-serif text-2xl font-semibold text-[#0f2140] sm:text-3xl">
                  {heading}
                </h2>
                <p className="mt-1.5 text-sm text-slate-600">
                  {subtitle(copy.home.reviewsSubtitle)}
                </p>
              </div>
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
                {reviews.map((review) => (
                  <article
                    key={review.id}
                    className="flex flex-col justify-between rounded-xl border border-[#e5e1d8] bg-[#faf8f4] p-5"
                  >
                    <div>
                      <div className="flex items-center gap-0.5 text-[#7c6131]">
                        {[1, 2, 3, 4, 5]
                          .filter((starNum) => starNum <= review.rating)
                          .map((starNum) => (
                            <Star
                              key={`${review.id}-star-${starNum}`}
                              className="h-4 w-4 fill-current"
                              aria-hidden="true"
                            />
                          ))}
                      </div>
                      <h3 className="mt-3 font-serif text-base font-semibold text-[#0f2140]">
                        {review.headline}
                      </h3>
                      <p className="mt-2 text-sm leading-relaxed text-slate-700">{review.body}</p>
                    </div>
                    <p className="mt-4 border-t border-[#e5e1d8] pt-3 text-xs font-semibold text-[#1e3872]">
                      {review.author_masked}
                    </p>
                  </article>
                ))}
              </div>
            </div>
          </section>
        ) : null;
      case "journal":
        return (
          <section className="border-t border-[#ece8df] bg-[#faf8f4] py-14">
            <div className="mc-container">
              <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
                <div>
                  <h2 className="font-serif text-2xl font-semibold text-[#0f2140] sm:text-3xl">
                    {heading}
                  </h2>
                  <p className="mt-1.5 text-sm text-slate-600">
                    {subtitle(copy.home.journalSubtitle)}
                  </p>
                </div>
                <InlineLink
                  field={sectionField("cta_href")}
                  locale={locale}
                  href={section.cta_href || "/blog"}
                  className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-[#1e3872] hover:text-[#7c6131]"
                >
                  <span>{button(copy.home.viewAll)}</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </InlineLink>
              </div>
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
                {journalArticles.map((article) => (
                  <InlineLink
                    block
                    field={cardField(article.slug, "href")}
                    locale={locale}
                    key={article.slug}
                    href={section.cards?.[article.slug]?.href || `/blog/${article.slug}`}
                    className="group flex flex-col overflow-hidden rounded-xl border border-[#e5e1d8] bg-white transition hover:border-[#c9a66b] hover:shadow-md"
                  >
                    <div className="relative aspect-[16/10] overflow-hidden bg-[#0a172d]">
                      <MediaImage
                        fill
                        sizes="(min-width: 768px) 33vw, 100vw"
                        src={resolveMediaUrl(
                          section.cards?.[article.slug]?.image_key || article.imageKey,
                        )}
                        alt={localizedOverride(
                          section.cards?.[article.slug]?.title,
                          locale,
                          article.title,
                        )}
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                      <ImageControl
                        field={cardField(article.slug, "image_key")}
                        label={zh ? "更换文章封面" : "Replace article cover"}
                      />
                    </div>
                    <div className="flex flex-1 flex-col justify-between p-4.5">
                      <div>
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-wide text-[#7c6131]">
                          <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                          {cardText(article.slug, "badge", article.category)}
                        </span>
                        <h3 className="mt-2 line-clamp-2 font-serif text-base font-semibold leading-snug text-[#0f2140] group-hover:text-[#1e3872]">
                          {cardText(article.slug, "title", article.title)}
                        </h3>
                        <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-slate-600">
                          {cardText(article.slug, "body", article.excerpt)}
                        </p>
                      </div>
                      <p className="mt-3.5 text-xs text-slate-600">
                        {formatStoreDate(article.publishedAt, locale)} · {article.readTime}
                      </p>
                    </div>
                  </InlineLink>
                ))}
              </div>
            </div>
          </section>
        );
      case "custom": {
        const subtitleValue = localizedOverride(section.subtitle, locale, "");
        const body = localizedOverride(section.body, locale, "");
        const ctaLabel = localizedOverride(section.cta_label, locale, "");
        return (
          <section className="border-t border-[#ece8df] bg-white py-14">
            <div className="mc-container grid items-center gap-8 lg:grid-cols-2">
              <div>
                <h2 className="font-serif text-3xl font-semibold text-[#0f2140]">{heading}</h2>
                {editable || subtitleValue ? (
                  <p className="mt-3 font-serif text-lg text-[#1e3872]">{subtitle()}</p>
                ) : null}
                {editable || body ? (
                  <p className="mt-4 whitespace-pre-line text-sm leading-7 text-slate-700">
                    {text("body", "", zh ? "图文正文" : "Body")}
                  </p>
                ) : null}
                {editable || (ctaLabel && section.cta_href) ? (
                  <InlineLink
                    field={sectionField("cta_href")}
                    locale={locale}
                    href={section.cta_href ?? ""}
                    className="mc-btn-primary mt-6 gap-2 px-6 py-3 text-sm"
                  >
                    {button("")}
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </InlineLink>
                ) : null}
              </div>
              {editable || section.image_key ? (
                <div className={editable ? "relative min-h-24 rounded-xl bg-stone-100" : ""}>
                  {section.image_key && (
                    <MediaImage
                      width={960}
                      height={540}
                      sizes="(min-width: 768px) 50vw, 100vw"
                      src={resolveMediaUrl(section.image_key)}
                      alt={titleFor(section)}
                      className="max-h-[420px] w-full rounded-xl object-cover"
                    />
                  )}
                  <ImageControl
                    field={sectionField("image_key")}
                    label={zh ? "更换图文图片" : "Replace content image"}
                  />
                </div>
              ) : null}
            </div>
          </section>
        );
      }
    }
  };

  if (active && revision) return <PuckCanvas locale={locale} renderSection={renderSection} />;

  return (
    <div>
      {layout.sections.map((section) => {
        const content = renderSection(section);
        return (
          content && (
            <PreviewRegion
              key={section.id}
              id={section.id}
              label={sectionLabel(section.kind, locale)}
            >
              {content}
            </PreviewRegion>
          )
        );
      })}
    </div>
  );
}
