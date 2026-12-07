import { type components, createApiClient } from "@repo/api-client";
import { adminAuthorization } from "../features/access/session";

export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? "http://localhost:8082").replace(
  /\/+$/,
  "",
);

export const STOREFRONT_BASE_URL = (
  import.meta.env.VITE_STOREFRONT_BASE_URL ?? "http://localhost:3002"
).replace(/\/+$/, "");

export const adminApiClient = createApiClient(API_BASE_URL);

export type ProductSummary = components["schemas"]["ProductSummary"];
export type SKUItem = components["schemas"]["SKUItem"];
export type OrderDetail = components["schemas"]["OrderDetail"];
export type PaymentChannel = components["schemas"]["PaymentChannel"];
export type OperatorProfile = components["schemas"]["OperatorProfile"];
export type PermissionDefinition = components["schemas"]["PermissionDefinition"];
export type RoleItem = components["schemas"]["RoleItem"];
export type StaffItem = components["schemas"]["StaffItem"];
export type AgentReportOrderItem = components["schemas"]["AgentReportOrderItem"];
export type AdminSearchResult = components["schemas"]["SearchResult"];

adminApiClient.use({
  onRequest({ request, schemaPath }) {
    if (schemaPath.startsWith("/v1/admin/") && !request.headers.has("Authorization")) {
      request.headers.set("Authorization", adminAuthorization());
    }
    return request;
  },
});
