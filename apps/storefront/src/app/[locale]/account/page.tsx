import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AccountPanel } from "../../../features/account/account-panel";
import { getDictionary, isSupportedLocale } from "../../../i18n/config";
import { singleValueQuery } from "../../../lib/page-query";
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
}: PageProps<"/[locale]/account">) {
  const [{ locale }, query] = await Promise.all([params, searchParams]);
  if (!isSupportedLocale(locale)) notFound();
  const { mode } = singleValueQuery(query);
  return <AccountPanel locale={locale} register={mode === "register"} />;
}
