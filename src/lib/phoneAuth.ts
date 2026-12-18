import { Capacitor } from '@capacitor/core';
import {
  RecaptchaVerifier,
  onAuthStateChanged,
  signInWithPhoneNumber,
  signOut as webSignOut,
  type ConfirmationResult,
} from 'firebase/auth';
import { ensureFirebaseAuth, firebaseAuth } from './firebase';

export interface AuthUser {
  uid: string;
  phone: string;
}

let confirmation: ConfirmationResult | null = null;
let verifier: RecaptchaVerifier | null = null;
let nativeVerificationId: string | null = null;

export function isNativeApp(): boolean {
  return Capacitor.isNativePlatform();
}

async function nativePlugin() {
  const mod = await import('@capacitor-firebase/authentication');
  return mod.FirebaseAuthentication;
}

export function mapAuthError(error: unknown): string {
  const code = (error as { code?: string } | null)?.code ?? '';
  const message = (error as { message?: string } | null)?.message ?? '';
  const text = `${code} ${message}`;
  if (text.includes('invalid-phone-number')) return 'This phone number is not valid. Please check it.';
  if (text.includes('too-many-requests')) return 'Too many attempts. Please wait a few minutes and try again.';
  if (text.includes('invalid-verification-code')) return 'That code is not correct. Please try again.';
  if (text.includes('code-expired') || text.includes('session-expired')) return 'This code has expired. Please request a new one.';
  if (text.includes('network')) return 'No internet connection. Please check your network.';
  if (text.includes('captcha') || text.includes('app-not-authorized')) return 'Could not verify this device. Please try again.';
  if (text.includes('missing')) return message;
  return 'Could not complete verification. Please try again.';
}

function resetVerifier(): void {
  if (verifier) {
    try {
      verifier.clear();
    } catch {
      /* already cleared */
    }
    verifier = null;
  }
}

/** Sends an SMS OTP to +91<phone10>. On the web it needs an empty element with the given id for the invisible reCAPTCHA. */
export async function sendOtp(phone10: string, recaptchaContainerId: string): Promise<void> {
  const phoneNumber = `+91${phone10}`;
  if (isNativeApp()) {
    const plugin = await nativePlugin();
    await plugin.removeAllListeners();
    const codeSent = new Promise<string>((resolve, reject) => {
      void plugin.addListener('phoneCodeSent', (event) => resolve(event.verificationId));
      void plugin.addListener('phoneVerificationFailed', (event) => reject(new Error(event.message)));
    });
    await plugin.signInWithPhoneNumber({ phoneNumber });
    nativeVerificationId = await codeSent;
    return;
  }

  const auth = await ensureFirebaseAuth();
  if (!auth) throw new Error('Phone authentication is not configured yet.');

  resetVerifier();
  const container = document.getElementById(recaptchaContainerId);
  if (!container) throw new Error('Verification area is missing.');
  container.innerHTML = '';
  verifier = new RecaptchaVerifier(auth, container, { size: 'invisible' });
  try {
    confirmation = await signInWithPhoneNumber(auth, phoneNumber, verifier);
  } catch (error) {
    resetVerifier();
    throw error;
  }
}

export async function verifyOtp(code: string): Promise<void> {
  if (isNativeApp()) {
    if (!nativeVerificationId) throw new Error('Please request a new code.');
    const plugin = await nativePlugin();
    await plugin.confirmVerificationCode({ verificationId: nativeVerificationId, verificationCode: code });
    return;
  }
  if (!confirmation) throw new Error('Please request a new code.');
  await confirmation.confirm(code);
}

export function cancelOtp(): void {
  confirmation = null;
  nativeVerificationId = null;
  resetVerifier();
}

export async function getIdToken(): Promise<string | null> {
  if (isNativeApp()) {
    const plugin = await nativePlugin();
    const current = await plugin.getCurrentUser();
    if (!current.user) return null;
    const result = await plugin.getIdToken();
    return result.token;
  }
  const auth = await ensureFirebaseAuth();
  if (!auth) return null;
  const user = auth.currentUser;
  return user ? user.getIdToken() : null;
}

export async function signOutUser(): Promise<void> {
  cancelOtp();
  if (isNativeApp()) {
    const plugin = await nativePlugin();
    await plugin.signOut();
    return;
  }
  try {
    await webSignOut(firebaseAuth());
  } catch {
    /* not initialized */
  }
}

/** Calls back with the current user (or null) now and whenever the sign-in state changes. Returns an unsubscribe function. */
export function watchAuth(callback: (user: AuthUser | null) => void): () => void {
  if (isNativeApp()) {
    let active = true;
    let remove: (() => Promise<void>) | null = null;
    void (async () => {
      const plugin = await nativePlugin();
      const current = await plugin.getCurrentUser();
      if (active) {
        callback(current.user?.phoneNumber ? { uid: current.user.uid, phone: current.user.phoneNumber } : null);
      }
      const handle = await plugin.addListener('authStateChange', (change) => {
        if (!active) return;
        callback(change.user?.phoneNumber ? { uid: change.user.uid, phone: change.user.phoneNumber } : null);
      });
      remove = () => handle.remove();
      if (!active) await remove();
    })();
    return () => {
      active = false;
      if (remove) void remove();
    };
  }

  let active = true;
  let unsub: (() => void) | null = null;
  void (async () => {
    const auth = await ensureFirebaseAuth();
    if (!active) return;
    if (!auth) {
      callback(null);
      return;
    }
    unsub = onAuthStateChanged(auth, (user) => {
      callback(user && user.phoneNumber ? { uid: user.uid, phone: user.phoneNumber } : null);
    });
  })();

  return () => {
    active = false;
    if (unsub) unsub();
  };
}
