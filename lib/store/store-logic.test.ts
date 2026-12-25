import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceOrderStatus,
  applyPromoCode,
  calculateCustomRobuxPrice,
  calculateGamepassTax,
  calculateNetFromGamepassPrice,
  computeOrderStats,
  createInitialTimeline,
  filterProducts,
  formatRupiah,
  generateOrderId,
  getNextOrderStatus,
  getOrderProgressPercent,
  parseGamepassId,
  searchTrackableOrders,
  validateRobloxUsername,
} from './logic.ts';
import type { Order, PromoCode, RobuxProduct } from '../types.ts';
import {
  evaluatePasswordStrength,
  validateEmail,
  validateRegisterInput,
} from '../auth/validation.ts';

test('formatRupiah formats Indonesian currency without decimals', () => {
  assert.equal(formatRupiah(15000), 'Rp15.000');
  assert.equal(formatRupiah(149000), 'Rp149.000');
  assert.equal(formatRupiah(0), 'Rp0');
});

test('calculateCustomRobuxPrice clamps bounds and applies bulk tiers', () => {
  const low = calculateCustomRobuxPrice(10);
  assert.equal(low.clampedAmount, 50);
  assert.equal(low.price, 7500);

  const mid = calculateCustomRobuxPrice(1000);
  assert.equal(mid.discountPercent, 2);
  assert.equal(mid.price, 147000);

  const high = calculateCustomRobuxPrice(3000);
  assert.equal(high.discountPercent, 4);
  assert.equal(high.price, 432000);
});

test('validateRobloxUsername rejects invalid inputs and accepts valid usernames', () => {
  assert.equal(validateRobloxUsername('').valid, false);
  assert.equal(validateRobloxUsername('ab').valid, false);
  assert.equal(validateRobloxUsername('bad name!').valid, false);
  assert.equal(validateRobloxUsername('_leading').valid, false);
  assert.equal(validateRobloxUsername('ZackPratama').valid, true);
  assert.equal(validateRobloxUsername('Sultan_99').valid, true);
});

test('applyPromoCode validates minSpend, active flag, percent and fixed discounts', () => {
  const promos: PromoCode[] = [
    {
      id: 'p1',
      code: 'SULTAN10',
      title: 'Diskon 10%',
      description: 'Hemat 10%',
      discountType: 'percent',
      value: 10,
      minSpend: 40000,
      active: true,
      expiresLabel: '31 Des 2026',
    },
    {
      id: 'p2',
      code: 'HEMAT5K',
      title: 'Potongan Rp5.000',
      description: 'Potongan langsung',
      discountType: 'fixed',
      value: 5000,
      minSpend: 30000,
      active: true,
      expiresLabel: '31 Des 2026',
    },
    {
      id: 'p3',
      code: 'EXPIRED',
      title: 'Tidak aktif',
      description: 'Sudah habis',
      discountType: 'fixed',
      value: 10000,
      minSpend: 0,
      active: false,
      expiresLabel: '01 Jan 2026',
    },
  ];

  const okPercent = applyPromoCode(45000, 'sultan10', promos);
  assert.equal(okPercent.valid, true);
  assert.equal(okPercent.discount, 4500);
  assert.equal(okPercent.finalTotal, 40500);

  const tooLow = applyPromoCode(15000, 'SULTAN10', promos);
  assert.equal(tooLow.valid, false);
  assert.equal(tooLow.finalTotal, 15000);

  const okFixed = applyPromoCode(45000, 'HEMAT5K', promos);
  assert.equal(okFixed.valid, true);
  assert.equal(okFixed.finalTotal, 40000);

  const inactive = applyPromoCode(50000, 'EXPIRED', promos);
  assert.equal(inactive.valid, false);
});

test('generateOrderId and advanceOrderStatus manage timeline accurately', () => {
  const id = generateOrderId(new Date('2026-12-14T08:27:00Z'), 11);
  assert.equal(id, '#RBX-20261214-012');

  const order: Order = {
    id,
    productId: 'rbx-300',
    productName: '300 Robux',
    robuxAmount: 300,
    quantity: 1,
    unitPrice: 45000,
    discountAmount: 0,
    totalPrice: 45000,
    robloxUsername: 'ZackPratama',
    robloxUserId: '1234567890',
    paymentMethod: 'bca',
    status: 'waiting_proof',
    createdAt: '2026-12-14T08:27:00.000Z',
    timeline: createInitialTimeline('2026-12-14T08:27:00.000Z'),
  };

  assert.equal(getNextOrderStatus('waiting_proof'), 'payment_received');
  assert.equal(getNextOrderStatus('completed'), null);

  const paid = advanceOrderStatus(
    order,
    'payment_received',
    '2026-12-14T08:33:00.000Z'
  );
  assert.equal(paid.status, 'payment_received');
  assert.equal(paid.timeline[0].timestamp, '2026-12-14T08:27:00.000Z');
  assert.equal(paid.timeline[1].timestamp, '2026-12-14T08:33:00.000Z');
  assert.equal(paid.timeline[2].timestamp, null);

  const done = advanceOrderStatus(paid, 'completed', '2026-12-14T08:36:00.000Z');
  assert.equal(done.status, 'completed');
  assert.equal(done.timeline.every((t) => Boolean(t.timestamp)), true);
});

