import { isStockerBridgeOnline } from '@/lib/stocker/bridge';
import { formatShortDateTime } from '@/lib/store/logic';
import { createSignedProofUrlsBatch } from './admin';
import type {
  DeliveryMethodId,
  DoitRail,
  GatewayPaymentStatus,
  Order,
  OrderStatus,
  OrderTimelineEntry,
  PaymentMethodConfig,
  PaymentMethodId,
  PaymentMethodKind,
  PaymentProof,
  PaymentProvider,
  ProductBadge,
  PromoCode,
  RobuxProduct,
  StockerAccount,
  StockerBridgeKey,
  StockerCookieSource,
  StockerCookieStatus,
  StockerLedgerEntry,
  StockerLedgerEntryType,
  StockerTransferJob,
  StockerTransferJobStatus,
  StoreNotification,
  UserProfile,
} from '@/lib/types';

export interface DbProductRow {
  id: string;
  robux_amount: number;
  name: string;
  short_desc: string;
  description: string;
  price: number;
  original_price: number | null;
  badge: ProductBadge;
  stack_style: RobuxProduct['stackStyle'];
  featured: boolean;
  in_stock: boolean;
  sort_order?: number;
}

export interface DbPromoRow {
  id: string;
  code: string;
  title: string;
  description: string;
  discount_type: 'percent' | 'fixed';
  value: number;
  min_spend: number;
  active: boolean;
  expires_label: string;
}

export interface DbOrderRow {
  id: string;
  user_id: string | null;
  product_id: string;
  product_name: string;
  robux_amount: number;
  quantity: number;
  unit_price: number;
  discount_amount: number;
  promo_code: string | null;
  total_price: number;
  roblox_username: string;
  roblox_user_id: string;
  roblox_display_name: string | null;
  roblox_avatar_url: string | null;
  delivery_method: DeliveryMethodId;
  gamepass_price: number | null;
  gamepass_id: string | null;
  gamepass_url: string | null;
  gamepass_name: string | null;
  payment_method: PaymentMethodId;
  payment_provider?: PaymentProvider | null;
  gateway_payment_id?: string | null;
  gateway_rail?: DoitRail | null;
  gateway_bank_code?: string | null;
  gateway_status?: GatewayPaymentStatus | null;
  gateway_qr_content?: string | null;
  gateway_va_number?: string | null;
  gateway_hosted_url?: string | null;
  gateway_expires_at?: string | null;
  gateway_paid_at?: string | null;
  gateway_fee?: number | null;
  gateway_late_payment?: boolean | null;
  status: OrderStatus;
  timeline: OrderTimelineEntry[];
  proof: PaymentProof | null;
  stocker_id?: string | null;
  stocker_username?: string | null;
  stocker_dispatched_at?: string | null;
  stocker_transfer_note?: string | null;
  auto_assigned_at?: string | null;
  roblox_transfer_receipt_id?: string | null;
  created_at: string;
}

export interface DbStockerAccountRow {
  id: string;
  label: string;
  roblox_username: string;
  roblox_user_id: string;
  roblox_display_name: string | null;
  roblox_avatar_url: string | null;
  group_id: string | null;
  group_name: string | null;
  stock_balance: number;
  total_dispatched: number;
  daily_limit?: number | null;
  monthly_limit?: number | null;
  per_transfer_limit?: number | null;
  last_live_balance?: number | null;
  last_live_synced_at?: string | null;
  worker_label?: string | null;
  cookie_status?: StockerCookieStatus | null;
  cookie_source?: StockerCookieSource | null;
  cookie_updated_at?: string | null;
  cookie_last_checked_at?: string | null;
  cookie_last_error?: string | null;
  low_stock_threshold?: number | null;
  low_stock_alerted_at?: string | null;
  last_bridge_seen_at?: string | null;
  auto_assign_enabled?: boolean | null;
  roblox_plus_active?: boolean | null;
  is_primary: boolean;
  active: boolean;
  notes: string;
  created_at: string;
  updated_at: string;
}

