import { AnimatePresence, motion } from 'framer-motion';
import { ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { rupees } from '@/lib/format';
import { useCart } from '@/providers/CartProvider';
import { useProducts } from '@/providers/ProductsProvider';
import { QuickAddModal } from './QuickAddModal';

const HIDDEN_ON = ['/cart', '/login', '/admin', '/employee'];

/** Persistent bar across customer pages. It hides only after "View Cart" is tapped, and returns when the cart changes. */
export function CartBar() {
  const { pathname: path } = useLocation();
  const navigate = useNavigate();
  const { details, count, totalAmount, lastAddedId, barHidden, setBarHidden, set, remove } = useCart();
  const { byId } = useProducts();
  const [editing, setEditing] = useState(false);

  const onProduct = path.startsWith('/product/');
  const hiddenRoute = HIDDEN_ON.some((p) => path === p || path.startsWith(`${p}/`));
  const visible = count > 0 && !barHidden && !hiddenRoute;
  const last = details.find((d) => d.product_id === lastAddedId) ?? details[details.length - 1];
  const editProduct = last ? byId.get(last.product_id) : undefined;

  return (
    <>
      <AnimatePresence>
        {visible && last && (
          <motion.div
            key="cart-bar"
            initial={{ y: 80, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 80, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 380, damping: 30 }}
            className="fixed inset-x-0 z-40 mx-auto w-full max-w-md px-3"
            style={{ bottom: `calc(${onProduct ? 92 : 78}px + env(safe-area-inset-bottom))` }}
          >
            <div className="overflow-hidden rounded-2xl bg-brand text-white shadow-card">
              <div className="flex items-center justify-between border-b border-white/20 px-4 py-1.5 text-sm font-semibold">
                <button type="button" onClick={() => setEditing(true)} className="py-1 pr-6">
                  Edit
                </button>
                <button type="button" onClick={() => remove(last.product_id)} className="py-1 pl-6">
                  Cancel
                </button>
              </div>
              <div className="flex items-center justify-between px-4 py-2.5">
                <span className="text-base font-bold">
                  {count} {count === 1 ? 'item' : 'items'}
                </span>
                <span className="text-lg font-extrabold">{rupees(totalAmount)}</span>
                <button
                  type="button"
                  onClick={() => {
                    setBarHidden(true);
                    navigate('/cart');
                  }}
                  className="flex items-center gap-0.5 text-base font-bold"
                >
                  View Cart
                  <ChevronRight size={20} />
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      {editing && editProduct && last && (
        <QuickAddModal
          product={editProduct}
          initialGrams={last.grams}
          mode="edit"
          onClose={() => setEditing(false)}
          onConfirm={(grams) => {
            set(editProduct.id, grams);
            setEditing(false);
          }}
        />
      )}
    </>
  );
}
