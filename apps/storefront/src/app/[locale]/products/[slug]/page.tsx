import { Star } from "lucide-react";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactElement } from "react";
import { PDPAssuranceAccordion } from "../../../../features/catalog/pdp-assurance-accordion";
import { ProductBuyBox } from "../../../../features/catalog/product-buy-box";
import { ProductCard } from "../../../../features/catalog/product-card";
import { ProductGallery } from "../../../../features/catalog/product-gallery";
import { StrengthDots } from "../../../../features/catalog/strength-dots";
import { getDictionary, isSupportedLocale } from "../../../../i18n/config";
import { fetchProductDetail } from "../../../../lib/api";
import { BRAND_CONFIG } from "../../../../lib/brand";
import { CURRENCY_COOKIE_NAME, resolvePreferredCurrency } from "../../../../lib/currency";
import { formatTenths, resolveAbsoluteMediaUrl } from "../../../../lib/media";
import {
  buildCanonicalUrl,
  buildHreflangAlternates,
  buildProductJsonLd,
  serializeJsonLd,
} from "../../../../lib/seo";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}): Promise<Metadata> {
  const { locale, slug } = await params;
  if (!isSupportedLocale(locale)) {
    return {};
  }
  const detail = await fetchProductDetail(slug, locale, locale === "zh" ? "CNY" : "CHF");
  return {
    title: detail?.title ?? slug.replaceAll("-", " "),
    description: detail?.short_description ?? "",
    alternates: {
      canonical: buildCanonicalUrl(locale, `products/${slug}`),
      languages: buildHreflangAlternates(`products/${slug}`),
    },
  };
}

