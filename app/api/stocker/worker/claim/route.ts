import { after, NextRequest, NextResponse } from 'next/server';
import { sendPushToAdmins } from '@/lib/firebase/push';
import {
  authenticateBridgeRequest,
  loadMonthDispatchedByStocker,
  loadTodayDispatchedByStocker,
  shouldStampBridgeHeartbeat,
} from '@/lib/stocker/bridge';
import { formatRobux } from '@/lib/store/logic';
import { getSupabaseAdminClient } from '@/lib/supabase/admin';
import type { DbStockerAccountRow } from '@/lib/supabase/mappers';

interface RecoveredJobRow {
  job_id: string;
  order_id: string;
  stocker_id: string;
  receiver_username: string;
  amount: number;
  roblox_transfer_id: string | null;
}

interface ClaimedJobRow {
  job_id: string;
  order_id: string;
  stocker_id: string;
  stocker_roblox_user_id: string;
  stocker_roblox_username: string;
  receiver_username: string;
  receiver_user_id: string;
  amount: number;
  idempotency_key: string;
  attempts: number;
  max_retries: number;
}

/**
 * Claims at most one queued job per stocker using FOR UPDATE SKIP LOCKED
 * after moving expired processing leases to waiting_verification.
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
      readyRobloxUserIds?: string[];
      leaseSeconds?: number;
    };

    const workerId = String(body.workerId ?? auth.keyId).trim().slice(0, 80);
    const workerLabel = String(body.workerLabel ?? auth.label ?? 'Worker Lokal')
      .trim()
      .slice(0, 60);
    const leaseSeconds = Math.max(
      30,
      Math.min(300, Math.round(Number(body.leaseSeconds) || 90))
    );
    const readyUserIds = Array.from(
      new Set(
        (Array.isArray(body.readyRobloxUserIds) ? body.readyRobloxUserIds : [])
          .map((v) => String(v ?? '').trim())
          .filter((v) => /^\d{1,20}$/.test(v))
      )
    ).slice(0, 30);

    // Move expired processing leases to waiting_verification
    const { data: recoveredData, error: recoverErr } = await admin.rpc(
      'recover_expired_stocker_jobs'
    );
    if (recoverErr) throw recoverErr;
    const recoveredRows = Array.isArray(recoveredData)
      ? (recoveredData as RecoveredJobRow[])
      : [];

    if (recoveredRows.length > 0) {
      after(async () => {
        await Promise.allSettled(
          recoveredRows.map((rec) =>
            sendPushToAdmins({
              title: `[Perlu Verifikasi] ${rec.order_id}`,
              body: `Worker terputus saat kirim ${formatRobux(rec.amount)} ke @${rec.receiver_username}${rec.roblox_transfer_id ? ` (Ref ${rec.roblox_transfer_id})` : ''}. Cek My Transactions di Roblox lalu Konfirmasi/Batalkan di /admin.`,
              url: '/admin',
              orderId: rec.order_id,
              tag: `job-waiting-${rec.job_id}`,
              eventType: 'order_status',
              requireInteraction: true,
            })
          )
        );
      });
    }

    if (readyUserIds.length === 0) {
      return NextResponse.json(
        { ok: true, recoveredCount: recoveredRows.length, job: null },
        { headers: { 'Cache-Control': 'no-store' } }
      );
    }

    // Resolve active stockers and update heartbeat (throttled)
    const { data: stockerRows, error: stockerErr } = await admin
      .from('stocker_accounts')
      .select('*')
      .in('roblox_user_id', readyUserIds)
      .eq('active', true);

    if (stockerErr) throw stockerErr;
    const stockers = (stockerRows ?? []) as DbStockerAccountRow[];
    if (stockers.length === 0) {
      return NextResponse.json(
        { ok: true, recoveredCount: recoveredRows.length, job: null },
        { headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const toStampIds = stockers
      .filter((s) => shouldStampBridgeHeartbeat(s.last_bridge_seen_at, nowMs))
      .map((s) => s.id);
    if (toStampIds.length > 0) {
      await admin
        .from('stocker_accounts')
        .update({ last_bridge_seen_at: nowIso, worker_label: workerLabel })
        .in('id', toStampIds);
    }

    // Claim next queued job atomically
    const { data: claimedData, error: claimErr } = await admin.rpc(
      'claim_stocker_transfer_job',
      {
        p_stocker_ids: stockers.map((s) => s.id),
        p_worker_id: workerId,
        p_lease_seconds: leaseSeconds,
      }
    );

    if (claimErr) throw claimErr;
    const claimed = Array.isArray(claimedData)
      ? (claimedData[0] as ClaimedJobRow | undefined)
      : (claimedData as ClaimedJobRow | null);

    if (!claimed) {
      return NextResponse.json(
        { ok: true, recoveredCount: recoveredRows.length, job: null },
        { headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const [todayMap, monthMap] = await Promise.all([
      loadTodayDispatchedByStocker(admin),
      loadMonthDispatchedByStocker(admin),
    ]);
    const matchedStocker = stockers.find((s) => s.id === claimed.stocker_id);

    return NextResponse.json(
      {
        ok: true,
        recoveredCount: recoveredRows.length,
        job: {
          jobId: claimed.job_id,
          orderId: claimed.order_id,
          stockerId: claimed.stocker_id,
          stockerUserId: claimed.stocker_roblox_user_id,
          stockerUsername: claimed.stocker_roblox_username,
          receiverUsername: claimed.receiver_username,
          receiverUserId: claimed.receiver_user_id,
          amount: Number(claimed.amount),
          idempotencyKey: claimed.idempotency_key,
          attempts: Number(claimed.attempts),
          maxRetries: Number(claimed.max_retries),
          stockBalance: matchedStocker ? Number(matchedStocker.stock_balance) || 0 : 0,
          dailyUsedWib: todayMap.get(claimed.stocker_id) ?? 0,
          dailyLimit: matchedStocker ? Math.max(0, Number(matchedStocker.daily_limit) || 0) : 0,
          monthlyUsedWib: monthMap.get(claimed.stocker_id) ?? 0,
          monthlyLimit: matchedStocker ? Math.max(0, Number(matchedStocker.monthly_limit) || 0) : 0,
          perTransferLimit: matchedStocker
            ? Math.max(0, Number(matchedStocker.per_transfer_limit) || 0)
            : 0,
        },
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    console.error('[POST /api/stocker/worker/claim] error:', err);
    return NextResponse.json(
      { ok: false, error: 'Gagal mengambil antrean transfer worker.' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
