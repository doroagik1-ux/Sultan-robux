import { NextRequest, NextResponse } from 'next/server';
import {
  loadMonthDispatchedByStocker,
  loadReservedByStocker,
  loadTodayDispatchedByStocker,
} from '@/lib/stocker/bridge';
import {
  computeCookieFingerprint,
  encryptStockerCookie,
  isStockerCryptoConfigured,
  normalizeRoblosecurityCookie,
  StockerCookieValidationError,
  StockerCryptoConfigError,
} from '@/lib/stocker/crypto';
import {
  getServerAuthContext,
  getSupabaseAdminClient,
} from '@/lib/supabase/admin';
import {
  mapStockerAccountRow,
  type DbStockerAccountRow,
} from '@/lib/supabase/mappers';

/**
 * Write-only Cookie `.ROBLOSECURITY` vault endpoint for Admin Panel (`/admin` -> Tab Stocker).
 * - Validates cookie syntax locally (NEVER calls Roblox from cloud datacenter IP so session protection isn't tripped!).
 * - Encrypts via AES-256-GCM into locked `public.stocker_credentials` table (`service_role` only).
 * - Never echoes cookie values back to the browser.
 */
export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const admin = getSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json(
      { ok: false, error: 'Layanan belum tersedia saat ini.' },
      { status: 503 }
    );
  }

  const { user, isAdmin } = await getServerAuthContext();
  if (!user) {
    return NextResponse.json(
      { ok: false, error: 'Silakan masuk sebagai admin.' },
      { status: 401 }
    );
  }
  if (!isAdmin) {
    return NextResponse.json(
      { ok: false, error: 'Khusus pengelola toko.' },
      { status: 403 }
    );
  }

  if (!isStockerCryptoConfigured()) {
    return NextResponse.json(
      {
        ok: false,
        error:
          'Variabel server STOCKER_COOKIE_ENCRYPTION_KEY belum diatur di server/Vercel. Tambahkan 64 karakter hex terlebih dahulu untuk menyimpan cookie terenkripsi.',
      },
      { status: 503 }
    );
  }

  const { id } = await context.params;
  const stockerId = decodeURIComponent(id);

  try {
    const body = (await request.json().catch(() => ({}))) as {
      cookie?: string;
    };

    const normalized = normalizeRoblosecurityCookie(body.cookie);
    const encryptedCookie = encryptStockerCookie(normalized);
    const fingerprint = computeCookieFingerprint(normalized);

    const { data: stockerData, error: findErr } = await admin
      .from('stocker_accounts')
      .select('id')
      .eq('id', stockerId)
      .maybeSingle();

    if (findErr) throw findErr;
    if (!stockerData) {
      return NextResponse.json(
        { ok: false, error: 'Akun Stocker tidak ditemukan.' },
        { status: 404 }
      );
    }

    const nowIso = new Date().toISOString();
    const { error: credErr } = await admin.from('stocker_credentials').upsert(
      {
        stocker_id: stockerId,
        encrypted_cookie: encryptedCookie,
        cookie_fingerprint: fingerprint,
        updated_at: nowIso,
      },
      { onConflict: 'stocker_id' }
    );
    if (credErr) throw credErr;

    const { data: updatedRow, error: updErr } = await admin
      .from('stocker_accounts')
      .update({
        cookie_status: 'pending_check',
        cookie_source: 'admin_panel',
        cookie_updated_at: nowIso,
        cookie_last_error: null,
      })
      .eq('id', stockerId)
      .select('*')
      .single();

    if (updErr) throw updErr;

    const [todayMap, monthMap, reservedMap] = await Promise.all([
      loadTodayDispatchedByStocker(admin),
      loadMonthDispatchedByStocker(admin),
      loadReservedByStocker(admin),
    ]);

    return NextResponse.json(
      {
        ok: true,
        stocker: mapStockerAccountRow(
          updatedRow as DbStockerAccountRow,
          todayMap.get(stockerId) ?? 0,
          {
            monthlyDispatchedThisMonth: monthMap.get(stockerId) ?? 0,
            reservedBalance: reservedMap.get(stockerId) ?? 0,
            cookieConfigured: true,
          }
        ),
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    if (err instanceof StockerCookieValidationError) {
      return NextResponse.json(
        { ok: false, error: err.message },
        { status: 400 }
      );
    }
    if (err instanceof StockerCryptoConfigError) {
      return NextResponse.json(
        { ok: false, error: err.message },
        { status: 503 }
      );
    }
    console.error('[POST /api/admin/stockers/[id]/cookie] error:', err);
    return NextResponse.json(
      { ok: false, error: 'Gagal menyimpan cookie sesi Stocker.' },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const admin = getSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json(
      { ok: false, error: 'Layanan belum tersedia saat ini.' },
      { status: 503 }
    );
  }

  const { user, isAdmin } = await getServerAuthContext();
  if (!user) {
    return NextResponse.json(
      { ok: false, error: 'Silakan masuk sebagai admin.' },
      { status: 401 }
    );
  }
  if (!isAdmin) {
    return NextResponse.json(
      { ok: false, error: 'Khusus pengelola toko.' },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  const stockerId = decodeURIComponent(id);

  try {
    await admin
      .from('stocker_credentials')
      .delete()
      .eq('stocker_id', stockerId);

    const { data: updatedRow, error: updErr } = await admin
      .from('stocker_accounts')
      .update({
        cookie_status: 'none',
        cookie_source: null,
        cookie_updated_at: null,
        cookie_last_checked_at: null,
        cookie_last_error: null,
      })
      .eq('id', stockerId)
      .select('*')
      .maybeSingle();

    if (updErr) throw updErr;
    if (!updatedRow) {
      return NextResponse.json(
        { ok: false, error: 'Akun Stocker tidak ditemukan.' },
        { status: 404 }
      );
    }

    const [todayMap, monthMap, reservedMap] = await Promise.all([
      loadTodayDispatchedByStocker(admin),
      loadMonthDispatchedByStocker(admin),
      loadReservedByStocker(admin),
    ]);

    return NextResponse.json(
      {
        ok: true,
        stocker: mapStockerAccountRow(
          updatedRow as DbStockerAccountRow,
          todayMap.get(stockerId) ?? 0,
          {
            monthlyDispatchedThisMonth: monthMap.get(stockerId) ?? 0,
            reservedBalance: reservedMap.get(stockerId) ?? 0,
            cookieConfigured: false,
          }
        ),
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    console.error('[DELETE /api/admin/stockers/[id]/cookie] error:', err);
    return NextResponse.json(
      { ok: false, error: 'Gagal menghapus cookie sesi Stocker.' },
      { status: 500 }
    );
  }
}