export default async function ProductDetailPage({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}): Promise<ReactElement> {
  const { locale, slug } = await params;
  if (!isSupportedLocale(locale)) {
    notFound();
  }

  const cookieStore = await cookies();
  const currency = resolvePreferredCurrency(cookieStore.get(CURRENCY_COOKIE_NAME)?.value, locale);
  const copy = getDictionary(locale);

  const product = await fetchProductDetail(slug, locale, currency);
  if (!product) {
    notFound();
  }

  const defaultSku = product.skus.find((sku) => sku.is_default) ?? product.skus[0];
  const allImageKeys = [
    product.primary_image_key,
    ...product.gallery_image_keys,
    ...product.skus.flatMap((sku) => [sku.image_key, ...sku.gallery_image_keys]),
  ];

  const jsonLd = serializeJsonLd(
    buildProductJsonLd({
      slug: product.slug,
      locale,
      title: product.title,
      description: product.short_description,
      brand: product.brand,
      skuCode: defaultSku?.sku_code ?? product.slug,
      imageUrl: resolveAbsoluteMediaUrl(
        defaultSku?.image_key || product.primary_image_key,
        BRAND_CONFIG.siteUrl,
      ),
      priceMinor: defaultSku?.sale_price_minor ?? 0,
      currency: product.currency,
      inStock: (defaultSku?.available_stock ?? 0) > 0,
      ratingTenths: product.rating_tenths,
      reviewCount: product.review_count,
    }),
  );

  // Exact 14-row Mister Cigar PDP technical specifications table
  const packagingSummary = product.skus.map((sku) => sku.packaging_label).join(" / ");
  const specRows: Array<{ label: string; value: string; strengthDots?: number }> = [
    { label: copy.pdp.specRows.originCountry, value: product.origin_country },
    { label: copy.pdp.specRows.manufacturer, value: product.manufacturer },
    { label: copy.pdp.specRows.brand, value: product.brand },
    { label: copy.pdp.specRows.packaging, value: packagingSummary || product.origin_label },
    { label: copy.pdp.specRows.wrapper, value: product.wrapper_origin },
    { label: copy.pdp.specRows.binder, value: product.binder_origin },
    { label: copy.pdp.specRows.filler, value: product.filler_origin },
    { label: copy.pdp.specRows.vitola, value: product.vitola },
    {
      label: copy.pdp.specRows.lengthMm,
      value: product.length_mm > 0 ? `${product.length_mm} mm` : "—",
    },
    {
      label: copy.pdp.specRows.diameterMm,
      value:
        product.diameter_tenths_mm > 0 ? `${formatTenths(product.diameter_tenths_mm)} mm` : "—",
    },
    {
      label: copy.pdp.specRows.strength,
      value: product.strength_level > 0 ? `${product.strength_level} / 5` : "—",
      strengthDots: product.strength_level,
    },
    { label: copy.pdp.specRows.terroir, value: product.terroir_label },
    { label: copy.pdp.specRows.duration, value: product.smoking_duration || "—" },
    {
      label: copy.pdp.specRows.ringGauge,
      value: product.ring_gauge > 0 ? String(product.ring_gauge) : "—",
    },
  ];

  return (
    <div className="bg-white py-8">
      <script
        type="application/ld+json"
        // biome-ignore lint/security/noDangerouslySetInnerHtml: serialized JSON-LD with `<` escaped per OWASP policy
        dangerouslySetInnerHTML={{ __html: jsonLd }}
      />

      <div className="mc-container">
        {/* Breadcrumb */}
        <nav
          aria-label="Breadcrumb"
          className="mb-6 flex flex-wrap items-center gap-2 text-xs text-[#6d6658]"
        >
          <Link href={`/${locale}`} className="hover:text-[#0f2140] hover:underline">
            {copy.shop.breadcrumbHome}
          </Link>
          <span aria-hidden="true">/</span>
          <Link href={`/${locale}/shop`} className="hover:text-[#0f2140] hover:underline">
            {copy.shop.breadcrumbShop}
          </Link>
          <span aria-hidden="true">/</span>
          <span className="font-semibold text-[#0f2140]">{product.title}</span>
        </nav>

        {/* Top Two-Column PDP Showcase */}
        <div className="grid gap-10 lg:grid-cols-12">
          <div className="lg:col-span-6">
            <ProductGallery
              title={product.title}
              imageKeys={allImageKeys}
              aficionadoScore={product.aficionado_score}
              journalScore={product.journal_score}
            />
          </div>

          <div className="lg:col-span-6">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#7c6131]">
              {product.origin_label} · {product.brand}
            </p>
            <h1 className="mt-2 font-serif text-3xl font-semibold leading-tight text-[#0f2140] sm:text-4xl">
              {product.title}
            </h1>
            <p className="mt-2.5 text-sm leading-relaxed text-slate-700">
              {product.short_description}
            </p>

            {product.review_count > 0 ? (
              <div className="mt-3.5 flex items-center gap-2 text-sm text-[#0f2140]">
                <span
                  aria-hidden="true"
                  className="inline-flex items-center gap-0.5 text-[#7c6131]"
                >
                  {[1, 2, 3, 4, 5].map((starIdx) => {
                    const filled = starIdx <= Math.round(product.rating_tenths / 10);
                    return (
                      <Star
                        key={starIdx}
                        className={`h-4 w-4 ${filled ? "fill-current text-[#7c6131]" : "text-slate-300"}`}
                        aria-hidden="true"
                      />
                    );
                  })}
                </span>
                <span className="font-bold tabular-nums">
                  {formatTenths(product.rating_tenths)} / 5.0
                </span>
                <span className="text-xs text-slate-600 tabular-nums">
                  ({product.review_count})
                </span>
              </div>
            ) : null}

            <div className="mt-6">
              <ProductBuyBox product={product} locale={locale} />
            </div>
          </div>
        </div>

        {/* Lower Details: 14-Row Specification Table + Tasting Notes */}
        <section className="mt-14 grid gap-10 border-t border-[#e5e1d8] pt-10 lg:grid-cols-12">
          <div className="lg:col-span-6">
            <h2 className="mb-4 font-serif text-2xl font-semibold text-[#0f2140]">
              {copy.pdp.specHeading}
            </h2>
            <div className="overflow-hidden rounded-xl border border-[#e5e1d8]">
              <table className="w-full text-left text-sm">
                <tbody>
                  {specRows.map((row, idx) => (
                    <tr key={row.label} className={idx % 2 === 0 ? "bg-[#faf8f4]" : "bg-white"}>
                      <th
                        scope="row"
                        className="w-2/5 border-b border-[#ece8df] px-4 py-3 font-semibold text-[#0f2140]"
                      >
                        {row.label}
                      </th>
                      <td className="border-b border-[#ece8df] px-4 py-3 text-slate-700">
                        {row.strengthDots !== undefined && row.strengthDots > 0 ? (
                          <div className="flex items-center gap-2.5">
                            <StrengthDots level={row.strengthDots} label={row.label} />
                            <span className="text-xs font-semibold tabular-nums">{row.value}</span>
                          </div>
                        ) : (
                          row.value || "—"
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="space-y-8 lg:col-span-6">
            <div>
              <h2 className="mb-3 font-serif text-2xl font-semibold text-[#0f2140]">
                {copy.pdp.tastingHeading}
              </h2>
              <div className="rounded-xl border border-[#e5e1d8] bg-[#faf8f4] p-6 text-sm leading-7 text-slate-700">
                {product.description}
              </div>
            </div>

            <PDPAssuranceAccordion locale={locale} />

            {product.reviews.length > 0 ? (
              <div>
                <h2 className="mb-3 font-serif text-2xl font-semibold text-[#0f2140]">
                  {copy.pdp.reviewsHeading}
                </h2>
                <div className="space-y-3">
                  {product.reviews.map((rev) => (
                    <article
                      key={rev.id}
                      className="rounded-xl border border-[#e5e1d8] bg-white p-5"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="inline-flex items-center gap-0.5 text-[#7c6131]">
                          {[1, 2, 3, 4, 5].map((starNum) => (
                            <Star
                              key={`${rev.id}-star-${starNum}`}
                              className={`h-4 w-4 ${starNum <= rev.rating ? "fill-current" : "text-slate-300"}`}
                              aria-hidden="true"
                            />
                          ))}
                        </span>
                        <span className="font-semibold text-[#5f7d41]">
                          {locale === "zh" ? "已认证海淘评价" : "Verified Haitao"}
                        </span>
                      </div>
                      <h3 className="mt-2 font-serif text-base font-semibold text-[#0f2140]">
                        {rev.headline}
                      </h3>
                      <p className="mt-1.5 text-sm leading-relaxed text-slate-700">{rev.body}</p>
                      <p className="mt-2.5 text-xs font-semibold text-[#1e3872]">
                        {rev.author_masked}
                      </p>
                    </article>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        </section>

        {/* Related Cigars */}
        {product.related_products.length > 0 ? (
          <section className="mt-14 border-t border-[#e5e1d8] pt-10">
            <h2 className="mb-6 font-serif text-2xl font-semibold text-[#0f2140]">
              {copy.pdp.relatedHeading}
            </h2>
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {product.related_products.slice(0, 4).map((rel) => (
                <ProductCard key={rel.id} product={rel} locale={locale} />
              ))}
            </div>
          </section>
        ) : null}
      </div>
    </div>
  );
}
