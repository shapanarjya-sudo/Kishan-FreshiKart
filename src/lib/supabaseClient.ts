import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { ensurePublicConfig, getPublicConfig, isSupabaseConfigured } from './publicConfig';

let client: SupabaseClient | null = null;
let lastUrl = '';
let lastKey = '';

/** Browser client. Uses only the public anon key: it can read live products and upload through signed URLs. */
export function getSupabase(): SupabaseClient | null {
  if (!isSupabaseConfigured()) return null;
  const { supabaseUrl, supabaseAnonKey } = getPublicConfig();
  if (!client || lastUrl !== supabaseUrl || lastKey !== supabaseAnonKey) {
    client = createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
        flowType: 'implicit',
      },
    });
    lastUrl = supabaseUrl;
    lastKey = supabaseAnonKey;
  }
  return client;
}

export async function ensureSupabase(): Promise<SupabaseClient | null> {
  await ensurePublicConfig();
  return getSupabase();
}
