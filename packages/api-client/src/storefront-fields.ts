import { type FooterLocale, resolveFooter } from "./footer";
import { headerNavItems } from "./navigation";
import type { components } from "./schema";

type Schemas = components["schemas"];
type Revision = Schemas["HomepageRevision"];

const fields = {
  header: ["announcement", "account", "tracking", "wishlist", "cart", "search", "logo_key"],
  navigation: ["label", "href"],
  section: ["eyebrow", "title", "subtitle", "body", "cta_label", "cta_href", "image_key"],
  slide: [
    "badge",
    "headline",
    "subheadline",
    "cta_label",
    "cta_href",
    "secondary_cta_label",
    "secondary_cta_href",
    "image_key",
  ],
  card: ["title", "badge", "body", "href", "image_key"],
  footer: [
    "aboutBody",
    "aboutHeading",
    "partnerHeading",
    "ageWarning",
    "brandHeading",
    "haitaoHeading",
    "contactHeading",
    "addressLabel",
    "vaultLabel",
    "emailLabel",
    "wechatLabel",
    "copyright",
    "paymentHeading",
  ],
  contact: ["address", "warehouse", "email", "wechat"],
  partner: ["name", "subtitle"],
  policy: ["label", "href"],
  payment: ["label", "color"],
} as const;

type Scope = keyof typeof fields;
export type FieldKey<S extends Scope> = (typeof fields)[S][number];
export type CanvasField = {
  [S in Scope]: { scope: S; key: FieldKey<S> } & (S extends "section" | "slide" | "card"
    ? { sectionId: string }
    : unknown) &
    (S extends "navigation" | "slide" | "card" | "partner" | "policy" | "payment"
      ? { itemId: string }
      : unknown);
}[Scope];

export function isCanvasField(value: unknown): value is CanvasField {
  if (
    !value ||
    typeof value !== "object" ||
    !("scope" in value) ||
    typeof value.scope !== "string" ||
    !Object.hasOwn(fields, value.scope) ||
    !("key" in value) ||
    typeof value.key !== "string"
  )
    return false;
  const keys: readonly string[] = fields[value.scope as Scope];
  const validId = (id: unknown) =>
    typeof id === "string" &&
    /^[a-z0-9][a-z0-9-]{0,63}$/.test(id) &&
    id !== "constructor" &&
    id !== "prototype";
  return (
    keys.includes(value.key) &&
    (!["section", "slide", "card"].includes(value.scope) ||
      ("sectionId" in value && validId(value.sectionId))) &&
    (!["navigation", "slide", "card", "partner", "policy", "payment"].includes(value.scope) ||
      ("itemId" in value && validId(value.itemId)))
  );
}

export function isImageField(field: CanvasField): boolean {
  return field.key === "image_key" || field.key === "logo_key";
}

export function isStorefrontDestination(value: string): boolean {
  if (
    value.length > 500 ||
    value.includes("\\") ||
    Array.from(value).some((ch) => ch.charCodeAt(0) < 32)
  )
    return false;
  if (value.startsWith("/") && !value.startsWith("//")) return true;
  if (!value.startsWith("https://") || !URL.canParse(value)) return false;
  const url = new URL(value);
  return !!url.hostname && !url.username && !url.password;
}

// Patch only the addressed field on the latest draft. Default lists are materialized on first edit.
export function applyFieldEdit(
  current: Revision,
  field: CanvasField,
  value: string,
  locale: FooterLocale,
): Revision {
  const next = structuredClone(current);
  const { header, footer, sections } = next.layout;
  const localized = (previous?: Record<string, string>) => ({ ...previous, [locale]: value });

  switch (field.scope) {
    case "header": {
      if (field.key === "logo_key") header.logo_key = value;
      else if (field.key === "announcement" && (locale === "zh" || locale === "en"))
        next.theme[locale === "zh" ? "topbar_zh" : "topbar_en"] = value;
      else {
        header.copy ??= {};
        header.copy[field.key] = localized(header.copy[field.key]);
      }
      break;
    }
    case "navigation": {
      const items = headerNavItems(header);
      const item = items.find((entry) => entry.id === field.itemId);
      if (!item) return current;
      if (field.key === "href") {
        if (item.kind !== "link") return current;
        item.href = value;
      } else item.label = localized(item.label);
      header.navigation = { items, catalog_links_configured: true, origin_menu_configured: true };
      break;
    }
    case "section":
    case "card":
    case "slide": {
      const section = sections.find((entry) => entry.id === field.sectionId);
      if (!section) return current;
      if (field.scope === "section") {
        if (field.key === "image_key" || field.key === "cta_href") section[field.key] = value;
        else section[field.key] = localized(section[field.key]);
      } else if (field.scope === "slide") {
        if (section.kind !== "hero") return current;
        if (!section.slides?.length)
          section.slides = ["sangre-de-toro", "swiss-vault", "habanos-intertabak"].map((id) => ({
            id,
            enabled: true,
          }));
        const slide = section.slides.find((entry) => entry.id === field.itemId);
        if (!slide) return current;
        if (
          field.key === "image_key" ||
          field.key === "cta_href" ||
          field.key === "secondary_cta_href"
        )
          slide[field.key] = value;
        else slide[field.key] = localized(slide[field.key]);
      } else {
        section.cards ??= {};
        const card = section.cards[field.itemId] ?? {};
        if (field.key === "image_key" || field.key === "href") card[field.key] = value;
        else card[field.key] = localized(card[field.key]);
        section.cards[field.itemId] = card;
      }
      break;
    }
    case "contact":
      footer.contact = { ...footer.contact, [field.key]: value };
      break;
    default: {
      const resolved = resolveFooter(footer, locale);
      footer.content ??= {};
      const content = footer.content[locale] ?? {};
      if (field.scope === "footer") {
        if (field.key === "aboutBody") footer.about = localized(footer.about);
        else content[field.key] = value;
      } else if (field.scope === "partner") {
        if (!resolved.partners.some((row) => row.id === field.itemId)) return current;
        content.partners = resolved.partners.map((row) =>
          row.id === field.itemId ? { ...row, [field.key]: value } : row,
        );
      } else if (field.scope === "policy") {
        if (!resolved.policies.some((row) => row.id === field.itemId)) return current;
        content.policies = resolved.policies.map((row) =>
          row.id === field.itemId ? { ...row, [field.key]: value } : row,
        );
      } else {
        if (!resolved.payments.some((row) => row.id === field.itemId)) return current;
        content.payments = resolved.payments.map((row) =>
          row.id === field.itemId ? { ...row, [field.key]: value } : row,
        );
      }
      footer.content[locale] = content;
    }
  }
  return next;
}
