import { notFound, permanentRedirect } from "next/navigation";
import { isSupportedLocale } from "../../../../i18n/config";

const filters: Record<string, string> = {
  "cuban-cigars": "?origin=CU",
  "dominican-cigars": "?origin=DO",
  "honduran-cigars": "?origin=HN",
  "nicaraguan-cigars": "?origin=NI",
  "new-cigars": "?new=1",
  promotions: "?on_sale=1",
};
export default async function LegacyCollection({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}) {
  const { locale, slug } = await params;
  if (!isSupportedLocale(locale)) notFound();
  permanentRedirect(`/${locale}/shop${Object.hasOwn(filters, slug) ? filters[slug] : ""}`);
}
