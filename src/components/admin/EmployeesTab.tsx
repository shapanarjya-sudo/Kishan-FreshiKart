import { ChevronLeft, Plus, UserMinus, X } from 'lucide-react';
import { useCallback, useState } from 'react';
import { StaffOrderCard } from '@/components/StaffOrderCard';
import { api, errorMessage } from '@/lib/api';
import { displayPhone, formatDateTime, formatWeight, normalizePhone } from '@/lib/format';
import type { EmployeeReport, EmployeeSummary } from '@/lib/types';
import { usePolling } from '@/lib/usePolling';
import { useToast } from '@/providers/ToastProvider';

function OnlineDot({ online }: { online: boolean }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-sm font-bold text-brand">
      <span className={`h-2.5 w-2.5 rounded-full ${online ? 'bg-leaf' : 'border-2 border-brand/30'}`} />
      {online ? 'Online' : 'Offline'}
    </span>
  );
}

function CreateDialog({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const [phone, setPhone] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const valid = !!normalizePhone(phone) && name.trim().length >= 2;

  async function create() {
    setBusy(true);
    setError('');
    try {
      await api('/api/admin/employees', { method: 'POST', body: { phone, name } });
      onCreated();
    } catch (e) {
      setError(errorMessage(e));
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[85] flex items-end justify-center bg-ink/50 sm:items-center" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label="Create employee account" className="w-full max-w-md rounded-t-3xl bg-white p-5 pb-[calc(env(safe-area-inset-bottom)+20px)] sm:rounded-3xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-extrabold text-brand">Create Employee Account</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-brand/15 text-brand">
            <X size={18} />
          </button>
        </div>
        <div className="mt-4 space-y-3">
          <label className="block">
            <span className="mb-1 block text-sm font-bold text-brand">Mobile number</span>
            <div className="flex items-center gap-2 rounded-xl border-2 border-brand/20 px-3 focus-within:border-brand">
              <span className="font-extrabold text-brand">+91</span>
              <input value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))} inputMode="numeric" placeholder="10-digit number" className="w-full bg-transparent py-3 font-bold text-ink focus:outline-none" />
            </div>
          </label>
          <label className="block">
            <span className="mb-1 block text-sm font-bold text-brand">Name</span>
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Employee name" className="field" />
          </label>
          <p className="text-sm font-semibold text-brand/75">The employee verifies this number with an OTP the first time they log in at /employee.</p>
          {error && <p role="alert" className="text-sm font-bold text-ink">{error}</p>}
          <button type="button" disabled={!valid || busy} onClick={() => void create()} className="btn-primary w-full">
            {busy ? 'Creating…' : 'Create account'}
          </button>
        </div>
      </div>
    </div>
  );
}

