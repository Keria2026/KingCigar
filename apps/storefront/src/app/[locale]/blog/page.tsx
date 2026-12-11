import { BookOpen } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactElement } from "react";
import { MediaImage } from "@/components/media-image";
import { getDictionary, isSupportedLocale } from "../../../i18n/config";
import { getJournalArticles } from "../../../i18n/static-pages";
import { resolveMediaUrl } from "../../../lib/media";
import { buildStorefrontMetadata } from "../../../lib/seo";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  if (!isSupportedLocale(locale)) {
    return {};
  }
  const copy = getDictionary(locale);
  return buildStorefrontMetadata(locale, "blog", {
    title: copy.home.journalTitle,
    description: copy.home.journalSubtitle,
  });
}

export default async function BlogIndexPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<ReactElement> {
  const { locale } = await params;
  if (!isSupportedLocale(locale)) {
    notFound();
  }
  const copy = getDictionary(locale);
  const articles = getJournalArticles(locale);

  return (
    <div>
      <section className="bg-[#203156] py-10 text-white">
        <div className="mc-container">
          <h1 className="font-serif text-3xl font-semibold text-white sm:text-4xl">
            {copy.home.journalTitle}
          </h1>
          <p className="mt-2 text-sm text-slate-200">{copy.home.journalSubtitle}</p>
        </div>
      </section>

      <div className="mc-container py-10">
        <div className="grid gap-6 md:grid-cols-2">
          {articles.map((article, index) => (
            <Link
              key={article.slug}
              href={`/${locale}/blog/${article.slug}`}
              className="group overflow-hidden rounded border border-[#e5e1d8] bg-white transition hover:border-[#dcba83] hover:shadow-md"
            >
              <div className="relative aspect-[16/9] overflow-hidden bg-[#0a172d]">
                <MediaImage
                  loading={index < 3 ? "eager" : "lazy"}
                  fill
                  sizes="(min-width: 768px) 33vw, 100vw"
                  src={resolveMediaUrl(article.imageKey)}
                  alt={article.title}
                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                />
              </div>
              <div className="p-6">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#a58852]">
                  <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                  {article.category} · {article.readTime}
                </span>
                <h2 className="mt-2 font-serif text-xl font-semibold text-[#0f2140] group-hover:text-[#1e3872]">
                  {article.title}
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-[#5b5b5b]">{article.excerpt}</p>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
