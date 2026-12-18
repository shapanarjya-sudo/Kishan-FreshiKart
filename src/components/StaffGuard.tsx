import { LogOut } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { Role } from '@/lib/types';
import { useAuth } from '@/providers/AuthProvider';
import { PhoneLogin } from './PhoneLogin';

interface Props {
  roles: Role[];
  title: string;
  children: (signOut: () => Promise<void>, name: string) => ReactNode;
}

/** Shows the OTP login until a signed-in profile with an allowed role exists. */
export function StaffGuard({ roles, title, children }: Props) {
  const { ready, signedIn, profile, signOut } = useAuth();

  if (!ready) {
    return (
      <main className="flex min-h-dvh items-center justify-center bg-white">
        <div className="skeleton h-16 w-16 !rounded-full" />
      </main>
    );
  }

  if (!signedIn) {
    return (
      <main className="mx-auto min-h-dvh w-full max-w-md bg-white pt-[env(safe-area-inset-top)]">
        <PhoneLogin onComplete={() => undefined} heading={title} subheading="Log in with your registered email address" />
      </main>
    );
  }

  if (!profile || !roles.includes(profile.role)) {
    return (
      <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col items-center justify-center bg-white px-8 text-center">
        <p className="text-xl font-extrabold text-brand">This account does not have access</p>
        <p className="mt-1 text-brand/75">Ask the store owner to grant access to your account, then log in again.</p>
        <Link to="/" className="btn-primary mt-6">
          Go to Freshikart
        </Link>
        <button type="button" onClick={() => void signOut()} className="btn-outline mt-3">
          <LogOut size={18} /> Log out
        </button>
      </main>
    );
  }

  return <>{children(signOut, profile.name)}</>;
}
