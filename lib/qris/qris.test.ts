import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildStaticQrisTemplate,
  computeCrc16Ccitt,
  generateDynamicQris,
  parseEmvTlv,
  parseQrisPayload,
} from './emvco.ts';

test('computeCrc16Ccitt matches ISO/IEC 13239 standard test vector', () => {
  assert.equal(computeCrc16Ccitt('123456789'), '29B1');
});

test('buildStaticQrisTemplate produces valid static QRIS with accurate metadata and CRC', () => {
  const staticQris = buildStaticQrisTemplate({
    merchantName: 'SULTAN STORE ROBUX',
    merchantCity: 'JAKARTA',
    nmid: 'ID1026884910294',
  });

  const parsed = parseQrisPayload(staticQris);
  assert.equal(parsed.valid, true);
  assert.equal(parsed.crcValid, true);
  assert.equal(parsed.isStatic, true);
  assert.equal(parsed.merchantName, 'SULTAN STORE ROBUX');
  assert.equal(parsed.merchantCity, 'JAKARTA');
  assert.equal(parsed.nmid, 'ID1026884910294');
  assert.equal(parsed.existingAmount, null);
});

test('generateDynamicQris converts static QRIS to dynamic with exact Rp10.000 amount & valid CRC', () => {
  const staticQris = buildStaticQrisTemplate({
    merchantName: 'SULTAN STORE',
    merchantCity: 'BANDUNG',
    nmid: 'ID1026000012345',
  });

  const dyn = generateDynamicQris(staticQris, 10000);
  assert.equal(dyn.ok, true);
  if (!dyn.ok) return;

  assert.equal(dyn.amount, 10000);
  assert.equal(dyn.merchantName, 'SULTAN STORE');
  assert.equal(dyn.merchantCity, 'BANDUNG');
  assert.equal(dyn.nmid, 'ID1026000012345');

  // Re-parse dynamic QRIS to confirm TLV integrity, Tag 01=12, Tag 54=10000, and valid CRC-16
  const reparsed = parseQrisPayload(dyn.payload);
  assert.equal(reparsed.valid, true);
  assert.equal(reparsed.crcValid, true);
  assert.equal(reparsed.isStatic, false);
  assert.equal(reparsed.existingAmount, 10000);

  const fields = parseEmvTlv(dyn.payload);
  assert.equal(fields.find((f) => f.tag === '01')?.value, '12');
  assert.equal(fields.find((f) => f.tag === '54')?.value, '10000');
  assert.equal(fields.filter((f) => f.tag === '54').length, 1);
  assert.equal(fields[fields.length - 1]?.tag, '63');
});

test('generateDynamicQris cleanly replaces an existing Tag 54 without duplicating tags', () => {
  const staticQris = buildStaticQrisTemplate();
  const first = generateDynamicQris(staticQris, 15000);
  assert.equal(first.ok, true);
  if (!first.ok) return;

  const second = generateDynamicQris(first.payload, 149000);
  assert.equal(second.ok, true);
  if (!second.ok) return;

  const reparsed = parseQrisPayload(second.payload);
  assert.equal(reparsed.valid, true);
  assert.equal(reparsed.crcValid, true);
  assert.equal(reparsed.existingAmount, 149000);

  const fields = parseEmvTlv(second.payload);
  assert.equal(fields.filter((f) => f.tag === '54').length, 1);
  assert.equal(fields.find((f) => f.tag === '54')?.value, '149000');
});

test('parseQrisPayload rejects non-QRIS arbitrary strings', () => {
  const bad = parseQrisPayload('https://sultanstore.id/not-a-qris');
  assert.equal(bad.valid, false);
  assert.ok(bad.error);
});
