import type { components } from "@repo/api-client";
import { NAVIGATION_REGION } from "@repo/api-client/navigation";
import { replaceEqualDeep } from "@tanstack/react-query";
import {
  BookOpen,
  Grid2X2,
  Image,
  LayoutList,
  type LucideIcon,
  PackageOpen,
  ShieldCheck,
  Sparkles,
  Star,
  Tags,
  Type,
} from "lucide-react";

export type HomepageWorkspace = components["schemas"]["HomepageWorkspace"];
export type HomepageRevision = components["schemas"]["HomepageRevision"];
export type HomeLayout = components["schemas"]["HomeLayout"];
export type HomeSection = components["schemas"]["HomeSection"];
export type HomeBannerSlide = components["schemas"]["HomeBannerSlide"];
export type ThemeSettings = components["schemas"]["ThemeSettings"];
export type PreviewLocale = "zh" | "en" | "ja" | "ko";

export interface SectionDefinition {
  labelZh: string;
  labelEn: string;
  descriptionZh: string;
  descriptionEn: string;
  icon: LucideIcon;
}

export const SECTION_DEFINITIONS: Record<HomeSection["kind"], SectionDefinition> = {
  hero: {
    labelZh: "Banner 主视觉",
    labelEn: "Hero banner",
    descriptionZh: "轮播图片、标题、双按钮与链接",
    descriptionEn: "Carousel media, copy, CTAs and links",
    icon: Image,
  },
  quick_strip: {
    labelZh: "服务亮点栏",
    labelEn: "Service highlights",
    descriptionZh: "首页三列保税、包装与支付服务",
    descriptionEn: "Three service highlights below the hero",
    icon: LayoutList,
  },
  editorial: {
    labelZh: "品牌溯源介绍",
    labelEn: "Brand editorial",
    descriptionZh: "品牌标题、正文、保障卡片与 CTA",
    descriptionEn: "Editorial copy, assurance cards and CTA",
    icon: ShieldCheck,
  },
  new_products: {
    labelZh: "最新上架",
    labelEn: "New products",
    descriptionZh: "展示最近 7 天上架的 SKU",
    descriptionEn: "SKUs listed within the last seven days",
    icon: PackageOpen,
  },
  promotions: {
    labelZh: "惊喜促销",
    labelEn: "Promotions",
    descriptionZh: "展示有折扣的 SKU",
    descriptionEn: "Discounted SKUs",
    icon: Tags,
  },
  categories: {
    labelZh: "品牌导航",
    labelEn: "Brand navigation",
    descriptionZh: "展示在售品牌、产地和标签",
    descriptionEn: "Active brands with origin and tags",
    icon: Grid2X2,
  },
  value_pillars: {
    labelZh: "品质服务模块",
    labelEn: "Service pillars",
    descriptionZh: "深色三列品质与海淘服务说明",
    descriptionEn: "Dark three-column service statement",
    icon: Sparkles,
  },
  reviews: {
    labelZh: "顾客评价模块",
    labelEn: "Customer reviews",
    descriptionZh: "真实已验证顾客评价",
    descriptionEn: "Verified customer review content",
    icon: Star,
  },
  journal: {
    labelZh: "资讯内容模块",
    labelEn: "Journal articles",
    descriptionZh: "最新四篇雪茄志文章",
    descriptionEn: "Four latest journal articles",
    icon: BookOpen,
  },
  custom: {
    labelZh: "自定义图文模块",
    labelEn: "Custom content",
    descriptionZh: "自定义标题、正文、图片与按钮",
    descriptionEn: "Custom copy, media and call to action",
    icon: Type,
  },
};

export const HERO_IMAGE_OPTIONS = [
  { key: "hero/sangre-de-toro.svg", labelZh: "新品雪茄", labelEn: "New cigar" },
  { key: "hero/swiss-bonded-vault.svg", labelZh: "瑞士恒湿仓", labelEn: "Swiss vault" },
  { key: "hero/habanos-heritage.svg", labelZh: "哈伯纳斯传承", labelEn: "Habanos heritage" },
] as const;

