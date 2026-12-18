import crypto from 'crypto';
import type { Request, Response } from 'express';
import { SignJWT, jwtVerify } from 'jose';
import type { Profile, Role } from '../types';
import { HttpError, sanitizeText } from './http';
import { db } from './supabaseAdmin';

export const SESSION_COOKIE_NAME = 'fk_session';
const SESSION_TTL_SECONDS = 30 * 24 * 60 * 60; // 30 days
const SESSION_ISSUER = 'freshikart';

let fallbackSecret: Uint8Array | null = null;

function sessionSecret(): Uint8Array {
  const configured = process.env.SESSION_SECRET?.trim();
  if (configured && configured.length >= 16) {
    return new TextEncoder().encode(configured);
  }
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (serviceKey) {
    return new Uint8Array(crypto.createHash('sha256').update(`fk-session-v1:${serviceKey}`).digest());
  }
  if (!fallbackSecret) {
    fallbackSecret = new Uint8Array(crypto.randomBytes(32));
  }
  return fallbackSecret;
}

export interface SessionClaims {
  profileId: string;
  email: string | null;
  phone: string | null;
}

export function getAllowedOrigins(): Set<string> {
  const list = new Set<string>([
    'http://localhost:3000',
    'https://localhost',
    'http://localhost',
    'capacitor://localhost',
  ]);
  for (const val of [process.env.APP_URL, process.env.NEXT_PUBLIC_SITE_URL, process.env.CAP_SERVER_URL]) {
    if (val) {
      try {
        list.add(new URL(val).origin);
      } catch {
        /* ignore malformed URL */
      }
    }
  }
  return list;
}

function requestOrigin(req: Request): string | null {
  const protoHeader = req.header('x-forwarded-proto')?.split(',')[0]?.trim();
  const hostHeader = req.header('x-forwarded-host')?.split(',')[0]?.trim() || req.header('host')?.trim();
  if (!hostHeader) return null;
  const proto = protoHeader || req.protocol || 'https';
  try {
    return new URL(`${proto}://${hostHeader}`).origin;
  } catch {
    return null;
  }
}

/**
 * Defense-in-depth CSRF check for cookie-authenticated state-changing requests
 * (since SameSite=None is required inside cross-origin preview iframes).
 */
export function assertTrustedOrigin(req: Request): void {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return;

  const originHeader = req.header('origin');
  const refererHeader = req.header('referer');
  let candidate: string | null = null;
  if (originHeader) {
    try {
      candidate = new URL(originHeader).origin;
    } catch {
      throw new HttpError(403, 'Invalid request origin.');
    }
  } else if (refererHeader) {
    try {
      candidate = new URL(refererHeader).origin;
    } catch {
      throw new HttpError(403, 'Invalid request origin.');
    }
  }

  if (!candidate) {
    // Require custom fetch header if neither Origin nor Referer is present.
    if (req.header('x-requested-with') !== 'fetch') {
      throw new HttpError(403, 'Request blocked for security.');
    }
    return;
  }

  const allowed = getAllowedOrigins();
  const current = requestOrigin(req);
  if (current) allowed.add(current);

  if (!allowed.has(candidate)) {
    throw new HttpError(403, 'Cross-site request blocked.');
  }
}

export function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    try {
      result[key] = decodeURIComponent(val);
    } catch {
      result[key] = val;
    }
  }
  return result;
}

