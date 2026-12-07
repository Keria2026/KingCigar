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

export type OverviewResponseBody = components["schemas"]["OverviewResponseBody"];
export type ProductSummary = components["schemas"]["ProductSummary"];
export type SKUItem = components["schemas"]["SKUItem"];
export type CreateSKUInput = components["schemas"]["CreateSKUInput"];
export type UpdateSKUInput = components["schemas"]["UpdateSKUInput"];
export type OrderListResult = components["schemas"]["OrderListResult"];
export type OrderSummaryItem = components["schemas"]["OrderSummaryItem"];
export type OrderDetail = components["schemas"]["OrderDetail"];
export type PaymentChannel = components["schemas"]["PaymentChannel"];
export type CreatePaymentChannelInput = components["schemas"]["CreatePaymentChannelInput"];
export type UpdatePaymentChannelInput = components["schemas"]["UpdatePaymentChannelInput"];
export type DiagnosticResult = components["schemas"]["DiagnosticResult"];
export type AuditLogEntry = components["schemas"]["AuditLogEntry"];
export type OperatorProfile = components["schemas"]["OperatorProfile"];
export type PermissionDefinition = components["schemas"]["PermissionDefinition"];
export type RoleItem = components["schemas"]["RoleItem"];
export type StaffItem = components["schemas"]["StaffItem"];
export type AgentItem = components["schemas"]["AgentItem"];
export type AgentReport = components["schemas"]["AgentReport"];
export type AgentReportOrderItem = components["schemas"]["AgentReportOrderItem"];
export type AgentSubPartnerSummary = components["schemas"]["AgentSubPartnerSummary"];
export type AdminSearchResult = components["schemas"]["SearchResult"];

adminApiClient.use({
  onRequest({ request, schemaPath }) {
    if (schemaPath.startsWith("/v1/admin/") && !request.headers.has("Authorization")) {
      request.headers.set("Authorization", adminAuthorization());
    }
    return request;
  },
});
