import { LogOut } from 'lucide-react';
import type { ReactNode } from 'react';

interface Props {
  title: string;
  name: string;
  onSignOut: () => void;
  children?: ReactNode;
}

export function StaffBar({ title, name, onSignOut, children }: Props) {
  return (
    <header className="sticky top-0 z-30 border-b-2 border-brand/10 bg-white pt-[env(safe-area-inset-top)]">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3">
        <div className="flex items-center gap-2.5">
          <img src="/logo.png" alt="" className="h-10 w-10 rounded-xl" />
          <div className="leading-tight">
            <p className="text-xl font-extrabold text-brand">Freshikart</p>
            <p className="text-xs font-bold text-brand/70">{title}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="hidden max-w-[10rem] truncate text-sm font-bold text-brand sm:block">{name}</span>
          <button
            type="button"
            onClick={onSignOut}
            aria-label="Log out"
            className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-brand/15 text-brand"
          >
            <LogOut size={18} />
          </button>
        </div>
      </div>
      {children}
    </header>
  );
}
