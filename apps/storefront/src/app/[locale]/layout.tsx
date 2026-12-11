import type { Metadata } from "next";
import { EB_Garamond, Lato, Noto_Sans_SC, Noto_Serif_SC } from "next/font/google";
import { notFound } from "next/navigation";
import type { ReactElement, ReactNode } from "react";
import { StoreNavigation } from "../../features/account/store-navigation";
import { CartDrawer } from "../../features/cart/cart-drawer";
import { SiteFooter } from "../../features/layout/site-footer";
import { SiteHeader } from "../../features/layout/site-header";
import { PreviewRegion, VisualPreviewProvider } from "../../features/preview/visual-preview";
import { AppProviders } from "../../features/providers/app-providers";
import { getDictionary, isSupportedLocale, LOCALES } from "../../i18n/config";
import { fetchBrands, fetchStoreConfig } from "../../lib/api";
import { BRAND_CONFIG } from "../../lib/brand";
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

  const [storeConfig, brands] = await Promise.all([fetchStoreConfig(), fetchBrands()]);
  const theme = storeConfig?.theme;
  const accent = theme?.accent_gold_hex ?? "";

  return (
    <html
      lang={locale}
      data-scroll-behavior="smooth"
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
        <AppProviders locale={locale}>
          <VisualPreviewProvider
            initialTheme={theme}
            initialLayout={storeConfig?.homepage}
            adminOrigin={new URL(process.env.ADMIN_ORIGIN || "http://localhost:5175").origin}
          >
            <PreviewRegion id="header" label={locale === "zh" ? "页眉" : "Header"}>
              <SiteHeader
                brands={brands}
                announcement={
                  locale === "zh"
                    ? (theme?.topbar_zh ?? "")
                    : locale === "en"
                      ? (theme?.topbar_en ?? "")
                      : ""
                }
              />
            </PreviewRegion>
            <StoreNavigation>{children}</StoreNavigation>
            <PreviewRegion id="footer" label={locale === "zh" ? "页脚" : "Footer"}>
              <SiteFooter locale={locale} brands={brands} />
            </PreviewRegion>
            <CartDrawer />
          </VisualPreviewProvider>
        </AppProviders>
      </body>
    </html>
  );
}
