import { describe, expect, test } from "bun:test";
import { ADMIN_ROUTE_PATHS, createAdminRouter } from "./router";

describe("admin router", () => {
  test("registers all core operations routes cleanly", () => {
    expect(ADMIN_ROUTE_PATHS).toEqual([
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
    ]);
    const router = createAdminRouter(true);
    expect(router.routeTree.children?.length).toBe(ADMIN_ROUTE_PATHS.length);
  });
});
