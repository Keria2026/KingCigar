import { describe, expect, test } from "bun:test";
import { ADMIN_ROUTE_PATHS, createAdminRouter } from "./router";

describe("admin router", () => {
  test("registers all core operations routes cleanly", () => {
    expect(ADMIN_ROUTE_PATHS).toEqual([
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
    ]);
    const router = createAdminRouter(true);
    expect(router.routeTree.children?.length).toBe(ADMIN_ROUTE_PATHS.length);
  });
});
