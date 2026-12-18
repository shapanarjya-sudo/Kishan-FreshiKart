import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import { getAuth, type Auth } from 'firebase/auth';
import { ensurePublicConfig, getPublicConfig, isFirebaseConfigured } from './publicConfig';

export async function ensureFirebaseApp(): Promise<FirebaseApp | null> {
  await ensurePublicConfig();
  if (!isFirebaseConfigured()) return null;
  const { firebase } = getPublicConfig();
  return getApps().length ? getApp() : initializeApp(firebase);
}

export function firebaseApp(): FirebaseApp {
  if (!isFirebaseConfigured()) {
    throw new Error('Firebase configuration is missing. Check environment variables.');
  }
  const { firebase } = getPublicConfig();
  return getApps().length ? getApp() : initializeApp(firebase);
}

export function firebaseAuth(): Auth {
  const auth = getAuth(firebaseApp());
  auth.languageCode = 'en';
  return auth;
}

export async function ensureFirebaseAuth(): Promise<Auth | null> {
  const app = await ensureFirebaseApp();
  if (!app) return null;
  const auth = getAuth(app);
  auth.languageCode = 'en';
  return auth;
}
