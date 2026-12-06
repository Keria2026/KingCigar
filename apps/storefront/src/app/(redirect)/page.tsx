import { redirect } from "next/navigation";
import { DEFAULT_LOCALE } from "../../i18n/config";

/** Redirects bare root to the localized storefront and preserves campaign parameters. */
export default async function RootRedirectPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}): Promise<never> {
  const source = await searchParams;
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(source)) {
    for (const item of Array.isArray(value) ? value : value === undefined ? [] : [value]) {
      query.append(key, item);
    }
  }
  redirect(`/${DEFAULT_LOCALE}${query.size ? `?${query}` : ""}`);
}
