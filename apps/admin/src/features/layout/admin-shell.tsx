import {
  GlassSearch,
  type GlassSearchLayer,
  GlassTabs,
  GlassToaster,
  toast,
} from "@repo/liquid-glass";
import { Button, formatMinorAmount, TableSkeleton } from "@repo/ui";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import {
  Boxes,
  ChartNoAxesCombined,
  ClipboardList,
  CreditCard,
  ExternalLink,
  Handshake,
  History,
  LayoutDashboard,
  LogOut,
  type LucideIcon,
  Menu,
  Package,
  ShieldCheck,
  Store,
  Tags,
  Users,
  X,
} from "lucide-react";
import {
  createContext,
  type ReactElement,
  type ReactNode,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { adminApiClient, type OperatorProfile, STOREFRONT_BASE_URL } from "../../lib/api";
import { ADMIN_LABELS, type AdminLang } from "../../lib/i18n";

import { Login } from "../access/login";
import { adminTokenKey } from "../access/session";
import { fetchAdminSearch } from "./admin-search-client";

const AdminLangContext = createContext<{
  lang: AdminLang;
  setLang: (next: AdminLang) => void;
}>({
  lang: "zh",
  setLang: () => undefined,
});

interface AdminSessionContextValue {
  admin: OperatorProfile | null;
  can: (permission: string) => boolean;
  canAny: (permissions: readonly string[]) => boolean;
}

const AdminSessionContext = createContext<AdminSessionContextValue>({
  admin: null,
  can: () => false,
  canAny: () => false,
});

interface AdminSearchTarget {
  layer: "orders" | "products" | "skus" | "customers" | "agents";
  value: string;
  label: string;
  nonce: number;
}

const AdminSearchTargetContext = createContext<{
  target: AdminSearchTarget | null;
  clearTarget: () => void;
}>({
  target: null,
  clearTarget: () => undefined,
});

/** Exposes active admin UI language (zh default or en). */
export function useAdminLang() {
  return useContext(AdminLangContext);
}

/** Exposes current operator profile and live RBAC permission helpers. */
export function useAdminSession() {
  return useContext(AdminSessionContext);
}

/** Exposes deep-link search selections emitted from the topbar GlassSearch command bar. */
export function useAdminSearchTarget() {
  return useContext(AdminSearchTargetContext);
}

function checkPermission(admin: OperatorProfile | null | undefined, permission: string): boolean {
  if (!admin?.is_active) return false;
  if (admin.is_super_admin || admin.permissions.includes("*")) return true;
  return admin.permissions.includes(permission);
}

function checkAnyPermission(
  admin: OperatorProfile | null | undefined,
  permissions: readonly string[],
): boolean {
  if (permissions.length === 0) return Boolean(admin?.is_active);
  return permissions.some((permission) => checkPermission(admin, permission));
}

interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  permissions: readonly string[];
}

interface NavGroup {
  id: string;
  heading: string;
  items: readonly NavItem[];
}

