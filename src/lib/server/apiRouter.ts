import crypto from 'crypto';
import express, { type Router } from 'express';
import { ALLOWED_IMAGE_TYPES, MAX_IMAGE_BYTES, STATUS_LABEL } from '../constants';
import { normalizePhone } from '../format';
import type {
  AppNotification,
  CartLine,
  EmployeeReport,
  EmployeeSummary,
  Order,
  OrderItem,
  OrderStatus,
  Product,
  Profile,
  Refund,
} from '../types';
import { isValidGrams, priceForGrams } from '../weight';
import {
  assertTrustedOrigin,
  clearSessionCookie,
  findOrCreateProfileByEmail,
  hashOtp,
  loadProfileById,
  requireProfile,
  setSessionCookie,
  verifyOtpHash,
  verifySession,
} from './auth';
import { sendEmailAddedEmail, sendStatusEmail } from './email';
import { isOtpMailerConfigured, sendLoginOtpEmail } from './otpMailer';
import {
  HttpError,
  handle,
  isValidBucketUrl,
  num,
  optionalStr,
  readObj,
  str,
  strArray,
  supabaseBaseUrl,
  uuidParam,
} from './http';
import { moveOrder, notifyCustomer } from './orders';
import { isOnline } from './presence';
import { parseProduct } from './products';
import { db } from './supabaseAdmin';

const SESSION_GAP_MS = 10 * 60 * 1000;
const OTP_EXPIRY_MS = 10 * 60 * 1000;
const OTP_COOLDOWN_MS = 60 * 1000;
const OTP_MAX_ATTEMPTS = 5;
const ORDER_STATUSES: OrderStatus[] = ['placed', 'confirmed', 'packing', 'out_for_delivery', 'delivered', 'cancelled'];
const ADMIN_TARGETS: OrderStatus[] = ['confirmed', 'packing', 'out_for_delivery', 'cancelled'];
const EXT_MAP: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

const UPLOAD_RULES: Record<string, { roles: ('customer' | 'employee' | 'admin')[]; folder: (profileId: string, kind: string) => string }> = {
  'product-images': { roles: ['admin'], folder: () => 'products' },
  avatars: { roles: ['customer', 'employee', 'admin'], folder: (id) => id },
  'refund-images': {
    roles: ['customer', 'employee', 'admin'],
    folder: (id, kind) => (kind === 'proof' ? `proofs/${id}` : id),
  },
};

function validEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value);
}

