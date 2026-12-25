'use client';

import React, { useMemo, useState } from 'react';
import Image from 'next/image';
import { motion } from 'motion/react';
import {
  ArrowRight,
  ArrowRightCircle,
  CheckCircle2,
  ClipboardList,
  Clock,
  CreditCard,
  Database,
  ExternalLink,
  HardDrive,
  Image as ImageIcon,
  LayoutDashboard,
  Lock,
  LogIn,
  LogOut,
  Package,
  PackageSearch,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  TicketPercent,
  Trash2,
  TrendingUp,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { useAuth } from '@/lib/auth/context';
import { useStore } from '@/lib/store/context';
import {
  calculateGamepassTax,
  DELIVERY_METHOD_LABELS,
  formatRobux,
  formatRupiah,
  getNextOrderStatus,
  ORDER_BADGE_LABELS,
  ORDER_STATUS_SEQUENCE,
} from '@/lib/store/logic';
import { RobloxAvatar } from '../shared/RobloxAccountVerifier';
import { RobuxCube } from '../shared/RobuxCube';
import {
  LiquidGlassConfirmModal,
  LiquidGlassSelect,
  LiquidGlassSwitch,
} from '../shared/LiquidGlassControls';
import { AdminPaymentSection } from './AdminPaymentSection';
import { AdminStockerSection } from './AdminStockerSection';
import { FcmNotificationCard } from '../shared/FcmNotificationCard';
import type { OrderStatus, ProductBadge, RobuxProduct } from '@/lib/types';

type AdminTab =
  | 'overview'
  | 'orders'
  | 'stocker'
  | 'products'
  | 'promos'
  | 'payments';
type AdminOrderFilter = 'all' | OrderStatus;

const STATUS_STYLE_MAP: Record<OrderStatus, string> = {
  waiting_proof: 'bg-amber-50 text-amber-700 border border-amber-200/80',
  payment_received: 'bg-sky-50 text-sky-700 border border-sky-200/80',
  processing: 'bg-blue-50 text-[#1C6EF2] border border-blue-200/80',
  robux_sent: 'bg-indigo-50 text-indigo-700 border border-indigo-200/80',
  completed: 'bg-emerald-500 text-white border border-emerald-500',
};

export function AdminPanelView() {
  const { user, isAuthenticated, isAdmin, loading, signOut } = useAuth();
  const {
    products,
    orders,
    promos,
    paymentMethods,
    stockers,
    syncing,
    dataSource,
    refreshStore,
    goHome,
    goAccount,
    goAuth,
    openOrderDetail,
    updateOrderStatus,
    deleteOrder,
    addProduct,
    updateProduct,
    deleteProduct,
    addPromo,
    togglePromoActive,
    deletePromo,
    showToast,
  } = useStore();

  const [tab, setTab] = useState<AdminTab>('overview');
  const [orderSearch, setOrderSearch] = useState('');
  const [orderFilter, setOrderFilter] = useState<AdminOrderFilter>('all');

  // Product form (supports both Add and Edit)
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [robuxAmount, setRobuxAmount] = useState('2500');
  const [price, setPrice] = useState('365000');
  const [shortDesc, setShortDesc] = useState(
    'Paket hemat untuk kebutuhan belanja item Roblox.'
  );
  const [badge, setBadge] = useState<ProductBadge>('Hemat');
  const [featured, setFeatured] = useState(true);
  const [inStock, setInStock] = useState(true);

  // Promo form
  const [promoCode, setPromoCode] = useState('');
  const [promoTitle, setPromoTitle] = useState('');
  const [promoValue, setPromoValue] = useState('10');
  const [promoType, setPromoType] = useState<'percent' | 'fixed'>('percent');
  const [promoMinSpend, setPromoMinSpend] = useState('30000');

  // Modals
  const [proofPreview, setProofPreview] = useState<{
    orderId: string;
    url: string;
    note?: string;
    storagePath?: string;
  } | null>(null);

  const [confirmDelete, setConfirmDelete] = useState<{
    kind: 'product' | 'promo' | 'order';
    id: string;
    label: string;
  } | null>(null);

  // Analytics derived metrics
  const metrics = useMemo(() => {
    let completedRevenue = 0;
    let totalRevenueAll = 0;
    let totalRobuxSold = 0;
    let needsAction = 0;
    const statusCounts: Record<OrderStatus, number> = {
      waiting_proof: 0,
      payment_received: 0,
      processing: 0,
      robux_sent: 0,
      completed: 0,
    };

    for (const o of orders) {
      statusCounts[o.status] = (statusCounts[o.status] ?? 0) + 1;
      totalRevenueAll += o.totalPrice;
      if (o.status === 'completed') {
        completedRevenue += o.totalPrice;
        totalRobuxSold += o.robuxAmount;
      } else {
        needsAction += 1;
      }
    }

    const activeProducts = products.filter((p) => p.inStock).length;
    const activePromos = promos.filter((p) => p.active).length;
    const activeStockers = stockers.filter((s) => s.active);
    const totalStockerStock = activeStockers.reduce(
      (sum, s) => sum + s.stockBalance,
      0
    );

    return {
      completedRevenue,
      totalRevenueAll,
      totalRobuxSold,
      needsAction,
      statusCounts,
      activeProducts,
      activePromos,
      activeStockerCount: activeStockers.length,
      totalStockerStock,
    };
  }, [orders, products, promos, stockers]);

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase().replace(/^[#@]+/, '');
    return orders.filter((order) => {
      if (orderFilter !== 'all' && order.status !== orderFilter) return false;
      if (!q) return true;
      return (
        order.id.toLowerCase().includes(q) ||
        order.robloxUsername.toLowerCase().includes(q) ||
        order.productName.toLowerCase().includes(q) ||
        order.robloxUserId.includes(q)
      );
    });
  }, [orders, orderFilter, orderSearch]);

  const parsedRobux = Math.max(0, Math.round(Number(robuxAmount) || 0));
  const parsedPrice = Math.max(0, Math.round(Number(price) || 0));
  const previewRate = parsedRobux > 0 ? Math.round(parsedPrice / parsedRobux) : 0;

  const resetProductForm = () => {
    setEditingProductId(null);
    setRobuxAmount('2500');
    setPrice('365000');
    setShortDesc('Paket hemat untuk kebutuhan belanja item Roblox.');
    setBadge('Hemat');
    setFeatured(true);
    setInStock(true);
  };

  const startEditProduct = (product: RobuxProduct) => {
    setEditingProductId(product.id);
    setRobuxAmount(String(product.robuxAmount));
    setPrice(String(product.price));
    setShortDesc(product.shortDesc);
    setBadge(product.badge);
    setFeatured(product.featured);
    setInStock(product.inStock);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Math.round(Number(robuxAmount));
    const prc = Math.round(Number(price));
    if (!amt || amt < 10 || !prc || prc < 1000) {
      showToast('Isi jumlah Robux minimal 10 dan harga minimal Rp1.000.', 'error');
      return;
    }

    const stackStyle: RobuxProduct['stackStyle'] =
      amt >= 1000
        ? 'mega'
        : amt >= 500
          ? 'stack'
          : amt >= 250
            ? 'double'
            : 'single';

    const payload = {
      robuxAmount: amt,
      name: formatRobux(amt),
      shortDesc: shortDesc.trim() || 'Paket Robux Sultan Store.',
      description:
        shortDesc.trim() ||
        `Paket ${formatRobux(amt)} dengan pengiriman cepat dan aman.`,
      price: prc,
      badge,
      stackStyle,
      featured,
      inStock,
    };

    if (editingProductId) {
      await updateProduct(editingProductId, payload);
      resetProductForm();
    } else {
      await addProduct(payload);
      setRobuxAmount('');
      setPrice('');
      setShortDesc('');
    }
  };

  const handleAddPromo = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = promoCode.trim().toUpperCase();
    const val = Math.round(Number(promoValue));
    if (!cleanCode || !val || val <= 0) {
      showToast('Lengkapi kode promo dan nilai diskon.', 'error');
      return;
    }
    await addPromo({
      code: cleanCode,
      title: promoTitle.trim() || `Diskon ${cleanCode}`,
      description:
        promoType === 'percent'
          ? `Hemat ${val}% untuk transaksi minimal ${formatRupiah(Number(promoMinSpend) || 0)}.`
          : `Potongan langsung ${formatRupiah(val)}.`,
      discountType: promoType,
      value: val,
      minSpend: Math.max(0, Math.round(Number(promoMinSpend) || 0)),
      active: true,
      expiresLabel: '31 Des 2026',
    });
    setPromoCode('');
    setPromoTitle('');
  };

  if (loading) {
    return (
      <div className="max-w-md mx-auto glass-card rounded-[28px] p-10 text-center space-y-3 my-10">
        <RefreshCw className="w-6 h-6 text-[#1C6EF2] animate-spin mx-auto" />
        <p className="text-sm font-bold text-slate-600">
          Memeriksa akses admin...
        </p>
      </div>
    );
  }

  if (!isAuthenticated || !user) {
    return (
      <div
        data-testid="admin-gate-unauthenticated"
        className="max-w-lg mx-auto my-8 glass-card rounded-[28px] p-7 sm:p-8 text-center space-y-5"
      >
        <div className="w-14 h-14 rounded-2xl bg-blue-50 text-[#1C6EF2] flex items-center justify-center mx-auto">
          <Lock className="w-7 h-7" strokeWidth={1.85} />
        </div>
        <div className="space-y-1.5">
          <span className="inline-block text-[11px] font-extrabold uppercase tracking-wider text-[#1C6EF2] bg-blue-50 px-3 py-1 rounded-full">
            Akses Khusus Admin
          </span>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900">
            Masuk sebagai Admin
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 leading-relaxed">
            Halaman ini khusus untuk pengelola Sultan Store. Silakan masuk dengan akun admin untuk mengelola pesanan, katalog, dan promo.
          </p>
        </div>
        <div className="flex flex-col sm:flex-row gap-3 pt-1">
          <button
            type="button"
            data-testid="admin-gate-login-btn"
            onClick={() => goAuth('login', 'admin')}
            className="w-full sm:flex-1 btn-primary-blue h-12 px-5 rounded-full text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 shrink-0 cursor-pointer"
          >
            <LogIn className="w-4 h-4" />
            <span>Masuk sebagai Admin</span>
          </button>
          <button
            type="button"
            onClick={goHome}
            className="w-full sm:w-auto px-6 h-12 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-bold shrink-0 cursor-pointer"
          >
            Ke Beranda
          </button>
        </div>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div
        data-testid="admin-gate-forbidden"
        className="max-w-lg mx-auto my-8 glass-card rounded-[28px] p-7 sm:p-8 text-center space-y-5"
      >
        <div className="w-14 h-14 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
          <ShieldAlert className="w-7 h-7" strokeWidth={1.85} />
        </div>
        <div className="space-y-1.5">
          <span className="inline-block text-[11px] font-extrabold uppercase tracking-wider text-rose-600 bg-rose-50 px-3 py-1 rounded-full">
            Halaman Khusus Admin
          </span>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900">
            Khusus Pengelola Sultan Store
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 leading-relaxed">
            Akun kamu saat ini (<strong>{user.email}</strong>) adalah akun{' '}
            <strong>Member</strong>. Gunakan akun admin untuk membuka halaman pengelolaan toko.
          </p>
        </div>
        <div className="flex flex-col sm:flex-row gap-3 pt-1">
          <button
            type="button"
            onClick={async () => {
              await signOut();
              goAuth('login', 'admin');
            }}
            className="w-full sm:flex-1 btn-primary-blue h-12 px-5 rounded-full text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 shrink-0 cursor-pointer"
          >
            <LogIn className="w-4 h-4" />
            <span>Ganti ke Akun Admin</span>
          </button>
          <button
            type="button"
            onClick={goAccount}
            className="w-full sm:w-auto px-6 h-12 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-bold shrink-0 cursor-pointer"
          >
            Kembali ke Akun
          </button>
        </div>
      </div>
    );
  }

  const dockTabs: {
    id: AdminTab;
    label: string;
    shortLabel: string;
    icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
    badge?: number;
  }[] = [
    { id: 'overview', label: 'Ringkasan', shortLabel: 'Ringkas', icon: LayoutDashboard },
    {
      id: 'orders',
      label: 'Pesanan',
      shortLabel: 'Order',
      icon: ClipboardList,
      badge: metrics.needsAction > 0 ? metrics.needsAction : orders.length,
    },
    {
      id: 'stocker',
      label: 'Stocker',
      shortLabel: 'Stocker',
      icon: Send,
      badge: metrics.activeStockerCount,
    },
    { id: 'products', label: 'Katalog', shortLabel: 'Katalog', icon: Package, badge: products.length },
    { id: 'promos', label: 'Promo', shortLabel: 'Promo', icon: TicketPercent, badge: promos.length },
    {
      id: 'payments',
      label: 'Pembayaran',
      shortLabel: 'Bayar',
      icon: CreditCard,
      badge: paymentMethods.length,
    },
  ];

  return (
    <div
      className="space-y-6 pb-32"
      data-testid="admin-panel-authorized"
    >
      {/* Top bar */}
      <header className="glass-card rounded-[26px] px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <button
            type="button"
            onClick={() => setTab('overview')}
            aria-label="Ringkasan Panel Admin Sultan Store"
            className="relative h-10 w-[135px] sm:w-[155px] shrink-0 overflow-visible cursor-pointer"
          >
            <Image
              src="/sultan-store-logo.png"
              alt="Sultan Store"
              width={1024}
              height={409}
              priority
              className="pointer-events-none select-none absolute left-0 top-1/2 -translate-y-1/2 h-[56px] sm:h-[64px] w-auto max-w-none object-contain drop-shadow-[0_3px_8px_rgba(15,23,42,0.12)]"
            />
          </button>

          <span
            aria-hidden="true"
            className="hidden sm:block w-px h-7 bg-blue-100"
          />

          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="text-base sm:text-lg font-extrabold tracking-tight text-slate-900 truncate">
                Panel Admin
              </h1>
              {dataSource === 'supabase' && (
                <span className="hidden md:inline-flex items-center gap-1.5 text-[11px] font-bold bg-emerald-50 border border-emerald-200/80 text-emerald-700 px-2.5 py-0.5 rounded-full">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  <span>Toko Online · Aktif</span>
                </span>
              )}
            </div>
            <p className="text-[11px] sm:text-xs font-medium text-slate-500 truncate">
              Kelola pesanan masuk, akun stocker & transfer Robux, pembayaran QRIS, katalog, dan promo
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void refreshStore()}
            disabled={syncing}
            aria-label="Muat ulang data toko"
            title="Muat ulang data"
            className="h-9 px-2.5 sm:px-3 rounded-xl bg-blue-50 hover:bg-blue-100 border border-blue-200/60 text-[#1C6EF2] text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`}
            />
            <span className="hidden md:inline">Muat Ulang</span>
          </button>

          <div className="inline-flex items-center gap-2 pl-2 pr-3 py-1.5 rounded-xl bg-indigo-50/90 border border-indigo-200/80 text-indigo-800">
            <span className="w-6 h-6 rounded-lg bg-gradient-to-br from-indigo-600 to-blue-600 text-white text-[10px] font-extrabold flex items-center justify-center shrink-0">
              <ShieldCheck className="w-3.5 h-3.5" />
            </span>
            <span className="text-xs font-bold max-w-[160px] truncate">
              {user.email}
            </span>
          </div>

          <button
            type="button"
            onClick={async () => {
              await signOut();
              showToast('Kamu sudah keluar dari akun admin.', 'info');
              goAuth('login', 'admin');
            }}
            aria-label="Keluar dari sesi admin"
            className="h-9 px-3 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200/60 text-rose-600 text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Keluar</span>
          </button>
        </div>
      </header>

      {/* Overview tab */}
      {tab === 'overview' && (
        <div className="space-y-5">
          {/* 4 KPI Stat Cards */}
          <section className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
            <div className="glass-card rounded-[24px] p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-500">
                  Total Pemasukan
                </span>
                <div className="w-9 h-9 rounded-xl bg-blue-50 border border-blue-100 text-[#1C6EF2] flex items-center justify-center shrink-0">
                  <Wallet className="w-4 h-4" strokeWidth={1.9} />
                </div>
              </div>
              <div>
                <p
                  data-testid="admin-kpi-revenue"
                  className="text-xl sm:text-2xl font-extrabold text-slate-900 tabular-nums tracking-tight"
                >
                  {formatRupiah(metrics.completedRevenue)}
                </p>
                <p className="text-[11px] font-semibold text-slate-500 mt-0.5 tabular-nums">
                  {metrics.statusCounts.completed} pesanan selesai · Total masuk{' '}
                  {formatRupiah(metrics.totalRevenueAll)}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setTab('orders')}
              className="glass-card rounded-[24px] p-4 sm:p-5 space-y-3 text-left hover:-translate-y-0.5 transition-transform cursor-pointer"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-500">
                  Perlu Diproses
                </span>
                <div className="w-9 h-9 rounded-xl bg-amber-50 border border-amber-100 text-amber-600 flex items-center justify-center shrink-0">
                  <Clock className="w-4 h-4" strokeWidth={1.9} />
                </div>
              </div>
              <div>
                <p className="text-xl sm:text-2xl font-extrabold text-slate-900 tabular-nums tracking-tight">
                  {metrics.needsAction}
                </p>
                <p className="text-[11px] font-semibold text-[#1C6EF2] mt-0.5 inline-flex items-center gap-1">
                  <span>Dari {orders.length} total pesanan</span>
                  <ArrowRight className="w-3 h-3" />
                </p>
              </div>
            </button>

            <div className="glass-card rounded-[24px] p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-500">
                  Robux Terkirim
                </span>
                <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-100 text-emerald-600 flex items-center justify-center shrink-0">
                  <TrendingUp className="w-4 h-4" strokeWidth={1.9} />
                </div>
              </div>
              <div>
                <p className="text-xl sm:text-2xl font-extrabold text-slate-900 tabular-nums tracking-tight">
                  {metrics.totalRobuxSold.toLocaleString('id-ID')} R$
                </p>
                <p className="text-[11px] font-semibold text-emerald-600 mt-0.5">
                  Terkirim & terverifikasi
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setTab('products')}
              className="glass-card rounded-[24px] p-4 sm:p-5 space-y-3 text-left hover:-translate-y-0.5 transition-transform cursor-pointer"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-500">
                  Katalog & Promo
                </span>
                <div className="w-9 h-9 rounded-xl bg-indigo-50 border border-indigo-100 text-indigo-600 flex items-center justify-center shrink-0">
                  <Package className="w-4 h-4" strokeWidth={1.9} />
                </div>
              </div>
              <div>
                <p className="text-xl sm:text-2xl font-extrabold text-slate-900 tabular-nums tracking-tight">
                  {metrics.activeProducts}/{products.length} Paket
                </p>
                <p className="text-[11px] font-semibold text-slate-500 mt-0.5">
                  {metrics.activePromos} kode voucher promo aktif
                </p>
              </div>
            </button>
          </section>

          {/* 2-Column Main Analytics & Operations */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <div className="lg:col-span-8 space-y-5">
              {/* Order Status Pipeline */}
              <section className="glass-card rounded-[26px] p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-extrabold text-slate-900">
                      Ringkasan Status Pesanan
                    </h2>
                    <p className="text-xs text-slate-500">
                      Klik status untuk langsung melihat daftar pesanannya
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setOrderFilter('all');
                      setTab('orders');
                    }}
                    className="text-xs font-bold text-[#1C6EF2] hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <span>Kelola Semua</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                  {ORDER_STATUS_SEQUENCE.map((status) => {
                    const count = metrics.statusCounts[status] ?? 0;
                    return (
                      <button
                        key={status}
                        type="button"
                        onClick={() => {
                          setOrderFilter(status);
                          setTab('orders');
                        }}
                        className="rounded-2xl liquid-glass-input p-3 text-left hover:border-blue-300 transition-colors cursor-pointer"
                      >
                        <p className="text-xl font-extrabold text-slate-900 tabular-nums">
                          {count}
                        </p>
                        <p className="text-[11px] font-bold text-slate-600 mt-0.5 leading-snug">
                          {ORDER_BADGE_LABELS[status]}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Recent Orders Feed */}
              <section className="glass-card rounded-[26px] p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-extrabold text-slate-900">
                      Pesanan Terbaru
                    </h2>
                    <p className="text-xs text-slate-500">
                      {orders.length > 0
                        ? `Menampilkan ${Math.min(5, orders.length)} pesanan terakhir yang masuk`
                        : 'Belum ada pesanan masuk'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void refreshStore()}
                    disabled={syncing}
                    className="px-3 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-[#1C6EF2] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`}
                    />
                    <span>Muat Ulang</span>
                  </button>
                </div>

                {orders.length === 0 ? (
                  <div className="rounded-2xl bg-blue-50/50 border border-blue-100 p-8 text-center space-y-2">
                    <p className="text-sm font-extrabold text-slate-800">
                      Belum ada pesanan masuk
                    </p>
                    <p className="text-xs text-slate-500">
                      Pesanan baru dari pembeli akan langsung tampil di sini.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {orders.slice(0, 5).map((order) => (
                      <div
                        key={order.id}
                        className="rounded-2xl liquid-glass-input p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <RobloxAvatar
                            avatarUrl={order.robloxAvatarUrl}
                            username={order.robloxUsername}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-xs font-mono font-extrabold text-slate-900">
                                {order.id}
                              </span>
                              <span
                                className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${STATUS_STYLE_MAP[order.status]}`}
                              >
                                {ORDER_BADGE_LABELS[order.status]}
                              </span>
                            </div>
                            <p className="text-xs font-bold text-slate-700 truncate mt-0.5">
                              {order.productName} · @{order.robloxUsername} ·{' '}
                              <span className="text-[#1C6EF2] tabular-nums">
                                {formatRupiah(order.totalPrice)}
                              </span>
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {order.proof?.imageDataUrl && (
                            <button
                              type="button"
                              onClick={() =>
                                setProofPreview({
                                  orderId: order.id,
                                  url: order.proof!.imageDataUrl,
                                  note: order.proof?.note,
                                  storagePath: order.proof?.storagePath,
                                })
                              }
                              className="px-2.5 py-1.5 rounded-xl bg-blue-50 text-[#1C6EF2] hover:bg-blue-100 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <ImageIcon className="w-3.5 h-3.5" />
                              <span>Bukti</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openOrderDetail(order.id)}
                            className="px-2.5 py-1.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200/80 text-slate-700 text-[11px] font-bold cursor-pointer"
                          >
                            Detail
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>

            {/* Right Sidebar Column */}
            <div className="lg:col-span-4 space-y-5">
              {/* Push Notification to Admin Phone Lockscreen */}
              <FcmNotificationCard variant="admin" />

              {/* Store Services Status */}
              <section className="glass-card rounded-[26px] p-5 space-y-3.5">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                    <Database className="w-4 h-4" strokeWidth={1.9} />
                  </div>
                  <div>
                    <h2 className="text-sm font-extrabold text-slate-900">
                      Status Layanan Toko
                    </h2>
                    <p className="text-[11px] text-slate-500">
                      Semua fitur utama berjalan normal
                    </p>
                  </div>
                </div>

                <div className="space-y-2 text-xs">
                  {[
                    {
                      label: 'Database Pesanan',
                      value: 'Online',
                      ok: true,
                    },
                    {
                      label: 'Penyimpanan Bukti',
                      value: 'Aktif',
                      ok: true,
                    },
                    {
                      label: 'Verifikasi Akun Roblox',
                      value: 'Aktif',
                      ok: true,
                    },
                    {
                      label: 'Akun Stocker Robux',
                      value:
                        metrics.activeStockerCount > 0
                          ? `${metrics.activeStockerCount} Aktif · ${metrics.totalStockerStock.toLocaleString('id-ID')} R$`
                          : 'Belum Terhubung',
                      ok: metrics.activeStockerCount > 0,
                    },
                    {
                      label: 'Sesi Admin',
                      value: 'Terverifikasi',
                      ok: true,
                    },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className="rounded-xl liquid-glass-input px-3 py-2.5 flex items-center justify-between gap-2"
                    >
                      <span className="font-semibold text-slate-700 truncate">
                        {item.label}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1.5 font-extrabold whitespace-nowrap shrink-0 ${
                          item.ok ? 'text-emerald-600' : 'text-amber-600'
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            item.ok ? 'bg-emerald-500' : 'bg-amber-500'
                          }`}
                        />
                        {item.value}
                      </span>
                    </div>
                  ))}
                </div>
              </section>

              {/* Quick Actions */}
              <section className="glass-card rounded-[26px] p-5 space-y-3">
                <h2 className="text-sm font-extrabold text-slate-900">
                  Aksi Cepat Admin
                </h2>
                <div className="grid grid-cols-1 gap-2">
                  <button
                    type="button"
                    onClick={() => setTab('stocker')}
                    className="rounded-2xl liquid-glass-input px-3.5 py-3 flex items-center justify-between text-xs font-bold text-slate-800 hover:border-blue-300 cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <Users className="w-4 h-4 text-[#1C6EF2]" />
                      <span>Hubungkan & Kelola Akun Stocker</span>
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      resetProductForm();
                      setTab('products');
                    }}
                    className="rounded-2xl liquid-glass-input px-3.5 py-3 flex items-center justify-between text-xs font-bold text-slate-800 hover:border-blue-300 cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <Plus className="w-4 h-4 text-[#1C6EF2]" />
                      <span>Tambah Paket Robux Baru</span>
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setTab('promos')}
                    className="rounded-2xl liquid-glass-input px-3.5 py-3 flex items-center justify-between text-xs font-bold text-slate-800 hover:border-blue-300 cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <TicketPercent className="w-4 h-4 text-[#1C6EF2]" />
                      <span>Buat Kode Voucher Promo</span>
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setTab('payments')}
                    className="rounded-2xl liquid-glass-input px-3.5 py-3 flex items-center justify-between text-xs font-bold text-slate-800 hover:border-blue-300 cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <CreditCard className="w-4 h-4 text-[#1C6EF2]" />
                      <span>Atur Rekening & QRIS Toko</span>
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                  </button>

                  <a
                    href="/lacak"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rounded-2xl liquid-glass-input px-3.5 py-3 flex items-center justify-between text-xs font-bold text-slate-800 hover:border-blue-300 cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <PackageSearch className="w-4 h-4 text-[#1C6EF2]" />
                      <span>Buka Halaman Lacak Pesanan</span>
                    </span>
                    <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
                  </a>
                </div>
              </section>
            </div>
          </div>
        </div>
      )}

      {/* Orders tab */}
      {tab === 'orders' && (
        <div className="space-y-4">
          {/* Search & Status Filters Toolbar */}
          <div className="glass-card rounded-[24px] p-4 space-y-3">
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="w-full sm:flex-1 rounded-2xl liquid-glass-input px-3.5 py-2.5 flex items-center gap-2.5 focus-within:ring-2 focus-within:ring-blue-500">
                <Search className="w-4 h-4 text-slate-400 shrink-0" />
                <label htmlFor="admin-order-search" className="sr-only">
                  Cari pesanan
                </label>
                <input
                  id="admin-order-search"
                  type="text"
                  value={orderSearch}
                  onChange={(e) => setOrderSearch(e.target.value)}
                  placeholder="Cari ID pesanan (#RBX-...), username Roblox, atau paket..."
                  className="w-full bg-transparent text-sm font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-none"
                />
                {orderSearch && (
                  <button
                    type="button"
                    onClick={() => setOrderSearch('')}
                    aria-label="Hapus pencarian"
                    className="text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => void refreshStore()}
                disabled={syncing}
                className="px-4 py-2.5 rounded-2xl bg-blue-50 hover:bg-blue-100 text-[#1C6EF2] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
              >
                <RefreshCw
                  className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`}
                />
                <span>Muat Ulang</span>
              </button>
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {(
                [
                  { id: 'all', label: `Semua (${orders.length})` },
                  ...ORDER_STATUS_SEQUENCE.map((st) => ({
                    id: st,
                    label: `${ORDER_BADGE_LABELS[st]} (${metrics.statusCounts[st]})`,
                  })),
                ] as const
              ).map((pill) => {
                const active = orderFilter === pill.id;
                return (
                  <button
                    key={pill.id}
                    type="button"
                    onClick={() => setOrderFilter(pill.id)}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                      active
                        ? 'btn-primary-blue text-white'
                        : 'bg-white/80 border border-blue-100 text-slate-600 hover:text-[#1C6EF2]'
                    }`}
                  >
                    {pill.label}
                  </button>
                );
              })}
            </div>
          </div>

          {filteredOrders.length === 0 ? (
            <div className="glass-card rounded-[26px] p-10 text-center space-y-2">
              <p className="text-base font-extrabold text-slate-900">
                Tidak ada pesanan yang cocok
              </p>
              <p className="text-xs sm:text-sm text-slate-500">
                Ubah kata kunci pencarian atau pilih filter status lainnya.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredOrders.map((order) => {
                const nextStatus = getNextOrderStatus(order.status);
                return (
                  <article
                    key={order.id}
                    className="glass-card rounded-[24px] p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                  >
                    <div className="flex items-start gap-3.5 min-w-0">
                      <RobloxAvatar
                        avatarUrl={order.robloxAvatarUrl}
                        username={order.robloxUsername}
                        size="md"
                        className="mt-0.5"
                      />
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-extrabold font-mono text-slate-900">
                            {order.id}
                          </span>
                          <span
                            className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${STATUS_STYLE_MAP[order.status]}`}
                          >
                            {ORDER_BADGE_LABELS[order.status]}
                          </span>
                          <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600">
                            {DELIVERY_METHOD_LABELS[order.deliveryMethod ?? 'transfer']}
                          </span>
                          {order.paymentProvider === 'doit' && (
                            <span
                              className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
                                order.gatewayStatus === 'paid'
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200/80'
                                  : 'bg-sky-50 text-sky-700 border border-sky-200/80'
                              }`}
                            >
                              {order.gatewayStatus === 'paid'
                                ? order.gatewayLatePayment
                                  ? 'doit.id · Bayar Telat'
                                  : 'Lunas Otomatis · doit.id'
                                : 'doit.id · Menunggu'}
                            </span>
                          )}
                          {order.stockerUsername && (
                            <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200/70">
                              Stocker: @{order.stockerUsername}
                            </span>
                          )}
                        </div>

                        <p className="text-sm font-extrabold text-slate-900">
                          {order.productName} (x{order.quantity}) ·{' '}
                          <span className="text-[#1C6EF2] tabular-nums">
                            {formatRupiah(order.totalPrice)}
                          </span>
                        </p>

                        <p className="text-xs text-slate-500">
                          Akun Roblox: <strong>@{order.robloxUsername}</strong> (ID:{' '}
                          <span className="font-mono">{order.robloxUserId}</span>) ·{' '}
                          {order.createdAt}
                        </p>

                        <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold text-slate-600 pt-0.5">
                          {order.deliveryMethod === 'gamepass' && (
                            <span className="bg-blue-50 text-[#1C6EF2] px-2.5 py-0.5 rounded-lg tabular-nums">
                              Target Pass:{' '}
                              {(
                                order.gamepassPrice ??
                                calculateGamepassTax(order.robuxAmount)
                                  .gamepassPrice
                              ).toLocaleString('id-ID')}{' '}
                              R$
                            </span>
                          )}
                          {order.gamepassUrl && (
                            <a
                              href={order.gamepassUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[#1C6EF2] hover:underline font-bold"
                            >
                              <span>
                                Buka Gamepass ({order.gamepassName || `#${order.gamepassId}`})
                              </span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                          {order.proof?.storagePath && (
                            <span className="inline-flex items-center gap-1 bg-emerald-50 text-emerald-700 px-2 py-0.5 rounded-lg">
                              <HardDrive className="w-3 h-3" />
                              <span>Ada Bukti</span>
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {order.proof?.imageDataUrl && (
                        <button
                          type="button"
                          data-testid={`admin-view-proof-${order.id}`}
                          onClick={() =>
                            setProofPreview({
                              orderId: order.id,
                              url: order.proof!.imageDataUrl,
                              note: order.proof?.note,
                              storagePath: order.proof?.storagePath,
                            })
                          }
                          className="px-3 py-2 rounded-xl bg-blue-50 text-[#1C6EF2] hover:bg-blue-100 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <ImageIcon className="w-3.5 h-3.5" />
                          <span>Lihat Bukti</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openOrderDetail(order.id)}
                        className="px-3 py-2 rounded-xl bg-white/90 border border-slate-200/80 text-slate-700 hover:bg-slate-50 text-xs font-bold cursor-pointer"
                      >
                        Detail
                      </button>
                      {order.status !== 'completed' && (
                        <button
                          type="button"
                          onClick={() => setTab('stocker')}
                          className="px-3 py-2 rounded-xl bg-indigo-50 text-indigo-700 hover:bg-indigo-100 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>Transfer Stocker</span>
                        </button>
                      )}
                      {order.status !== 'waiting_proof' &&
                        order.status !== 'completed' &&
                        order.gatewayStatus !== 'paid' &&
                        !order.stockerDispatchedAt && (
                          <button
                            type="button"
                            onClick={() =>
                              void updateOrderStatus(order.id, 'waiting_proof')
                            }
                            className="px-3 py-2 rounded-xl bg-amber-50 text-amber-700 hover:bg-amber-100 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Tolak Bukti</span>
                          </button>
                        )}
                      {nextStatus && (
                        <button
                          type="button"
                          onClick={() => void updateOrderStatus(order.id, nextStatus)}
                          className="btn-primary-blue px-3.5 py-2 rounded-xl text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <ArrowRightCircle
                            className="w-3.5 h-3.5"
                            strokeWidth={1.9}
                          />
                          <span>Set {ORDER_BADGE_LABELS[nextStatus]}</span>
                        </button>
                      )}
                      {order.status !== 'completed' && (
                        <button
                          type="button"
                          onClick={() =>
                            void updateOrderStatus(order.id, 'completed')
                          }
                          className="px-3.5 py-2 rounded-xl bg-emerald-50 text-emerald-700 hover:bg-emerald-100 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Selesaikan</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          setConfirmDelete({
                            kind: 'order',
                            id: order.id,
                            label: order.id,
                          })
                        }
                        aria-label={`Hapus pesanan ${order.id}`}
                        className="w-9 h-9 rounded-xl bg-rose-50 text-rose-600 hover:bg-rose-100 flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Products tab */}
      {tab === 'products' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <form
            onSubmit={handleSaveProduct}
            noValidate
            className="lg:col-span-5 glass-card rounded-[26px] p-5 space-y-4 lg:sticky lg:top-6"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-extrabold text-slate-900">
                {editingProductId
                  ? 'Edit Paket Robux'
                  : 'Tambah Paket Robux Baru'}
              </h2>
              {editingProductId && (
                <button
                  type="button"
                  onClick={resetProductForm}
                  className="text-xs font-bold text-slate-500 hover:text-slate-900 cursor-pointer"
                >
                  Batal
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="admin-robux-amt"
                  className="block text-xs font-bold text-slate-600 mb-1"
                >
                  Jumlah Robux
                </label>
                <input
                  id="admin-robux-amt"
                  type="number"
                  min={10}
                  value={robuxAmount}
                  onChange={(e) => setRobuxAmount(e.target.value)}
                  placeholder="2500"
                  className="w-full rounded-xl liquid-glass-input px-3 py-2.5 text-sm font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label
                  htmlFor="admin-robux-price"
                  className="block text-xs font-bold text-slate-600 mb-1"
                >
                  Harga (Rp)
                </label>
                <input
                  id="admin-robux-price"
                  type="number"
                  min={1000}
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  placeholder="365000"
                  className="w-full rounded-xl liquid-glass-input px-3 py-2.5 text-sm font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            {parsedRobux > 0 && parsedPrice > 0 && (
              <div className="rounded-xl bg-blue-50/75 border border-blue-100 px-3.5 py-2.5 flex items-center justify-between text-[11px] font-bold text-slate-600">
                <span>
                  Kurs:{' '}
                  <strong className="text-[#1C6EF2] tabular-nums">
                    {formatRupiah(previewRate)}/R$
                  </strong>
                </span>
                <span>
                  Pengiriman:{' '}
                  <strong className="text-slate-900">
                    Via Transfer Robux
                  </strong>
                </span>
              </div>
            )}

            <div>
              <label
                htmlFor="admin-product-desc"
                className="block text-xs font-bold text-slate-600 mb-1"
              >
                Deskripsi Singkat
              </label>
              <input
                id="admin-product-desc"
                type="text"
                value={shortDesc}
                onChange={(e) => setShortDesc(e.target.value)}
                placeholder="Paket terbaik untuk gamer aktif."
                className="w-full rounded-xl liquid-glass-input px-3 py-2.5 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label
                htmlFor="admin-product-badge"
                className="block text-xs font-bold text-slate-600 mb-1"
              >
                Label Kategori
              </label>
              <LiquidGlassSelect
                id="admin-product-badge"
                testId="admin-product-badge-select"
                ariaLabel="Pilih label kategori produk"
                value={badge ?? ''}
                onChange={(val) => setBadge(val ? (val as ProductBadge) : null)}
                options={[
                  {
                    value: '',
                    label: 'Tanpa Label',
                    description: 'Tampil standar di katalog',
                  },
                  {
                    value: 'Populer',
                    label: 'Populer',
                    description: 'Badge unggulan pembeli',
                  },
                  {
                    value: 'Hemat',
                    label: 'Hemat',
                    description: 'Badge penawaran terbaik',
                  },
                ]}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="rounded-xl liquid-glass-input px-3 py-2.5 flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-700">
                  Tampil Beranda
                </span>
                <LiquidGlassSwitch
                  ariaLabel="Tampilkan produk di Beranda"
                  checked={featured}
                  onChange={setFeatured}
                />
              </div>
              <div className="rounded-xl liquid-glass-input px-3 py-2.5 flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-700">
                  Stok Tersedia
                </span>
                <LiquidGlassSwitch
                  ariaLabel="Status stok produk"
                  checked={inStock}
                  onChange={setInStock}
                />
              </div>
            </div>

            <button
              type="submit"
              className="w-full btn-primary-blue h-12 rounded-full text-white text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer"
            >
              {editingProductId ? (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Simpan Perubahan</span>
                </>
              ) : (
                <>
                  <Plus className="w-4 h-4" />
                  <span>Tambah Paket</span>
                </>
              )}
            </button>
          </form>

          <div className="lg:col-span-7 space-y-3">
            {products.map((product) => {
              const isEditing = editingProductId === product.id;
              return (
                <div
                  key={product.id}
                  className={`glass-card rounded-[22px] p-4 flex items-center justify-between gap-3 transition-all ${
                    isEditing ? 'ring-2 ring-[#1C6EF2]' : ''
                  }`}
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-12 h-12 rounded-2xl bg-blue-50/80 border border-blue-100 flex items-center justify-center shrink-0">
                      <RobuxCube variant="single" size="sm" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="text-sm font-extrabold text-slate-900">
                          {product.name}
                        </p>
                        {product.badge && (
                          <span className="text-[10px] font-bold bg-blue-50 text-[#1C6EF2] px-2 py-0.5 rounded-full">
                            {product.badge}
                          </span>
                        )}
                        {product.featured && (
                          <span className="text-[10px] font-bold bg-indigo-50 text-indigo-600 px-2 py-0.5 rounded-full">
                            Beranda
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 truncate mt-0.5">
                        {product.shortDesc}
                      </p>
                      <p className="text-sm font-extrabold text-[#1C6EF2] tabular-nums mt-0.5">
                        {formatRupiah(product.price)}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        void updateProduct(product.id, {
                          inStock: !product.inStock,
                        })
                      }
                      className={`px-3 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                        product.inStock
                          ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                          : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
                      }`}
                    >
                      {product.inStock ? 'Stok Aktif' : 'Stok Habis'}
                    </button>
                    <button
                      type="button"
                      onClick={() => startEditProduct(product)}
                      aria-label={`Edit ${product.name}`}
                      className="w-9 h-9 rounded-xl bg-blue-50 text-[#1C6EF2] hover:bg-blue-100 flex items-center justify-center cursor-pointer"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setConfirmDelete({
                          kind: 'product',
                          id: product.id,
                          label: product.name,
                        })
                      }
                      disabled={products.length <= 1}
                      aria-label={`Hapus ${product.name}`}
                      className="w-9 h-9 rounded-xl bg-rose-50 text-rose-600 hover:bg-rose-100 disabled:opacity-40 flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Promos tab */}
      {tab === 'promos' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <form
            onSubmit={handleAddPromo}
            noValidate
            className="lg:col-span-5 glass-card rounded-[26px] p-5 space-y-4 lg:sticky lg:top-6"
          >
            <h2 className="text-base font-extrabold text-slate-900">
              Buat Kode Promo Baru
            </h2>
            <div>
              <label
                htmlFor="admin-promo-code"
                className="block text-xs font-bold text-slate-600 mb-1"
              >
                Kode Promo
              </label>
              <input
                id="admin-promo-code"
                type="text"
                value={promoCode}
                onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
                placeholder="BONUS20"
                className="w-full rounded-xl liquid-glass-input px-3 py-2.5 text-sm font-extrabold uppercase focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label
                htmlFor="admin-promo-title"
                className="block text-xs font-bold text-slate-600 mb-1"
              >
                Judul Promo
              </label>
              <input
                id="admin-promo-title"
                type="text"
                value={promoTitle}
                onChange={(e) => setPromoTitle(e.target.value)}
                placeholder="Flash Sale Akhir Pekan"
                className="w-full rounded-xl liquid-glass-input px-3 py-2.5 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="admin-promo-type"
                  className="block text-xs font-bold text-slate-600 mb-1"
                >
                  Tipe Diskon
                </label>
                <LiquidGlassSelect
                  id="admin-promo-type"
                  testId="admin-promo-type-select"
                  ariaLabel="Pilih tipe diskon promo"
                  value={promoType}
                  onChange={(val) => setPromoType(val as 'percent' | 'fixed')}
                  options={[
                    { value: 'percent', label: 'Persen (%)' },
                    { value: 'fixed', label: 'Nominal (Rp)' },
                  ]}
                />
              </div>
              <div>
                <label
                  htmlFor="admin-promo-val"
                  className="block text-xs font-bold text-slate-600 mb-1"
                >
                  Nilai
                </label>
                <input
                  id="admin-promo-val"
                  type="number"
                  min={1}
                  value={promoValue}
                  onChange={(e) => setPromoValue(e.target.value)}
                  className="w-full rounded-xl liquid-glass-input px-3 py-2.5 text-sm font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="admin-promo-min"
                className="block text-xs font-bold text-slate-600 mb-1"
              >
                Min. Transaksi (Rp)
              </label>
              <input
                id="admin-promo-min"
                type="number"
                min={0}
                value={promoMinSpend}
                onChange={(e) => setPromoMinSpend(e.target.value)}
                className="w-full rounded-xl liquid-glass-input px-3 py-2.5 text-sm font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <button
              type="submit"
              className="w-full btn-primary-blue h-12 rounded-full text-white text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Simpan Promo</span>
            </button>
          </form>

          <div className="lg:col-span-7 space-y-3">
            {promos.map((promo) => (
              <div
                key={promo.id}
                className="glass-card rounded-[22px] p-4 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-extrabold text-sm text-[#1C6EF2]">
                      {promo.code}
                    </span>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        promo.active
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {promo.active ? 'Aktif' : 'Nonaktif'}
                    </span>
                  </div>
                  <p className="text-sm font-bold text-slate-900 mt-0.5">
                    {promo.title}
                  </p>
                  <p className="text-xs text-slate-500">{promo.description}</p>
                </div>

                <div className="flex items-center gap-2.5 shrink-0">
                  <LiquidGlassSwitch
                    ariaLabel={`Aktifkan promo ${promo.code}`}
                    checked={promo.active}
                    onChange={() => void togglePromoActive(promo.id)}
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setConfirmDelete({
                        kind: 'promo',
                        id: promo.id,
                        label: promo.code,
                      })
                    }
                    aria-label={`Hapus promo ${promo.code}`}
                    className="w-9 h-9 rounded-xl bg-rose-50 text-rose-600 hover:bg-rose-100 flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Stocker tab */}
      {tab === 'stocker' && (
        <AdminStockerSection
          onViewProof={(proof) => setProofPreview(proof)}
          onOpenOrderDetail={(orderId) => openOrderDetail(orderId)}
        />
      )}

      {/* Payments tab */}
      {tab === 'payments' && <AdminPaymentSection />}

      {/* Bottom navigation dock */}
      <nav
        aria-label="Dock Navigasi Admin"
        data-testid="admin-floating-dock"
        className="fixed bottom-[max(12px,env(safe-area-inset-bottom))] inset-x-3 sm:inset-x-6 z-40 flex justify-center pointer-events-none"
      >
        <div className="pointer-events-auto liquid-glass-surface w-full max-w-[460px] sm:w-auto sm:max-w-full rounded-[26px] sm:rounded-[28px] p-1.5 grid grid-cols-6 sm:flex sm:items-center gap-0.5 sm:gap-1 overflow-hidden">
          {dockTabs.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                data-testid={`admin-dock-${item.id}`}
                aria-current={active ? 'page' : undefined}
                onClick={() => setTab(item.id)}
                className={`relative flex flex-col sm:flex-row items-center justify-center sm:gap-1.5 min-h-[50px] sm:min-h-0 sm:h-11 px-1 sm:px-2.5 md:px-3.5 lg:px-4 rounded-[20px] sm:rounded-[22px] text-[10px] sm:text-xs md:text-sm font-bold whitespace-nowrap transition-colors cursor-pointer ${
                  active
                    ? 'text-white'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white/70'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="adminDockActivePill"
                    className="absolute inset-0 rounded-[20px] sm:rounded-[22px] btn-primary-blue"
                    transition={{ type: 'spring', stiffness: 480, damping: 34 }}
                  />
                )}
                <span className="relative z-10 flex flex-col sm:flex-row items-center justify-center sm:gap-1.5">
                  <span className="relative flex items-center justify-center">
                    <Icon className="w-[18px] h-[18px]" strokeWidth={2} />
                    {item.badge !== undefined && item.badge > 0 && (
                      <span
                        className={`sm:hidden absolute -top-1.5 -right-2.5 min-w-[15px] h-[15px] px-1 rounded-full text-[9px] font-extrabold flex items-center justify-center tabular-nums ${
                          active
                            ? 'bg-white text-[#1C6EF2]'
                            : 'bg-[#1C6EF2] text-white'
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </span>
                  <span className="sm:hidden text-[10px] leading-tight mt-0.5">
                    {item.shortLabel}
                  </span>
                  <span className="hidden sm:inline">{item.label}</span>
                  {item.badge !== undefined && (
                    <span
                      className={`hidden sm:flex min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-extrabold items-center justify-center tabular-nums ${
                        active
                          ? 'bg-white/25 text-white'
                          : 'bg-blue-100/90 text-[#1C6EF2]'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Proof Lightbox Modal */}
      {proofPreview && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Pratinjau bukti pembayaran admin"
          onClick={() => setProofPreview(null)}
          className="fixed inset-0 z-50 liquid-glass-backdrop flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-2xl w-full liquid-glass-surface rounded-[28px] p-5 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-sm font-extrabold text-slate-900">
                  Bukti Pembayaran {proofPreview.orderId}
                </p>
                {proofPreview.storagePath && (
                  <p className="text-[11px] font-semibold text-emerald-700">
                    Foto bukti transfer terlampir
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setProofPreview(null)}
                aria-label="Tutup pratinjau bukti"
                className="w-8 h-8 rounded-full bg-white/90 border border-slate-200 text-slate-700 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={proofPreview.url}
              alt={`Bukti transfer ${proofPreview.orderId}`}
              className="w-full max-h-[70dvh] object-contain rounded-xl bg-white/80"
            />
            {proofPreview.note && (
              <p className="text-xs text-slate-600 bg-white/80 border border-blue-100 rounded-xl p-3">
                Catatan pembeli: &ldquo;{proofPreview.note}&rdquo;
              </p>
            )}
          </div>
        </div>
      )}

      {/* Delete confirm dialog */}
      <LiquidGlassConfirmModal
        open={Boolean(confirmDelete)}
        title={
          confirmDelete?.kind === 'product'
            ? `Hapus ${confirmDelete.label}?`
            : confirmDelete?.kind === 'order'
              ? `Hapus Pesanan ${confirmDelete.label}?`
              : `Hapus Kode Promo ${confirmDelete?.label ?? ''}?`
        }
        description={
          confirmDelete?.kind === 'product'
            ? 'Paket Robux ini akan dihapus permanen dari katalog toko.'
            : confirmDelete?.kind === 'order'
              ? 'Data pesanan beserta foto bukti transfernya akan dihapus permanen.'
              : 'Kode promo ini akan dihapus dan tidak bisa dipakai pembeli lagi.'
        }
        confirmLabel="Ya, Hapus"
        cancelLabel="Batal"
        tone="danger"
        onCancel={() => setConfirmDelete(null)}
        onConfirm={() => {
          if (!confirmDelete) return;
          if (confirmDelete.kind === 'product') {
            void deleteProduct(confirmDelete.id);
          } else if (confirmDelete.kind === 'order') {
            void deleteOrder(confirmDelete.id);
          } else {
            void deletePromo(confirmDelete.id);
          }
          setConfirmDelete(null);
        }}
      />
    </div>
  );
}
