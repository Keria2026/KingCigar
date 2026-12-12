import { randomUUID } from "node:crypto";
import { expect } from "@playwright/test";
import { createApiClient } from "@repo/api-client";

export const apiURL = process.env.E2E_API_URL ?? "http://localhost:18082";
export const api = createApiClient(apiURL);

export async function checkoutFixture({
  referralCode = "",
  currency = "HKD",
  paid = false,
  slug = "oliva-serie-v-melanio-no-4",
}: {
  referralCode?: string;
  currency?: "HKD" | "USD";
  paid?: boolean;
  slug?: string;
} = {}) {
  const email = `buyer-${randomUUID()}@example.test`;
  const product = await api.GET("/v1/products/{slug}", { params: { path: { slug } } });
  if (!product.data) throw new Error(`Unavailable fixture: ${slug}`);
  const items = [{ sku_id: product.data.sku.id, bundle_qty: 1, quantity: 1 }];
  const quote = await api.POST("/v1/cart/quote", {
    body: { locale: "zh", currency, items, discount_code: "" },
  });
  if (!quote.data) throw new Error("Fixture quote unavailable");
  const result = await api.POST("/v1/orders", {
    params: { header: { "Idempotency-Key": randomUUID() } },
    body: {
      quote_version: quote.data.quote_version,
      locale: "zh",
      currency,
      customer_email: email,
      customer_phone: "+8613800000000",
      customer_name: "模拟顾客",
      shipping_country: "CN",
      shipping_state: "广东省",
      shipping_city: "深圳市",
      shipping_address_line1: "测试路 1 号",
      shipping_postal_code: "518000",
      shipping_preference: "standard_sealed",
      order_note: "仅用于日常回归",
      discount_code: "",
      referral_code: referralCode,
      channel_code: "online_store",
      items,
    },
  });
  if (!result.data)
    throw new Error(
      `Could not create test order (${result.response.status}): ${result.error?.detail}`,
    );
  const number = result.data.order_number;
  if (paid) {
    const confirmed = await api.POST("/v1/orders/{order_number}/demo-confirm", {
      params: { path: { order_number: number } },
      body: { email },
    });
    expect(confirmed.data?.status).toBe("paid");
  }
  return { email, number, order: result.data, sku: product.data.sku };
}