/** Persistent dark-navy luxury admin sidebar & header shell with grouped navigation and Cmd/Ctrl+K search deep-links. */
export function AdminShell({ children }: { children: ReactNode }): ReactElement {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [token, setToken] = useState(() => sessionStorage.getItem(adminTokenKey) ?? "");
  const [lang, setLang] = useState<AdminLang>("zh");
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchTarget, setSearchTarget] = useState<AdminSearchTarget | null>(null);
  const searchWrapRef = useRef<HTMLDivElement>(null);
  const copy = ADMIN_LABELS[lang];
  const zh = lang === "zh";
  const pathname = useRouterState({
    select: (state) => state.matches.at(-1)?.pathname ?? state.location.pathname,
  });

  useEffect(() => {
    const onGlobalKey = (event: KeyboardEvent): void => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        const input = searchWrapRef.current?.querySelector<HTMLInputElement>("input");
        if (input) {
          event.preventDefault();
          input.focus();
          input.select();
        }
      }
    };
    window.addEventListener("keydown", onGlobalKey);
    return () => window.removeEventListener("keydown", onGlobalKey);
  }, []);

  const session = useQuery({
    queryKey: ["admin-session", token],
    enabled: Boolean(token),
    retry: false,
    queryFn: async () => {
      const result = await adminApiClient.GET("/v1/admin/me", {
        params: { header: { Authorization: `Bearer ${token}` } },
      });
      if (result.response.status === 401 || result.response.status === 403) return null;
      if (!result.data) throw new Error(zh ? "管理后台连接失败" : "Unable to connect to admin");
      return result.data;
    },
  });

  const navGroups = useMemo<readonly NavGroup[]>(
    () => [
      {
        id: "ops",
        heading: zh ? "经营与履约" : "Operations",
        items: [
          {
            to: "/",
            label: copy.nav.overview,
            icon: LayoutDashboard,
            permissions: ["overview:read"],
          },
          {
            to: "/orders",
            label: copy.nav.orders,
            icon: ClipboardList,
            permissions: ["orders:read"],
          },
          {
            to: "/reports",
            label: zh ? "经营报表" : "Operating reports",
            icon: ChartNoAxesCombined,
            permissions: ["reports:read"],
          },
        ],
      },
      {
        id: "catalog",
        heading: zh ? "商品与分类" : "Catalog",
        items: [
          {
            to: "/brands",
            label: zh ? "品牌管理" : "Brand management",
            icon: Tags,
            permissions: ["products:read", "skus:read"],
          },
          {
            to: "/catalog",
            label: zh ? "SKU 管理" : "SKU management",
            icon: Boxes,
            permissions: ["products:read", "skus:read"],
          },
        ],
      },
      {
        id: "growth",
        heading: zh ? "营销与分销" : "Marketing & Growth",
        items: [
          {
            to: "/marketing",
            label: zh ? "优惠码" : "Discount codes",
            icon: Tags,
            permissions: ["marketing:read"],
          },
          {
            to: "/storefront",
            label: zh ? "商城装修" : "Storefront editor",
            icon: Store,
            permissions: ["storefront:read"],
          },
          {
            to: "/agents",
            label: zh ? "代理与佣金" : "Partners",
            icon: Handshake,
            permissions: ["agents:read"],
          },
        ],
      },
      {
        id: "governance",
        heading: zh ? "系统治理" : "Governance",
        items: [
          {
            to: "/customers",
            label: zh ? "客户管理" : "Customers",
            icon: Users,
            permissions: ["customers:read"],
          },
          {
            to: "/payments",
            label: copy.nav.payments,
            icon: CreditCard,
            permissions: ["payments:read"],
          },
          { to: "/audit", label: copy.nav.audit, icon: History, permissions: ["audit:read"] },
          {
            to: "/roles",
            label: copy.nav.roles,
            icon: ShieldCheck,
            permissions: ["roles:manage", "staff:manage"],
          },
        ],
      },
    ],
    [copy.nav, zh],
  );

  const navItems = useMemo(() => navGroups.flatMap((group) => group.items), [navGroups]);

  const admin = session.data ?? null;
  const visibleNavGroups = useMemo(
    () =>
      navGroups
        .map((group) => ({
          ...group,
          items: group.items.filter((item) => checkAnyPermission(admin, item.permissions)),
        }))
        .filter((group) => group.items.length > 0),
    [admin, navGroups],
  );
  const firstPermittedPath = visibleNavGroups[0]?.items[0]?.to;
  const activeRouteRule = navItems.find((item) =>
    item.to === "/" ? pathname === "/" : pathname.startsWith(item.to),
  );
  const isRouteAllowed = activeRouteRule
    ? checkAnyPermission(admin, activeRouteRule.permissions)
    : false;

  const canOrders = checkPermission(admin, "orders:read");
  const canProducts = checkPermission(admin, "products:read");
  const canSkus = checkAnyPermission(admin, ["skus:read", "products:read"]);
  const canCustomers = checkPermission(admin, "customers:read");
  const canAgents = checkPermission(admin, "agents:read");

  const searchLayers = useMemo<GlassSearchLayer[]>(() => {
    const layers: GlassSearchLayer[] = [];
    if (canOrders) {
      layers.push({
        value: "orders",
        label: zh ? "订单" : "Orders",
        icon: <ClipboardList className="h-4 w-4" aria-hidden="true" />,
        search: async (q, signal) => {
          const data = await fetchAdminSearch(q, lang, signal);
          if (!data) return [];
          return data.orders.map((ord) => ({
            value: ord.order_number,
            label: ord.order_number,
            description: `${ord.customer_name} · ${formatMinorAmount(ord.settlement_cny_minor, "CNY", lang)}`,
            keywords: [ord.customer_email, ord.customer_phone, ord.status],
          }));
        },
      });
    }
    if (canProducts) {
      layers.push({
        value: "products",
        label: zh ? "商品" : "Products",
        icon: <Boxes className="h-4 w-4" aria-hidden="true" />,
        search: async (q, signal) => {
          const data = await fetchAdminSearch(q, lang, signal);
          if (!data) return [];
          return data.products.map((prod) => ({
            value: prod.slug,
            label: prod.title,
            description: `${prod.brand} · ${prod.vitola}`,
            keywords: [prod.slug, prod.brand, prod.origin_country],
          }));
        },
      });
    }
    if (canSkus) {
      layers.push({
        value: "skus",
        label: "SKU",
        icon: <Package className="h-4 w-4" aria-hidden="true" />,
        search: async (q, signal) => {
          const data = await fetchAdminSearch(q, lang, signal);
          if (!data) return [];
          return data.skus.map((sku) => ({
            value: sku.sku_code,
            label: sku.sku_code,
            description: `${sku.product_title} · ${sku.packaging_label} · ${zh ? `库存 ${sku.available_stock}` : `Stock ${sku.available_stock}`}`,
            keywords: [sku.product_title, sku.packaging_label],
          }));
        },
      });
    }
    if (canCustomers) {
      layers.push({
        value: "customers",
        label: zh ? "客户" : "Customers",
        icon: <Users className="h-4 w-4" aria-hidden="true" />,
        search: async (q, signal) => {
          const data = await fetchAdminSearch(q, lang, signal);
          if (!data) return [];
          return data.customers.map((cust) => ({
            value: cust.email || cust.full_name,
            label: cust.full_name || cust.email,
            description: `${cust.email}${cust.default_city ? ` · ${cust.default_city}` : ""}`,
            keywords: [cust.email, cust.phone, cust.default_city],
          }));
        },
      });
    }
    if (canAgents) {
      layers.push({
        value: "agents",
        label: zh ? "代理" : "Agents",
        icon: <Handshake className="h-4 w-4" aria-hidden="true" />,
        search: async (q, signal) => {
          const data = await fetchAdminSearch(q, lang, signal);
          if (!data) return [];
          return data.agents.map((ag) => ({
            value: String(ag.id),
            label: ag.display_name,
            description: `${ag.agent_code} · L${ag.level}`,
            keywords: [ag.agent_code, ag.email, ag.phone],
          }));
        },
      });
    }
    return layers;
  }, [canOrders, canProducts, canSkus, canCustomers, canAgents, lang, zh]);

  useEffect(() => {
    if (admin && pathname === "/" && !isRouteAllowed && firstPermittedPath) {
      void navigate({ to: firstPermittedPath, replace: true });
    }
  }, [admin, firstPermittedPath, isRouteAllowed, navigate, pathname]);

  if (!token || session.data === null)
    return (
      <Login
        agent={false}
        onLogin={(value) => {
          sessionStorage.setItem(adminTokenKey, value);
          setToken(value);
        }}
      />
    );

  if (session.isPending || session.isError) {
    return (
      <main className="mx-auto max-w-2xl p-8">
        {session.isError ? (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-900"
          >
            <span>{session.error.message}</span>
            <Button variant="secondary" size="sm" onClick={() => void session.refetch()}>
              {zh ? "重试" : "Retry"}
            </Button>
          </div>
        ) : (
          <div className="rounded-xl border border-stone-200 bg-white p-6">
            <TableSkeleton rows={4} columns={4} />
          </div>
        )}
      </main>
    );
  }

  return (
    <AdminLangContext.Provider value={{ lang, setLang }}>
      <AdminSessionContext.Provider
        value={{
          admin,
          can: (perm) => checkPermission(admin, perm),
          canAny: (perms) => checkAnyPermission(admin, perms),
        }}
      >
        <AdminSearchTargetContext.Provider
          value={{
            target: searchTarget,
            clearTarget: () => setSearchTarget(null),
          }}
        >
          <div className="flex min-h-screen flex-col lg:flex-row">
            <aside className="kc-no-scrollbar flex w-full flex-col justify-between bg-[#0f2140] px-4 py-3 text-white lg:sticky lg:top-0 lg:h-dvh lg:w-64 lg:shrink-0 lg:overflow-x-hidden lg:overflow-y-auto lg:p-5">
              <div>
                <div className="flex items-center justify-between gap-3 lg:border-b lg:border-white/10 lg:pb-4">
                  <img
                    src="/brand/cigar-wharf-logo.png"
                    alt="CIGAR WHARF · 雪茄码头"
                    className="h-12 w-auto"
                  />
                  <button
                    type="button"
                    className="flex min-h-10 cursor-pointer items-center gap-2 rounded-lg px-3 text-sm hover:bg-white/10 lg:hidden"
                    aria-expanded={menuOpen}
                    aria-controls="admin-nav"
                    onClick={() => setMenuOpen((open) => !open)}
                  >
                    {menuOpen ? <X size={16} aria-hidden /> : <Menu size={16} aria-hidden />}
                    {zh ? "菜单" : "Menu"}
                  </button>
                </div>

                <nav
                  id="admin-nav"
                  aria-label={zh ? "管理后台导航" : "Admin navigation"}
                  data-open={menuOpen}
                  className={`admin-mobile-menu mt-4 space-y-5 lg:mt-5 lg:block ${menuOpen ? "block" : "hidden"}`}
                >
                  {visibleNavGroups.map((group) => (
                    <div key={group.id}>
                      <p className="mb-1.5 px-3 text-xs font-semibold tracking-wider text-slate-400">
                        {group.heading}
                      </p>
                      <div className="grid grid-cols-2 gap-1 sm:grid-cols-3 lg:grid-cols-1">
                        {group.items.map((item) => {
                          const Icon = item.icon;
                          const active =
                            item.to === "/" ? pathname === "/" : pathname.startsWith(item.to);
                          return (
                            <Link
                              key={item.to}
                              to={item.to}
                              onClick={() => setMenuOpen(false)}
                              aria-current={active ? "page" : undefined}
                              className={`flex min-h-10 items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition ${
                                active
                                  ? "bg-[#dcba83] font-semibold text-[#0f2140] shadow-xs"
                                  : "text-slate-200 hover:bg-white/10 hover:text-white"
                              }`}
                            >
                              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                              <span className="truncate">{item.label}</span>
                            </Link>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </nav>
              </div>

              <div
                data-open={menuOpen}
                className={`admin-mobile-menu mt-5 space-y-3 border-t border-white/10 pt-4 text-xs lg:mt-6 lg:block ${menuOpen ? "block" : "hidden"}`}
              >
                <a
                  href={`${STOREFRONT_BASE_URL}/${lang}`}
                  target="_blank"
                  rel="noreferrer"
                  className="flex min-h-10 items-center justify-between rounded-lg border border-[#dcba83]/45 bg-[#19263f] px-3.5 py-2 text-xs font-semibold text-[#dcba83] transition hover:bg-[#dcba83] hover:text-[#0f2140]"
                >
                  <span>{copy.viewStorefront}</span>
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              </div>
            </aside>

            <div className="min-w-0 flex-1 overflow-x-clip">
              <header className="sticky top-0 z-30 flex flex-wrap items-center justify-between gap-3 border-b border-[#e2ddd2] bg-white/95 px-5 py-3 text-sm backdrop-blur-xs sm:px-8">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                  {admin ? (
                    <>
                      <span className="text-sm font-semibold text-[#0f2140]">
                        {admin.display_name}
                      </span>
                      <span className="rounded-full border border-[#e2ddd2] bg-[#f7f4ee] px-2.5 py-0.5 text-xs font-medium text-[#6a4c28]">
                        {admin.role_name || admin.role_code}
                      </span>
                    </>
                  ) : null}
                </div>

                {searchLayers.length > 0 ? (
                  <div
                    ref={searchWrapRef}
                    className="order-3 w-full md:order-2 md:max-w-md md:flex-1"
                  >
                    <GlassSearch
                      layers={searchLayers}
                      label={zh ? "全局检索工作台" : "Search admin workspace"}
                      placeholder={
                        zh
                          ? "检索订单、SKU、商品或代理… (⌘K)"
                          : "Search orders, SKUs, products, agents… (⌘K)"
                      }
                      material="tinted"
                      tempo="quick"
                      layersAfter={900}
                      empty={
                        <p className="px-4 py-4 text-center text-xs text-slate-500">
                          {zh ? "暂无匹配后台记录" : "No matching admin records"}
                        </p>
                      }
                      className="admin-global-search w-full [&_[data-glass-host]]:border [&_[data-glass-host]]:border-[#dfd8ca] [&_[data-glass-host]]:bg-[#f6f4ef] [&_[data-glass-host]]:text-[#0f2140]"
                      onAction={(item, layer) => {
                        const routeByLayer: Record<string, string> = {
                          orders: "/orders",
                          products: "/catalog",
                          skus: "/catalog",
                          customers: "/customers",
                          agents: "/agents",
                        };
                        const typedLayer = layer.value as AdminSearchTarget["layer"];
                        setSearchTarget({
                          layer: typedLayer,
                          value: item.value,
                          label: item.label,
                          nonce: Date.now(),
                        });
                        const targetRoute = routeByLayer[layer.value] ?? "/";
                        void navigate({ to: targetRoute });
                        toast.info(zh ? `已定位：${item.label}` : `Opened: ${item.label}`, {
                          description: `${layer.label}${item.description ? ` · ${item.description}` : ""}`,
                        });
                      }}
                    />
                  </div>
                ) : null}

                <div className="order-2 flex items-center gap-2.5 md:order-3">
                  <GlassTabs
                    aria-label={zh ? "界面语言" : "Interface language"}
                    size="sm"
                    value={lang}
                    onValueChange={setLang}
                    highlightClassName="bg-white shadow-xs ring-1 ring-[#dcba83]/85"
                    className="bg-[#eee9dd]"
                    options={[
                      { value: "zh", label: "中文" },
                      { value: "en", label: "EN" },
                    ]}
                  />
                  <Link
                    to="/partner"
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[#e2ddd2] bg-[#faf8f4] px-3 text-xs font-semibold text-[#0f2140] transition hover:border-[#0f2140]/40 hover:bg-[#f2eee4]"
                  >
                    <Handshake className="h-3.5 w-3.5 text-[#7c6131]" aria-hidden="true" />
                    <span>{zh ? "代理入口" : "Partner"}</span>
                  </Link>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      sessionStorage.removeItem(adminTokenKey);
                      queryClient.clear();
                      setToken("");
                    }}
                  >
                    <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{zh ? "退出" : "Sign out"}</span>
                  </Button>
                </div>
              </header>
              <main className="kc-page-outlet mx-auto max-w-screen-2xl overflow-x-clip p-5 sm:p-8">
                {isRouteAllowed ? (
                  children
                ) : (
                  <section className="mx-auto max-w-lg rounded-2xl border border-stone-200 bg-white p-7 text-center shadow-xs">
                    <h1 className="text-lg font-semibold text-[#0f2140]">
                      {zh ? "无权访问此模块" : "Access restricted"}
                    </h1>
                    <p className="mt-2 text-sm text-slate-600">
                      {zh
                        ? `当前角色「${admin?.role_name || admin?.role_code || ""}」未授予此页面权限。如需开通，请联系超级管理员。`
                        : "Your assigned role does not include access to this workspace."}
                    </p>
                    {firstPermittedPath ? (
                      <Link
                        to={firstPermittedPath}
                        className="ops-button mt-5 inline-flex items-center justify-center"
                      >
                        {zh ? "返回可用工作台" : "Go to permitted module"}
                      </Link>
                    ) : null}
                  </section>
                )}
              </main>
            </div>
          </div>
          <GlassToaster
            side="top"
            align="end"
            title={zh ? "后台通知" : "Admin"}
            labels={zh ? { less: "收起", clear: "清空" } : { less: "Show less", clear: "Clear" }}
          />
        </AdminSearchTargetContext.Provider>
      </AdminSessionContext.Provider>
    </AdminLangContext.Provider>
  );
}
