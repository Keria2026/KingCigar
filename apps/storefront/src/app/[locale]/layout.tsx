import type { Metadata } from "next";
import { EB_Garamond, Lato, Noto_Sans_SC, Noto_Serif_SC } from "next/font/google";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import type { ReactElement, ReactNode } from "react";
import { StoreNavigation } from "../../features/account/store-navigation";
import { CartDrawer } from "../../features/cart/cart-drawer";
import { SiteFooter } from "../../features/layout/site-footer";
import { SiteHeader } from "../../features/layout/site-header";
import { AppProviders } from "../../features/providers/app-providers";
import { getDictionary, isSupportedLocale, LOCALES } from "../../i18n/config";
import { fetchCollections, fetchStoreConfig } from "../../lib/api";
import { BRAND_CONFIG } from "../../lib/brand";
import { CURRENCY_COOKIE_NAME, resolvePreferredCurrency } from "../../lib/currency";
import { buildCanonicalUrl, buildHreflangAlternates } from "../../lib/seo";
import "../globals.css";

const ebGaramond = EB_Garamond({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-eb-garamond",
  display: "swap",
});

const lato = Lato({
  subsets: ["latin"],
  weight: ["400", "700", "900"],
  variable: "--font-lato",
  display: "swap",
});

const notoSerifSC = Noto_Serif_SC({
  weight: ["500", "600", "700"],
  variable: "--font-noto-serif-sc",
  display: "swap",
  preload: false,
});

const notoSansSC = Noto_Sans_SC({
  weight: ["400", "500", "700"],
  variable: "--font-noto-sans-sc",
  display: "swap",
  preload: false,
});

export const dynamic = "force-dynamic";

export function generateStaticParams(): Array<{ locale: string }> {
  return LOCALES.map((locale) => ({ locale }));
}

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
    title: {
      default: `${BRAND_CONFIG.brandName} · ${copy.brandTagline}`,
      template: `%s | ${BRAND_CONFIG.brandName}`,
    },
    description: copy.editorial.lead,
    alternates: {
      canonical: buildCanonicalUrl(locale),
      languages: buildHreflangAlternates(),
    },
  };
}

export default async function LocaleLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}): Promise<ReactElement> {
  const { locale } = await params;
  if (!isSupportedLocale(locale)) {
    notFound();
  }

  const [cookieStore, storeConfig, collections] = await Promise.all([
    cookies(),
    fetchStoreConfig(),
    fetchCollections(locale),
  ]);
  const theme = storeConfig?.theme;
  const accent = theme?.accent_gold_hex ?? "";
  const allowedCurrencyCodes = storeConfig?.currencies.map((item) => item.code);
  const initialCurrency = resolvePreferredCurrency(
    cookieStore.get(CURRENCY_COOKIE_NAME)?.value,
    locale,
    allowedCurrencyCodes,
  );

  return (
    <html
      lang={locale}
      className={`${ebGaramond.variable} ${lato.variable} ${notoSerifSC.variable} ${notoSansSC.variable}`}
    >
      <body
        data-store-theme={theme?.theme_preset ?? "classic_navy_gold"}
        className="flex min-h-screen flex-col bg-white text-[#5b5b5b] antialiased"
        style={
          {
            "--font-serif": "var(--font-eb-garamond), var(--font-noto-serif-sc)",
            "--mc-gold": /^#[\da-f]{6}$/i.test(accent) ? accent : "#dcba83",
            "--font-sans": "var(--font-lato), var(--font-noto-sans-sc)",
          } as Record<string, string>
        }
      >
        <AppProviders
          locale={locale}
          initialCurrency={initialCurrency}
          currencies={storeConfig?.currencies ?? []}
        >
          <SiteHeader
            collections={collections}
            announcement={
              locale === "zh"
                ? (theme?.topbar_zh ?? "")
                : locale === "en"
                  ? (theme?.topbar_en ?? "")
                  : ""
            }
          />
          <StoreNavigation>{children}</StoreNavigation>
          <SiteFooter locale={locale} collections={collections} />
          <CartDrawer />
        </AppProviders>
      </body>
    </html>
  );
}