export async function setSessionCookie(res: Response, profile: Profile): Promise<void> {
  const token = await new SignJWT({
    email: profile.email ?? null,
    phone: profile.phone ?? null,
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuer(SESSION_ISSUER)
    .setSubject(profile.id)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_TTL_SECONDS}s`)
    .sign(sessionSecret());

  res.cookie(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure: true,
    sameSite: 'none',
    path: '/',
    maxAge: SESSION_TTL_SECONDS * 1000,
  });
}

export function clearSessionCookie(res: Response): void {
  res.clearCookie(SESSION_COOKIE_NAME, {
    httpOnly: true,
    secure: true,
    sameSite: 'none',
    path: '/',
  });
}

export async function verifySession(req: Request): Promise<SessionClaims> {
  const cookies = parseCookies(req.header('cookie'));
  const token = cookies[SESSION_COOKIE_NAME];
  if (!token) throw new HttpError(401, 'Please log in to continue.');

  try {
    const { payload } = await jwtVerify(token, sessionSecret(), { issuer: SESSION_ISSUER });
    if (typeof payload.sub !== 'string' || !payload.sub) {
      throw new Error('Missing subject');
    }
    return {
      profileId: payload.sub,
      email: typeof payload.email === 'string' ? payload.email : null,
      phone: typeof payload.phone === 'string' ? payload.phone : null,
    };
  } catch {
    throw new HttpError(401, 'Your session has expired. Please log in again.');
  }
}

function adminEmails(): Set<string> {
  return new Set(
    (process.env.ADMIN_EMAILS ?? '')
      .split(',')
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean),
  );
}

function defaultNameFromEmail(email: string): string {
  const local = email.split('@')[0] ?? 'Customer';
  const cleaned = sanitizeText(local.replace(/[._-]+/g, ' ')).trim();
  if (cleaned.length < 2) return 'Customer';
  const titled = cleaned
    .split(' ')
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(' ');
  return titled.slice(0, 60) || 'Customer';
}

function safeAvatarUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString().slice(0, 600);
    }
  } catch {
    /* ignore malformed URL */
  }
  return null;
}

export async function hashOtp(otp: string): Promise<string> {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = await new Promise<Buffer>((resolve, reject) => {
    crypto.scrypt(otp, salt, 32, (err, buf) => (err ? reject(err) : resolve(buf)));
  });
  return `${salt}:${derived.toString('hex')}`;
}

export async function verifyOtpHash(otp: string, storedHash: string): Promise<boolean> {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  const expected = Buffer.from(expectedHex, 'hex');
  const derived = await new Promise<Buffer>((resolve, reject) => {
    crypto.scrypt(otp, salt, expected.length, (err, buf) => (err ? reject(err) : resolve(buf)));
  });
  if (expected.length !== derived.length) return false;
  return crypto.timingSafeEqual(expected, derived);
}

export async function loadProfileById(profileId: string): Promise<Profile | null> {
  const res = await db().from('profiles').select('*').eq('id', profileId).maybeSingle();
  return (res.data as Profile | null) ?? null;
}

/**
 * Finds or creates a Supabase profile record for a verified email (from Email OTP or Google OAuth).
 * Promotes emails listed in ADMIN_EMAILS to admin and ensures a non-empty name so /api/me succeeds immediately.
 */
export async function findOrCreateProfileByEmail(
  rawEmail: string,
  opts: { name?: string | null; avatarUrl?: string | null } = {},
): Promise<Profile> {
  const email = rawEmail.trim().toLowerCase();
  const isAdmin = adminEmails().has(email);
  const client = db();

  const existingRes = await client.from('profiles').select('*').ilike('email', email).maybeSingle();
  let profile = (existingRes.data as Profile | null) ?? null;
  const now = new Date().toISOString();

  if (profile) {
    const patch: Record<string, unknown> = { last_login: now, last_seen: now };
    if (isAdmin && profile.role !== 'admin') patch.role = 'admin';
    if (!profile.name?.trim()) {
      const candidate = opts.name ? sanitizeText(opts.name).slice(0, 60) : '';
      patch.name = candidate.length >= 2 ? candidate : defaultNameFromEmail(email);
    }
    if (!profile.avatar_url && opts.avatarUrl) {
      const avatar = safeAvatarUrl(opts.avatarUrl);
      if (avatar) patch.avatar_url = avatar;
    }
    if (profile.email !== email) patch.email = email;

    const updated = await client.from('profiles').update(patch).eq('id', profile.id).select('*').single();
    if (updated.data) return updated.data as Profile;
    return profile;
  }

  const candidateName = opts.name ? sanitizeText(opts.name).slice(0, 60) : '';
  const name = candidateName.length >= 2 ? candidateName : defaultNameFromEmail(email);
  const avatarUrl = safeAvatarUrl(opts.avatarUrl);

  const inserted = await client
    .from('profiles')
    .insert({
      email,
      phone: null,
      name,
      avatar_url: avatarUrl,
      role: isAdmin ? 'admin' : 'customer',
      last_login: now,
      last_seen: now,
    })
    .select('*')
    .single();

  if (inserted.error || !inserted.data) {
    throw new HttpError(
      500,
      'Could not create your account. Make sure profiles.phone allows NULL in Supabase.',
    );
  }
  return inserted.data as Profile;
}

/** Returns the signed-in profile or throws 401/403. Pass roles to restrict access. */
export async function requireProfile(req: Request, roles?: Role[]): Promise<Profile> {
  assertTrustedOrigin(req);
  const session = await verifySession(req);
  const profile = await loadProfileById(session.profileId);
  if (!profile) throw new HttpError(401, 'Your session has expired. Please log in again.');
  if (!profile.name) throw new HttpError(403, 'Please complete your profile first.');
  if (roles && !roles.includes(profile.role)) throw new HttpError(403, 'You do not have access to this.');
  return profile;
}
