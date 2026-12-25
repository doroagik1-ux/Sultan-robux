import crypto from 'node:crypto';
import { after, NextRequest, NextResponse } from 'next/server';
import { sendPushToUser } from '@/lib/firebase/push';
import { maybeSendLowStockAdminAlert } from '@/lib/stocker/alerts';
import {
  loadMonthDispatchedByStocker,
  loadReservedByStocker,
  loadTodayDispatchedByStocker,
} from '@/lib/stocker/bridge';
import {
  advanceOrderStatus,
  formatRobux,
  formatShortDateTime,
} from '@/lib/store/logic';
import {
  createSignedProofUrl,
  getServerAuthContext,
  getSupabaseAdminClient,
} from '@/lib/supabase/admin';
import {
  mapOrderRow,
  mapStockerAccountRow,
  mapStockerLedgerRow,
  mapStockerTransferJobRow,
  type DbOrderRow,
  type DbStockerAccountRow,
  type DbStockerLedgerRow,
  type DbStockerTransferJobRow,
} from '@/lib/supabase/mappers';

/**
 * Admin Anti-Double-Send Control on Stocker Transfer Jobs:
 * - `confirm_manual`: Operator checked Roblox My Transactions & confirmed Robux arrived -> completes order & deducts stock.
 * - `abandon`: Operator checked Roblox My Transactions & confirmed Robux did NOT arrive -> cancels waiting_verification & clears lock so retry is safe.
 * - `retry`: Re-enqueues ONLY `failed` jobs that never touched `process-transfer` (`process_attempted = false` and `roblox_transfer_id IS NULL`).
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

  const { id } = await context.params;
  const jobId = decodeURIComponent(id);

  try {
    const body = (await request.json().catch(() => ({}))) as {
      action?: 'confirm_manual' | 'abandon' | 'retry';
      note?: string;
    };
    const action = body.action;
    const note = String(body.note ?? '').trim().slice(0, 160);

    if (
      action !== 'confirm_manual' &&
      action !== 'abandon' &&
      action !== 'retry'
    ) {
      return NextResponse.json(
        { ok: false, error: 'Aksi job tidak valid.' },
        { status: 400 }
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
        { status: 404 }
      );
    }

    const job = jobData as DbStockerTransferJobRow;
    const nowIso = new Date().toISOString();

    // Confirm manual transfer (waiting_verification -> completed)
    if (action === 'confirm_manual') {
      if (job.status !== 'waiting_verification') {
        return NextResponse.json(
          {
            ok: false,
            error:
              'Konfirmasi manual hanya berlaku untuk transfer berstatus Menunggu Verifikasi.',
          },
          { status: 409 }
        );
      }

      const [orderRes, stockerRes] = await Promise.all([
        admin.from('orders').select('*').eq('id', job.order_id).single(),
        admin
          .from('stocker_accounts')
          .select('*')
          .eq('id', job.stocker_id)
          .single(),
      ]);

      if (orderRes.error || !orderRes.data) throw orderRes.error;
      if (stockerRes.error || !stockerRes.data) throw stockerRes.error;

      const orderRow = orderRes.data as DbOrderRow;
      const stockerRow = stockerRes.data as DbStockerAccountRow;

      const formattedNow = formatShortDateTime(nowIso);
      const mapped = mapOrderRow(orderRow);
      const advanced = advanceOrderStatus(mapped, 'completed', formattedNow);
      const refText = job.roblox_transfer_id
        ? `Ref ${job.roblox_transfer_id}`
        : 'Konfirmasi Manual Admin';

      const timelineWithNote = advanced.timeline.map((step) => {
        if (step.status === 'robux_sent') {
          return {
            ...step,
            note: job.roblox_transfer_id
              ? `Transfer ${formatRobux(orderRow.robux_amount)} dikirim (Ref ${job.roblox_transfer_id})`
              : `Transfer ${formatRobux(orderRow.robux_amount)} dikirim ke @${orderRow.roblox_username}`,
          };
        }
        if (step.status === 'completed') {
          return {
            ...step,
            note: note
              ? `Pesanan selesai · ${note}`
              : `Pesanan selesai · Robux berhasil masuk ke @${orderRow.roblox_username}`,
          };
        }
        return step;
      });

      const ledgerId = `ldg-${Date.now().toString(36)}-${crypto
        .randomBytes(3)
        .toString('hex')}`;

      const { error: rpcErr } = await admin.rpc(
        'dispatch_stocker_transfer_with_receipt',
        {
          p_order_id: orderRow.id,
          p_stocker_id: stockerRow.id,
          p_transfer_note:
            note || `Konfirmasi manual admin (${refText})`,
          p_timeline: timelineWithNote,
          p_ledger_id: ledgerId,
          p_receipt_id: job.roblox_transfer_id || null,
        }
      );

      if (rpcErr && !String(rpcErr.message).includes('ORDER_ALREADY_DISPATCHED')) {
        throw rpcErr;
      }

      const { data: updatedJobData, error: updJobErr } = await admin
        .from('stocker_transfer_jobs')
        .update({
          status: 'completed',
          last_error: null,
          lease_expires_at: null,
          completed_at: nowIso,
        })
        .eq('id', job.id)
        .select('*')
        .single();
      if (updJobErr) throw updJobErr;

      const [
        freshOrderRes,
        freshStockerRes,
        freshLedgerRes,
        todayMap,
        monthMap,
        reservedMap,
      ] = await Promise.all([
        admin.from('orders').select('*').eq('id', orderRow.id).single(),
        admin
          .from('stocker_accounts')
          .select('*')
          .eq('id', stockerRow.id)
          .single(),
        admin.from('stocker_ledger').select('*').eq('id', ledgerId).maybeSingle(),
        loadTodayDispatchedByStocker(admin),
        loadMonthDispatchedByStocker(admin),
        loadReservedByStocker(admin),
      ]);

      const freshOrder = freshOrderRes.data as DbOrderRow;
      const freshStocker = freshStockerRes.data as DbStockerAccountRow;
      const freshLedger = freshLedgerRes.data as DbStockerLedgerRow | null;

      after(async () => {
        const tasks: Promise<unknown>[] = [
          maybeSendLowStockAdminAlert(admin, freshStocker),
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
              body: `${formatRobux(orderRow.robux_amount)} (${orderRow.id}) telah masuk ke akun @${orderRow.roblox_username}. Silakan cek saldo Roblox kamu.`,
              url: `/lacak?q=${encodeURIComponent(orderRow.id.replace(/^#/, ''))}`,
              orderId: orderRow.id,
              tag: `order-status-${orderRow.id}`,
              eventType: 'order_status',
            })
          );
        }
        await Promise.allSettled(tasks);
      });

      const signed = freshOrder.proof?.storagePath
        ? await createSignedProofUrl(freshOrder.proof.storagePath)
        : null;

      return NextResponse.json({
        ok: true,
        job: mapStockerTransferJobRow(updatedJobData as DbStockerTransferJobRow),
        order: mapOrderRow(freshOrder, signed),
        stocker: mapStockerAccountRow(
          freshStocker,
          todayMap.get(freshStocker.id) ?? 0,
          {
            monthlyDispatchedThisMonth: monthMap.get(freshStocker.id) ?? 0,
            reservedBalance: reservedMap.get(freshStocker.id) ?? 0,
          }
        ),
        ledgerEntry: freshLedger ? mapStockerLedgerRow(freshLedger) : null,
      });
    }

    // Abandon unconfirmed transfer and release queue lock for safe retry
    if (action === 'abandon') {
      if (job.status !== 'waiting_verification') {
        return NextResponse.json(
          {
            ok: false,
            error:
              'Tandai batal hanya berlaku untuk transfer berstatus Menunggu Verifikasi.',
          },
          { status: 409 }
        );
      }

      const refNote = job.roblox_transfer_id
        ? ` (ref ${job.roblox_transfer_id})`
        : '';
      const { data: updatedJobData, error: updErr } = await admin
        .from('stocker_transfer_jobs')
        .update({
          status: 'failed',
          roblox_transfer_id: null,
          process_attempted: false,
          lease_expires_at: null,
          completed_at: nowIso,
          last_error: `Dibatalkan admin setelah cek My Transactions${refNote}. Aman untuk kirim ulang.`,
        })
        .eq('id', job.id)
        .select('*')
        .single();

      if (updErr) throw updErr;

      return NextResponse.json({
        ok: true,
        job: mapStockerTransferJobRow(updatedJobData as DbStockerTransferJobRow),
      });
    }

    // Re-enqueue failed job only if process-transfer was never attempted
    if (job.status === 'waiting_verification') {
      return NextResponse.json(
        {
          ok: false,
          error:
            'Status transfer belum pasti! Cek My Transactions dulu: klik Konfirmasi Terkirim bila masuk, atau Tandai Batal bila belum masuk sebelum mengulangi.',
        },
        { status: 409 }
      );
    }

    if (job.status !== 'failed') {
      return NextResponse.json(
        {
          ok: false,
          error: `Transfer berstatus "${job.status}" tidak bisa diulangi.`,
        },
        { status: 409 }
      );
    }

    if (job.process_attempted || job.roblox_transfer_id) {
      return NextResponse.json(
        {
          ok: false,
          error:
            'Transfer ini sudah pernah menyentuh tahap process-transfer di Roblox. Cek riwayat Roblox terlebih dahulu.',
        },
        { status: 409 }
      );
    }

    const { data: enqData, error: enqErr } = await admin.rpc(
      'enqueue_stocker_transfer_job',
      {
        p_order_id: job.order_id,
        p_stocker_id: job.stocker_id,
        p_job_id: null,
      }
    );

    if (enqErr) {
      const msg = enqErr.message || '';
      if (msg.includes('ORDER_ALREADY_DISPATCHED')) {
        return NextResponse.json(
          { ok: false, error: 'Pesanan ini sudah selesai ditransfer.' },
          { status: 409 }
        );
      }
      throw enqErr;
    }

    const enqRow = Array.isArray(enqData)
      ? (enqData[0] as { job_id?: string } | undefined)
      : (enqData as { job_id?: string } | null);
    const nextJobId = enqRow?.job_id;
    const { data: newJobRow } = nextJobId
      ? await admin
          .from('stocker_transfer_jobs')
          .select('*')
          .eq('id', nextJobId)
          .single()
      : { data: null };

    return NextResponse.json({
      ok: true,
      job: newJobRow
        ? mapStockerTransferJobRow(newJobRow as DbStockerTransferJobRow)
        : null,
    });
  } catch (err) {
    console.error('[POST /api/admin/stockers/jobs/[id]] error:', err);
    return NextResponse.json(
      { ok: false, error: 'Gagal memproses aksi antrean transfer.' },
      { status: 500 }
    );
  }
}
