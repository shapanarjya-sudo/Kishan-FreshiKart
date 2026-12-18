import { ChevronLeft } from 'lucide-react';
import { useCallback, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import type { AppNotification } from '@/lib/types';
import { usePolling } from '@/lib/usePolling';
import { useAuth } from '@/providers/AuthProvider';

export default function NotificationsPage() {
  const navigate = useNavigate();
  const { ready, signedIn, profile } = useAuth();
  const [items, setItems] = useState<AppNotification[] | null>(null);

  const load = useCallback(async () => {
    if (!signedIn || !profile) return;
    try {
      const result = await api<{ items: AppNotification[]; unread: number }>('/api/notifications');
      setItems(result.items);
      if (result.unread > 0) await api('/api/notifications', { method: 'POST', body: {} });
    } catch {
      setItems((current) => current ?? []);
    }
  }, [signedIn, profile]);

  usePolling(load, 15000, signedIn && !!profile);

  return (
    <main className="mx-auto min-h-dvh w-full max-w-md bg-white pb-32">
      <header className="flex items-center gap-3 px-4 pb-3 pt-[calc(env(safe-area-inset-top)+12px)]">
        <button
          type="button"
          onClick={() => navigate(-1)}
          aria-label="Back"
          className="flex h-11 w-11 items-center justify-center rounded-full border-2 border-brand/15 text-brand"
        >
          <ChevronLeft size={24} />
        </button>
        <h1 className="text-2xl font-extrabold text-brand">Notifications</h1>
      </header>
      {!ready || (signedIn && profile && items === null) ? (
        <div className="space-y-3 px-4">
          <div className="skeleton h-20" />
          <div className="skeleton h-20" />
        </div>
      ) : !signedIn || !profile ? (
        <div className="mt-14 px-8 text-center">
          <p className="text-xl font-bold text-brand">Log in to see notifications</p>
          <Link to="/login?next=/notifications" className="btn-primary mt-6">
            Log in
          </Link>
        </div>
      ) : items && items.length === 0 ? (
        <p className="mt-14 px-8 text-center text-lg font-bold text-brand">No notifications yet</p>
      ) : (
        <ul className="space-y-3 px-4">
          {items?.map((n) => (
            <li key={n.id} className={`rounded-2xl border-2 p-4 ${n.is_read ? 'border-brand/10' : 'border-sunrise'}`}>
              <p className="font-extrabold text-brand">{n.title}</p>
              <p className="mt-0.5 text-base text-ink">{n.body}</p>
              <p className="mt-1 text-xs font-semibold text-brand/65">{formatDateTime(n.created_at)}</p>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
