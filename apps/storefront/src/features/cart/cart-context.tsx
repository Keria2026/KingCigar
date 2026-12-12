"use client";

import { toast } from "@repo/liquid-glass";
import { useQuery } from "@tanstack/react-query";
import {
  createContext,
  type ReactElement,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useTransition,
} from "react";
import { getDictionary, type StoreLocale } from "../../i18n/config";
import { type CartQuoteDTO, getStoreApiClient } from "../../lib/api";
import type { StoreCurrency } from "../../lib/currency";
import { additionalBundles, type CartQuantity, MAX_CART_LINES, orderLines } from "./cart-stock";

interface LocalCartItem extends CartQuantity {
  productSlug: string;
  title: string;
  packagingLabel: string;
  imageKey: string;
  sticksCount: number;
  availableStock: number;
}

interface CartContextValue {
  hydrated: boolean;
  locale: StoreLocale;
  currency: StoreCurrency;
  changingCurrency: boolean;
  selectCurrency: (code: StoreCurrency) => void;
  items: LocalCartItem[];
  totalUnits: number;
  isDrawerOpen: boolean;
  openDrawer: () => void;
  closeDrawer: () => void;
  addItem: (item: LocalCartItem) => void;
  remainingQuantity: (skuId: number, bundleQty: number, stock: number) => number;
  updateItemQuantity: (skuId: number, bundleQty: number, quantity: number) => void;
  removeItem: (skuId: number, bundleQty: number) => void;
  clearCart: () => void;
  quote: CartQuoteDTO | null;
  quoteFailed: boolean;
  wishlistSlugs: string[];
  isWishlisted: (slug: string) => boolean;
  toggleWishlist: (slug: string) => void;
}

import { changeCurrency } from "./change-currency";

const CART_NOTICE = "cart-added";
const WISHLIST_NOTICE = "wishlist-updated";
const CART_STORAGE_KEY = "king_cigar_cart_v1";
const WISHLIST_STORAGE_KEY = "king_cigar_wishlist_v1";

const CartContext = createContext<CartContextValue | null>(null);

function readStoredArray<T>(key: string, isEntry: (value: unknown) => value is T): T[] {
  try {
    const raw = localStorage.getItem(key);
    const values: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(values) ? values.filter(isEntry) : [];
  } catch {
    return [];
  }
}

function isCartItem(value: unknown): value is LocalCartItem {
  if (!value || typeof value !== "object") return false;
  const item = value as Partial<LocalCartItem>;
  return (
    typeof item.skuId === "number" &&
    Number.isSafeInteger(item.skuId) &&
    item.skuId > 0 &&
    typeof item.bundleQty === "number" &&
    Number.isInteger(item.bundleQty) &&
    item.bundleQty >= 1 &&
    item.bundleQty <= 5 &&
    typeof item.quantity === "number" &&
    Number.isSafeInteger(item.quantity) &&
    item.quantity > 0 &&
    typeof item.productSlug === "string" &&
    typeof item.title === "string" &&
    typeof item.imageKey === "string" &&
    typeof item.packagingLabel === "string" &&
    typeof item.sticksCount === "number" &&
    typeof item.availableStock === "number" &&
    Number.isSafeInteger(item.availableStock) &&
    item.availableStock >= 0
  );
}

