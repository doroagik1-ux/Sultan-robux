'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useAuth } from '../auth/context';
import { EMPTY_PROFILE } from './seed-data';
import { computeOrderStats, ORDER_BADGE_LABELS } from './logic';
import type {
  ActiveScreen,
  AuthMode,
  CheckoutDraft,
  DoitGatewayStatus,
  Order,
  OrderStatus,
  PaymentMethodConfig,
  PaymentProof,
  ProductCategory,
  PromoCode,
  RobuxProduct,
  StockerAccount,
  StockerBridgeKey,
  StockerLedgerEntry,
  StockerTransferJob,
  StoreNotification,
  UserProfile,
} from '../types';

interface StoreState {
  products: RobuxProduct[];
  orders: Order[];
  promos: PromoCode[];
  paymentMethods: PaymentMethodConfig[];
  doitGateway: DoitGatewayStatus;
  stockers: StockerAccount[];
  stockerLedger: StockerLedgerEntry[];
  stockerBridgeKeys: StockerBridgeKey[];
  stockerTransferJobs: StockerTransferJob[];
  stockerCryptoConfigured: boolean;
  profile: UserProfile;
  notifications: StoreNotification[];
}

export interface ConnectStockerPayload {
  label: string;
  robloxUsername: string;
  robloxUserId: string;
  robloxDisplayName?: string;
  robloxAvatarUrl?: string;
  groupId?: string;
  groupName?: string;
  stockBalance: number;
  dailyLimit?: number;
  monthlyLimit?: number;
  lowStockThreshold?: number;
  autoAssignEnabled?: boolean;
  robloxPlusActive?: boolean;
  isPrimary?: boolean;
  notes?: string;
  robloxCookie?: string;
}

interface ToastMessage {
  id: number;
  text: string;
  tone: 'info' | 'success' | 'error';
}

export interface SubmitProofPayload {
  proof: PaymentProof;
  file?: File | null;
}

interface StoreContextValue {
  products: RobuxProduct[];
  orders: Order[];
  promos: PromoCode[];
  paymentMethods: PaymentMethodConfig[];
  doitGateway: DoitGatewayStatus;
  stockers: StockerAccount[];
  stockerLedger: StockerLedgerEntry[];
  stockerBridgeKeys: StockerBridgeKey[];
  stockerTransferJobs: StockerTransferJob[];
  stockerCryptoConfigured: boolean;
  profile: UserProfile;
  notifications: StoreNotification[];
  stats: ReturnType<typeof computeOrderStats>;
  unreadCount: number;
  hydrated: boolean;
  syncing: boolean;
  dataSource: 'supabase';

  screen: ActiveScreen;
  productCategory: ProductCategory;
  setProductCategory: (cat: ProductCategory) => void;
  selectedProduct: RobuxProduct | null;
  checkoutDraft: CheckoutDraft | null;
  activeOrderId: string | null;
  activeOrder: Order | null;
  trackQuery: string;
  setTrackQuery: (q: string) => void;
  authMode: AuthMode;
  setAuthMode: (mode: AuthMode) => void;
  authReturnScreen: ActiveScreen;

  promoModalOpen: boolean;
  setPromoModalOpen: (open: boolean) => void;
  notifModalOpen: boolean;
  setNotifModalOpen: (open: boolean) => void;
  helpModalOrderId: string | null;
  openHelpModal: (orderId?: string) => void;
  closeHelpModal: () => void;

  goHome: () => void;
  goProducts: (category?: ProductCategory) => void;
  openProductDetail: (product: RobuxProduct) => void;
  startCheckout: (product: RobuxProduct, quantity?: number) => void;
  updateCheckoutDraft: (patch: Partial<CheckoutDraft>) => void;
  openUploadProof: (orderId: string) => void;
  openOrderDetail: (orderId: string) => void;
  goOrders: () => void;
  goTrack: (query?: string) => void;
  goAccount: () => void;
  goAdmin: () => void;
  goAuth: (mode?: AuthMode, returnTo?: ActiveScreen) => void;
  completeAuthRedirect: () => void;
  goBack: () => void;

  refreshStore: (silent?: boolean) => Promise<void>;
  createOrderFromDraft: () => Promise<{
    ok: boolean;
    orderId?: string;
    error?: string;
  }>;
  submitPaymentProof: (
    orderId: string,
    payload: SubmitProofPayload
  ) => Promise<{ ok: boolean; error?: string }>;
  syncOrderPaymentStatus: (
    orderId: string,
    silent?: boolean
  ) => Promise<{ ok: boolean; order?: Order; paid?: boolean; error?: string }>;
  retryOrderPayment: (
    orderId: string
  ) => Promise<{ ok: boolean; order?: Order; error?: string }>;
  updateOrderStatus: (
    orderId: string,
    nextStatus: OrderStatus
  ) => Promise<void>;
  deleteOrder: (orderId: string) => Promise<void>;

  addProduct: (product: Omit<RobuxProduct, 'id'>) => Promise<void>;
  updateProduct: (id: string, patch: Partial<RobuxProduct>) => Promise<void>;
  deleteProduct: (id: string) => Promise<void>;
  addPromo: (promo: Omit<PromoCode, 'id'>) => Promise<void>;
  togglePromoActive: (id: string) => Promise<void>;
  deletePromo: (id: string) => Promise<void>;
  addPaymentMethod: (
    method: Omit<PaymentMethodConfig, 'id'> & { id?: string }
  ) => Promise<boolean>;
  updatePaymentMethod: (
    id: string,
    patch: Partial<PaymentMethodConfig>
  ) => Promise<boolean>;
  deletePaymentMethod: (id: string) => Promise<void>;
  connectStocker: (payload: ConnectStockerPayload) => Promise<boolean>;
  updateStocker: (
    id: string,
    patch: {
      label?: string;
      groupId?: string | null;
      groupName?: string | null;
      dailyLimit?: number;
      monthlyLimit?: number;
      lowStockThreshold?: number;
      autoAssignEnabled?: boolean;
      robloxPlusActive?: boolean;
      isPrimary?: boolean;
      active?: boolean;
      notes?: string;
    }
  ) => Promise<boolean>;
  adjustStockerStock: (
    id: string,
    delta: number,
    note?: string
  ) => Promise<boolean>;
  saveStockerCookie: (id: string, cookie: string) => Promise<boolean>;
  deleteStockerCookie: (id: string) => Promise<boolean>;
  runStockerJobAction: (
    jobId: string,
    action: 'confirm_manual' | 'abandon' | 'retry',
    note?: string
  ) => Promise<boolean>;
  deleteStocker: (id: string) => Promise<void>;
  createStockerBridgeKey: (
    label: string,
    universeId?: string
  ) => Promise<{ ok: boolean; plaintextKey?: string }>;
  toggleStockerBridgeKey: (id: string, active: boolean) => Promise<void>;
  deleteStockerBridgeKey: (id: string) => Promise<void>;
  assignOrderToStocker: (
    orderId: string,
    stockerId: string
  ) => Promise<boolean>;
  reassignOrderStocker: (
    orderId: string,
    stockerId: string
  ) => Promise<boolean>;
  completeStockerTransfer: (
    orderId: string,
    stockerId: string,
    note?: string
  ) => Promise<boolean>;
  updateProfile: (patch: Partial<UserProfile>) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  markNotificationRead: (id: string) => Promise<void>;

