import { ExternalLink, Mail, Phone } from 'lucide-react';
import type { ReactNode } from 'react';
import { osmPinUrl, osmSearchUrl, STATUS_LABEL } from '@/lib/constants';
import { formatDateTime, formatWeight, rupees, shortOrderId } from '@/lib/format';
import type { Order } from '@/lib/types';

interface Props {
  order: Order;
  actions?: ReactNode;
  showProof?: boolean;
}

/** Order card for admin and employee panels. */
export function StaffOrderCard({ order, actions, showProof = true }: Props) {
  const mapUrl = order.lat !== null && order.lng !== null ? osmPinUrl(order.lat, order.lng) : osmSearchUrl(order.address);
  return (
    <article className="rounded-3xl border-2 border-brand/10 bg-white p-4 shadow-card">
      <header className="flex items-start justify-between gap-2">
        <div>
          <p className="text-lg font-extrabold text-brand">{shortOrderId(order.id)}</p>
          <p className="text-sm font-semibold text-brand/70">{formatDateTime(order.created_at)}</p>
        </div>
        <span
          className={`rounded-full px-3 py-1 text-xs font-extrabold ${
            order.status === 'delivered'
              ? 'bg-leaf text-white'
              : order.status === 'cancelled'
                ? 'bg-ink text-white'
                : 'border-2 border-sunrise text-ink'
          }`}
        >
          {STATUS_LABEL[order.status]}
        </span>
      </header>
      <div className="mt-3 space-y-1.5 text-base">
        <p className="text-lg font-extrabold text-ink">{order.customer_name}</p>
        {order.phone && (
          <a href={`tel:${order.phone}`} className="flex items-center gap-2 font-bold text-brand">
            <Phone size={16} /> {order.phone}
          </a>
        )}
        {order.email && (
          <a href={`mailto:${order.email}`} className="flex items-center gap-2 break-all font-semibold text-brand">
            <Mail size={16} className="shrink-0" /> {order.email}
          </a>
        )}
        <p className="text-ink">{order.address}</p>
        <a href={mapUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 font-bold text-brand underline">
          <ExternalLink size={15} /> Open map
        </a>
      </div>
      <ul className="mt-3 space-y-2 border-t-2 border-brand/10 pt-3">
        {order.items.map((item) => (
          <li key={item.product_id} className="flex items-center gap-3">
            {item.image && <img src={item.image} alt="" className="h-12 w-12 rounded-lg object-cover" />}
            <span className="min-w-0 flex-1 truncate font-bold text-ink">{item.name}</span>
            <span className="text-sm font-semibold text-brand/75">{formatWeight(item.grams)}</span>
            <span className="w-14 text-right font-extrabold text-brand">{rupees(item.price)}</span>
          </li>
        ))}
      </ul>
      <p className="mt-2 flex justify-between text-base font-extrabold text-brand">
        <span>Cash on Delivery · {formatWeight(order.total_grams)}</span>
        <span>{rupees(order.total_amount)}</span>
      </p>
      {order.status === 'cancelled' && (
        <div className="mt-3 rounded-2xl border-2 border-ink/80 p-3 text-sm">
          <p className="font-extrabold text-ink">
            Cancelled by {order.cancelled_by_name ?? 'unknown'}
            {order.cancelled_by_role ? ` (${order.cancelled_by_role})` : ''}
            {order.cancelled_at ? ` · ${formatDateTime(order.cancelled_at)}` : ''}
          </p>
          {order.cancel_reason && <p className="mt-1 text-ink">{order.cancel_reason}</p>}
          {showProof && order.proof_url && (
            <a href={order.proof_url} target="_blank" rel="noopener noreferrer" className="mt-2 inline-block">
              <img src={order.proof_url} alt="Proof" className="h-20 w-20 rounded-lg object-cover" />
            </a>
          )}
        </div>
      )}
      {order.status === 'delivered' && order.delivered_at && (
        <p className="mt-3 text-sm font-bold text-leaf">
          Delivered by {order.delivered_by_name ?? 'staff'} · {formatDateTime(order.delivered_at)}
        </p>
      )}
      {actions && <div className="mt-4">{actions}</div>}
    </article>
  );
}
