/** Core 雪茄码头 brand constants aligned with the Swiss Geneva bonded cigar house model. */
export const BRAND_CONFIG = {
  brandName: "CIGAR WHARF · 雪茄码头",
  chineseTitle: "雪茄码头 · 瑞士保税雪茄世家",
  heritageSince: "2005",
  siteUrl: (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3002").replace(/\/+$/, ""),
  categoryStrip: [
    { slug: "cuban-cigars", imageKey: "categories/cuban-cigars.svg" },
    { slug: "dominican-cigars", imageKey: "categories/dominican-cigars.svg" },
    { slug: "nicaraguan-cigars", imageKey: "categories/nicaraguan-cigars.svg" },
    { slug: "honduran-cigars", imageKey: "categories/honduran-cigars.svg" },
    { slug: "hard-to-find", imageKey: "categories/hard-to-find.svg" },
  ] as const,
} as const;
