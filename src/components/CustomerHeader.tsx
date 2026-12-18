import { Bell, Search } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { api } from '@/lib/api';
import { usePolling } from '@/lib/usePolling';
import { useAuth } from '@/providers/AuthProvider';

interface Props {
  search?: { value: string; onChange: (value: string) => void };
}

export function CustomerHeader({ search }: Props) {
  const { signedIn, profile } = useAuth();
  const { pathname: path } = useLocation();
  const [unread, setUnread] = useState(0);

  const load = useCallback(async () => {
    if (!signedIn || !profile) {
      setUnread(0);
      return;
    }
    try {
      const result = await api<{ unread: number }>('/api/notifications');
      setUnread(result.unread);
    } catch {
      /* keep previous badge */
    }
  }, [signedIn, profile]);

  usePolling(load, 30000);
  useEffect(() => {
    void load();
  }, [path, load]);

  return (
    <header className="sticky top-0 z-30 bg-white px-4 pb-3 pt-[calc(env(safe-area-inset-top)+10px)]">
      <div className="flex items-center justify-between">
        <Link to="/" className="flex items-center gap-2.5" aria-label="Freshikart home">
          <img src="/logo.png" alt="" className="h-10 w-10 rounded-xl" />
          <span className="text-2xl font-extrabold tracking-tight text-brand">Freshikart</span>
        </Link>
        <Link
          to={signedIn ? '/notifications' : '/login?next=/notifications'}
          className="relative flex h-11 w-11 items-center justify-center rounded-full border-2 border-brand/15 text-brand"
          aria-label={unread ? `Notifications, ${unread} unread` : 'Notifications'}
        >
          <Bell size={22} />
          {unread > 0 && (
            <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-sunrise px-1 text-[11px] font-bold leading-none text-white">
              {unread > 9 ? '9+' : unread}
            </span>
          )}
        </Link>
      </div>
      {search && (
        <label className="mt-3 flex items-center gap-2 rounded-full border-2 border-brand/20 bg-white px-4 py-2.5 focus-within:border-brand">
          <Search size={20} className="shrink-0 text-brand" />
          <input
            type="search"
            value={search.value}
            onChange={(e) => search.onChange(e.target.value)}
            placeholder="Search vegetables"
            aria-label="Search vegetables"
            className="w-full bg-transparent text-base text-ink placeholder:text-brand/50 focus:outline-none"
          />
        </label>
      )}
    </header>
  );
}
