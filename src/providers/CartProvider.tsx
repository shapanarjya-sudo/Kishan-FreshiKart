import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { api } from '@/lib/api';
import type { CartLine, Product } from '@/lib/types';
import { priceForGrams } from '@/lib/weight';
import { useAuth } from './AuthProvider';
import { useProducts } from './ProductsProvider';

export interface CartDetail extends CartLine {
  product: Product;
  price: number;
}

interface CartState {
  lines: CartLine[];
  details: CartDetail[];
  count: number;
  totalGrams: number;
  totalAmount: number;
  lastAddedId: string | null;
  barHidden: boolean;
  setBarHidden: (hidden: boolean) => void;
  has: (productId: string) => boolean;
  set: (productId: string, grams: number, silent?: boolean) => void;
  remove: (productId: string) => void;
  clear: () => void;
}

const STORAGE_KEY = 'freshikart_cart_v1';
const CartContext = createContext<CartState | null>(null);

function readStored(): CartLine[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (l): l is CartLine => !!l && typeof l.product_id === 'string' && typeof l.grams === 'number' && l.grams > 0,
    );
  } catch {
    return [];
  }
}

export function CartProvider({ children }: { children: ReactNode }) {
  const { ready, signedIn, profile } = useAuth();
  const { byId, loading } = useProducts();
  const [lines, setLines] = useState<CartLine[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [lastAddedId, setLastAddedId] = useState<string | null>(null);
  const [barHidden, setBarHidden] = useState(false);
  const syncedFor = useRef<string | null>(null);
  const wasSignedIn = useRef(false);

  useEffect(() => {
    setLines(readStored());
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(lines));
    } catch {
      /* storage unavailable */
    }
  }, [lines, hydrated]);

  // Merge the guest cart into the saved cart once per login.
  useEffect(() => {
    if (!hydrated || !ready || !signedIn || !profile) return;
    if (syncedFor.current === profile.id) return;
    syncedFor.current = profile.id;
    void (async () => {
      try {
        const saved = await api<{ items: CartLine[] }>('/api/cart');
        setLines((guest) => {
          const merged = new Map<string, number>(saved.items.map((l) => [l.product_id, l.grams]));
          for (const l of guest) merged.set(l.product_id, l.grams);
          return [...merged].map(([product_id, grams]) => ({ product_id, grams }));
        });
      } catch {
        syncedFor.current = null;
      }
    })();
  }, [hydrated, ready, signedIn, profile]);

  // Clear the local cart when the person logs out.
  useEffect(() => {
    if (!ready) return;
    if (wasSignedIn.current && !signedIn) {
      setLines([]);
      syncedFor.current = null;
    }
    wasSignedIn.current = signedIn;
  }, [ready, signedIn]);

  // Push changes to the saved cart (debounced) after the first merge.
  useEffect(() => {
    if (!hydrated || !signedIn || !profile || syncedFor.current !== profile.id) return;
    const timer = window.setTimeout(() => {
      void api('/api/cart', { method: 'PUT', body: { items: lines } }).catch(() => undefined);
    }, 700);
    return () => window.clearTimeout(timer);
  }, [lines, hydrated, signedIn, profile]);

  const details = useMemo<CartDetail[]>(
    () =>
      lines.flatMap((l) => {
        const product = byId.get(l.product_id);
        if (!product) return [];
        return [{ ...l, product, price: priceForGrams(l.grams, product.base_grams, product.base_price) }];
      }),
    [lines, byId],
  );

  const set = useCallback((productId: string, grams: number, silent = false) => {
    setLines((current) => {
      const exists = current.some((l) => l.product_id === productId);
      return exists
        ? current.map((l) => (l.product_id === productId ? { ...l, grams } : l))
        : [...current, { product_id: productId, grams }];
    });
    if (!silent) {
      setLastAddedId(productId);
      setBarHidden(false);
    }
  }, []);

  const remove = useCallback((productId: string) => {
    setLines((current) => {
      const next = current.filter((l) => l.product_id !== productId);
      setLastAddedId((last) => (last === productId ? (next[next.length - 1]?.product_id ?? null) : last));
      return next;
    });
  }, []);

  const clear = useCallback(() => {
    setLines([]);
    setLastAddedId(null);
  }, []);

  const value = useMemo<CartState>(
    () => ({
      lines: loading ? lines : details.map(({ product_id, grams }) => ({ product_id, grams })),
      details,
      count: details.length,
      totalGrams: details.reduce((s, d) => s + d.grams, 0),
      totalAmount: details.reduce((s, d) => s + d.price, 0),
      lastAddedId,
      barHidden,
      setBarHidden,
      has: (id: string) => lines.some((l) => l.product_id === id),
      set,
      remove,
      clear,
    }),
    [lines, details, loading, lastAddedId, barHidden, set, remove, clear],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartState {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used inside CartProvider');
  return ctx;
}
