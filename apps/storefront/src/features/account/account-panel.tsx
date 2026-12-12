"use client";

import { toast } from "@repo/liquid-glass";
import { Button, EmptyState, formatMinorAmount, Select, TableSkeleton } from "@repo/ui";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ArrowUpRight, LogOut, Package, RotateCcw, ShoppingBag } from "lucide-react";
import Link from "next/link";
import { type FormEvent, type ReactElement, useEffect, useState } from "react";
import { getDictionary, type StoreLocale } from "../../i18n/config";
import { getStoreApiClient } from "../../lib/api";
import { forgetReceipt } from "../checkout/receipt";
import { AccountAuthForm } from "./account-auth-form";
import { clearCustomerSession, customerTokenKey } from "./session";

const STATUS_PILL_TONES: Record<string, string> = {
  pending_payment: "border-amber-200 bg-amber-50 text-amber-900",
  paid: "border-emerald-200 bg-emerald-50 text-emerald-900",
  processing: "border-sky-200 bg-sky-50 text-sky-900",
  shipped: "border-indigo-200 bg-indigo-50 text-indigo-900",
  delivered: "border-emerald-300 bg-emerald-100 text-emerald-950",
  cancelled: "border-slate-200 bg-slate-100 text-slate-700",
  refunded: "border-rose-200 bg-rose-50 text-rose-800",
};

const RETURN_STATUS_MAPS: Record<StoreLocale, Record<string, string>> = {
  zh: {
    requested: "待审核",
    approved: "已批准",
    completed: "已完成",
    rejected: "已驳回",
  },
  en: {
    requested: "Requested",
    approved: "Approved",
    completed: "Completed",
    rejected: "Rejected",
  },
  ja: {
    requested: "審査中",
    approved: "承認済",
    completed: "完了",
    rejected: "却下",
  },
  ko: {
    requested: "검토 대기",
    approved: "승인됨",
    completed: "완료됨",
    rejected: "반려됨",
  },
};

function returnStatusLabel(status: string, locale: StoreLocale): string {
  return RETURN_STATUS_MAPS[locale][status] ?? status;
}

const ACCOUNT_COPY: Record<
  StoreLocale,
  {
    loadFailed: string;
    requestFailed: string;
    returnSubmitted: string;
    title: string;
    subtitle: string;
    signedOut: string;
    signOut: string;
    retry: string;
    noOrdersTitle: string;
    noOrdersDesc: string;
    orderHistory: string;
    orderCount: (n: number) => string;
    returnRequests: string;
    requestReturnBtn: string;
    returnType: string;
    refund: string;
    exchange: string;
    reasonLabel: string;
    reasonPlaceholder: string;
    cancel: string;
    submitting: string;
    submitRequest: string;
  }
