import { formatDateTime, formatWeight, rupees, shortOrderId } from '@/lib/format';
import type { Order } from '@/lib/types';
import { Stepper } from './Stepper';

const WHO: Record<string, string> = { customer: 'Customer', admin: 'Admin', employee: 'Delivery partner' };

interface Props {
  order: Order;
  onCancel?: (order: Order) => void;
}

export function OrderCard({ order, onCancel }: Props) {
  const canCancel = order.status === 'placed' || order.status === 'confirmed' || order.status === 'packing';
  return (
    <article className="rounded-3xl border-2 border-brand/10 bg-white p-4 shadow-card">
      <header className="flex items-start justify-between gap-2">
        <div>
          <p className="text-lg font-extrabold text-brand">{shortOrderId(order.id)}</p>
          <p className="text-sm font-semibold text-brand/70">{formatDateTime(order.created_at)}</p>
        </div>
        <p className="text-xl font-extrabold text-brand">{rupees(order.total_amount)}</p>
      </header>
      <div className="mt-4">
        <Stepper order={order} />
      </div>
      {order.status === 'cancelled' && (
        <div className="mt-4 rounded-2xl border-2 border-ink/80 p-3 text-sm">
          <p className="font-extrabold text-ink">
            Cancelled by {order.cancelled_by_role ? WHO[order.cancelled_by_role] : 'Freshikart'}
            {order.cancelled_by_name ? ` (${order.cancelled_by_name})` : ''}
            {order.cancelled_at ? ` on ${formatDateTime(order.cancelled_at)}` : ''}
          </p>
          {order.cancel_reason && <p className="mt-1 text-ink">{order.cancel_reason}</p>}
        </div>
      )}
      {order.status === 'delivered' && order.delivered_at && (
        <p className="mt-4 text-sm font-bold text-leaf">Delivered on {formatDateTime(order.delivered_at)}</p>
      )}
      <ul className="mt-4 space-y-2 border-t-2 border-brand/10 pt-3">
        {order.items.map((item) => (
          <li key={item.product_id} className="flex items-center gap-3">
            {item.image && <img src={item.image} alt="" className="h-11 w-11 rounded-lg object-cover" />}
            <span className="min-w-0 flex-1 truncate font-bold text-ink">{item.name}</span>
            <span className="text-sm font-semibold text-brand/75">{formatWeight(item.grams)}</span>
            <span className="w-14 text-right font-extrabold text-brand">{rupees(item.price)}</span>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-sm font-semibold text-brand/70">Cash on Delivery · {formatWeight(order.total_grams)}</p>
      {canCancel && onCancel && (
        <button type="button" onClick={() => onCancel(order)} className="btn-outline mt-4 w-full">
          Cancel Order
        </button>
      )}
    </article>
  );
}
