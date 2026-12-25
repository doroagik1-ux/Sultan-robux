import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { sanitizeRobloxAvatarUrl } from '@/lib/security';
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
import { validateRobloxUsername } from '@/lib/store/logic';
import {
  getServerAuthContext,
  getSupabaseAdminClient,
} from '@/lib/supabase/admin';
import {
  mapStockerAccountRow,
  mapStockerLedgerRow,
  type DbStockerAccountRow,
  type DbStockerLedgerRow,
} from '@/lib/supabase/mappers';

async function fetchPublicRobloxGroupName(
  groupId: string
): Promise<string | null> {
  if (!/^\d{1,15}$/.test(groupId)) return null;
  try {
    const res = await fetch(`https://groups.roblox.com/v1/groups/${groupId}`, {
      signal: AbortSignal.timeout(2200),
      headers: { Accept: 'application/json' },
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { name?: string };
    return typeof data.name === 'string' && data.name.trim()
      ? data.name.trim().slice(0, 80)
      : null;
  } catch {
    return null;
  }
}

export async function GET() {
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

  try {
    const [stockersRes, ledgerRes, credsRes, todayMap, monthMap, reservedMap] =
      await Promise.all([
        admin
          .from('stocker_accounts')
          .select('*')
          .order('is_primary', { ascending: false })
          .order('active', { ascending: false })
          .order('created_at', { ascending: true }),
        admin
          .from('stocker_ledger')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(40),
        admin.from('stocker_credentials').select('stocker_id'),
        loadTodayDispatchedByStocker(admin),
        loadMonthDispatchedByStocker(admin),
        loadReservedByStocker(admin),
      ]);

    if (stockersRes.error) throw stockersRes.error;
    if (ledgerRes.error) throw ledgerRes.error;

    const credSet = new Set(
      !credsRes.error && Array.isArray(credsRes.data)
        ? (credsRes.data as Array<{ stocker_id: string }>).map(
            (r) => r.stocker_id
          )
        : []
    );

    return NextResponse.json({
      ok: true,
      stockerCryptoConfigured: isStockerCryptoConfigured(),
      stockers: ((stockersRes.data ?? []) as DbStockerAccountRow[]).map((row) =>
        mapStockerAccountRow(row, todayMap.get(row.id) ?? 0, {
          monthlyDispatchedThisMonth: monthMap.get(row.id) ?? 0,
          reservedBalance: reservedMap.get(row.id) ?? 0,
          cookieConfigured:
            credSet.has(row.id) || (row.cookie_status ?? 'none') !== 'none',
        })
      ),
      stockerLedger: ((ledgerRes.data ?? []) as DbStockerLedgerRow[]).map(
        mapStockerLedgerRow
      ),
    });
  } catch (err) {
    console.error('[GET /api/admin/stockers] error:', err);
    return NextResponse.json(
      { ok: false, error: 'Gagal memuat daftar akun stocker.' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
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

  try {
    const body = (await request.json()) as {
      label?: string;
      robloxUsername?: string;
      robloxUserId?: string;
      robloxDisplayName?: string;
      robloxAvatarUrl?: string;
      groupId?: string;
      groupName?: string;
      stockBalance?: number;
      dailyLimit?: number;
      monthlyLimit?: number;
      lowStockThreshold?: number;
      autoAssignEnabled?: boolean;
      robloxPlusActive?: boolean;
      isPrimary?: boolean;
      notes?: string;
      robloxCookie?: string;
    };

    const cleanUsername = String(body.robloxUsername ?? '').trim();
    const userCheck = validateRobloxUsername(cleanUsername);
    if (!userCheck.valid) {
      return NextResponse.json(
        {
          ok: false,
          error: userCheck.error ?? 'Username Roblox Stocker tidak valid.',
        },
        { status: 400 }
      );
    }

    const cleanUserId = String(body.robloxUserId ?? '').trim();
    if (!/^\d{1,20}$/.test(cleanUserId)) {
      return NextResponse.json(
        {
          ok: false,
          error:
            'Verifikasi akun Roblox Stocker terlebih dahulu sebelum menghubungkan.',
        },
        { status: 400 }
      );
    }

    const stockBalance = Math.max(
      0,
      Math.min(10_000_000, Math.round(Number(body.stockBalance) || 0))
    );
    const dailyLimit =
      body.dailyLimit !== undefined
        ? Math.max(
            0,
            Math.min(10_000_000, Math.round(Number(body.dailyLimit) || 0))
          )
        : 10000;
    const monthlyLimit =
      body.monthlyLimit !== undefined
        ? Math.max(
            0,
            Math.min(100_000_000, Math.round(Number(body.monthlyLimit) || 0))
          )
        : 0;
    const lowStockThreshold =
      body.lowStockThreshold !== undefined
        ? Math.max(
            0,
            Math.min(10_000_000, Math.round(Number(body.lowStockThreshold) || 0))
          )
        : 1000;
    const autoAssignEnabled = body.autoAssignEnabled !== false;
    const robloxPlusActive = body.robloxPlusActive !== false;
    const label =
      String(body.label ?? '').trim().slice(0, 60) || `Stocker @${cleanUsername}`;
    const safeDisplayName =
      String(body.robloxDisplayName ?? '').trim().slice(0, 60) || cleanUsername;
    const safeAvatarUrl = sanitizeRobloxAvatarUrl(body.robloxAvatarUrl);
    const cleanGroupId = String(body.groupId ?? '')
      .trim()
      .replace(/\D/g, '')
      .slice(0, 15);
    const notes = String(body.notes ?? '').trim().slice(0, 200);

    let resolvedGroupName: string | null =
      String(body.groupName ?? '').trim().slice(0, 80) || null;
    if (cleanGroupId && !resolvedGroupName) {
      resolvedGroupName = await fetchPublicRobloxGroupName(cleanGroupId);
    }

    // Check existing count so the first connected stocker automatically becomes primary
    const { count: existingCount } = await admin
      .from('stocker_accounts')
      .select('id', { count: 'exact', head: true });

    const shouldBePrimary = Boolean(body.isPrimary) || (existingCount ?? 0) === 0;
    if (shouldBePrimary) {
      await admin
        .from('stocker_accounts')
        .update({ is_primary: false })
        .eq('is_primary', true);
    }

    const rawCookie = String(body.robloxCookie ?? '').trim();
    let preparedCookie: { encrypted: string; fingerprint: string } | null = null;
    if (rawCookie) {
      const normalized = normalizeRoblosecurityCookie(rawCookie);
      preparedCookie = {
        encrypted: encryptStockerCookie(normalized),
        fingerprint: computeCookieFingerprint(normalized),
      };
    }

    const nowIso = new Date().toISOString();
    const id = `stk-${Date.now().toString(36)}-${crypto
      .randomBytes(2)
      .toString('hex')}`;

    const { data, error } = await admin
      .from('stocker_accounts')
      .insert({
        id,
        label,
        roblox_username: cleanUsername,
        roblox_user_id: cleanUserId,
        roblox_display_name: safeDisplayName,
        roblox_avatar_url: safeAvatarUrl,
        group_id: cleanGroupId || null,
        group_name: cleanGroupId ? resolvedGroupName : null,
        stock_balance: stockBalance,
        total_dispatched: 0,
        daily_limit: dailyLimit,
        monthly_limit: monthlyLimit,
        low_stock_threshold: lowStockThreshold,
        auto_assign_enabled: autoAssignEnabled,
        roblox_plus_active: robloxPlusActive,
        cookie_status: preparedCookie ? 'pending_check' : 'none',
        cookie_source: preparedCookie ? 'admin_panel' : null,
        cookie_updated_at: preparedCookie ? nowIso : null,
        is_primary: shouldBePrimary,
        active: true,
        notes,
      })
      .select('*')
      .single();

    if (error) {
      if (error.code === '23505') {
        return NextResponse.json(
          {
            ok: false,
            error: `Akun Stocker @${cleanUsername} sudah terhubung di dashboard.`,
          },
          { status: 409 }
        );
      }
      throw error;
    }

    if (preparedCookie) {
      await admin.from('stocker_credentials').upsert(
        {
          stocker_id: id,
          encrypted_cookie: preparedCookie.encrypted,
          cookie_fingerprint: preparedCookie.fingerprint,
          updated_at: nowIso,
        },
        { onConflict: 'stocker_id' }
      );
    }

    let ledgerEntry = null;
    if (stockBalance > 0) {
      const ledgerId = `ldg-${Date.now().toString(36)}-${crypto
        .randomBytes(3)
        .toString('hex')}`;
      const { data: ledgerRow } = await admin
        .from('stocker_ledger')
        .insert({
          id: ledgerId,
          stocker_id: id,
          order_id: null,
          entry_type: 'topup',
          amount: stockBalance,
          balance_after: stockBalance,
          target_roblox_username: cleanUsername,
          note: `Saldo stok awal saat menghubungkan ${label}`,
        })
        .select('*')
        .single();
      if (ledgerRow) {
        ledgerEntry = mapStockerLedgerRow(ledgerRow as DbStockerLedgerRow);
      }
    }

    return NextResponse.json(
      {
        ok: true,
        stocker: mapStockerAccountRow(data as DbStockerAccountRow, 0, {
          monthlyDispatchedThisMonth: 0,
          reservedBalance: 0,
          cookieConfigured: Boolean(preparedCookie),
        }),
        ledgerEntry,
      },
      { status: 201 }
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
    console.error('[POST /api/admin/stockers] error:', err);
    return NextResponse.json(
      { ok: false, error: 'Gagal menghubungkan akun stocker.' },
      { status: 500 }
    );
  }
}
