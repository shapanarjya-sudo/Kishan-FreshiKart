import { motion } from 'framer-motion';
import { ImagePlus, X } from 'lucide-react';
import { useState } from 'react';
import { MIN_REASON_WORDS } from '@/lib/constants';
import { countWords } from '@/lib/format';

interface Props {
  title: string;
  confirmLabel: string;
  allowProof?: boolean;
  busy?: boolean;
  error?: string;
  onClose: () => void;
  onConfirm: (reason: string, proof: File | null) => void;
}

/** Collects a cancellation reason. The confirm button enables only at 8 or more words. */
export function ReasonDialog({ title, confirmLabel, allowProof = false, busy = false, error, onClose, onConfirm }: Props) {
  const [reason, setReason] = useState('');
  const [proof, setProof] = useState<File | null>(null);
  const words = countWords(reason);
  const enough = words >= MIN_REASON_WORDS;

  return (
    <div className="fixed inset-0 z-[85] flex items-end justify-center bg-ink/50 sm:items-center" onClick={onClose}>
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        initial={{ y: 60, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 380, damping: 32 }}
        className="w-full max-w-md rounded-t-3xl bg-white p-5 pb-[calc(env(safe-area-inset-bottom)+20px)] sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-extrabold text-brand">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-brand/15 text-brand">
            <X size={18} />
          </button>
        </div>
        <textarea
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          rows={4}
          placeholder="Write the reason in at least 8 words"
          className="field mt-4 resize-none"
          aria-label="Reason"
        />
        <p className={`mt-1 text-sm font-bold ${enough ? 'text-leaf' : 'text-brand/75'}`}>
          {words} / {MIN_REASON_WORDS} words{enough ? '' : ' needed'}
        </p>
        {allowProof && (
          <label className="mt-3 flex cursor-pointer items-center gap-2 rounded-xl border-2 border-dashed border-brand/30 px-4 py-3 text-base font-bold text-brand">
            <ImagePlus size={20} />
            <span className="truncate">{proof ? proof.name : 'Add proof photo (optional)'}</span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              onChange={(e) => setProof(e.target.files?.[0] ?? null)}
            />
          </label>
        )}
        {error && <p role="alert" className="mt-3 text-sm font-bold text-ink">{error}</p>}
        <div className="mt-4 flex gap-3">
          <button type="button" onClick={onClose} className="btn-outline flex-1">
            Back
          </button>
          <button type="button" disabled={!enough || busy} onClick={() => onConfirm(reason.trim(), proof)} className="btn-primary flex-1">
            {busy ? 'Please wait…' : confirmLabel}
          </button>
        </div>
      </motion.div>
    </div>
  );
}
