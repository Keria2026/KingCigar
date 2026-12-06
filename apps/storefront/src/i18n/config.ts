import { EN_COPY } from "./en";
import type { StorefrontCopy } from "./types";
import { ZH_COPY } from "./zh";

export const LOCALES = ["zh", "en", "fr", "de"] as const;
export type StoreLocale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: StoreLocale = "zh";

export const LOCALE_LABELS: Record<StoreLocale, string> = {
  zh: "中文",
  en: "English",
  fr: "Français",
  de: "Deutsch",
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
  if (normalized.startsWith("fr")) {
    return "fr";
  }
  if (normalized.startsWith("de")) {
    return "de";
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

/** Returns localized UI copy for the requested storefront locale (`fr`/`de` gracefully use concise English fallback where backend catalog data stays fully French/German). */
export function getDictionary(locale: StoreLocale): StorefrontCopy {
  if (locale === "zh") {
    return ZH_COPY;
  }
  return EN_COPY;
}