export interface DbStockerTransferJobRow {
  id: string;
  order_id: string;
  stocker_id: string;
  idempotency_key: string;
  attempt_generation: number;
  receiver_username: string;
  receiver_user_id: string;
  amount: number;
  status: StockerTransferJobStatus;
  roblox_transfer_id: string | null;
  process_attempted: boolean;
  attempts: number;
  max_retries: number;
  last_error: string | null;
  worker_id: string | null;
  claimed_at: string | null;
  lease_expires_at: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface DbStockerBridgeKeyRow {
  id: string;
  label: string;
  key_prefix: string;
  key_hash: string;
  universe_id: string | null;
  active: boolean;
  last_used_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface DbStockerLedgerRow {
  id: string;
  stocker_id: string;
  order_id: string | null;
  entry_type: StockerLedgerEntryType;
  amount: number;
  balance_after: number;
  target_roblox_username: string | null;
  note: string;
  created_at: string;
}

export interface DbProfileRow {
  id: string;
  display_name: string;
  email: string;
  whatsapp: string;
  roblox_username: string;
  roblox_user_id: string;
  roblox_display_name: string | null;
  roblox_avatar_url: string | null;
  roblox_verified: boolean;
  avatar_theme: UserProfile['avatarTheme'];
  notifications_enabled: boolean;
  promo_alerts_enabled: boolean;
  created_at: string;
}

export interface DbNotificationRow {
  id: string;
  user_id: string;
  title: string;
  message: string;
  order_id: string | null;
  read: boolean;
  created_at: string;
}

export interface DbPaymentMethodRow {
  id: string;
  kind: PaymentMethodKind;
  provider?: PaymentProvider | null;
  gateway_rail?: DoitRail | null;
  gateway_bank_code?: string | null;
  name: string;
  short_name: string;
  account_number: string;
  account_name: string;
  fee: number;
  badge: string;
  active: boolean;
  qris_payload: string | null;
  qris_merchant_name: string | null;
  qris_merchant_city: string | null;
  qris_nmid: string | null;
  sort_order?: number;
}

export function mapProductRow(row: DbProductRow): RobuxProduct {
  return {
    id: row.id,
    robuxAmount: row.robux_amount,
    name: row.name,
    shortDesc: row.short_desc,
    description: row.description,
    price: row.price,
    originalPrice: row.original_price ?? undefined,
    badge: row.badge,
    stackStyle: row.stack_style,
    featured: row.featured,
    inStock: row.in_stock,
  };
}

export function mapPromoRow(row: DbPromoRow): PromoCode {
  return {
    id: row.id,
    code: row.code,
    title: row.title,
    description: row.description,
    discountType: row.discount_type,
    value: row.value,
    minSpend: row.min_spend,
    active: row.active,
    expiresLabel: row.expires_label,
  };
}

export function mapOrderRow(
  row: DbOrderRow,
  signedProofUrl?: string | null
): Order {
  const proof: PaymentProof | undefined = row.proof
    ? {
        ...row.proof,
        imageDataUrl: signedProofUrl ?? row.proof.imageDataUrl ?? '',
      }
    : undefined;

  return {
    id: row.id,
    productId: row.product_id,
    productName: row.product_name,
    robuxAmount: row.robux_amount,
    quantity: row.quantity,
    unitPrice: row.unit_price,
    discountAmount: row.discount_amount,
    promoCode: row.promo_code ?? undefined,
    totalPrice: row.total_price,
    robloxUsername: row.roblox_username,
    robloxUserId: row.roblox_user_id,
    robloxDisplayName: row.roblox_display_name ?? undefined,
    robloxAvatarUrl: row.roblox_avatar_url ?? undefined,
    deliveryMethod: row.delivery_method,
    gamepassPrice: row.gamepass_price ?? undefined,
    gamepassId: row.gamepass_id ?? undefined,
    gamepassUrl: row.gamepass_url ?? undefined,
    gamepassName: row.gamepass_name ?? undefined,
    paymentMethod: row.payment_method,
    paymentProvider: row.payment_provider ?? 'manual',
    gatewayPaymentId: row.gateway_payment_id ?? undefined,
    gatewayRail: row.gateway_rail ?? undefined,
    gatewayBankCode: row.gateway_bank_code ?? undefined,
    gatewayStatus: row.gateway_status ?? undefined,
    gatewayQrContent: row.gateway_qr_content ?? undefined,
    gatewayVaNumber: row.gateway_va_number ?? undefined,
    gatewayHostedUrl: row.gateway_hosted_url ?? undefined,
    gatewayExpiresAt: row.gateway_expires_at ?? undefined,
    gatewayPaidAt: row.gateway_paid_at
      ? formatShortDateTime(row.gateway_paid_at)
      : undefined,
    gatewayFee: Number(row.gateway_fee) || 0,
    gatewayLatePayment: Boolean(row.gateway_late_payment),
    status: row.status,
    createdAt: formatShortDateTime(row.created_at),
    timeline: Array.isArray(row.timeline) ? row.timeline : [],
    proof,
    stockerId: row.stocker_id ?? undefined,
    stockerUsername: row.stocker_username ?? undefined,
    stockerDispatchedAt: row.stocker_dispatched_at
      ? formatShortDateTime(row.stocker_dispatched_at)
      : undefined,
    stockerTransferNote: row.stocker_transfer_note ?? undefined,
    autoAssignedAt: row.auto_assigned_at
      ? formatShortDateTime(row.auto_assigned_at)
      : undefined,
    robloxTransferReceiptId: row.roblox_transfer_receipt_id ?? undefined,
  };
}

export async function hydrateOrdersWithSignedUrls(
  rows: DbOrderRow[]
): Promise<Order[]> {
  const paths = rows
    .map((r) => r.proof?.storagePath)
    .filter((p): p is string => Boolean(p));

  const signedMap =
    paths.length > 0 ? await createSignedProofUrlsBatch(paths) : new Map();

  return rows.map((row) => {
    const path = row.proof?.storagePath;
    const signed = path ? (signedMap.get(path) ?? null) : null;
    return mapOrderRow(row, signed);
  });
}

export function mapProfileRow(
  row: DbProfileRow,
  isAdmin: boolean
): UserProfile {
  const created = new Date(row.created_at);
  const months = [
    'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
    'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des',
  ];
  const memberSince = Number.isNaN(created.getTime())
    ? 'Des 2026'
    : `${months[created.getMonth()]} ${created.getFullYear()}`;

  return {
    displayName: row.display_name,
    roleLabel: isAdmin ? 'Admin Toko' : 'Pelanggan',
    memberSince,
    robloxUsername: row.roblox_username,
    robloxUserId: row.roblox_user_id,
    robloxDisplayName: row.roblox_display_name ?? undefined,
    robloxAvatarUrl: row.roblox_avatar_url ?? undefined,
    robloxVerified: row.roblox_verified,
    email: row.email,
    whatsapp: row.whatsapp,
    avatarTheme: row.avatar_theme,
    notificationsEnabled: row.notifications_enabled,
    promoAlertsEnabled: row.promo_alerts_enabled,
  };
}

export function mapNotificationRow(row: DbNotificationRow): StoreNotification {
  return {
    id: row.id,
    title: row.title,
    message: row.message,
    createdAt: formatShortDateTime(row.created_at),
    read: row.read,
    orderId: row.order_id ?? undefined,
  };
}

export function mapPaymentMethodRow(
  row: DbPaymentMethodRow
): PaymentMethodConfig {
  return {
    id: row.id,
    kind: row.kind,
    provider: row.provider ?? 'manual',
    gatewayRail: row.gateway_rail ?? undefined,
    gatewayBankCode: row.gateway_bank_code ?? undefined,
    name: row.name,
    shortName: row.short_name,
    accountNumber: row.account_number,
    accountName: row.account_name,
    fee: row.fee,
    badge: row.badge,
    active: row.active,
    qrisPayload: row.qris_payload ?? undefined,
    qrisMerchantName: row.qris_merchant_name ?? undefined,
    qrisMerchantCity: row.qris_merchant_city ?? undefined,
    qrisNmid: row.qris_nmid ?? undefined,
    sortOrder: row.sort_order,
  };
}

export function mapStockerAccountRow(
  row: DbStockerAccountRow,
  dailyDispatchedToday = 0,
  extra?: {
    monthlyDispatchedThisMonth?: number;
    reservedBalance?: number;
    cookieConfigured?: boolean;
  }
): StockerAccount {
  const cookieStatus: StockerCookieStatus = row.cookie_status ?? 'none';
  const cookieConfigured =
    extra?.cookieConfigured !== undefined
      ? extra.cookieConfigured
      : cookieStatus !== 'none' || Boolean(row.cookie_updated_at);

  return {
    id: row.id,
    label: row.label,
    robloxUsername: row.roblox_username,
    robloxUserId: row.roblox_user_id,
    robloxDisplayName: row.roblox_display_name ?? undefined,
    robloxAvatarUrl: row.roblox_avatar_url ?? undefined,
    groupId: row.group_id ?? undefined,
    groupName: row.group_name ?? undefined,
    stockBalance: Number(row.stock_balance) || 0,
    totalDispatched: Number(row.total_dispatched) || 0,
    dailyLimit:
      row.daily_limit !== undefined && row.daily_limit !== null
        ? Math.max(0, Number(row.daily_limit) || 0)
        : 10000,
    dailyDispatchedToday: Math.max(0, Math.round(dailyDispatchedToday)),
    monthlyLimit:
      row.monthly_limit !== undefined && row.monthly_limit !== null
        ? Math.max(0, Number(row.monthly_limit) || 0)
        : 0,
    monthlyDispatchedThisMonth: Math.max(
      0,
      Math.round(extra?.monthlyDispatchedThisMonth ?? 0)
    ),
    perTransferLimit:
      row.per_transfer_limit !== undefined && row.per_transfer_limit !== null
        ? Math.max(0, Number(row.per_transfer_limit) || 0)
        : 0,
    reservedBalance: Math.max(0, Math.round(extra?.reservedBalance ?? 0)),
    lastLiveBalance:
      row.last_live_balance !== undefined && row.last_live_balance !== null
        ? Math.max(0, Number(row.last_live_balance) || 0)
        : undefined,
    lastLiveSyncedAt: row.last_live_synced_at
      ? formatShortDateTime(row.last_live_synced_at)
      : undefined,
    workerLabel: row.worker_label ?? undefined,
    cookieConfigured,
    cookieStatus,
    cookieSource: row.cookie_source ?? undefined,
    cookieUpdatedAt: row.cookie_updated_at
      ? formatShortDateTime(row.cookie_updated_at)
      : undefined,
    cookieLastCheckedAt: row.cookie_last_checked_at
      ? formatShortDateTime(row.cookie_last_checked_at)
      : undefined,
    cookieLastError: row.cookie_last_error ?? undefined,
    lowStockThreshold:
      row.low_stock_threshold !== undefined && row.low_stock_threshold !== null
        ? Math.max(0, Number(row.low_stock_threshold) || 0)
        : 1000,
    lastBridgeSeenAt: row.last_bridge_seen_at
      ? formatShortDateTime(row.last_bridge_seen_at)
      : undefined,
    lastBridgeSeenIso: row.last_bridge_seen_at ?? undefined,
    bridgeOnline: isStockerBridgeOnline(row.last_bridge_seen_at),
    autoAssignEnabled: row.auto_assign_enabled !== false,
    robloxPlusActive: row.roblox_plus_active !== false,
    isPrimary: Boolean(row.is_primary),
    active: Boolean(row.active),
    notes: row.notes ?? '',
    createdAt: formatShortDateTime(row.created_at),
    updatedAt: formatShortDateTime(row.updated_at),
  };
}

export function mapStockerTransferJobRow(
  row: DbStockerTransferJobRow
): StockerTransferJob {
  return {
    id: row.id,
    orderId: row.order_id,
    stockerId: row.stocker_id,
    idempotencyKey: row.idempotency_key,
    attemptGeneration: Number(row.attempt_generation) || 1,
    receiverUsername: row.receiver_username,
    receiverUserId: row.receiver_user_id,
    amount: Number(row.amount) || 0,
    status: row.status,
    robloxTransferId: row.roblox_transfer_id ?? undefined,
    processAttempted: Boolean(row.process_attempted),
    attempts: Number(row.attempts) || 0,
    maxRetries: Number(row.max_retries) || 2,
    lastError: row.last_error ?? undefined,
    workerId: row.worker_id ?? undefined,
    claimedAt: row.claimed_at ? formatShortDateTime(row.claimed_at) : undefined,
    completedAt: row.completed_at
      ? formatShortDateTime(row.completed_at)
      : undefined,
    createdAt: formatShortDateTime(row.created_at),
    updatedAt: formatShortDateTime(row.updated_at),
  };
}

export function mapStockerBridgeKeyRow(
  row: DbStockerBridgeKeyRow
): StockerBridgeKey {
  return {
    id: row.id,
    label: row.label,
    keyPrefix: row.key_prefix,
    universeId: row.universe_id ?? undefined,
    active: Boolean(row.active),
    lastUsedAt: row.last_used_at
      ? formatShortDateTime(row.last_used_at)
      : undefined,
    createdAt: formatShortDateTime(row.created_at),
  };
}

export function mapStockerLedgerRow(
  row: DbStockerLedgerRow
): StockerLedgerEntry {
  return {
    id: row.id,
    stockerId: row.stocker_id,
    orderId: row.order_id ?? undefined,
    entryType: row.entry_type,
    amount: Number(row.amount) || 0,
    balanceAfter: Number(row.balance_after) || 0,
    targetRobloxUsername: row.target_roblox_username ?? undefined,
    note: row.note ?? '',
    createdAt: formatShortDateTime(row.created_at),
  };
}
