"use client";

import { formatMinorAmount } from "@repo/ui";
import { useMutation, useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useEffect, useState } from "react";
import type { StoreLocale } from "../../i18n/config";
import { getStoreApiClient } from "../../lib/api";
import { AccountAuthForm } from "./account-auth-form";
import { customerTokenKey } from "./session";

export function AccountPanel({ locale, register }: { locale: StoreLocale; register: boolean }) {
  const zh = locale === "zh";
  const [token, setToken] = useState<string | null>(null);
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
    mutationFn: async ({ order, form }: { order: string; form: FormData }) => {
      const result = await client.POST("/v1/customer/orders/{order_number}/returns", {
        params: { header: { Authorization: `Bearer ${token}` }, path: { order_number: order } },
        body: {
          return_type: form.get("type") === "exchange" ? "exchange" : "refund",
          reason: String(form.get("reason") ?? ""),
        },
      });
      if (!result.data)
        throw new Error(result.error?.detail ?? (zh ? "提交失败" : "Request failed"));
    },
    onSuccess: () => orders.refetch(),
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

  return (
    <section className="mc-container mx-auto max-w-4xl py-12">
      <header className="mb-7 flex flex-wrap items-center justify-between gap-4">
        <h1 className="font-serif text-4xl text-[#0f2140]">{zh ? "我的账户" : "My account"}</h1>
        {token && (
          <button
            type="button"
            onClick={() => {
              sessionStorage.removeItem(customerTokenKey);
              setToken("");
            }}
          >
            {zh ? "退出登录" : "Sign out"}
          </button>
        )}
      </header>
      {token === null ? (
        <p role="status">{zh ? "加载中…" : "Loading…"}</p>
      ) : (
        <div className="divide-y divide-[#e5e1d8] rounded-lg border border-[#e5e1d8]">
          <h2 className="px-5 py-4 font-semibold">{zh ? "订单记录" : "Order history"}</h2>
          {orders.isPending && (
            <p role="status" className="p-5">
              {zh ? "加载订单…" : "Loading orders…"}
            </p>
          )}
          {orders.isError && (
            <div role="alert" className="p-5">
              {orders.error.message}{" "}
              <button type="button" className="underline" onClick={() => void orders.refetch()}>
                {zh ? "重试" : "Retry"}
              </button>
            </div>
          )}
          {orders.data?.orders.length === 0 && (
            <p className="p-5">{zh ? "暂无订单。" : "No orders yet."}</p>
          )}
          {orders.data?.orders.map((order) => (
            <article key={order.order_number} className="space-y-3 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Link
                  className="font-semibold underline underline-offset-4"
                  href={`/${locale}/orders/track?order=${encodeURIComponent(order.order_number)}&email=${encodeURIComponent(order.customer_email)}`}
                >
                  {order.order_number}
                </Link>
                <span>
                  {order.status} ·{" "}
                  {formatMinorAmount(order.total_minor, order.display_currency, locale)}
                </span>
              </div>
              {orders.data.returns
                .filter((ticket) => ticket.order_number === order.order_number)
                .map((ticket) => (
                  <p key={ticket.id}>
                    {ticket.return_number} · {ticket.status}
                  </p>
                ))}
              {["paid", "processing", "shipped", "delivered"].includes(order.status) && (
                <details>
                  <summary className="cursor-pointer">
                    {zh ? "申请售后" : "Request a return"}
                  </summary>
                  <form
                    className="mt-3 flex flex-wrap gap-3"
                    onSubmit={(event) => {
                      event.preventDefault();
                      requestReturn.mutate({
                        order: order.order_number,
                        form: new FormData(event.currentTarget),
                      });
                    }}
                  >
                    <select name="type" aria-label={zh ? "售后类型" : "Return type"}>
                      <option value="refund">{zh ? "退款" : "Refund"}</option>
                      <option value="exchange">{zh ? "换货" : "Exchange"}</option>
                    </select>
                    <input
                      name="reason"
                      className="rounded border px-2 py-1"
                      required
                      minLength={4}
                      maxLength={500}
                      aria-label={zh ? "申请原因" : "Reason"}
                    />
                    <button type="submit" disabled={requestReturn.isPending}>
                      {zh ? "提交申请" : "Submit request"}
                    </button>
                  </form>
                </details>
              )}
            </article>
          ))}
          {requestReturn.isError && (
            <p className="p-5 text-red-700" role="alert">
              {requestReturn.error.message}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
