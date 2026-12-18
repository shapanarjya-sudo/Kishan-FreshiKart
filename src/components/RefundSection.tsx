import { ImagePlus, X } from 'lucide-react';
import { useCallback, useState } from 'react';
import { api, errorMessage } from '@/lib/api';
import { formatDate, rupees, shortOrderId } from '@/lib/format';
import type { Order, Refund } from '@/lib/types';
import { uploadImage } from '@/lib/upload';
import { usePolling } from '@/lib/usePolling';
import { useToast } from '@/providers/ToastProvider';

interface Draft {
  file: File;
  preview: string;
}

export function RefundSection() {
  const toast = useToast();
  const [orders, setOrders] = useState<Order[]>([]);
  const [refunds, setRefunds] = useState<Refund[]>([]);
  const [orderId, setOrderId] = useState('');
  const [amount, setAmount] = useState('');
  const [message, setMessage] = useState('');
  const [payment, setPayment] = useState('');
  const [images, setImages] = useState<Draft[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const [o, r] = await Promise.all([
        api<{ orders: Order[] }>('/api/orders'),
        api<{ refunds: Refund[] }>('/api/refunds'),
      ]);
      setOrders(o.orders);
      setRefunds(r.refunds);
    } catch {
      /* keep previous lists */
    }
  }, []);

  usePolling(load, 20000);

  function addImages(files: FileList | null) {
    if (!files) return;
    const next = [...images];
    for (const file of Array.from(files)) {
      if (next.length >= 2) break;
      next.push({ file, preview: URL.createObjectURL(file) });
    }
    setImages(next);
  }

  function removeImage(index: number) {
    URL.revokeObjectURL(images[index].preview);
    setImages(images.filter((_, i) => i !== index));
  }

  const ready =
    images.length >= 1 && Number(amount) > 0 && message.trim().length >= 5 && payment.trim().length >= 5 && !busy;

  async function submit() {
    setBusy(true);
    setError('');
    try {
      const urls = await Promise.all(images.map((d) => uploadImage('refund-images', d.file)));
      await api('/api/refunds', {
        method: 'POST',
        body: { order_id: orderId || null, amount: Number(amount), message, payment_details: payment, images: urls },
      });
      images.forEach((d) => URL.revokeObjectURL(d.preview));
      setImages([]);
      setAmount('');
      setMessage('');
      setPayment('');
      setOrderId('');
      toast.show('Refund request sent');
      await load();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="rounded-3xl border-2 border-brand/10 bg-white p-4" aria-labelledby="refund-heading">
      <h2 id="refund-heading" className="text-xl font-extrabold text-brand">
        Request a refund
      </h2>
      <p className="mt-0.5 text-sm font-semibold text-brand/75">Received a damaged or wrong item? Send photos and we will review it.</p>
      <div className="mt-4 space-y-3">
        <label className="block">
          <span className="mb-1 block text-sm font-bold text-brand">Order (optional)</span>
          <select value={orderId} onChange={(e) => setOrderId(e.target.value)} className="field">
            <option value="">Not linked to an order</option>
            {orders.map((o) => (
              <option key={o.id} value={o.id}>
                {shortOrderId(o.id)} · {formatDate(o.created_at)} · {rupees(o.total_amount)}
              </option>
            ))}
          </select>
        </label>
        <div>
          <span className="mb-1 block text-sm font-bold text-brand">Photos (1 or 2)</span>
          <div className="flex gap-2">
            {images.map((d, i) => (
              <div key={d.preview} className="relative h-20 w-20 overflow-hidden rounded-xl border-2 border-brand/15">
                <img src={d.preview} alt={`Refund photo ${i + 1}`} className="h-full w-full object-cover" />
                <button
                  type="button"
                  onClick={() => removeImage(i)}
                  aria-label={`Remove photo ${i + 1}`}
                  className="absolute right-0.5 top-0.5 flex h-6 w-6 items-center justify-center rounded-full bg-white text-brand"
                >
                  <X size={14} />
                </button>
              </div>
            ))}
            {images.length < 2 && (
              <label className="flex h-20 w-20 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-brand/30 text-brand">
                <ImagePlus size={22} />
                <span className="text-xs font-bold">Add</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  className="sr-only"
                  onChange={(e) => addImages(e.target.files)}
                />
              </label>
            )}
          </div>
        </div>
        <label className="block">
          <span className="mb-1 block text-sm font-bold text-brand">Refund amount (₹)</span>
          <input
            type="number"
            inputMode="numeric"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="0"
            className="field"
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-bold text-brand">What went wrong?</span>
          <textarea value={message} onChange={(e) => setMessage(e.target.value)} rows={3} placeholder="Describe the problem" className="field resize-none" />
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-bold text-brand">UPI ID or bank details</span>
          <textarea value={payment} onChange={(e) => setPayment(e.target.value)} rows={2} placeholder="name@upi, or account number and IFSC" className="field resize-none" />
        </label>
        {error && <p role="alert" className="text-sm font-bold text-ink">{error}</p>}
        <button type="button" disabled={!ready} onClick={() => void submit()} className="btn-primary w-full">
          {busy ? 'Sending…' : 'Send refund request'}
        </button>
      </div>
      {refunds.length > 0 && (
        <div className="mt-6">
          <h3 className="text-base font-extrabold text-brand">Your requests</h3>
          <ul className="mt-2 space-y-2">
            {refunds.map((r) => (
              <li key={r.id} className="flex items-center justify-between rounded-xl border-2 border-brand/10 px-3 py-2">
                <div>
                  <p className="font-extrabold text-brand">{rupees(r.amount)}</p>
                  <p className="text-xs font-semibold text-brand/70">{formatDate(r.created_at)}</p>
                </div>
                <span
                  className={`rounded-full px-3 py-1 text-xs font-extrabold ${
                    r.status === 'processed' ? 'bg-leaf text-white' : 'border-2 border-sunrise text-ink'
                  }`}
                >
                  {r.status === 'processed' ? 'Processed' : 'Pending'}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
