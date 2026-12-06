import { ArrowRight, BookOpen, ShieldCheck, Star } from "lucide-react";
import { cookies } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactElement } from "react";
import { HeroSlider } from "../../features/catalog/hero-slider";
import { ProductCard } from "../../features/catalog/product-card";
import { getDictionary, isSupportedLocale } from "../../i18n/config";
import { getJournalArticles } from "../../i18n/static-pages";
import {
  fetchCollectionDetail,
  fetchCollections,
  fetchReviews,
  fetchStoreConfig,
} from "../../lib/api";
import { BRAND_CONFIG } from "../../lib/brand";
import { CURRENCY_COOKIE_NAME, resolvePreferredCurrency } from "../../lib/currency";
import { resolveMediaUrl } from "../../lib/media";

export const dynamic = "force-dynamic";

/**
 * 1:1 Mister Cigar storefront homepage combining Hero Slider, 3-card Swiss Bonded Quick Strip,
 * Editorial Authenticity Block, 5-column New & Promotions grids, 5-column Categories,
 * 3-column Service Pillars, Verified Chinese Reviews, and 4-column Cigar Journal.
 */
export default async function HomePage({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<ReactElement> {
  const { locale } = await params;
  if (!isSupportedLocale(locale)) {
    notFound();
  }

  const cookieStore = await cookies();
  const currency = resolvePreferredCurrency(cookieStore.get(CURRENCY_COOKIE_NAME)?.value, locale);
  const copy = getDictionary(locale);

  const [newCollection, promoCollection, allCollections, reviews, config] = await Promise.all([
    fetchCollectionDetail("new-cigars", locale, currency, "featured"),
    fetchCollectionDetail("promotions", locale, currency, "featured"),
    fetchCollections(locale),
    fetchReviews(locale, 4),
    fetchStoreConfig(),
  ]);
  const featuredCollections = [
    { detail: newCollection, background: "bg-[#faf8f4]" },
    { detail: promoCollection, background: "bg-white" },
  ];
  const categories = BRAND_CONFIG.categoryStrip.flatMap(({ slug, imageKey }) => {
    const collection = allCollections.find((item) => item.slug === slug);
    return collection ? [{ collection, imageKey }] : [];
  });

  const theme = config?.theme;
  const journalArticles = getJournalArticles(locale).slice(0, 4);

  return (
    <div>
      {/* 1. Full-Bleed Dark Luxury Hero Carousel */}
      <HeroSlider
        locale={locale}
        headline={theme?.hero_headline_override ?? ""}
        collections={allCollections}
      />

      {/* 2. 3-Card Swiss Bonded Quick Strip */}
      {theme?.show_quick_strip !== false && (
        <section className="border-b border-[#e5e1d8] bg-[#f8f7f4] py-6">
          <div className="mc-container grid gap-4 md:grid-cols-3">
            {copy.quickStrip.map((card) => (
              <Link
                key={card.badge}
                href={`/${locale}${card.href}`}
                className="group rounded-[3px] border border-[#e5e1d8] bg-white p-5 transition hover:border-[#dcba83] hover:shadow-sm"
              >
                <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#a58852]">
                  {card.badge}
                </span>
                <h2 className="mt-1.5 font-serif text-lg font-semibold text-[#0f2140] group-hover:text-[#1e3872]">
                  {card.title}
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-[#5b5b5b]">{card.subtitle}</p>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* 3. Editorial Provenance Block ("购买优质正宗雪茄") */}
      {theme?.show_editorial !== false && (
        <section className="bg-white py-12 sm:py-14">
          <div className="mc-container grid items-center gap-10 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <p className="text-xs font-bold uppercase tracking-[0.22em] text-[#a58852]">
                {copy.editorial.eyebrow}
              </p>
              <h2 className="mt-2 font-serif text-3xl font-semibold text-[#0f2140] sm:text-4xl">
                {copy.editorial.title}
              </h2>
              <p className="mt-3 font-serif text-lg leading-relaxed text-[#1e3872]">
                {copy.editorial.lead}
              </p>
              <p className="mt-3 text-sm leading-relaxed text-[#5b5b5b]">{copy.editorial.body}</p>
              <Link
                href={`/${locale}${copy.editorial.ctaHref}`}
                className="mc-btn-primary mt-6 gap-2 px-6 py-3 text-xs uppercase"
              >
                <span>{copy.editorial.ctaLabel}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>

            <div className="grid grid-cols-2 gap-3 lg:col-span-5">
              {copy.editorial.guarantees.map((item) => (
                <div key={item.title} className="rounded border border-[#e5e1d8] bg-[#faf8f4] p-4">
                  <ShieldCheck className="h-5 w-5 text-[#7a9c59]" aria-hidden="true" />
                  <h3 className="mt-2.5 font-serif text-base font-semibold text-[#0f2140]">
                    {item.title}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-[#5b5b5b]">{item.detail}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {featuredCollections.map(({ detail, background }) => {
        if (!detail?.products.length) return null;
        const { collection, products } = detail;
        return (
          <section
            key={collection.slug}
            className={`border-t border-[#ece8df] py-12 ${background}`}
          >
            <div className="mc-container">
              <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
                <div className="min-w-0">
                  <h2 className="wrap-anywhere font-serif text-2xl font-semibold text-[#0f2140] sm:text-3xl">
                    {collection.title}
                  </h2>
                  {collection.description ? (
                    <p className="mt-1 max-w-prose wrap-anywhere text-xs text-[#5b5b5b] sm:text-sm">
                      {collection.description}
                    </p>
                  ) : null}
                </div>
                <Link
                  href={`/${locale}/collections/${collection.slug}`}
                  className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#1e3872] hover:text-[#dcba83]"
                >
                  <span>{copy.home.viewAll}</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5">
                {products.slice(0, 5).map((product) => (
                  <ProductCard key={product.id} product={product} locale={locale} />
                ))}
              </div>
            </div>
          </section>
        );
      })}

      {/* 6. 5-Column Cigar Categories ("雪茄类别") */}
      {categories.length > 0 ? (
        <section className="border-t border-[#ece8df] bg-[#faf8f4] py-12">
          <div className="mc-container">
            <div className="mb-7 text-center">
              <h2 className="font-serif text-2xl font-semibold text-[#0f2140] sm:text-3xl">
                {copy.home.categoriesTitle}
              </h2>
              <p className="mt-1 text-xs text-[#5b5b5b] sm:text-sm">
                {copy.home.categoriesSubtitle}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
              {categories.map(({ collection, imageKey }) => (
                <Link
                  key={collection.slug}
                  href={`/${locale}/collections/${collection.slug}`}
                  className="group relative overflow-hidden rounded-[4px] border border-[#dcba83]/30 bg-[#0f2140] shadow-sm"
                >
                  <img
                    src={resolveMediaUrl(imageKey)}
                    alt=""
                    width={600}
                    height={720}
                    className="aspect-[5/6] w-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#091326] via-[#091326]/75 to-transparent p-3.5 text-center">
                    <span className="inline-block rounded bg-[#dcba83] px-2 py-0.5 text-[10px] font-bold text-[#0f2140]">
                      {collection.product_count}
                    </span>
                    <p
                      title={collection.title}
                      className="mt-1 line-clamp-2 wrap-anywhere text-xs font-bold text-white group-hover:text-[#dcba83]"
                    >
                      {collection.title}
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </section>
      ) : null}

      {/* 7. 3-Column Dark Navy Swiss Craft & Dispatch Pillars */}
      <section className="bg-[#19263f] py-12 text-white">
        <div className="mc-container">
          <h2 className="mb-8 text-center font-serif text-2xl font-semibold text-[#dcba83] sm:text-3xl">
            {copy.home.valuePillarsTitle}
          </h2>
          <div className="grid gap-6 md:grid-cols-3">
            {copy.home.valuePillars.map((pillar, idx) => (
              <div
                key={pillar.title}
                className="rounded border border-white/15 bg-[#222f4c]/70 p-6"
              >
                <span className="font-serif text-2xl font-bold text-[#dcba83]">0{idx + 1}</span>
                <h3 className="mt-2 font-serif text-xl font-semibold text-white">{pillar.title}</h3>
                <p className="mt-2 text-xs leading-relaxed text-slate-300">{pillar.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 8. Verified Aficionado Reviews */}
      {theme?.show_reviews !== false && reviews.length > 0 ? (
        <section className="bg-white py-12">
          <div className="mc-container">
            <div className="mb-7 text-center">
              <h2 className="font-serif text-2xl font-semibold text-[#0f2140] sm:text-3xl">
                {copy.home.reviewsTitle}
              </h2>
              <p className="mt-1 text-xs text-[#5b5b5b] sm:text-sm">{copy.home.reviewsSubtitle}</p>
            </div>

            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
              {reviews.map((rev) => (
                <article
                  key={rev.id}
                  className="flex flex-col justify-between rounded border border-[#e5e1d8] bg-[#faf8f4] p-5"
                >
                  <div>
                    <div className="flex items-center gap-0.5 text-[#dcba83]">
                      {[1, 2, 3, 4, 5]
                        .filter((starNum) => starNum <= rev.rating)
                        .map((starNum) => (
                          <Star
                            key={`${rev.id}-star-${starNum}`}
                            className="h-3.5 w-3.5 fill-current"
                            aria-hidden="true"
                          />
                        ))}
                    </div>
                    <h3 className="mt-2.5 font-serif text-base font-semibold text-[#0f2140]">
                      {rev.headline}
                    </h3>
                    <p className="mt-2 text-xs leading-relaxed text-[#5b5b5b]">{rev.body}</p>
                  </div>
                  <p className="mt-4 border-t border-[#e5e1d8] pt-3 text-[11px] font-bold text-[#1e3872]">
                    {rev.author_masked}
                  </p>
                </article>
              ))}
            </div>
          </div>
        </section>
      ) : null}

      {/* 9. 4-Column Cigar Journal ("雪茄志 · 最新资讯") */}
      {theme?.show_journal !== false && (
        <section className="border-t border-[#ece8df] bg-[#faf8f4] py-12">
          <div className="mc-container">
            <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2 className="font-serif text-2xl font-semibold text-[#0f2140] sm:text-3xl">
                  {copy.home.journalTitle}
                </h2>
                <p className="mt-1 text-xs text-[#5b5b5b] sm:text-sm">
                  {copy.home.journalSubtitle}
                </p>
              </div>
              <Link
                href={`/${locale}/blog`}
                className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#1e3872] hover:text-[#dcba83]"
              >
                <span>{copy.home.viewAll}</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>

            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {journalArticles.map((article) => (
                <Link
                  key={article.slug}
                  href={`/${locale}/blog/${article.slug}`}
                  className="group flex flex-col overflow-hidden rounded border border-[#e5e1d8] bg-white transition hover:border-[#dcba83] hover:shadow-md"
                >
                  <div className="aspect-[16/10] overflow-hidden bg-[#0a172d]">
                    <img
                      src={resolveMediaUrl(article.imageKey)}
                      alt={article.title}
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                  </div>
                  <div className="flex flex-1 flex-col justify-between p-4">
                    <div>
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[#a58852]">
                        <BookOpen className="h-3 w-3" aria-hidden="true" />
                        {article.category}
                      </span>
                      <h3 className="mt-1.5 line-clamp-2 font-serif text-base font-semibold leading-snug text-[#0f2140] group-hover:text-[#1e3872]">
                        {article.title}
                      </h3>
                      <p className="mt-2 line-clamp-3 text-xs leading-relaxed text-[#5b5b5b]">
                        {article.excerpt}
                      </p>
                    </div>
                    <p className="mt-3 text-[11px] text-slate-400">
                      {article.publishedAt} · {article.readTime}
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
