import crypto from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import {
  getRequestOrigin,
  GOOGLE_OAUTH_COOKIE,
  sanitizeNextPath,
} from '@/lib/auth/oauth-origin';
import { getCookieSigningSecret, signPayload } from '@/lib/security';

/**
 * First-party Google OAuth initiation route.
 * Uses our own /auth/callback redirect_uri so Google shows sultanrobux.my.id instead of supabase.co.
 */
export async function GET(request: NextRequest) {
  const origin = getRequestOrigin(request);
  const clientId = (
    process.env.GOOGLE_CLIENT_ID ||
    process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ||
    ''
  ).trim();

  if (!clientId) {
    return NextResponse.redirect(`${origin}/login?error=google_not_configured`);
  }

  const nextPath = sanitizeNextPath(request.nextUrl.searchParams.get('next'));
  const redirectUri = `${origin}/auth/callback`;

  const state = crypto.randomBytes(24).toString('base64url');
  const rawNonce = crypto.randomBytes(32).toString('base64url');
  const hashedNonce = crypto
    .createHash('sha256')
    .update(rawNonce)
    .digest('hex');

  const googleAuthUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  googleAuthUrl.searchParams.set('client_id', clientId);
  googleAuthUrl.searchParams.set('redirect_uri', redirectUri);
  googleAuthUrl.searchParams.set('response_type', 'code');
  googleAuthUrl.searchParams.set('scope', 'openid email profile');
  googleAuthUrl.searchParams.set('state', state);
  googleAuthUrl.searchParams.set('nonce', hashedNonce);
  googleAuthUrl.searchParams.set('prompt', 'select_account');

  const response = NextResponse.redirect(googleAuthUrl.toString());
  const signedCookieValue = signPayload(
    JSON.stringify({
      state,
      rawNonce,
      nextPath,
      redirectUri,
    }),
    getCookieSigningSecret()
  );

  response.cookies.set(GOOGLE_OAUTH_COOKIE, signedCookieValue, {
    httpOnly: true,
    sameSite: 'lax',
    secure: origin.startsWith('https://'),
    path: '/',
    maxAge: 60 * 10, // 10 minutes
  });

  return response;
}
