import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { createDoitPayment, getDoitPayment } from '@/lib/doit/client';
import { finalizeDoitOrderPaid } from '@/lib/doit/settlement';
import { getRequestOrigin } from '@/lib/auth/oauth-origin';
import {
  GUEST_ORDERS_COOKIE,
  readSignedGuestOrderIds,
} from '@/lib/security';
import { getCachedPaymentMethods } from '@/lib/store/server-cache';
import {
  createSignedProofUrl,
  getServerAuthContext,
  getSupabaseAdminClient,
} from '@/lib/supabase/admin';
import { mapOrderRow, type DbOrderRow } from '@/lib/supabase/mappers';

// Soft per-order cooldown so frontend 5s polling never hammers doit.id
const lastPollAt = new Map<string, number>();
const POLL_COOLDOWN_MS = 4_000;

async function authorizeOrderAccess(
  request: NextRequest,
  orderRow: DbOrderRow
): Promise<boolean> {
  const { user, isAdmin } = await getServerAuthContext();
  if (isAdmin) return true;
  if (user && orderRow.user_id && orderRow.user_id === user.id) return true;
  if (!orderRow.user_id) {
    const guestIds = readSignedGuestOrderIds(
      request.cookies.get(GUEST_ORDERS_COOKIE)?.value
    );
    if (guestIds.includes(orderRow.id)) return true;
  }
  return false;
}

export async function GET(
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

  const { id } = await context.params;
  const orderId = decodeURIComponent(id);

  try {
    const { data, error } = await admin
      .from('orders')
      .select('*')
      .eq('id', orderId)
      .maybeSingle();

    if (error) throw error;
    if (!data) {
      return NextResponse.json(
        { ok: false, error: 'Pesanan tidak ditemukan.' },
        { status: 404 }
      );
    }

    let orderRow = data as DbOrderRow;
    const allowed = await authorizeOrderAccess(request, orderRow);
    if (!allowed) {
      return NextResponse.json(
        { ok: false, error: 'Kamu tidak punya akses ke pesanan ini.' },
        { status: 403 }
      );
    }

    // Already paid? Return immediately without calling upstream
    if (
      orderRow.gateway_status === 'paid' ||
      orderRow.status !== 'waiting_proof'
    ) {
      const signed = orderRow.proof?.storagePath
        ? await createSignedProofUrl(orderRow.proof.storagePath)
        : null;
      return NextResponse.json({
        ok: true,
        paid: orderRow.gateway_status === 'paid' || orderRow.status !== 'waiting_proof',
        order: mapOrderRow(orderRow, signed),
      });
    }

    // Sync with doit.id if this is a doit.id gateway order with an active payment ID
    if (
      orderRow.payment_provider === 'doit' &&
      orderRow.gateway_payment_id
    ) {
      const now = Date.now();
      const prev = lastPollAt.get(orderId) ?? 0;
      if (now - prev >= POLL_COOLDOWN_MS) {
        if (lastPollAt.size > 500) lastPollAt.clear();
        lastPollAt.set(orderId, now);

        const upstream = await getDoitPayment(orderRow.gateway_payment_id);
        if (upstream.ok) {
          if (upstream.payment.status === 'paid') {
            const finalized = await finalizeDoitOrderPaid(admin, {
              orderRow,
              gatewayPaymentId: upstream.payment.id,
              gatewayFee: upstream.payment.fee,
              paidAtIso: upstream.payment.paidAt,
              latePayment: upstream.payment.latePayment,
            });
            orderRow = finalized.freshOrder;
          } else if (
            upstream.payment.status === 'expired' &&
            orderRow.gateway_status !== 'expired'
          ) {
            const { data: expData } = await admin
              .from('orders')
              .update({ gateway_status: 'expired' })
              .eq('id', orderRow.id)
              .select('*')
              .single();
            if (expData) orderRow = expData as DbOrderRow;
          }
        }
      }
    }

    const signed = orderRow.proof?.storagePath
      ? await createSignedProofUrl(orderRow.proof.storagePath)
      : null;

    return NextResponse.json({
      ok: true,
      paid: orderRow.gateway_status === 'paid' || orderRow.status !== 'waiting_proof',
      order: mapOrderRow(orderRow, signed),
    });
  } catch (err) {
    console.error('[GET /api/orders/[id]/payment-status] error:', err);
    return NextResponse.json(
      { ok: false, error: 'Gagal memeriksa status pembayaran.' },
      { status: 500 }
    );
  }
}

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

  const { id } = await context.params;
  const orderId = decodeURIComponent(id);

  try {
    const { data, error } = await admin
      .from('orders')
      .select('*')
      .eq('id', orderId)
      .maybeSingle();

    if (error) throw error;
    if (!data) {
      return NextResponse.json(
        { ok: false, error: 'Pesanan tidak ditemukan.' },
        { status: 404 }
      );
    }

    const orderRow = data as DbOrderRow;
    const allowed = await authorizeOrderAccess(request, orderRow);
    if (!allowed) {
      return NextResponse.json(
        { ok: false, error: 'Kamu tidak punya akses ke pesanan ini.' },
        { status: 403 }
      );
    }

    if (orderRow.payment_provider !== 'doit') {
      return NextResponse.json(
        { ok: false, error: 'Pesanan ini tidak menggunakan pembayaran otomatis.' },
        { status: 400 }
      );
    }

    if (
      orderRow.gateway_status === 'paid' ||
      orderRow.status !== 'waiting_proof'
    ) {
      return NextResponse.json(
        { ok: false, error: 'Pembayaran untuk pesanan ini sudah selesai.' },
        { status: 409 }
      );
    }

    const paymentMethods = await getCachedPaymentMethods(admin);
    const matchedMethod = paymentMethods.find(
      (m) => m.id === orderRow.payment_method
    );
    const rail = orderRow.gateway_rail ?? matchedMethod?.gatewayRail ?? 'qris';
    const bankCode =
      orderRow.gateway_bank_code ?? matchedMethod?.gatewayBankCode ?? undefined;

    const origin = getRequestOrigin(request);
    const cleanRef = orderRow.id.replace(/^#/, '');
    const suffix = crypto.randomBytes(2).toString('hex');

    const created = await createDoitPayment({
      amount: orderRow.total_price,
      rail,
      bankCode,
      reference: cleanRef,
      idempotencyKey: `${cleanRef}-retry-${suffix}`,
      returnUrl: `${origin}/lacak?q=${encodeURIComponent(cleanRef)}`,
      customer: {
        name: `@${orderRow.roblox_username}`,
      },
    });

    if (!created.ok) {
      return NextResponse.json(
        { ok: false, error: created.error },
        { status: created.status >= 400 ? created.status : 502 }
      );
    }

    const { data: updatedData, error: updateErr } = await admin
      .from('orders')
      .update({
        gateway_payment_id: created.payment.id,
        gateway_status: created.payment.status,
        gateway_qr_content: created.payment.qrContent,
        gateway_va_number: created.payment.vaNumber,
        gateway_hosted_url: created.payment.hostedUrl,
        gateway_expires_at: created.payment.expiresAt,
        gateway_fee: created.payment.fee,
      })
      .eq('id', orderRow.id)
      .select('*')
      .single();

    if (updateErr) throw updateErr;

    return NextResponse.json({
      ok: true,
      order: mapOrderRow(updatedData as DbOrderRow),
    });
  } catch (err) {
    console.error('[POST /api/orders/[id]/payment-status] error:', err);
    return NextResponse.json(
      { ok: false, error: 'Gagal membuat ulang pembayaran otomatis.' },
      { status: 500 }
    );
  }
}
