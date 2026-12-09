import { EN_COPY } from "./en";
import { JA_COPY } from "./ja";
import { KO_COPY } from "./ko";
import type { StorefrontCopy } from "./types";
import { ZH_COPY } from "./zh";

export const LOCALES = ["zh", "en", "ja", "ko"] as const;
export type StoreLocale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: StoreLocale = "zh";

export const LOCALE_LABELS: Record<StoreLocale, string> = {
  zh: "中文",
  en: "English",
  ja: "日本語",
  ko: "한국어",
};

const DATE_LOCALE_TAGS: Record<StoreLocale, string> = {
  zh: "zh-CN",
  en: "en-US",
  ja: "ja-JP",
  ko: "ko-KR",
};

/** Validates and normalizes an incoming route parameter to a supported BCP-47 locale. */
export function resolveLocale(raw: string | undefined): StoreLocale {
  if (!raw) {
    return DEFAULT_LOCALE;
  }
  const normalized = raw.toLowerCase();
  if ((LOCALES as readonly string[]).includes(normalized)) {
    return normalized as StoreLocale;
  }
  if (normalized.startsWith("zh")) {
    return "zh";
  }
  if (normalized.startsWith("ja")) {
    return "ja";
  }
  if (normalized.startsWith("ko")) {
    return "ko";
  }
  if (normalized.startsWith("en")) {
    return "en";
  }
  return DEFAULT_LOCALE;
}

/** Checks strictly whether raw matches one of the statically supported storefront locales. */
export function isSupportedLocale(raw: string): raw is StoreLocale {
  return (LOCALES as readonly string[]).includes(raw);
}

/** Returns localized UI copy for the requested storefront locale. */
export function getDictionary(locale: StoreLocale): StorefrontCopy {
  switch (locale) {
    case "zh":
      return ZH_COPY;
    case "ja":
      return JA_COPY;
    case "ko":
      return KO_COPY;
    case "en":
      return EN_COPY;
  }
}

/** Formats an ISO date string (YYYY-MM-DD) for the requested storefront locale. */
export function formatStoreDate(isoDate: string, locale: StoreLocale): string {
  const parsed = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) {
    return isoDate;
  }
  return new Intl.DateTimeFormat(DATE_LOCALE_TAGS[locale], {
    year: "numeric",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(parsed);
}
