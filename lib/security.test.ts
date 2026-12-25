import test from 'node:test';
import assert from 'node:assert/strict';
import {
  generateCryptoOrderId,
  sanitizeRobloxAvatarUrl,
  signPayload,
  verifyImageMagicBytes,
  verifySignedPayload,
} from './security.ts';
import { sanitizeNextPath } from './auth/oauth-origin.ts';
import { formatShortDateTime } from './store/logic.ts';

test('verifyImageMagicBytes accepts genuine JPEG, PNG, and WebP and rejects spoofed files', () => {
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 1, 2, 3, 4, 5, 6, 7]);
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
  const webp = new Uint8Array([
    0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
  ]);
  const fakeHtml = new TextEncoder().encode('<html><script>alert(1)</script></html>');
  const fakeSvg = new TextEncoder().encode('<svg onload=alert(1)></svg>');

  assert.equal(verifyImageMagicBytes(jpeg), 'image/jpeg');
  assert.equal(verifyImageMagicBytes(png), 'image/png');
  assert.equal(verifyImageMagicBytes(webp), 'image/webp');
  assert.equal(verifyImageMagicBytes(fakeHtml), null);
  assert.equal(verifyImageMagicBytes(fakeSvg), null);
  assert.equal(verifyImageMagicBytes(new Uint8Array([1, 2, 3])), null);
});

test('signPayload and verifySignedPayload detect tampering accurately', () => {
  const secret = 'unit-test-secret-key-32bytes-0001';
  const payload = JSON.stringify(['#RBX-20261214-A7K9M2']);
  const signed = signPayload(payload, secret);

  assert.equal(verifySignedPayload(signed, secret), payload);
  assert.equal(verifySignedPayload(signed, 'wrong-secret'), null);
  assert.equal(verifySignedPayload(`${signed}tamper`, secret), null);
  assert.equal(verifySignedPayload('not-signed-token', secret), null);
});

test('sanitizeNextPath blocks open redirects including backslash & protocol bypasses', () => {
  assert.equal(sanitizeNextPath('/admin'), '/admin');
  assert.equal(sanitizeNextPath('/lacak?q=RBX-123'), '/lacak?q=RBX-123');
  assert.equal(sanitizeNextPath('//evil.com'), '/');
  assert.equal(sanitizeNextPath('/\\evil.com'), '/');
  assert.equal(sanitizeNextPath('https://evil.com'), '/');
  assert.equal(sanitizeNextPath('/ok@evil.com'), '/');
  assert.equal(sanitizeNextPath('/ok\r\nSet-Cookie: x=1'), '/');
  assert.equal(sanitizeNextPath(null), '/');
});

test('sanitizeRobloxAvatarUrl permits only official Roblox CDN HTTPS URLs', () => {
  const valid = 'https://tr.rbxcdn.com/30DAY-AvatarHeadshot-abc/150/150/AvatarHeadshot/Png/noFilter';
  assert.equal(sanitizeRobloxAvatarUrl(valid), valid);
  assert.equal(sanitizeRobloxAvatarUrl('http://tr.rbxcdn.com/foo.png'), null);
  assert.equal(sanitizeRobloxAvatarUrl('https://evil.com/rbxcdn.com/a.png'), null);
  assert.equal(sanitizeRobloxAvatarUrl('javascript:alert(1)'), null);
});

test('generateCryptoOrderId generates collision-free WIB-dated 6-char IDs', () => {
  const now = new Date('2026-12-14T18:00:00Z'); // 2026-12-15 01:00 WIB
  const ids = new Set<string>();
  for (let i = 0; i < 200; i += 1) {
    const id = generateCryptoOrderId(now);
    assert.match(id, /^#RBX-20261215-[A-Z2-9]{6}$/);
    ids.add(id);
  }
  assert.equal(ids.size, 200);
});

test('formatShortDateTime always formats UTC ISO timestamps in WIB (Asia/Jakarta)', () => {
  assert.equal(
    formatShortDateTime('2026-12-14T12:05:00.000Z'),
    '14 Des 2026, 19:05'
  );
  assert.equal(
    formatShortDateTime('2026-12-14T17:30:00.000Z'),
    '15 Des 2026, 00:30'
  );
});
