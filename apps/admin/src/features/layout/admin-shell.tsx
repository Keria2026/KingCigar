import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useRouterState } from "@tanstack/react-router";
import {
  Boxes,
  ClipboardList,
  CreditCard,
  ExternalLink,
  Folder,
  Handshake,
  History,
  LayoutDashboard,
  Menu,
  Package,
  Store,
  Tags,
  Users,
  Warehouse,
  X,
} from "lucide-react";
import { createContext, type ReactElement, type ReactNode, useContext, useState } from "react";
import { adminApiClient, STOREFRONT_BASE_URL } from "../../lib/api";
import { ADMIN_LABELS, type AdminLang } from "../../lib/i18n";

import { Login } from "../access/login";
import { adminTokenKey } from "../access/session";

const AdminLangContext = createContext<{
  lang: AdminLang;
  setLang: (next: AdminLang) => void;
}>({
  lang: "zh",
  setLang: () => undefined,
});

/** Exposes active admin UI language (zh default or en). */
export function useAdminLang() {
  return useContext(AdminLangContext);
}

/** Persistent dark-navy luxury admin sidebar & header shell isolated from storefront styles. */
export function AdminShell({ children }: { children: ReactNode }): ReactElement {
  const queryClient = useQueryClient();
  const [token, setToken] = useState(() => sessionStorage.getItem(adminTokenKey) ?? "");
  const [lang, setLang] = useState<AdminLang>("zh");
  const [menuOpen, setMenuOpen] = useState(false);
  const copy = ADMIN_LABELS[lang];
  const pathname = useRouterState({ select: (state) => state.location.pathname });

  const session = useQuery({
    queryKey: ["admin-session", token],
    enabled: Boolean(token),
    retry: false,
    queryFn: async () => {
      const result = await adminApiClient.GET("/v1/admin/me", {
        params: { header: { Authorization: `Bearer ${token}` } },
      });
      if (result.response.status === 401 || result.response.status === 403) return null;
      if (!result.data)
        throw new Error(lang === "zh" ? "管理后台连接失败" : "Unable to connect to admin");
      return result.data;
    },
  });

  const navItems = [
    { to: "/", label: copy.nav.overview, icon: LayoutDashboard },
    { to: "/orders", label: copy.nav.orders, icon: ClipboardList },
    { to: "/catalog", label: lang === "zh" ? "商品" : "Products", icon: Boxes },
    { to: "/skus", label: copy.nav.skus, icon: Package },
    { to: "/collections", label: lang === "zh" ? "商品系列" : "Collections", icon: Folder },
    { to: "/inventory", label: lang === "zh" ? "库存作业" : "Inventory", icon: Warehouse },
    { to: "/customers", label: lang === "zh" ? "客户" : "Customers", icon: Users },
    { to: "/marketing", label: lang === "zh" ? "营销与折扣" : "Marketing", icon: Tags },
    { to: "/storefront", label: lang === "zh" ? "店铺与渠道" : "Store & channels", icon: Store },
    { to: "/payments", label: copy.nav.payments, icon: CreditCard },
    { to: "/agents", label: lang === "zh" ? "代理与佣金" : "Partners", icon: Handshake },
    { to: "/audit", label: copy.nav.audit, icon: History },
  ] as const;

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
      <main className="mx-auto max-w-lg p-8">
        {session.isError ? (
          <p role="alert">
            {session.error.message}{" "}
            <button type="button" className="underline" onClick={() => void session.refetch()}>
              {lang === "zh" ? "重试" : "Retry"}
            </button>
          </p>
        ) : (
          <p role="status">{lang === "zh" ? "正在验证管理员会话…" : "Checking admin session…"}</p>
        )}
      </main>
    );
  }

  return (
    <AdminLangContext.Provider value={{ lang, setLang }}>
      <div className="flex min-h-screen flex-col lg:flex-row">
        <aside className="flex w-full flex-col justify-between bg-[#0f2140] px-5 py-3 text-white lg:sticky lg:p-5 lg:top-0 lg:h-dvh lg:w-60 lg:shrink-0 lg:overflow-y-auto">
          <div>
            <div className="flex items-center justify-between gap-3 lg:border-b lg:border-white/10 lg:pb-5">
              <img
                src="/brand/king-cigar-emblem.svg"
                alt="KingCigar Genève"
                className="h-11 w-auto"
              />
              <button
                type="button"
                className="flex min-h-10 items-center gap-2 rounded px-3 text-sm hover:bg-white/10 lg:hidden"
                aria-expanded={menuOpen}
                aria-controls="admin-nav"
                onClick={() => setMenuOpen((open) => !open)}
              >
                {menuOpen ? <X size={16} aria-hidden /> : <Menu size={16} aria-hidden />}
                {lang === "zh" ? "菜单" : "Menu"}
              </button>
            </div>

            <nav
              id="admin-nav"
              aria-label={lang === "zh" ? "管理后台导航" : "Admin navigation"}
              data-open={menuOpen}
              className={`admin-mobile-menu mt-4 grid-cols-2 gap-1 sm:grid-cols-3 lg:mt-5 lg:grid lg:grid-cols-1 ${menuOpen ? "grid" : "hidden"}`}
            >
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = item.to === "/" ? pathname === "/" : pathname.startsWith(item.to);
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    onClick={() => setMenuOpen(false)}
                    aria-current={active ? "page" : undefined}
                    className={`flex items-center gap-2.5 rounded px-3 py-2.5 text-xs font-semibold transition ${
                      active
                        ? "bg-[#dcba83] text-[#0f2140]"
                        : "text-slate-200 hover:bg-white/10 hover:text-white"
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>

          <div
            data-open={menuOpen}
            className={`admin-mobile-menu mt-5 space-y-3 border-t border-white/10 pt-4 text-xs lg:mt-6 lg:block ${menuOpen ? "block" : "hidden"}`}
          >
            <a
              href={`${STOREFRONT_BASE_URL}/zh`}
              target="_blank"
              rel="noreferrer"
              className="flex items-center justify-between rounded border border-[#dcba83]/40 bg-[#19263f] px-3 py-2 font-semibold text-[#dcba83] hover:bg-[#dcba83] hover:text-[#0f2140]"
            >
              <span>{copy.viewStorefront}</span>
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>

            <fieldset className="flex gap-1">
              <legend className="sr-only">{lang === "zh" ? "界面语言" : "Language"}</legend>
              <button
                type="button"
                aria-pressed={lang === "zh"}
                onClick={() => setLang("zh")}
                className={`rounded px-2 py-0.5 text-[11px] font-bold ${
                  lang === "zh" ? "bg-[#dcba83] text-[#0f2140]" : "text-slate-300"
                }`}
              >
                中文
              </button>
              <button
                type="button"
                aria-pressed={lang === "en"}
                onClick={() => setLang("en")}
                className={`rounded px-2 py-0.5 text-[11px] font-bold ${
                  lang === "en" ? "bg-[#dcba83] text-[#0f2140]" : "text-slate-300"
                }`}
              >
                English
              </button>
            </fieldset>
          </div>
        </aside>

        <div className="min-w-0 flex-1">
          <header className="flex flex-wrap items-center justify-end gap-4 border-b border-stone-200 bg-white px-5 py-3 text-sm sm:px-8">
            <Link to="/partner">{lang === "zh" ? "代理入口" : "Partner portal"}</Link>
            <button
              type="button"
              onClick={() => {
                sessionStorage.removeItem(adminTokenKey);
                queryClient.clear();
                setToken("");
              }}
            >
              {lang === "zh" ? "退出登录" : "Sign out"}
            </button>
          </header>
          <main key={pathname} className="admin-view mx-auto max-w-screen-2xl p-5 sm:p-8">
            {children}
          </main>
        </div>
      </div>
    </AdminLangContext.Provider>
  );
}
