import { Mail } from 'lucide-react';
import { useCallback, useState } from 'react';
import { Link } from 'react-router-dom';
import { CustomerHeader } from '@/components/CustomerHeader';
import { OrderCard } from '@/components/OrderCard';
import { ReasonDialog } from '@/components/ReasonDialog';
import { api, errorMessage } from '@/lib/api';
import type { Order, Profile } from '@/lib/types';
import { usePolling } from '@/lib/usePolling';
import { useAuth } from '@/providers/AuthProvider';
import { useToast } from '@/providers/ToastProvider';

function AddEmailPrompt() {
  const { refresh } = useAuth();
  const toast = useToast();
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);

  async function save() {
    setBusy(true);
    try {
      await api<{ profile: Profile }>('/api/me', { method: 'POST', body: { email } });
      await refresh();
      toast.show('Email added. You will get live updates.');
      void api('/api/send-email', { method: 'POST', body: { kind: 'welcome' } }).catch(() => undefined);
    } catch (e) {
      toast.show(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mx-4 mb-4 rounded-2xl border-2 border-sunrise bg-white p-4">
      <p className="flex items-center gap-2 text-base font-extrabold text-brand">
        <Mail size={18} /> Add Email
      </p>
      <p className="mt-0.5 text-sm font-semibold text-brand/75">Get live order status updates in your inbox.</p>
      <div className="mt-3 flex gap-2">
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@example.com"
          autoComplete="email"
          className="field !py-2.5"
          aria-label="Email address"
        />
        <button type="button" onClick={() => void save()} disabled={busy || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)} className="btn-primary !px-5 !py-2.5">
          Save
        </button>
      </div>
    </section>
  );
}

export default function OrdersPage() {
  const { ready, signedIn, profile } = useAuth();
  const toast = useToast();
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [cancelling, setCancelling] = useState<Order | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!signedIn || !profile) return;
    try {
      const result = await api<{ orders: Order[] }>('/api/orders');
      setOrders(result.orders);
    } catch {
      setOrders((current) => current ?? []);
    }
  }, [signedIn, profile]);

  usePolling(load, 8000, signedIn && !!profile);

  async function cancel(reason: string) {
    if (!cancelling) return;
    setBusy(true);
    setError('');
    try {
      await api(`/api/orders/${cancelling.id}/cancel`, { method: 'POST', body: { reason } });
      setCancelling(null);
      toast.show('Order cancelled');
      await load();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto min-h-dvh w-full max-w-md bg-white pb-32">
      <CustomerHeader />
      <h1 className="px-4 pb-3 pt-1 text-2xl font-extrabold text-brand">Your orders</h1>
      {!ready ? (
        <div className="space-y-3 px-4">
          <div className="skeleton h-48" />
        </div>
      ) : !signedIn || !profile ? (
        <div className="mt-14 px-8 text-center">
          <p className="text-xl font-bold text-brand">Log in to see your orders</p>
          <p className="mt-1 text-brand/70">Track every order from packing to your door.</p>
          <Link to="/login?next=/orders" className="btn-primary mt-6">
            Log in
          </Link>
        </div>
      ) : (
        <>
          {!profile.email && <AddEmailPrompt />}
          {orders === null ? (
            <div className="space-y-3 px-4">
              <div className="skeleton h-56" />
              <div className="skeleton h-56" />
            </div>
          ) : orders.length === 0 ? (
            <div className="mt-14 px-8 text-center">
              <p className="text-xl font-bold text-brand">No orders yet</p>
              <p className="mt-1 text-brand/70">Your first order will appear here.</p>
              <Link to="/" className="btn-primary mt-6">
                Start shopping
              </Link>
            </div>
          ) : (
            <div className="space-y-4 px-4">
              {orders.map((order) => (
                <OrderCard
                  key={order.id}
                  order={order}
                  onCancel={(o) => {
                    setError('');
                    setCancelling(o);
                  }}
                />
              ))}
            </div>
          )}
        </>
      )}
      {cancelling && (
        <ReasonDialog
          title="Cancel this order?"
          confirmLabel="Confirm cancel"
          busy={busy}
          error={error}
          onClose={() => setCancelling(null)}
          onConfirm={(reason) => void cancel(reason)}
        />
      )}
    </main>
  );
}