> = {
  zh: {
    loadFailed: "订单加载失败，请重试或重新登录。",
    requestFailed: "提交失败，请重试",
    returnSubmitted: "售后申请已提交",
    title: "我的账户",
    subtitle: "查看瑞士直邮订单进度、发票汇总及售后服务记录。",
    signedOut: "已安全退出登录",
    signOut: "退出登录",
    retry: "重试",
    noOrdersTitle: "暂无订单记录",
    noOrdersDesc: "浏览瑞士官方授权雪茄目录，下单后可在此实时追踪清关与售后进度。",
    orderHistory: "订单记录",
    orderCount: (n) => `共 ${n} 笔订单`,
    returnRequests: "关联售后单",
    requestReturnBtn: "申请退换货售后",
    returnType: "售后类型",
    refund: "退款",
    exchange: "换货",
    reasonLabel: "申请原因说明 *",
    reasonPlaceholder: "请说明外盒/茄衣状况或换货诉求（至少 4 个字）",
    cancel: "取消",
    submitting: "提交中…",
    submitRequest: "提交售后申请",
  },
  en: {
    loadFailed: "Orders could not be loaded. Retry or sign in again.",
    requestFailed: "Request failed",
    returnSubmitted: "Return request submitted",
    title: "My account",
    subtitle: "Track Geneva dispatch orders and manage return or exchange requests.",
    signedOut: "Signed out",
    signOut: "Sign out",
    retry: "Retry",
    noOrdersTitle: "No orders yet",
    noOrdersDesc: "Explore our Geneva humidor catalog to place your first order.",
    orderHistory: "Order history",
    orderCount: (n) => `${n} orders`,
    returnRequests: "Return requests",
    requestReturnBtn: "Request return / exchange",
    returnType: "Return type",
    refund: "Refund",
    exchange: "Exchange",
    reasonLabel: "Reason *",
    reasonPlaceholder: "Describe the issue or exchange request (min 4 chars)",
    cancel: "Cancel",
    submitting: "Submitting…",
    submitRequest: "Submit request",
  },
  ja: {
    loadFailed: "注文履歴を読み込めませんでした。再試行または再ログインしてください。",
    requestFailed: "送信に失敗しました。もう一度お試しください",
    returnSubmitted: "返品・交換申請を送信しました",
    title: "マイアカウント",
    subtitle: "ジュネーブ保税発送の注文状況や返品・交換履歴を確認できます。",
    signedOut: "ログアウトしました",
    signOut: "ログアウト",
    retry: "再試行",
    noOrdersTitle: "注文履歴はありません",
    noOrdersDesc: "ジュネーブ保税庫のシガー一覧をご覧になり、最初の注文をお試しください。",
    orderHistory: "注文履歴",
    orderCount: (n) => `全 ${n} 件の注文`,
    returnRequests: "返品・交換申請",
    requestReturnBtn: "返品・交換を申請",
    returnType: "申請種別",
    refund: "返金",
    exchange: "交換",
    reasonLabel: "申請理由 *",
    reasonPlaceholder: "外箱やラッパーの状態、交換希望内容をご記入ください（4文字以上）",
    cancel: "キャンセル",
    submitting: "送信中…",
    submitRequest: "申請を送信",
  },
  ko: {
    loadFailed: "주문 내역을 불러올 수 없습니다. 다시 시도하거나 재로그인해 주세요.",
    requestFailed: "요청에 실패했습니다. 다시 시도해 주세요",
    returnSubmitted: "반품/교환 요청이 접수되었습니다",
    title: "내 계정",
    subtitle: "제네바 직배송 주문 진행 상황 및 반품/교환 내역을 확인하세요.",
    signedOut: "로그아웃되었습니다",
    signOut: "로그아웃",
    retry: "다시 시도",
    noOrdersTitle: "주문 내역이 없습니다",
    noOrdersDesc: "제네바 휴미더 카탈로그를 둘러보고 첫 주문을 진행해 보세요.",
    orderHistory: "주문 내역",
    orderCount: (n) => `총 ${n}건의 주문`,
    returnRequests: "반품/교환 요청",
    requestReturnBtn: "반품 / 교환 신청",
    returnType: "요청 유형",
    refund: "환불",
    exchange: "교환",
    reasonLabel: "사유 *",
    reasonPlaceholder: "박스나 래퍼 상태 또는 교환 요청 사유를 입력해 주세요 (4자 이상)",
    cancel: "취소",
    submitting: "제출 중…",
    submitRequest: "요청 제출",
  },
};

