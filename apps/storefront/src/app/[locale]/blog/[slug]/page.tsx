import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactElement } from "react";
import { MediaImage } from "@/components/media-image";
import { formatStoreDate, getDictionary, isSupportedLocale } from "../../../../i18n/config";
import { getJournalArticleBySlug } from "../../../../i18n/static-pages";
import { resolveMediaUrl } from "../../../../lib/media";
import { buildStorefrontMetadata } from "../../../../lib/seo";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}): Promise<Metadata> {
  const { locale, slug } = await params;
  if (!isSupportedLocale(locale)) {
    return {};
  }
  const article = getJournalArticleBySlug(slug, locale);
  return buildStorefrontMetadata(locale, `blog/${slug}`, {
    title: article?.title ?? slug,
    description: article?.excerpt,
    imageKey: article?.imageKey,
    type: "article",
  });
}

export default async function BlogArticlePage({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}): Promise<ReactElement> {
  const { locale, slug } = await params;
  if (!isSupportedLocale(locale)) {
    notFound();
  }
  const copy = getDictionary(locale);
  const article = getJournalArticleBySlug(slug, locale);
  if (!article) {
    notFound();
  }

  return (
    <article className="mc-container py-10">
      <div className="mx-auto max-w-3xl">
        <Link
          href={`/${locale}/blog`}
          className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#1e3872] hover:text-[#dcba83]"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{copy.home.journalTitle}</span>
        </Link>

        <p className="mt-6 text-xs font-bold uppercase tracking-widest text-[#a58852]">
          {article.category} · {formatStoreDate(article.publishedAt, locale)} · {article.readTime}
        </p>
        <h1 className="mt-2 font-serif text-3xl font-semibold text-[#0f2140] sm:text-4xl">
          {article.title}
        </h1>
        <p className="mt-3 text-base leading-relaxed text-[#5b5b5b]">{article.excerpt}</p>

        <div className="mt-6 overflow-hidden rounded border border-[#e5e1d8] bg-[#0a172d]">
          <MediaImage
            width={960}
            height={540}
            sizes="(min-width: 960px) 900px, 100vw"
            loading="eager"
            src={resolveMediaUrl(article.imageKey)}
            alt={article.title}
            className="max-h-96 w-full object-cover"
          />
        </div>

        <div className="mt-8 space-y-6">
          {article.sections.map((section) => (
            <section
              key={section.heading}
              className="rounded border border-[#e5e1d8] bg-[#faf8f4] p-6"
            >
              <h2 className="font-serif text-xl font-semibold text-[#0f2140]">{section.heading}</h2>
              <p className="mt-2 text-sm leading-relaxed text-[#5b5b5b]">{section.body}</p>
            </section>
          ))}
        </div>
      </div>
    </article>
  );
}
