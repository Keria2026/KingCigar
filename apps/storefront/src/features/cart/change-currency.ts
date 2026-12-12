"use server";

import { cookies } from "next/headers";
import { currencyCookie, type StoreCurrency, storeCurrency } from "../../lib/currency";

/** A cookie mutation refreshes the route and provider together, preserving client form state. */
export async function changeCurrency(code: StoreCurrency): Promise<void> {
  if (storeCurrency(code) !== code) throw new Error("Unsupported currency");
  (await cookies()).set(currencyCookie, code, {
    path: "/",
    maxAge: 365 * 24 * 60 * 60,
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NEXT_PUBLIC_SITE_URL?.startsWith("https://"),
  });
}
