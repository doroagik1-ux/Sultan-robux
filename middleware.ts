import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { getSupabaseConfig } from '@/lib/supabase/config';

export async function middleware(request: NextRequest) {
  // If Supabase OAuth redirects back to root with ?code=..., forward cleanly to /auth/callback
  if (
    request.nextUrl.pathname === '/' &&
    request.nextUrl.searchParams.has('code')
  ) {
    const callbackUrl = request.nextUrl.clone();
    callbackUrl.pathname = '/auth/callback';
    return NextResponse.redirect(callbackUrl);
  }

  const cfg = getSupabaseConfig();
  if (!cfg) {
    return NextResponse.next();
  }

  // Skip auth lookup when there is no Supabase cookie
  const hasAuthCookie = request.cookies
    .getAll()
    .some((c) => c.name.startsWith('sb-'));
  if (!hasAuthCookie) {
    return NextResponse.next();
  }

  let response = NextResponse.next({ request });

  const supabase = createServerClient(cfg.url, cfg.key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value)
        );
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options)
        );
      },
    },
  });

  // Fast local ES256 JWT verification (~3ms via cached JWKS); only hits Auth API on refresh
  await supabase.auth.getClaims();

  return response;
}

export const config = {
  matcher: [
    // Skip /api/*, SW, PWA manifest, TWA assetlinks, icons, robots.txt & static assets
    '/((?!api|_next/static|_next/image|favicon\\.ico|robots\\.txt|firebase-messaging-sw\\.js|manifest\\.json|\\.well-known|icons/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)',
  ],
};
