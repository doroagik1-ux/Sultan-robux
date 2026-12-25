import type { SupabaseClient } from '@supabase/supabase-js';
import { sendPushToAdmins, sendPushToUser } from '../firebase/push';
import {
  advanceOrderStatus,
  formatRobux,
  formatRupiah,
  formatShortDateTime,
} from '../store/logic';
import { mapOrderRow, type DbOrderRow } from '../supabase/mappers';

export interface FinalizeGatewayPaidInput {
  orderRow: DbOrderRow;
  gatewayPaymentId: string;
  gatewayFee: number;
  paidAtIso: string | null;
  latePayment: boolean;
}

interface AutoAssignRpcResult {
  assigned: boolean;
  stocker_id: string | null;
  stocker_username: string | null;
  stocker_label: string | null;
  remaining_stock: number;
  daily_used_wib: number;
  daily_limit: number;
  stocker_online: boolean;
  reason: string;
}

/**
 * Atomically transitions a doit.id gateway order to `payment_received` using
 * `public.mark_order_gateway_paid`, immediately runs WIB-limit-aware Stocker
 * auto-assignment (`public.auto_assign_order_stocker`), and dispatches FCM +
 * in-app notifications ONLY on the winning transition (idempotent).
 */
export async function finalizeDoitOrderPaid(
  admin: SupabaseClient,
  input: FinalizeGatewayPaidInput,
  options?: { deferNotifications?: boolean }
): Promise<{
  newlyPaid: boolean;
  autoAssignedStocker: string | null;
  freshOrder: DbOrderRow;
  sendNotifications: () => Promise<void>;
}> {
  const { orderRow, gatewayPaymentId, gatewayFee, paidAtIso, latePayment } =
    input;
  const effectivePaidIso = paidAtIso || new Date().toISOString();
  const formattedNow = formatShortDateTime(effectivePaidIso);

  const mapped = mapOrderRow(orderRow);
  const advanced = advanceOrderStatus(mapped, 'payment_received', formattedNow);
  const timelineWithNote = advanced.timeline.map((step) =>
    step.status === 'payment_received'
      ? {
          ...step,
          note: latePayment
            ? 'Pembayaran diterima otomatis (lewat batas waktu)'
            : 'Pembayaran diterima otomatis',
        }
      : step
  );

  const { data: rpcRows, error: rpcErr } = await admin.rpc(
    'mark_order_gateway_paid',
    {
      p_order_id: orderRow.id,
      p_gateway_payment_id: gatewayPaymentId,
      p_gateway_fee: Math.max(0, Math.round(gatewayFee || 0)),
      p_paid_at: effectivePaidIso,
      p_late_payment: Boolean(latePayment),
      p_timeline: timelineWithNote,
    }
  );

  if (rpcErr) {
    throw rpcErr;
  }

  const rpcRow = Array.isArray(rpcRows)
    ? (rpcRows[0] as { newly_paid?: boolean } | undefined)
    : (rpcRows as { newly_paid?: boolean } | null);
  const newlyPaid = Boolean(rpcRow?.newly_paid);

  let autoAssigned: AutoAssignRpcResult | null = null;
  if (newlyPaid) {
    try {
      const { data: assignData } = await admin.rpc('auto_assign_order_stocker', {
        p_order_id: orderRow.id,
        p_formatted_now: formattedNow,
      });
      const row = Array.isArray(assignData)
        ? (assignData[0] as AutoAssignRpcResult | undefined)
        : (assignData as AutoAssignRpcResult | null);
      if (row?.assigned && row.stocker_username) {
        autoAssigned = row;
      }
    } catch (err) {
      console.error('[finalizeDoitOrderPaid auto_assign_order_stocker] error:', err);
    }
  }

  const { data: freshData, error: freshErr } = await admin
    .from('orders')
    .select('*')
    .eq('id', orderRow.id)
    .single();
  if (freshErr) throw freshErr;
  const freshOrder = freshData as DbOrderRow;

  const sendNotifications = async () => {
    if (!newlyPaid) return;

    const adminTitle = autoAssigned
      ? latePayment
        ? `[Bayar Telat] Auto-Assign @${autoAssigned.stocker_username}`
        : autoAssigned.stocker_online
          ? `[Order Lunas] Antrean Worker @${autoAssigned.stocker_username}`
          : `[Order Lunas] Worker @${autoAssigned.stocker_username} Offline`
      : latePayment
        ? '[Bayar Telat] Perlu Assign Stocker'
        : '[Order Lunas] Cek Stok/Limit Stocker';

    const limitInfo =
      autoAssigned && autoAssigned.daily_limit > 0
        ? ` · Limit harian: ${(autoAssigned.daily_used_wib + orderRow.robux_amount).toLocaleString('id-ID')}/${autoAssigned.daily_limit.toLocaleString('id-ID')} R$`
        : '';

    const workerHint = autoAssigned
      ? autoAssigned.stocker_online
        ? ' Worker lokal terdeteksi online, pengiriman Robux segera diproses otomatis.'
        : ' Worker lokal sedang offline. Nyalakan worker Termux/PC atau proses manual di /admin.'
      : '';

    const adminBody = autoAssigned
      ? `${orderRow.id} · ${formatRobux(orderRow.robux_amount)} (${formatRupiah(orderRow.total_price)}) untuk @${orderRow.roblox_username} otomatis masuk antrean @${autoAssigned.stocker_username}${limitInfo}.${workerHint}`
      : `${orderRow.id} · ${formatRobux(orderRow.robux_amount)} (${formatRupiah(orderRow.total_price)}) untuk @${orderRow.roblox_username} sudah lunas via doit.id, namun belum ada Stocker aktif dengan stok/limit cukup.`;

    const tasks: Promise<unknown>[] = [
      sendPushToAdmins({
        title: adminTitle,
        body: adminBody,
        url: '/admin',
        orderId: orderRow.id,
        tag: `order-paid-${orderRow.id}`,
        eventType: 'proof_uploaded',
        requireInteraction: true,
      }),
    ];

    if (orderRow.user_id) {
      const targetUserId = orderRow.user_id;
      tasks.push(
        Promise.resolve(
          admin.from('notifications').insert({
            id: `notif-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
            user_id: targetUserId,
            title: `Pembayaran Lunas · ${orderRow.id}`,
            message: `Pembayaran ${formatRupiah(orderRow.total_price)} telah diterima otomatis. Pesanan ${orderRow.product_name} sedang diproses ke akun @${orderRow.roblox_username}.`,
            order_id: orderRow.id,
            read: false,
          })
        ),
        sendPushToUser(targetUserId, {
          title: 'Pembayaran Lunas, Pesanan Diproses',
          body: `${orderRow.product_name} (${orderRow.id}) sudah terkonfirmasi lunas. Pengiriman ke @${orderRow.roblox_username} sedang diproses.`,
          url: `/lacak?q=${encodeURIComponent(orderRow.id.replace(/^#/, ''))}`,
          orderId: orderRow.id,
          tag: `order-status-${orderRow.id}`,
          eventType: 'order_status',
        })
      );
    }

    await Promise.allSettled(tasks);
  };

  if (newlyPaid && !options?.deferNotifications) {
    await sendNotifications();
  }

  return {
    newlyPaid,
    autoAssignedStocker: autoAssigned?.stocker_username ?? null,
    freshOrder,
    sendNotifications,
  };
}
