import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';
import { useRef, useState } from 'react';
import { formatWeight, rupees } from '@/lib/format';
import type { Product } from '@/lib/types';
import { priceForGrams } from '@/lib/weight';
import { fireFly } from './FlyToCart';
import { WeightPriceInputs } from './WeightPriceInputs';

interface Props {
  product: Product;
  initialGrams?: number;
  mode?: 'add' | 'edit';
  onClose: () => void;
  onConfirm: (grams: number) => void;
}

export function QuickAddModal({ product, initialGrams, mode = 'add', onClose, onConfirm }: Props) {
  const start = initialGrams ?? product.base_grams;
  const [grams, setGrams] = useState(start);
  const buttonRef = useRef<HTMLButtonElement>(null);

  function confirm() {
    if (grams <= 0) return;
    if (mode === 'add' && buttonRef.current) fireFly(buttonRef.current.getBoundingClientRect());
    onConfirm(grams);
  }

  return (
    <AnimatePresence>
      <motion.div
        key="backdrop"
        className="fixed inset-0 z-[70] flex items-end justify-center bg-ink/50 sm:items-center"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
      >
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label={`Add ${product.name}`}
          className="w-full max-w-md rounded-t-3xl bg-white p-5 pb-[calc(env(safe-area-inset-bottom)+20px)] sm:rounded-3xl"
          initial={{ y: 80, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 80, opacity: 0 }}
          transition={{ type: 'spring', stiffness: 380, damping: 32 }}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-start gap-3">
            <img src={product.logo_url} alt="" className="h-16 w-16 rounded-2xl object-cover" />
            <div className="min-w-0 flex-1">
              <h2 className="truncate text-xl font-extrabold text-brand">{product.name}</h2>
              <p className="text-sm font-semibold text-brand/75">
                {rupees(product.base_price)} for {formatWeight(product.base_grams)}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-brand/15 text-brand"
            >
              <X size={18} />
            </button>
          </div>
          <div className="mt-5">
            <WeightPriceInputs
              baseGrams={product.base_grams}
              basePrice={product.base_price}
              initialGrams={start}
              onChange={setGrams}
            />
          </div>
          <button
            ref={buttonRef}
            type="button"
            onClick={confirm}
            disabled={grams <= 0}
            className="btn-primary mt-5 w-full text-lg"
          >
            {mode === 'edit' ? 'UPDATE' : 'ADD NOW'}
            {grams > 0 && (
              <span className="font-semibold opacity-90">
                · {formatWeight(grams)} · {rupees(priceForGrams(grams, product.base_grams, product.base_price))}
              </span>
            )}
          </button>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
