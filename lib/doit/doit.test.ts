import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';
import {
  buildDoitCreatePayload,
  detectDoitMode,
  parseDoitPaymentResponse,
  verifyDoitWebhookSignature,
} from './client.ts';

test('detectDoitMode identifies unconfigured, sandbox, and live API keys', () => {
  assert.equal(detectDoitMode(''), 'unconfigured');
  assert.equal(detectDoitMode('   '), 'unconfigured');
  assert.equal(detectDoitMode('pb_test_abc123'), 'sandbox');
  assert.equal(detectDoitMode('pb_live_xyz987'), 'live');
});

test('buildDoitCreatePayload builds valid QRIS and Virtual Account requests', () => {
  const qris = buildDoitCreatePayload({
    amount: 15000,
    rail: 'qris',
    reference: 'RBX-20261224-ABC123',
    idempotencyKey: 'order-RBX-20261224-ABC123',
    returnUrl: 'https://sultanrobux.my.id/lacak?q=RBX-20261224-ABC123',
    customer: { name: '@SultanBuyer' },
  });

  assert.equal(qris.amount, 15000);
  assert.equal(qris.rail, 'qris');
  assert.equal(qris.expires_in, 3600);
  assert.equal(qris.va_bank, undefined);
  assert.equal(qris.reference, 'RBX-20261224-ABC123');
  assert.equal(
    qris.return_url,
    'https://sultanrobux.my.id/lacak?q=RBX-20261224-ABC123'
  );

  const va = buildDoitCreatePayload({
    amount: 149000,
    rail: 'va',
    bankCode: 'BMRI',
    reference: 'RBX-20261224-XYZ789',
    idempotencyKey: 'order-RBX-20261224-XYZ789',
  });

  assert.equal(va.rail, 'va');
  assert.equal(va.va_bank, 'bmri');
  assert.equal(va.expires_in, 86400);
});

test('parseDoitPaymentResponse extracts QRIS, VA, hosted URL, and late payment fields', () => {
  const parsed = parseDoitPaymentResponse({
    id: 'pay_9f8e7d',
    status: 'paid',
    amount: 45000,
    fee: 315,
    rail: 'qris',
    reference: 'RBX-20261224-AAA111',
    qr_content: '00020101021226610014ID.CO.QRIS',
    hosted_url: 'https://pay.doit.id/p/pay_9f8e7d',
    expires_at: '2026-12-24T12:00:00Z',
    paid_at: '2026-12-24T12:05:00Z',
    bayar_telat: true,
  });

  assert.equal(parsed.id, 'pay_9f8e7d');
  assert.equal(parsed.status, 'paid');
  assert.equal(parsed.amount, 45000);
  assert.equal(parsed.fee, 315);
  assert.equal(parsed.qrContent, '00020101021226610014ID.CO.QRIS');
  assert.equal(parsed.hostedUrl, 'https://pay.doit.id/p/pay_9f8e7d');
  assert.equal(parsed.latePayment, true);
});

test('verifyDoitWebhookSignature validates PayBridge-Signature and blocks tampering & replays', () => {
  const secret = 'whsec_test_sultan_secret_2026';
  const rawBody = JSON.stringify({
    event: 'payment.paid',
    reference: 'RBX-20261224-ABC123',
    data: { id: 'pay_123', status: 'paid', amount: 15000 },
  });
  const nowMs = 1_798_000_000_000;
  const ts = Math.floor(nowMs / 1000);
  const validHex = crypto
    .createHmac('sha256', secret)
    .update(`${ts}.${rawBody}`)
    .digest('hex');

  const ok = verifyDoitWebhookSignature(
    `t=${ts},v1=${validHex}`,
    rawBody,
    secret,
    nowMs
  );
  assert.equal(ok.valid, true);

  // Tampered payload rejected
  const tampered = verifyDoitWebhookSignature(
    `t=${ts},v1=${validHex}`,
    rawBody.replace('15000', '150000'),
    secret,
    nowMs
  );
  assert.equal(tampered.valid, false);

  // Replay outside ±10 min window rejected
  const stale = verifyDoitWebhookSignature(
    `t=${ts - 700},v1=${crypto
      .createHmac('sha256', secret)
      .update(`${ts - 700}.${rawBody}`)
      .digest('hex')}`,
    rawBody,
    secret,
    nowMs
  );
  assert.equal(stale.valid, false);

  // Wrong secret rejected
  const wrongSecret = verifyDoitWebhookSignature(
    `t=${ts},v1=${validHex}`,
    rawBody,
    'wrong-secret',
    nowMs
  );
  assert.equal(wrongSecret.valid, false);

  // Plain hex HMAC fallback works too
  const plainHex = crypto
    .createHmac('sha256', secret)
    .update(rawBody)
    .digest('hex');
  assert.equal(
    verifyDoitWebhookSignature(plainHex, rawBody, secret, nowMs).valid,
    true
  );
});
