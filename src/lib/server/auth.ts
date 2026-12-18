import type { Request } from 'express';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import type { Profile, Role } from '../types';
import { db } from './supabaseAdmin';
import { HttpError } from './http';

const JWKS = createRemoteJWKSet(
  new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'),
);

export interface VerifiedToken {
  uid: string;
  phone: string;
}

function getFirebaseProjectId(): string {
  return (
    process.env.FIREBASE_PROJECT_ID ||
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ||
    process.env.VITE_FIREBASE_PROJECT_ID ||
    ''
  ).trim();
}

/** Verifies the Firebase ID token sent as `Authorization: Bearer <token>`. */
export async function verifyToken(req: Request): Promise<VerifiedToken> {
  const authHeader = req.header('authorization') ?? '';
  const match = /^Bearer (.+)$/.exec(authHeader);
  if (!match) throw new HttpError(401, 'Please log in to continue.');

  const projectId = getFirebaseProjectId();
  if (!projectId) throw new Error('Firebase project is not configured.');

  try {
    const { payload } = await jwtVerify(match[1], JWKS, {
      issuer: `https://securetoken.google.com/${projectId}`,
      audience: projectId,
    });
    const phone = payload.phone_number;
    if (typeof payload.sub !== 'string' || !payload.sub || typeof phone !== 'string' || !phone) {
      throw new Error('Missing claims');
    }
    return { uid: payload.sub, phone };
  } catch {
    throw new HttpError(401, 'Your session has expired. Please log in again.');
  }
}

function adminPhones(): string[] {
  return (process.env.ADMIN_PHONES ?? '')
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
}

/**
 * Finds the profile for a verified token. Links employee accounts that an admin created
 * by phone number, and promotes numbers listed in ADMIN_PHONES to admin.
 */
export async function loadProfile(token: VerifiedToken): Promise<Profile | null> {
  const client = db();
  let profile: Profile | null = null;

  const byUid = await client.from('profiles').select('*').eq('firebase_uid', token.uid).maybeSingle();
  profile = (byUid.data as Profile | null) ?? null;

  if (!profile) {
    const byPhone = await client.from('profiles').select('*').eq('phone', token.phone).maybeSingle();
    if (byPhone.data) {
      const linked = await client
        .from('profiles')
        .update({ firebase_uid: token.uid })
        .eq('id', (byPhone.data as Profile).id)
        .select('*')
        .single();
      profile = (linked.data as Profile | null) ?? null;
    }
  }

  if (adminPhones().includes(token.phone)) {
    if (!profile) {
      const created = await client
        .from('profiles')
        .insert({ firebase_uid: token.uid, phone: token.phone, name: 'Admin', role: 'admin' })
        .select('*')
        .single();
      return (created.data as Profile | null) ?? null;
    }
    if (profile.role !== 'admin') {
      const promoted = await client.from('profiles').update({ role: 'admin' }).eq('id', profile.id).select('*').single();
      return (promoted.data as Profile | null) ?? profile;
    }
  }

  return profile;
}

/** Returns the signed-in profile or throws 401/403. Pass roles to restrict access. */
export async function requireProfile(req: Request, roles?: Role[]): Promise<Profile> {
  const token = await verifyToken(req);
  const profile = await loadProfile(token);
  if (!profile || !profile.name) throw new HttpError(403, 'Please complete your profile first.');
  if (roles && !roles.includes(profile.role)) throw new HttpError(403, 'You do not have access to this.');
  return profile;
}