export function createApiRouter(): Router {
  const router = express.Router();

  // Public runtime configuration (public client identifiers ONLY — never secrets)
  router.get('/public-config', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL ?? process.env.VITE_SUPABASE_URL ?? '',
      supabaseAnonKey:
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??
        process.env.VITE_SUPABASE_ANON_KEY ??
        process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
        process.env.VITE_SUPABASE_PUBLISHABLE_KEY ??
        '',
      firebase: {
        apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY ?? process.env.VITE_FIREBASE_API_KEY ?? '',
        authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN ?? process.env.VITE_FIREBASE_AUTH_DOMAIN ?? '',
        projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ?? process.env.VITE_FIREBASE_PROJECT_ID ?? '',
        storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET ?? process.env.VITE_FIREBASE_STORAGE_BUCKET ?? '',
        messagingSenderId:
          process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID ?? process.env.VITE_FIREBASE_MESSAGING_SENDER_ID ?? '',
        appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID ?? process.env.VITE_FIREBASE_APP_ID ?? '',
        measurementId: process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID ?? process.env.VITE_FIREBASE_MEASUREMENT_ID ?? undefined,
      },
    });
  });

  // ---------- Auth (/api/auth/*) ----------
  router.post(
    '/auth/send-otp',
    handle(async (req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      assertTrustedOrigin(req);
      const body = readObj(req);
      const email = str(body.email, 'Email', 5, 160).toLowerCase();
      if (!validEmail(email)) {
        throw new HttpError(400, 'Please enter a valid email address.');
      }

      if (!isOtpMailerConfigured()) {
        throw new HttpError(503, 'Email OTP is not configured yet. Please set GMAIL_USER and GMAIL_APP_PASSWORD.');
      }

      const client = db();
      const existing = await client
        .from('email_otps')
        .select('id, email, last_sent_at')
        .eq('email', email)
        .maybeSingle();

      if (existing.error) {
        console.error('email_otps lookup error', existing.error);
        throw new HttpError(500, 'Email OTP database table is not ready. Please run the email_otps SQL query in Supabase.');
      }

      const nowMs = Date.now();
      if (existing.data?.last_sent_at) {
        const elapsed = nowMs - new Date(existing.data.last_sent_at as string).getTime();
        if (elapsed < OTP_COOLDOWN_MS) {
          const retryAfterSeconds = Math.max(1, Math.ceil((OTP_COOLDOWN_MS - elapsed) / 1000));
          res.status(429).json({
            error: `Please wait ${retryAfterSeconds}s before requesting another code.`,
            retryAfterSeconds,
          });
          return;
        }
      }

      const otp = String(crypto.randomInt(100000, 1000000));
      const otpHash = await hashOtp(otp);
      const nowIso = new Date(nowMs).toISOString();
      const expiresIso = new Date(nowMs + OTP_EXPIRY_MS).toISOString();

      const saved = existing.data
        ? await client
            .from('email_otps')
            .update({ otp_hash: otpHash, expires_at: expiresIso, attempts: 0, last_sent_at: nowIso })
            .eq('id', existing.data.id as string)
            .select('id')
            .single()
        : await client
            .from('email_otps')
            .insert({ email, otp_hash: otpHash, expires_at: expiresIso, attempts: 0, last_sent_at: nowIso })
            .select('id')
            .single();

      if (saved.error || !saved.data) {
        console.error('email_otps save error', saved.error);
        throw new HttpError(500, 'Could not generate a verification code. Please try again.');
      }

      try {
        await sendLoginOtpEmail(email, otp);
      } catch (mailError) {
        console.error('Gmail SMTP send error', mailError);
        // Roll back cooldown lock on SMTP failure so the user can retry immediately.
        if (!existing.data) {
          await client.from('email_otps').delete().eq('id', saved.data.id as string);
        } else {
          await client
            .from('email_otps')
            .update({ last_sent_at: existing.data.last_sent_at as string })
            .eq('id', saved.data.id as string);
        }
        throw new HttpError(502, 'Could not send OTP email right now. Please check Gmail SMTP settings and try again.');
      }

      res.json({ ok: true, cooldownSeconds: Math.round(OTP_COOLDOWN_MS / 1000) });
    }),
  );

  router.post(
    '/auth/verify-otp',
    handle(async (req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      assertTrustedOrigin(req);
      const body = readObj(req);
      const email = str(body.email, 'Email', 5, 160).toLowerCase();
      const otp = str(body.otp, 'OTP', 6, 6);
      if (!validEmail(email)) throw new HttpError(400, 'Please enter a valid email address.');
      if (!/^\d{6}$/.test(otp)) throw new HttpError(400, 'Enter the 6-digit verification code.');

      const client = db();
      const found = await client
        .from('email_otps')
        .select('id, otp_hash, expires_at, attempts')
        .eq('email', email)
        .maybeSingle();

      if (found.error) {
        console.error('email_otps verify lookup error', found.error);
        throw new HttpError(500, 'Email OTP database table is not ready. Please run the email_otps SQL query in Supabase.');
      }
      if (!found.data) {
        throw new HttpError(401, 'No active code found for this email. Please request a new OTP.');
      }

      const row = found.data as { id: string; otp_hash: string; expires_at: string; attempts: number };
      if (new Date(row.expires_at).getTime() <= Date.now()) {
        await client.from('email_otps').delete().eq('id', row.id);
        throw new HttpError(401, 'This OTP has expired. Please request a new one.');
      }
      if (row.attempts >= OTP_MAX_ATTEMPTS) {
        await client.from('email_otps').delete().eq('id', row.id);
        throw new HttpError(429, 'Too many wrong attempts. Please request a new OTP.');
      }

      const matches = await verifyOtpHash(otp, row.otp_hash);
      if (!matches) {
        const nextAttempts = row.attempts + 1;
        if (nextAttempts >= OTP_MAX_ATTEMPTS) {
          await client.from('email_otps').delete().eq('id', row.id);
          throw new HttpError(429, 'Too many wrong attempts. Please request a new OTP.');
        }
        await client.from('email_otps').update({ attempts: nextAttempts }).eq('id', row.id);
        const remaining = OTP_MAX_ATTEMPTS - nextAttempts;
        throw new HttpError(401, `Incorrect code. ${remaining} ${remaining === 1 ? 'attempt' : 'attempts'} left.`);
      }

      // Single-use OTP: delete immediately once verified.
      await client.from('email_otps').delete().eq('id', row.id);

      const profile = await findOrCreateProfileByEmail(email);
      await setSessionCookie(res, profile);
      res.json({ profile, email: profile.email, phone: profile.phone });
    }),
  );

  router.post(
    '/auth/google',
    handle(async (req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      assertTrustedOrigin(req);
      const body = readObj(req);
      const accessToken = str(body.access_token, 'Access token', 10, 8192);

      const { data, error } = await db().auth.getUser(accessToken);
      if (error || !data.user || !data.user.email) {
        throw new HttpError(401, 'Google sign-in could not be verified. Please try again.');
      }

      const provider = data.user.app_metadata?.provider;
      const providers = Array.isArray(data.user.app_metadata?.providers) ? (data.user.app_metadata.providers as string[]) : [];
      if (provider !== 'google' && !providers.includes('google') && !data.user.email_confirmed_at) {
        throw new HttpError(401, 'Please verify your Google email address first.');
      }

      const meta = (data.user.user_metadata ?? {}) as Record<string, unknown>;
      const fullName =
        typeof meta.full_name === 'string'
          ? meta.full_name
          : typeof meta.name === 'string'
            ? meta.name
            : null;
      const avatarUrl =
        typeof meta.avatar_url === 'string'
          ? meta.avatar_url
          : typeof meta.picture === 'string'
            ? meta.picture
            : null;

      const profile = await findOrCreateProfileByEmail(data.user.email, { name: fullName, avatarUrl });
      await setSessionCookie(res, profile);
      res.json({ profile, email: profile.email, phone: profile.phone });
    }),
  );

  router.post(
    '/auth/logout',
    handle(async (req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      assertTrustedOrigin(req);
      clearSessionCookie(res);
      res.json({ ok: true });
    }),
  );

  // ---------- Profile (/api/me) ----------
  router.get(
    '/me',
    handle(async (req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      const session = await verifySession(req);
      const profile = await loadProfileById(session.profileId);
      if (!profile) {
        clearSessionCookie(res);
        throw new HttpError(401, 'Your session has expired. Please log in again.');
      }
      const now = Date.now();
      const lastSeen = profile.last_seen ? new Date(profile.last_seen).getTime() : 0;
      const patch: Record<string, string> = { last_seen: new Date(now).toISOString() };
      if (now - lastSeen > SESSION_GAP_MS) patch.last_login = new Date(now).toISOString();
      const updated = await db().from('profiles').update(patch).eq('id', profile.id).select('*').single();
      const current = (updated.data as Profile | null) ?? profile;
      res.json({ profile: current, email: current.email, phone: current.phone });
    }),
  );

  router.post(
    '/me',
    handle(async (req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      assertTrustedOrigin(req);
      const session = await verifySession(req);
      const existing = await loadProfileById(session.profileId);
      if (!existing) throw new HttpError(401, 'Your session has expired. Please log in again.');

      const body = readObj(req);

      // Strict allowlist: never allow changing `role`, `firebase_uid`, or `id`.
      // Login `email` cannot be altered once set on the account.
      const patch: Record<string, unknown> = {};
      if (body.name !== undefined) patch.name = str(body.name, 'Name', 2, 60);
      if (body.address !== undefined) patch.address = str(body.address, 'Address', 5, 400, true);
      if (body.lat !== undefined) patch.lat = body.lat === null ? null : num(body.lat, 'Latitude', -90, 90);
      if (body.lng !== undefined) patch.lng = body.lng === null ? null : num(body.lng, 'Longitude', -180, 180);
      if (body.avatar_url !== undefined) {
        const avatar = optionalStr(body.avatar_url, 600);
        if (avatar && !isValidBucketUrl(avatar, 'avatars')) {
          throw new HttpError(400, 'Invalid avatar image.');
        }
        patch.avatar_url = avatar;
      }
      if (body.phone !== undefined) {
        const rawPhone = optionalStr(body.phone, 20);
        if (!rawPhone) {
          patch.phone = null;
        } else {
          const normalized = normalizePhone(rawPhone);
          if (!normalized) throw new HttpError(400, 'Please enter a valid 10-digit mobile number.');
          patch.phone = normalized;
        }
      }
      if (body.email !== undefined && !existing.email) {
        const email = optionalStr(body.email, 160)?.toLowerCase() ?? null;
        if (email && !validEmail(email)) throw new HttpError(400, 'Please enter a valid email address.');
        patch.email = email;
      }

      if (Object.keys(patch).length === 0) {
        res.json({ profile: existing });
        return;
      }

      const saved = await db().from('profiles').update(patch).eq('id', existing.id).select('*').single();
      if (saved.error) {
        if (saved.error.code === '23505') {
          throw new HttpError(409, 'This phone number or email is already linked to another account.');
        }
        throw new HttpError(400, 'Could not save your profile. Please try again.');
      }
      res.json({ profile: saved.data as Profile });
    }),
  );

  // ---------- Cart (/api/cart) ----------
  router.get(
    '/cart',
    handle(async (req, res) => {
      const profile = await requireProfile(req);
      const { data } = await db().from('cart_items').select('product_id, grams').eq('user_id', profile.id);
      res.json({ items: (data ?? []) as CartLine[] });
    }),
  );

  router.put(
    '/cart',
    handle(async (req, res) => {
      const profile = await requireProfile(req);
      const body = readObj(req);
      if (!Array.isArray(body.items) || body.items.length > 100) throw new HttpError(400, 'Invalid cart.');

      const seen = new Set<string>();
      const rows: { user_id: string; product_id: string; grams: number }[] = [];
      for (const raw of body.items as unknown[]) {
        const line = raw as Partial<CartLine>;
        if (typeof line.product_id !== 'string' || typeof line.grams !== 'number' || !isValidGrams(line.grams)) continue;
        if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(line.product_id)) continue;
        if (seen.has(line.product_id)) continue;
        seen.add(line.product_id);
        rows.push({ user_id: profile.id, product_id: line.product_id, grams: line.grams });
      }

      const valid = rows.length
        ? ((await db().from('products').select('id').in('id', rows.map((r) => r.product_id)).eq('is_live', true)).data ?? []).map(
            (p: { id: string }) => p.id,
          )
        : [];
      const clean = rows.filter((r) => valid.includes(r.product_id));

      await db().from('cart_items').delete().eq('user_id', profile.id);
      if (clean.length) await db().from('cart_items').insert(clean);
      res.json({ items: clean.map((r) => ({ product_id: r.product_id, grams: r.grams })) });
    }),
  );

  // ---------- Customer Orders (/api/orders) ----------
  router.get(
    '/orders',
    handle(async (req, res) => {
      const profile = await requireProfile(req);
      const { data } = await db()
        .from('orders')
        .select('*')
        .eq('user_id', profile.id)
        .order('created_at', { ascending: false })
        .limit(50);
      res.json({ orders: (data ?? []) as Order[] });
    }),
  );

  router.post(
    '/orders',
    handle(async (req, res) => {
      const profile = await requireProfile(req, ['customer', 'admin', 'employee']);
      if (!profile.address) throw new HttpError(400, 'Please add your delivery address in Profile first.');

      const body = readObj(req);
      if (!Array.isArray(body.items) || body.items.length === 0 || body.items.length > 100) {
        throw new HttpError(400, 'Your cart is empty.');
      }

      const lines = new Map<string, number>();
      for (const raw of body.items as unknown[]) {
        const line = raw as Partial<CartLine>;
        if (typeof line.product_id !== 'string' || typeof line.grams !== 'number' || !isValidGrams(line.grams)) {
          throw new HttpError(400, 'One of the items in your cart is invalid.');
        }
        if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(line.product_id)) {
          throw new HttpError(400, 'One of the items in your cart is invalid.');
        }
        lines.set(line.product_id, line.grams);
      }

      // Server-side price recalculation: never trust client-submitted prices or totals.
      const { data } = await db().from('products').select('*').in('id', [...lines.keys()]);
      const products = new Map(((data ?? []) as Product[]).map((p) => [p.id, p]));
      const items: OrderItem[] = [];

      for (const [productId, grams] of lines) {
        const product = products.get(productId);
        if (!product || !product.is_live) {
          throw new HttpError(409, `${product?.name ?? 'An item'} is no longer available. Please remove it from your cart.`);
        }
        items.push({
          product_id: product.id,
          name: product.name,
          image: product.logo_url,
          grams,
          price: priceForGrams(grams, product.base_grams, Number(product.base_price)),
        });
      }

      const now = new Date().toISOString();
      const inserted = await db()
        .from('orders')
        .insert({
          user_id: profile.id,
          customer_name: profile.name,
          phone: profile.phone ?? '',
          email: profile.email,
          address: profile.address,
          lat: profile.lat,
          lng: profile.lng,
          items,
          total_items: items.length,
          total_grams: items.reduce((s, i) => s + i.grams, 0),
          total_amount: items.reduce((s, i) => s + i.price, 0),
          payment_method: 'COD',
          status: 'placed',
          status_history: [{ status: 'placed', at: now, by: profile.name, role: profile.role }],
        })
        .select('*')
        .single();

      if (inserted.error || !inserted.data) {
        throw new HttpError(500, 'Could not place your order. Please try again.');
      }

      const order = inserted.data as Order;
      await db().from('cart_items').delete().eq('user_id', profile.id);
      await notifyCustomer(order, 'placed');
      res.status(201).json({ order });
    }),
  );

  router.post(
    '/orders/:id/cancel',
    handle(async (req, res) => {
      const actor = await requireProfile(req);
      const orderId = uuidParam(req.params.id, 'order ID');
      const body = readObj(req);
      const order = await moveOrder({
        orderId,
        to: 'cancelled',
        actor: { ...actor, role: 'customer' },
        reason: str(body.reason, 'Reason', 1, 600, true),
      });
      res.json({ order });
    }),
  );

  // ---------- Notifications (/api/notifications) ----------
  router.get(
    '/notifications',
    handle(async (req, res) => {
      const profile = await requireProfile(req);
      const { data } = await db()
        .from('notifications')
        .select('*')
        .eq('user_id', profile.id)
        .order('created_at', { ascending: false })
        .limit(60);
      const items = (data ?? []) as AppNotification[];
      res.json({ items, unread: items.filter((n) => !n.is_read).length });
    }),
  );

  router.post(
    '/notifications',
    handle(async (req, res) => {
      const profile = await requireProfile(req);
      const body = readObj(req);
      let query = db().from('notifications').update({ is_read: true }).eq('user_id', profile.id).eq('is_read', false);
      if (Array.isArray(body.ids) && body.ids.every((id) => typeof id === 'string')) {
        query = query.in('id', body.ids as string[]);
      }
      await query;
      res.json({ ok: true });
    }),
  );

  // ---------- Refunds (/api/refunds) ----------
  router.get(
    '/refunds',
    handle(async (req, res) => {
      const profile = await requireProfile(req);
      const { data } = await db()
        .from('refunds')
        .select('*')
        .eq('user_id', profile.id)
        .order('created_at', { ascending: false });
      res.json({ refunds: (data ?? []) as Refund[] });
    }),
  );

  router.post(
    '/refunds',
    handle(async (req, res) => {
      const profile = await requireProfile(req);
      const body = readObj(req);
      const images = strArray(body.images, 'Images', 2);
      if (images.length < 1) throw new HttpError(400, 'Please add at least one photo.');
      if (images.some((url) => !isValidBucketUrl(url, 'refund-images'))) {
        throw new HttpError(400, 'Invalid image.');
      }

      const orderId = optionalStr(body.order_id, 60);
      if (orderId) {
        uuidParam(orderId, 'order ID');
        const own = await db().from('orders').select('id').eq('id', orderId).eq('user_id', profile.id).maybeSingle();
        if (!own.data) throw new HttpError(400, 'Order not found.');
      }

      const saved = await db()
        .from('refunds')
        .insert({
          user_id: profile.id,
          order_id: orderId,
          amount: num(body.amount, 'Amount', 1, 100000),
          message: str(body.message, 'Message', 5, 800, true),
          payment_details: str(body.payment_details, 'UPI or bank details', 5, 400, true),
          images,
        })
        .select('*')
        .single();
      if (saved.error) throw new HttpError(500, 'Could not submit your refund request. Please try again.');
      res.status(201).json({ refund: saved.data as Refund });
    }),
  );

  // ---------- Signed Image Upload (/api/upload) ----------
  router.post(
    '/upload',
    handle(async (req, res) => {
      const profile = await requireProfile(req);
      const body = readObj(req);
      const bucket = str(body.bucket, 'Bucket', 1, 40);
      const contentType = str(body.contentType, 'Content type', 1, 40);
      const kind = typeof body.kind === 'string' ? body.kind : '';

      if (body.sizeBytes !== undefined) {
        num(body.sizeBytes, 'Image size', 1, MAX_IMAGE_BYTES);
      }

      const rule = UPLOAD_RULES[bucket];
      if (!rule || !rule.roles.includes(profile.role)) {
        throw new HttpError(403, 'You cannot upload to this location.');
      }
      if (kind === 'proof' && profile.role === 'customer') {
        throw new HttpError(403, 'You cannot upload to this location.');
      }
      if (!(ALLOWED_IMAGE_TYPES as readonly string[]).includes(contentType)) {
        throw new HttpError(400, 'Only JPG, PNG, or WebP images are allowed.');
      }
      const ext = EXT_MAP[contentType];
      if (!ext) throw new HttpError(400, 'Only JPG, PNG, or WebP images are allowed.');
      if (!supabaseBaseUrl()) throw new HttpError(500, 'Storage is not configured.');

      const objectPath = `${rule.folder(profile.id, kind)}/${Date.now()}-${Math.random().toString(36).slice(2, 10)}.${ext}`;
      const signed = await db().storage.from(bucket).createSignedUploadUrl(objectPath);
      if (signed.error || !signed.data) {
        throw new HttpError(500, 'Could not start the upload. Please try again.');
      }
      const { data } = db().storage.from(bucket).getPublicUrl(objectPath);
      res.json({ path: objectPath, token: signed.data.token, publicUrl: data.publicUrl });
    }),
  );

  // ---------- Server-Only Email Dispatch (/api/send-email) ----------
  router.post(
    '/send-email',
    handle(async (req, res) => {
      const profile = await requireProfile(req);
      const body = readObj(req);

      if (body.kind === 'welcome') {
        if (!profile.email) throw new HttpError(400, 'Add your email address first.');
        const sent = await sendEmailAddedEmail(profile.email, profile.name);
        res.json({ sent });
        return;
      }

      if (body.kind === 'status') {
        if (profile.role === 'customer') throw new HttpError(403, 'You do not have access to this.');
        const orderId = uuidParam(typeof body.order_id === 'string' ? body.order_id : undefined, 'order ID');
        const found = await db().from('orders').select('*').eq('id', orderId).maybeSingle();
        const order = found.data as Order | null;
        if (!order) throw new HttpError(404, 'Order not found.');
        const owner = await db().from('profiles').select('email').eq('id', order.user_id).maybeSingle();
        const email = (owner.data as { email: string | null } | null)?.email ?? order.email;
        if (!email) throw new HttpError(400, 'This customer has not added an email address.');
        const sent = await sendStatusEmail(
          email,
          order.items.map((i) => i.name),
          STATUS_LABEL[order.status],
        );
        res.json({ sent });
        return;
      }

      throw new HttpError(400, 'Invalid request.');
    }),
  );

  // ---------- Employee Routes (/api/employee/*) ----------
  router.get(
    '/employee/orders',
    handle(async (req, res) => {
      const profile = await requireProfile(req, ['employee', 'admin']);
      const scope = typeof req.query.scope === 'string' ? req.query.scope : '';
      let query = db().from('orders').select('*');
      if (scope === 'history') {
        query = query
          .eq('handled_by', profile.id)
          .in('status', ['delivered', 'cancelled'])
          .order('updated_at', { ascending: false })
          .limit(100);
      } else {
        query = query.eq('status', 'out_for_delivery').order('updated_at', { ascending: true });
      }
      const { data } = await query;
      res.json({ orders: (data ?? []) as Order[] });
    }),
  );

  router.post(
    '/employee/orders/:id/move',
    handle(async (req, res) => {
      const profile = await requireProfile(req, ['employee']);
      const orderId = uuidParam(req.params.id, 'order ID');
      const body = readObj(req);
      const to = body.to as OrderStatus;
      if (to !== 'delivered' && to !== 'cancelled') throw new HttpError(400, 'Invalid status.');

      const proof = optionalStr(body.proof_url, 700);
      if (proof && !isValidBucketUrl(proof, 'refund-images', 'proofs/')) {
        throw new HttpError(400, 'Invalid proof image.');
      }

      const order = await moveOrder({
        orderId,
        to,
        actor: profile,
        reason: optionalStr(body.reason, 600, true),
        proofUrl: proof,
      });
      res.json({ order });
    }),
  );

  router.post(
    '/employee/ping',
    handle(async (req, res) => {
      const profile = await requireProfile(req, ['employee', 'admin']);
      await db().from('profiles').update({ last_seen: new Date().toISOString() }).eq('id', profile.id);
      res.json({ ok: true });
    }),
  );

  // ---------- Admin Routes (/api/admin/*) ----------
  router.get(
    '/admin/products',
    handle(async (req, res) => {
      await requireProfile(req, ['admin']);
      const { data } = await db().from('products').select('*').order('created_at', { ascending: false });
      res.json({ products: (data ?? []) as Product[] });
    }),
  );

  router.post(
    '/admin/products',
    handle(async (req, res) => {
      await requireProfile(req, ['admin']);
      const row = parseProduct(readObj(req), false);
      const saved = await db().from('products').insert(row).select('*').single();
      if (saved.error) {
        res.status(400).json({ error: 'Could not save this vegetable.' });
        return;
      }
      res.status(201).json({ product: saved.data as Product });
    }),
  );

  router.patch(
    '/admin/products/:id',
    handle(async (req, res) => {
      await requireProfile(req, ['admin']);
      const productId = uuidParam(req.params.id, 'product ID');
      const patch = parseProduct(readObj(req), true);
      const saved = await db().from('products').update(patch).eq('id', productId).select('*').single();
      if (saved.error) {
        res.status(400).json({ error: 'Could not update this vegetable.' });
        return;
      }
      res.json({ product: saved.data as Product });
    }),
  );

  router.delete(
    '/admin/products/:id',
    handle(async (req, res) => {
      await requireProfile(req, ['admin']);
      const productId = uuidParam(req.params.id, 'product ID');
      const removed = await db().from('products').delete().eq('id', productId);
      if (removed.error) {
        res.status(400).json({ error: 'Could not delete this vegetable.' });
        return;
      }
      res.json({ ok: true });
    }),
  );

  router.get(
    '/admin/employees',
    handle(async (req, res) => {
      await requireProfile(req, ['admin']);
      const { data } = await db().from('profiles').select('*').eq('role', 'employee').order('created_at', { ascending: false });
      const employees = (data ?? []) as Profile[];
      const ids = employees.map((e) => e.id);
      const counts = new Map<string, { delivered: number; cancelled: number }>();

      if (ids.length) {
        const { data: orders } = await db()
          .from('orders')
          .select('handled_by, status')
          .in('handled_by', ids)
          .in('status', ['delivered', 'cancelled']);
        for (const o of (orders ?? []) as { handled_by: string; status: string }[]) {
          const c = counts.get(o.handled_by) ?? { delivered: 0, cancelled: 0 };
          if (o.status === 'delivered') c.delivered += 1;
          else c.cancelled += 1;
          counts.set(o.handled_by, c);
        }
      }

      const list: EmployeeSummary[] = employees.map((e) => ({
        ...e,
        online: isOnline(e.last_seen),
        delivered_count: counts.get(e.id)?.delivered ?? 0,
        cancelled_count: counts.get(e.id)?.cancelled ?? 0,
      }));
      res.json({ employees: list });
    }),
  );

  router.post(
    '/admin/employees',
    handle(async (req, res) => {
      await requireProfile(req, ['admin']);
      const body = readObj(req);
      const name = str(body.name, 'Name', 2, 60);
      const phone = normalizePhone(str(body.phone, 'Phone', 10, 20));
      if (!phone) throw new HttpError(400, 'Enter a valid 10-digit mobile number.');

      const existing = await db().from('profiles').select('*').eq('phone', phone).maybeSingle();
      if (existing.data) {
        const current = existing.data as Profile;
        if (current.role === 'admin') throw new HttpError(409, 'This number belongs to an admin.');
        if (current.role === 'employee') throw new HttpError(409, 'This number is already an employee.');
        const promoted = await db().from('profiles').update({ role: 'employee', name }).eq('id', current.id).select('*').single();
        res.status(200).json({ employee: promoted.data as Profile });
        return;
      }

      const created = await db().from('profiles').insert({ phone, name, role: 'employee' }).select('*').single();
      if (created.error) throw new HttpError(500, 'Could not create the employee. Please try again.');
      res.status(201).json({ employee: created.data as Profile });
    }),
  );

  router.get(
    '/admin/employees/:id',
    handle(async (req, res) => {
      await requireProfile(req, ['admin']);
      const empId = uuidParam(req.params.id, 'employee ID');
      const found = await db().from('profiles').select('*').eq('id', empId).eq('role', 'employee').maybeSingle();
      const employee = found.data as Profile | null;
      if (!employee) throw new HttpError(404, 'Employee not found.');

      const { data } = await db()
        .from('orders')
        .select('*')
        .eq('handled_by', employee.id)
        .order('updated_at', { ascending: false })
        .limit(200);
      const orders = (data ?? []) as Order[];
      const customers = new Map<string, { name: string; phone: string; orders: number }>();
      const products = new Map<string, { name: string; grams: number; orders: number }>();

      for (const order of orders) {
        const c = customers.get(order.user_id) ?? { name: order.customer_name, phone: order.phone, orders: 0 };
        c.orders += 1;
        customers.set(order.user_id, c);
        if (order.status !== 'delivered') continue;
        for (const item of order.items) {
          const p = products.get(item.product_id) ?? { name: item.name, grams: 0, orders: 0 };
          p.grams += item.grams;
          p.orders += 1;
          products.set(item.product_id, p);
        }
      }

      const report: EmployeeReport = {
        employee: { ...employee, online: isOnline(employee.last_seen) },
        delivered: orders.filter((o) => o.status === 'delivered').length,
        cancelled: orders.filter((o) => o.status === 'cancelled').length,
        customers: [...customers.values()].sort((a, b) => b.orders - a.orders),
        products: [...products.values()].sort((a, b) => b.orders - a.orders),
        orders,
      };
      res.json({ report });
    }),
  );

  router.delete(
    '/admin/employees/:id',
    handle(async (req, res) => {
      await requireProfile(req, ['admin']);
      const empId = uuidParam(req.params.id, 'employee ID');
      await db().from('profiles').update({ role: 'customer' }).eq('id', empId).eq('role', 'employee');
      res.json({ ok: true });
    }),
  );

  router.get(
    '/admin/orders',
    handle(async (req, res) => {
      await requireProfile(req, ['admin']);
      const status = typeof req.query.status === 'string' && req.query.status ? (req.query.status as OrderStatus) : null;
      if (status && !ORDER_STATUSES.includes(status)) throw new HttpError(400, 'Invalid status.');

      let query = db().from('orders').select('*').order('created_at', { ascending: false }).limit(150);
      if (status) query = query.eq('status', status);
      const { data } = await query;
      const orders = (data ?? []) as Order[];
      const counts: Record<string, number> = {};
      const { data: all } = await db().from('orders').select('status');
      for (const row of (all ?? []) as { status: string }[]) counts[row.status] = (counts[row.status] ?? 0) + 1;
      res.json({ orders, counts });
    }),
  );

  router.post(
    '/admin/orders/:id/move',
    handle(async (req, res) => {
      const actor = await requireProfile(req, ['admin']);
      const orderId = uuidParam(req.params.id, 'order ID');
      const body = readObj(req);
      const to = body.to as OrderStatus;
      if (!ADMIN_TARGETS.includes(to)) throw new HttpError(400, 'Invalid status.');
      const order = await moveOrder({ orderId, to, actor, reason: optionalStr(body.reason, 600, true) });
      res.json({ order });
    }),
  );

  router.get(
    '/admin/refunds',
    handle(async (req, res) => {
      await requireProfile(req, ['admin']);
      const { data } = await db()
        .from('refunds')
        .select('*, profiles!user_id (name, phone)')
        .order('created_at', { ascending: false })
        .limit(200);
      const refunds = ((data ?? []) as (Refund & { profiles: { name: string; phone: string } | null })[]).map(
        ({ profiles, ...refund }) => ({
          ...refund,
          customer_name: profiles?.name ?? '',
          customer_phone: profiles?.phone ?? '',
        }),
      );
      res.json({ refunds });
    }),
  );

  router.patch(
    '/admin/refunds/:id',
    handle(async (req, res) => {
      await requireProfile(req, ['admin']);
      const refundId = uuidParam(req.params.id, 'refund ID');
      const updated = await db()
        .from('refunds')
        .update({ status: 'processed' })
        .eq('id', refundId)
        .eq('status', 'pending')
        .select('*')
        .maybeSingle();
      const refund = updated.data as Refund | null;
      if (!refund) throw new HttpError(409, 'This refund was already processed.');
      await db().from('notifications').insert({
        user_id: refund.user_id,
        order_id: refund.order_id,
        title: 'Refund processed',
        body: `Your refund request of ₹${Math.round(Number(refund.amount))} has been processed by Freshikart.`,
      });
      res.json({ refund });
    }),
  );

  router.use((_req, res) => {
    res.status(404).json({ error: 'Not found.' });
  });

  return router;
}
