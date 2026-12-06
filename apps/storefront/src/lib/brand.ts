/** Core KingCigar brand constants aligned with the Swiss Geneva bonded cigar house model. */
export const BRAND_CONFIG = {
  brandName: "KingCigar",
  chineseTitle: "KingCigar · 瑞士保税雪茄世家",
  heritageSince: "2005",
  siteUrl: (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3002").replace(/\/+$/, ""),
  swissAddress: "Rue du Rhône 42, 1204 Genève, Switzerland",
  bondedWarehouse: "Geneva Freeport · 18°C / 69% RH Humidor Vault",
  supportEmail: "concierge@kingcigar.ch",
  wechatSupport: "KingCigarGeneve",
  partnerCrests: [
    { id: "intertabak", name: "Intertabak AG", subtitle: "Habanos 官方瑞士独家总代" },
    { id: "davidoff", name: "Oettinger Davidoff", subtitle: "巴塞尔皇室雪茄授权" },
    { id: "fuente", name: "Arturo Fuente", subtitle: "多米尼加庄园珍藏" },
    { id: "oliva", name: "Oliva Cigar Co.", subtitle: "尼加拉瓜埃斯特利名茄" },
    { id: "epc", name: "E.P. Carrillo", subtitle: "年度冠军调制大师" },
    { id: "eliebleu", name: "Elie Bleu Paris", subtitle: "法国殿堂级手工保湿盒" },
  ] as const,
  categoryStrip: [
    { slug: "cuban-cigars", imageKey: "categories/cuban-cigars.svg" },
    { slug: "dominican-cigars", imageKey: "categories/dominican-cigars.svg" },
    { slug: "nicaraguan-cigars", imageKey: "categories/nicaraguan-cigars.svg" },
    { slug: "honduran-cigars", imageKey: "categories/honduran-cigars.svg" },
    { slug: "hard-to-find", imageKey: "categories/hard-to-find.svg" },
  ] as const,
} as const;
