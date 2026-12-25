#!/usr/bin/env node
/**
 * End-to-end verification against a running Sultan Store instance.
 * Checks SSR pages, RLS anon denial, API auth guards, checkout, doit.id webhook,
 * worker sync/claim/report, and removes all temporary test records in finally.
 *
 * Usage: node scripts/e2e-verify.mjs [baseUrl]
 */
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';

const BASE_URL = (process.argv[2] || 'https://sultanrobux.my.id').replace(
  /\/+$/,
  ''
);

function loadEnvLocal() {
  const envPath = path.resolve('.env.local');
  const map = { ...process.env };
  if (fs.existsSync(envPath)) {
    const raw = fs.readFileSync(envPath, 'utf8');
    for (const line of raw.split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Za-z0-9_]+)\s*=\s*(.*)\s*$/);
      if (!m) continue;
      let val = m[2].trim();
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      if (!map[m[1]]) map[m[1]] = val;
    }
  }
  return map;
}

const env = loadEnvLocal();
const SUPABASE_URL = env.NEXT_PUBLIC_SUPABASE_URL;
const SUPABASE_ANON_KEY = env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const SUPABASE_SERVICE_KEY = env.SUPABASE_SERVICE_ROLE_KEY;
const DOIT_WEBHOOK_SECRET = env.DOIT_WEBHOOK_SECRET || '';
const COOKIE_MATERIAL =
  env.COOKIE_SIGNING_SECRET ||
  env.SUPABASE_SERVICE_ROLE_KEY ||
  env.GOOGLE_CLIENT_SECRET ||
  '';
const COOKIE_SECRET = crypto
  .createHash('sha256')
  .update(`sultan-store-hmac-v1:${COOKIE_MATERIAL}`)
  .digest('hex');

assert.ok(SUPABASE_URL && SUPABASE_ANON_KEY && SUPABASE_SERVICE_KEY, 'Missing Supabase env vars in .env.local');

const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

function signGuestOrderCookie(orderIds) {
  const payload = JSON.stringify(orderIds);
  const encoded = Buffer.from(payload, 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', COOKIE_SECRET)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

function signDoitWebhook(rawBody, secret, tsSec = Math.floor(Date.now() / 1000)) {
  const digest = crypto
    .createHmac('sha256', secret)
    .update(`${tsSec}.${rawBody}`)
    .digest('hex');
  return `t=${tsSec},v1=${digest}`;
}

// Genuine 1x1 PNG binary (passes verifyImageMagicBytes)
const TINY_PNG = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360000000020001e221bc330000000049454e44ae426082',
  'hex'
);

const runTag = `e2e_${Date.now().toString(36)}`;
const createdOrderIds = [];
const createdStockerIds = [];
const createdBridgeKeyIds = [];
const createdWebhookIds = [];

let passed = 0;
async function check(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`PASS [${passed}] ${name}`);
  } catch (err) {
    console.error(`FAIL ${name}:`, err instanceof Error ? err.message : err);
    throw err;
  }
}

