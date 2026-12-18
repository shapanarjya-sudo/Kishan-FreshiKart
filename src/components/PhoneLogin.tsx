import { ArrowRight, MapPin, Pencil } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api, errorMessage } from '@/lib/api';
import { displayPhone } from '@/lib/format';
import { cancelOtp, mapAuthError, sendOtp, verifyOtp } from '@/lib/phoneAuth';
import { useAuth } from '@/providers/AuthProvider';
import { MapPickerLoader, type PickedLocation } from './MapPickerLoader';
import { OtpBoxes } from './OtpBoxes';

interface Props {
  onComplete: () => void;
  heading?: string;
  subheading?: string;
}

type Step = 'phone' | 'otp' | 'profile';

const RECAPTCHA_ID = 'freshikart-recaptcha';
const RESEND_SECONDS = 30;

export function PhoneLogin({ onComplete, heading = 'Log in to Freshikart', subheading = 'Enter your mobile number to get an OTP' }: Props) {
  const { ready, signedIn, profile, phone: authPhone, refresh } = useAuth();
  const [step, setStep] = useState<Step>('phone');
  const [digits, setDigits] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [timer, setTimer] = useState(0);
  const lastSent = useRef('');
  const verifying = useRef(false);

  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [mapOpen, setMapOpen] = useState(false);

  useEffect(() => {
    if (!ready || !signedIn) return;
    if (profile) onComplete();
    else setStep('profile');
  }, [ready, signedIn, profile, onComplete]);

  useEffect(() => {
    if (timer <= 0) return;
    const id = window.setTimeout(() => setTimer((t) => t - 1), 1000);
    return () => window.clearTimeout(id);
  }, [timer]);

  const valid = /^[6-9]\d{9}$/.test(digits);

  const send = useCallback(async (number: string) => {
    setBusy(true);
    setError('');
    lastSent.current = number;
    try {
      await sendOtp(number, RECAPTCHA_ID);
      setCode('');
      setStep('otp');
      setTimer(RESEND_SECONDS);
    } catch (e) {
      setError(mapAuthError(e));
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    if (step === 'phone' && valid && !busy && lastSent.current !== digits) void send(digits);
  }, [digits, valid, step, busy, send]);

  const confirm = useCallback(async (value: string) => {
    if (verifying.current) return;
    verifying.current = true;
    setBusy(true);
    setError('');
    try {
      await verifyOtp(value);
    } catch (e) {
      setError(mapAuthError(e));
      setCode('');
    } finally {
      verifying.current = false;
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    if (step === 'otp' && code.length === 6) void confirm(code);
  }, [code, step, confirm]);

  function editNumber() {
    cancelOtp();
    lastSent.current = '';
    setCode('');
    setError('');
    setStep('phone');
  }

  async function saveProfile() {
    setBusy(true);
    setError('');
    try {
      await api('/api/me', {
        method: 'POST',
        body: { name, address, lat: coords?.lat ?? null, lng: coords?.lng ?? null },
      });
      await refresh();
    } catch (e) {
      setError(errorMessage(e));
      setBusy(false);
    }
  }

  function onPicked(location: PickedLocation) {
    setAddress(location.address);
    setCoords({ lat: location.lat, lng: location.lng });
    setMapOpen(false);
  }

  const canSave = name.trim().length >= 2 && address.trim().length >= 5 && !busy;

  return (
    <div className="px-6 pb-10">
      <div id={RECAPTCHA_ID} />
      <div className="flex flex-col items-center pt-10 text-center">
        <img src="/logo.png" alt="Freshikart" className="h-24 w-24 rounded-3xl" />
        <h1 className="mt-5 text-3xl font-extrabold text-brand">
          {step === 'profile' ? 'Tell us about you' : heading}
        </h1>
        <p className="mt-1 text-base text-brand/75">
          {step === 'phone' && subheading}
          {step === 'otp' && 'Enter the 6-digit code sent by SMS'}
          {step === 'profile' && 'We need these details to deliver your order'}
        </p>
      </div>

      {step === 'phone' && (
        <div className="mt-8">
          <label htmlFor="phone-input" className="mb-2 block text-sm font-bold text-brand">
            Mobile number
          </label>
          <div className="flex items-center gap-2 rounded-2xl border-2 border-brand/25 px-4 py-3 focus-within:border-brand">
            <span className="text-xl font-extrabold text-brand">+91</span>
            <input
              id="phone-input"
              type="tel"
              inputMode="numeric"
              autoComplete="tel-national"
              placeholder="10-digit mobile number"
              value={digits}
              onChange={(e) => {
                setError('');
                setDigits(e.target.value.replace(/\D/g, '').slice(0, 10));
              }}
              className="w-full bg-transparent text-xl font-bold tracking-wider text-ink placeholder:text-base placeholder:font-normal placeholder:tracking-normal placeholder:text-brand/45 focus:outline-none"
            />
          </div>
          {digits.length === 10 && !valid && (
            <p className="mt-2 text-sm font-semibold text-ink">Enter a valid Indian mobile number.</p>
          )}
          <button type="button" disabled={!valid || busy} onClick={() => void send(digits)} className="btn-primary mt-5 w-full text-lg">
            {busy ? 'Sending OTP…' : 'Continue'}
            {!busy && <ArrowRight size={20} />}
          </button>
        </div>
      )}

      {step === 'otp' && (
        <div className="mt-8">
          <div className="mb-5 flex items-center justify-center gap-2">
            <span className="text-lg font-extrabold text-brand">{displayPhone(`+91${digits}`)}</span>
            <button
              type="button"
              onClick={editNumber}
              aria-label="Edit phone number"
              className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-brand/15 text-brand"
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
          <button type="button" disabled={code.length !== 6 || busy} onClick={() => void confirm(code)} className="btn-primary mt-5 w-full text-lg">
            {busy ? 'Verifying…' : 'Continue'}
          </button>
          <p className="mt-4 text-center text-base text-brand/80">
            {timer > 0 ? (
              <>
                Resend code in <span className="font-extrabold">0:{String(timer).padStart(2, '0')}</span>
              </>
            ) : (
              <button type="button" onClick={() => void send(digits)} disabled={busy} className="font-extrabold text-brand underline">
                Resend OTP
              </button>
            )}
          </p>
        </div>
      )}

      {step === 'profile' && (
        <div className="mt-8 space-y-4">
          <label className="block">
            <span className="mb-1 block text-sm font-bold text-brand">Name</span>
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Your full name" autoComplete="name" className="field" />
          </label>
          <label className="block">
            <span className="mb-1 block text-sm font-bold text-brand">Phone</span>
            <input value={authPhone ? displayPhone(authPhone) : `+91 ${digits}`} readOnly className="field bg-brand/5 font-bold" />
          </label>
          <label className="block">
            <span className="mb-1 block text-sm font-bold text-brand">Address</span>
            <div className="flex items-stretch gap-2">
              <textarea
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                rows={3}
                placeholder="House, street, area, Pokaran"
                autoComplete="street-address"
                className="field resize-none"
              />
              <button
                type="button"
                onClick={() => setMapOpen(true)}
                aria-label="Pick address on map"
                className="flex w-14 shrink-0 items-center justify-center rounded-xl bg-brand text-white active:scale-95"
              >
                <MapPin size={24} />
              </button>
            </div>
          </label>
          <button type="button" disabled={!canSave} onClick={() => void saveProfile()} className="btn-primary w-full text-lg">
            {busy ? 'Saving…' : 'Save and continue'}
          </button>
        </div>
      )}

      {error && (
        <p role="alert" className="mt-4 rounded-xl border-2 border-brand/20 px-4 py-3 text-center text-base font-semibold text-ink">
          {error}
        </p>
      )}
      {mapOpen && <MapPickerLoader initial={coords} onClose={() => setMapOpen(false)} onDone={onPicked} />}
    </div>
  );
}
