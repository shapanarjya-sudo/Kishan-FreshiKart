import { useCallback, useState } from 'react';
import { api, errorMessage } from '@/lib/api';
import { formatDateTime, rupees, shortOrderId } from '@/lib/format';
import type { Refund } from '@/lib/types';
import { usePolling } from '@/lib/usePolling';
import { useToast } from '@/providers/ToastProvider';

export function RefundsTab() {
  const toast = useToast();
  const [refunds, setRefunds] = useState<Refund[] | null>(null);

  const load = useCallback(async () => {
    try {
      const result = await api<{ refunds: Refund[] }>('/api/admin/refunds');
      setRefunds(result.refunds);
    } catch {
      setRefunds((current) => current ?? []);
    }
  }, []);

  usePolling(load, 15000);

  async function markProcessed(id: string) {
    try {
      await api(`/api/admin/refunds/${id}`, { method: 'PATCH' });
      toast.show('Marked as processed');
      await load();
    } catch (e) {
      toast.show(errorMessage(e));
    }
  }

  if (refunds === null) return <div className="skeleton h-48" />;
  if (refunds.length === 0) return <p className="mt-10 text-center text-lg font-bold text-brand">No refund requests yet</p>;

  return (
    <section aria-label="Refund requests" className="grid gap-4 md:grid-cols-2">
      {refunds.map((r) => (
        <article key={r.id} className="rounded-3xl border-2 border-brand/10 bg-white p-4 shadow-card">
          <header className="flex items-start justify-between gap-2">
            <div>
              <p className="text-lg font-extrabold text-ink">{r.customer_name || 'Customer'}</p>
              <a href={`tel:${r.customer_phone}`} className="font-bold text-brand">
                {r.customer_phone}
              </a>
              <p className="text-sm font-semibold text-brand/70">
                {formatDateTime(r.created_at)}
                {r.order_id ? ` · ${shortOrderId(r.order_id)}` : ''}
              </p>
            </div>
            <p className="text-2xl font-extrabold text-brand">{rupees(r.amount)}</p>
          </header>
          <div className="mt-3 flex gap-2">
            {r.images.map((url, i) => (
              <a key={url} href={url} target="_blank" rel="noopener noreferrer">
                <img src={url} alt={`Refund photo ${i + 1}`} className="h-24 w-24 rounded-xl border-2 border-brand/15 object-cover" />
              </a>
            ))}
          </div>
          <p className="mt-3 text-base text-ink">{r.message}</p>
          <div className="mt-3 rounded-xl border-2 border-brand/15 p-3">
            <p className="text-xs font-bold text-brand/70">UPI / Bank details</p>
            <p className="select-all whitespace-pre-wrap break-words font-bold text-brand">{r.payment_details}</p>
          </div>
          <div className="mt-4 flex items-center justify-between">
            <span className={`rounded-full px-3 py-1 text-xs font-extrabold ${r.status === 'processed' ? 'bg-leaf text-white' : 'border-2 border-sunrise text-ink'}`}>
              {r.status === 'processed' ? 'Processed' : 'Pending'}
            </span>
            {r.status === 'pending' && (
              <button type="button" onClick={() => void markProcessed(r.id)} className="btn-primary !px-5 !py-2">
                Mark processed
              </button>
            )}
          </div>
        </article>
      ))}
    </section>
  );
}
