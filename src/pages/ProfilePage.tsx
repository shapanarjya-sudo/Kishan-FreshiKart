import { Camera, LogOut, MapPin } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AboutCard } from '@/components/AboutCard';
import { CustomerHeader } from '@/components/CustomerHeader';
import { MapPickerLoader, type PickedLocation } from '@/components/MapPickerLoader';
import { RefundSection } from '@/components/RefundSection';
import { api, errorMessage } from '@/lib/api';
import { displayPhone } from '@/lib/format';
import { uploadImage } from '@/lib/upload';
import { useAuth } from '@/providers/AuthProvider';
import { useToast } from '@/providers/ToastProvider';

export default function ProfilePage() {
  const { ready, signedIn, profile, refresh, signOut } = useAuth();
  const toast = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [mapOpen, setMapOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!profile) return;
    setName(profile.name);
    setPhone(profile.phone ? displayPhone(profile.phone) : '');
    setEmail(profile.email ?? '');
    setAddress(profile.address ?? '');
    setCoords(profile.lat !== null && profile.lng !== null ? { lat: profile.lat, lng: profile.lng } : null);
  }, [profile]);

  async function save() {
    setSaving(true);
    setError('');
    try {
      const payload: Record<string, unknown> = {
        name,
        phone: phone.trim() || null,
        address,
        lat: coords?.lat ?? null,
        lng: coords?.lng ?? null,
      };
      if (!profile?.email) payload.email = email || null;
      await api('/api/me', {
        method: 'POST',
        body: payload,
      });
      await refresh();
      toast.show('Profile saved');
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  async function changeAvatar(file: File | undefined) {
    if (!file) return;
    setUploading(true);
    setError('');
    try {
      const url = await uploadImage('avatars', file);
      await api('/api/me', { method: 'POST', body: { avatar_url: url } });
      await refresh();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setUploading(false);
    }
  }

  function picked(location: PickedLocation) {
    setAddress(location.address);
    setCoords({ lat: location.lat, lng: location.lng });
    setMapOpen(false);
  }

  const emailLocked = Boolean(profile?.email);
  const dirty =
    !!profile &&
    (name.trim() !== profile.name ||
      phone.trim() !== (profile.phone ? displayPhone(profile.phone) : '') ||
      (!emailLocked && (email.trim() || '') !== (profile.email ?? '')) ||
      address.trim() !== (profile.address ?? '') ||
      (coords?.lat ?? null) !== profile.lat ||
      (coords?.lng ?? null) !== profile.lng);

  return (
    <main className="mx-auto min-h-dvh w-full max-w-md bg-white pb-36">
      <CustomerHeader />
      <h1 className="px-4 pb-3 pt-1 text-2xl font-extrabold text-brand">Profile</h1>
      <div className="space-y-5 px-4">
        {!ready ? (
          <div className="skeleton h-72" />
        ) : !signedIn || !profile ? (
          <section className="rounded-3xl border-2 border-brand/10 p-6 text-center">
            <p className="text-xl font-extrabold text-brand">Log in to manage your account</p>
            <p className="mt-1 text-brand/70">Save your address, track orders and request refunds.</p>
            <Link to="/login?next=/profile" className="btn-primary mt-5">
              Log in
            </Link>
          </section>
        ) : (
          <>
            <section className="rounded-3xl border-2 border-brand/10 bg-white p-4">
              <div className="flex flex-col items-center">
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  aria-label="Change profile picture"
                  className="relative h-24 w-24 overflow-hidden rounded-full border-4 border-brand/15 bg-brand/10"
                >
                  {profile.avatar_url ? (
                    <img src={profile.avatar_url} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <span className="flex h-full w-full items-center justify-center text-4xl font-extrabold text-brand">
                      {profile.name.charAt(0).toUpperCase()}
                    </span>
                  )}
                  <span className="absolute inset-x-0 bottom-0 flex justify-center bg-brand/85 py-1 text-white">
                    <Camera size={16} />
                  </span>
                </button>
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="sr-only"
                  onChange={(e) => void changeAvatar(e.target.files?.[0])}
                />
                {uploading && <p className="mt-2 text-sm font-bold text-brand">Uploading…</p>}
              </div>
              <div className="mt-4 space-y-3">
                <label className="block">
                  <span className="mb-1 block text-sm font-bold text-brand">Name</span>
                  <input value={name} onChange={(e) => setName(e.target.value)} className="field" autoComplete="name" />
                </label>
                <label className="block">
                  <span className="mb-1 block text-sm font-bold text-brand">Email</span>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    readOnly={emailLocked}
                    placeholder="For live order updates"
                    className={`field ${emailLocked ? 'bg-brand/5 font-bold' : ''}`}
                    autoComplete="email"
                  />
                  {emailLocked && (
                    <span className="mt-1 block text-xs font-semibold text-brand/70">
                      Your email address is your login, so it cannot be changed here.
                    </span>
                  )}
                </label>
                <label className="block">
                  <span className="mb-1 block text-sm font-bold text-brand">Phone</span>
                  <input
                    type="tel"
                    inputMode="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="10-digit mobile number for delivery"
                    className="field"
                    autoComplete="tel"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-sm font-bold text-brand">Address</span>
                  <div className="flex items-stretch gap-2">
                    <textarea value={address} onChange={(e) => setAddress(e.target.value)} rows={3} className="field resize-none" autoComplete="street-address" />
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
              </div>
              {error && <p role="alert" className="mt-3 text-sm font-bold text-ink">{error}</p>}
              <button
                type="button"
                onClick={() => void save()}
                disabled={saving || !dirty || name.trim().length < 2 || address.trim().length < 5}
                className="btn-primary mt-4 w-full"
              >
                {saving ? 'Saving…' : 'Save changes'}
              </button>
            </section>
            <RefundSection />
          </>
        )}
        <AboutCard />
        {signedIn && profile && (
          <button type="button" onClick={() => void signOut()} className="btn-outline w-full">
            <LogOut size={18} /> Log out
          </button>
        )}
      </div>
      {mapOpen && <MapPickerLoader initial={coords} onClose={() => setMapOpen(false)} onDone={picked} />}
    </main>
  );
}
