import type { NextRequest } from 'next/server';

export const GOOGLE_OAUTH_COOKIE = 'sultan_google_oauth';

const PRODUCTION_ALLOWED_HOSTS = new Set([
  'sultanrobux.my.id',
  'www.sultanrobux.my.id',
]);

function isAllowedHost(host: string): boolean {
  const lower = host.toLowerCase();
  if (PRODUCTION_ALLOWED_HOSTS.has(lower)) return true;

  // Allow host explicitly configured via APP_URL (e.g., Vercel preview or custom domain)
  const configuredAppUrl = process.env.APP_URL?.trim();
  if (configuredAppUrl) {
    try {
      const configuredHost = new URL(configuredAppUrl).host.toLowerCase();
      if (lower === configuredHost) return true;
    } catch {
      // Ignore malformed APP_URL
    }
  }

  // Allow localhost / loopback hosts for local testing
  if (
    /^localhost(:\d{1,5})?$/.test(lower) ||
    /^127\.0\.0\.1(:\d{1,5})?$/.test(lower) ||
    /^\[::1\](:\d{1,5})?$/.test(lower)
  ) {
    return true;
  }

  return false;
}

export function getCanonicalFallbackOrigin(): string {
  const configured = process.env.APP_URL?.trim();
  if (configured) {
    try {
      return new URL(configured).origin;
    } catch {
      // Fall through
    }
  }
  return 'https://sultanrobux.my.id';
}

/**
 * Resolves the public request origin safely behind Cloudflare / Vercel / reverse proxies,
 * validating the host against an explicit allowlist to prevent Host header injection.
 */
export function getRequestOrigin(request: NextRequest): string {
  const url = new URL(request.url);
  const forwardedHost = request.headers
    .get('x-forwarded-host')
    ?.split(',')[0]
    ?.trim();
  const candidateHost =
    forwardedHost || request.headers.get('host')?.trim() || url.host;

  if (!candidateHost || !isAllowedHost(candidateHost)) {
    return getCanonicalFallbackOrigin();
  }

  const isLocal =
    candidateHost.startsWith('localhost') ||
    candidateHost.startsWith('127.0.0.1') ||
    candidateHost.startsWith('[::1]');
  const forwardedProto = request.headers
    .get('x-forwarded-proto')
    ?.split(',')[0]
    ?.trim()
    ?.toLowerCase();

  const proto = isLocal
    ? forwardedProto === 'https'
      ? 'https'
      : 'http'
    : 'https';

  return `${proto}://${candidateHost}`;
}

/**
 * Prevents open redirects including protocol-relative (`//evil.com`),
 * backslash-normalized (`/\evil.com`), and control-character bypasses.
 */
export function sanitizeNextPath(rawNext: string | null): string {
  if (!rawNext || typeof rawNext !== 'string') return '/';
  const trimmed = rawNext.trim();
  if (
    trimmed.length === 0 ||
    trimmed.length > 200 ||
    !trimmed.startsWith('/') ||
    /^\/[\/\\]/.test(trimmed) ||
    trimmed.includes('\\') ||
    trimmed.includes('://') ||
    trimmed.includes('@') ||
    /[\r\n\0]/.test(trimmed)
  ) {
    return '/';
  }
  return trimmed;
}
