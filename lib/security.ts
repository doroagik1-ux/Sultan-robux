import crypto from 'node:crypto';

export const GUEST_ORDERS_COOKIE = 'sultan_guest_orders';

const ORDER_ID_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/**
 * Generates an unpredictable order ID (~1.07 billion combinations per day)
 * using unambiguous uppercase alphanumeric characters.
 */
export function generateCryptoOrderId(now: Date): string {
  // Format date in Asia/Jakarta (WIB) so Order IDs match Indonesian business day
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const y = parts.find((p) => p.type === 'year')?.value ?? String(now.getFullYear());
  const m = parts.find((p) => p.type === 'month')?.value ?? '01';
  const d = parts.find((p) => p.type === 'day')?.value ?? '01';

  const bytes = crypto.randomBytes(6);
  let suffix = '';
  for (let i = 0; i < 6; i += 1) {
    suffix += ORDER_ID_ALPHABET[bytes[i] % ORDER_ID_ALPHABET.length];
  }
  return `#RBX-${y}${m}${d}-${suffix}`;
}

/**
 * Inspects binary file header bytes (magic bytes) to verify true image format,
 * defending against spoofed MIME headers on file upload.
 */
export function verifyImageMagicBytes(
  buf: Uint8Array
): 'image/jpeg' | 'image/png' | 'image/webp' | null {
  if (buf.length < 12) return null;

  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return 'image/jpeg';
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return 'image/png';
  }

  // WebP: RIFF....WEBP
  if (
    buf[0] === 0x52 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x46 &&
    buf[8] === 0x57 &&
    buf[9] === 0x45 &&
    buf[10] === 0x42 &&
    buf[11] === 0x50
  ) {
    return 'image/webp';
  }

  return null;
}

/**
 * Allows only official Roblox CDN HTTPS image URLs for stored Roblox avatars.
 */
export function sanitizeRobloxAvatarUrl(raw?: string | null): string | null {
  const trimmed = typeof raw === 'string' ? raw.trim() : '';
  if (!trimmed || trimmed.length > 500) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return null;
    const host = parsed.hostname.toLowerCase();
    if (host === 'rbxcdn.com' || host.endsWith('.rbxcdn.com')) {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function getCookieSigningSecret(): string {
  const material =
    process.env.COOKIE_SIGNING_SECRET?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    process.env.GOOGLE_CLIENT_SECRET?.trim() ||
    '';

  if (!material) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('Missing server signing secret');
    }
    return 'dev-local-fallback-signing-key';
  }

  return crypto
    .createHash('sha256')
    .update(`sultan-store-hmac-v1:${material}`)
    .digest('hex');
}

export function signPayload(payload: string, secret: string): string {
  const encoded = Buffer.from(payload, 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', secret)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySignedPayload(
  token: string | undefined | null,
  secret: string
): string | null {
  if (!token || typeof token !== 'string') return null;
  const dotIdx = token.lastIndexOf('.');
  if (dotIdx <= 0) return null;

  const encoded = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  if (!encoded || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', secret)
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return null;

  try {
    return Buffer.from(encoded, 'base64url').toString('utf8');
  } catch {
    return null;
  }
}

export function readSignedGuestOrderIds(cookieValue?: string | null): string[] {
  const raw = verifySignedPayload(cookieValue, getCookieSigningSecret());
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is string => typeof item === 'string' && item.startsWith('#RBX-'))
      .slice(0, 20);
  } catch {
    return [];
  }
}

export function createSignedGuestOrderCookie(orderIds: string[]): string {
  const clean = Array.from(
    new Set(
      orderIds.filter(
        (item): item is string => typeof item === 'string' && item.startsWith('#RBX-')
      )
    )
  ).slice(0, 20);
  return signPayload(JSON.stringify(clean), getCookieSigningSecret());
}

// Bounded in-memory IP rate limiter (secondary layer behind Cloudflare WAF)
const RATE_LIMIT_MAP = new Map<string, { count: number; resetAt: number }>();
const MAX_RATE_KEYS = 1000;

export function checkInMemoryRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number
): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();

  if (RATE_LIMIT_MAP.size >= MAX_RATE_KEYS) {
    for (const [k, entry] of RATE_LIMIT_MAP) {
      if (now >= entry.resetAt) RATE_LIMIT_MAP.delete(k);
    }
    if (RATE_LIMIT_MAP.size >= MAX_RATE_KEYS) {
      const oldest = RATE_LIMIT_MAP.keys().next().value;
      if (oldest) RATE_LIMIT_MAP.delete(oldest);
    }
  }

  const current = RATE_LIMIT_MAP.get(key);
  if (!current || now >= current.resetAt) {
    RATE_LIMIT_MAP.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, retryAfterSec: 0 };
  }

  if (current.count >= maxRequests) {
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((current.resetAt - now) / 1000)),
    };
  }

  current.count += 1;
  return { allowed: true, retryAfterSec: 0 };
}
