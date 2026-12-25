import crypto from 'node:crypto';
import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import {
  getRequestOrigin,
  GOOGLE_OAUTH_COOKIE,
  sanitizeNextPath,
} from '@/lib/auth/oauth-origin';
import { getCookieSigningSecret, verifySignedPayload } from '@/lib/security';
import { getSupabaseConfig } from '@/lib/supabase/config';

interface GoogleOAuthCookieState {
  state: string;
  rawNonce: string;
  nextPath: string;
  redirectUri: string;
}

function parseVerifiedOAuthCookie(raw?: string): GoogleOAuthCookieState | null {
  const verifiedJson = verifySignedPayload(raw, getCookieSigningSecret());
  if (!verifiedJson) return null;
  try {
    const parsed = JSON.parse(verifiedJson) as Partial<GoogleOAuthCookieState>;
    if (
      typeof parsed.state === 'string' &&
      typeof parsed.rawNonce === 'string' &&
      typeof parsed.redirectUri === 'string'
    ) {
      return {
        state: parsed.state,
        rawNonce: parsed.rawNonce,
        nextPath: sanitizeNextPath(parsed.nextPath ?? '/'),
        redirectUri: parsed.redirectUri,
      };
    }
    return null;
  } catch {
    return null;
  }
}

function timingSafeEqualStr(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function createRedirectWithSupabase(
  request: NextRequest,
  targetUrl: string
) {
  const response = NextResponse.redirect(targetUrl);
  const cfg = getSupabaseConfig();
  if (!cfg) {
    return { response, supabase: null };
  }

  const supabase = createServerClient(cfg.url, cfg.key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value, options }) => {
          response.cookies.set(name, value, options);
        });
      },
    },
  });

  return { response, supabase };
}

export async function GET(request: NextRequest) {
  const origin = getRequestOrigin(request);
  const { searchParams } = request.nextUrl;
  const code = searchParams.get('code');
  const stateParam = searchParams.get('state');
  const oauthError = searchParams.get('error');
  const rawNext = searchParams.get('next');

  const rawCookieVal = request.cookies.get(GOOGLE_OAUTH_COOKIE)?.value;
  const oauthCookie = parseVerifiedOAuthCookie(rawCookieVal);

  const failRedirect = (reason: string) => {
    const res = NextResponse.redirect(`${origin}/login?error=${reason}`);
    res.cookies.delete(GOOGLE_OAUTH_COOKIE);
    return res;
  };

  if (oauthError) {
    return failRedirect(
      oauthError === 'access_denied' ? 'cancelled' : 'auth_callback_failed'
    );
  }

  // If a tampered/expired oauth cookie was present without valid signature, reject cleanly
  if (rawCookieVal && !oauthCookie) {
    return failRedirect('state_mismatch');
  }

  // 1) Direct First-Party Google OAuth flow (uses sultanrobux.my.id/auth/callback)
  if (oauthCookie) {
    const expectedRedirectUri = `${origin}/auth/callback`;
    if (
      !code ||
      !stateParam ||
      !timingSafeEqualStr(stateParam, oauthCookie.state) ||
      oauthCookie.redirectUri !== expectedRedirectUri
    ) {
      return failRedirect('state_mismatch');
    }

    const clientId = (
      process.env.GOOGLE_CLIENT_ID ||
      process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ||
      ''
    ).trim();
    const clientSecret = (process.env.GOOGLE_CLIENT_SECRET || '').trim();

    if (!clientId || !clientSecret) {
      return failRedirect('google_not_configured');
    }

    try {
      const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          code,
          client_id: clientId,
          client_secret: clientSecret,
          redirect_uri: expectedRedirectUri,
          grant_type: 'authorization_code',
        }),
        signal: AbortSignal.timeout(10_000),
        cache: 'no-store',
      });

      const tokenData = (await tokenRes.json()) as {
        id_token?: string;
        error?: string;
      };

      if (!tokenRes.ok || !tokenData.id_token) {
        return failRedirect('google_exchange_failed');
      }

      const { response, supabase } = createRedirectWithSupabase(
        request,
        `${origin}${oauthCookie.nextPath}`
      );
      response.cookies.delete(GOOGLE_OAUTH_COOKIE);

      if (!supabase) {
        return failRedirect('auth_callback_failed');
      }

      const { data: signInData, error: signInErr } =
        await supabase.auth.signInWithIdToken({
          provider: 'google',
          token: tokenData.id_token,
          nonce: oauthCookie.rawNonce,
        });

      if (signInErr) {
        return failRedirect('auth_callback_failed');
      }

      // Dedicated Admin redirect: if Google account is Admin, always enter /admin
      const signedRole = (
        signInData.user?.app_metadata as Record<string, unknown> | undefined
      )?.role;
      if (signedRole === 'admin' && oauthCookie.nextPath !== '/admin') {
        response.headers.set('Location', `${origin}/admin`);
      }

      return response;
    } catch {
      return failRedirect('google_exchange_failed');
    }
  }

  // 2) Standard Supabase PKCE callback (Email confirmation / Password reset links)
  if (code) {
    const nextPath = sanitizeNextPath(rawNext);
    const { response, supabase } = createRedirectWithSupabase(
      request,
      `${origin}${nextPath}`
    );
    if (supabase) {
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (!error) {
        return response;
      }
    }
  }

  return failRedirect('auth_callback_failed');
}
