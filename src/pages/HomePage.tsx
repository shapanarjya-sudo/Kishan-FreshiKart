import { useMemo, useState } from 'react';
import { CustomerHeader } from '@/components/CustomerHeader';
import { ProductCard } from '@/components/ProductCard';
import { QuickAddModal } from '@/components/QuickAddModal';
import type { Product } from '@/lib/types';
import { useCart } from '@/providers/CartProvider';
import { useProducts } from '@/providers/ProductsProvider';

export default function HomePage() {
  const { products, loading } = useProducts();
  const { has, set } = useCart();
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<Product | null>(null);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? products.filter((p) => p.name.toLowerCase().includes(q)) : products;
  }, [products, query]);

  return (
    <main className="mx-auto min-h-dvh w-full max-w-md bg-white pb-44">
      <CustomerHeader search={{ value: query, onChange: setQuery }} />
      <section className="px-4 pt-2" aria-label="Vegetables">
        {loading ? (
          <div className="grid grid-cols-2 gap-3">
            {Array.from({ length: 6 }, (_, i) => (
              <div key={i} className="skeleton aspect-[4/5]" />
            ))}
          </div>
        ) : visible.length === 0 ? (
          <div className="mt-16 text-center">
            <p className="text-lg font-bold text-brand">
              {query ? `No vegetable found for “${query}”` : 'No vegetables available right now'}
            </p>
            <p className="mt-1 text-brand/70">
              {query ? 'Try a different name.' : 'Fresh stock is added every morning. Please check back soon.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            {visible.map((product) => (
              <ProductCard key={product.id} product={product} added={has(product.id)} onAdd={setPicked} />
            ))}
          </div>
        )}
      </section>
      {picked && (
        <QuickAddModal
          product={picked}
          onClose={() => setPicked(null)}
          onConfirm={(grams) => {
            set(picked.id, grams);
            setPicked(null);
          }}
        />
      )}
    </main>
  );
}
