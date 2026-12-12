"use client";

import { GlassToaster } from "@repo/liquid-glass";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { type ReactElement, type ReactNode, useState } from "react";
import type { StoreLocale } from "../../i18n/config";
import type { StoreCurrency } from "../../lib/currency";
import { CartProvider } from "../cart/cart-context";

/** Top-level client providers wrapping React Query, persistent Haitao cart, and GlassToaster. */
export function AppProviders({
  locale,
  currency,
  children,
}: {
  locale: StoreLocale;
  currency: StoreCurrency;
  children: ReactNode;
}): ReactElement {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 20_000,
            refetchOnWindowFocus: false,
          },
        },
      }),
  );

  return (
    <QueryClientProvider client={queryClient}>
      <CartProvider locale={locale} currency={currency}>
        {children}
        <GlassToaster
          side="bottom"
          align="end"
          title={
            locale === "zh"
              ? "购物提醒"
              : locale === "ja"
                ? "ショッピング通知"
                : locale === "ko"
                  ? "쇼핑 알림"
                  : "CIGAR WHARF"
          }
          labels={
            locale === "zh"
              ? { less: "收起", clear: "清空" }
              : locale === "ja"
                ? { less: "閉じる", clear: "すべて消去" }
                : locale === "ko"
                  ? { less: "접기", clear: "모두 지우기" }
                  : { less: "Show less", clear: "Clear" }
          }
        />
      </CartProvider>
    </QueryClientProvider>
  );
}
