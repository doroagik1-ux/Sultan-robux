import type {
  DeliveryMethodId,
  Order,
  OrderStatus,
  OrderTimelineEntry,
  PromoCode,
  RobuxProduct,
} from '../types';

export const DELIVERY_METHOD_LABELS: Record<DeliveryMethodId, string> = {
  gamepass: 'Via Gamepass (Tax 30%)',
  group_payout: 'Group Payout (Instan)',
  transfer: 'Transfer Robux (Terima Bersih)',
};

export const ORDER_STATUS_SEQUENCE: OrderStatus[] = [
  'waiting_proof',
  'payment_received',
  'processing',
  'robux_sent',
  'completed',
];

export const ORDER_TIMELINE_LABELS: Record<OrderStatus, string> = {
  waiting_proof: 'Pesanan Dibuat',
  payment_received: 'Pembayaran Diterima',
  processing: 'Sedang Diproses',
  robux_sent: 'Robux Dikirim',
  completed: 'Selesai',
};

export const ORDER_BADGE_LABELS: Record<OrderStatus, string> = {
  waiting_proof: 'Menunggu Bukti',
  payment_received: 'Pembayaran Diterima',
  processing: 'Diproses',
  robux_sent: 'Robux Dikirim',
  completed: 'Selesai',
};

export function formatRupiah(amount: number): string {
  const safe = Math.max(0, Math.round(amount));
  return `Rp${safe.toLocaleString('id-ID')}`;
}

export function formatRobux(amount: number): string {
  const safe = Math.max(0, Math.round(amount));
  return `${safe.toLocaleString('id-ID')} Robux`;
}

export function formatShortDateTime(isoOrFormatted: string): string {
  if (!isoOrFormatted.includes('T') && !isoOrFormatted.includes('-')) {
    return isoOrFormatted;
  }
  const date = new Date(isoOrFormatted);
  if (Number.isNaN(date.getTime())) {
    return isoOrFormatted;
  }
  const months = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'Mei',
    'Jun',
    'Jul',
    'Agu',
    'Sep',
    'Okt',
    'Nov',
    'Des',
  ];
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    day: '2-digit',
    month: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date);

  const day = parts.find((p) => p.type === 'day')?.value ?? '01';
  const monthIdx =
    Math.max(1, Number(parts.find((p) => p.type === 'month')?.value ?? '1')) - 1;
  const year = parts.find((p) => p.type === 'year')?.value ?? String(date.getFullYear());
  const rawHour = parts.find((p) => p.type === 'hour')?.value ?? '00';
  const hours = rawHour === '24' ? '00' : rawHour;
  const minutes = parts.find((p) => p.type === 'minute')?.value ?? '00';
  return `${day} ${months[monthIdx] ?? 'Jan'} ${year}, ${hours}:${minutes}`;
}

export function calculateCustomRobuxPrice(robuxAmount: number): {
  clampedAmount: number;
  unitRate: number;
  price: number;
  discountPercent: number;
} {
  const clampedAmount = Math.max(50, Math.min(20000, Math.round(robuxAmount)));
  let unitRate = 150;
  let discountPercent = 0;

  if (clampedAmount >= 2500) {
    unitRate = 144;
    discountPercent = 4;
  } else if (clampedAmount >= 1000) {
    unitRate = 147;
    discountPercent = 2;
  } else if (clampedAmount >= 500) {
    unitRate = 149;
    discountPercent = 1;
  }

  const rawPrice = clampedAmount * unitRate;
  const price = Math.round(rawPrice / 500) * 500;
  return { clampedAmount, unitRate, price, discountPercent };
}

export function validateRobloxUsername(username: string): {
  valid: boolean;
  error: string | null;
} {
  const trimmed = username.trim();
  if (!trimmed) {
    return { valid: false, error: 'Username Roblox wajib diisi.' };
  }
  if (trimmed.length < 3 || trimmed.length > 20) {
    return {
      valid: false,
      error: 'Username Roblox harus terdiri dari 3–20 karakter.',
    };
  }
  if (!/^[a-zA-Z0-9_]+$/.test(trimmed)) {
    return {
      valid: false,
      error: 'Hanya huruf, angka, dan underscore (_) yang diperbolehkan.',
    };
  }
  if (trimmed.startsWith('_') || trimmed.endsWith('_')) {
    return {
      valid: false,
      error: 'Username tidak boleh diawali atau diakhiri underscore.',
    };
  }
  return { valid: true, error: null };
}

