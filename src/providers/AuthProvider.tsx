import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api } from '@/lib/api';
import { signOutUser, watchAuth } from '@/lib/phoneAuth';
import type { Profile } from '@/lib/types';

interface AuthState {
  ready: boolean;
  signedIn: boolean;
  phone: string | null;
  profile: Profile | null;
  refresh: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const [phone, setPhone] = useState<string | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);

  const loadProfile = useCallback(async () => {
    try {
      const result = await api<{ profile: Profile | null; phone: string }>('/api/me');
      setProfile(result.profile);
      setPhone(result.phone);
    } catch {
      setProfile(null);
    }
  }, []);

  useEffect(() => {
    return watchAuth((user) => {
      void (async () => {
        if (!user) {
          setSignedIn(false);
          setPhone(null);
          setProfile(null);
          setReady(true);
          return;
        }
        setSignedIn(true);
        setPhone(user.phone);
        await loadProfile();
        setReady(true);
      })();
    });
  }, [loadProfile]);

  const signOut = useCallback(async () => {
    await signOutUser();
    setSignedIn(false);
    setProfile(null);
    setPhone(null);
  }, []);

  const value = useMemo<AuthState>(
    () => ({ ready, signedIn, phone, profile, refresh: loadProfile, signOut }),
    [ready, signedIn, phone, profile, loadProfile, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
