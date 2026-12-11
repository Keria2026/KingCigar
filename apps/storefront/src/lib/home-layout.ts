import type { components } from "@repo/api-client";
import type { StoreLocale } from "../i18n/config";

export type HomeLayout = components["schemas"]["HomeLayout"];
export type HomeSection = components["schemas"]["HomeSection"];
export type HomeBannerSlide = components["schemas"]["HomeBannerSlide"];
export type ThemeSettings = components["schemas"]["ThemeSettings"];

/** Last-resort offline structure; normal requests always use the API-published layout. */
export const DEFAULT_HOME_LAYOUT: HomeLayout = {
  version: 1,
  header: {
    show_topbar: true,
    show_account: true,
    show_order_tracking: true,
    show_language: true,
    show_search: true,
    show_wishlist: true,
  },
  sections: [
    { id: "banner", kind: "hero", enabled: true, slides: [] },
    { id: "quick-strip", kind: "quick_strip", enabled: true },
    { id: "editorial", kind: "editorial", enabled: true },
    { id: "new-products", kind: "new_products", enabled: true },
    { id: "promotions", kind: "promotions", enabled: true },
    { id: "categories", kind: "categories", enabled: true },
    { id: "value-pillars", kind: "value_pillars", enabled: true },
    { id: "reviews", kind: "reviews", enabled: true },
    { id: "journal", kind: "journal", enabled: true },
  ],
  footer: {
    show_partners: true,
    show_policies: true,
    show_contact: true,
    show_payments: true,
  },
};

export function localizedOverride(
  value: Record<string, string> | undefined,
  locale: StoreLocale,
  fallback: string,
): string {
  const override = value?.[locale]?.trim();
  return override || fallback;
}

/** Store editor paths without a language segment follow the current browsing language. */
export function storefrontHref(href: string, locale: StoreLocale): string {
  if (!href.startsWith("/") || /^\/(?:zh|en|ja|ko)(?:[/?#]|$)/.test(href)) return href;
  return `/${locale}${href}`;
}

export const sectionLabels: Record<HomeSection["kind"], [string, string]> = {
  hero: ["Banner 主视觉", "Hero banner"],
  quick_strip: ["服务亮点栏", "Service highlights"],
  editorial: ["品牌溯源介绍", "Brand editorial"],
  new_products: ["最新上架", "New arrivals"],
  promotions: ["惊喜促销", "Surprise deals"],
  categories: ["品牌导航", "Brand navigation"],
  value_pillars: ["品质服务模块", "Service pillars"],
  reviews: ["顾客评价模块", "Customer reviews"],
  journal: ["资讯内容模块", "Journal articles"],
  custom: ["自定义图文模块", "Custom content"],
};

export function sectionLabel(kind: HomeSection["kind"], locale: StoreLocale): string {
  return sectionLabels[kind][locale === "zh" ? 0 : 1];
}