export function deriveDeterministicUserId(username: string): string {
  const clean = username.trim().toLowerCase();
  if (clean === 'zackpratama') return '1234567890';
  let hash = 104729;
  for (let i = 0; i < clean.length; i += 1) {
    hash = (hash * 31 + clean.charCodeAt(i)) % 900000000;
  }
  return String(1000000000 + Math.abs(hash));
}

export function applyPromoCode(
  subtotal: number,
  rawCode: string,
  promos: PromoCode[]
): {
  valid: boolean;
  discount: number;
  finalTotal: number;
  promo: PromoCode | null;
  message: string;
} {
  const code = rawCode.trim().toUpperCase();
  if (!code) {
    return {
      valid: false,
      discount: 0,
      finalTotal: subtotal,
      promo: null,
      message: '',
    };
  }

  const promo = promos.find((p) => p.code.toUpperCase() === code && p.active);
  if (!promo) {
    return {
      valid: false,
      discount: 0,
      finalTotal: subtotal,
      promo: null,
      message: 'Kode promo tidak ditemukan atau sudah tidak aktif.',
    };
  }

  if (subtotal < promo.minSpend) {
    return {
      valid: false,
      discount: 0,
      finalTotal: subtotal,
      promo: null,
      message: `Minimal transaksi ${formatRupiah(promo.minSpend)} untuk kode ini.`,
    };
  }

  const discount =
    promo.discountType === 'percent'
      ? Math.round((subtotal * promo.value) / 100)
      : Math.min(subtotal, promo.value);

  const finalTotal = Math.max(0, subtotal - discount);

  return {
    valid: true,
    discount,
    finalTotal,
    promo,
    message: `Promo ${promo.code} diterapkan (-${formatRupiah(discount)})`,
  };
}

export function generateOrderId(date: Date, existingOrdersCount: number): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  const seq = String(existingOrdersCount + 1).padStart(3, '0');
  return `#RBX-${y}${m}${d}-${seq}`;
}

export function createInitialTimeline(createdAtIso: string): OrderTimelineEntry[] {
  return ORDER_STATUS_SEQUENCE.map((status) => ({
    status,
    label: ORDER_TIMELINE_LABELS[status],
    timestamp: status === 'waiting_proof' ? createdAtIso : null,
    note: status === 'completed' ? 'Pesanan telah selesai' : undefined,
  }));
}

export function advanceOrderStatus(
  order: Order,
  targetStatus: OrderStatus,
  timestampIso: string
): Order {
  const targetIdx = ORDER_STATUS_SEQUENCE.indexOf(targetStatus);
  if (targetIdx === -1) return order;

  const updatedTimeline = order.timeline.map((step, idx) => {
    if (idx <= targetIdx) {
      return {
        ...step,
        timestamp: step.timestamp ?? timestampIso,
      };
    }
    return {
      ...step,
      timestamp: null,
    };
  });

  return {
    ...order,
    status: targetStatus,
    timeline: updatedTimeline,
  };
}

export function getNextOrderStatus(current: OrderStatus): OrderStatus | null {
  const idx = ORDER_STATUS_SEQUENCE.indexOf(current);
  if (idx === -1 || idx >= ORDER_STATUS_SEQUENCE.length - 1) return null;
  return ORDER_STATUS_SEQUENCE[idx + 1];
}

export function computeOrderStats(orders: Order[]): {
  total: number;
  completed: number;
  inProgress: number;
  waitingProof: number;
} {
  let completed = 0;
  let inProgress = 0;
  let waitingProof = 0;

  for (const order of orders) {
    if (order.status === 'completed') {
      completed += 1;
    } else {
      inProgress += 1;
      if (order.status === 'waiting_proof') {
        waitingProof += 1;
      }
    }
  }

  return {
    total: orders.length,
    completed,
    inProgress,
    waitingProof,
  };
}

