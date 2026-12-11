import type { components } from "./schema";

export type FooterLocale = "zh" | "en" | "ja" | "ko";
export type FooterSettings = components["schemas"]["HomeFooterSettings"];
export type FooterContent = components["schemas"]["FooterContent"];

export const FOOTER_CONTACT = {
  address: "Rue du Rhône 42, 1204 Genève, Switzerland",
  warehouse: "Geneva Freeport · 18°C / 69% RH Humidor Vault",
  email: "concierge@cigarwharf.example",
  wechat: "cigarwharf",
};

const partnerDefaults = [
  { id: "intertabak", name: "Intertabak AG", subtitle: "Habanos 官方瑞士独家总代" },
  { id: "davidoff", name: "Oettinger Davidoff", subtitle: "巴塞尔皇室雪茄授权" },
  { id: "fuente", name: "Arturo Fuente", subtitle: "多米尼加庄园珍藏" },
  { id: "oliva", name: "Oliva Cigar Co.", subtitle: "尼加拉瓜埃斯特利名茄" },
  { id: "epc", name: "E.P. Carrillo", subtitle: "年度冠军调制大师" },
  { id: "eliebleu", name: "Elie Bleu Paris", subtitle: "法国殿堂级手工保湿盒" },
] as const;

const FOOTER_POLICY_LABELS: Record<
  FooterLocale,
  {
    shipping: string;
    authenticity: string;
    humidity: string;
    track: string;
    terms: string;
  }
> = {
  zh: {
    shipping: "海淘直邮与分箱攻略",
    authenticity: "瑞士官方总代鉴真",
    humidity: "69% 恒温恒湿承诺",
    track: "订单与运单追踪",
    terms: "服务条款 · 18+ 声明",
  },
  en: {
    shipping: "Shipping & Customs Guide",
    authenticity: "Swiss Official Provenance",
    humidity: "69% RH Humidor Guarantee",
    track: "Track Order & Parcel",
    terms: "Terms of Sale · 18+ Policy",
  },
  ja: {
    shipping: "配送・通関ガイド",
    authenticity: "スイス正規総代理店保証",
    humidity: "69% 恒温恒湿保証",
    track: "注文・配送追跡",
    terms: "利用規約 · 18歳以上",
  },
  ko: {
    shipping: "배송·통관 안내",
    authenticity: "스위스 공식 총판 보증",
    humidity: "69% 항온항습 보증",
    track: "주문 및 배송 추적",
    terms: "이용약관 · 만 18세 이상",
  },
};

const paymentDefaults = [
  { id: "unionpay", label: "银联 UnionPay", color: "#d9261c" },
  { id: "alipay", label: "支付宝 Alipay", color: "#1677ff" },
  { id: "wechat", label: "微信支付 WeChat Pay", color: "#07c160" },
  { id: "visa", label: "VISA", color: "#1a1f71" },
  { id: "mastercard", label: "Mastercard", color: "#eb001b" },
  { id: "amex", label: "AMEX", color: "#2e77bc" },
  { id: "twint", label: "TWINT CH", color: "#111111" },
] as const;