try {
  console.log(`\n=== Sultan Store Full-Stack E2E Verification (${BASE_URL}) ===\n`);

  // Public pages, SEO endpoints, and security headers
  await check('Public SSR, KYC legal pages, sitemap, robots, manifest, and security headers', async () => {
    const paths = [
      '/',
      '/produk',
      '/cara-order',
      '/syarat-ketentuan',
      '/kebijakan-privasi',
      '/kebijakan-refund',
      '/lacak',
      '/admin',
      '/sitemap.xml',
      '/robots.txt',
      '/manifest.json',
      '/favicon.ico',
    ];
    const results = await Promise.all(
      paths.map(async (p) => {
        const r = await fetch(`${BASE_URL}${p}`, { cache: 'no-store' });
        return { p, status: r.status, headers: r.headers };
      })
    );
    for (const r of results) {
      assert.equal(r.status, 200, `Expected 200 on ${r.p}, got ${r.status}`);
    }
    const homeHeaders = results[0].headers;
    assert.ok(homeHeaders.get('content-security-policy'), 'Missing CSP header');
    assert.equal(homeHeaders.get('x-frame-options'), 'DENY', 'Expected X-Frame-Options: DENY');
    assert.equal(homeHeaders.get('x-content-type-options'), 'nosniff', 'Expected nosniff');
    assert.equal(homeHeaders.get('x-powered-by'), null, 'X-Powered-By must be stripped');
  });

  // RLS anon denial and unauthenticated API guards
  await check('Supabase anon PostgREST strict RLS denial (42501)', async () => {
    const anonHeaders = {
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
      'Content-Type': 'application/json',
    };
    for (const tbl of [
      'orders',
      'stocker_accounts',
      'stocker_bridge_keys',
      'payment_webhook_events',
    ]) {
      const r = await fetch(`${SUPABASE_URL}/rest/v1/${tbl}?select=id&limit=1`, {
        headers: anonHeaders,
      });
      const txt = await r.text();
      assert.ok(
        r.status === 401 || r.status === 403 || txt.includes('42501') || txt === '[]',
        `Unexpected anon response on ${tbl}: ${r.status} ${txt}`
      );
      if (tbl !== 'orders') {
        assert.ok(txt.includes('42501'), `Expected 42501 on ${tbl}, got ${txt}`);
      }
    }
    const rpcRes = await fetch(
      `${SUPABASE_URL}/rest/v1/rpc/auto_assign_order_stocker`,
      {
        method: 'POST',
        headers: anonHeaders,
        body: JSON.stringify({ p_order_id: 'TEST', p_formatted_now: 'now' }),
      }
    );
    const rpcTxt = await rpcRes.text();
    assert.ok(rpcTxt.includes('42501'), `Expected 42501 on auto_assign_order_stocker, got ${rpcTxt}`);
  });

  await check('Unauthenticated API guards return 401 across Admin & Bridge routes', async () => {
    const endpoints = [
      ['GET', '/api/admin/stockers'],
      ['POST', '/api/admin/stockers/dispatch'],
      ['GET', '/api/admin/stocker-bridge'],
      ['GET', '/api/admin/stocker-bridge/status'],
      ['POST', '/api/stocker/worker/sync'],
      ['POST', '/api/stocker/worker/claim'],
      ['POST', '/api/stocker/worker/report'],
    ];
    for (const [method, ep] of endpoints) {
      const r = await fetch(`${BASE_URL}${ep}`, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: method === 'POST' ? '{}' : undefined,
      });
      assert.equal(r.status, 401, `Expected 401 on ${method} ${ep}, got ${r.status}`);
    }
  });

  // Bootstrap catalog and invalid username rejection
  const bootRes = await fetch(`${BASE_URL}/api/store/bootstrap`, { cache: 'no-store' });
  const bootJson = await bootRes.json();
  assert.equal(bootRes.status, 200);
  assert.ok(bootJson.ok && Array.isArray(bootJson.products) && bootJson.products.length > 0);
  const sampleProduct = bootJson.products.find((p) => p.inStock) || bootJson.products[0];
  const samplePayment = (bootJson.paymentMethods || []).find((m) => m.active);
  assert.ok(samplePayment, 'Need at least 1 active payment method in store');

  await check('Checkout rejects non-existent Roblox username (zero fake User IDs)', async () => {
    const r = await fetch(`${BASE_URL}/api/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        productId: sampleProduct.id,
        quantity: 1,
        robloxUsername: 'zz_e2e_invalid_user_99911882',
        paymentMethod: samplePayment.id,
      }),
    });
    assert.equal(r.status, 400, `Expected 400 for invalid Roblox username, got ${r.status}`);
  });

  // Guest checkout and public tracking sanitization
  let liveOrderId = '';
  await check('Live guest checkout verifies real Roblox user server-side & issues HMAC cookie', async () => {
    const r = await fetch(`${BASE_URL}/api/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        productId: sampleProduct.id,
        quantity: 1,
        robloxUsername: 'Roblox',
        paymentMethod: samplePayment.id,
      }),
    });
    const j = await r.json();
    assert.equal(r.status, 201, `Expected 201 on live checkout, got ${r.status}: ${JSON.stringify(j)}`);
    assert.equal(j.order.robloxUserId, '1', 'Server must resolve official Roblox User ID 1');
    assert.equal(j.order.robloxUsername, 'Roblox');
    const setCookie = r.headers.get('set-cookie') || '';
    assert.ok(setCookie.includes('sultan_guest_orders='), 'Missing signed guest order cookie');
    liveOrderId = j.order.id;
    createdOrderIds.push(liveOrderId);
  });

  await check('Public /api/orders/track returns safe status only (zero internal/gateway leakage)', async () => {
    const cleanId = liveOrderId.replace(/^#/, '');
    const r = await fetch(`${BASE_URL}/api/orders/track?q=${encodeURIComponent(cleanId)}`, {
      cache: 'no-store',
    });
    const j = await r.json();
    assert.equal(r.status, 200);
    assert.equal(j.orders.length, 1);
    const tracked = j.orders[0];
    assert.equal(tracked.proof, undefined);
    assert.equal(tracked.stockerId, undefined);
    assert.equal(tracked.stockerUsername, undefined);
    assert.equal(tracked.stockerTransferNote, undefined);
    assert.equal(tracked.gatewayPaymentId, undefined);
    assert.equal(tracked.gatewayQrContent, undefined);
    assert.equal(tracked.gatewayVaNumber, undefined);
    assert.equal(tracked.gatewayHostedUrl, undefined);
    assert.equal(tracked.robloxTransferReceiptId, undefined);
  });

  // Anti-bypass proof guard, webhook settlement, auto-assign, and worker lifecycle
  const doitOrderId = `#RBX-E2E-${runTag.toUpperCase()}`;
  const doitPaymentId = `pay_e2e_${runTag}`;
  const offlineStockerId = `stk-e2e-off-${runTag}`;
  const onlineStockerId = `stk-e2e-on-${runTag}`;
  const onlineRobloxId = '99988877711';
  const onlineUsername = `e2e_online_${runTag.slice(-6)}`;
  const offlineUsername = `e2e_offline_${runTag.slice(-6)}`;
  const bridgeKeyId = `brk-e2e-${runTag}`;
  const plaintextBridgeKey = `sltn_rbx_${crypto.randomBytes(24).toString('hex')}`;
  const bridgeKeyHash = crypto
    .createHash('sha256')
    .update(plaintextBridgeKey)
    .digest('hex');

  // Seed temporary doit.id order + 2 Stockers + 1 Bridge Key
  const { error: seedOrderErr } = await admin.from('orders').insert({
    id: doitOrderId,
    user_id: null,
    product_id: sampleProduct.id,
    product_name: '100 Robux',
    robux_amount: 100,
    quantity: 1,
    unit_price: 15000,
    discount_amount: 0,
    promo_code: null,
    total_price: 15000,
    roblox_username: 'Roblox',
    roblox_user_id: '1',
    delivery_method: 'transfer',
    payment_method: samplePayment.id,
    payment_provider: 'doit',
    gateway_payment_id: doitPaymentId,
    gateway_rail: 'qris',
    gateway_status: 'pending',
    gateway_qr_content: '000201010212E2E_SECRET_QR_CONTENT',
    gateway_hosted_url: 'https://pay.doit.id/pay/e2e_secret',
    status: 'waiting_proof',
    timeline: [
      { status: 'waiting_proof', label: 'Menunggu Bukti', timestamp: '25 Des 2026, 04:00' },
      { status: 'payment_received', label: 'Pembayaran Diterima', timestamp: null },
      { status: 'processing', label: 'Pesanan Diproses', timestamp: null },
      { status: 'robux_sent', label: 'Robux Dikirim', timestamp: null },
      { status: 'completed', label: 'Pesanan Selesai', timestamp: null },
    ],
  });
  assert.ifError(seedOrderErr);
  createdOrderIds.push(doitOrderId);

  const { error: seedStockersErr } = await admin.from('stocker_accounts').insert([
    {
      id: offlineStockerId,
      label: 'E2E Offline Primary',
      roblox_username: offlineUsername,
      roblox_user_id: '99988877710',
      stock_balance: 50000,
      total_dispatched: 0,
      daily_limit: 50000,
      low_stock_threshold: 1000,
      auto_assign_enabled: true,
      roblox_plus_active: true,
      is_primary: true,
      active: true,
      last_bridge_seen_at: null,
      notes: 'E2E temporary stocker',
    },
    {
      id: onlineStockerId,
      label: 'E2E Online Secondary',
      roblox_username: onlineUsername,
      roblox_user_id: onlineRobloxId,
      stock_balance: 5000,
      total_dispatched: 0,
      daily_limit: 10000,
      low_stock_threshold: 1000,
      auto_assign_enabled: true,
      roblox_plus_active: true,
      is_primary: false,
      active: true,
      last_bridge_seen_at: null,
      notes: 'E2E temporary stocker',
    },
  ]);
  assert.ifError(seedStockersErr);
  createdStockerIds.push(offlineStockerId, onlineStockerId);

  const { error: seedKeyErr } = await admin.from('stocker_bridge_keys').insert({
    id: bridgeKeyId,
    label: 'E2E Temp Bridge Key',
    key_prefix: `${plaintextBridgeKey.slice(0, 15)}...${plaintextBridgeKey.slice(-4)}`,
    key_hash: bridgeKeyHash,
    active: true,
  });
  assert.ifError(seedKeyErr);
  createdBridgeKeyIds.push(bridgeKeyId);

  await check('Anti-Bypass: Manual /proof upload on doit.id order is strictly rejected (400)', async () => {
    const fd = new FormData();
    fd.append('file', new Blob([TINY_PNG], { type: 'image/png' }), 'fake-proof.png');
    fd.append('bankName', 'QRIS');
    const cookieVal = signGuestOrderCookie([doitOrderId]);
    const r = await fetch(
      `${BASE_URL}/api/orders/${encodeURIComponent(doitOrderId)}/proof`,
      {
        method: 'POST',
        headers: { Cookie: `sultan_guest_orders=${cookieVal}` },
        body: fd,
      }
    );
    const j = await r.json();
    assert.equal(r.status, 400, `Expected 400 anti-bypass rejection, got ${r.status}: ${JSON.stringify(j)}`);
    assert.ok(String(j.error || '').toLowerCase().includes('otomatis'));
  });

  await check('Local Worker sync stamps live online heartbeat on Secondary Stocker', async () => {
    const r = await fetch(`${BASE_URL}/api/stocker/worker/sync`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${plaintextBridgeKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        workerId: `wrk-e2e-${runTag}`,
        workerLabel: 'E2E Termux Worker',
        includeAdminCookies: false,
        reports: [
          {
            robloxUserId: onlineRobloxId,
            cookieSource: 'local_env',
            cookieStatus: 'valid',
            liveBalance: 5000,
          },
        ],
      }),
      cache: 'no-store',
    });
    const j = await r.json();
    assert.equal(r.status, 200, `Worker sync failed: ${r.status} ${JSON.stringify(j)}`);
    assert.equal(j.onlineWindowSeconds, 45);
    const { data: stRow } = await admin
      .from('stocker_accounts')
      .select('last_bridge_seen_at, cookie_status')
      .eq('id', onlineStockerId)
      .single();
    assert.ok(stRow?.last_bridge_seen_at, 'Expected last_bridge_seen_at heartbeat to be stamped');
    assert.equal(stRow?.cookie_status, 'valid');
  });

  if (DOIT_WEBHOOK_SECRET) {
    const evtId = `evt_e2e_${runTag}`;
    createdWebhookIds.push(`wh-doit-${evtId}`);

    await check('Forged doit.id webhook signature is rejected with HTTP 401', async () => {
      const forgedPayload = JSON.stringify({
        id: `evt_forged_${runTag}`,
        type: 'payment.paid',
        data: { id: doitPaymentId, reference: doitOrderId.replace(/^#/, '') },
      });
      const r = await fetch(`${BASE_URL}/api/webhooks/doit`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'PayBridge-Signature': 't=1700000000,v1=' + '0'.repeat(64),
        },
        body: forgedPayload,
      });
      assert.equal(r.status, 401, `Expected 401 on forged signature, got ${r.status}`);
    });

    // Notice: intentionally OMIT nested `data.status` to verify regression fix for Bug #3!
    const validPaidBody = JSON.stringify({
      id: evtId,
      type: 'payment.paid',
      created_at: new Date().toISOString(),
      data: {
        id: doitPaymentId,
        reference: doitOrderId.replace(/^#/, ''),
        amount: 15000,
        fee_amount: 105,
        paid_at: new Date().toISOString(),
      },
    });
    const validSig = signDoitWebhook(validPaidBody, DOIT_WEBHOOK_SECRET);

    await check('Signed doit.id payment.paid webhook settles synchronously & auto-assigns ONLINE Stocker over Offline Primary', async () => {
      const r = await fetch(`${BASE_URL}/api/webhooks/doit`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'PayBridge-Signature': validSig,
        },
        body: validPaidBody,
      });
      const j = await r.json();
      assert.equal(r.status, 200, `Webhook failed: ${r.status} ${JSON.stringify(j)}`);
      assert.equal(j.newlyPaid, true);
      assert.equal(
        j.autoAssignedStocker,
        onlineUsername,
        `Expected Online-First Stocker ${onlineUsername}, got ${j.autoAssignedStocker}`
      );

      const { data: ordAfter } = await admin
        .from('orders')
        .select('status, gateway_status, stocker_id, stocker_username, auto_assigned_at')
        .eq('id', doitOrderId)
        .single();
      assert.equal(ordAfter.status, 'processing');
      assert.equal(ordAfter.gateway_status, 'paid');
      assert.equal(ordAfter.stocker_id, onlineStockerId);
      assert.ok(ordAfter.auto_assigned_at);
    });

    await check('Duplicate doit.id payment.paid webhook is idempotent (200, newlyPaid: false)', async () => {
      const r = await fetch(`${BASE_URL}/api/webhooks/doit`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'PayBridge-Signature': validSig,
        },
        body: validPaidBody,
      });
      const j = await r.json();
      assert.equal(r.status, 200);
      assert.equal(j.newlyPaid, false);
    });

    await check('Public /api/orders/track masks Stocker username & gateway QR/hosted URL on paid order', async () => {
      const r = await fetch(
        `${BASE_URL}/api/orders/track?q=${encodeURIComponent(doitOrderId.replace(/^#/, ''))}`,
        { cache: 'no-store' }
      );
      const j = await r.json();
      assert.equal(r.status, 200);
      assert.equal(j.orders.length, 1);
      const t = j.orders[0];
      assert.equal(t.stockerUsername, undefined);
      assert.equal(t.gatewayQrContent, undefined);
      assert.equal(t.gatewayHostedUrl, undefined);
      const serialized = JSON.stringify(t);
      assert.equal(
        serialized.includes(onlineUsername),
        false,
        'Public track payload leaked internal Stocker username!'
      );
      assert.equal(
        serialized.includes('E2E_SECRET_QR_CONTENT'),
        false,
        'Public track payload leaked gatewayQrContent!'
      );
    });

    let claimedJobId = '';
    await check('Local Worker claim returns paid order atomically with 0% fee net amount', async () => {
      const r = await fetch(`${BASE_URL}/api/stocker/worker/claim`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${plaintextBridgeKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          workerId: `wrk-e2e-${runTag}`,
          readyRobloxUserIds: [onlineRobloxId],
        }),
        cache: 'no-store',
      });
      const j = await r.json();
      assert.equal(r.status, 200);
      assert.ok(j.job, 'Paid order must be claimed by online Stocker worker');
      assert.equal(j.job.orderId, doitOrderId);
      assert.equal(j.job.amount, 100);
      claimedJobId = j.job.jobId;
    });

    const receiptId = `RXT-E2E-${runTag}`;
    await check('Local Worker report completed deducts stock atomically, records receipt & completes order', async () => {
      const r = await fetch(`${BASE_URL}/api/stocker/worker/report`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${plaintextBridgeKey}`,
        },
        body: JSON.stringify({
          jobId: claimedJobId,
          action: 'completed',
          robloxTransferId: receiptId,
          note: 'E2E automated worker test',
        }),
      });
      const j = await r.json();
      assert.equal(r.status, 200, `Worker report failed: ${r.status} ${JSON.stringify(j)}`);
      assert.equal(j.ok, true);
      assert.equal(j.receiptId, receiptId);

      const [{ data: ord }, { data: stk }, { data: ledgers }] = await Promise.all([
        admin
          .from('orders')
          .select('status, roblox_transfer_receipt_id, stocker_dispatched_at')
          .eq('id', doitOrderId)
          .single(),
        admin
          .from('stocker_accounts')
          .select('stock_balance, total_dispatched')
          .eq('id', onlineStockerId)
          .single(),
        admin
          .from('stocker_ledger')
          .select('id, entry_type, amount, balance_after')
          .eq('order_id', doitOrderId),
      ]);
      assert.equal(ord.status, 'completed');
      assert.equal(ord.roblox_transfer_receipt_id, receiptId);
      assert.ok(ord.stocker_dispatched_at);
      assert.equal(stk.stock_balance, 4900);
      assert.equal(stk.total_dispatched, 100);
      assert.equal(ledgers.length, 1);
      assert.equal(ledgers[0].entry_type, 'dispatch');
      assert.equal(ledgers[0].amount, -100);
    });

    await check('Duplicate Local Worker report completed is idempotent (zero double stock deduction)', async () => {
      const r = await fetch(`${BASE_URL}/api/stocker/worker/report`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${plaintextBridgeKey}`,
        },
        body: JSON.stringify({
          jobId: claimedJobId,
          action: 'completed',
          robloxTransferId: receiptId,
        }),
      });
      const j = await r.json();
      assert.equal(r.status, 200);
      assert.equal(j.alreadyCompleted, true);
      const { data: stk } = await admin
        .from('stocker_accounts')
        .select('stock_balance')
        .eq('id', onlineStockerId)
        .single();
      assert.equal(stk.stock_balance, 4900, 'Stock balance must NOT be deducted twice!');
    });
  } else {
    console.log('SKIP webhook signature tests (DOIT_WEBHOOK_SECRET not set locally)');
  }

  console.log(`\nALL ${passed} E2E CHECKS PASSED!\n`);
} finally {
  // Clean up all temporary E2E records
  if (createdWebhookIds.length > 0) {
    await admin.from('payment_webhook_events').delete().in('id', createdWebhookIds);
  }
  if (createdOrderIds.length > 0) {
    await admin.from('stocker_ledger').delete().in('order_id', createdOrderIds);
    await admin.from('orders').delete().in('id', createdOrderIds);
  }
  if (createdBridgeKeyIds.length > 0) {
    await admin.from('stocker_bridge_keys').delete().in('id', createdBridgeKeyIds);
  }
  if (createdStockerIds.length > 0) {
    await admin.from('stocker_accounts').delete().in('id', createdStockerIds);
  }
  console.log('CLEANUP: All temporary E2E rows removed from Supabase.');
}