export function sectionDisplayName(section: HomeSection, zh: boolean): string {
  const definition = SECTION_DEFINITIONS[section.kind];
  return zh ? definition.labelZh : definition.labelEn;
}

export function selectedRegionName(region: string, sections: HomeSection[], zh: boolean): string {
  if (region.startsWith(NAVIGATION_REGION)) return zh ? "主导航入口" : "Primary navigation";
  if (region === "header") return zh ? "页眉与主题" : "Header & theme";
  if (region === "footer") return zh ? "页脚" : "Footer";
  const section = sections.find((item) => item.id === region);
  return section ? sectionDisplayName(section, zh) : region;
}

export function createCustomSection(locale: PreviewLocale): HomeSection {
  return {
    id: `custom-${Date.now().toString(36)}`,
    kind: "custom",
    enabled: true,
    title: { [locale]: locale === "zh" ? "新的图文内容" : "New content section" },
    subtitle: {},
    body: {
      [locale]: locale === "zh" ? "点击此处，写下这段内容。" : "Click here to write your content.",
    },
    cta_label: {},
    cta_href: "",
    image_key: "",
  };
}

export function createCustomSlide(locale: PreviewLocale): HomeBannerSlide {
  return {
    id: `slide-${Date.now().toString(36)}`,
    enabled: true,
    badge: { [locale]: locale === "zh" ? "精选推荐" : "CURATED" },
    headline: { [locale]: locale === "zh" ? "新 Banner 标题" : "New banner headline" },
    subheadline: {},
    image_key: "hero/swiss-bonded-vault.svg",
    cta_label: { [locale]: locale === "zh" ? "浏览全部商品" : "Shop all" },
    cta_href: "/shop",
    secondary_cta_label: {},
    secondary_cta_href: "",
  };
}

export function cloneRevision(revision: HomepageRevision): HomepageRevision {
  return structuredClone(revision);
}

export function revisionEqual(a: HomepageRevision, b: HomepageRevision): boolean {
  return replaceEqualDeep(a, b) === a;
}

export function homepageChangeSummary(
  current: HomepageRevision,
  published: HomepageRevision,
  zh: boolean,
): string[] {
  const changes: string[] = [];
  if (
    current.theme.theme_preset !== published.theme.theme_preset ||
    current.theme.accent_gold_hex !== published.theme.accent_gold_hex
  ) {
    changes.push(zh ? "全局主题" : "Global theme");
  }
  const { navigation, ...header } = current.layout.header;
  const { navigation: publishedNavigation, ...publishedHeader } = published.layout.header;
  if (replaceEqualDeep(navigation, publishedNavigation) !== navigation)
    changes.push(zh ? "主导航入口" : "Primary navigation");
  if (
    current.theme.topbar_en !== published.theme.topbar_en ||
    current.theme.topbar_zh !== published.theme.topbar_zh ||
    replaceEqualDeep(header, publishedHeader) !== header
  ) {
    changes.push(zh ? "页眉" : "Header");
  }
  if (JSON.stringify(current.layout.footer) !== JSON.stringify(published.layout.footer)) {
    changes.push(zh ? "页脚" : "Footer");
  }

  const currentOrder = current.layout.sections.map((section) => section.id);
  const publishedOrder = published.layout.sections.map((section) => section.id);
  if (JSON.stringify(currentOrder) !== JSON.stringify(publishedOrder)) {
    changes.push(zh ? "内容模块顺序" : "Section order");
  }
  const sectionIds = new Set([...currentOrder, ...publishedOrder]);
  for (const id of sectionIds) {
    const currentSection = current.layout.sections.find((section) => section.id === id);
    const publishedSection = published.layout.sections.find((section) => section.id === id);
    if (replaceEqualDeep(currentSection, publishedSection) !== currentSection) {
      changes.push(
        currentSection
          ? sectionDisplayName(currentSection, zh)
          : publishedSection
            ? sectionDisplayName(publishedSection, zh)
            : id,
      );
    }
  }
  return [...new Set(changes)];
}
