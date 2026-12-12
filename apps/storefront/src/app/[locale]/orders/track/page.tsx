import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactElement } from "react";
import { OrderTracker } from "../../../../features/orders/order-tracker";
import { getDictionary, isSupportedLocale } from "../../../../i18n/config";
import { singleValueQuery } from "../../../../lib/page-query";
import { buildStorefrontMetadata } from "../../../../lib/seo";

export const dynamic = "force-dynamic";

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
  return buildStorefrontMetadata(locale, "orders/track", {
    title: copy.tracker.title,
    description: copy.tracker.subtitle,
  });
}

export default async function TrackOrderPage({
  params,
  searchParams,
}: PageProps<"/[locale]/orders/track">): Promise<ReactElement> {
  const { locale } = await params;
  if (!isSupportedLocale(locale)) {
    notFound();
  }
  const query = singleValueQuery(await searchParams);
  return (
    <OrderTracker
      locale={locale}
      initialOrderNumber={query.order ?? ""}
      initialEmail={query.email ?? ""}
    />
  );
}
