export const ORDER_STATUS_BADGES: Record<string, string> = {
  pending_payment: "bg-amber-100 text-amber-900 border-amber-300",
  paid: "bg-emerald-100 text-emerald-900 border-emerald-300",
  processing: "bg-blue-100 text-blue-900 border-blue-300",
  shipped: "bg-indigo-100 text-indigo-900 border-indigo-300",
  delivered: "bg-green-100 text-green-900 border-green-300",
  cancelled: "bg-slate-200 text-slate-700 border-slate-300",
  refunded: "bg-rose-100 text-rose-900 border-rose-300",
};

export const PACKING_PREF_LABELS: Record<string, string> = {
  standard_sealed: "原盒不拆封恒湿直邮",
  split_parcel: "智能分箱阳光清关",
  gift_humidified: "雪松木礼盒恒湿装",
};

const packingLabelsEn: Record<string, string> = {
  standard_sealed: "Original Sealed Box (69% RH)",
  split_parcel: "Split-Parcel Customs Dispatch",
  gift_humidified: "Cedar Gift Box + Boveda 69%",
};

export function packingPrefLabel(code: string, lang: "zh" | "en" = "zh"): string {
  return (lang === "zh" ? PACKING_PREF_LABELS[code] : packingLabelsEn[code]) ?? code;
}

const statusLabels = {
  zh: {
    pending_payment: "待付款",
    paid: "已付款",
    processing: "待发货",
    shipped: "已发货",
    delivered: "已送达",
    cancelled: "已取消",
    refunded: "已退款",
    pending: "待确认",
    available: "待结算",
    settled: "已结算",
    active: "启用",
    draft: "草稿",
    archived: "已归档",
    suspended: "暂停",
    requested: "待处理",
    approved: "已批准",
    completed: "已完成",
    rejected: "已拒绝",
    ordered: "待入库",
    received: "已入库",
    disabled: "停用",
    paused: "暂停",
  },
  en: {
    pending_payment: "Awaiting payment",
    paid: "Paid",
    processing: "Awaiting shipment",
    shipped: "Shipped",
    delivered: "Delivered",
    cancelled: "Cancelled",
    refunded: "Refunded",
    pending: "Pending",
    available: "Payable",
    settled: "Settled",
    active: "Active",
    draft: "Draft",
    archived: "Archived",
    suspended: "Suspended",
    requested: "Requested",
    approved: "Approved",
    completed: "Completed",
    rejected: "Rejected",
    ordered: "Awaiting receipt",
    received: "Received",
    disabled: "Disabled",
    paused: "Paused",
  },
} satisfies Record<"zh" | "en", Record<string, string>>;

export function statusLabel(status: string, lang: "zh" | "en" = "zh"): string {
  const labels: Record<string, string> = statusLabels[lang];
  return labels[status] ?? status;
}
