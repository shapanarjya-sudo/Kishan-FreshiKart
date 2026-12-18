import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { ensureSupabase } from '@/lib/supabaseClient';
import type { Product } from '@/lib/types';

interface ProductsState {
  products: Product[];
  byId: Map<string, Product>;
  loading: boolean;
  reload: () => Promise<void>;
}

const ProductsContext = createContext<ProductsState | null>(null);

export function ProductsProvider({ children }: { children: ReactNode }) {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    const supabase = await ensureSupabase();
    if (!supabase) {
      setLoading(false);
      return;
    }
    const { data } = await supabase
      .from('products')
      .select('*')
      .eq('is_live', true)
      .order('created_at', { ascending: false });
    if (data) {
      setProducts(
        (data as Product[]).map((p) => ({ ...p, base_price: Number(p.base_price), gallery: p.gallery ?? [] })),
      );
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    let active = true;
    let cleanupChannel: (() => void) | null = null;

    void (async () => {
      await reload();
      const supabase = await ensureSupabase();
      if (!active || !supabase) return;
      const channel = supabase
        .channel('products-live')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'products' }, () => void reload())
        .subscribe();
      cleanupChannel = () => {
        void supabase.removeChannel(channel);
      };
    })();

    const onVisible = () => {
      if (document.visibilityState === 'visible') void reload();
    };
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      active = false;
      document.removeEventListener('visibilitychange', onVisible);
      if (cleanupChannel) cleanupChannel();
    };
  }, [reload]);

  const value = useMemo<ProductsState>(
    () => ({ products, byId: new Map(products.map((p) => [p.id, p])), loading, reload }),
    [products, loading, reload],
  );

  return <ProductsContext.Provider value={value}>{children}</ProductsContext.Provider>;
}

export function useProducts(): ProductsState {
  const ctx = useContext(ProductsContext);
  if (!ctx) throw new Error('useProducts must be used inside ProductsProvider');
  return ctx;
}
