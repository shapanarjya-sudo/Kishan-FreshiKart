import { AnimatePresence } from 'framer-motion';
import { MapPin, Pencil, ShoppingBasket, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CustomerHeader } from '@/components/CustomerHeader';
import { OrderConfirmOverlay, type OverlayPhase } from '@/components/OrderConfirmOverlay';
import { QuickAddModal } from '@/components/QuickAddModal';
import { api, errorMessage } from '@/lib/api';
import { formatWeight, rupees } from '@/lib/format';
import { useAuth } from '@/providers/AuthProvider';
import { useCart, type CartDetail } from '@/providers/CartProvider';
import { useProducts } from '@/providers/ProductsProvider';
import { useToast } from '@/providers/ToastProvider';

const sleep = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms));

export default function CartPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const { signedIn, profile } = useAuth();
  const { loading } = useProducts();
  const { details, count, totalGrams, totalAmount, set, remove, clear } = useCart();
  const [editing, setEditing] = useState<CartDetail | null>(null);
  const [overlay, setOverlay] = useState<OverlayPhase | null>(null);
  const [placing, setPlacing] = useState(false);

  async function confirmOrder() {
    if (!signedIn || !profile) {
      navigate('/login?next=/cart');
      return;
    }
    if (!profile.address) {
      toast.show('Please add your delivery address first');
      navigate('/profile');
      return;
    }
    if (placing) return;
    setPlacing(true);
    setOverlay('slow');
    try {
      const request = api<{ order: { id: string } }>('/api/orders', {
        method: 'POST',
        body: { items: details.map((d) => ({ product_id: d.product_id, grams: d.grams })) },
      });
      await Promise.all([request, sleep(2600)]);
      setOverlay('fast');
      await sleep(900);
      setOverlay('success');
      clear();
      await sleep(2200);
      setOverlay(null);
      navigate('/orders');
    } catch (e) {
      setOverlay(null);
      toast.show(errorMessage(e));
    } finally {
      setPlacing(false);
    }
  }

  return (
    <main className="mx-auto min-h-dvh w-full max-w-md bg-white pb-72">
      <CustomerHeader />
      <h1 className="px-4 pb-3 pt-1 text-2xl font-extrabold text-brand">Your cart</h1>
      {loading ? (
        <div className="space-y-3 px-4">
          {[0, 1, 2].map((i) => (
            <div key={i} className="skeleton h-24" />
          ))}
        </div>
      ) : count === 0 ? (
        <div className="mt-14 flex flex-col items-center px-8 text-center">
          <ShoppingBasket size={64} className="text-brand/60" />
          <p className="mt-4 text-xl font-bold text-brand">Your cart is empty</p>
          <p className="mt-1 text-brand/70">Pick some fresh vegetables to get started.</p>
          <Link to="/" className="btn-primary mt-6">
            Browse vegetables
          </Link>
        </div>
      ) : (
        <ul className="space-y-3 px-4">
          {details.map((d) => (
            <li key={d.product_id} className="flex items-center gap-3 rounded-2xl border-2 border-brand/10 bg-white p-3">
              <img src={d.product.logo_url} alt="" className="h-16 w-16 shrink-0 rounded-xl object-cover" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-lg font-bold text-ink">{d.product.name}</p>
                <p className="text-sm font-semibold text-brand/75">{formatWeight(d.grams)}</p>
                <p className="text-lg font-extrabold text-brand">{rupees(d.price)}</p>
              </div>
              <button
                type="button"
                onClick={() => setEditing(d)}
                aria-label={`Edit ${d.product.name}`}
                className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-brand/15 text-brand"
              >
                <Pencil size={18} />
              </button>
              <button
                type="button"
                onClick={() => remove(d.product_id)}
                aria-label={`Remove ${d.product.name}`}
                className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-brand/15 text-brand"
              >
                <Trash2 size={18} />
              </button>
            </li>
          ))}
        </ul>
      )}
      {count > 0 && (
        <div className="fixed inset-x-0 bottom-[calc(64px+env(safe-area-inset-bottom))] z-30 mx-auto w-full max-w-md rounded-t-3xl border-2 border-b-0 border-brand/10 bg-white px-4 pb-3 pt-4 shadow-bar">
          {signedIn && profile?.address && (
            <Link to="/profile" className="mb-3 flex items-start gap-2 text-sm font-semibold text-brand">
              <MapPin size={16} className="mt-0.5 shrink-0" />
              <span className="line-clamp-2">Deliver to: {profile.address}</span>
            </Link>
          )}
          <div className="flex items-end justify-between">
            <div className="text-sm font-semibold text-brand/80">
              <p>
                {count} {count === 1 ? 'item' : 'items'}
              </p>
              <p>{formatWeight(totalGrams)} total</p>
            </div>
            <p className="text-3xl font-extrabold text-brand">{rupees(totalAmount)}</p>
          </div>
          <div className="mt-3 flex items-center gap-2 rounded-xl border-2 border-brand bg-brand/5 px-3 py-2">
            <span className="flex h-5 w-5 items-center justify-center rounded-full border-2 border-brand">
              <span className="h-2.5 w-2.5 rounded-full bg-brand" />
            </span>
            <span className="text-base font-bold text-brand">Cash on Delivery</span>
          </div>
          <button type="button" onClick={() => void confirmOrder()} disabled={placing} className="btn-primary mt-3 w-full text-lg">
            {signedIn ? 'Confirm Order' : 'Log in to order'}
          </button>
        </div>
      )}
      {editing && (
        <QuickAddModal
          product={editing.product}
          initialGrams={editing.grams}
          mode="edit"
          onClose={() => setEditing(null)}
          onConfirm={(grams) => {
            set(editing.product_id, grams, true);
            setEditing(null);
          }}
        />
      )}
      <AnimatePresence>{overlay && <OrderConfirmOverlay phase={overlay} />}</AnimatePresence>
    </main>
  );
}
