import type { StoreLocale } from "../i18n/config";
import type { CatalogBrand } from "./api";

export function defaultCatalogSort(onSale: boolean, newOnly: boolean) {
  if (onSale) return "discount_desc";
  return newOnly ? "date_desc" : "featured";
}

export const discoveryText = {
  zh: {
    search: "搜索商品、品牌或 SKU 编码",
    all: "查看全部搜索结果",
    products: "商品",
    origins: "按产地选购",
    brands: "选择品牌",
    loading: "正在搜索…",
    empty: "没有找到匹配项",
    failed: "暂时无法加载搜索建议",
  },
  en: {
    search: "Search products, brands or SKU codes",
    all: "View all search results",
    products: "Products",
    origins: "Shop by origin",
    brands: "Choose a brand",
    loading: "Searching…",
    empty: "No matches",
    failed: "Suggestions are unavailable",
  },
  ja: {
    search: "商品・ブランド・SKUコードを検索",
    all: "検索結果をすべて見る",
    products: "商品",
    origins: "産地から探す",
    brands: "ブランドを選ぶ",
    loading: "検索中…",
    empty: "一致する項目がありません",
    failed: "検索候補を取得できません",
  },
  ko: {
    search: "상품, 브랜드 또는 SKU 코드 검색",
    all: "검색 결과 전체 보기",
    products: "상품",
    origins: "산지별로 찾기",
    brands: "브랜드 선택",
    loading: "검색 중…",
    empty: "검색 결과가 없습니다",
    failed: "검색 제안을 불러올 수 없습니다",
  },
} as const;

export function brandLabel(brand: CatalogBrand, locale: StoreLocale): string {
  return (locale === "zh" && brand.name_zh) || brand.name_en || brand.name_zh || brand.name;
}

export function groupBrands(brands: CatalogBrand[]): Map<string, CatalogBrand[]> {
  const groups = new Map<string, CatalogBrand[]>();
  const key = (brand: CatalogBrand) => (brand.name_en || brand.name).normalize("NFKD").trim();
  for (const brand of [...brands].sort((a, b) => key(a).localeCompare(key(b), "en"))) {
    const letter =
      key(brand)
        .match(/^[a-z]/i)?.[0]
        ?.toUpperCase() ?? "#";
    const group = groups.get(letter);
    if (group) group.push(brand);
    else groups.set(letter, [brand]);
  }
  return groups;
}
