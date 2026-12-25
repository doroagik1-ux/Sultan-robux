import { after, NextRequest, NextResponse } from 'next/server';
import { sendPushToAdmins } from '@/lib/firebase/push';
import {
  authenticateBridgeRequest,
  loadMonthDispatchedByStocker,
  loadReservedByStocker,
  loadTodayDispatchedByStocker,
  STOCKER_ONLINE_WINDOW_MS,
} from '@/lib/stocker/bridge';
import {
  decryptStockerCookie,
  isStockerCryptoConfigured,
} from '@/lib/stocker/crypto';
import { getSupabaseAdminClient } from '@/lib/supabase/admin';
import type { DbStockerAccountRow } from '@/lib/supabase/mappers';
import type { StockerCookieSource, StockerCookieStatus } from '@/lib/types';

interface WorkerAccountReport {
  robloxUserId?: string;
  cookieSource?: StockerCookieSource;
  cookieStatus?: StockerCookieStatus;
  liveBalance?: number | null;
  perTransferLimit?: number | null;
  dailyLimit?: number | null;
  monthlyLimit?: number | null;
  error?: string | null;
}

const VALID_COOKIE_STATUSES = new Set<StockerCookieStatus>([
  'none',
  'pending_check',
  'valid',
  'expired',
  'challenge_required',
]);

const VALID_COOKIE_SOURCES = new Set<StockerCookieSource>([
  'local_env',
  'admin_panel',
]);

/**
 * Local Worker Sync & Heartbeat (Termux Android / PC / VM).
 * - Stamps live worker online status + Roblox balance/limit telemetry.
 * - Optionally returns decrypted admin-panel cookies over HTTPS when
 *   `includeAdminCookies: true` (Mode 2). Workers using purely local `.env`
 *   cookies can set `includeAdminCookies: false` so cookies never cross the wire.
 */
