import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { supabaseBaseUrl } from './http';

let admin: SupabaseClient | null = null;
let lastUrl = '';
let lastKey = '';

/** Service-role client. Server only: bypasses RLS, so every caller must authorise first. */
export function db(): SupabaseClient {
  const url = supabaseBaseUrl();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  if (!url || !key) {
    throw new Error('Supabase server credentials are not configured.');
  }
  if (!admin || lastUrl !== url || lastKey !== key) {
    admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
    lastUrl = url;
    lastKey = key;
  }
  return admin;
}
