"use client";

import { GlassToaster } from "@repo/liquid-glass";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { type ReactElement, type ReactNode, useState } from "react";
import type { StoreLocale } from "../../i18n/config";
import type { CurrencyDTO } from "../../lib/api";
import { CartProvider } from "../cart/cart-context";

/** Top-level client providers wrapping React Query, persistent Haitao cart, and GlassToaster. */
export function AppProviders({
  locale,
  initialCurrency,
  currencies,
  children,
}: {
  locale: StoreLocale;
  initialCurrency: string;
  currencies: CurrencyDTO[];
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
      <CartProvider locale={locale} initialCurrency={initialCurrency} currencies={currencies}>
        {children}
        <GlassToaster
          side="top"
          align="end"
          title={locale === "zh" ? "购物提醒" : "KingCigar"}
          labels={
            locale === "zh"
              ? { less: "收起", clear: "清空" }
              : { less: "Show less", clear: "Clear" }
          }
        />
      </CartProvider>
    </QueryClientProvider>
  );
}