function Report({ id, onBack }: { id: string; onBack: () => void }) {
  const [report, setReport] = useState<EmployeeReport | null>(null);
  const load = useCallback(async () => {
    try {
      const result = await api<{ report: EmployeeReport }>(`/api/admin/employees/${id}`);
      setReport(result.report);
    } catch {
      /* keep previous report */
    }
  }, [id]);

  usePolling(load, 15000);
  if (!report) return <div className="skeleton h-48" />;
  const { employee } = report;
  const cancelled = report.orders.filter((o) => o.status === 'cancelled');

  return (
    <section aria-label="Employee report">
      <button type="button" onClick={onBack} className="mb-4 flex items-center gap-1 text-base font-extrabold text-brand">
        <ChevronLeft size={22} /> All employees
      </button>
      <div className="rounded-3xl border-2 border-brand/10 p-4">
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-2xl font-extrabold text-brand">{employee.name}</h2>
            <p className="font-bold text-ink">{displayPhone(employee.phone)}</p>
            <p className="text-sm font-semibold text-brand/70">
              Last login: {employee.last_login ? formatDateTime(employee.last_login) : 'never'}
            </p>
          </div>
          <OnlineDot online={employee.online} />
        </div>
        <div className="mt-4 grid grid-cols-3 gap-3 text-center">
          {(
            [
              ['Delivered', report.delivered],
              ['Cancelled', report.cancelled],
              ['Customers', report.customers.length],
            ] as const
          ).map(([label, value]) => (
            <div key={label} className="rounded-2xl bg-brand/5 py-3">
              <p className="text-2xl font-extrabold text-brand">{value}</p>
              <p className="text-xs font-bold text-brand/75">{label}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="mt-5 grid gap-5 md:grid-cols-2">
        <div>
          <h3 className="mb-2 text-lg font-extrabold text-brand">Customers served</h3>
          {report.customers.length === 0 ? (
            <p className="text-brand/70">No customers yet.</p>
          ) : (
            <ul className="space-y-2">
              {report.customers.map((c) => (
                <li key={c.phone} className="flex justify-between rounded-xl border-2 border-brand/10 px-3 py-2">
                  <span className="font-bold text-ink">{c.name}</span>
                  <span className="font-bold text-brand">
                    {c.orders} {c.orders === 1 ? 'order' : 'orders'}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div>
          <h3 className="mb-2 text-lg font-extrabold text-brand">Products delivered</h3>
          {report.products.length === 0 ? (
            <p className="text-brand/70">No deliveries yet.</p>
          ) : (
            <ul className="space-y-2">
              {report.products.map((p) => (
                <li key={p.name} className="flex justify-between rounded-xl border-2 border-brand/10 px-3 py-2">
                  <span className="font-bold text-ink">{p.name}</span>
                  <span className="font-bold text-brand">{formatWeight(p.grams)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <h3 className="mb-2 mt-6 text-lg font-extrabold text-brand">Cancellations and reasons</h3>
      {cancelled.length === 0 ? (
        <p className="text-brand/70">No cancellations.</p>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {cancelled.map((o) => (
            <StaffOrderCard key={o.id} order={o} />
          ))}
        </div>
      )}

      <h3 className="mb-2 mt-6 text-lg font-extrabold text-brand">All handled orders</h3>
      <div className="grid gap-4 md:grid-cols-2">
        {report.orders.map((o) => (
          <StaffOrderCard key={o.id} order={o} />
        ))}
      </div>
    </section>
  );
}

export function EmployeesTab() {
  const toast = useToast();
  const [employees, setEmployees] = useState<EmployeeSummary[] | null>(null);
  const [creating, setCreating] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const result = await api<{ employees: EmployeeSummary[] }>('/api/admin/employees');
      setEmployees(result.employees);
    } catch {
      setEmployees((current) => current ?? []);
    }
  }, []);

  usePolling(load, 15000);

  async function removeEmployee(e: EmployeeSummary) {
    try {
      await api(`/api/admin/employees/${e.id}`, { method: 'DELETE' });
      toast.show('Employee removed');
      await load();
    } catch (err) {
      toast.show(errorMessage(err));
    }
  }

  if (selected) return <Report id={selected} onBack={() => setSelected(null)} />;

  return (
    <section aria-label="Employees">
      <button type="button" onClick={() => setCreating(true)} className="btn-primary">
        <Plus size={20} /> Create Employee Account
      </button>
      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        {employees === null ? (
          <div className="skeleton h-28" />
        ) : employees.length === 0 ? (
          <p className="col-span-full mt-8 text-center text-lg font-bold text-brand">No employees yet</p>
        ) : (
          employees.map((e) => (
            <article key={e.id} className="flex items-center gap-2 rounded-2xl border-2 border-brand/10 bg-white p-3">
              <button type="button" onClick={() => setSelected(e.id)} className="min-w-0 flex-1 text-left" aria-label={`Open report for ${e.name}`}>
                <p className="truncate text-lg font-extrabold text-ink">{e.name}</p>
                <p className="font-bold text-brand">{displayPhone(e.phone)}</p>
                <div className="mt-1 flex flex-wrap items-center gap-x-3 text-sm font-semibold text-brand/75">
                  <OnlineDot online={e.online} />
                  <span>Last login: {e.last_login ? formatDateTime(e.last_login) : 'never'}</span>
                </div>
                <p className="mt-1 text-sm font-bold text-brand">
                  {e.delivered_count} delivered · {e.cancelled_count} cancelled
                </p>
              </button>
              <button type="button" onClick={() => void removeEmployee(e)} aria-label={`Remove ${e.name}`} className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-brand/15 text-brand">
                <UserMinus size={17} />
              </button>
            </article>
          ))
        )}
      </div>
      {creating && (
        <CreateDialog
          onClose={() => setCreating(false)}
          onCreated={() => {
            setCreating(false);
            toast.show('Employee account created');
            void load();
          }}
        />
      )}
    </section>
  );
}
