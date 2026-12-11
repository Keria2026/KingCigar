import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache, type ReactElement } from "react";
import { isSupportedLocale, type StoreLocale } from "../../../../i18n/config";
import { getStaticPageBySlug } from "../../../../i18n/static-pages";

import { getStoreApiClient } from "../../../../lib/api";
import { buildStorefrontMetadata } from "../../../../lib/seo";

const resolvePage = cache(async (slug: string, locale: StoreLocale) => {
  try {
    const { data } = await getStoreApiClient().GET("/v1/store/pages/{locale}/{slug}", {
      params: { path: { locale, slug } },
    });
    if (data) {
      return {
        title: data.title,
        subtitle: data.subtitle,
        sections: [{ heading: "", body: data.content }],
      };
    }
  } catch {
    /* Built-in information pages remain available when the API is unavailable. */
  }
  return getStaticPageBySlug(slug, locale);
});

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}): Promise<Metadata> {
  const { locale, slug } = await params;
  if (!isSupportedLocale(locale)) {
    return {};
  }
  const page = await resolvePage(slug, locale);
  return buildStorefrontMetadata(locale, `pages/${slug}`, {
    title: page?.title ?? slug,
    description: page?.subtitle,
  });
}

export default async function StaticInfoPage({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}): Promise<ReactElement> {
  const { locale, slug } = await params;
  if (!isSupportedLocale(locale)) {
    notFound();
  }
  const page = await resolvePage(slug, locale);
  if (!page) {
    notFound();
  }

  return (
    <div>
      <section className="bg-[#203156] py-10 text-white">
        <div className="mc-container">
          <h1 className="font-serif text-3xl font-semibold text-white sm:text-4xl">{page.title}</h1>
          <p className="mt-2 text-sm text-slate-200">{page.subtitle}</p>
        </div>
      </section>

      <div className="mc-container py-10">
        <div className="mx-auto max-w-3xl space-y-6">
          {page.sections.map((section) => (
            <section
              key={section.heading}
              className="rounded border border-[#e5e1d8] bg-[#faf8f4] p-6"
            >
              {section.heading && (
                <h2 className="font-serif text-xl font-semibold text-[#0f2140]">
                  {section.heading}
                </h2>
              )}
              <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-[#5b5b5b]">
                {section.body}
              </p>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
