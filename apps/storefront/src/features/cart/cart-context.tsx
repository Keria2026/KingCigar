"use client";

import { toast } from "@repo/liquid-glass";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import {
  createContext,
  type ReactElement,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import type { StoreLocale } from "../../i18n/config";
import { type CartQuoteDTO, type CurrencyDTO, getStoreApiClient } from "../../lib/api";
import { CURRENCY_COOKIE_NAME } from "../../lib/currency";

export interface LocalCartItem {
  skuId: number;
  bundleQty: number;
  quantity: number;
  productSlug: string;
  title: string;
  packagingLabel: string;
  imageKey: string;
  sticksCount: number;
}

interface CartContextValue {
  locale: StoreLocale;
  currency: string;
  currencies: CurrencyDTO[];
  setCurrency: (nextCode: string) => void;
  items: LocalCartItem[];
  totalUnits: number;
  isDrawerOpen: boolean;
  openDrawer: () => void;
  closeDrawer: () => void;
  addItem: (item: LocalCartItem) => void;
  updateItemQuantity: (skuId: number, bundleQty: number, quantity: number) => void;
  removeItem: (skuId: number, bundleQty: number) => void;
  clearCart: () => void;
  quote: CartQuoteDTO | null;
  isQuoting: boolean;
  wishlistSlugs: string[];
  isWishlisted: (slug: string) => boolean;
  toggleWishlist: (slug: string) => void;
}

const CART_STORAGE_KEY = "king_cigar_cart_v1";
const WISHLIST_STORAGE_KEY = "king_cigar_wishlist_v1";

const CartContext = createContext<CartContextValue | null>(null);

function readStoredJson<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") {
    return fallback;
  }
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) {
      return fallback;
    }
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

