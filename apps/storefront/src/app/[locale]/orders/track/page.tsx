import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactElement } from "react";
import { OrderTracker } from "../../../../features/orders/order-tracker";
import { getDictionary, isSupportedLocale } from "../../../../i18n/config";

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
  return {
    title: copy.tracker.title,
  };
}

export default async function TrackOrderPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ order?: string; email?: string }>;
}): Promise<ReactElement> {
  const { locale } = await params;
  if (!isSupportedLocale(locale)) {
    notFound();
  }
  const query = await searchParams;
  return (
    <OrderTracker
      locale={locale}
      initialOrderNumber={query.order ?? ""}
      initialEmail={query.email ?? ""}
    />
  );
}
