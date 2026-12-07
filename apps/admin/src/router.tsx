import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  useRouterState,
} from "@tanstack/react-router";
import { PartnerPage } from "./features/access/partner";
import { RolesPage } from "./features/access/roles-page";
import { AuditPage } from "./features/audit/audit-page";
import { AdminShell } from "./features/layout/admin-shell";
import { AgentsPage } from "./features/operations/agents";
import { CatalogPage, CollectionsPage } from "./features/operations/catalog";
import { CustomersPage } from "./features/operations/customers";
import { MarketingPage } from "./features/operations/marketing";
import { StorefrontSettingsPage } from "./features/operations/storefront";
import { OrdersPage } from "./features/orders/orders-page";
import { OverviewPage } from "./features/overview/overview-page";
import { PaymentsPage } from "./features/payments/payments-page";

export const ADMIN_ROUTE_PATHS = [
  "/",
  "/orders",
  "/payments",
  "/audit",
  "/partner",
  "/catalog",
  "/collections",
  "/customers",
  "/marketing",
  "/storefront",
  "/agents",
  "/roles",
] as const;

const rootRoute = createRootRoute({
  component: function RootLayout() {
    const path = useRouterState({ select: (state) => state.location.pathname });
    return path === "/partner" ? (
      <Outlet />
    ) : (
      <AdminShell>
        <Outlet />
      </AdminShell>
    );
  },
});

const overviewRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  component: OverviewPage,
});

const ordersRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/orders",
  component: OrdersPage,
});

const paymentsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/payments",
  component: PaymentsPage,
});

const auditRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/audit",
  component: AuditPage,
});

const partnerRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/partner",
  component: PartnerPage,
});
const catalogRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/catalog",
  validateSearch: (
    search: Record<string, unknown>,
  ): { view?: "products" | "skus"; stock?: "all" | "low" | "out" } => ({
    view: search.view === "skus" ? "skus" : undefined,
    stock: search.stock === "low" || search.stock === "out" ? search.stock : undefined,
  }),
  component: CatalogPage,
});
const collectionsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/collections",
  component: CollectionsPage,
});
const customersRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/customers",
  component: CustomersPage,
});
const marketingRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/marketing",
  component: MarketingPage,
});
const storefrontRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/storefront",
  component: StorefrontSettingsPage,
});
const agentsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/agents",
  component: AgentsPage,
});
const rolesRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/roles",
  component: RolesPage,
});

const routeTree = rootRoute.addChildren([
  overviewRoute,
  ordersRoute,
  paymentsRoute,
  auditRoute,
  partnerRoute,
  catalogRoute,
  collectionsRoute,
  customersRoute,
  marketingRoute,
  storefrontRoute,
  agentsRoute,
  rolesRoute,
]);

/** Creates the isolated TanStack Router instance for KingCigar admin operations. */
export function createAdminRouter(useMemory = false) {
  return createRouter({
    routeTree,
    ...(useMemory ? { history: createMemoryHistory({ initialEntries: ["/"] }) } : {}),
  });
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof createAdminRouter>;
  }
}
