import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BRIDGE_KEY_PREFIX,
  generateBridgeKey,
  getWibStartOfDayIso,
  getWibStartOfMonthIso,
  isStockerBridgeOnline,
  LOW_STOCK_ALERT_COOLDOWN_MS,
  shouldStampBridgeHeartbeat,
  shouldTriggerLowStockAlert,
  STOCKER_ONLINE_WINDOW_MS,
  verifyBridgeKeyHash,
} from './bridge.ts';
import {
  buildTermuxInstallCommands,
  buildWorkerEnvTemplate,
  buildWorkerQuickTestCommands,
} from './worker-setup.ts';

test('generateBridgeKey produces sltn_rbx_ key whose SHA-256 hash verifies cleanly', () => {
  const generated = generateBridgeKey();
  assert.ok(generated.plaintextKey.startsWith(BRIDGE_KEY_PREFIX));
  assert.equal(generated.keyHash.length, 64);
  assert.equal(
    verifyBridgeKeyHash(generated.plaintextKey, generated.keyHash),
    true
  );
  assert.equal(
    verifyBridgeKeyHash(`${generated.plaintextKey}x`, generated.keyHash),
    false
  );
});

test('getWibStartOfDayIso & getWibStartOfMonthIso map Jakarta calendar boundaries accurately', () => {
  // 2026-12-25 03:00 WIB = 2026-12-24 20:00 UTC
  const sample = new Date('2026-12-24T20:00:00.000Z');
  assert.equal(getWibStartOfDayIso(sample), '2026-12-24T17:00:00.000Z');
  // 2026-12-01 00:00 WIB = 2026-11-30 17:00 UTC
  assert.equal(getWibStartOfMonthIso(sample), '2026-11-30T17:00:00.000Z');
});

test('isStockerBridgeOnline enforces the 45-second live worker heartbeat window', () => {
  const nowMs = Date.parse('2026-12-25T10:00:00.000Z');
  assert.equal(isStockerBridgeOnline(null, nowMs), false);
  assert.equal(
    isStockerBridgeOnline(
      new Date(nowMs - STOCKER_ONLINE_WINDOW_MS + 1000).toISOString(),
      nowMs
    ),
    true
  );
  assert.equal(
    isStockerBridgeOnline(
      new Date(nowMs - STOCKER_ONLINE_WINDOW_MS - 1000).toISOString(),
      nowMs
    ),
    false
  );
  assert.equal(
    shouldStampBridgeHeartbeat(new Date(nowMs - 5000).toISOString(), nowMs),
    false
  );
  assert.equal(
    shouldStampBridgeHeartbeat(new Date(nowMs - 15000).toISOString(), nowMs),
    true
  );
});

test('shouldTriggerLowStockAlert respects threshold and 4-hour anti-spam cooldown', () => {
  const nowMs = Date.parse('2026-12-25T10:00:00.000Z');
  assert.equal(
    shouldTriggerLowStockAlert({
      stockBalance: 0,
      lowStockThreshold: 0,
      nowMs,
    }),
    false
  );
  assert.equal(
    shouldTriggerLowStockAlert({
      stockBalance: 1500,
      lowStockThreshold: 1000,
      nowMs,
    }),
    false
  );
  assert.equal(
    shouldTriggerLowStockAlert({
      stockBalance: 1000,
      lowStockThreshold: 1000,
      lastAlertedIso: null,
      nowMs,
    }),
    true
  );
  assert.equal(
    shouldTriggerLowStockAlert({
      stockBalance: 500,
      lowStockThreshold: 1000,
      lastAlertedIso: new Date(
        nowMs - LOW_STOCK_ALERT_COOLDOWN_MS + 60_000
      ).toISOString(),
      nowMs,
    }),
    false
  );
  assert.equal(
    shouldTriggerLowStockAlert({
      stockBalance: 500,
      lowStockThreshold: 1000,
      lastAlertedIso: new Date(
        nowMs - LOW_STOCK_ALERT_COOLDOWN_MS - 1000
      ).toISOString(),
      nowMs,
    }),
    true
  );
});

test('Termux worker setup templates embed Bridge Key placeholder & zero Experience Luau artifacts', () => {
  const install = buildTermuxInstallCommands();
  assert.ok(install.includes('termux-wake-lock'));
  assert.ok(install.includes('nodejs'));

  const envTpl = buildWorkerEnvTemplate({
    baseUrl: 'https://sultanrobux.my.id',
    bridgeKeyPlaceholder: 'sltn_rbx_demo123',
  });
  assert.ok(envTpl.includes('SULTAN_API_URL="https://sultanrobux.my.id"'));
  assert.ok(envTpl.includes('SULTAN_BRIDGE_KEY="sltn_rbx_demo123"'));
  assert.ok(envTpl.includes('USE_ADMIN_COOKIES=true'));
  assert.equal(envTpl.includes('PromptRobuxTransferAsync'), false);

  const runCmds = buildWorkerQuickTestCommands();
  assert.ok(runCmds.includes('scripts/stocker-worker/index.mjs --check'));
});
