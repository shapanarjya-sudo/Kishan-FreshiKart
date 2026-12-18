import type { Request, Response, NextFunction } from 'express';

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export type AsyncRouteHandler = (req: Request, res: Response, next: NextFunction) => Promise<void>;

export function handle(fn: AsyncRouteHandler) {
  return (req: Request, res: Response): void => {
    void fn(req, res, () => undefined).catch((error: unknown) => {
      if (error instanceof HttpError) {
        res.status(error.status).json({ error: error.message });
        return;
      }
      console.error('API error', error);
      res.status(500).json({ error: 'Something went wrong. Please try again.' });
    });
  };
}

/** Strips unsafe control chars and angle brackets to prevent stored XSS payloads. */
export function sanitizeText(raw: string, multiline = false): string {
  const withoutTags = raw.replace(/[<>]/g, '');
  if (multiline) {
    return withoutTags
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
      .trim();
  }
  return withoutTags
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function readObj(req: Request): Record<string, unknown> {
  const body = req.body as unknown;
  if (body && typeof body === 'object' && !Array.isArray(body)) {
    return body as Record<string, unknown>;
  }
  throw new HttpError(400, 'Invalid request.');
}

export function str(value: unknown, field: string, min = 1, max = 500, multiline = false): string {
  if (typeof value !== 'string') throw new HttpError(400, `${field} is required.`);
  const v = sanitizeText(value, multiline);
  if (v.length < min) throw new HttpError(400, `${field} is too short.`);
  if (v.length > max) throw new HttpError(400, `${field} is too long.`);
  return v;
}

export function optionalStr(value: unknown, max = 500, multiline = false): string | null {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value !== 'string') throw new HttpError(400, 'Invalid value.');
  const v = sanitizeText(value, multiline);
  if (v.length > max) throw new HttpError(400, 'Value is too long.');
  return v || null;
}

export function num(value: unknown, field: string, min: number, max: number): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n) || n < min || n > max) throw new HttpError(400, `${field} is invalid.`);
  return n;
}

export function strArray(value: unknown, field: string, max: number): string[] {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value) || value.length > max || value.some((v) => typeof v !== 'string')) {
    throw new HttpError(400, `${field} is invalid.`);
  }
  return value as string[];
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function uuidParam(value: string | string[] | undefined, field = 'ID'): string {
  if (typeof value !== 'string' || !UUID_RE.test(value)) {
    throw new HttpError(400, `Invalid ${field}.`);
  }
  return value;
}

export function supabaseBaseUrl(): string {
  return (
    process.env.SUPABASE_URL ||
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    process.env.VITE_SUPABASE_URL ||
    ''
  ).replace(/\/+$/, '');
}

export function isValidBucketUrl(url: string, bucket: 'product-images' | 'refund-images' | 'avatars', subPrefix = ''): boolean {
  const base = supabaseBaseUrl();
  if (!base) return false;
  const prefix = `${base}/storage/v1/object/public/${bucket}/${subPrefix}`;
  if (!url.startsWith(prefix)) return false;
  const rest = url.slice(prefix.length);
  if (!rest || rest.includes('..') || /[\s<>]/.test(rest)) return false;
  return true;
}
