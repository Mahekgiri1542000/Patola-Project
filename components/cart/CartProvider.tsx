"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { usePrefs } from "@/components/prefs/PrefsProvider";

export type CartItem = {
  productId: string;
  slug: string;
  name: string;
  price: number;
  image?: string;
  quantity: number;
  maxStock: number;
};

type CartCtx = {
  items: CartItem[];
  count: number;
  subtotal: number;
  ready: boolean;
  add: (item: Omit<CartItem, "quantity">, qty?: number) => void;
  setQty: (productId: string, qty: number) => void;
  remove: (productId: string) => void;
  clear: () => void;
  /** The slide-out bag */
  drawerOpen: boolean;
  setDrawerOpen: (open: boolean) => void;
};

const Ctx = createContext<CartCtx | null>(null);
const KEY = "gp_cart_v1";

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [ready, setReady] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) setItems(JSON.parse(raw));
    } catch {}
    setReady(true);
  }, []);

  useEffect(() => {
    if (ready) localStorage.setItem(KEY, JSON.stringify(items));
  }, [items, ready]);

  // Names were saved in whatever language the visitor had when adding; refresh them when the language changes.
  const { lang } = usePrefs();
  const idList = items.map((i) => i.productId).sort().join(",");
  useEffect(() => {
    if (!ready || !idList) return;
    let live = true;
    fetch(`/api/cart/names?ids=${encodeURIComponent(idList)}`)
      .then((r) => (r.ok ? r.json() : {}))
      .then((names: Record<string, string>) => {
        if (!live) return;
        setItems((prev) => (prev.some((i) => names[i.productId] && names[i.productId] !== i.name) ? prev.map((i) => ({ ...i, name: names[i.productId] ?? i.name })) : prev));
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [lang, idList, ready]);

  const add = useCallback((item: Omit<CartItem, "quantity">, qty = 1) => {
    setItems((prev) => {
      const found = prev.find((i) => i.productId === item.productId);
      if (found) {
        return prev.map((i) =>
          i.productId === item.productId ? { ...i, quantity: Math.min(i.quantity + qty, item.maxStock, 10) } : i,
        );
      }
      return [...prev, { ...item, quantity: Math.min(qty, item.maxStock, 10) }];
    });
  }, []);

  const setQty = useCallback((productId: string, qty: number) => {
    setItems((prev) =>
      prev.map((i) => (i.productId === productId ? { ...i, quantity: Math.max(1, Math.min(qty, i.maxStock, 10)) } : i)),
    );
  }, []);

  const remove = useCallback((productId: string) => setItems((p) => p.filter((i) => i.productId !== productId)), []);
  const clear = useCallback(() => setItems([]), []);

  const value = useMemo(
    () => ({
      items,
      ready,
      count: items.reduce((s, i) => s + i.quantity, 0),
      subtotal: items.reduce((s, i) => s + i.quantity * i.price, 0),
      add,
      setQty,
      remove,
      clear,
      drawerOpen,
      setDrawerOpen,
    }),
    [items, ready, add, setQty, remove, clear, drawerOpen],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useCart() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useCart must be used inside CartProvider");
  return c;
}