export function AccountPanel({
  locale,
  register,
}: {
  locale: StoreLocale;
  register: boolean;
}): ReactElement {
  const t = ACCOUNT_COPY[locale];
  const copy = getDictionary(locale);
  const [token, setToken] = useState<string | null>(null);
  const [offset, setOffset] = useState(0);
  const limit = 12;
  const [withReturns, setWithReturns] = useState(false);
  const paging = {
    zh: ["上一页", "下一页", "全部订单", "累计消费（折合港币）"],
    en: ["Previous", "Next", "All orders", "Total spent (HKD)"],
    ja: ["前へ", "次へ", "全注文", "購入総額（香港ドル）"],
    ko: ["이전", "다음", "전체 주문", "누적 구매액 (HKD)"],
  }[locale];
  const [activeReturnOrder, setActiveReturnOrder] = useState<string | null>(null);
  const [returnType, setReturnType] = useState<"refund" | "exchange">("refund");
  const [returnReason, setReturnReason] = useState("");

  useEffect(() => setToken(sessionStorage.getItem(customerTokenKey) ?? ""), []);
  const client = getStoreApiClient();

  const signOut = () => {
    if (!clearCustomerSession(token)) return;
    setOffset(0);
    setWithReturns(false);
    setToken("");
    setActiveReturnOrder(null);
    setReturnReason("");
  };

  const orders = useQuery({
    queryKey: ["customer-orders", token, offset, withReturns],
    enabled: Boolean(token),
    gcTime: 0,
    queryFn: async ({ signal }) => {
      const result = await client.GET("/v1/customer/orders", {
        signal,
        params: {
          header: { Authorization: `Bearer ${token}` },
          query: { limit, offset, with_returns: withReturns },
        },
      });
      if (result.response.status === 401) {
        signOut();
        return null;
      }
      if (!result.data) {
        throw new Error(t.loadFailed);
      }
      return result.data;
    },
  });

  const requestReturn = useMutation({
    mutationFn: async ({
      order,
      type,
      reason,
    }: {
      order: string;
      type: "refund" | "exchange";
      reason: string;
    }) => {
      const result = await client.POST("/v1/customer/orders/{order_number}/returns", {
        params: { header: { Authorization: `Bearer ${token}` }, path: { order_number: order } },
        body: {
          return_type: type,
          reason: reason.trim(),
        },
      });
      if (result.response.status === 401) signOut();
      if (result.response.status === 409) await orders.refetch();
      if (!result.data) {
        throw new Error(result.error?.detail ?? t.requestFailed);
      }
      return result.data;
    },
    onSuccess: async () => {
      setActiveReturnOrder(null);
      setReturnReason("");
      toast.success(t.returnSubmitted);
      await orders.refetch();
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : t.requestFailed);
    },
  });

  const history = orders.data;
  const count = withReturns ? (history?.return_order_count ?? 0) : (history?.orders_count ?? 0);
  const jumpTo = (next: number) => {
    setOffset(next);
    setActiveReturnOrder(null);
    window.scrollTo({ top: 0 });
  };
  if (token === "") {
    return (
      <AccountAuthForm
        key={register ? "register" : "sign-in"}
        locale={locale}
        register={register}
        onAuthenticated={(nextToken) => {
          forgetReceipt();
          sessionStorage.setItem(customerTokenKey, nextToken);
          setToken(nextToken);
        }}
      />
    );
  }

  const handleReturnSubmit = (event: FormEvent<HTMLFormElement>, orderNumber: string): void => {
    event.preventDefault();
    requestReturn.mutate({
      order: orderNumber,
      type: returnType,
      reason: returnReason,
    });
  };

  return (
    <section className="mc-container mx-auto max-w-4xl wrap-anywhere py-5 md:py-10">
      <header className="mb-7 flex flex-wrap items-center justify-between gap-4 border-b border-[#e5e1d8] pb-5">
        <div>
          <h1 className="font-serif text-3xl font-semibold text-[#0f2140] sm:text-4xl">
            {t.title}
          </h1>
          <p className="mt-1 text-sm text-slate-600">{t.subtitle}</p>
        </div>
        {token ? (
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              signOut();
              toast.success(t.signedOut);
            }}
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            <span>{t.signOut}</span>
          </Button>
        ) : null}
      </header>

      {token === null || orders.isPending ? (
        <div className="rounded-2xl border border-[#e5e1d8] bg-white p-6">
          <TableSkeleton rows={4} columns={4} />
        </div>
      ) : orders.isError ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-900"
        >
          <span>{orders.error.message}</span>
          <Button variant="secondary" size="sm" onClick={() => void orders.refetch()}>
            {t.retry}
          </Button>
        </div>
      ) : !history || history.orders_count === 0 ? (
        <EmptyState
          icon={<ShoppingBag className="h-5 w-5" aria-hidden="true" />}
          title={t.noOrdersTitle}
          description={t.noOrdersDesc}
          action={
            <Link href={`/${locale}/shop`} className="mc-btn-primary px-6 py-2.5 text-sm">
              {copy.cart.browseButton}
            </Link>
          }
        />
      ) : (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 font-serif text-xl font-semibold text-[#0f2140]">
              <Package className="h-5 w-5 text-[#7c6131]" aria-hidden="true" />
              <span>{t.orderHistory}</span>
            </h2>
            <span className="text-xs font-medium text-slate-600 tabular-nums">
              {t.orderCount(history.orders_count)}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-stone-200 bg-[#faf8f4] p-3">
            <Button
              variant={withReturns ? "secondary" : "primary"}
              aria-pressed={!withReturns}
              onClick={() => {
                setWithReturns(false);
                jumpTo(0);
              }}
            >
              {paging[2]}
            </Button>
            {(history.return_order_count > 0 || withReturns) && (
              <Button
                variant={withReturns ? "primary" : "secondary"}
                aria-pressed={withReturns}
                onClick={() => {
                  setWithReturns(true);
                  jumpTo(0);
                }}
              >
                {t.returnRequests} · {history.return_order_count}
              </Button>
            )}
            <span className="text-sm text-slate-600 sm:ml-auto">
              {paging[3]}{" "}
              <strong className="text-[#0f2140]">
                {formatMinorAmount(history.lifetime_hkd_minor, "HKD", locale)}
              </strong>
            </span>
          </div>
          {history.orders.map((order) => {
            const orderReturns = history.returns.filter(
              (ticket) => ticket.order_number === order.order_number,
            );
            const canReturn =
              ["paid", "processing", "shipped", "delivered"].includes(order.status) &&
              orderReturns.every(
                (ticket) =>
                  ticket.status === "rejected" ||
                  (ticket.return_type === "exchange" && ticket.status === "completed"),
              );
            const isFormOpen = activeReturnOrder === order.order_number;

            return (
              <article
                key={order.order_number}
                className="rounded-2xl border border-[#e5e1d8] bg-white p-5 shadow-xs transition hover:border-[#d3c8b4]"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <Link
                      href={`/${locale}/orders/track?order=${encodeURIComponent(order.order_number)}`}
                      prefetch={false}
                      className="inline-flex items-center gap-1 font-mono text-base font-bold text-[#0f2140] hover:text-[#1e3872] hover:underline"
                    >
                      <span>{order.order_number}</span>
                      <ArrowUpRight className="h-4 w-4 text-[#7c6131]" aria-hidden="true" />
                    </Link>
                    <span
                      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                        STATUS_PILL_TONES[order.status] ??
                        "border-slate-200 bg-slate-100 text-slate-700"
                      }`}
                    >
                      {copy.tracker.statusLabels[order.status] ?? order.status}
                    </span>
                  </div>

                  <p className="text-base font-bold text-[#0f2140] tabular-nums">
                    {formatMinorAmount(order.total_minor, order.display_currency, locale)}
                  </p>
                </div>

                {orderReturns.length > 0 ? (
                  <div className="mt-3.5 space-y-2 rounded-xl border border-[#e5e1d8] bg-[#faf8f4] p-3.5">
                    <p className="text-xs font-semibold text-[#7c6131]">{t.returnRequests}</p>
                    {orderReturns.map((ticket) => (
                      <div
                        key={ticket.id}
                        className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#0f2140]"
                      >
                        <span>
                          {ticket.return_type === "exchange" ? t.exchange : t.refund} ·{" "}
                          <span className="font-mono font-semibold">{ticket.return_number}</span>
                        </span>
                        <span className="rounded-full border border-[#d9d2c5] bg-white px-2.5 py-0.5 font-semibold text-[#0f2140]">
                          {returnStatusLabel(ticket.status, locale)}
                          {ticket.replacement_tracking && (
                            <>
                              {" "}
                              · {ticket.replacement_carrier} · {ticket.replacement_tracking}
                            </>
                          )}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : null}

                {canReturn ? (
                  <div className="mt-4 border-t border-[#f0ece3] pt-3.5">
                    {!isFormOpen ? (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          setActiveReturnOrder(order.order_number);
                          setReturnType("refund");
                          setReturnReason("");
                        }}
                      >
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{t.requestReturnBtn}</span>
                      </Button>
                    ) : (
                      <form
                        className="motion-enter space-y-3 rounded-xl border border-[#e2ddd2] bg-[#faf8f4] p-4"
                        onSubmit={(event) => handleReturnSubmit(event, order.order_number)}
                      >
                        <div className="grid gap-3 sm:grid-cols-12">
                          <div className="sm:col-span-4">
                            <span className="block text-xs font-semibold text-[#0f2140]">
                              {t.returnType}
                            </span>
                            <Select
                              ariaLabel={t.returnType}
                              value={returnType}
                              onValueChange={(val) =>
                                setReturnType(val === "exchange" ? "exchange" : "refund")
                              }
                              options={[
                                { value: "refund", label: t.refund },
                                { value: "exchange", label: t.exchange },
                              ]}
                              className="mt-1.5 w-full"
                            />
                          </div>
                          <label className="block text-xs sm:col-span-8">
                            <span className="font-semibold text-[#0f2140]">{t.reasonLabel}</span>
                            <input
                              required
                              minLength={4}
                              maxLength={500}
                              value={returnReason}
                              onChange={(event) => setReturnReason(event.target.value)}
                              placeholder={t.reasonPlaceholder}
                              className="mt-1.5 min-h-10 w-full rounded-lg border border-[#d6d0c4] bg-white px-3 text-sm text-[#0f2140] focus:border-[#0f2140] focus:outline-none"
                            />
                          </label>
                        </div>

                        <div className="flex flex-wrap justify-end gap-2">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setActiveReturnOrder(null)}
                          >
                            {t.cancel}
                          </Button>
                          <Button type="submit" size="sm" disabled={requestReturn.isPending}>
                            {requestReturn.isPending ? t.submitting : t.submitRequest}
                          </Button>
                        </div>
                      </form>
                    )}
                  </div>
                ) : null}
              </article>
            );
          })}
          {(count > limit || offset > 0) && (
            <nav
              className="flex items-center justify-between gap-2 pt-3"
              aria-label={t.orderHistory}
            >
              <Button
                variant="secondary"
                disabled={offset === 0}
                onClick={() => jumpTo(Math.max(offset - limit, 0))}
              >
                {paging[0]}
              </Button>
              <span className="tabular-nums text-sm">
                {Math.floor(offset / limit) + 1} / {Math.ceil(count / limit)}
              </span>
              <Button
                variant="secondary"
                disabled={offset + limit >= count}
                onClick={() => jumpTo(offset + limit)}
              >
                {paging[1]}
              </Button>
            </nav>
          )}
        </div>
      )}
    </section>
  );
}
