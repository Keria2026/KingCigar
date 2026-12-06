import type { StoreLocale } from "./config";

export interface JournalArticle {
  slug: string;
  title: string;
  excerpt: string;
  publishedAt: string;
  readTime: string;
  category: string;
  imageKey: string;
  sections: { heading: string; body: string }[];
}

export interface StaticPolicyPage {
  slug: string;
  title: string;
  subtitle: string;
  sections: { heading: string; body: string }[];
}

export const JOURNAL_ARTICLES_ZH: JournalArticle[] = [
  {
    slug: "haitao-customs-clearance-guide-2026",
    title: "2026 瑞士直邮雪茄海淘全攻略：智能分箱与湿度控制解析",
    excerpt:
      "为什么中国资深夜客首选日内瓦保税直邮？详解国际挂号包裹分箱建议、Boveda 69% 保湿封装与收件通关注意事项。",
    publishedAt: "2026-11-28",
    readTime: "6 分钟阅读",
    category: "海淘攻略",
    imageKey: "hero/swiss-bonded-vault.svg",
    sections: [
      {
        heading: "1. 瑞士自由港恒温出库标准",
        body: "所有发往上海、北京、广州、深圳、成都等地的高端古巴与多米尼加雪茄，均在日内瓦 18°C、相对湿度 69% 的雪松木恒湿金库存放。打包时统一使用高阻隔铝箔防潮袋并配入 Boveda 69% 双向湿度调控包。",
      },
      {
        heading: "2. 原盒密封 vs 智能分箱怎么选？",
        body: "若您属于纯藏家追求木盒完整封条与 Intertabak AG 橘标留存，推荐在结账时勾选『瑞士原盒密封直邮』；若一次性下单两盒及以上常规口粮，选择『智能分箱阳光清关方案』可平衡单包裹重量与体积，提升投递稳妥率。",
      },
    ],
  },
  {
    slug: "sangre-de-toro-don-carlos-story",
    title: "新品深度品鉴：阿图罗·富恩特 唐·卡洛斯 Sangre de Toro 红牛礼赞",
    excerpt:
      "首次采用墨西哥圣安德烈斯马杜罗茄衣搭配多米尼加陈年庄园茄心，解析 Robusto、Bestia 与 Raging Bull 三种尺寸风味差异。",
    publishedAt: "2026-11-18",
    readTime: "5 分钟阅读",
    category: "新品品鉴",
    imageKey: "products/fuente-sangre-de-toro-robusto.svg",
    sections: [
      {
        heading: "卡尔·富恩特家族向西班牙斗牛精神的致敬",
        body: "Sangre de Toro（公牛之血）突破性地将深邃油润的 San Andrés Maduro 茄衣包裹在 Chateau de la Fuente 珍藏多米尼加叶芯之上，带来甜美烘烤黑巧克力、浓缩意式咖啡与红胡椒辛香。",
      },
      {
        heading: "推荐醒茄湿度与配饮",
        body: "收到瑞士包裹后建议置于 65%–68% RH 雪茄柜静置 7–10 天恢复风土平衡，搭配单一麦芽雪莉桶威士忌或深烘曼特宁黑咖啡风味尤佳。",
      },
    ],
  },
  {
    slug: "habanos-intertabak-verification-checklist",
    title: "古巴雪茄正品核验实战：Intertabak AG 橘标与微缩防伪全图解",
    excerpt:
      "如何识别瑞士官方总代 Intertabak AG 橘色授权标签与 Habanos 原厂绿色防伪条码，三步完成正品真伪查验。",
    publishedAt: "2026-10-30",
    readTime: "4 分钟阅读",
    category: "行货鉴真",
    imageKey: "products/cohiba-siglo-vi.svg",
    sections: [
      {
        heading: "第一步：核对 Habanos 绿白封条与紫外防伪码",
        body: "所有 KingCigar 售出的整盒古巴雪茄（如高希霸世纪六号、Behike BHK 52、帕特加斯 D4）均保留 Habanos S.A. 全息激光防伪贴与十二位可上网查询序列号。",
      },
      {
        heading: "第二步：识别瑞士官方 Intertabak AG 橘标",
        body: "瑞士作为全球仅存的少数官方配额核心市场之一，所有正规入关古巴木盒右下角均贴有全瑞士唯一授权总代 Intertabak AG 专用进口标识。",
      },
    ],
  },
  {
    slug: "aging-cigars-with-spanish-cedar",
    title: "海淘雪茄到货后如何醇化？65%–69% 湿度与雪松木风味平衡学",
    excerpt:
      "长途空运经历温差变化后，为什么资深茄友都会先放雪茄柜休养两周？解析海淘养茄黄金法则与 Elie Bleu 保湿盒选择。",
    publishedAt: "2026-10-12",
    readTime: "5 分钟阅读",
    category: "养茄养护",
    imageKey: "products/elie-bleu-humidor-60.svg",
    sections: [
      {
        heading: "收到包裹后的黄金 14 天静置法则",
        body: "经历瑞士至中国高空货运压差后，雪茄内部表层与芯叶湿度可能出现微弱梯度。建议将雪茄连同随箱 Boveda 69% 袋静置在 18°C / 67% RH 西班牙雪松木保湿盒两周后再点茄。",
      },
    ],
  },
];