/** Provides cart items, live backend quote synchronization, wishlist, and multi-currency persistence. */
export function CartProvider({
  locale,
  initialCurrency,
  currencies,
  children,
}: {
  locale: StoreLocale;
  initialCurrency: string;
  currencies: CurrencyDTO[];
  children: ReactNode;
}): ReactElement {
  const router = useRouter();
  const [currency, setCurrencyState] = useState(initialCurrency);
  const [items, setItems] = useState<LocalCartItem[]>([]);
  const [wishlistSlugs, setWishlistSlugs] = useState<string[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [isDrawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    setItems(readStoredJson<LocalCartItem[]>(CART_STORAGE_KEY, []));
    setWishlistSlugs(readStoredJson<string[]>(WISHLIST_STORAGE_KEY, []));
    setHydrated(true);
  }, []);

  useEffect(() => {
    setCurrencyState(initialCurrency);
  }, [initialCurrency]);

  useEffect(() => {
    if (!hydrated || typeof window === "undefined") {
      return;
    }
    try {
      window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
    } catch {
      // Ignore storage quota errors in restricted browsing modes.
    }
  }, [items, hydrated]);

  useEffect(() => {
    if (!hydrated || typeof window === "undefined") {
      return;
    }
    try {
      window.localStorage.setItem(WISHLIST_STORAGE_KEY, JSON.stringify(wishlistSlugs));
    } catch {
      // Ignore storage quota errors.
    }
  }, [wishlistSlugs, hydrated]);

  const setCurrency = useCallback(
    (nextCode: string) => {
      const normalized = nextCode.trim().toUpperCase();
      setCurrencyState(normalized);
      if (typeof document !== "undefined") {
        // biome-ignore lint/suspicious/noDocumentCookie: Stores display currency preference matching SSR cookie.
        document.cookie = `${CURRENCY_COOKIE_NAME}=${encodeURIComponent(normalized)}; Path=/; Max-Age=31536000; SameSite=Lax`;
      }
      router.refresh();
    },
    [router],
  );

  const addItem = useCallback(
    (incoming: LocalCartItem) => {
      setItems((prev) => {
        const idx = prev.findIndex(
          (entry) => entry.skuId === incoming.skuId && entry.bundleQty === incoming.bundleQty,
        );
        if (idx === -1) {
          return [...prev, incoming];
        }
        return prev.map((entry, entryIndex) =>
          entryIndex === idx ? { ...entry, quantity: entry.quantity + incoming.quantity } : entry,
        );
      });
      toast.success(locale === "zh" ? "已加入购物袋" : "Added to bag", {
        description: `${incoming.title} · ${incoming.packagingLabel}`,
        action: {
          label: locale === "zh" ? "查看购物袋" : "View bag",
          onAction: () => setDrawerOpen(true),
        },
      });
    },
    [locale],
  );

  const updateItemQuantity = useCallback((skuId: number, bundleQty: number, quantity: number) => {
    setItems((prev) => {
      if (quantity <= 0) {
        return prev.filter((entry) => !(entry.skuId === skuId && entry.bundleQty === bundleQty));
      }
      return prev.map((entry) =>
        entry.skuId === skuId && entry.bundleQty === bundleQty ? { ...entry, quantity } : entry,
      );
    });
  }, []);

  const removeItem = useCallback((skuId: number, bundleQty: number) => {
    setItems((prev) =>
      prev.filter((entry) => !(entry.skuId === skuId && entry.bundleQty === bundleQty)),
    );
  }, []);

  const clearCart = useCallback(() => {
    setItems([]);
  }, []);

  const toggleWishlist = useCallback(
    (slug: string) => {
      const removing = wishlistSlugs.includes(slug);
      setWishlistSlugs((prev) =>
        prev.includes(slug) ? prev.filter((item) => item !== slug) : [...prev, slug],
      );
      toast.success(
        removing
          ? locale === "zh"
            ? "已从心愿单移除"
            : "Removed from wishlist"
          : locale === "zh"
            ? "已收藏到心愿单"
            : "Saved to wishlist",
      );
    },
    [locale, wishlistSlugs],
  );

  const isWishlisted = useCallback((slug: string) => wishlistSlugs.includes(slug), [wishlistSlugs]);

  const totalUnits = useMemo(
    () => items.reduce((sum, item) => sum + item.bundleQty * item.quantity, 0),
    [items],
  );

  const quoteQuery = useQuery<CartQuoteDTO | null>({
    queryKey: ["cart-quote", locale, currency, items],
    enabled: hydrated && items.length > 0,
    queryFn: async () => {
      const client = getStoreApiClient();
      const res = await client.POST("/v1/cart/quote", {
        body: {
          locale,
          currency,
          discount_code: "",
          items: items.map((item) => ({
            sku_id: item.skuId,
            bundle_qty: item.bundleQty,
            quantity: item.quantity,
          })),
        },
      });
      return res.data ?? null;
    },
  });

  const value = useMemo<CartContextValue>(
    () => ({
      locale,
      currency,
      currencies,
      setCurrency,
      items,
      totalUnits,
      isDrawerOpen,
      openDrawer: () => setDrawerOpen(true),
      closeDrawer: () => setDrawerOpen(false),
      addItem,
      updateItemQuantity,
      removeItem,
      clearCart,
      quote: items.length === 0 ? null : (quoteQuery.data ?? null),
      isQuoting: quoteQuery.isFetching,
      wishlistSlugs,
      isWishlisted,
      toggleWishlist,
    }),
    [
      locale,
      currency,
      currencies,
      setCurrency,
      items,
      totalUnits,
      isDrawerOpen,
      addItem,
      updateItemQuantity,
      removeItem,
      clearCart,
      quoteQuery.data,
      quoteQuery.isFetching,
      wishlistSlugs,
      isWishlisted,
      toggleWishlist,
    ],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

/** Accesses cart items, live quote, wishlist, and currency controls. */
export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) {
    throw new Error("useCart must be used within CartProvider");
  }
  return ctx;
}
