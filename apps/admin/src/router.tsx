import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  lazyRouteComponent,
  Outlet,
  useRouterState,
} from "@tanstack/react-router";
import { AdminShell } from "./features/layout/admin-shell";

export const ADMIN_ROUTE_PATHS = [
  "/",
  "/orders",
  "/reports",
  "/payments",
  "/audit",
  "/partner",
  "/brands",
  "/catalog",
  "/customers",
  "/marketing",
  "/storefront",
  "/agents",
  "/roles",
] as const;

const rootRoute = createRootRoute({
  component: function RootLayout() {
    const path = useRouterState({
      select: (state) => state.matches.at(-1)?.pathname ?? state.location.pathname,
    });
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
  component: lazyRouteComponent(() => import("./features/overview/overview-page"), "OverviewPage"),
});

const ordersRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/orders",
  component: lazyRouteComponent(() => import("./features/orders/orders-page"), "OrdersPage"),
});

const reportsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/reports",
  component: lazyRouteComponent(() => import("./features/reports/reports-page"), "ReportsPage"),
});

const paymentsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/payments",
  component: lazyRouteComponent(() => import("./features/payments/payments-page"), "PaymentsPage"),
});

const auditRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/audit",
  component: lazyRouteComponent(() => import("./features/audit/audit-page"), "AuditPage"),
});

const partnerRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/partner",
  component: lazyRouteComponent(() => import("./features/access/partner"), "PartnerPage"),
});
const brandsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/brands",
  component: lazyRouteComponent(() => import("./features/operations/catalog"), "BrandsPage"),
});
const catalogRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/catalog",
  validateSearch: (
    search: Record<string, unknown>,
  ): { brand?: string; view?: "products" | "skus"; stock?: "all" | "low" | "out" } => ({
    brand: typeof search.brand === "string" ? search.brand : undefined,
    view: search.view === "skus" ? "skus" : undefined,
    stock: search.stock === "low" || search.stock === "out" ? search.stock : undefined,
  }),
  component: lazyRouteComponent(() => import("./features/operations/catalog"), "CatalogPage"),
});
const customersRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/customers",
  component: lazyRouteComponent(() => import("./features/operations/customers"), "CustomersPage"),
});
const marketingRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/marketing",
  component: lazyRouteComponent(() => import("./features/operations/marketing"), "MarketingPage"),
});
const storefrontRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/storefront",
  component: lazyRouteComponent(
    () => import("./features/operations/storefront"),
    "StorefrontSettingsPage",
  ),
});
const agentsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/agents",
  component: lazyRouteComponent(() => import("./features/operations/agents"), "AgentsPage"),
});
const rolesRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/roles",
  component: lazyRouteComponent(() => import("./features/access/roles-page"), "RolesPage"),
});

const routeTree = rootRoute.addChildren([
  overviewRoute,
  ordersRoute,
  reportsRoute,
  paymentsRoute,
  auditRoute,
  partnerRoute,
  brandsRoute,
  catalogRoute,
  customersRoute,
  marketingRoute,
  storefrontRoute,
  agentsRoute,
  rolesRoute,
]);

/** Creates the isolated TanStack Router instance for 雪茄码头 admin operations. */
export function createAdminRouter(useMemory = false) {
  return createRouter({
    routeTree,
    defaultPreload: "intent",
    ...(useMemory ? { history: createMemoryHistory({ initialEntries: ["/"] }) } : {}),
  });
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof createAdminRouter>;
  }
}
