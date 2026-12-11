import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AccountPanel } from "../../../features/account/account-panel";
import { getDictionary, isSupportedLocale } from "../../../i18n/config";
import { buildStorefrontMetadata } from "../../../lib/seo";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  if (!isSupportedLocale(locale)) return {};
  return buildStorefrontMetadata(locale, "account", { title: getDictionary(locale).accountLabel });
}

export default async function AccountPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ mode?: string | string[] }>;
}) {
  const [{ locale }, { mode }] = await Promise.all([params, searchParams]);
  if (!isSupportedLocale(locale)) notFound();
  return <AccountPanel locale={locale} register={mode === "register"} />;
}