export const FOOTER_TEXT = {
  zh: {
    brandHeading: "雪茄品牌",
    partnerHeading: "官方品牌与瑞士原产地合作背书",
    aboutHeading: "雪茄码头 · 瑞士日内瓦雪茄世家",
    aboutBody:
      "自 2005 年起立足瑞士日内瓦自由港，专注于为华人雪茄客提供 100% 源自官方总代渠道的正品古巴、多米尼加、尼加拉瓜及洪都拉斯手工雪茄。",
    exploreHeading: "核心频道",
    haitaoHeading: "海淘指南与条款",
    contactHeading: "日内瓦保税仓与客服",
    addressLabel: "瑞士总部",
    vaultLabel: "保税恒湿仓",
    emailLabel: "华人客服邮箱",
    wechatLabel: "专属客服微信",
    ageWarning: "法律警示：未满 18 周岁禁止访问购买烟草制品 · 吸烟有害健康，请适度品味雪茄。",
    paymentHeading: "支持跨境支付与安全认证",
    copyright: "© 2005–2026 雪茄码头. 瑞士正规注册雪茄商，全链路整数计价保障。",
  },
  en: {
    brandHeading: "Brand",
    partnerHeading: "Official Brand Houses & Swiss Distributors",
    aboutHeading: "CIGAR WHARF",
    aboutBody:
      "Independent Swiss bonded tobacconist serving connoisseurs across China and worldwide with climate-controlled provenance since 2005.",
    exploreHeading: "Collections",
    haitaoHeading: "Dispatch & Policies",
    contactHeading: "Geneva Concierge",
    addressLabel: "Headquarters",
    vaultLabel: "Climate Vault",
    emailLabel: "Concierge Email",
    wechatLabel: "WeChat Support",
    ageWarning:
      "Tobacco Age Notice: Available strictly to adults aged 18+ in applicable jurisdictions.",
    paymentHeading: "Supported Cross-Border Payment Methods",
    copyright: "© 2005–2026 CIGAR WHARF. All rights reserved.",
  },
  ja: {
    brandHeading: "ブランド",
    partnerHeading: "公式ブランドメゾン・スイス正規代理店",
    aboutHeading: "CIGAR WHARF",
    aboutBody:
      "2005年よりスイス・ジュネーブから世界中の愛煙家へ、厳格な恒温恒湿管理を経た正規シガーをお届けする独立系保税シガー商です。",
    exploreHeading: "コレクション",
    haitaoHeading: "配送・利用規約",
    contactHeading: "ジュネーブ・コンシェルジュ",
    addressLabel: "本社所在地",
    vaultLabel: "恒湿保税庫",
    emailLabel: "コンシェルジュ窓口",
    wechatLabel: "WeChat サポート",
    ageWarning:
      "年齢確認：たばこ製品の購入は各地域の法定年齢（18歳または20歳以上）の成人に限られます。",
    paymentHeading: "対応決済方法",
    copyright: "© 2005–2026 CIGAR WHARF. All rights reserved.",
  },
  ko: {
    brandHeading: "브랜드",
    partnerHeading: "공식 브랜드 하우스 & 스위스 총판",
    aboutHeading: "CIGAR WHARF",
    aboutBody:
      "2005년부터 제네바에서 전 세계 시가 애호가들에게 항온항습 관리된 정품 시가를 공급하는 독립 스위스 보세 시가 전문점입니다.",
    exploreHeading: "컬렉션",
    haitaoHeading: "배송 및 정책",
    contactHeading: "제네바 컨시어지",
    addressLabel: "본사 위치",
    vaultLabel: "항온항습 창고",
    emailLabel: "컨시어지 이메일",
    wechatLabel: "WeChat 고객지원",
    ageWarning:
      "연령 안내: 담배 제품은 해당 관할권의 법적 성인 연령(만 18세 이상)에게만 판매됩니다.",
    paymentHeading: "지원 해외 결제 수단",
    copyright: "© 2005–2026 CIGAR WHARF. All rights reserved.",
  },
} as const;

export function resolveFooter(settings: FooterSettings, locale: FooterLocale) {
  const defaults = FOOTER_TEXT[locale];
  const content = settings.content?.[locale];
  const labels = FOOTER_POLICY_LABELS[locale];
  return {
    ...defaults,
    ...content,
    aboutBody: settings.about?.[locale]?.trim() || defaults.aboutBody,
    contact: { ...FOOTER_CONTACT, ...settings.contact },
    partners: content?.partners ?? partnerDefaults,
    payments: content?.payments ?? paymentDefaults,
    policies: content?.policies ?? [
      { id: "shipping", label: labels.shipping, href: "/pages/shipping-customs" },
      { id: "authenticity", label: labels.authenticity, href: "/pages/authenticity" },
      { id: "humidity", label: labels.humidity, href: "/pages/humidity-guarantee" },
      { id: "track", label: labels.track, href: "/orders/track" },
      { id: "terms", label: labels.terms, href: "/pages/terms" },
    ],
  };
}
