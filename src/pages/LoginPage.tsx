import { ChevronLeft } from 'lucide-react';
import { useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { PhoneLogin } from '@/components/PhoneLogin';

export default function LoginPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const raw = params.get('next') ?? '/';
  const next = raw.startsWith('/') && !raw.startsWith('//') ? raw : '/';
  const done = useCallback(() => navigate(next, { replace: true }), [navigate, next]);

  return (
    <main className="mx-auto min-h-dvh w-full max-w-md bg-white pt-[env(safe-area-inset-top)]">
      <button
        type="button"
        onClick={() => navigate(-1)}
        aria-label="Back"
        className="ml-3 mt-3 flex h-11 w-11 items-center justify-center rounded-full border-2 border-brand/15 text-brand"
      >
        <ChevronLeft size={24} />
      </button>
      <PhoneLogin onComplete={done} />
    </main>
  );
}
