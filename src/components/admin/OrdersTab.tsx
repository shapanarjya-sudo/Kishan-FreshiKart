import { useCallback, useEffect, useState } from 'react';
import { MoveOrderDialog } from '@/components/MoveOrderDialog';
import { StaffOrderCard } from '@/components/StaffOrderCard';
import { api } from '@/lib/api';
import { STATUS_LABEL } from '@/lib/constants';
import type { Order, OrderStatus } from '@/lib/types';
import { usePolling } from '@/lib/usePolling';

const FILTERS: OrderStatus[] = ['placed', 'confirmed', 'packing', 'out_for_delivery', 'delivered', 'cancelled'];
const TARGETS: Partial<Record<OrderStatus, OrderStatus[]>> = {
  placed: ['confirmed', 'cancelled'],
  confirmed: ['packing', 'cancelled'],
  packing: ['out_for_delivery', 'cancelled'],
};

export function OrdersTab() {
  const [status, setStatus] = useState<OrderStatus>('placed');
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [moving, setMoving] = useState<Order | null>(null);

  const load = useCallback(async () => {
    try {
      const result = await api<{ orders: Order[]; counts: Record<string, number> }>(`/api/admin/orders?status=${status}`);
      setOrders(result.orders);
      setCounts(result.counts);
    } catch {
      setOrders((current) => current ?? []);
    }
  }, [status]);

  useEffect(() => {
    setOrders(null);
  }, [status]);

  usePolling(load, 8000);

  async function move(order: Order, to: OrderStatus, reason: string | null) {
    await api(`/api/admin/orders/${order.id}/move`, { method: 'POST', body: { to, reason } });
    await load();
  }

  return (
    <section aria-label="Orders">
      <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1" role="tablist" aria-label="Order status">
        {FILTERS.map((f) => (
          <button
            key={f}
            type="button"
            role="tab"
            aria-selected={status === f}
            onClick={() => setStatus(f)}
            className={`flex shrink-0 items-center gap-2 rounded-full px-4 py-2 text-base font-extrabold ${
              status === f ? 'bg-brand text-white' : 'border-2 border-brand/20 text-brand'
            }`}
          >
            {STATUS_LABEL[f]}
            <span className={`rounded-full px-2 text-sm ${status === f ? 'bg-white text-brand' : 'bg-brand/10'}`}>{counts[f] ?? 0}</span>
          </button>
        ))}
      </div>
      <div className="mt-5 grid gap-4 md:grid-cols-2">
        {orders === null ? (
          <div className="skeleton h-64" />
        ) : orders.length === 0 ? (
          <p className="col-span-full mt-10 text-center text-lg font-bold text-brand">No orders in “{STATUS_LABEL[status]}”</p>
        ) : (
          orders.map((order) => (
            <StaffOrderCard
              key={order.id}
              order={order}
              actions={
                TARGETS[order.status] ? (
                  <button type="button" onClick={() => setMoving(order)} className="btn-primary w-full">
                    Move
                  </button>
                ) : null
              }
            />
          ))
        )}
      </div>
      {moving && TARGETS[moving.status] && (
        <MoveOrderDialog
          order={moving}
          targets={TARGETS[moving.status] ?? []}
          onClose={() => setMoving(null)}
          onMove={(to, reason) => move(moving, to, reason)}
        />
      )}
    </section>
  );
}
