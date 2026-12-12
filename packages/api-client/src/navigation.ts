import type { components } from "./schema";

export type HeaderNavItem = components["schemas"]["HeaderNavItem"];

export const NAVIGATION_REGION = "navigation:";

export const NAVIGATION_TEXT = {
  zh: {
    cigars: "品牌",
    origins: "产区",
    shopAll: "全部商品",
    deals: "惊喜促销",
    arrivals: "最新上架",
  },
  en: {
    cigars: "Brands",
    origins: "Origins",
    shopAll: "Shop All",
    deals: "Surprise Deals",
    arrivals: "New Arrivals",
  },
  ja: {
    cigars: "ブランド",
    origins: "産地",
    shopAll: "全商品一覧",
    deals: "サプライズセール",
    arrivals: "新着商品",
  },
  ko: {
    cigars: "브랜드",
    origins: "산지",
    shopAll: "전체 상품",
    deals: "깜짝 할인",
    arrivals: "신상품",
  },
} as const;

/** Existing storefronts inherit this order until an operator edits their navigation. */
export function headerNavItems(
  header: components["schemas"]["HomeHeaderSettings"],
): HeaderNavItem[] {
  const link = (id: "shopAll" | "deals" | "arrivals", href: string): HeaderNavItem => ({
    id: id === "shopAll" ? "shop" : id,
    kind: "link",
    enabled: true,
    href,
    label: Object.fromEntries(
      Object.entries(NAVIGATION_TEXT).map(([locale, text]) => [locale, text[id]]),
    ),
  });
  const items: HeaderNavItem[] = header.navigation?.items?.slice() ?? [
    { id: "cigars", kind: "cigar_menu", enabled: true },
    link("shopAll", "/shop"),
  ];
  if (!items.length) return items;
  if (!header.navigation?.catalog_links_configured) {
    for (const entry of [link("deals", "/shop?on_sale=1"), link("arrivals", "/shop?new=1")]) {
      if (
        items.length < 24 &&
        !items.some((item) => item.id === entry.id || item.href === entry.href)
      )
        items.push(entry);
    }
  }
  if (
    !header.navigation?.origin_menu_configured &&
    items.length < 24 &&
    !items.some((item) => item.kind === "origin_menu" || item.id === "origins")
  ) {
    const index = items.findIndex((item) => item.kind === "cigar_menu");
    items.splice(index + 1, 0, { id: "origins", kind: "origin_menu", enabled: true });
  }
  return items;
}

/** Brand links use the catalog name unless a localized label is set. */
export function headerNavLabel(item: HeaderNavItem, locale: keyof typeof NAVIGATION_TEXT): string {
  const override = item.label?.[locale]?.trim();
  if (override) return override;
  if (item.kind === "cigar_menu") return NAVIGATION_TEXT[locale].cigars;
  if (item.kind === "origin_menu") return NAVIGATION_TEXT[locale].origins;
  if (item.kind === "brand") return item.brand_name || "";
  return (
    item.label?.zh?.trim() ||
    Object.values(item.label ?? {})
      .find((name) => name.trim())
      ?.trim() ||
    ""
  );
}
