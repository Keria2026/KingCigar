import { expect, test } from "bun:test";
import type { components } from "./schema";
import { applyFieldEdit, isCanvasField, isStorefrontDestination } from "./storefront-fields";

const original: components["schemas"]["HomepageRevision"] = {
  theme: {
    theme_preset: "classic_navy_gold",
    accent_gold_hex: "#dcba83",
    hero_headline_override: "",
    topbar_zh: "",
    topbar_en: "",
    show_editorial: true,
    show_journal: true,
    show_quick_strip: true,
    show_reviews: true,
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
