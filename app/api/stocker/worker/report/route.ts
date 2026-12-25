import crypto from 'node:crypto';
import { after, NextRequest, NextResponse } from 'next/server';
import { sendPushToAdmins, sendPushToUser } from '@/lib/firebase/push';
import { maybeSendLowStockAdminAlert } from '@/lib/stocker/alerts';
import { authenticateBridgeRequest } from '@/lib/stocker/bridge';
import {
  advanceOrderStatus,
  formatRobux,
  formatShortDateTime,
} from '@/lib/store/logic';
import { getSupabaseAdminClient } from '@/lib/supabase/admin';
import {
  mapOrderRow,
  type DbOrderRow,
  type DbStockerAccountRow,
  type DbStockerTransferJobRow,
} from '@/lib/supabase/mappers';

type WorkerReportAction =
  | 'process_started'
  | 'completed'
  | 'retryable'
  | 'waiting_verification'
  | 'failed';

/**
 * Local Worker Report Endpoint (Termux Android / PC / VM).
 * Receives transfer execution outcomes and enforces anti-double-send invariants:
 * - `process_started` stamps `process_attempted = true` before moving Robux.
 * - `completed` atomically deducts stock & completes order via RPC.
 * - `retryable` ONLY re-queues if `process_attempted === false` & retries remain;
 *   otherwise forcibly escalates to `waiting_verification`.
 * - `waiting_verification` pauses that stocker's queue & triggers high-priority Admin FCM.
 * - `failed` records terminal failure & alerts Admin (marking cookie expired on 401).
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
    const body = (await request.json()) as {
      jobId?: string;
      action?: WorkerReportAction;
      robloxTransferId?: string | null;
      receiverUserId?: string | null;
      error?: string | null;
      note?: string | null;
      cookieExpired?: boolean;
      challengeRequired?: boolean;
      liveBalanceAfter?: number | null;
    };

    const jobId = String(body.jobId ?? '').trim();
    const action = body.action;
    const robloxTransferId = String(body.robloxTransferId ?? '')
      .trim()
      .slice(0, 120);
    const errorMsg = String(body.error ?? '').trim().slice(0, 320);
    const note = String(body.note ?? '').trim().slice(0, 160);

    if (
      !jobId ||
      (action !== 'process_started' &&
        action !== 'completed' &&
        action !== 'retryable' &&
        action !== 'waiting_verification' &&
        action !== 'failed')
    ) {
      return NextResponse.json(
        { ok: false, error: 'jobId dan action laporan worker wajib diisi.' },
        { status: 400, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const { data: jobData, error: jobErr } = await admin
      .from('stocker_transfer_jobs')
      .select('*')
      .eq('id', jobId)
      .maybeSingle();

    if (jobErr) throw jobErr;
    if (!jobData) {
      return NextResponse.json(
        { ok: false, error: 'Transfer job tidak ditemukan.' },
        { status: 404, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const job = jobData as DbStockerTransferJobRow;
    const nowIso = new Date().toISOString();

// Stamp process_attempted before moving Robux so crashes do not auto-retry
    if (action === 'process_started') {
      const nextLease = new Date(Date.now() + 90_000).toISOString();
      await admin
        .from('stocker_transfer_jobs')
        .update({
          process_attempted: true,
          roblox_transfer_id: robloxTransferId || job.roblox_transfer_id,
          lease_expires_at: nextLease,
        })
        .eq('id', job.id)
        .eq('status', 'processing');

      return NextResponse.json(
        { ok: true, jobId: job.id, status: 'processing', processAttempted: true },
        { headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const [orderRes, stockerRes] = await Promise.all([
      admin.from('orders').select('*').eq('id', job.order_id).maybeSingle(),
      admin
        .from('stocker_accounts')
        .select('*')
        .eq('id', job.stocker_id)
        .maybeSingle(),
    ]);

    if (orderRes.error) throw orderRes.error;
    if (stockerRes.error) throw stockerRes.error;

    if (!orderRes.data || !stockerRes.data) {
      return NextResponse.json(
        { ok: false, error: 'Pesanan atau akun Stocker tidak ditemukan.' },
        { status: 404, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const orderRow = orderRes.data as DbOrderRow;
    const stockerRow = stockerRes.data as DbStockerAccountRow;

    // Completed: deduct stock atomically and notify buyer/admin
    if (action === 'completed') {
      const finalTransferId = robloxTransferId || job.roblox_transfer_id || '';
      if (orderRow.stocker_dispatched_at || orderRow.status === 'completed') {
        await admin
          .from('stocker_transfer_jobs')
          .update({
            status: 'completed',
            roblox_transfer_id: finalTransferId || null,
            last_error: null,
            lease_expires_at: null,
            completed_at: job.completed_at ?? nowIso,
          })
          .eq('id', job.id);

        return NextResponse.json(
          {
            ok: true,
            alreadyCompleted: true,
            orderId: orderRow.id,
            jobId: job.id,
          },
          { headers: { 'Cache-Control': 'no-store' } }
        );
      }

      if (orderRow.status === 'waiting_proof') {
        return NextResponse.json(
          { ok: false, error: 'Pembayaran pesanan belum dikonfirmasi.' },
          { status: 409, headers: { 'Cache-Control': 'no-store' } }
        );
      }

      const formattedNow = formatShortDateTime(nowIso);
      const mapped = mapOrderRow(orderRow);
      const advanced = advanceOrderStatus(mapped, 'completed', formattedNow);
      const receiptLabel = finalTransferId
        ? `Ref ${finalTransferId}`
        : 'Worker Otomatis';

      const timelineWithReceipt = advanced.timeline.map((step) => {
        if (step.status === 'robux_sent') {
          return {
            ...step,
            note: finalTransferId
              ? `Transfer ${formatRobux(orderRow.robux_amount)} dikirim (${receiptLabel})`
              : `Transfer ${formatRobux(orderRow.robux_amount)} dikirim otomatis`,
          };
        }
        if (step.status === 'completed') {
          return {
            ...step,
            note: note
              ? `Pesanan selesai · ${note}`
              : finalTransferId
                ? `Pesanan selesai · Terima bersih (${receiptLabel})`
                : 'Pesanan selesai · Robux berhasil masuk',
          };
        }
        return step;
      });

      const ledgerId = `ldg-${Date.now().toString(36)}-${crypto
        .randomBytes(3)
        .toString('hex')}`;

      const { data: rpcData, error: rpcErr } = await admin.rpc(
        'dispatch_stocker_transfer_with_receipt',
        {
          p_order_id: orderRow.id,
          p_stocker_id: stockerRow.id,
          p_transfer_note: note || `Terkirim otomatis (${receiptLabel})`,
          p_timeline: timelineWithReceipt,
          p_ledger_id: ledgerId,
          p_receipt_id: finalTransferId || null,
        }
      );

      if (rpcErr) {
        const msg = rpcErr.message || '';
        if (!msg.includes('ORDER_ALREADY_DISPATCHED')) {
          throw rpcErr;
        }
      }

      await admin
        .from('stocker_transfer_jobs')
        .update({
          status: 'completed',
          process_attempted: true,
          roblox_transfer_id: finalTransferId || null,
          last_error: null,
          lease_expires_at: null,
          completed_at: nowIso,
        })
        .eq('id', job.id);

      const rpcResult = Array.isArray(rpcData)
        ? (rpcData[0] as { new_stock_balance?: number } | undefined)
        : (rpcData as { new_stock_balance?: number } | null);
      const remainingStockAfter =
        rpcResult?.new_stock_balance !== undefined
          ? Number(rpcResult.new_stock_balance)
          : Math.max(0, stockerRow.stock_balance - orderRow.robux_amount);

      const stockerPatch: Record<string, unknown> = {
        last_bridge_seen_at: nowIso,
        cookie_status: 'valid',
        cookie_last_checked_at: nowIso,
        cookie_last_error: null,
      };
      if (
        typeof body.liveBalanceAfter === 'number' &&
        Number.isFinite(body.liveBalanceAfter)
      ) {
        stockerPatch.last_live_balance = Math.max(
          0,
          Math.round(body.liveBalanceAfter)
        );
        stockerPatch.last_live_synced_at = nowIso;
      }

      after(async () => {
        const tasks: Promise<unknown>[] = [
          Promise.resolve(
            admin
              .from('stocker_accounts')
              .update(stockerPatch)
              .eq('id', stockerRow.id)
          ),
          sendPushToAdmins({
            title: `[Robux Terkirim] ${orderRow.id}`,
            body: `${formatRobux(orderRow.robux_amount)} sukses dikirim @${stockerRow.roblox_username} ke @${orderRow.roblox_username} (${receiptLabel}).`,
            url: '/admin',
            orderId: orderRow.id,
            tag: `order-done-${orderRow.id}`,
            eventType: 'order_status',
          }),
          maybeSendLowStockAdminAlert(admin, {
            ...stockerRow,
            stock_balance: remainingStockAfter,
          }),
        ];

        if (orderRow.user_id) {
          const targetUserId = orderRow.user_id;
          tasks.push(
            Promise.resolve(
              admin.from('notifications').insert({
                id: `notif-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
                user_id: targetUserId,
                title: `Pesanan Selesai · ${orderRow.id}`,
                message: `${formatRobux(orderRow.robux_amount)} berhasil dikirim ke akun @${orderRow.roblox_username}. Terima kasih telah bertransaksi di Sultan Store.`,
                order_id: orderRow.id,
                read: false,
              })
            ),
            sendPushToUser(targetUserId, {
              title: 'Pesanan Selesai, Robux Masuk',
              body: `${formatRobux(orderRow.robux_amount)} (${orderRow.id}) telah dikirim otomatis ke akun @${orderRow.roblox_username}. Silakan cek saldo Roblox kamu.`,
              url: `/lacak?q=${encodeURIComponent(orderRow.id.replace(/^#/, ''))}`,
              orderId: orderRow.id,
              tag: `order-status-${orderRow.id}`,
              eventType: 'order_status',
            })
          );
        }

        await Promise.allSettled(tasks);
      });

      return NextResponse.json(
        {
          ok: true,
          jobId: job.id,
          orderId: orderRow.id,
          status: 'completed',
          receiptId: finalTransferId || null,
        },
        { headers: { 'Cache-Control': 'no-store' } }
      );
    }

    // Retryable: only re-queue if process-transfer was never attempted
    if (action === 'retryable') {
      if (job.process_attempted) {
        // Never auto-retry once process-transfer was attempted
        const escalationError =
          errorMsg ||
          'Status transfer belum pasti setelah process-transfer. Cek My Transactions sebelum konfirmasi/batalkan.';
        await admin
          .from('stocker_transfer_jobs')
          .update({
            status: 'waiting_verification',
            roblox_transfer_id: robloxTransferId || job.roblox_transfer_id,
            last_error: escalationError,
            lease_expires_at: null,
          })
          .eq('id', job.id);

        after(async () => {
          await sendPushToAdmins({
            title: `[Perlu Verifikasi] ${orderRow.id}`,
            body: `${formatRobux(orderRow.robux_amount)} ke @${orderRow.roblox_username}: ${escalationError}`,
            url: '/admin',
            orderId: orderRow.id,
            tag: `job-waiting-${job.id}`,
            eventType: 'order_status',
            requireInteraction: true,
          });
        });

        return NextResponse.json(
          {
            ok: true,
            jobId: job.id,
            status: 'waiting_verification',
            escalated: true,
          },
          { headers: { 'Cache-Control': 'no-store' } }
        );
      }

      if (job.attempts <= job.max_retries) {
        await admin
          .from('stocker_transfer_jobs')
          .update({
            status: 'queued',
            last_error: errorMsg || 'Gangguan sementara Roblox, dijadwalkan ulang.',
            lease_expires_at: null,
          })
          .eq('id', job.id);

        return NextResponse.json(
          {
            ok: true,
            jobId: job.id,
            status: 'queued',
            retryScheduled: true,
            attempts: job.attempts,
            maxRetries: job.max_retries,
          },
          { headers: { 'Cache-Control': 'no-store' } }
        );
      }

      // Retries exhausted -> mark failed
      const exhaustedErr = `Gagal setelah ${job.attempts} percobaan: ${errorMsg || 'Roblox tidak merespons.'}`;
      await admin
        .from('stocker_transfer_jobs')
        .update({
          status: 'failed',
          last_error: exhaustedErr,
          lease_expires_at: null,
          completed_at: nowIso,
        })
        .eq('id', job.id);

      after(async () => {
        await sendPushToAdmins({
          title: `[Transfer Gagal] ${orderRow.id}`,
          body: `${formatRobux(orderRow.robux_amount)} ke @${orderRow.roblox_username}: ${exhaustedErr}`,
          url: '/admin',
          orderId: orderRow.id,
          tag: `job-failed-${job.id}`,
          eventType: 'order_status',
          requireInteraction: true,
        });
      });

      return NextResponse.json(
        { ok: true, jobId: job.id, status: 'failed' },
        { headers: { 'Cache-Control': 'no-store' } }
      );
    }

    // Waiting verification: pause this stocker queue and alert admin
    if (action === 'waiting_verification') {
      const waitErr =
        errorMsg ||
        'Status transfer belum pasti / Roblox meminta verifikasi challenge. Cek My Transactions sebelum konfirmasi atau batalkan.';
      const refId = robloxTransferId || job.roblox_transfer_id;

      await admin
        .from('stocker_transfer_jobs')
        .update({
          status: 'waiting_verification',
          roblox_transfer_id: refId || null,
          last_error: waitErr,
          lease_expires_at: null,
        })
        .eq('id', job.id);

      if (body.challengeRequired) {
        await admin
          .from('stocker_accounts')
          .update({
            cookie_status: 'challenge_required',
            cookie_last_checked_at: nowIso,
            cookie_last_error: waitErr.slice(0, 240),
          })
          .eq('id', stockerRow.id);
      }

      after(async () => {
        await sendPushToAdmins({
          title: body.challengeRequired
            ? `[Challenge Roblox 403] ${orderRow.id}`
            : `[Cek My Transactions] ${orderRow.id}`,
          body: `${formatRobux(orderRow.robux_amount)} ke @${orderRow.roblox_username}${refId ? ` (Ref ${refId})` : ''}. ${waitErr}`,
          url: '/admin',
          orderId: orderRow.id,
          tag: `job-waiting-${job.id}`,
          eventType: 'order_status',
          requireInteraction: true,
        });
      });

      return NextResponse.json(
        { ok: true, jobId: job.id, status: 'waiting_verification' },
        { headers: { 'Cache-Control': 'no-store' } }
      );
    }

    // Terminal failure from Roblox (401, low balance, invalid recipient, limit)
    const failErr = errorMsg || 'Roblox menolak permintaan transfer.';
    await admin
      .from('stocker_transfer_jobs')
      .update({
        status: 'failed',
        roblox_transfer_id: robloxTransferId || job.roblox_transfer_id,
        last_error: failErr,
        lease_expires_at: null,
        completed_at: nowIso,
      })
      .eq('id', job.id);

    if (body.cookieExpired) {
      await admin
        .from('stocker_accounts')
        .update({
          cookie_status: 'expired',
          cookie_last_checked_at: nowIso,
          cookie_last_error: failErr.slice(0, 240),
        })
        .eq('id', stockerRow.id);
    }

    after(async () => {
      await sendPushToAdmins({
        title: body.cookieExpired
          ? `[Cookie Expired 401] @${stockerRow.roblox_username}`
          : `[Transfer Gagal] ${orderRow.id}`,
        body: `${formatRobux(orderRow.robux_amount)} ke @${orderRow.roblox_username}: ${failErr}`,
        url: '/admin',
        orderId: orderRow.id,
        tag: `job-failed-${job.id}`,
        eventType: 'order_status',
        requireInteraction: true,
      });
    });

    return NextResponse.json(
      { ok: true, jobId: job.id, status: 'failed' },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    console.error('[POST /api/stocker/worker/report] error:', err);
    return NextResponse.json(
      { ok: false, error: 'Gagal mencatat laporan worker.' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
