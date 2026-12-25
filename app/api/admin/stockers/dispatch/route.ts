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
      { ok: false, error: 'Autentikasi diperlukan.' },
      { status: 401 }
    );
  }
  if (!isAdmin) {
    return NextResponse.json(
      { ok: false, error: 'Akses ditolak. Khusus Admin Toko.' },
      { status: 403 }
    );
  }

  try {
    const body = (await request.json()) as {
      action?: 'assign' | 'reassign' | 'complete_transfer';
      orderId?: string;
      stockerId?: string;
      note?: string;
    };

    const action = body.action;
    const orderId = String(body.orderId ?? '').trim();
    const stockerId = String(body.stockerId ?? '').trim();
    const transferNote = String(body.note ?? '').trim().slice(0, 160);

    if (
      (action !== 'assign' &&
        action !== 'reassign' &&
        action !== 'complete_transfer') ||
      !orderId ||
      !stockerId
    ) {
      return NextResponse.json(
        {
          ok: false,
          error: 'Pilih pesanan dan akun Stocker terlebih dahulu.',
        },
        { status: 400 }
      );
    }

    const [orderRes, stockerRes] = await Promise.all([
      admin.from('orders').select('*').eq('id', orderId).maybeSingle(),
      admin
        .from('stocker_accounts')
        .select('*')
        .eq('id', stockerId)
        .maybeSingle(),
    ]);

    if (orderRes.error) throw orderRes.error;
    if (stockerRes.error) throw stockerRes.error;

    if (!orderRes.data) {
      return NextResponse.json(
        { ok: false, error: `Pesanan ${orderId} tidak ditemukan.` },
        { status: 404 }
      );
    }
    if (!stockerRes.data) {
      return NextResponse.json(
        { ok: false, error: 'Akun Stocker tidak ditemukan.' },
        { status: 404 }
      );
    }

    const orderRow = orderRes.data as DbOrderRow;
    const stockerRow = stockerRes.data as DbStockerAccountRow;

    if (!stockerRow.active) {
      return NextResponse.json(
        {
          ok: false,
          error: `Akun Stocker @${stockerRow.roblox_username} sedang nonaktif. Aktifkan atau pilih stocker lain.`,
        },
        { status: 400 }
      );
    }

    if (orderRow.stocker_dispatched_at) {
      return NextResponse.json(
        {
          ok: false,
          error: `Transfer Robux untuk pesanan ${orderId} sudah selesai dikirim sebelumnya.`,
        },
        { status: 409 }
      );
    }

    if (stockerRow.stock_balance < orderRow.robux_amount) {
      return NextResponse.json(
        {
          ok: false,
          error: `Saldo stok @${stockerRow.roblox_username} (${stockerRow.stock_balance.toLocaleString('id-ID')} R$) kurang untuk kirim ${orderRow.robux_amount.toLocaleString('id-ID')} R$. Tambah stok terlebih dahulu.`,
        },
        { status: 400 }
      );
    }

    const formattedNow = formatShortDateTime(new Date().toISOString());

    // Assign order to stocker and enqueue transfer job
    if (action === 'assign') {
      if (orderRow.status === 'completed') {
        return NextResponse.json(
          { ok: false, error: 'Pesanan ini sudah selesai.' },
          { status: 409 }
        );
      }

      const mapped = mapOrderRow(orderRow);
      const advanced = advanceOrderStatus(mapped, 'processing', formattedNow);
      const timelineWithNote = advanced.timeline.map((step) =>
        step.status === 'processing'
          ? {
              ...step,
              note: 'Pembayaran terkonfirmasi · Pesanan masuk antrean pengiriman',
            }
          : step
      );

      const { data: updatedRow, error: updateErr } = await admin
        .from('orders')
        .update({
          status: 'processing',
          timeline: timelineWithNote,
          stocker_id: stockerRow.id,
          stocker_username: stockerRow.roblox_username,
        })
        .eq('id', orderId)
        .select('*')
        .single();

      if (updateErr) throw updateErr;

      let jobRow: DbStockerTransferJobRow | null = null;
      const { data: enqData } = await admin.rpc(
        'enqueue_stocker_transfer_job',
        {
          p_order_id: orderId,
          p_stocker_id: stockerRow.id,
          p_job_id: null,
        }
      );
      const enq = Array.isArray(enqData)
        ? (enqData[0] as { job_id?: string } | undefined)
        : (enqData as { job_id?: string } | null);
      if (enq?.job_id) {
        const { data: fetchedJob } = await admin
          .from('stocker_transfer_jobs')
          .select('*')
          .eq('id', enq.job_id)
          .maybeSingle();
        if (fetchedJob) jobRow = fetchedJob as DbStockerTransferJobRow;
      }

      if (orderRow.user_id) {
        const targetUserId = orderRow.user_id;
        after(async () => {
          await Promise.allSettled([
            admin.from('notifications').insert({
              id: `notif-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
              user_id: targetUserId,
              title: `Pembayaran Dikonfirmasi · ${orderId}`,
              message: `Pembayaran diterima. Pengiriman ${formatRobux(orderRow.robux_amount)} ke akun @${orderRow.roblox_username} sedang diproses.`,
              order_id: orderId,
              read: false,
            }),
            sendPushToUser(targetUserId, {
              title: 'Pembayaran Diterima, Sedang Diproses',
              body: `Pengiriman ${formatRobux(orderRow.robux_amount)} ke akun @${orderRow.roblox_username} sedang diproses.`,
              url: `/lacak?q=${encodeURIComponent(orderId.replace(/^#/, ''))}`,
              orderId,
              tag: `order-status-${orderId}`,
              eventType: 'order_status',
            }),
          ]);
        });
      }

      const updated = updatedRow as DbOrderRow;
      const [signed, todayMap, monthMap, reservedMap] = await Promise.all([
        updated.proof?.storagePath
          ? createSignedProofUrl(updated.proof.storagePath)
          : Promise.resolve(null),
        loadTodayDispatchedByStocker(admin),
        loadMonthDispatchedByStocker(admin),
        loadReservedByStocker(admin),
      ]);

      return NextResponse.json({
        ok: true,
        order: mapOrderRow(updated, signed),
        stocker: mapStockerAccountRow(
          stockerRow,
          todayMap.get(stockerRow.id) ?? 0,
          {
            monthlyDispatchedThisMonth: monthMap.get(stockerRow.id) ?? 0,
            reservedBalance: reservedMap.get(stockerRow.id) ?? 0,
          }
        ),
        job: jobRow ? mapStockerTransferJobRow(jobRow) : null,
      });
    }

    // Re-assign order to another stocker without resetting payment state
    if (action === 'reassign') {
      if (orderRow.status === 'completed') {
        return NextResponse.json(
          { ok: false, error: 'Pesanan ini sudah selesai.' },
          { status: 409 }
        );
      }

      const mapped = mapOrderRow(orderRow);
      const nextStatus =
        orderRow.status === 'robux_sent' ? 'robux_sent' : 'processing';
      const advanced = advanceOrderStatus(mapped, nextStatus, formattedNow);
      const timelineWithReassign = advanced.timeline.map((step) =>
        step.status === 'processing'
          ? {
              ...step,
              note: 'Pesanan diproses di antrean pengiriman',
            }
          : step
      );

      const { data: updatedRow, error: updateErr } = await admin
        .from('orders')
        .update({
          status: nextStatus,
          timeline: timelineWithReassign,
          stocker_id: stockerRow.id,
          stocker_username: stockerRow.roblox_username,
        })
        .eq('id', orderId)
        .select('*')
        .single();

      if (updateErr) throw updateErr;

      let jobRow: DbStockerTransferJobRow | null = null;
      const { data: enqData } = await admin.rpc(
        'enqueue_stocker_transfer_job',
        {
          p_order_id: orderId,
          p_stocker_id: stockerRow.id,
          p_job_id: null,
        }
      );
      const enq = Array.isArray(enqData)
        ? (enqData[0] as { job_id?: string } | undefined)
        : (enqData as { job_id?: string } | null);
      if (enq?.job_id) {
        const { data: fetchedJob } = await admin
          .from('stocker_transfer_jobs')
          .select('*')
          .eq('id', enq.job_id)
          .maybeSingle();
        if (fetchedJob) jobRow = fetchedJob as DbStockerTransferJobRow;
      }

      const updated = updatedRow as DbOrderRow;
      const [signed, todayMap, monthMap, reservedMap] = await Promise.all([
        updated.proof?.storagePath
          ? createSignedProofUrl(updated.proof.storagePath)
          : Promise.resolve(null),
        loadTodayDispatchedByStocker(admin),
        loadMonthDispatchedByStocker(admin),
        loadReservedByStocker(admin),
      ]);

      return NextResponse.json({
        ok: true,
        order: mapOrderRow(updated, signed),
        stocker: mapStockerAccountRow(
          stockerRow,
          todayMap.get(stockerRow.id) ?? 0,
          {
            monthlyDispatchedThisMonth: monthMap.get(stockerRow.id) ?? 0,
            reservedBalance: reservedMap.get(stockerRow.id) ?? 0,
          }
        ),
        job: jobRow ? mapStockerTransferJobRow(jobRow) : null,
      });
    }

    // Mark transfer complete, deduct stock atomically, and notify buyer
    const mapped = mapOrderRow(orderRow);
    const advanced = advanceOrderStatus(mapped, 'completed', formattedNow);
    const timelineWithTransfer = advanced.timeline.map((step) => {
      if (step.status === 'robux_sent') {
        return {
          ...step,
          note: `Transfer ${formatRobux(orderRow.robux_amount)} dikirim ke @${orderRow.roblox_username}`,
        };
      }
      if (step.status === 'completed') {
        return {
          ...step,
          note: transferNote
            ? `Pesanan selesai · ${transferNote}`
            : `Pesanan selesai · Robux berhasil masuk ke @${orderRow.roblox_username}`,
        };
      }
      return step;
    });

    const ledgerId = `ldg-${Date.now().toString(36)}-${crypto
      .randomBytes(3)
      .toString('hex')}`;

    const { error: rpcErr } = await admin.rpc('dispatch_stocker_transfer', {
      p_order_id: orderId,
      p_stocker_id: stockerId,
      p_transfer_note: transferNote,
      p_timeline: timelineWithTransfer,
      p_ledger_id: ledgerId,
    });

    if (rpcErr) {
      const msg = rpcErr.message || '';
      if (msg.includes('ORDER_ALREADY_DISPATCHED')) {
        return NextResponse.json(
          { ok: false, error: 'Order ini sudah ditransfer sebelumnya.' },
          { status: 409 }
        );
      }
      if (msg.includes('INSUFFICIENT_STOCK')) {
        return NextResponse.json(
          {
            ok: false,
            error: `Saldo stok @${stockerRow.roblox_username} tidak mencukupi untuk transfer ${orderRow.robux_amount.toLocaleString('id-ID')} R$.`,
          },
          { status: 400 }
        );
      }
      if (msg.includes('STOCKER_INACTIVE')) {
        return NextResponse.json(
          { ok: false, error: 'Akun Stocker sedang nonaktif.' },
          { status: 400 }
        );
      }
      throw rpcErr;
    }

    await admin
      .from('stocker_transfer_jobs')
      .update({
        status: 'completed',
        last_error: null,
        lease_expires_at: null,
        completed_at: new Date().toISOString(),
      })
      .eq('order_id', orderId)
      .in('status', ['queued', 'processing', 'waiting_verification']);

    const [
      freshOrderRes,
      freshStockerRes,
      freshLedgerRes,
      todayMap,
      monthMap,
      reservedMap,
    ] = await Promise.all([
      admin.from('orders').select('*').eq('id', orderId).single(),
      admin.from('stocker_accounts').select('*').eq('id', stockerId).single(),
      admin.from('stocker_ledger').select('*').eq('id', ledgerId).maybeSingle(),
      loadTodayDispatchedByStocker(admin),
      loadMonthDispatchedByStocker(admin),
      loadReservedByStocker(admin),
    ]);

    if (freshOrderRes.error) throw freshOrderRes.error;
    if (freshStockerRes.error) throw freshStockerRes.error;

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
              title: `Pesanan Selesai · ${orderId}`,
              message: `${formatRobux(orderRow.robux_amount)} berhasil dikirim ke akun @${orderRow.roblox_username}. Terima kasih telah bertransaksi di Sultan Store.`,
              order_id: orderId,
              read: false,
            })
          ),
          sendPushToUser(targetUserId, {
            title: 'Pesanan Selesai, Robux Masuk',
            body: `${formatRobux(orderRow.robux_amount)} (${orderId}) telah masuk ke akun @${orderRow.roblox_username}. Silakan cek saldo Roblox kamu.`,
            url: `/lacak?q=${encodeURIComponent(orderId.replace(/^#/, ''))}`,
            orderId,
            tag: `order-status-${orderId}`,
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
  } catch (err) {
    console.error('[POST /api/admin/stockers/dispatch] error:', err);
    return NextResponse.json(
      { ok: false, error: 'Gagal memproses pengiriman Stocker.' },
      { status: 500 }
    );
  }
}
