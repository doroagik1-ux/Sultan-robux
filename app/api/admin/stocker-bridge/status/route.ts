import { NextResponse } from 'next/server';
import {
  isStockerBridgeOnline,
  STOCKER_ONLINE_WINDOW_MS,
} from '@/lib/stocker/bridge';
import { isStockerCryptoConfigured } from '@/lib/stocker/crypto';
import { formatShortDateTime } from '@/lib/store/logic';
import {
  getServerAuthContext,
  getSupabaseAdminClient,
} from '@/lib/supabase/admin';
import type {
  DbStockerAccountRow,
  DbStockerBridgeKeyRow,
} from '@/lib/supabase/mappers';
import type { StockerBridgeDiagnostics } from '@/lib/types';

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
    const [keysRes, stockersRes, queueRes, waitingRes] = await Promise.all([
      admin
        .from('stocker_bridge_keys')
        .select('id, active, last_used_at')
        .order('last_used_at', { ascending: false, nullsFirst: false }),
      admin
        .from('stocker_accounts')
        .select('*')
        .order('is_primary', { ascending: false })
        .order('active', { ascending: false })
        .order('created_at', { ascending: true }),
      admin
        .from('orders')
        .select('id', { count: 'exact', head: true })
        .in('status', ['payment_received', 'processing'])
        .is('stocker_dispatched_at', null),
      admin
        .from('stocker_transfer_jobs')
        .select('id', { count: 'exact', head: true })
        .eq('status', 'waiting_verification'),
    ]);

    if (keysRes.error) throw keysRes.error;
    if (stockersRes.error) throw stockersRes.error;
    if (queueRes.error) throw queueRes.error;

    const nowMs = Date.now();
    const keys = (keysRes.data ?? []) as Pick<
      DbStockerBridgeKeyRow,
      'id' | 'active' | 'last_used_at'
    >[];
    const activeKeys = keys.filter((k) => k.active);
    const latestKeyUsedIso = keys.find((k) => k.last_used_at)?.last_used_at;

    const stockers = ((stockersRes.data ?? []) as DbStockerAccountRow[]).map(
      (row) => {
        const threshold =
          row.low_stock_threshold !== undefined &&
          row.low_stock_threshold !== null
            ? Math.max(0, Number(row.low_stock_threshold) || 0)
            : 1000;
        const balance = Math.max(0, Number(row.stock_balance) || 0);
        return {
          id: row.id,
          label: row.label,
          robloxUsername: row.roblox_username,
          robloxUserId: row.roblox_user_id,
          active: Boolean(row.active),
          online:
            Boolean(row.active) &&
            isStockerBridgeOnline(row.last_bridge_seen_at, nowMs),
          lastSeenAt: row.last_bridge_seen_at
            ? formatShortDateTime(row.last_bridge_seen_at)
            : undefined,
          workerLabel: row.worker_label ?? undefined,
          cookieStatus: row.cookie_status ?? 'none',
          cookieSource: row.cookie_source ?? undefined,
          lastLiveBalance:
            row.last_live_balance !== undefined && row.last_live_balance !== null
              ? Math.max(0, Number(row.last_live_balance) || 0)
              : undefined,
          stockBalance: balance,
          lowStockThreshold: threshold,
          isLowStock: threshold > 0 && balance <= threshold,
        };
      }
    );

    const activeStockerCount = stockers.filter((s) => s.active).length;
    const onlineStockerCount = stockers.filter((s) => s.online).length;
    const readyQueueCount = queueRes.count ?? 0;
    const waitingVerificationCount = waitingRes.error ? 0 : (waitingRes.count ?? 0);
    const cryptoConfigured = isStockerCryptoConfigured();

    const warnings: string[] = [];
    if (activeKeys.length === 0) {
      warnings.push(
        'Belum ada Bridge API Key aktif. Buat 1 kunci baru lalu tempel ke scripts/stocker-worker/.env di Termux/PC.'
      );
    }
    if (!cryptoConfigured) {
      warnings.push(
        'STOCKER_COOKIE_ENCRYPTION_KEY belum diatur di environment server (form simpan cookie di /admin dinonaktifkan; mode .env lokal Termux tetap bisa dipakai).'
      );
    }
    if (activeStockerCount === 0) {
      warnings.push(
        'Belum ada akun Stocker aktif. Hubungkan minimal 1 akun Stocker di form di atas.'
      );
    } else if (onlineStockerCount === 0) {
      warnings.push(
        'Belum ada Worker Termux/PC yang sedang Online (heartbeat terakhir > 45 detik lalu). Pastikan script worker sedang berjalan.'
      );
    }
    if (waitingVerificationCount > 0) {
      warnings.push(
        `Ada ${waitingVerificationCount} transfer berstatus Menunggu Verifikasi. Cek My Transactions di Roblox lalu Konfirmasi atau Batalkan di daftar antrean.`
      );
    }

    const expiredCookieNames = stockers
      .filter(
        (s) =>
          s.active &&
          (s.cookieStatus === 'expired' || s.cookieStatus === 'challenge_required')
      )
      .map((s) => `@${s.robloxUsername}`);
    if (expiredCookieNames.length > 0) {
      warnings.push(
        `Sesi cookie bermasalah (401/403) pada: ${expiredCookieNames.join(', ')}. Perbarui cookie .ROBLOSECURITY di kartu Stocker atau .env Termux.`
      );
    }

    const lowStockNames = stockers
      .filter((s) => s.active && s.isLowStock)
      .map((s) => `@${s.robloxUsername}`);
    if (lowStockNames.length > 0) {
      warnings.push(
        `Stok menipis pada akun Stocker: ${lowStockNames.join(', ')}. Segera isi saldo stok.`
      );
    }

    const diagnostics: StockerBridgeDiagnostics = {
      ready:
        activeKeys.length > 0 &&
        onlineStockerCount > 0 &&
        waitingVerificationCount === 0,
      activeBridgeKeyCount: activeKeys.length,
      latestKeyUsedAt: latestKeyUsedIso
        ? formatShortDateTime(latestKeyUsedIso)
        : undefined,
      onlineStockerCount,
      activeStockerCount,
      readyQueueCount,
      waitingVerificationCount,
      cryptoConfigured,
      onlineWindowSeconds: Math.round(STOCKER_ONLINE_WINDOW_MS / 1000),
      checkedAt: formatShortDateTime(new Date(nowMs).toISOString()),
      stockers,
      warnings,
    };

    return NextResponse.json({ ok: true, diagnostics });
  } catch (err) {
    console.error('[GET /api/admin/stocker-bridge/status] error:', err);
    return NextResponse.json(
      { ok: false, error: 'Gagal memeriksa status koneksi Worker.' },
      { status: 500 }
    );
  }
}
