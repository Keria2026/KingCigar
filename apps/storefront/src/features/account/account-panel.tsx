"use client";

import { toast } from "@repo/liquid-glass";
import { Button, EmptyState, formatMinorAmount, Select, TableSkeleton } from "@repo/ui";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ArrowUpRight, LogOut, Package, RotateCcw, ShoppingBag } from "lucide-react";
import Link from "next/link";
import { type FormEvent, type ReactElement, useEffect, useState } from "react";
import { getDictionary, type StoreLocale } from "../../i18n/config";
import { getStoreApiClient } from "../../lib/api";
import { AccountAuthForm } from "./account-auth-form";
import { customerTokenKey } from "./session";

const STATUS_PILL_TONES: Record<string, string> = {
  pending_payment: "border-amber-200 bg-amber-50 text-amber-900",
  paid: "border-emerald-200 bg-emerald-50 text-emerald-900",
  processing: "border-sky-200 bg-sky-50 text-sky-900",
  shipped: "border-indigo-200 bg-indigo-50 text-indigo-900",
  delivered: "border-emerald-300 bg-emerald-100 text-emerald-950",
  cancelled: "border-slate-200 bg-slate-100 text-slate-700",
  refunded: "border-rose-200 bg-rose-50 text-rose-800",
};

function returnStatusLabel(status: string, zh: boolean): string {
  const zhMap: Record<string, string> = {
    requested: "待审核",
    approved: "已批准",
    completed: "已完成",
    rejected: "已驳回",
  };
  const enMap: Record<string, string> = {
    requested: "Requested",
    approved: "Approved",
    completed: "Completed",
    rejected: "Rejected",
  };
  return (zh ? zhMap[status] : enMap[status]) ?? status;
}