/** Provides cart items, live backend quote synchronization, and wishlist persistence. */
export function CartProvider({
  locale,
  currency,
  children,
}: {
  locale: StoreLocale;
  currency: StoreCurrency;
  children: ReactNode;
}): ReactElement {
  const [changingCurrency, startCurrencyChange] = useTransition();
  const selectCurrency = useCallback(
    (code: StoreCurrency) => {
      if (changingCurrency || currency === code) return;
      startCurrencyChange(async () => {
        try {
          await changeCurrency(code);
        } catch {
          toast.error(getDictionary(locale).cart.quoteFailed);
        }
      });
    },
    [changingCurrency, currency, locale],
  );
  const [items, setItems] = useState<LocalCartItem[]>([]);
  const [wishlistSlugs, setWishlistSlugs] = useState<string[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [isDrawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    setItems(
      readStoredArray(CART_STORAGE_KEY, isCartItem).map((item) => ({
        ...item,
        quantity: Math.min(50, item.quantity),
      })),
    );
    setWishlistSlugs(
      readStoredArray(WISHLIST_STORAGE_KEY, (entry): entry is string => typeof entry === "string"),
    );
    setHydrated(true);
  }, []);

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

  const addItem = useCallback(
    (incoming: LocalCartItem) => {
      setItems((prev) => {
        const idx = prev.findIndex(
          (entry) => entry.skuId === incoming.skuId && entry.bundleQty === incoming.bundleQty,
        );
        const quantity = Math.min(
          incoming.quantity,
          additionalBundles(prev, incoming.skuId, incoming.bundleQty, incoming.availableStock),
        );
        if (quantity <= 0) return prev;
        if (idx === -1) return [...prev, { ...incoming, quantity }];
        return prev.map((entry, entryIndex) =>
          entryIndex === idx ? { ...incoming, quantity: entry.quantity + quantity } : entry,
        );
      });
      toast.success(
        locale === "zh"
          ? "已加入购物袋"
          : locale === "ja"
            ? "バッグに追加しました"
            : locale === "ko"
              ? "장바구니에 담았습니다"
              : "Added to bag",
        {
          id: CART_NOTICE,
          duration: 3500,
          description: incoming.title,
          action: {
            label:
              locale === "zh"
                ? "查看购物袋"
                : locale === "ja"
                  ? "バッグを見る"
                  : locale === "ko"
                    ? "장바구니 보기"
                    : "View bag",
            onAction: () => setDrawerOpen(true),
          },
        },
      );
    },
    [locale],
  );

  const updateItemQuantity = useCallback((skuId: number, bundleQty: number, quantity: number) => {
    setItems((prev) => {
      if (quantity <= 0) {
        return prev.filter((entry) => !(entry.skuId === skuId && entry.bundleQty === bundleQty));
      }
      return prev.map((entry) => {
        if (entry.skuId !== skuId || entry.bundleQty !== bundleQty) return entry;
        const max =
          entry.quantity + additionalBundles(prev, skuId, bundleQty, entry.availableStock);
        return { ...entry, quantity: Math.min(quantity, max) };
      });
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
            : locale === "ja"
              ? "お気に入りから削除しました"
              : locale === "ko"
                ? "위시리스트에서 삭제했습니다"
                : "Removed from wishlist"
          : locale === "zh"
            ? "已收藏到心愿单"
            : locale === "ja"
              ? "お気に入りに保存しました"
              : locale === "ko"
                ? "위시리스트에 저장했습니다"
                : "Saved to wishlist",
        { id: WISHLIST_NOTICE, duration: 2200 },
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
    enabled: hydrated && items.length > 0 && items.length <= MAX_CART_LINES,
    queryFn: async () => {
      const client = getStoreApiClient();
      const res = await client.POST("/v1/cart/quote", {
        body: {
          locale,
          currency,
          discount_code: "",
          items: orderLines(items),
        },
      });
      return res.data ?? null;
    },
  });

  const value = useMemo<CartContextValue>(
    () => ({
      locale,
      currency,
      changingCurrency,
      hydrated,
      selectCurrency,
      items,
      totalUnits,
      isDrawerOpen,
      openDrawer: () => {
        toast.dismiss(CART_NOTICE);
        toast.dismiss(WISHLIST_NOTICE);
        setDrawerOpen(true);
      },
      closeDrawer: () => setDrawerOpen(false),
      addItem,
      remainingQuantity: (skuId, bundleQty, stock) =>
        additionalBundles(items, skuId, bundleQty, stock),
      updateItemQuantity,
      removeItem,
      clearCart,
      quote:
        changingCurrency || items.length === 0 || !quoteQuery.isSuccess || quoteQuery.isFetching
          ? null
          : quoteQuery.data,
      quoteFailed: quoteQuery.isError || (quoteQuery.isSuccess && !quoteQuery.data),
      wishlistSlugs,
      isWishlisted,
      toggleWishlist,
    }),
    [
      locale,
      currency,
      changingCurrency,
      hydrated,
      selectCurrency,
      items,
      totalUnits,
      isDrawerOpen,
      addItem,
      updateItemQuantity,
      removeItem,
      clearCart,
      quoteQuery.data,
      quoteQuery.isFetching,
      quoteQuery.isError,
      quoteQuery.isSuccess,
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
