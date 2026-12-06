import { notFound } from "next/navigation";
import { AccountPanel } from "../../../features/account/account-panel";
import { isSupportedLocale } from "../../../i18n/config";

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
