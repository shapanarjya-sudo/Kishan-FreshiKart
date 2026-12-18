export interface PublicRuntimeConfig {
  supabaseUrl: string;
  supabaseAnonKey: string;
  firebase: {
    apiKey: string;
    authDomain: string;
    projectId: string;
    storageBucket: string;
    messagingSenderId: string;
    appId: string;
    measurementId?: string;
  };
  apiBaseUrl: string;
}

const env = import.meta.env as Record<string, string | undefined>;

let runtimeConfig: PublicRuntimeConfig = {
  supabaseUrl: env.VITE_SUPABASE_URL ?? env.NEXT_PUBLIC_SUPABASE_URL ?? '',
  supabaseAnonKey:
    env.VITE_SUPABASE_ANON_KEY ??
    env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??
    env.VITE_SUPABASE_PUBLISHABLE_KEY ??
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
    '',
  firebase: {
    apiKey: env.VITE_FIREBASE_API_KEY ?? env.NEXT_PUBLIC_FIREBASE_API_KEY ?? '',
    authDomain: env.VITE_FIREBASE_AUTH_DOMAIN ?? env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN ?? '',
    projectId: env.VITE_FIREBASE_PROJECT_ID ?? env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ?? '',
    storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET ?? env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET ?? '',
    messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID ?? env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID ?? '',
    appId: env.VITE_FIREBASE_APP_ID ?? env.NEXT_PUBLIC_FIREBASE_APP_ID ?? '',
    measurementId: env.VITE_FIREBASE_MEASUREMENT_ID ?? env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID ?? undefined,
  },
  apiBaseUrl: env.VITE_API_BASE_URL ?? env.NEXT_PUBLIC_SITE_URL ?? '',
};

let loadPromise: Promise<PublicRuntimeConfig> | null = null;

export function getPublicConfig(): PublicRuntimeConfig {
  return runtimeConfig;
}

export function isSupabaseConfigured(): boolean {
  return Boolean(runtimeConfig.supabaseUrl && runtimeConfig.supabaseAnonKey);
}

export function isFirebaseConfigured(): boolean {
  const f = runtimeConfig.firebase;
  return Boolean(f.apiKey && f.authDomain && f.projectId && f.appId);
}

export async function ensurePublicConfig(): Promise<PublicRuntimeConfig> {
  if (isSupabaseConfigured() && isFirebaseConfigured()) {
    return runtimeConfig;
  }
  if (!loadPromise) {
    loadPromise = fetch('/api/public-config', { cache: 'no-store' })
      .then(async (res) => {
        if (!res.ok) return runtimeConfig;
        const data = (await res.json()) as Partial<PublicRuntimeConfig>;
        runtimeConfig = {
          supabaseUrl: data.supabaseUrl || runtimeConfig.supabaseUrl,
          supabaseAnonKey: data.supabaseAnonKey || runtimeConfig.supabaseAnonKey,
          firebase: {
            apiKey: data.firebase?.apiKey || runtimeConfig.firebase.apiKey,
            authDomain: data.firebase?.authDomain || runtimeConfig.firebase.authDomain,
            projectId: data.firebase?.projectId || runtimeConfig.firebase.projectId,
            storageBucket: data.firebase?.storageBucket || runtimeConfig.firebase.storageBucket,
            messagingSenderId: data.firebase?.messagingSenderId || runtimeConfig.firebase.messagingSenderId,
            appId: data.firebase?.appId || runtimeConfig.firebase.appId,
            measurementId: data.firebase?.measurementId || runtimeConfig.firebase.measurementId,
          },
          apiBaseUrl: runtimeConfig.apiBaseUrl,
        };
        return runtimeConfig;
      })
      .catch(() => runtimeConfig);
  }
  return loadPromise;
}
