import crypto from 'node:crypto';
import { after, NextRequest, NextResponse } from 'next/server';
import {
  getDoitPayment,
  getDoitServerConfig,
  normalizeDoitStatus,
  parseDoitPaymentResponse,
  verifyDoitWebhookSignature,
} from '@/lib/doit/client';
import { finalizeDoitOrderPaid } from '@/lib/doit/settlement';
import { getSupabaseAdminClient } from '@/lib/supabase/admin';
import type { DbOrderRow } from '@/lib/supabase/mappers';

export async function POST(request: NextRequest) {
  const admin = getSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json(
      { ok: false, error: 'Layanan belum tersedia.' },
      { status: 503 }
    );
  }

  const rawBody = await request.text();
  if (!rawBody.trim()) {
    return NextResponse.json(
      { ok: false, error: 'Empty webhook body.' },
      { status: 400 }
    );
  }

  const cfg = getDoitServerConfig();
  const signatureHeader =
    request.headers.get('paybridge-signature') ??
    request.headers.get('x-paybridge-signature') ??
    request.headers.get('x-doit-signature');

  let signatureVerified = false;
  if (cfg.webhookSecret) {
    const check = verifyDoitWebhookSignature(
      signatureHeader,
      rawBody,
      cfg.webhookSecret
    );
    if (!check.valid) {
      console.warn('[POST /api/webhooks/doit] Rejected invalid signature:', check.reason);
      return NextResponse.json(
        { ok: false, error: 'Invalid webhook signature.' },
        { status: 401 }
      );
    }
    signatureVerified = true;
  }

  let body: Record<string, unknown>;
  try {
    body = JSON.parse(rawBody) as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { ok: false, error: 'Invalid JSON payload.' },
      { status: 400 }
    );
  }

  const parsed = parseDoitPaymentResponse(body);
  const rawEvent =
    typeof body.type === 'string' && body.type.trim()
      ? body.type.trim().toLowerCase()
      : typeof body.event === 'string' && body.event.trim()
        ? body.event.trim().toLowerCase()
        : parsed.status === 'paid'
          ? 'payment.paid'
          : parsed.status === 'expired'
            ? 'payment.expired'
            : 'payment.updated';

  const topLevelEventId =
    typeof body.id === 'string' && body.id.trim() ? body.id.trim() : '';

  // Handle signed synthetic webhook tests (e.g. webhook.test or duplicate delivery test)
  if (rawEvent === 'webhook.test' && signatureVerified) {
    const testDedupId = topLevelEventId
      ? `wh-doit-${topLevelEventId.slice(0, 64)}`
      : `wh-doit-test-${crypto
          .createHash('sha256')
          .update(rawBody)
          .digest('hex')
          .slice(0, 24)}`;

    await admin.from('payment_webhook_events').upsert(
      {
        id: testDedupId,
        provider: 'doit',
        event_type: rawEvent,
        gateway_payment_id: parsed.id || null,
        order_id: null,
        signature_verified: true,
        late_payment: false,
        payload: body,
      },
      { onConflict: 'id', ignoreDuplicates: true }
    );

    return NextResponse.json({
      ok: true,
      received: true,
      event: rawEvent,
      dedupId: testDedupId,
    });
  }

  // Lookup order by gateway_payment_id first, then fallback to reference (with or without leading '#')
  let orderRow: DbOrderRow | null = null;

  if (parsed.id && !parsed.id.startsWith('evt_')) {
    const { data } = await admin
      .from('orders')
      .select('*')
      .eq('gateway_payment_id', parsed.id)
      .maybeSingle();
    if (data) orderRow = data as DbOrderRow;
  }

  if (!orderRow && parsed.reference) {
    const cleanRef = parsed.reference.replace(/^#/, '');
    const candidates = [parsed.reference, `#${cleanRef}`, cleanRef];
    const { data } = await admin
      .from('orders')
      .select('*')
      .in('id', candidates)
      .maybeSingle();
    if (data) orderRow = data as DbOrderRow;
  }

  // If webhook secret is not configured yet, verify payment state directly via doit.id API.
  let verifiedStatus = parsed.status;
  let verifiedFee = parsed.fee;
  let verifiedPaidAt = parsed.paidAt;
  let verifiedLate = parsed.latePayment;
  const resolvedGatewayId =
    (parsed.id && !parsed.id.startsWith('evt_') ? parsed.id : '') ||
    orderRow?.gateway_payment_id ||
    '';

  if (!signatureVerified) {
    if (!cfg.apiKey || !resolvedGatewayId) {
      console.warn(
        '[POST /api/webhooks/doit] Rejected unverified webhook (no secret & cannot verify via API).'
      );
      return NextResponse.json(
        { ok: false, error: 'Webhook verification required.' },
        { status: 401 }
      );
    }
    const upstream = await getDoitPayment(resolvedGatewayId);
    if (!upstream.ok) {
      return NextResponse.json(
        { ok: false, error: 'Unable to verify payment status with doit.id.' },
        { status: 401 }
      );
    }
    verifiedStatus = upstream.payment.status;
    verifiedFee = upstream.payment.fee || verifiedFee;
    verifiedPaidAt = upstream.payment.paidAt || verifiedPaidAt;
    verifiedLate = upstream.payment.latePayment || verifiedLate;
    signatureVerified = true;
  }

  const webhookEventId = topLevelEventId
    ? `wh-doit-${topLevelEventId.slice(0, 64)}`
    : `wh-doit-${crypto
        .createHash('sha256')
        .update(
          `${rawEvent}:${resolvedGatewayId || parsed.reference}:${verifiedStatus}`
        )
        .digest('hex')
        .slice(0, 24)}`;

  // Record audit log idempotently (dedup by doit.id evt_... ID)
  await admin
    .from('payment_webhook_events')
    .upsert(
      {
        id: webhookEventId,
        provider: 'doit',
        event_type: rawEvent,
        gateway_payment_id: resolvedGatewayId || null,
        order_id: orderRow?.id ?? null,
        signature_verified: signatureVerified,
        late_payment: verifiedLate,
        payload: body,
      },
      { onConflict: 'id', ignoreDuplicates: true }
    );

  if (!orderRow) {
    // Acknowledge 200 so doit.id does not retry unknown/test references forever
    return NextResponse.json({
      ok: true,
      received: true,
      matched: false,
    });
  }

  const normalizedEventStatus =
    rawEvent === 'payment.paid'
      ? 'paid'
      : rawEvent === 'payment.expired'
        ? 'expired'
        : normalizeDoitStatus(verifiedStatus);

  // If HMAC signature is verified and event type is explicitly `payment.paid`,
  // honor it even when doit.id omits a redundant nested `data.status` field.
  const isVerifiedPaidEvent =
    (normalizedEventStatus === 'paid' && verifiedStatus === 'paid') ||
    (signatureVerified && rawEvent === 'payment.paid');

  try {
    if (isVerifiedPaidEvent) {
      // Await atomic DB settlement + Stocker auto-assign BEFORE returning 200
      // so transient Postgres errors return 500 and trigger automatic doit.id retries.
      const finalized = await finalizeDoitOrderPaid(
        admin,
        {
          orderRow,
          gatewayPaymentId: resolvedGatewayId,
          gatewayFee: verifiedFee,
          paidAtIso: verifiedPaidAt,
          latePayment: verifiedLate,
        },
        { deferNotifications: true }
      );

      if (finalized.newlyPaid) {
        after(async () => {
          try {
            await finalized.sendNotifications();
          } catch (err) {
            console.error('[webhook doit sendNotifications] error:', err);
          }
        });
      }

      return NextResponse.json({
        ok: true,
        received: true,
        orderId: orderRow.id,
        status: 'paid',
        newlyPaid: finalized.newlyPaid,
        autoAssignedStocker: finalized.autoAssignedStocker,
      });
    }

    if (
      normalizedEventStatus === 'expired' &&
      orderRow.gateway_status !== 'paid'
    ) {
      await admin
        .from('orders')
        .update({ gateway_status: 'expired' })
        .eq('id', orderRow.id);
    }

    return NextResponse.json({
      ok: true,
      received: true,
      orderId: orderRow.id,
      status: normalizedEventStatus,
    });
  } catch (err) {
    console.error('[POST /api/webhooks/doit] error:', err);
    return NextResponse.json(
      { ok: false, error: 'Failed to process webhook.' },
      { status: 500 }
    );
  }
}
