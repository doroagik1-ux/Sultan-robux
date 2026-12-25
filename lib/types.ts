export type ProductBadge = 'Populer' | 'Hemat' | 'Custom' | null;

export type ProductCategory = 'semua' | 'populer' | 'hemat' | 'custom';

export interface RobuxProduct {
  id: string;
  robuxAmount: number;
  name: string;
  shortDesc: string;
  description: string;
  price: number;
  originalPrice?: number;
  badge: ProductBadge;
  stackStyle: 'single' | 'double' | 'stack' | 'mega';
  featured: boolean;
  inStock: boolean;
}

export type OrderStatus =
  | 'waiting_proof'
  | 'payment_received'
  | 'processing'
  | 'robux_sent'
  | 'completed';

export interface OrderTimelineEntry {
  status: OrderStatus;
  label: string;
  timestamp: string | null;
  note?: string;
}

export type PaymentMethodId = string;

export type PaymentMethodKind = 'bank' | 'qris' | 'ewallet';

export type PaymentProvider = 'manual' | 'doit';

export type DoitRail = 'qris' | 'va' | 'transfer';

export type GatewayPaymentStatus = 'pending' | 'paid' | 'expired' | 'failed';

export interface DoitGatewayStatus {
  configured: boolean;
  mode: 'unconfigured' | 'sandbox' | 'live';
  webhookSecretConfigured: boolean;
}

export interface PaymentMethodConfig {
  id: PaymentMethodId;
  kind: PaymentMethodKind;
  provider?: PaymentProvider;
  gatewayRail?: DoitRail;
  gatewayBankCode?: string;
  name: string;
  shortName: string;
  accountNumber: string;
  accountName: string;
  fee: number;
  badge: string;
  active: boolean;
  qrisPayload?: string;
  qrisMerchantName?: string;
  qrisMerchantCity?: string;
  qrisNmid?: string;
  sortOrder?: number;
}

export type DeliveryMethodId = 'gamepass' | 'group_payout' | 'transfer';

export interface RobloxPlaceInfo {
  universeId: number;
  rootPlaceId: number | null;
  name: string;
  creatorHubUrl: string;
}

export interface RobloxGamePassInfo {
  id: number;
  name: string;
  price: number | null;
  isForSale: boolean;
  universeId?: number;
  placeName?: string;
  creatorId?: number;
  creatorName?: string;
  url: string;
}

export interface RobloxVerifiedAccount {
  id: string;
  username: string;
  displayName: string;
  hasVerifiedBadge: boolean;
  isBanned?: boolean;
  avatarUrl: string;
  profileUrl: string;
  places: RobloxPlaceInfo[];
  gamePasses: RobloxGamePassInfo[];
}

export interface PaymentProof {
  imageDataUrl: string;
  storagePath?: string;
  refNumber: string;
  bankName: string;
  uploadedAt: string;
  note: string;
  cropped?: boolean;
}

export interface Order {
  id: string;
  productId: string;
  productName: string;
  robuxAmount: number;
  quantity: number;
  unitPrice: number;
  discountAmount: number;
  promoCode?: string;
  totalPrice: number;
  robloxUsername: string;
  robloxUserId: string;
  robloxDisplayName?: string;
  robloxAvatarUrl?: string;
  deliveryMethod?: DeliveryMethodId;
  gamepassPrice?: number;
  gamepassId?: string;
  gamepassUrl?: string;
  gamepassName?: string;
  paymentMethod: PaymentMethodId;
  paymentProvider?: PaymentProvider;
  gatewayPaymentId?: string;
  gatewayRail?: DoitRail;
  gatewayBankCode?: string;
  gatewayStatus?: GatewayPaymentStatus;
  gatewayQrContent?: string;
  gatewayVaNumber?: string;
  gatewayHostedUrl?: string;
  gatewayExpiresAt?: string;
  gatewayPaidAt?: string;
  gatewayFee?: number;
  gatewayLatePayment?: boolean;
  status: OrderStatus;
  createdAt: string;
  timeline: OrderTimelineEntry[];
  proof?: PaymentProof;
  stockerId?: string;
  stockerUsername?: string;
  stockerDispatchedAt?: string;
  stockerTransferNote?: string;
  autoAssignedAt?: string;
  robloxTransferReceiptId?: string;
}

export type StockerLedgerEntryType =
  | 'topup'
  | 'dispatch'
  | 'adjustment'
  | 'refund';

export type StockerCookieStatus =
  | 'none'
  | 'pending_check'
  | 'valid'
  | 'expired'
  | 'challenge_required';

export type StockerCookieSource = 'local_env' | 'admin_panel';

export type StockerTransferJobStatus =
  | 'queued'
  | 'processing'
  | 'waiting_verification'
  | 'completed'
  | 'failed';