export const JOURNAL_ARTICLES_EN: JournalArticle[] = JOURNAL_ARTICLES_ZH.map((item) => ({
  ...item,
  category:
    item.slug === "haitao-customs-clearance-guide-2026"
      ? "Dispatch Guide"
      : item.slug === "sangre-de-toro-don-carlos-story"
        ? "Tasting Review"
        : item.slug === "habanos-intertabak-verification-checklist"
          ? "Authentication"
          : "Humidor Care",
}));

export const STATIC_PAGES_ZH: Record<string, StaticPolicyPage> = {
  "shipping-customs": {
    slug: "shipping-customs",
    title: "海淘直邮与清关发货说明",
    subtitle: "日内瓦保税仓直发 · 瑞士邮政 Swiss Post 全程可追踪",
    sections: [
      {
        heading: "国际运费与满额包邮标准",
        body: "人民币订单满 ¥3,000（瑞士法郎满 Fr. 400）自动免除 Swiss Post International 挂号空运运费；未满门槛按统一低费率计费。通常发往中国一线城市约 8–14 个工作日。",
      },
      {
        heading: "三种海淘封装策略说明",
        body: "结账时可根据您的需求选择『原盒不拆封恒湿装』、『智能分箱阳光清关装』或『尊享雪松木礼盒装』。如对分箱有任何额外要求，可在订单备注栏用中文填写。",
      },
    ],
  },
  authenticity: {
    slug: "authenticity",
    title: "瑞士行货鉴真与 Intertabak AG 溯源承诺",
    subtitle: "自 2005 年起坚持 100% 官方总代正货配额",
    sections: [
      {
        heading: "古巴雪茄唯一官方总代货源",
        body: "KingCigar 全线古巴哈伯纳斯雪茄均直采自瑞士官方唯一进口总代理 Intertabak AG（巴塞尔），支持 Habanos 官网防伪码查验，承诺假一赔十。",
      },
      {
        heading: "非古名茄原厂合作授权",
        body: "多米尼加、尼加拉瓜与洪都拉斯名茄均由品牌瑞士/欧洲总代理直接补货进入日内瓦保税恒湿仓。",
      },
    ],
  },
  "humidity-guarantee": {
    slug: "humidity-guarantee",
    title: "69% 恒温恒湿护航保障",
    subtitle: "18°C / 69% RH 仓储 + 随箱 Boveda 双向保湿袋",
    sections: [
      {
        heading: "全仓西班牙雪松木陈化环境",
        body: "日内瓦地下保税金库配备工业级精密加湿系统与 24 小时温湿度记录仪。每一盒出库雪茄都会经过外观、茄脚湿度与茄衣完整性双人人工复核。",
      },
    ],
  },
  about: {
    slug: "about",
    title: "关于 KingCigar · 瑞士日内瓦雪茄世家",
    subtitle: "二十余年瑞士高端雪茄跨境零售与华人私人窖藏顾问",
    sections: [
      {
        heading: "品牌起源与海淘初心",
        body: "创立于 2005 年的瑞士雪茄世家团队长期深耕欧洲高级雪茄分销网络，致力于为上海、北京、深圳及全球华人茄友搭建价格透明、湿度在线、无假货隐忧的瑞士保税海淘桥梁。",
      },
    ],
  },
  privacy: {
    slug: "privacy",
    title: "隐私与数据安全保护声明",
    subtitle: "严格保护收件人通关联系信息与支付隐私",
    sections: [
      {
        heading: "数据加密与零卡号留存原则",
        body: "所有结账收件姓名、+86 手机号与邮箱仅用于国际物流追踪、通关短信通知及电子防伪发票开具；平台服务器永不接触或储存原始银行卡卡号与 CVV。",
      },
    ],
  },
  terms: {
    slug: "terms",
    title: "服务条款与未成年人禁售声明",
    subtitle: "合规跨境贸易与 18+ 烟草购买年龄限制",
    sections: [
      {
        heading: "成年人购买验证与库存保留规则",
        body: "访问及下单用户须确认已年满 18 周岁（或收件地法定购买年龄）。订单提交后为您独占锁定现货 30 分钟，逾期未付款将由异步后台任务自动取消并回滚库存。",
      },
    ],
  },
};

