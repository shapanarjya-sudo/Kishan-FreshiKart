import { ArrowRight, Mail, Pencil } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError, api, errorMessage } from '@/lib/api';
import { ensureSupabase } from '@/lib/supabaseClient';
import type { Profile } from '@/lib/types';
import { useAuth } from '@/providers/AuthProvider';
import { OtpBoxes } from './OtpBoxes';

interface Props {
  onComplete: () => void;
  heading?: string;
  subheading?: string;
}

type Step = 'email' | 'otp';

const DEFAULT_RESEND_SECONDS = 60;
const AUTO_SEND_DEBOUNCE_MS = 600;
const GENERAL_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const AUTO_SEND_EMAIL_RE = /^[^\s@]+@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|in|co\.in|org|net|io|edu|gov|me|biz|info)$/i;

function GoogleIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" className="shrink-0">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29A7.18 7.18 0 0 1 4.9 12c0-.8.14-1.57.37-2.29V6.62H1.29A11.98 11.98 0 0 0 0 12c0 1.92.46 3.74 1.29 5.38l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </svg>
  );
}

export function PhoneLogin({
  onComplete,
  heading = 'Log in to Freshikart',
  subheading = 'Enter your email address to get an OTP',
}: Props) {
  const { ready, signedIn, profile, refresh } = useAuth();
  const [step, setStep] = useState<Step>('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [error, setError] = useState('');
  const [timer, setTimer] = useState(0);

  const lastAutoSent = useRef('');
  const sendingRef = useRef(false);
  const verifyingRef = useRef(false);
  const popupRef = useRef<Window | null>(null);
  const pollRef = useRef<number | null>(null);

  useEffect(() => {
    if (!ready || !signedIn || !profile) return;
    onComplete();
  }, [ready, signedIn, profile, onComplete]);

  useEffect(() => {
    if (timer <= 0) return;
    const id = window.setTimeout(() => setTimer((t) => t - 1), 1000);
    return () => window.clearTimeout(id);
  }, [timer]);

  useEffect(() => {
    return () => {
      if (pollRef.current !== null) window.clearInterval(pollRef.current);
    };
  }, []);

  useEffect(() => {
    function onMessage(event: MessageEvent) {
      if (event.origin !== window.location.origin) return;
      if (popupRef.current && event.source !== popupRef.current) return;
      const payload = event.data as { type?: string; error?: string } | null;
      if (!payload?.type) return;

      if (payload.type === 'OAUTH_AUTH_SUCCESS') {
        if (pollRef.current !== null) {
          window.clearInterval(pollRef.current);
          pollRef.current = null;
        }
        popupRef.current = null;
        void (async () => {
          setError('');
          await refresh();
          setGoogleBusy(false);
          onComplete();
        })();
      } else if (payload.type === 'OAUTH_AUTH_ERROR') {
        if (pollRef.current !== null) {
          window.clearInterval(pollRef.current);
          pollRef.current = null;
        }
        popupRef.current = null;
        setGoogleBusy(false);
        setError(payload.error || 'Could not complete Google sign-in. Please try again.');
      }
    }
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [refresh, onComplete]);

  const normalizedEmail = email.trim().toLowerCase();
  const validEmail = GENERAL_EMAIL_RE.test(normalizedEmail);
  const autoSendEligible = AUTO_SEND_EMAIL_RE.test(normalizedEmail);

  const sendOtpRequest = useCallback(async (targetEmail: string, isAuto = false) => {
    if (sendingRef.current) return;
    sendingRef.current = true;
    lastAutoSent.current = targetEmail;
    setBusy(true);
    setError('');
    try {
      const result = await api<{ ok: boolean; cooldownSeconds?: number }>('/api/auth/send-otp', {
        method: 'POST',
        auth: false,
        body: { email: targetEmail },
      });
      setCode('');
      setStep('otp');
      setTimer(result.cooldownSeconds ?? DEFAULT_RESEND_SECONDS);
    } catch (e) {
      if (e instanceof ApiError && e.status === 429 && e.retryAfterSeconds) {
        setTimer(e.retryAfterSeconds);
        if (isAuto) {
          setCode('');
          setStep('otp');
        }
      }
      setError(errorMessage(e));
    } finally {
      sendingRef.current = false;
      setBusy(false);
    }
  }, []);

  // Auto-send OTP with a 600ms debounce once a valid common-domain email is entered.
  useEffect(() => {
    if (step !== 'email' || !autoSendEligible || busy || googleBusy) return;
    if (lastAutoSent.current === normalizedEmail) return;
    const id = window.setTimeout(() => {
      void sendOtpRequest(normalizedEmail, true);
    }, AUTO_SEND_DEBOUNCE_MS);
    return () => window.clearTimeout(id);
  }, [step, autoSendEligible, normalizedEmail, busy, googleBusy, sendOtpRequest]);

  const verifyCode = useCallback(
    async (value: string) => {
      if (verifyingRef.current) return;
      verifyingRef.current = true;
      setBusy(true);
      setError('');
      try {
        await api<{ profile: Profile }>('/api/auth/verify-otp', {
          method: 'POST',
          auth: false,
          body: { email: normalizedEmail, otp: value },
        });
        await refresh();
        onComplete();
      } catch (e) {
        setError(errorMessage(e));
        setCode('');
      } finally {
        verifyingRef.current = false;
        setBusy(false);
      }
    },
    [normalizedEmail, refresh, onComplete],
  );

  // Auto-submit once all 6 digits are entered (manually or auto-filled).
  useEffect(() => {
    if (step === 'otp' && code.length === 6) {
      void verifyCode(code);
    }
  }, [code, step, verifyCode]);

  async function handleGoogleLogin() {
    if (googleBusy || busy) return;
    setError('');
    setGoogleBusy(true);

    // Open blank popup synchronously during user click so mobile browsers allow it.
    const popup = window.open('about:blank', 'freshikart_google_oauth', 'width=500,height=640');
    popupRef.current = popup;

    try {
      const supabase = await ensureSupabase();
      if (!supabase) {
        popup?.close();
        popupRef.current = null;
        throw new Error('Google sign-in is not configured yet.');
      }

      const { data, error: oauthError } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          skipBrowserRedirect: true,
          redirectTo: `${window.location.origin}/auth/callback`,
          queryParams: { prompt: 'select_account' },
        },
      });

      if (oauthError || !data?.url) {
        popup?.close();
        popupRef.current = null;
        throw new Error('Could not start Google sign-in. Please check Supabase Google provider settings.');
      }

      if (popup && !popup.closed) {
        popup.location.href = data.url;
        if (pollRef.current !== null) window.clearInterval(pollRef.current);
        pollRef.current = window.setInterval(() => {
          if (!popupRef.current || popupRef.current.closed) {
            if (pollRef.current !== null) {
              window.clearInterval(pollRef.current);
              pollRef.current = null;
            }
            popupRef.current = null;
            setGoogleBusy(false);
          }
        }, 400);
        return;
      }

      // If popup was blocked: redirect directly when top-level, otherwise inform user inside iframe.
      if (window.self === window.top) {
        window.location.assign(data.url);
        return;
      }
      setGoogleBusy(false);
      setError('Please allow popups for this site to continue with Google.');
    } catch (e) {
      popup?.close();
      popupRef.current = null;
      setGoogleBusy(false);
      setError(errorMessage(e));
    }
  }

  function editEmail() {
    lastAutoSent.current = '';
    setCode('');
    setError('');
    setStep('email');
  }

  return (
    <div className="px-6 pb-10">
      <div className="flex flex-col items-center pt-10 text-center">
        <img src="/logo.png" alt="Freshikart" className="h-24 w-24 rounded-3xl" />
        <h1 className="mt-5 text-3xl font-extrabold text-brand">{heading}</h1>
        <p className="mt-1 text-base text-brand/75">
          {step === 'email' ? subheading : 'Enter the 6-digit code sent to your email'}
        </p>
      </div>

      {step === 'email' && (
        <div className="mt-8">
          <label htmlFor="email-input" className="mb-2 block text-sm font-bold text-brand">
            Email address
          </label>
          <div className="flex items-center gap-2.5 rounded-2xl border-2 border-brand/25 px-4 py-3 focus-within:border-brand">
            <Mail size={20} className="shrink-0 text-brand" />
            <input
              id="email-input"
              type="email"
              inputMode="email"
              autoComplete="email"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              placeholder="you@example.com"
              value={email}
              onChange={(e) => {
                setError('');
                setEmail(e.target.value);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && validEmail && !busy) {
                  void sendOtpRequest(normalizedEmail, false);
                }
              }}
              className="w-full bg-transparent text-lg font-bold text-ink placeholder:text-base placeholder:font-normal placeholder:text-brand/45 focus:outline-none"
            />
          </div>
          {email.trim().length > 0 && email.includes('@') && !validEmail && (
            <p className="mt-2 text-sm font-semibold text-ink">Enter a valid email address.</p>
          )}
          <button
            type="button"
            disabled={!validEmail || busy || googleBusy}
            onClick={() => void sendOtpRequest(normalizedEmail, false)}
            className="btn-primary mt-5 w-full text-lg"
          >
            {busy ? 'Sending OTP…' : 'Send OTP'}
            {!busy && <ArrowRight size={20} />}
          </button>

          <div className="my-5 flex items-center gap-3">
            <span className="h-px flex-1 bg-brand/15" />
            <span className="text-xs font-bold uppercase tracking-wider text-brand/55">or</span>
            <span className="h-px flex-1 bg-brand/15" />
          </div>

          <button
            type="button"
            disabled={busy || googleBusy}
            onClick={() => void handleGoogleLogin()}
            className="flex h-12 w-full items-center justify-center gap-3 rounded-2xl border-2 border-brand/20 bg-white px-4 text-base font-extrabold text-ink transition active:scale-[0.99] disabled:opacity-60"
          >
            <GoogleIcon />
            <span>{googleBusy ? 'Opening Google…' : 'Continue with Google'}</span>
          </button>
        </div>
      )}

      {step === 'otp' && (
        <div className="mt-8">
          <div className="mb-5 flex items-center justify-center gap-2">
            <span className="max-w-[260px] truncate text-base font-extrabold text-brand">{normalizedEmail}</span>
            <button
              type="button"
              onClick={editEmail}
              aria-label="Edit email address"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 border-brand/15 text-brand"
            >
              <Pencil size={16} />
            </button>
          </div>
          <OtpBoxes
            value={code}
            onChange={(v) => {
              setError('');
              setCode(v);
            }}
            disabled={busy}
          />
          <button
            type="button"
            disabled={code.length !== 6 || busy}
            onClick={() => void verifyCode(code)}
            className="btn-primary mt-5 w-full text-lg"
          >
            {busy ? 'Verifying…' : 'Verify OTP'}
          </button>
          <p className="mt-4 text-center text-base text-brand/80">
            {timer > 0 ? (
              <>
                Resend code in{' '}
                <span className="font-extrabold">
                  {Math.floor(timer / 60)}:{String(timer % 60).padStart(2, '0')}
                </span>
              </>
            ) : (
              <button
                type="button"
                onClick={() => void sendOtpRequest(normalizedEmail, false)}
                disabled={busy}
                className="font-extrabold text-brand underline"
              >
                Resend OTP
              </button>
            )}
          </p>
        </div>
      )}

      {error && (
        <p role="alert" className="mt-4 rounded-xl border-2 border-brand/20 px-4 py-3 text-center text-base font-semibold text-ink">
          {error}
        </p>
      )}
    </div>
  );
}
