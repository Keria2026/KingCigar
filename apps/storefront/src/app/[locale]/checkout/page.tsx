import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactElement } from "react";
import { CheckoutForm } from "../../../features/checkout/checkout-form";
import { getDictionary, isSupportedLocale } from "../../../i18n/config";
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
  return {
    ...buildStorefrontMetadata(locale, "checkout", {
      title: copy.checkout.title,
      description: copy.checkout.subtitle,
    }),
    robots: { index: false, follow: false },
  };
}

export default async function CheckoutPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<ReactElement> {
  const { locale } = await params;
  if (!isSupportedLocale(locale)) {
    notFound();
  }
  return <CheckoutForm locale={locale} />;
}