test('computeOrderStats and filterProducts return accurate aggregates', () => {
  const baseOrder: Omit<Order, 'id' | 'status'> = {
    productId: 'rbx-300',
    productName: '300 Robux',
    robuxAmount: 300,
    quantity: 1,
    unitPrice: 45000,
    discountAmount: 0,
    totalPrice: 45000,
    robloxUsername: 'ZackPratama',
    robloxUserId: '1234567890',
    paymentMethod: 'bca',
    createdAt: '2026-12-14T08:27:00.000Z',
    timeline: createInitialTimeline('2026-12-14T08:27:00.000Z'),
  };

  const stats = computeOrderStats([
    { ...baseOrder, id: '1', status: 'completed' },
    { ...baseOrder, id: '2', status: 'completed' },
    { ...baseOrder, id: '3', status: 'processing' },
    { ...baseOrder, id: '4', status: 'waiting_proof' },
  ]);

  assert.deepEqual(stats, {
    total: 4,
    completed: 2,
    inProgress: 2,
    waitingProof: 1,
  });

  const products: RobuxProduct[] = [
    {
      id: '1',
      robuxAmount: 100,
      name: '100 Robux',
      shortDesc: 'Cocok untuk item basic.',
      description: 'desc',
      price: 15000,
      badge: null,
      stackStyle: 'single',
      featured: true,
      inStock: true,
    },
    {
      id: '2',
      robuxAmount: 300,
      name: '300 Robux',
      shortDesc: 'Paket favorit pembeli.',
      description: 'desc',
      price: 45000,
      badge: 'Populer',
      stackStyle: 'double',
      featured: true,
      inStock: true,
    },
  ];

  assert.equal(filterProducts(products, 'populer', '').length, 1);
  assert.equal(filterProducts(products, 'semua', '300').length, 1);
  assert.equal(filterProducts(products, 'hemat', '').length, 0);
});

test('calculateGamepassTax computes exact 30% Roblox tax without floating point drift', () => {
  const cases = [
    { net: 50, expectedPrice: 72 },
    { net: 70, expectedPrice: 100 },
    { net: 100, expectedPrice: 143 },
    { net: 300, expectedPrice: 429 },
    { net: 500, expectedPrice: 715 },
    { net: 700, expectedPrice: 1000 },
    { net: 1000, expectedPrice: 1429 },
    { net: 4500, expectedPrice: 6429 },
  ];

  for (const c of cases) {
    const res = calculateGamepassTax(c.net);
    assert.equal(res.gamepassPrice, c.expectedPrice);
    assert.equal(res.taxAmount, c.expectedPrice - c.net);
    assert.equal(res.estimatedNetReceived, c.net);
    assert.equal(calculateNetFromGamepassPrice(res.gamepassPrice), c.net);
  }
});

test('parseGamepassId extracts numeric IDs from URLs and raw inputs', () => {
  assert.equal(parseGamepassId('3885608'), '3885608');
  assert.equal(
    parseGamepassId('https://www.roblox.com/game-pass/3885608/elite-vip'),
    '3885608'
  );
  assert.equal(
    parseGamepassId(
      'https://create.roblox.com/dashboard/creations/experiences/546509304/passes/987654321/overview'
    ),
    '987654321'
  );
  assert.equal(parseGamepassId('not-a-valid-link'), null);
  assert.equal(parseGamepassId(''), null);
});

test('searchTrackableOrders matches Order IDs (with or without #) and Roblox usernames', () => {
  const mkOrder = (id: string, username: string): Order => ({
    id,
    productId: 'rbx-300',
    productName: '300 Robux',
    robuxAmount: 300,
    quantity: 1,
    unitPrice: 45000,
    discountAmount: 0,
    totalPrice: 45000,
    robloxUsername: username,
    robloxUserId: '1',
    paymentMethod: 'bca',
    status: 'processing',
    createdAt: '14 Des 2026, 08:27',
    timeline: createInitialTimeline('14 Des 2026, 08:27'),
  });

  const list = [
    mkOrder('#RBX-20261214-001', 'ZackPratama'),
    mkOrder('#RBX-20261214-002', 'Builderman'),
  ];

  assert.equal(searchTrackableOrders(list, '#RBX-20261214-001').length, 1);
  assert.equal(searchTrackableOrders(list, 'rbx-20261214-001').length, 1);
  assert.equal(searchTrackableOrders(list, '@builderman')[0]?.id, '#RBX-20261214-002');
  assert.equal(searchTrackableOrders(list, '   ').length, 0);
  assert.equal(getOrderProgressPercent('waiting_proof'), 20);
  assert.equal(getOrderProgressPercent('completed'), 100);
});

test('auth validation validates email format, password strength, and register payload', () => {
  assert.equal(validateEmail('').valid, false);
  assert.equal(validateEmail('bukan-email').valid, false);
  assert.equal(validateEmail('member@sultanstore.id').valid, true);

  assert.equal(evaluatePasswordStrength('12345').score, 0);
  assert.equal(evaluatePasswordStrength('sultan123').score >= 3, true);
  assert.equal(evaluatePasswordStrength('Sultan#2026').score, 4);
  assert.equal(evaluatePasswordStrength('Sultan#2026').label, 'Kuat');

  assert.equal(
    validateRegisterInput({
      displayName: 'Zack',
      email: 'zack@sultanstore.id',
      password: 'Password123',
      confirmPassword: 'Password123',
    }).valid,
    true
  );
  assert.equal(
    validateRegisterInput({
      displayName: 'Zack',
      email: 'zack@sultanstore.id',
      password: 'Password123',
      confirmPassword: 'Mismatch',
    }).valid,
    false
  );
});
