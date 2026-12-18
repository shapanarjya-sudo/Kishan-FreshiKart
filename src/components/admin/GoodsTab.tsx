import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useCallback, useState } from 'react';
import { api, errorMessage } from '@/lib/api';
import { formatWeight, rupees } from '@/lib/format';
import type { Product } from '@/lib/types';
import { usePolling } from '@/lib/usePolling';
import { useToast } from '@/providers/ToastProvider';
import { ProductForm } from './ProductForm';

export function GoodsTab() {
  const toast = useToast();
  const [products, setProducts] = useState<Product[] | null>(null);
  const [editing, setEditing] = useState<Product | null>(null);
  const [adding, setAdding] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<Product | null>(null);

  const load = useCallback(async () => {
    try {
      const result = await api<{ products: Product[] }>('/api/admin/products');
      setProducts(result.products);
    } catch (e) {
      setProducts((current) => current ?? []);
      toast.show(errorMessage(e));
    }
  }, [toast]);

  usePolling(load, 20000);

  async function toggleLive(p: Product) {
    try {
      await api(`/api/admin/products/${p.id}`, { method: 'PATCH', body: { is_live: !p.is_live } });
      await load();
    } catch (e) {
      toast.show(errorMessage(e));
    }
  }

  async function remove(p: Product) {
    try {
      await api(`/api/admin/products/${p.id}`, { method: 'DELETE' });
      setConfirmDelete(null);
      toast.show('Vegetable deleted');
      await load();
    } catch (e) {
      toast.show(errorMessage(e));
    }
  }

  return (
    <section aria-label="Goods">
      <button type="button" onClick={() => setAdding(true)} className="btn-primary">
        <Plus size={20} /> Add Vegetable
      </button>
      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        {products === null ? (
          <div className="skeleton h-28" />
        ) : products.length === 0 ? (
          <p className="col-span-full mt-8 text-center text-lg font-bold text-brand">No vegetables yet. Add your first one.</p>
        ) : (
          products.map((p) => (
            <article key={p.id} className="flex items-center gap-3 rounded-2xl border-2 border-brand/10 bg-white p-3">
              <img src={p.logo_url} alt="" className="h-20 w-20 shrink-0 rounded-xl object-cover" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-lg font-extrabold text-ink">{p.name}</p>
                <p className="font-bold text-brand">
                  {rupees(Number(p.base_price))} <span className="text-sm font-semibold text-brand/70">/ {formatWeight(p.base_grams)}</span>
                </p>
                {p.discount_percent > 0 && <p className="text-xs font-extrabold text-sunrise">{p.discount_percent}% OFF badge</p>}
                <button
                  type="button"
                  role="switch"
                  aria-checked={p.is_live}
                  onClick={() => void toggleLive(p)}
                  className={`mt-1 rounded-full px-3 py-0.5 text-xs font-extrabold ${p.is_live ? 'bg-leaf text-white' : 'border-2 border-brand/25 text-brand'}`}
                >
                  {p.is_live ? 'Live' : 'Offline'}
                </button>
              </div>
              <div className="flex flex-col gap-2">
                <button type="button" onClick={() => setEditing(p)} aria-label={`Edit ${p.name}`} className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-brand/15 text-brand">
                  <Pencil size={17} />
                </button>
                <button type="button" onClick={() => setConfirmDelete(p)} aria-label={`Delete ${p.name}`} className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-brand/15 text-brand">
                  <Trash2 size={17} />
                </button>
              </div>
            </article>
          ))
        )}
      </div>
      {(adding || editing) && (
        <ProductForm
          product={editing}
          onClose={() => {
            setAdding(false);
            setEditing(null);
          }}
          onSaved={() => {
            setAdding(false);
            setEditing(null);
            toast.show('Saved');
            void load();
          }}
        />
      )}
      {confirmDelete && (
        <div className="fixed inset-0 z-[85] flex items-center justify-center bg-ink/50 px-6" onClick={() => setConfirmDelete(null)}>
          <div role="alertdialog" aria-modal="true" className="w-full max-w-sm rounded-3xl bg-white p-5" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-xl font-extrabold text-brand">Delete {confirmDelete.name}?</h2>
            <p className="mt-1 text-base text-ink">It will be removed from Home and from every cart. Past orders keep their details.</p>
            <div className="mt-4 flex gap-3">
              <button type="button" onClick={() => setConfirmDelete(null)} className="btn-outline flex-1">
                Keep
              </button>
              <button type="button" onClick={() => void remove(confirmDelete)} className="btn-primary flex-1">
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