export function AccountPanel({
  locale,
  register,
}: {
  locale: StoreLocale;
  register: boolean;
}): ReactElement {
  const zh = locale === "zh";
  const copy = getDictionary(locale);
  const [token, setToken] = useState<string | null>(null);
  const [activeReturnOrder, setActiveReturnOrder] = useState<string | null>(null);
  const [returnType, setReturnType] = useState<"refund" | "exchange">("refund");
  const [returnReason, setReturnReason] = useState("");

  useEffect(() => setToken(sessionStorage.getItem(customerTokenKey) ?? ""), []);
  const client = getStoreApiClient();

  const orders = useQuery({
    queryKey: ["customer-orders", token],
    enabled: Boolean(token),
    queryFn: async () => {
      const result = await client.GET("/v1/customer/orders", {
        params: { header: { Authorization: `Bearer ${token}` } },
      });
      if (!result.data)
        throw new Error(
          zh
            ? "订单加载失败，请重试或重新登录。"
            : "Orders could not be loaded. Retry or sign in again.",
        );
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
      if (!result.data)
        throw new Error(result.error?.detail ?? (zh ? "提交失败，请重试" : "Request failed"));
      return result.data;
    },
    onSuccess: async () => {
      setActiveReturnOrder(null);
      setReturnReason("");
      toast.success(zh ? "售后申请已提交" : "Return request submitted");
      await orders.refetch();
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : zh ? "提交失败" : "Request failed");
    },
  });

  if (token === "") {
    return (
      <AccountAuthForm
        key={register ? "register" : "sign-in"}
        locale={locale}
        register={register}
        onAuthenticated={(nextToken) => {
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
    <section className="mc-container mx-auto max-w-4xl py-10">
      <header className="mb-7 flex flex-wrap items-center justify-between gap-4 border-b border-[#e5e1d8] pb-5">
        <div>
          <h1 className="font-serif text-3xl font-semibold text-[#0f2140] sm:text-4xl">
            {zh ? "我的账户" : "My account"}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {zh
              ? "查看瑞士直邮订单进度、发票汇总及售后服务记录。"
              : "Track Geneva dispatch orders and manage return or exchange requests."}
          </p>
        </div>
        {token ? (
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              sessionStorage.removeItem(customerTokenKey);
              setToken("");
              toast.success(zh ? "已安全退出登录" : "Signed out");
            }}
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            <span>{zh ? "退出登录" : "Sign out"}</span>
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
            {zh ? "重试" : "Retry"}
          </Button>
        </div>
      ) : orders.data.orders.length === 0 ? (
        <EmptyState
          icon={<ShoppingBag className="h-5 w-5" aria-hidden="true" />}
          title={zh ? "暂无订单记录" : "No orders yet"}
          description={
            zh
              ? "浏览瑞士官方授权雪茄目录，下单后可在此实时追踪清关与售后进度。"
              : "Explore our Geneva humidor catalog to place your first order."
          }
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
              <span>{zh ? "订单记录" : "Order history"}</span>
            </h2>
            <span className="text-xs font-medium text-slate-600 tabular-nums">
              {zh
                ? `共 ${orders.data.orders.length} 笔订单`
                : `${orders.data.orders.length} orders`}
            </span>
          </div>

          {orders.data.orders.map((order) => {
            const orderReturns = orders.data.returns.filter(
              (ticket) => ticket.order_number === order.order_number,
            );
            const canReturn = ["paid", "processing", "shipped", "delivered"].includes(order.status);
            const isFormOpen = activeReturnOrder === order.order_number;

            return (
              <article
                key={order.order_number}
                className="rounded-2xl border border-[#e5e1d8] bg-white p-5 shadow-xs transition hover:border-[#d3c8b4]"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <Link
                      href={`/${locale}/orders/track?order=${encodeURIComponent(order.order_number)}&email=${encodeURIComponent(order.customer_email)}`}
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
                    <p className="text-xs font-semibold text-[#7c6131]">
                      {zh ? "关联售后单" : "Return requests"}
                    </p>
                    {orderReturns.map((ticket) => (
                      <div
                        key={ticket.id}
                        className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#0f2140]"
                      >
                        <span className="font-mono font-semibold">{ticket.return_number}</span>
                        <span className="rounded-full border border-[#d9d2c5] bg-white px-2.5 py-0.5 font-semibold text-[#0f2140]">
                          {returnStatusLabel(ticket.status, zh)}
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
                        <span>{zh ? "申请退换货售后" : "Request return / exchange"}</span>
                      </Button>
                    ) : (
                      <form
                        className="motion-enter space-y-3 rounded-xl border border-[#e2ddd2] bg-[#faf8f4] p-4"
                        onSubmit={(event) => handleReturnSubmit(event, order.order_number)}
                      >
                        <div className="grid gap-3 sm:grid-cols-12">
                          <div className="sm:col-span-4">
                            <span className="block text-xs font-semibold text-[#0f2140]">
                              {zh ? "售后类型" : "Return type"}
                            </span>
                            <Select
                              ariaLabel={zh ? "售后类型" : "Return type"}
                              value={returnType}
                              onValueChange={(val) =>
                                setReturnType(val === "exchange" ? "exchange" : "refund")
                              }
                              options={[
                                { value: "refund", label: zh ? "退款" : "Refund" },
                                { value: "exchange", label: zh ? "换货" : "Exchange" },
                              ]}
                              className="mt-1.5 w-full"
                            />
                          </div>
                          <label className="block text-xs sm:col-span-8">
                            <span className="font-semibold text-[#0f2140]">
                              {zh ? "申请原因说明 *" : "Reason *"}
                            </span>
                            <input
                              required
                              minLength={4}
                              maxLength={500}
                              value={returnReason}
                              onChange={(event) => setReturnReason(event.target.value)}
                              placeholder={
                                zh
                                  ? "请说明外盒/茄衣状况或换货诉求（至少 4 个字）"
                                  : "Describe the issue or exchange request (min 4 chars)"
                              }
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
                            {zh ? "取消" : "Cancel"}
                          </Button>
                          <Button type="submit" size="sm" disabled={requestReturn.isPending}>
                            {requestReturn.isPending
                              ? zh
                                ? "提交中…"
                                : "Submitting…"
                              : zh
                                ? "提交售后申请"
                                : "Submit request"}
                          </Button>
                        </div>
                      </form>
                    )}
                  </div>
                ) : null}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
