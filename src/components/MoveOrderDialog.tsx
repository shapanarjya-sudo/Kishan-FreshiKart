import { motion } from 'framer-motion';
import { X } from 'lucide-react';
import { useState } from 'react';
import { errorMessage } from '@/lib/api';
import { STATUS_LABEL } from '@/lib/constants';
import type { Order, OrderStatus } from '@/lib/types';
import { ReasonDialog } from './ReasonDialog';

interface Props {
  order: Order;
  targets: OrderStatus[];
  allowProof?: boolean;
  onClose: () => void;
  onMove: (to: OrderStatus, reason: string | null, proof: File | null) => Promise<void>;
}

/** Lets staff pick the next status. Cancelling asks for an 8-word reason first. */
export function MoveOrderDialog({ order, targets, allowProof = false, onClose, onMove }: Props) {
  const [cancelling, setCancelling] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function run(to: OrderStatus, reason: string | null, proof: File | null) {
    setBusy(true);
    setError('');
    try {
      await onMove(to, reason, proof);
      onClose();
    } catch (e) {
      setError(errorMessage(e));
      setBusy(false);
    }
  }

  if (cancelling) {
    return (
      <ReasonDialog
        title="Cancel this order"
        confirmLabel="Confirm cancel"
        allowProof={allowProof}
        busy={busy}
        error={error}
        onClose={() => setCancelling(false)}
        onConfirm={(reason, proof) => void run('cancelled', reason, proof)}
      />
    );
  }

  return (
    <div className="fixed inset-0 z-[85] flex items-end justify-center bg-ink/50 sm:items-center" onClick={onClose}>
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-label="Move order"
        initial={{ y: 60, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 380, damping: 32 }}
        className="w-full max-w-md rounded-t-3xl bg-white p-5 pb-[calc(env(safe-area-inset-bottom)+20px)] sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-extrabold text-brand">Move order to</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-brand/15 text-brand">
            <X size={18} />
          </button>
        </div>
        <p className="mt-1 text-sm font-semibold text-brand/75">Currently: {STATUS_LABEL[order.status]}</p>
        <div className="mt-4 space-y-2">
          {targets.map((to) =>
            to === 'cancelled' ? (
              <button key={to} type="button" onClick={() => setCancelling(true)} className="btn-outline w-full">
                Cancelled
              </button>
            ) : (
              <button key={to} type="button" disabled={busy} onClick={() => void run(to, null, null)} className="btn-primary w-full">
                {busy ? 'Please wait…' : STATUS_LABEL[to]}
              </button>
            ),
          )}
        </div>
        {error && <p role="alert" className="mt-3 text-sm font-bold text-ink">{error}</p>}
      </motion.div>
    </div>
  );
}