  toast: ToastMessage | null;
  showToast: (text: string, tone?: 'info' | 'success' | 'error') => void;
  dismissToast: () => void;
}

const StoreContext = createContext<StoreContextValue | null>(null);

export function StoreProvider({
  children,
  initialScreen = 'home',
  initialTrackQuery = '',
  initialAuthMode = 'login',
  initialProducts = [],
  initialSelectedProductId,
}: {
  children: React.ReactNode;
  initialScreen?: ActiveScreen;
  initialTrackQuery?: string;
  initialAuthMode?: AuthMode;
  initialProducts?: RobuxProduct[];
  initialSelectedProductId?: string;
}) {
  const { user, isAdmin, loading: authLoading } = useAuth();
  const userId = user?.id ?? null;
  const userRef = useRef(user);
  useEffect(() => {
    userRef.current = user;
  }, [user]);

  const [state, setState] = useState<StoreState>({
    products: initialProducts,
    orders: [],
    promos: [],
    paymentMethods: [],
    doitGateway: {
      configured: false,
      mode: 'unconfigured',
      webhookSecretConfigured: false,
    },
    stockers: [],
    stockerLedger: [],
    stockerBridgeKeys: [],
    stockerTransferJobs: [],
    stockerCryptoConfigured: false,
    profile: EMPTY_PROFILE,
    notifications: [],
  });
  const [hydrated, setHydrated] = useState(initialProducts.length > 0);
  const [syncing, setSyncing] = useState(false);

  const [screen, setScreen] = useState<ActiveScreen>(initialScreen);
  const [, setHistory] = useState<ActiveScreen[]>([initialScreen]);
  const [trackQuery, setTrackQuery] = useState<string>(initialTrackQuery);
  const [authMode, setAuthMode] = useState<AuthMode>(initialAuthMode);
  const [authReturnScreen, setAuthReturnScreen] =
    useState<ActiveScreen>('account');
  const [productCategory, setProductCategory] =
    useState<ProductCategory>('semua');
  const [selectedProduct, setSelectedProduct] = useState<RobuxProduct | null>(
    () =>
      initialSelectedProductId
        ? initialProducts.find((p) => p.id === initialSelectedProductId) ?? null
        : null
  );
  const [checkoutDraft, setCheckoutDraft] = useState<CheckoutDraft | null>(
    null
  );
  const [activeOrderId, setActiveOrderId] = useState<string | null>(null);

  const [promoModalOpen, setPromoModalOpen] = useState(false);
  const [notifModalOpen, setNotifModalOpen] = useState(false);
  const [helpModalOrderId, setHelpModalOrderId] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const showToast = useCallback(
    (text: string, tone: 'info' | 'success' | 'error' = 'info') => {
      const id = Date.now();
      setToast({ id, text, tone });
    },
    []
  );

  const dismissToast = useCallback(() => {
    setToast(null);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => {
      setToast((prev) => (prev?.id === toast.id ? null : prev));
    }, 3200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const refreshStore = useCallback(async (silent = false) => {
    if (!silent) {
      setSyncing(true);
    }
    try {
      const res = await fetch('/api/store/bootstrap', { cache: 'no-store' });
      if (!res.ok) return;
      const data = (await res.json()) as {
        ok: boolean;
        products?: RobuxProduct[];
        promos?: PromoCode[];
        paymentMethods?: PaymentMethodConfig[];
        doitGateway?: DoitGatewayStatus;
        stockers?: StockerAccount[];
        stockerLedger?: StockerLedgerEntry[];
        stockerBridgeKeys?: StockerBridgeKey[];
        stockerTransferJobs?: StockerTransferJob[];
        stockerCryptoConfigured?: boolean;
        profile?: UserProfile | null;
        orders?: Order[];
        notifications?: StoreNotification[];
      };

      if (!data.ok) return;

      const currentUser = userRef.current;
      setState((prev) => ({
        products: Array.isArray(data.products) ? data.products : prev.products,
        promos: Array.isArray(data.promos) ? data.promos : prev.promos,
        paymentMethods: Array.isArray(data.paymentMethods)
          ? data.paymentMethods
          : prev.paymentMethods,
        doitGateway: data.doitGateway ?? prev.doitGateway,
        stockers: Array.isArray(data.stockers) ? data.stockers : [],
        stockerLedger: Array.isArray(data.stockerLedger)
          ? data.stockerLedger
          : [],
        stockerBridgeKeys: Array.isArray(data.stockerBridgeKeys)
          ? data.stockerBridgeKeys
          : [],
        stockerTransferJobs: Array.isArray(data.stockerTransferJobs)
          ? data.stockerTransferJobs
          : [],
        stockerCryptoConfigured: Boolean(data.stockerCryptoConfigured),
        orders: Array.isArray(data.orders) ? data.orders : [],
        notifications: Array.isArray(data.notifications)
          ? data.notifications
          : [],
        profile: data.profile
          ? data.profile
          : currentUser
            ? {
                ...EMPTY_PROFILE,
                displayName: currentUser.displayName,
                email: currentUser.email,
                roleLabel: isAdmin ? 'Admin Toko' : 'Pelanggan',
                memberSince: currentUser.memberSince,
                robloxUsername: currentUser.robloxUsername || '',
                whatsapp: currentUser.whatsapp || '',
              }
            : EMPTY_PROFILE,
      }));
    } catch {
      // Preserve last known state on transient network failure
    } finally {
      if (!silent) {
        setSyncing(false);
      }
      setHydrated(true);
    }
  }, [isAdmin]);

  useEffect(() => {
    if (authLoading) return;
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) {
        void refreshStore();
      }
    });
    return () => {
      cancelled = true;
    };
  }, [authLoading, refreshStore, userId]);

  const navigate = useCallback((next: ActiveScreen, resetStack = false) => {
    setScreen(next);
    setHistory((prev) => (resetStack ? [next] : [...prev.slice(-12), next]));
    if (typeof window !== 'undefined') {
      const specialPaths = ['/lacak', '/login', '/register', '/admin', '/produk'];
      const isProductDetailPath = window.location.pathname.startsWith('/produk/');
      if (next === 'products') {
        window.history.replaceState(null, '', '/produk');
      } else if (
        next !== 'track' &&
        next !== 'auth' &&
        next !== 'admin' &&
        next !== 'product-detail' &&
        (specialPaths.includes(window.location.pathname) || isProductDetailPath)
      ) {
        window.history.replaceState(null, '', '/');
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  const goHome = useCallback(() => navigate('home', true), [navigate]);

  const goProducts = useCallback(
    (category?: ProductCategory) => {
      if (category) setProductCategory(category);
      navigate('products', true);
    },
    [navigate]
  );

  const openProductDetail = useCallback(
    (product: RobuxProduct) => {
      setSelectedProduct(product);
      navigate('product-detail');
      if (typeof window !== 'undefined' && !product.id.startsWith('rbx-custom')) {
        window.history.replaceState(
          null,
          '',
          `/produk/${encodeURIComponent(product.id)}`
        );
      }
    },
    [navigate]
  );

  const startCheckout = useCallback(
    (product: RobuxProduct, quantity = 1) => {
      setSelectedProduct(product);
      const defaultPaymentId =
        state.paymentMethods.find((m) => m.active)?.id ??
        state.paymentMethods[0]?.id ??
        'qris';
      setCheckoutDraft({
        product,
        quantity: Math.max(1, Math.min(20, quantity)),
        robloxUsername: state.profile.robloxUsername,
        robloxUserId: state.profile.robloxUserId,
        robloxDisplayName: state.profile.robloxDisplayName,
        robloxAvatarUrl: state.profile.robloxAvatarUrl,
        robloxVerified: state.profile.robloxVerified,
        deliveryMethod: 'transfer',
        gamepassId: '',
        gamepassUrl: '',
        gamepassName: '',
        paymentMethod: defaultPaymentId,
        promoCode: '',
      });
      navigate('checkout');
    },
    [
      navigate,
      state.paymentMethods,
      state.profile.robloxAvatarUrl,
      state.profile.robloxDisplayName,
      state.profile.robloxUserId,
      state.profile.robloxUsername,
      state.profile.robloxVerified,
    ]
  );

  const updateCheckoutDraft = useCallback((patch: Partial<CheckoutDraft>) => {
    setCheckoutDraft((prev) => (prev ? { ...prev, ...patch } : prev));
  }, []);

  const openUploadProof = useCallback(
    (orderId: string) => {
      setActiveOrderId(orderId);
      navigate('upload-proof');
    },
    [navigate]
  );

  const openOrderDetail = useCallback(
    (orderId: string) => {
      setActiveOrderId(orderId);
      navigate('order-detail');
    },
    [navigate]
  );

  const goOrders = useCallback(() => navigate('orders', true), [navigate]);

  const goTrack = useCallback(
    (query?: string) => {
      if (typeof query === 'string') {
        setTrackQuery(query);
      }
      navigate('track', true);
      if (typeof window !== 'undefined') {
        const cleanParam = (query ?? '').trim().replace(/^#/, '');
        const nextUrl = cleanParam
          ? `/lacak?q=${encodeURIComponent(cleanParam)}`
          : '/lacak';
        window.history.replaceState(null, '', nextUrl);
      }
    },
    [navigate]
  );

  const goAccount = useCallback(() => navigate('account', true), [navigate]);

  const goAdmin = useCallback(() => {
    navigate('admin');
    if (typeof window !== 'undefined') {
      window.history.replaceState(null, '', '/admin');
    }
  }, [navigate]);

  const goAuth = useCallback(
    (mode: AuthMode = 'login', returnTo: ActiveScreen = 'account') => {
      setAuthMode(mode);
      setAuthReturnScreen(returnTo === 'auth' ? 'account' : returnTo);
      navigate('auth');
      if (typeof window !== 'undefined') {
        window.history.replaceState(
          null,
          '',
          mode === 'register' ? '/register' : '/login'
        );
      }
    },
    [navigate]
  );

  const completeAuthRedirect = useCallback(() => {
    const dest = authReturnScreen === 'auth' ? 'account' : authReturnScreen;
    navigate(dest, true);
    if (typeof window !== 'undefined') {
      window.history.replaceState(null, '', dest === 'admin' ? '/admin' : '/');
    }
  }, [authReturnScreen, navigate]);

  const goBack = useCallback(() => {
    setHistory((prev) => {
      if (prev.length <= 1) {
        setScreen('home');
        return ['home'];
      }
      const nextStack = prev.slice(0, -1);
      setScreen(nextStack[nextStack.length - 1]);
      return nextStack;
    });
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  const createOrderFromDraft = useCallback(async () => {
    if (!checkoutDraft) {
      return { ok: false, error: 'Data pesanan tidak ditemukan.' };
    }

    const activePayments = state.paymentMethods.filter((m) => m.active);
    const resolvedPaymentMethod =
      activePayments.find((m) => m.id === checkoutDraft.paymentMethod)?.id ??
      activePayments[0]?.id ??
      checkoutDraft.paymentMethod;

    try {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productId: checkoutDraft.product.id,
          robuxAmount: checkoutDraft.product.robuxAmount,
          quantity: checkoutDraft.quantity,
          robloxUsername: checkoutDraft.robloxUsername,
          robloxUserId: checkoutDraft.robloxUserId,
          robloxDisplayName: checkoutDraft.robloxDisplayName,
          robloxAvatarUrl: checkoutDraft.robloxAvatarUrl,
          paymentMethod: resolvedPaymentMethod,
          promoCode: checkoutDraft.promoCode,
        }),
      });
      const data = (await res.json()) as {
        ok: boolean;
        order?: Order;
        notification?: StoreNotification | null;
        error?: string;
      };

      if (!res.ok || !data.ok || !data.order) {
        const errMsg = data.error ?? 'Gagal membuat pesanan ke server.';
        showToast(errMsg, 'error');
        return { ok: false, error: errMsg };
      }

      const created = data.order;
      setState((prev) => ({
        ...prev,
        orders: [created, ...prev.orders.filter((o) => o.id !== created.id)],
        notifications: data.notification
          ? [data.notification, ...prev.notifications]
          : prev.notifications,
      }));

      setActiveOrderId(created.id);
      navigate('upload-proof');
      showToast(`Pesanan ${created.id} berhasil dibuat!`, 'success');
      return { ok: true, orderId: created.id };
    } catch {
      const errMsg = 'Koneksi terputus saat membuat pesanan.';
      showToast(errMsg, 'error');
      return { ok: false, error: errMsg };
    }
  }, [checkoutDraft, navigate, showToast, state.paymentMethods]);

  const submitPaymentProof = useCallback(
    async (orderId: string, { proof, file }: SubmitProofPayload) => {
      if (!file) {
        const msg = 'Foto bukti transfer wajib diunggah.';
        showToast(msg, 'error');
        return { ok: false, error: msg };
      }

      try {
        const formData = new FormData();
        formData.append('file', file);
        formData.append('bankName', proof.bankName);
        formData.append('refNumber', proof.refNumber);
        formData.append('note', proof.note);
        formData.append('cropped', String(Boolean(proof.cropped)));

        const res = await fetch(
          `/api/orders/${encodeURIComponent(orderId)}/proof`,
          {
            method: 'POST',
            body: formData,
          }
        );
        const data = (await res.json()) as {
          ok: boolean;
          order?: Order;
          notification?: StoreNotification | null;
          error?: string;
        };

        if (!res.ok || !data.ok || !data.order) {
          const msg = data.error ?? 'Gagal mengunggah bukti pembayaran.';
          showToast(msg, 'error');
          return { ok: false, error: msg };
        }

        const updated = data.order;
        setState((prev) => ({
          ...prev,
          orders: prev.orders.map((o) => (o.id === orderId ? updated : o)),
          notifications: data.notification
            ? [data.notification, ...prev.notifications]
            : prev.notifications,
        }));
        setActiveOrderId(orderId);
        navigate('order-detail');
        showToast('Bukti transfer berhasil dikirim!', 'success');
        return { ok: true };
      } catch {
        const msg = 'Koneksi terputus saat mengunggah bukti pembayaran.';
        showToast(msg, 'error');
        return { ok: false, error: msg };
      }
    },
    [navigate, showToast]
  );

  const syncOrderPaymentStatus = useCallback(
    async (
      orderId: string,
      silent = false
    ): Promise<{ ok: boolean; order?: Order; paid?: boolean; error?: string }> => {
      try {
        const res = await fetch(
          `/api/orders/${encodeURIComponent(orderId)}/payment-status`,
          { cache: 'no-store' }
        );
        const data = (await res.json()) as {
          ok: boolean;
          order?: Order;
          paid?: boolean;
          error?: string;
        };
        if (!res.ok || !data.ok || !data.order) {
          if (!silent) {
            showToast(
              data.error ?? 'Gagal memeriksa status pembayaran.',
              'error'
            );
          }
          return { ok: false, error: data.error };
        }
        const updated = data.order;
        setState((prev) => ({
          ...prev,
          orders: prev.orders.map((o) => (o.id === orderId ? updated : o)),
        }));
        if (data.paid) {
          setActiveOrderId(orderId);
          navigate('order-detail');
          showToast(
            'Pembayaran lunas! Pesananmu langsung diproses.',
            'success'
          );
        } else if (!silent) {
          showToast(
            updated.gatewayStatus === 'expired'
              ? 'Batas waktu pembayaran berakhir. Kamu bisa membuat instruksi pembayaran baru.'
              : 'Pembayaran belum diterima. Selesaikan pembayaran lalu cek kembali.',
            'info'
          );
        }
        return { ok: true, order: updated, paid: Boolean(data.paid) };
      } catch {
        if (!silent) {
          showToast('Koneksi terputus saat mengecek status pembayaran.', 'error');
        }
        return { ok: false, error: 'Koneksi terputus.' };
      }
    },
    [navigate, showToast]
  );

  const retryOrderPayment = useCallback(
    async (
      orderId: string
    ): Promise<{ ok: boolean; order?: Order; error?: string }> => {
      try {
        const res = await fetch(
          `/api/orders/${encodeURIComponent(orderId)}/payment-status`,
          { method: 'POST' }
        );
        const data = (await res.json()) as {
          ok: boolean;
          order?: Order;
          error?: string;
        };
        if (!res.ok || !data.ok || !data.order) {
          showToast(
            data.error ?? 'Gagal membuat ulang instruksi pembayaran.',
            'error'
          );
          return { ok: false, error: data.error };
        }
        const updated = data.order;
        setState((prev) => ({
          ...prev,
          orders: prev.orders.map((o) => (o.id === orderId ? updated : o)),
        }));
        showToast('QRIS / Virtual Account baru berhasil dibuat!', 'success');
        return { ok: true, order: updated };
      } catch {
        showToast('Koneksi terputus saat membuat ulang pembayaran.', 'error');
        return { ok: false, error: 'Koneksi terputus.' };
      }
    },
    [showToast]
  );

  const updateOrderStatus = useCallback(
    async (orderId: string, nextStatus: OrderStatus) => {
      try {
        const res = await fetch(`/api/orders/${encodeURIComponent(orderId)}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: nextStatus }),
        });
        const data = (await res.json()) as {
          ok: boolean;
          order?: Order;
          error?: string;
        };
        if (!res.ok || !data.ok || !data.order) {
          showToast(data.error ?? 'Gagal memperbarui status pesanan.', 'error');
          return;
        }
        const updated = data.order;
        setState((prev) => ({
          ...prev,
          orders: prev.orders.map((o) => (o.id === orderId ? updated : o)),
        }));
        showToast(
          `Status ${orderId} diperbarui: ${ORDER_BADGE_LABELS[nextStatus]}`,
          'success'
        );
      } catch {
        showToast('Gagal menghubungi server saat update pesanan.', 'error');
      }
    },
    [showToast]
  );

  const deleteOrder = useCallback(
    async (orderId: string) => {
      try {
        const res = await fetch(`/api/orders/${encodeURIComponent(orderId)}`, {
          method: 'DELETE',
        });
        if (!res.ok) {
          showToast('Gagal menghapus pesanan.', 'error');
          return;
        }
        setState((prev) => ({
          ...prev,
          orders: prev.orders.filter((o) => o.id !== orderId),
        }));
        showToast(`Pesanan ${orderId} dihapus.`, 'info');
      } catch {
        showToast('Koneksi terputus saat menghapus pesanan.', 'error');
      }
    },
    [showToast]
  );

  const addProduct = useCallback(
    async (product: Omit<RobuxProduct, 'id'>) => {
      try {
        const res = await fetch('/api/admin/products', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(product),
        });
        const data = (await res.json()) as {
          ok: boolean;
          product?: RobuxProduct;
          error?: string;
        };
        if (!res.ok || !data.ok || !data.product) {
          showToast(data.error ?? 'Gagal menambah produk.', 'error');
          return;
        }
        const created = data.product;
        setState((prev) => ({
          ...prev,
          products: [...prev.products, created],
        }));
        showToast(`Paket ${created.name} berhasil ditambahkan!`, 'success');
      } catch {
        showToast('Koneksi terputus saat menambah produk.', 'error');
      }
    },
    [showToast]
  );

  const updateProduct = useCallback(
    async (id: string, patch: Partial<RobuxProduct>) => {
      try {
        const res = await fetch(
          `/api/admin/products/${encodeURIComponent(id)}`,
          {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(patch),
          }
        );
        const data = (await res.json()) as {
          ok: boolean;
          product?: RobuxProduct;
          error?: string;
        };
        if (!res.ok || !data.ok || !data.product) {
          showToast(data.error ?? 'Gagal memperbarui produk.', 'error');
          return;
        }
        const updated = data.product;
        setState((prev) => ({
          ...prev,
          products: prev.products.map((p) => (p.id === id ? updated : p)),
        }));
        showToast('Perubahan produk berhasil disimpan.', 'success');
      } catch {
        showToast('Koneksi terputus saat memperbarui produk.', 'error');
      }
    },
    [showToast]
  );

  const deleteProduct = useCallback(
    async (id: string) => {
      try {
        const res = await fetch(
          `/api/admin/products/${encodeURIComponent(id)}`,
          { method: 'DELETE' }
        );
        if (!res.ok) {
          showToast('Gagal menghapus produk.', 'error');
          return;
        }
        setState((prev) => ({
          ...prev,
          products: prev.products.filter((p) => p.id !== id),
        }));
        showToast('Produk dihapus dari katalog.', 'info');
      } catch {
        showToast('Koneksi terputus saat menghapus produk.', 'error');
      }
    },
    [showToast]
  );

  const addPromo = useCallback(
    async (promo: Omit<PromoCode, 'id'>) => {
      try {
        const res = await fetch('/api/admin/promos', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(promo),
        });
        const data = (await res.json()) as {
          ok: boolean;
          promo?: PromoCode;
          error?: string;
        };
        if (!res.ok || !data.ok || !data.promo) {
          showToast(data.error ?? 'Gagal menambah kode promo.', 'error');
          return;
        }
        const created = data.promo;
        setState((prev) => ({
          ...prev,
          promos: [created, ...prev.promos],
        }));
        showToast(`Kode promo ${created.code} berhasil dibuat!`, 'success');
      } catch {
        showToast('Koneksi terputus saat menambah kode promo.', 'error');
      }
    },
    [showToast]
  );

  const togglePromoActive = useCallback(
    async (id: string) => {
      const target = state.promos.find((p) => p.id === id);
      const nextActive = target ? !target.active : true;
      try {
        const res = await fetch(`/api/admin/promos/${encodeURIComponent(id)}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ active: nextActive }),
        });
        if (!res.ok) {
          showToast('Gagal mengubah status promo.', 'error');
          return;
        }
        setState((prev) => ({
          ...prev,
          promos: prev.promos.map((p) =>
            p.id === id ? { ...p, active: nextActive } : p
          ),
        }));
      } catch {
        showToast('Koneksi terputus saat mengubah status promo.', 'error');
      }
    },
    [showToast, state.promos]
  );

  const deletePromo = useCallback(
    async (id: string) => {
      try {
        const res = await fetch(`/api/admin/promos/${encodeURIComponent(id)}`, {
          method: 'DELETE',
        });
        if (!res.ok) {
          showToast('Gagal menghapus promo.', 'error');
          return;
        }
        setState((prev) => ({
          ...prev,
          promos: prev.promos.filter((p) => p.id !== id),
        }));
        showToast('Kode promo dihapus.', 'info');
      } catch {
        showToast('Koneksi terputus saat menghapus promo.', 'error');
      }
    },
    [showToast]
  );

  const addPaymentMethod = useCallback(
    async (
      method: Omit<PaymentMethodConfig, 'id'> & { id?: string }
    ): Promise<boolean> => {
      try {
        const res = await fetch('/api/admin/payment-methods', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(method),
        });
        const data = (await res.json()) as {
          ok: boolean;
          paymentMethod?: PaymentMethodConfig;
          error?: string;
        };
        if (!res.ok || !data.ok || !data.paymentMethod) {
          showToast(
            data.error ?? 'Gagal menambah metode pembayaran.',
            'error'
          );
          return false;
        }
        const created = data.paymentMethod;
        setState((prev) => ({
          ...prev,
          paymentMethods: prev.paymentMethods.some((m) => m.id === created.id)
            ? prev.paymentMethods.map((m) => (m.id === created.id ? created : m))
            : [...prev.paymentMethods, created],
        }));
        showToast(
          `${created.shortName} berhasil ditambahkan ke metode pembayaran!`,
          'success'
        );
        return true;
      } catch {
        showToast('Koneksi terputus saat menambah pembayaran.', 'error');
        return false;
      }
    },
    [showToast]
  );

  const updatePaymentMethod = useCallback(
    async (
      id: string,
      patch: Partial<PaymentMethodConfig>
    ): Promise<boolean> => {
      try {
        const res = await fetch(
          `/api/admin/payment-methods/${encodeURIComponent(id)}`,
          {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(patch),
          }
        );
        const data = (await res.json()) as {
          ok: boolean;
          paymentMethod?: PaymentMethodConfig;
          error?: string;
        };
        if (!res.ok || !data.ok || !data.paymentMethod) {
          showToast(
            data.error ?? 'Gagal menyimpan pengaturan pembayaran.',
            'error'
          );
          return false;
        }
        const updated = data.paymentMethod;
        setState((prev) => ({
          ...prev,
          paymentMethods: prev.paymentMethods.map((m) =>
            m.id === id ? updated : m
          ),
        }));
        showToast('Pengaturan pembayaran berhasil disimpan.', 'success');
        return true;
      } catch {
        showToast('Koneksi terputus saat menyimpan pembayaran.', 'error');
        return false;
      }
    },
    [showToast]
  );

  const deletePaymentMethod = useCallback(
    async (id: string) => {
      try {
        const res = await fetch(
          `/api/admin/payment-methods/${encodeURIComponent(id)}`,
          { method: 'DELETE' }
        );
        const data = (await res.json().catch(() => ({}))) as {
          error?: string;
        };
        if (!res.ok) {
          showToast(
            data.error ?? 'Gagal menghapus metode pembayaran.',
            'error'
          );
          return;
        }
        setState((prev) => ({
          ...prev,
          paymentMethods: prev.paymentMethods.filter((m) => m.id !== id),
        }));
        showToast('Metode pembayaran dihapus.', 'info');
      } catch {
        showToast('Koneksi terputus saat menghapus metode pembayaran.', 'error');
      }
    },
    [showToast]
  );

  const connectStocker = useCallback(
    async (payload: ConnectStockerPayload): Promise<boolean> => {
      try {
        const res = await fetch('/api/admin/stockers', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const data = (await res.json()) as {
          ok: boolean;
          stocker?: StockerAccount;
          ledgerEntry?: StockerLedgerEntry | null;
          error?: string;
        };
        if (!res.ok || !data.ok || !data.stocker) {
          showToast(data.error ?? 'Gagal menghubungkan akun stocker.', 'error');
          return false;
        }
        const created = data.stocker;
        setState((prev) => ({
          ...prev,
          stockers: [
            created,
            ...prev.stockers.map((s) =>
              created.isPrimary ? { ...s, isPrimary: false } : s
            ),
          ],
          stockerLedger: data.ledgerEntry
            ? [data.ledgerEntry, ...prev.stockerLedger]
            : prev.stockerLedger,
        }));
        showToast(
          `Akun Stocker @${created.robloxUsername} berhasil terhubung!`,
          'success'
        );
        return true;
      } catch {
        showToast('Koneksi terputus saat menghubungkan akun stocker.', 'error');
        return false;
      }
    },
    [showToast]
  );

  const updateStocker = useCallback(
    async (
      id: string,
      patch: {
        label?: string;
        groupId?: string | null;
        groupName?: string | null;
        dailyLimit?: number;
        monthlyLimit?: number;
        lowStockThreshold?: number;
        autoAssignEnabled?: boolean;
        robloxPlusActive?: boolean;
        isPrimary?: boolean;
        active?: boolean;
        notes?: string;
      }
    ): Promise<boolean> => {
      try {
        const res = await fetch(
          `/api/admin/stockers/${encodeURIComponent(id)}`,
          {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(patch),
          }
        );
        const data = (await res.json()) as {
          ok: boolean;
          stocker?: StockerAccount;
          error?: string;
        };
        if (!res.ok || !data.ok || !data.stocker) {
          showToast(data.error ?? 'Gagal memperbarui akun stocker.', 'error');
          return false;
        }
        const updated = data.stocker;
        setState((prev) => ({
          ...prev,
          stockers: prev.stockers.map((s) => {
            if (s.id === id) return updated;
            return updated.isPrimary ? { ...s, isPrimary: false } : s;
          }),
        }));
        showToast('Pengaturan akun stocker berhasil disimpan.', 'success');
        return true;
      } catch {
        showToast('Koneksi terputus saat memperbarui stocker.', 'error');
        return false;
      }
    },
    [showToast]
  );

  const adjustStockerStock = useCallback(
    async (id: string, delta: number, note?: string): Promise<boolean> => {
      try {
        const res = await fetch(
          `/api/admin/stockers/${encodeURIComponent(id)}`,
          {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ stockDelta: delta, stockNote: note }),
          }
        );
        const data = (await res.json()) as {
          ok: boolean;
          stocker?: StockerAccount;
          ledgerEntry?: StockerLedgerEntry | null;
          error?: string;
        };
        if (!res.ok || !data.ok || !data.stocker) {
          showToast(data.error ?? 'Gagal memperbarui saldo stok.', 'error');
          return false;
        }
        const updated = data.stocker;
        setState((prev) => ({
          ...prev,
          stockers: prev.stockers.map((s) => (s.id === id ? updated : s)),
          stockerLedger: data.ledgerEntry
            ? [data.ledgerEntry, ...prev.stockerLedger]
            : prev.stockerLedger,
        }));
        showToast(
          delta > 0
            ? `Stok @${updated.robloxUsername} ditambah +${delta.toLocaleString('id-ID')} R$!`
            : `Saldo stok @${updated.robloxUsername} diperbarui.`,
          'success'
        );
        return true;
      } catch {
        showToast('Koneksi terputus saat update saldo stok.', 'error');
        return false;
      }
    },
    [showToast]
  );

  const saveStockerCookie = useCallback(
    async (id: string, cookie: string): Promise<boolean> => {
      try {
        const res = await fetch(
          `/api/admin/stockers/${encodeURIComponent(id)}/cookie`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ cookie }),
          }
        );
        const data = (await res.json()) as {
          ok: boolean;
          stocker?: StockerAccount;
          error?: string;
        };
        if (!res.ok || !data.ok || !data.stocker) {
          showToast(
            data.error ?? 'Gagal menyimpan cookie sesi Stocker.',
            'error'
          );
          return false;
        }
        const updated = data.stocker;
        setState((prev) => ({
          ...prev,
          stockers: prev.stockers.map((s) => (s.id === id ? updated : s)),
        }));
        showToast(
          `Cookie @${updated.robloxUsername} disimpan terenkripsi! Worker lokal akan memvalidasi otomatis.`,
          'success'
        );
        return true;
      } catch {
        showToast('Koneksi terputus saat menyimpan cookie Stocker.', 'error');
        return false;
      }
    },
    [showToast]
  );

  const deleteStockerCookie = useCallback(
    async (id: string): Promise<boolean> => {
      try {
        const res = await fetch(
          `/api/admin/stockers/${encodeURIComponent(id)}/cookie`,
          { method: 'DELETE' }
        );
        const data = (await res.json()) as {
          ok: boolean;
          stocker?: StockerAccount;
          error?: string;
        };
        if (!res.ok || !data.ok || !data.stocker) {
          showToast(data.error ?? 'Gagal menghapus cookie Stocker.', 'error');
          return false;
        }
        const updated = data.stocker;
        setState((prev) => ({
          ...prev,
          stockers: prev.stockers.map((s) => (s.id === id ? updated : s)),
        }));
        showToast(
          `Cookie @${updated.robloxUsername} dihapus dari vault server.`,
          'info'
        );
        return true;
      } catch {
        showToast('Koneksi terputus saat menghapus cookie Stocker.', 'error');
        return false;
      }
    },
    [showToast]
  );

  const runStockerJobAction = useCallback(
    async (
      jobId: string,
      action: 'confirm_manual' | 'abandon' | 'retry',
      note?: string
    ): Promise<boolean> => {
      try {
        const res = await fetch(
          `/api/admin/stockers/jobs/${encodeURIComponent(jobId)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action, note }),
          }
        );
        const data = (await res.json()) as {
          ok: boolean;
          job?: StockerTransferJob | null;
          order?: Order;
          stocker?: StockerAccount;
          ledgerEntry?: StockerLedgerEntry | null;
          error?: string;
        };
        if (!res.ok || !data.ok) {
          showToast(
            data.error ?? 'Gagal menjalankan aksi antrean transfer.',
            'error'
          );
          return false;
        }
        setState((prev) => {
          const nextJobs = data.job
            ? [
                data.job,
                ...prev.stockerTransferJobs.filter((j) => j.id !== data.job!.id),
              ]
            : prev.stockerTransferJobs;
          return {
            ...prev,
            stockerTransferJobs: nextJobs,
            orders: data.order
              ? prev.orders.map((o) => (o.id === data.order!.id ? data.order! : o))
              : prev.orders,
            stockers: data.stocker
              ? prev.stockers.map((s) =>
                  s.id === data.stocker!.id ? data.stocker! : s
                )
              : prev.stockers,
            stockerLedger: data.ledgerEntry
              ? [data.ledgerEntry, ...prev.stockerLedger]
              : prev.stockerLedger,
          };
        });
        showToast(
          action === 'confirm_manual'
            ? 'Transfer dikonfirmasi selesai & stok otomatis terpotong!'
            : action === 'abandon'
              ? 'Transfer ditandai batal. Kunci antrean dilepas, sekarang aman untuk kirim ulang.'
              : 'Transfer dimasukkan kembali ke antrean Worker!',
          'success'
        );
        return true;
      } catch {
        showToast('Koneksi terputus saat memproses aksi job transfer.', 'error');
        return false;
      }
    },
    [showToast]
  );

  const deleteStocker = useCallback(
    async (id: string) => {
      try {
        const res = await fetch(
          `/api/admin/stockers/${encodeURIComponent(id)}`,
          { method: 'DELETE' }
        );
        if (!res.ok) {
          showToast('Gagal memutuskan akun stocker.', 'error');
          return;
        }
        setState((prev) => ({
          ...prev,
          stockers: prev.stockers.filter((s) => s.id !== id),
          stockerLedger: prev.stockerLedger.filter((l) => l.stockerId !== id),
        }));
        showToast('Akun stocker diputuskan dari dashboard.', 'info');
      } catch {
        showToast('Koneksi terputus saat menghapus akun stocker.', 'error');
      }
    },
    [showToast]
  );

  const createStockerBridgeKey = useCallback(
    async (
      label: string,
      universeId?: string
    ): Promise<{ ok: boolean; plaintextKey?: string }> => {
      try {
        const res = await fetch('/api/admin/stocker-bridge', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ label, universeId }),
        });
        const data = (await res.json()) as {
          ok: boolean;
          bridgeKey?: StockerBridgeKey;
          plaintextKey?: string;
          error?: string;
        };
        if (!res.ok || !data.ok || !data.bridgeKey || !data.plaintextKey) {
          showToast(data.error ?? 'Gagal membuat Bridge API Key.', 'error');
          return { ok: false };
        }
        const created = data.bridgeKey;
        setState((prev) => ({
          ...prev,
          stockerBridgeKeys: [created, ...prev.stockerBridgeKeys],
        }));
        showToast(
          'Bridge API Key baru dibuat. Salin sekarang karena hanya tampil sekali.',
          'success'
        );
        return { ok: true, plaintextKey: data.plaintextKey };
      } catch {
        showToast('Koneksi terputus saat membuat Bridge API Key.', 'error');
        return { ok: false };
      }
    },
    [showToast]
  );

  const toggleStockerBridgeKey = useCallback(
    async (id: string, active: boolean) => {
      try {
        const res = await fetch(
          `/api/admin/stocker-bridge/${encodeURIComponent(id)}`,
          {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ active }),
          }
        );
        const data = (await res.json()) as {
          ok: boolean;
          bridgeKey?: StockerBridgeKey;
        };
        if (!res.ok || !data.ok || !data.bridgeKey) {
          showToast('Gagal mengubah status Bridge API Key.', 'error');
          return;
        }
        const updated = data.bridgeKey;
        setState((prev) => ({
          ...prev,
          stockerBridgeKeys: prev.stockerBridgeKeys.map((k) =>
            k.id === id ? updated : k
          ),
        }));
      } catch {
        showToast('Koneksi terputus saat mengubah Bridge API Key.', 'error');
      }
    },
    [showToast]
  );

  const deleteStockerBridgeKey = useCallback(
    async (id: string) => {
      try {
        const res = await fetch(
          `/api/admin/stocker-bridge/${encodeURIComponent(id)}`,
          { method: 'DELETE' }
        );
        if (!res.ok) {
          showToast('Gagal menghapus Bridge API Key.', 'error');
          return;
        }
        setState((prev) => ({
          ...prev,
          stockerBridgeKeys: prev.stockerBridgeKeys.filter((k) => k.id !== id),
        }));
        showToast('Bridge API Key dicabut & dihapus.', 'info');
      } catch {
        showToast('Koneksi terputus saat menghapus Bridge API Key.', 'error');
      }
    },
    [showToast]
  );

  const assignOrderToStocker = useCallback(
    async (orderId: string, stockerId: string): Promise<boolean> => {
      try {
        const res = await fetch('/api/admin/stockers/dispatch', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'assign', orderId, stockerId }),
        });
        const data = (await res.json()) as {
          ok: boolean;
          order?: Order;
          job?: StockerTransferJob | null;
          error?: string;
        };
        if (!res.ok || !data.ok || !data.order) {
          showToast(
            data.error ?? 'Gagal mengonfirmasi pembayaran ke stocker.',
            'error'
          );
          return false;
        }
        const updated = data.order;
        setState((prev) => ({
          ...prev,
          orders: prev.orders.map((o) => (o.id === orderId ? updated : o)),
          stockerTransferJobs: data.job
            ? [
                data.job,
                ...prev.stockerTransferJobs.filter((j) => j.id !== data.job!.id),
              ]
            : prev.stockerTransferJobs,
        }));
        showToast(
          `Pembayaran ${orderId} dikonfirmasi! Masuk antrean Worker @${updated.stockerUsername}.`,
          'success'
        );
        return true;
      } catch {
        showToast('Koneksi terputus saat menugaskan stocker.', 'error');
        return false;
      }
    },
    [showToast]
  );

  const reassignOrderStocker = useCallback(
    async (orderId: string, stockerId: string): Promise<boolean> => {
      try {
        const res = await fetch('/api/admin/stockers/dispatch', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'reassign', orderId, stockerId }),
        });
        const data = (await res.json()) as {
          ok: boolean;
          order?: Order;
          job?: StockerTransferJob | null;
          error?: string;
        };
        if (!res.ok || !data.ok || !data.order) {
          showToast(
            data.error ?? 'Gagal memindahkan pesanan ke stocker lain.',
            'error'
          );
          return false;
        }
        const updated = data.order;
        setState((prev) => ({
          ...prev,
          orders: prev.orders.map((o) => (o.id === orderId ? updated : o)),
          stockerTransferJobs: data.job
            ? [
                data.job,
                ...prev.stockerTransferJobs.filter((j) => j.id !== data.job!.id),
              ]
            : prev.stockerTransferJobs,
        }));
        showToast(
          `Pesanan ${orderId} dipindahkan ke Stocker @${updated.stockerUsername}!`,
          'success'
        );
        return true;
      } catch {
        showToast('Koneksi terputus saat memindahkan stocker.', 'error');
        return false;
      }
    },
    [showToast]
  );

  const completeStockerTransfer = useCallback(
    async (
      orderId: string,
      stockerId: string,
      note?: string
    ): Promise<boolean> => {
      try {
        const res = await fetch('/api/admin/stockers/dispatch', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'complete_transfer',
            orderId,
            stockerId,
            note,
          }),
        });
        const data = (await res.json()) as {
          ok: boolean;
          order?: Order;
          stocker?: StockerAccount;
          ledgerEntry?: StockerLedgerEntry | null;
          error?: string;
        };
        if (!res.ok || !data.ok || !data.order) {
          showToast(
            data.error ?? 'Gagal menyelesaikan transfer Robux.',
            'error'
          );
          return false;
        }
        const updatedOrder = data.order;
        const updatedStocker = data.stocker;
        setState((prev) => ({
          ...prev,
          orders: prev.orders.map((o) => (o.id === orderId ? updatedOrder : o)),
          stockers: updatedStocker
            ? prev.stockers.map((s) =>
                s.id === updatedStocker.id ? updatedStocker : s
              )
            : prev.stockers,
          stockerLedger: data.ledgerEntry
            ? [data.ledgerEntry, ...prev.stockerLedger]
            : prev.stockerLedger,
          stockerTransferJobs: prev.stockerTransferJobs.map((j) =>
            j.orderId === orderId &&
            (j.status === 'queued' ||
              j.status === 'processing' ||
              j.status === 'waiting_verification')
              ? { ...j, status: 'completed', lastError: undefined }
              : j
          ),
        }));
        showToast(
          `Transfer ${updatedOrder.robuxAmount.toLocaleString('id-ID')} R$ selesai! Pesanan ${orderId} sukses.`,
          'success'
        );
        return true;
      } catch {
        showToast('Koneksi terputus saat menyelesaikan transfer.', 'error');
        return false;
      }
    },
    [showToast]
  );

  const updateProfile = useCallback(
    async (patch: Partial<UserProfile>) => {
      if (!user) return;
      setState((prev) => ({
        ...prev,
        profile: { ...prev.profile, ...patch },
      }));
      try {
        const res = await fetch('/api/profile', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(patch),
        });
        const data = (await res.json()) as {
          ok: boolean;
          profile?: UserProfile;
          error?: string;
        };
        if (!res.ok || !data.ok || !data.profile) {
          showToast(data.error ?? 'Gagal menyimpan profil ke server.', 'error');
          return;
        }
        setState((prev) => ({
          ...prev,
          profile: { ...prev.profile, ...data.profile, ...patch },
        }));
        showToast('Profil berhasil disimpan.', 'success');
      } catch {
        showToast('Koneksi terputus saat menyimpan profil.', 'error');
      }
    },
    [showToast, user]
  );

  const markAllNotificationsRead = useCallback(async () => {
    if (!user) return;
    await fetch('/api/notifications', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ all: true }),
    }).catch(() => {});
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => ({ ...n, read: true })),
    }));
  }, [user]);

  const markNotificationRead = useCallback(
    async (id: string) => {
      if (!user) return;
      await fetch('/api/notifications', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id }),
      }).catch(() => {});
      setState((prev) => ({
        ...prev,
        notifications: prev.notifications.map((n) =>
          n.id === id ? { ...n, read: true } : n
        ),
      }));
    },
    [user]
  );

  const openHelpModal = useCallback((orderId?: string) => {
    setHelpModalOrderId(orderId ?? 'GENERAL');
  }, []);

  const closeHelpModal = useCallback(() => {
    setHelpModalOrderId(null);
  }, []);

  const stats = useMemo(() => computeOrderStats(state.orders), [state.orders]);
  const unreadCount = useMemo(
    () => state.notifications.filter((n) => !n.read).length,
    [state.notifications]
  );
  const activeOrder = useMemo(
    () =>
      state.orders.find((o) => o.id === activeOrderId) ?? state.orders[0] ?? null,
    [activeOrderId, state.orders]
  );

  const value: StoreContextValue = {
    products: state.products,
    orders: state.orders,
    promos: state.promos,
    paymentMethods: state.paymentMethods,
    doitGateway: state.doitGateway,
    stockers: state.stockers,
    stockerLedger: state.stockerLedger,
    stockerBridgeKeys: state.stockerBridgeKeys,
    stockerTransferJobs: state.stockerTransferJobs,
    stockerCryptoConfigured: state.stockerCryptoConfigured,
    profile: state.profile,
    notifications: state.notifications,
    stats,
    unreadCount,
    hydrated,
    syncing,
    dataSource: 'supabase',
    screen,
    productCategory,
    setProductCategory,
    selectedProduct,
    checkoutDraft,
    activeOrderId,
    activeOrder,
    trackQuery,
    setTrackQuery,
    authMode,
    setAuthMode,
    authReturnScreen,
    promoModalOpen,
    setPromoModalOpen,
    notifModalOpen,
    setNotifModalOpen,
    helpModalOrderId,
    openHelpModal,
    closeHelpModal,
    goHome,
    goProducts,
    openProductDetail,
    startCheckout,
    updateCheckoutDraft,
    openUploadProof,
    openOrderDetail,
    goOrders,
    goTrack,
    goAccount,
    goAdmin,
    goAuth,
    completeAuthRedirect,
    goBack,
    refreshStore,
    createOrderFromDraft,
    submitPaymentProof,
    syncOrderPaymentStatus,
    retryOrderPayment,
    updateOrderStatus,
    deleteOrder,
    addProduct,
    updateProduct,
    deleteProduct,
    addPromo,
    togglePromoActive,
    deletePromo,
    addPaymentMethod,
    updatePaymentMethod,
    deletePaymentMethod,
    connectStocker,
    updateStocker,
    adjustStockerStock,
    saveStockerCookie,
    deleteStockerCookie,
    runStockerJobAction,
    deleteStocker,
    createStockerBridgeKey,
    toggleStockerBridgeKey,
    deleteStockerBridgeKey,
    assignOrderToStocker,
    reassignOrderStocker,
    completeStockerTransfer,
    updateProfile,
    markAllNotificationsRead,
    markNotificationRead,
    toast,
    showToast,
    dismissToast,
  };

  return (
    <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
  );
}

export function useStore(): StoreContextValue {
  const ctx = useContext(StoreContext);
  if (!ctx) {
    throw new Error('useStore must be used within a StoreProvider');
  }
  return ctx;
}