export const STATIC_PAGES_EN: Record<string, StaticPolicyPage> = {
  "shipping-customs": {
    slug: "shipping-customs",
    title: "Swiss Bonded Dispatch & Customs Guide",
    subtitle: "Direct from Geneva Freeport · Tracked Swiss Post International",
    sections: [
      {
        heading: "Complimentary Threshold & Transit",
        body: "Orders exceeding ¥3,000 (or Fr. 400 equivalent) qualify automatically for free Swiss Post Registered Air Mail delivery across China and worldwide.",
      },
      {
        heading: "Three Bonded Packing Modes",
        body: "Select factory-sealed original boxes, smart split-parcel clearance packaging, or cedar-lined gift humidification directly at checkout.",
      },
    ],
  },
  authenticity: {
    slug: "authenticity",
    title: "Swiss Provenance & Authenticity Guarantee",
    subtitle: "Authorized Swiss allocation partner since 2005",
    sections: [
      {
        heading: "Intertabak AG Cuban Allocation",
        body: "Every Habanos wooden box is sourced through official Swiss distributor Intertabak AG with original serial barcodes verifiable online.",
      },
    ],
  },
  "humidity-guarantee": {
    slug: "humidity-guarantee",
    title: "69% RH Humidor Vault Guarantee",
    subtitle: "18°C / 69% RH walk-in vault storage + complimentary Boveda pouches",
    sections: [
      {
        heading: "Dual-Humidity Transit Care",
        body: "Each box undergoes manual wrapper inspection and barrier vacuum sealing with a 69% Boveda pack inside.",
      },
    ],
  },
  about: {
    slug: "about",
    title: "About KingCigar Genève",
    subtitle: "Independent Swiss luxury cigar purveyor serving global aficionados",
    sections: [
      {
        heading: "Heritage & Cross-Border Focus",
        body: "Founded in 2005 in Geneva, KingCigar delivers curated Cuban, Dominican, Nicaraguan, and Honduran craftsmanship with clear integer pricing.",
      },
    ],
  },
  privacy: {
    slug: "privacy",
    title: "Privacy & Data Protection",
    subtitle: "Minimalist customs data handling & zero card storage",
    sections: [
      {
        heading: "PCI-Minimal Architecture",
        body: "KingCigar servers never touch raw card numbers or CVV codes. Recipient details are strictly dedicated to bonded dispatch and clearance alerts.",
      },
    ],
  },
  terms: {
    slug: "terms",
    title: "Terms & Adult Age Verification",
    subtitle: "18+ tobacco age restriction & 30-minute stock reservation window",
    sections: [
      {
        heading: "Order Reservations",
        body: "Submitted orders hold Swiss vault inventory exclusively for 30 minutes pending payment completion before automated release.",
      },
    ],
  },
};

/** Retrieves localized journal articles. */
export function getJournalArticles(locale: StoreLocale): JournalArticle[] {
  return locale === "zh" ? JOURNAL_ARTICLES_ZH : JOURNAL_ARTICLES_EN;
}

/** Retrieves a single journal article by slug if present. */
export function getJournalArticleBySlug(
  slug: string,
  locale: StoreLocale,
): JournalArticle | undefined {
  return getJournalArticles(locale).find((article) => article.slug === slug);
}

/** Retrieves a static informational policy page by slug. */
export function getStaticPageBySlug(
  slug: string,
  locale: StoreLocale,
): StaticPolicyPage | undefined {
  return locale === "zh" ? STATIC_PAGES_ZH[slug] : STATIC_PAGES_EN[slug];
}
