import { expect, test } from "bun:test";
import { headerNavItems, headerNavLabel } from "./navigation";
import type { components } from "./schema";
import { applyFieldEdit, isCanvasField, isStorefrontDestination } from "./storefront-fields";

const original: components["schemas"]["HomepageRevision"] = {
  theme: {
    theme_preset: "classic_navy_gold",
    accent_gold_hex: "#dcba83",
    hero_headline_override: "",
    topbar_zh: "",
    topbar_en: "",
  },
  layout: {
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
      { id: "banner", kind: "hero", enabled: true },
      { id: "services", kind: "quick_strip", enabled: true },
    ],
    footer: { show_contact: true, show_partners: true, show_payments: true, show_policies: true },
  },
};

test("edits default slides, service cards and navigation by ID and language", () => {
  const slide = applyFieldEdit(
    original,
    { scope: "slide", sectionId: "banner", itemId: "swiss-vault", key: "headline" },
    "新标题",
    "zh",
  );
  expect(slide.layout.sections[0]?.slides).toHaveLength(3);
  const card = { scope: "card", sectionId: "services", itemId: "service-1", key: "body" } as const;
  const bilingual = applyFieldEdit(
    applyFieldEdit(slide, card, "保税仓", "zh"),
    card,
    "Warehouse",
    "en",
  );
  const nav = applyFieldEdit(
    bilingual,
    { scope: "navigation", itemId: "shop", key: "label" },
    "目录",
    "zh",
  );
  expect(nav.layout.header.navigation?.items.find((item) => item.id === "shop")?.label?.en).toBe(
    "Shop All",
  );
  expect(nav.layout.sections[1]?.cards?.["service-1"]?.body).toEqual({
    zh: "保税仓",
    en: "Warehouse",
  });
  expect(nav.layout.sections[0]?.slides?.[1]?.headline?.zh).toBe("新标题");
  expect(original.layout.sections[0]?.slides).toBeUndefined();
  expect(applyFieldEdit(nav, { ...card, sectionId: "removed" }, "late edit", "zh")).toBe(nav);
});

test("editing one inherited footer policy preserves siblings, locale and contact data", () => {
  const withContact = applyFieldEdit(original, { scope: "contact", key: "wechat" }, "", "en");
  const next = applyFieldEdit(
    withContact,
    { scope: "policy", itemId: "terms", key: "label" },
    "条款",
    "zh",
  );
  expect(next.layout.footer.content?.zh?.policies).toHaveLength(5);
  expect(next.layout.footer.content?.zh?.policies?.find((item) => item.id === "terms")?.href).toBe(
    "/pages/terms",
  );
  expect(next.layout.footer.content?.en).toBeUndefined();
  expect(next.layout.footer.contact?.wechat).toBe("");
});

test("canvas messages and destinations accept known fields and valid paths", () => {
  expect(
    isCanvasField({ scope: "card", key: "title", sectionId: "quick-strip", itemId: "service-1" }),
  ).toBe(true);
  expect(isCanvasField({ scope: "slide", key: "headline", sectionId: "banner" })).toBe(false);
  expect(isCanvasField({ scope: "navigation", key: "price", itemId: "shop" })).toBe(false);
  expect(isStorefrontDestination("/shop?new=1")).toBe(true);
  expect(isStorefrontDestination("//other.example")).toBe(false);
});

test("localized header edits preserve translations and asset keys", () => {
  const header = { scope: "header", key: "announcement" } as const;
  const zh = applyFieldEdit(original, header, "公告", "zh");
  const en = applyFieldEdit(zh, header, "Welcome", "en");
  const ko = applyFieldEdit(en, header, "알림", "ko");
  const logo = applyFieldEdit(ko, { scope: "header", key: "logo_key" }, "marks/shop.webp", "zh");
  expect(logo.layout.header.copy?.announcement).toEqual({ ko: "알림" });
  expect(logo.theme).toMatchObject({ topbar_zh: "公告", topbar_en: "Welcome" });
  expect(logo.layout.header.logo_key).toBe("marks/shop.webp");
  expect(original.layout.header.logo_key).toBeUndefined();
  const label = applyFieldEdit(
    logo,
    { scope: "section", sectionId: "banner", key: "title" },
    "Banner",
    "en",
  );
  const link = applyFieldEdit(
    label,
    { scope: "section", sectionId: "banner", key: "cta_href" },
    "/shop",
    "en",
  );
  expect(link.layout.sections[0]).toMatchObject({ title: { en: "Banner" }, cta_href: "/shop" });
  expect(isStorefrontDestination("https://example.test/shop")).toBe(true);
  for (const value of [
    "https://person@invalid.test",
    "https://",
    "/shop\n",
    "/a\\b",
    "x".repeat(501),
  ])
    expect(isStorefrontDestination(value)).toBe(false);
});

test("origin directory appears once beside brands and respects an operator removing it", () => {
  const header = original.layout.header;
  const items = headerNavItems(header);
  expect(items.map((item) => headerNavLabel(item, "zh"))).toEqual([
    "品牌",
    "产区",
    "全部商品",
    "惊喜促销",
    "最新上架",
  ]);
  const saved = items.filter((item) => item.kind !== "origin_menu");
  const legacy = { ...header, navigation: { items: saved, catalog_links_configured: true } };
  expect(headerNavItems(legacy)).toEqual(items);
  expect(headerNavItems({ ...header, navigation: { items } })).toEqual(items);
  expect(
    headerNavItems({ ...header, navigation: { items: saved, origin_menu_configured: true } }),
  ).toEqual(saved);
  expect(headerNavItems({ ...header, navigation: { items: [] } })).toEqual([]);
  const edited = applyFieldEdit(
    original,
    { scope: "navigation", itemId: "origins", key: "label" },
    "Browse regions",
    "en",
  );
  expect(edited.layout.header.navigation?.origin_menu_configured).toBe(true);
  expect(headerNavItems(edited.layout.header).map((item) => headerNavLabel(item, "en"))).toContain(
    "Browse regions",
  );
});
