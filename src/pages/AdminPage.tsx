import { useState } from 'react';
import { EmployeesTab } from '@/components/admin/EmployeesTab';
import { GoodsTab } from '@/components/admin/GoodsTab';
import { OrdersTab } from '@/components/admin/OrdersTab';
import { RefundsTab } from '@/components/admin/RefundsTab';
import { StaffBar } from '@/components/StaffBar';
import { StaffGuard } from '@/components/StaffGuard';

const TABS = ['Goods', 'Employee', 'Orders', 'Refunds'] as const;
type Tab = (typeof TABS)[number];

export default function AdminPage() {
  const [tab, setTab] = useState<Tab>('Goods');

  return (
    <StaffGuard roles={['admin']} title="Admin login">
      {(signOut, name) => (
        <div className="min-h-dvh bg-white">
          <StaffBar title="Admin panel" name={name} onSignOut={() => void signOut()}>
            <nav className="mx-auto max-w-5xl px-4" aria-label="Admin sections">
              <ul className="no-scrollbar flex gap-1 overflow-x-auto" role="tablist">
                {TABS.map((t) => (
                  <li key={t} role="presentation">
                    <button
                      type="button"
                      role="tab"
                      aria-selected={tab === t}
                      onClick={() => setTab(t)}
                      className={`border-b-4 px-5 py-2.5 text-base font-extrabold ${
                        tab === t ? 'border-brand text-brand' : 'border-transparent text-brand/60'
                      }`}
                    >
                      {t}
                    </button>
                  </li>
                ))}
              </ul>
            </nav>
          </StaffBar>
          <div className="mx-auto max-w-5xl px-4 pb-16 pt-5">
            {tab === 'Goods' && <GoodsTab />}
            {tab === 'Employee' && <EmployeesTab />}
            {tab === 'Orders' && <OrdersTab />}
            {tab === 'Refunds' && <RefundsTab />}
          </div>
        </div>
      )}
    </StaffGuard>
  );
}
