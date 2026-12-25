import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { cookies } from 'next/headers';
import { createSupabaseServerClient } from './server';

export const PROOF_STORAGE_BUCKET = 'payment-proofs';

export interface ServerAuthUser {
  id: string;
  email?: string;
  app_metadata: Record<string, unknown>;
  user_metadata: Record<string, unknown>;
}

let adminClient: SupabaseClient | null = null;

// Bounded in-memory 10-minute cache for signed proof URLs (signed for 24h)
const SIGNED_URL_CACHE_TTL_MS = 10 * 60 * 1000;
const MAX_SIGNED_URL_CACHE = 500;
const signedUrlCache = new Map<string, { url: string; expiresAt: number }>();

function cacheSignedUrl(storagePath: string, url: string): void {
  const now = Date.now();
  if (signedUrlCache.size >= MAX_SIGNED_URL_CACHE) {
    for (const [key, entry] of signedUrlCache) {
      if (now >= entry.expiresAt) signedUrlCache.delete(key);
    }
    if (signedUrlCache.size >= MAX_SIGNED_URL_CACHE) {
      const oldest = signedUrlCache.keys().next().value;
      if (oldest) signedUrlCache.delete(oldest);
    }
  }
  signedUrlCache.set(storagePath, {
    url,
    expiresAt: now + SIGNED_URL_CACHE_TTL_MS,
  });
}

export function getSupabaseAdminClient(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (!url || !serviceKey || url.includes('YOUR_PROJECT_REF')) {
    return null;
  }

  if (!adminClient) {
    adminClient = createClient(url, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
  }

  return adminClient;
}

/**
 * Cryptographically verifies the current user's session via local ES256 JWKS
 * (`getClaims()` ~2–4ms) instead of a slow remote `/auth/v1/user` round-trip.
 */
export async function getServerAuthContext(): Promise<{
  user: ServerAuthUser | null;
  isAdmin: boolean;
}> {
  const cookieStore = await cookies();
  const hasAuthCookie = cookieStore
    .getAll()
    .some((c) => c.name.startsWith('sb-'));
  if (!hasAuthCookie) {
    return { user: null, isAdmin: false };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { user: null, isAdmin: false };

  const { data: claimsData, error: claimsErr } = await supabase.auth.getClaims();
  const claims = claimsData?.claims as Record<string, unknown> | undefined;

  if (!claimsErr && claims && typeof claims.sub === 'string') {
    const appMeta = (claims.app_metadata ?? {}) as Record<string, unknown>;
    const userMeta = (claims.user_metadata ?? {}) as Record<string, unknown>;
    return {
      user: {
        id: claims.sub,
        email: typeof claims.email === 'string' ? claims.email : undefined,
        app_metadata: appMeta,
        user_metadata: userMeta,
      },
      isAdmin: appMeta.role === 'admin',
    };
  }

  // Fallback to remote getUser() only when local claim check needs refresh
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return { user: null, isAdmin: false };

  const appMeta = (data.user.app_metadata ?? {}) as Record<string, unknown>;
  const userMeta = (data.user.user_metadata ?? {}) as Record<string, unknown>;
  return {
    user: {
      id: data.user.id,
      email: data.user.email,
      app_metadata: appMeta,
      user_metadata: userMeta,
    },
    isAdmin: appMeta.role === 'admin',
  };
}

export async function createSignedProofUrl(
  storagePath?: string | null
): Promise<string | null> {
  if (!storagePath) return null;

  const cached = signedUrlCache.get(storagePath);
  if (cached && Date.now() < cached.expiresAt) {
    return cached.url;
  }

  const admin = getSupabaseAdminClient();
  if (!admin) return null;

  const { data, error } = await admin.storage
    .from(PROOF_STORAGE_BUCKET)
    .createSignedUrl(storagePath, 60 * 60 * 24);

  if (error || !data?.signedUrl) return null;

  cacheSignedUrl(storagePath, data.signedUrl);
  return data.signedUrl;
}

export async function createSignedProofUrlsBatch(
  storagePaths: string[]
): Promise<Map<string, string>> {
  const result = new Map<string, string>();
  if (storagePaths.length === 0) return result;

  const now = Date.now();
  const missing: string[] = [];

  for (const path of new Set(storagePaths)) {
    const cached = signedUrlCache.get(path);
    if (cached && now < cached.expiresAt) {
      result.set(path, cached.url);
    } else {
      missing.push(path);
    }
  }

  if (missing.length === 0) return result;

  const admin = getSupabaseAdminClient();
  if (!admin) return result;

  const { data, error } = await admin.storage
    .from(PROOF_STORAGE_BUCKET)
    .createSignedUrls(missing, 60 * 60 * 24);

  if (error || !Array.isArray(data)) return result;

  for (const item of data) {
    if (item.path && item.signedUrl) {
      result.set(item.path, item.signedUrl);
      cacheSignedUrl(item.path, item.signedUrl);
    }
  }

  return result;
}