export function filterProducts(
  products: RobuxProduct[],
  category: 'semua' | 'populer' | 'hemat' | 'custom',
  query: string
): RobuxProduct[] {
  const normalizedQuery = query.trim().toLowerCase();
  return products.filter((product) => {
    const matchesCategory =
      category === 'semua' ||
      (category === 'populer' && product.badge === 'Populer') ||
      (category === 'hemat' && product.badge === 'Hemat') ||
      (category === 'custom' && product.badge === 'Custom');

    const matchesQuery =
      !normalizedQuery ||
      product.name.toLowerCase().includes(normalizedQuery) ||
      product.shortDesc.toLowerCase().includes(normalizedQuery) ||
      String(product.robuxAmount).includes(normalizedQuery);

    return matchesCategory && matchesQuery;
  });
}

export interface GamepassTaxCalculation {
  netRobux: number;
  gamepassPrice: number;
  taxAmount: number;
  taxRatePercent: number;
  estimatedNetReceived: number;
}

/**
 * Roblox memotong pajak marketplace 30% untuk penjualan Gamepass (creator menerima 70%, dibulatkan ke bawah).
 * Rumus integer ceil(net / 0.7) = floor((net * 10 + 6) / 7) menghindari galat floating-point IEEE 754.
 */
export function calculateGamepassTax(netRobux: number): GamepassTaxCalculation {
  const safeNet = Math.max(1, Math.round(netRobux));
  const gamepassPrice = Math.floor((safeNet * 10 + 6) / 7);
  const taxAmount = gamepassPrice - safeNet;
  const estimatedNetReceived = Math.floor((gamepassPrice * 7) / 10);

  return {
    netRobux: safeNet,
    gamepassPrice,
    taxAmount,
    taxRatePercent: 30,
    estimatedNetReceived,
  };
}

export function calculateNetFromGamepassPrice(gamepassPrice: number): number {
  const safePrice = Math.max(0, Math.round(gamepassPrice));
  return Math.floor((safePrice * 7) / 10);
}

const GAMEPASS_URL_PATTERNS = [
  /roblox\.com\/(?:[a-z]{2}\/)?game-pass\/(\d+)/i,
  /create\.roblox\.com\/dashboard\/creations\/experiences\/\d+\/passes\/(\d+)/i,
  /game-pass(?:es)?\/(\d+)/i,
];

export function parseGamepassId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  if (/^\d{1,15}$/.test(trimmed)) {
    return trimmed;
  }

  for (const pattern of GAMEPASS_URL_PATTERNS) {
    const match = trimmed.match(pattern);
    if (match?.[1]) {
      return match[1];
    }
  }

  return null;
}

export function normalizeOrderLookupQuery(raw: string): string {
  return raw.trim().replace(/^[#@]+/, '').toLowerCase();
}

export function searchTrackableOrders(orders: Order[], rawQuery: string): Order[] {
  const normalized = normalizeOrderLookupQuery(rawQuery);
  if (!normalized) return [];

  const exactIdMatches: Order[] = [];
  const partialMatches: Order[] = [];

  for (const order of orders) {
    const cleanId = order.id.replace(/^#/, '').toLowerCase();
    const cleanUser = order.robloxUsername.toLowerCase();
    const cleanDisplay = (order.robloxDisplayName ?? '').toLowerCase();

    if (cleanId === normalized) {
      exactIdMatches.push(order);
    } else if (
      cleanId.includes(normalized) ||
      cleanUser === normalized ||
      cleanUser.includes(normalized) ||
      (cleanDisplay && cleanDisplay.includes(normalized))
    ) {
      partialMatches.push(order);
    }
  }

  return [...exactIdMatches, ...partialMatches];
}

export function getOrderProgressPercent(status: OrderStatus): number {
  const idx = ORDER_STATUS_SEQUENCE.indexOf(status);
  if (idx === -1) return 0;
  return Math.round(((idx + 1) / ORDER_STATUS_SEQUENCE.length) * 100);
}
