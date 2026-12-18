import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { ApiError, api } from '@/lib/api';
import { ensureSupabase } from '@/lib/supabaseClient';
import type { Profile } from '@/lib/types';

interface AuthState {
  ready: boolean;
  signedIn: boolean;
  email: string | null;
  phone: string | null;
  profile: Profile | null;
  refresh: () => Promise<Profile | null>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const [email, setEmail] = useState<string | null>(null);
  const [phone, setPhone] = useState<string | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);

  const loadProfile = useCallback(async (): Promise<Profile | null> => {
    try {
      const result = await api<{ profile: Profile | null; email: string | null; phone: string | null }>('/api/me');
      if (result.profile) {
        setSignedIn(true);
        setProfile(result.profile);
        setEmail(result.email ?? result.profile.email ?? null);
        setPhone(result.phone ?? result.profile.phone ?? null);
        return result.profile;
      }
      setSignedIn(false);
      setProfile(null);
      setEmail(null);
      setPhone(null);
      return null;
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        setSignedIn(false);
        setProfile(null);
        setEmail(null);
        setPhone(null);
      }
      return null;
    }
  }, []);

  useEffect(() => {
    let active = true;
    void (async () => {
      await loadProfile();
      if (active) setReady(true);
    })();
    return () => {
      active = false;
    };
  }, [loadProfile]);

  const signOut = useCallback(async () => {
    await api('/api/auth/logout', { method: 'POST' }).catch(() => undefined);
    const supabase = await ensureSupabase().catch(() => null);
    await supabase?.auth.signOut().catch(() => undefined);
    setSignedIn(false);
    setProfile(null);
    setEmail(null);
    setPhone(null);
  }, []);

  const value = useMemo<AuthState>(
    () => ({ ready, signedIn, email, phone, profile, refresh: loadProfile, signOut }),
    [ready, signedIn, email, phone, profile, loadProfile, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
