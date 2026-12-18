import { useCallback, useEffect, useState } from 'react';
import { MoveOrderDialog } from '@/components/MoveOrderDialog';
import { StaffBar } from '@/components/StaffBar';
import { StaffGuard } from '@/components/StaffGuard';
import { StaffOrderCard } from '@/components/StaffOrderCard';
import { api } from '@/lib/api';
import type { Order, OrderStatus } from '@/lib/types';
import { uploadImage } from '@/lib/upload';
import { usePolling } from '@/lib/usePolling';

type Scope = 'active' | 'history';

function EmployeeOrders() {
  const [scope, setScope] = useState<Scope>('active');
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [moving, setMoving] = useState<Order | null>(null);

  const load = useCallback(async () => {
    try {
      const result = await api<{ orders: Order[] }>(`/api/employee/orders?scope=${scope}`);
      setOrders(result.orders);
    } catch {
      setOrders((current) => current ?? []);
    }
  }, [scope]);

  useEffect(() => {
    setOrders(null);
  }, [scope]);

  usePolling(load, 8000);
  usePolling(() => api('/api/employee/ping', { method: 'POST' }).then(() => undefined), 60000);

  async function move(order: Order, to: OrderStatus, reason: string | null, proof: File | null) {
    const proofUrl = proof ? await uploadImage('refund-images', proof, 'proof') : null;
    await api(`/api/employee/orders/${order.id}/move`, { method: 'POST', body: { to, reason, proof_url: proofUrl } });
    await load();
  }

  return (
    <div className="mx-auto max-w-3xl px-4 pb-16 pt-4">
      <div className="flex gap-2" role="tablist" aria-label="Orders">
        {(['active', 'history'] as const).map((s) => (
          <button
            key={s}
            type="button"
            role="tab"
            aria-selected={scope === s}
            onClick={() => setScope(s)}
            className={`rounded-full px-5 py-2 text-base font-extrabold ${scope === s ? 'bg-brand text-white' : 'border-2 border-brand/20 text-brand'}`}
          >
            {s === 'active' ? 'Out for Delivery' : 'My deliveries'}
          </button>
        ))}
      </div>
      <div className="mt-4 space-y-4">
        {orders === null ? (
          <div className="skeleton h-64" />
        ) : orders.length === 0 ? (
          <p className="mt-12 text-center text-lg font-bold text-brand">
            {scope === 'active' ? 'No orders to deliver right now' : 'You have not delivered any orders yet'}
          </p>
        ) : (
          orders.map((order) => (
            <StaffOrderCard
              key={order.id}
              order={order}
              actions={
                order.status === 'out_for_delivery' ? (
                  <button type="button" onClick={() => setMoving(order)} className="btn-primary w-full">
                    Move
                  </button>
                ) : null
              }
            />
          ))
        )}
      </div>
      {moving && (
        <MoveOrderDialog
          order={moving}
          targets={['delivered', 'cancelled']}
          allowProof
          onClose={() => setMoving(null)}
          onMove={(to, reason, proof) => move(moving, to, reason, proof)}
        />
      )}
    </div>
  );
}

export default function EmployeePage() {
  return (
    <StaffGuard roles={['employee']} title="Delivery login">
      {(signOut, name) => (
        <div className="min-h-dvh bg-white">
          <StaffBar title="Delivery partner" name={name} onSignOut={() => void signOut()} />
          <EmployeeOrders />
        </div>
      )}
    </StaffGuard>
  );
}