export async function POST(request: NextRequest) {
  const admin = getSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json(
      { ok: false, error: 'Layanan belum tersedia.' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const auth = await authenticateBridgeRequest(
    admin,
    request.headers.get('authorization')
  );
  if (!auth.ok) {
    return NextResponse.json(
      { ok: false, error: auth.error },
      { status: 401, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  try {
    const body = (await request.json().catch(() => ({}))) as {
      workerId?: string;
      workerLabel?: string;
      includeAdminCookies?: boolean;
      reports?: WorkerAccountReport[];
      seenRobloxUserIds?: string[];
    };

    const workerLabel = String(body.workerLabel ?? auth.label ?? 'Worker Lokal')
      .trim()
      .slice(0, 60);
    const includeAdminCookies = body.includeAdminCookies === true;
    const reports = Array.isArray(body.reports) ? body.reports.slice(0, 30) : [];
    const seenIds = new Set(
      Array.isArray(body.seenRobloxUserIds)
        ? body.seenRobloxUserIds
            .map((v) => String(v ?? '').trim())
            .filter((v) => /^\d{1,20}$/.test(v))
        : []
    );

    const [stockersRes, credsRes, todayMap, monthMap, reservedMap] =
      await Promise.all([
        admin
          .from('stocker_accounts')
          .select('*')
          .eq('active', true)
          .order('is_primary', { ascending: false })
          .order('created_at', { ascending: true }),
        admin
          .from('stocker_credentials')
          .select('stocker_id, encrypted_cookie, cookie_fingerprint, updated_at'),
        loadTodayDispatchedByStocker(admin),
        loadMonthDispatchedByStocker(admin),
        loadReservedByStocker(admin),
      ]);

    if (stockersRes.error) throw stockersRes.error;

    const stockers = (stockersRes.data ?? []) as DbStockerAccountRow[];
    const stockerByUserId = new Map<string, DbStockerAccountRow>();
    for (const s of stockers) {
      stockerByUserId.set(s.roblox_user_id, s);
    }

    const credByStockerId = new Map<
      string,
      { encrypted_cookie: string; cookie_fingerprint: string; updated_at: string }
    >();
    if (!credsRes.error && Array.isArray(credsRes.data)) {
      for (const c of credsRes.data as Array<{
        stocker_id: string;
        encrypted_cookie: string;
        cookie_fingerprint: string;
        updated_at: string;
      }>) {
        credByStockerId.set(c.stocker_id, c);
      }
    }

    const nowIso = new Date().toISOString();
    const alertNotifications: Array<{ title: string; body: string; tag: string }> =
      [];

    // Apply telemetry reports from worker
    for (const rep of reports) {
      const uid = String(rep.robloxUserId ?? '').trim();
      if (!/^\d{1,20}$/.test(uid)) continue;
      const stocker = stockerByUserId.get(uid);
      if (!stocker) continue;
      seenIds.delete(uid);

      const patch: Record<string, unknown> = {
        last_bridge_seen_at: nowIso,
        worker_label: workerLabel,
        cookie_last_checked_at: nowIso,
      };

      const nextStatus =
        rep.cookieStatus && VALID_COOKIE_STATUSES.has(rep.cookieStatus)
          ? rep.cookieStatus
          : undefined;
      if (nextStatus) {
        patch.cookie_status = nextStatus;
        if (
          (nextStatus === 'expired' || nextStatus === 'challenge_required') &&
          stocker.cookie_status !== nextStatus
        ) {
          alertNotifications.push({
            title:
              nextStatus === 'expired'
                ? `[Cookie Expired] @${stocker.roblox_username}`
                : `[Challenge Roblox] @${stocker.roblox_username}`,
            body:
              nextStatus === 'expired'
                ? `Cookie .ROBLOSECURITY akun ${stocker.label} ditolak Roblox (401). Tempel cookie baru di Panel Admin -> Tab Stocker atau .env Termux.`
                : `Roblox meminta verifikasi challenge (403) pada ${stocker.label}. Cek akun secara manual di browser Roblox.`,
            tag: `stocker-cookie-${nextStatus}-${stocker.id}`,
          });
        }
      }

      if (rep.cookieSource && VALID_COOKIE_SOURCES.has(rep.cookieSource)) {
        patch.cookie_source = rep.cookieSource;
      }

      if (typeof rep.liveBalance === 'number' && Number.isFinite(rep.liveBalance)) {
        patch.last_live_balance = Math.max(
          0,
          Math.min(100_000_000, Math.round(rep.liveBalance))
        );
        patch.last_live_synced_at = nowIso;
      }

      if (
        typeof rep.perTransferLimit === 'number' &&
        Number.isFinite(rep.perTransferLimit) &&
        rep.perTransferLimit >= 0
      ) {
        patch.per_transfer_limit = Math.min(
          10_000_000,
          Math.round(rep.perTransferLimit)
        );
      }

      if (
        typeof rep.monthlyLimit === 'number' &&
        Number.isFinite(rep.monthlyLimit) &&
        rep.monthlyLimit > 0 &&
        (!stocker.monthly_limit || stocker.monthly_limit === 0)
      ) {
        patch.monthly_limit = Math.min(
          100_000_000,
          Math.round(rep.monthlyLimit)
        );
      }

      if (typeof rep.error === 'string' && rep.error.trim()) {
        patch.cookie_last_error = rep.error.trim().slice(0, 240);
      } else if (nextStatus === 'valid') {
        patch.cookie_last_error = null;
      }

      await admin.from('stocker_accounts').update(patch).eq('id', stocker.id);

      // Keep local snapshot updated for response
      if (nextStatus) stocker.cookie_status = nextStatus;
      if (patch.cookie_source) {
        stocker.cookie_source = patch.cookie_source as StockerCookieSource;
      }
      if (typeof patch.last_live_balance === 'number') {
        stocker.last_live_balance = patch.last_live_balance;
      }
      if (typeof patch.per_transfer_limit === 'number') {
        stocker.per_transfer_limit = patch.per_transfer_limit;
      }
      if (typeof patch.monthly_limit === 'number') {
        stocker.monthly_limit = patch.monthly_limit;
      }
    }

    // Stamp heartbeat for any additional seen accounts without full telemetry
    for (const uid of seenIds) {
      const stocker = stockerByUserId.get(uid);
      if (!stocker) continue;
      await admin
        .from('stocker_accounts')
        .update({ last_bridge_seen_at: nowIso, worker_label: workerLabel })
        .eq('id', stocker.id);
    }

    if (alertNotifications.length > 0) {
      after(async () => {
        await Promise.allSettled(
          alertNotifications.map((item) =>
            sendPushToAdmins({
              title: item.title,
              body: item.body,
              url: '/admin',
              tag: item.tag,
              eventType: 'order_status',
              requireInteraction: true,
            })
          )
        );
      });
    }

    const canDecrypt = includeAdminCookies && isStockerCryptoConfigured();
    const accounts = stockers.map((stocker) => {
      const cred = credByStockerId.get(stocker.id);
      let adminCookie: string | undefined;
      if (canDecrypt && cred) {
        try {
          adminCookie = decryptStockerCookie(cred.encrypted_cookie);
        } catch (err) {
          console.error(
            `[POST /api/stocker/worker/sync] Failed decrypting cookie for ${stocker.id}:`,
            err instanceof Error ? err.message : 'decrypt_error'
          );
        }
      }

      return {
        stockerId: stocker.id,
        label: stocker.label,
        robloxUsername: stocker.roblox_username,
        robloxUserId: stocker.roblox_user_id,
        stockBalance: Number(stocker.stock_balance) || 0,
        dailyLimit: Math.max(0, Number(stocker.daily_limit) || 0),
        dailyUsedWib: todayMap.get(stocker.id) ?? 0,
        monthlyLimit: Math.max(0, Number(stocker.monthly_limit) || 0),
        monthlyUsedWib: monthMap.get(stocker.id) ?? 0,
        perTransferLimit: Math.max(0, Number(stocker.per_transfer_limit) || 0),
        reservedBalance: reservedMap.get(stocker.id) ?? 0,
        cookieStatus: stocker.cookie_status ?? 'none',
        cookieSource: stocker.cookie_source ?? null,
        adminCookieConfigured: Boolean(cred),
        adminCookieFingerprint: cred?.cookie_fingerprint ?? null,
        ...(adminCookie ? { adminCookie } : {}),
      };
    });

    return NextResponse.json(
      {
        ok: true,
        onlineWindowSeconds: Math.round(STOCKER_ONLINE_WINDOW_MS / 1000),
        accounts,
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    console.error('[POST /api/stocker/worker/sync] error:', err);
    return NextResponse.json(
      { ok: false, error: 'Gagal menyinkronkan status worker.' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
