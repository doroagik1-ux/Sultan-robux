import { NextRequest, NextResponse } from 'next/server';
import { validateRobloxUsername } from '@/lib/store/logic';
import type { RobloxVerifiedAccount } from '@/lib/types';

interface CacheEntry {
  data: RobloxVerifiedAccount;
  expiresAt: number;
}

const CACHE_TTL_MS = 5 * 60_000; // 5 minutes
const MAX_CACHE_ENTRIES = 250;
const lookupCache = new Map<string, CacheEntry>();
const inFlightLookups = new Map<string, Promise<CacheEntry | null>>();

function getCachedEntry(key: string): CacheEntry | null {
  const entry = lookupCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    lookupCache.delete(key);
    return null;
  }
  return entry;
}

function setCachedEntry(key: string, entry: CacheEntry): void {
  if (lookupCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = lookupCache.keys().next().value;
    if (oldestKey) lookupCache.delete(oldestKey);
  }
  lookupCache.set(key, entry);
}

interface RobloxUsernameResponse {
  data?: Array<{
    requestedUsername: string;
    hasVerifiedBadge: boolean;
    id: number;
    name: string;
    displayName: string;
  }>;
}

interface RobloxUserDetailResponse {
  id: number;
  name: string;
  displayName: string;
  isBanned?: boolean;
}

interface RobloxThumbnailResponse {
  data?: Array<{
    targetId: number;
    state: string;
    imageUrl: string;
  }>;
}

async function fetchJsonWithTimeout<T>(
  url: string,
  timeoutMs: number,
  init?: RequestInit
): Promise<{ ok: boolean; status: number; data: T | null }> {
  const res = await fetch(url, {
    ...init,
    signal: AbortSignal.timeout(timeoutMs),
    headers: {
      Accept: 'application/json',
      ...(init?.headers ?? {}),
    },
    cache: 'no-store',
  });

  if (!res.ok) {
    return { ok: false, status: res.status, data: null };
  }

  const data = (await res.json()) as T;
  return { ok: true, status: res.status, data };
}

export async function GET(request: NextRequest) {
  const rawUsername = request.nextUrl.searchParams.get('username') ?? '';
  const skipCache = request.nextUrl.searchParams.get('refresh') === '1';

  const validation = validateRobloxUsername(rawUsername);
  if (!validation.valid) {
    return NextResponse.json(
      { ok: false, error: validation.error ?? 'Username Roblox tidak valid.' },
      { status: 400 }
    );
  }

  const username = rawUsername.trim();
  const cacheKey = username.toLowerCase();

  if (!skipCache) {
    const cached = getCachedEntry(cacheKey);
    if (cached) {
      return NextResponse.json({
        ok: true,
        cached: true,
        account: cached.data,
      });
    }
  }

  try {
    // Deduplicate concurrent lookups for the same username
    let lookupPromise = !skipCache ? inFlightLookups.get(cacheKey) : undefined;
    if (!lookupPromise) {
      lookupPromise = (async (): Promise<CacheEntry | null> => {
        const userRes = await fetchJsonWithTimeout<RobloxUsernameResponse>(
          'https://users.roblox.com/v1/usernames/users',
          4500,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              usernames: [username],
              excludeBannedUsers: false,
            }),
          }
        );

        if (userRes.status === 429) {
          throw new Error('RATE_LIMIT');
        }
        if (!userRes.ok || !userRes.data) {
          throw new Error('UPSTREAM_ERROR');
        }

        const matched = userRes.data.data?.[0];
        if (!matched) {
          return null;
        }

        const userId = matched.id;

        // Wave 2: Parallel fast calls for ban status and headshot avatar
        const [detailRes, thumbRes] = await Promise.all([
          fetchJsonWithTimeout<RobloxUserDetailResponse>(
            `https://users.roblox.com/v1/users/${userId}`,
            2200
          ).catch(() => ({ ok: false, status: 500, data: null })),
          fetchJsonWithTimeout<RobloxThumbnailResponse>(
            `https://thumbnails.roblox.com/v1/users/avatar-headshot?userIds=${userId}&size=150x150&format=Png&isCircular=false`,
            2600
          ).catch(() => ({ ok: false, status: 500, data: null })),
        ]);

        const isBanned = Boolean(detailRes.ok && detailRes.data?.isBanned);
        const avatarUrl =
          thumbRes.ok && thumbRes.data?.data?.[0]?.imageUrl
            ? thumbRes.data.data[0].imageUrl
            : '';

        const account: RobloxVerifiedAccount = {
          id: String(userId),
          username: matched.name,
          displayName: matched.displayName || matched.name,
          hasVerifiedBadge: Boolean(matched.hasVerifiedBadge),
          isBanned,
          avatarUrl,
          profileUrl: `https://www.roblox.com/users/${userId}/profile`,
          places: [],
          gamePasses: [],
        };

        const entry: CacheEntry = {
          data: account,
          expiresAt: Date.now() + CACHE_TTL_MS,
        };
        setCachedEntry(cacheKey, entry);
        setCachedEntry(matched.name.toLowerCase(), entry);
        return entry;
      })().finally(() => {
        inFlightLookups.delete(cacheKey);
      });

      inFlightLookups.set(cacheKey, lookupPromise);
    }

    const entry = await lookupPromise;
    if (!entry) {
      return NextResponse.json(
        {
          ok: false,
          error: `Username "${username}" tidak ditemukan di Roblox. Pastikan ejaan sudah benar.`,
        },
        { status: 404 }
      );
    }

    return NextResponse.json({
      ok: true,
      cached: false,
      account: entry.data,
    });
  } catch (err) {
    if (err instanceof Error && err.message === 'RATE_LIMIT') {
      return NextResponse.json(
        {
          ok: false,
          error:
            'Server Roblox sedang sibuk. Tunggu beberapa detik lalu coba lagi.',
        },
        { status: 429 }
      );
    }
    if (err instanceof Error && err.message === 'UPSTREAM_ERROR') {
      return NextResponse.json(
        {
          ok: false,
          error: 'Gagal menghubungi server Roblox. Coba beberapa saat lagi.',
        },
        { status: 502 }
      );
    }
    return NextResponse.json(
      {
        ok: false,
        error:
          'Koneksi ke Roblox terlalu lama. Periksa jaringan internet atau coba lagi.',
      },
      { status: 504 }
    );
  }
}