export interface StockerTransferJob {
  id: string;
  orderId: string;
  stockerId: string;
  idempotencyKey: string;
  attemptGeneration: number;
  receiverUsername: string;
  receiverUserId: string;
  amount: number;
  status: StockerTransferJobStatus;
  robloxTransferId?: string;
  processAttempted: boolean;
  attempts: number;
  maxRetries: number;
  lastError?: string;
  workerId?: string;
  claimedAt?: string;
  completedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface StockerAccount {
  id: string;
  label: string;
  robloxUsername: string;
  robloxUserId: string;
  robloxDisplayName?: string;
  robloxAvatarUrl?: string;
  groupId?: string;
  groupName?: string;
  stockBalance: number;
  totalDispatched: number;
  dailyLimit: number;
  dailyDispatchedToday: number;
  monthlyLimit: number;
  monthlyDispatchedThisMonth: number;
  perTransferLimit: number;
  reservedBalance: number;
  lastLiveBalance?: number;
  lastLiveSyncedAt?: string;
  workerLabel?: string;
  cookieConfigured: boolean;
  cookieStatus: StockerCookieStatus;
  cookieSource?: StockerCookieSource;
  cookieUpdatedAt?: string;
  cookieLastCheckedAt?: string;
  cookieLastError?: string;
  lowStockThreshold: number;
  lastBridgeSeenAt?: string;
  lastBridgeSeenIso?: string;
  bridgeOnline: boolean;
  autoAssignEnabled: boolean;
  robloxPlusActive: boolean;
  isPrimary: boolean;
  active: boolean;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface StockerBridgeDiagnostics {
  ready: boolean;
  activeBridgeKeyCount: number;
  latestKeyUsedAt?: string;
  onlineStockerCount: number;
  activeStockerCount: number;
  readyQueueCount: number;
  waitingVerificationCount: number;
  cryptoConfigured: boolean;
  onlineWindowSeconds: number;
  checkedAt: string;
  stockers: Array<{
    id: string;
    label: string;
    robloxUsername: string;
    robloxUserId: string;
    active: boolean;
    online: boolean;
    lastSeenAt?: string;
    workerLabel?: string;
    cookieStatus: StockerCookieStatus;
    cookieSource?: StockerCookieSource;
    lastLiveBalance?: number;
    stockBalance: number;
    lowStockThreshold: number;
    isLowStock: boolean;
  }>;
  warnings: string[];
}

export interface StockerBridgeKey {
  id: string;
  label: string;
  keyPrefix: string;
  universeId?: string;
  active: boolean;
  lastUsedAt?: string;
  createdAt: string;
}

export interface StockerLedgerEntry {
  id: string;
  stockerId: string;
  orderId?: string;
  entryType: StockerLedgerEntryType;
  amount: number;
  balanceAfter: number;
  targetRobloxUsername?: string;
  note: string;
  createdAt: string;
}

export interface PromoCode {
  id: string;
  code: string;
  title: string;
  description: string;
  discountType: 'percent' | 'fixed';
  value: number;
  minSpend: number;
  active: boolean;
  expiresLabel: string;
}

export interface UserProfile {
  displayName: string;
  roleLabel: 'Pelanggan' | 'Admin Toko';
  memberSince: string;
  robloxUsername: string;
  robloxUserId: string;
  robloxDisplayName?: string;
  robloxAvatarUrl?: string;
  robloxVerified?: boolean;
  email: string;
  whatsapp: string;
  avatarTheme: 'cobalt' | 'obsidian' | 'emerald' | 'violet';
  notificationsEnabled: boolean;
  promoAlertsEnabled: boolean;
}

export interface StoreNotification {
  id: string;
  title: string;
  message: string;
  createdAt: string;
  read: boolean;
  orderId?: string;
}

export type UserRole = 'customer' | 'admin';

export type AuthMode = 'login' | 'register' | 'reset';

export type AuthProviderMode = 'supabase';

export interface AuthUser {
  id: string;
  email: string;
  displayName: string;
  role: UserRole;
  whatsapp?: string;
  robloxUsername?: string;
  avatarUrl?: string;
  provider: 'email' | 'google';
  memberSince: string;
}

export type ActiveScreen =
  | 'home'
  | 'products'
  | 'product-detail'
  | 'checkout'
  | 'upload-proof'
  | 'orders'
  | 'order-detail'
  | 'track'
  | 'account'
  | 'admin'
  | 'auth';

export interface CheckoutDraft {
  product: RobuxProduct;
  quantity: number;
  robloxUsername: string;
  robloxUserId: string;
  robloxDisplayName?: string;
  robloxAvatarUrl?: string;
  robloxVerified?: boolean;
  deliveryMethod: DeliveryMethodId;
  gamepassId: string;
  gamepassUrl: string;
  gamepassName: string;
  gamepassVerifiedPrice?: number;
  paymentMethod: PaymentMethodId;
  promoCode: string;
}
