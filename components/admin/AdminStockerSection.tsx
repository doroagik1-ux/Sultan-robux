'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowDownLeft,
  ArrowRight,
  ArrowRightLeft,
  ArrowUpRight,
  BadgeCheck,
  BellRing,
  Check,
  CheckCircle2,
  ClipboardCopy,
  Coins,
  Eye,
  EyeOff,
  History,
  Image as ImageIcon,
  KeyRound,
  Link2,
  Loader2,
  Plus,
  Radio,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  Star,
  Trash2,
  UserCheck,
  Users,
  Wallet,
  XCircle,
} from 'lucide-react';
import { useStore } from '@/lib/store/context';
import {
  formatRobux,
  formatRupiah,
  ORDER_BADGE_LABELS,
  validateRobloxUsername,
} from '@/lib/store/logic';
import { RobloxAvatar } from '../shared/RobloxAccountVerifier';
import { AdminStockerBridgeCard } from './AdminStockerBridgeCard';
import {
  LiquidGlassConfirmModal,
  LiquidGlassSelect,
  LiquidGlassSwitch,
} from '../shared/LiquidGlassControls';
import type {
  Order,
  OrderStatus,
  RobloxVerifiedAccount,
  StockerAccount,
  StockerCookieStatus,
  StockerTransferJob,
} from '@/lib/types';

interface AdminStockerSectionProps {
  onViewProof: (proof: {
    orderId: string;
    url: string;
    note?: string;
    storagePath?: string;
  }) => void;
  onOpenOrderDetail: (orderId: string) => void;
}

const QUEUE_STATUS_STYLE: Record<OrderStatus, string> = {
  waiting_proof: 'bg-amber-50 text-amber-700 border border-amber-200/80',
  payment_received: 'bg-sky-50 text-sky-700 border border-sky-200/80',
  processing: 'bg-blue-50 text-[#1C6EF2] border border-blue-200/80',
  robux_sent: 'bg-indigo-50 text-indigo-700 border border-indigo-200/80',
  completed: 'bg-emerald-500 text-white border border-emerald-500',
};

const QUICK_TOPUP_PRESETS = [1000, 5000, 10000, 25000];

const COOKIE_STATUS_META: Record<
  StockerCookieStatus,
  { label: string; badgeClass: string }
> = {
  valid: {
    label: 'Cookie Valid',
    badgeClass: 'bg-emerald-50 text-emerald-700 border border-emerald-200/80',
  },
  pending_check: {
    label: 'Menunggu Cek Worker',
    badgeClass: 'bg-sky-50 text-sky-700 border border-sky-200/80',
  },
  expired: {
    label: 'Cookie Kedaluwarsa (401)',
    badgeClass: 'bg-rose-50 text-rose-700 border border-rose-200/80',
  },
  challenge_required: {
    label: 'Butuh Verifikasi (403)',
    badgeClass: 'bg-amber-50 text-amber-800 border border-amber-200/80',
  },
  none: {
    label: 'Mode .env Lokal',
    badgeClass: 'bg-slate-100 text-slate-600 border border-slate-200/70',
  },
};

export function AdminStockerSection({
  onViewProof,
  onOpenOrderDetail,
}: AdminStockerSectionProps) {
  const {
    orders,
    stockers,
    stockerLedger,
    stockerTransferJobs,
    stockerCryptoConfigured,
    refreshStore,
    connectStocker,
    updateStocker,
    adjustStockerStock,
    saveStockerCookie,
    deleteStockerCookie,
    runStockerJobAction,
    deleteStocker,
    assignOrderToStocker,
    reassignOrderStocker,
    completeStockerTransfer,
    showToast,
  } = useStore();

  // Live auto-refresh state (10 seconds while tab is visible)
  const [liveRefreshEnabled, setLiveRefreshEnabled] = useState(true);
  const [manualRefreshing, setManualRefreshing] = useState(false);

  // Connect new Stocker account form
  const [lookupInput, setLookupInput] = useState('');
  const [lookingUp, setLookingUp] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [verifiedRoblox, setVerifiedRoblox] =
    useState<RobloxVerifiedAccount | null>(null);
  const [label, setLabel] = useState('');
  const [initialStock, setInitialStock] = useState('10000');
  const [dailyLimitInput, setDailyLimitInput] = useState('10000');
  const [monthlyLimitInput, setMonthlyLimitInput] = useState('0');
  const [lowStockThresholdInput, setLowStockThresholdInput] = useState('1000');
  const [connectCookieInput, setConnectCookieInput] = useState('');
  const [showConnectCookie, setShowConnectCookie] = useState(false);
  const [autoAssignInput, setAutoAssignInput] = useState(true);
  const [groupId, setGroupId] = useState('');
  const [notes, setNotes] = useState('');
  const [isPrimary, setIsPrimary] = useState(true);
  const [connecting, setConnecting] = useState(false);

  // Per-order dispatch & job controls
  const [selectedStockerByOrder, setSelectedStockerByOrder] = useState<
    Record<string, string>
  >({});
  const [transferNoteByOrder, setTransferNoteByOrder] = useState<
    Record<string, string>
  >({});
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [busyJobId, setBusyJobId] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Inline quick top-up, cookie vault & threshold drawer per stocker
  const [topupTargetId, setTopupTargetId] = useState<string | null>(null);
  const [cookieDrawerId, setCookieDrawerId] = useState<string | null>(null);
  const [cookieDraftByStocker, setCookieDraftByStocker] = useState<
    Record<string, string>
  >({});
  const [showCookieDraftId, setShowCookieDraftId] = useState<string | null>(
    null
  );
  const [cookieBusyId, setCookieBusyId] = useState<string | null>(null);
  const [topupAmount, setTopupAmount] = useState('5000');
  const [topupNote, setTopupNote] = useState('');
  const [thresholdDraftByStocker, setThresholdDraftByStocker] = useState<
    Record<string, string>
  >({});
  const [topupBusy, setTopupBusy] = useState(false);
  const [thresholdBusyId, setThresholdBusyId] = useState<string | null>(null);

  useEffect(() => {
    if (!liveRefreshEnabled) return;
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void refreshStore(true);
      }
    }, 10_000);
    return () => window.clearInterval(interval);
  }, [liveRefreshEnabled, refreshStore]);

  const handleManualRefresh = async () => {
    if (manualRefreshing) return;
    setManualRefreshing(true);
    await refreshStore(true);
    setManualRefreshing(false);
  };

  // Delete confirmation modal
  const [confirmDisconnect, setConfirmDisconnect] = useState<{
    id: string;
    label: string;
  } | null>(null);

  const activeStockers = useMemo(
    () => stockers.filter((s) => s.active),
    [stockers]
  );

  const primaryStocker = useMemo(
    () =>
      activeStockers.find((s) => s.isPrimary) ??
      activeStockers[0] ??
      stockers[0] ??
      null,
    [activeStockers, stockers]
  );

  const pendingOrders = useMemo(
    () => orders.filter((o) => o.status !== 'completed'),
    [orders]
  );

  const stockerMap = useMemo(() => {
    const map = new Map<string, StockerAccount>();
    for (const s of stockers) map.set(s.id, s);
    return map;
  }, [stockers]);

  const latestJobByOrder = useMemo(() => {
    const map = new Map<string, StockerTransferJob>();
    for (const job of stockerTransferJobs) {
      if (!map.has(job.orderId)) {
        map.set(job.orderId, job);
      }
    }
    return map;
  }, [stockerTransferJobs]);

  const summary = useMemo(() => {
    const totalAvailableStock = activeStockers.reduce(
      (acc, s) => acc + s.stockBalance,
      0
    );
    const totalDispatched = stockers.reduce(
      (acc, s) => acc + s.totalDispatched,
      0
    );
    const readyToTransfer = pendingOrders.filter(
      (o) =>
        o.status === 'payment_received' ||
        o.status === 'processing' ||
        o.status === 'robux_sent'
    ).length;

    const onlineCount = activeStockers.filter((s) => s.bridgeOnline).length;
    const lowStockCount = activeStockers.filter(
      (s) => s.lowStockThreshold > 0 && s.stockBalance <= s.lowStockThreshold
    ).length;
    const waitingVerificationCount = stockerTransferJobs.filter(
      (j) => j.status === 'waiting_verification'
    ).length;

    return {
      totalAvailableStock,
      activeCount: activeStockers.length,
      totalCount: stockers.length,
      onlineCount,
      lowStockCount,
      waitingVerificationCount,
      readyToTransfer,
      totalDispatched,
    };
  }, [activeStockers, pendingOrders, stockers, stockerTransferJobs]);

  const handleCopy = async (key: string, value: string, labelText: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      showToast(`${labelText} disalin: ${value}`, 'info');
      window.setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 1800);
    } catch {
      showToast('Gagal menyalin teks ke clipboard.', 'error');
    }
  };

  const handleLookupStocker = async () => {
    const trimmed = lookupInput.trim();
    const check = validateRobloxUsername(trimmed);
    if (!check.valid) {
      setLookupError(check.error ?? 'Username Roblox tidak valid.');
      setVerifiedRoblox(null);
      return;
    }

    setLookingUp(true);
    setLookupError(null);
    setVerifiedRoblox(null);

    try {
      const res = await fetch(
        `/api/roblox/lookup?username=${encodeURIComponent(trimmed)}`,
        { cache: 'no-store' }
      );
      const data = (await res.json()) as {
        ok: boolean;
        account?: RobloxVerifiedAccount;
        error?: string;
      };

      if (!res.ok || !data.ok || !data.account) {
        setLookupError(
          data.error ?? `Akun Roblox "${trimmed}" tidak ditemukan.`
        );
        return;
      }

      if (data.account.isBanned) {
        setLookupError(
          `Akun @${data.account.username} sedang terkena moderasi/ban di Roblox.`
        );
        return;
      }

      setVerifiedRoblox(data.account);
      if (!label.trim()) {
        setLabel(
          stockers.length === 0
            ? 'Stocker Utama'
            : `Stocker #${stockers.length + 1}`
        );
      }
      showToast(
        `Akun Roblox @${data.account.username} ditemukan! Siap dihubungkan.`,
        'success'
      );
    } catch {
      setLookupError('Gagal memeriksa akun Roblox. Coba lagi sebentar.');
    } finally {
      setLookingUp(false);
    }
  };

  const handleConnectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verifiedRoblox) {
      setLookupError('Periksa dan verifikasi username Roblox Stocker terlebih dahulu.');
      return;
    }

    const parsedStock = Math.max(0, Math.round(Number(initialStock) || 0));
    const parsedDailyLimit = Math.max(
      0,
      Math.round(Number(dailyLimitInput) || 0)
    );
    const parsedMonthlyLimit = Math.max(
      0,
      Math.round(Number(monthlyLimitInput) || 0)
    );
    const parsedLowStock = Math.max(
      0,
      Math.round(Number(lowStockThresholdInput) || 0)
    );
    setConnecting(true);
    const ok = await connectStocker({
      label: label.trim() || `Stocker @${verifiedRoblox.username}`,
      robloxUsername: verifiedRoblox.username,
      robloxUserId: verifiedRoblox.id,
      robloxDisplayName: verifiedRoblox.displayName,
      robloxAvatarUrl: verifiedRoblox.avatarUrl,
      groupId: groupId.trim().replace(/\D/g, '') || undefined,
      stockBalance: parsedStock,
      dailyLimit: parsedDailyLimit,
      monthlyLimit: parsedMonthlyLimit,
      lowStockThreshold: parsedLowStock,
      autoAssignEnabled: autoAssignInput,
      robloxPlusActive: true,
      isPrimary,
      notes: notes.trim(),
      robloxCookie: connectCookieInput.trim() || undefined,
    });
    setConnecting(false);

    if (ok) {
      setLookupInput('');
      setVerifiedRoblox(null);
      setLookupError(null);
      setLabel('');
      setInitialStock('10000');
      setDailyLimitInput('10000');
      setMonthlyLimitInput('0');
      setLowStockThresholdInput('1000');
      setConnectCookieInput('');
      setShowConnectCookie(false);
      setAutoAssignInput(true);
      setGroupId('');
      setNotes('');
      setIsPrimary(false);
    }
  };

  const handleTopupSubmit = async (stockerId: string) => {
    const delta = Math.round(Number(topupAmount) || 0);
    if (!delta || delta === 0) {
      showToast('Masukkan nominal perubahan stok yang valid.', 'error');
      return;
    }
    setTopupBusy(true);
    const ok = await adjustStockerStock(stockerId, delta, topupNote.trim());
    setTopupBusy(false);
    if (ok) {
      setTopupTargetId(null);
      setTopupAmount('5000');
      setTopupNote('');
    }
  };

  const resolveOrderStockerId = (order: Order): string => {
    if (selectedStockerByOrder[order.id]) {
      return selectedStockerByOrder[order.id];
    }
    if (order.stockerId && stockerMap.has(order.stockerId)) {
      return order.stockerId;
    }
    return primaryStocker?.id ?? '';
  };

  const handleSaveLowStockThreshold = async (stocker: StockerAccount) => {
    const raw =
      thresholdDraftByStocker[stocker.id] ?? String(stocker.lowStockThreshold);
    const parsed = Math.max(0, Math.min(10_000_000, Math.round(Number(raw) || 0)));
    setThresholdBusyId(stocker.id);
    await updateStocker(stocker.id, { lowStockThreshold: parsed });
    setThresholdBusyId(null);
  };

  const handleAssignOrder = async (order: Order) => {
    const stockerId = resolveOrderStockerId(order);
    if (!stockerId) {
      showToast('Hubungkan dan pilih akun Stocker terlebih dahulu.', 'error');
      return;
    }
    setBusyOrderId(order.id);
    await assignOrderToStocker(order.id, stockerId);
    setBusyOrderId(null);
  };

  const handleReassignOrder = async (order: Order) => {
    const stockerId = resolveOrderStockerId(order);
    if (!stockerId) {
      showToast('Pilih akun Stocker tujuan terlebih dahulu.', 'error');
      return;
    }
    setBusyOrderId(order.id);
    const ok = await reassignOrderStocker(order.id, stockerId);
    setBusyOrderId(null);
    if (ok) {
      setSelectedStockerByOrder((prev) => {
        const next = { ...prev };
        delete next[order.id];
        return next;
      });
    }
  };

  const handleCompleteTransfer = async (order: Order) => {
    const stockerId = resolveOrderStockerId(order);
    if (!stockerId) {
      showToast('Pilih akun Stocker pengirim terlebih dahulu.', 'error');
      return;
    }
    setBusyOrderId(order.id);
    const ok = await completeStockerTransfer(
      order.id,
      stockerId,
      transferNoteByOrder[order.id]?.trim() || undefined
    );
    setBusyOrderId(null);
    if (ok) {
      setTransferNoteByOrder((prev) => {
        const next = { ...prev };
        delete next[order.id];
        return next;
      });
    }
  };

  const handleSaveCookie = async (stockerId: string) => {
    const raw = (cookieDraftByStocker[stockerId] ?? '').trim();
    if (!raw) {
      showToast('Tempel nilai cookie .ROBLOSECURITY terlebih dahulu.', 'error');
      return;
    }
    setCookieBusyId(stockerId);
    const ok = await saveStockerCookie(stockerId, raw);
    setCookieBusyId(null);
    if (ok) {
      setCookieDraftByStocker((prev) => {
        const next = { ...prev };
        delete next[stockerId];
        return next;
      });
      setShowCookieDraftId((prev) => (prev === stockerId ? null : prev));
    }
  };

  const handleDeleteCookie = async (stockerId: string) => {
    setCookieBusyId(stockerId);
    await deleteStockerCookie(stockerId);
    setCookieBusyId(null);
  };

  const handleJobAction = async (
    jobId: string,
    action: 'confirm_manual' | 'abandon' | 'retry',
    orderId?: string
  ) => {
    setBusyJobId(jobId);
    await runStockerJobAction(
      jobId,
      action,
      orderId ? transferNoteByOrder[orderId]?.trim() || undefined : undefined
    );
    setBusyJobId(null);
  };

  const stockerSelectOptions = useMemo(
    () =>
      activeStockers.map((s) => ({
        value: s.id,
        label: `${s.label} (@${s.robloxUsername})${s.bridgeOnline ? ' · Worker Online' : ''}`,
        description: `Sisa stok ${s.stockBalance.toLocaleString('id-ID')} R$${s.bridgeOnline ? ` · ${s.workerLabel || 'Worker Online'}` : ' · Worker Offline'}${s.isPrimary ? ' · Utama' : ''}`,
      })),
    [activeStockers]
  );

  return (
    <div className="space-y-5" data-testid="admin-stocker-section">
      {/* 0. Live Worker Status & 10s Auto-Refresh Bar */}
      <section className="glass-card rounded-[24px] px-4 py-3.5 sm:px-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 min-w-0">
          <span
            className={`inline-flex items-center gap-2 text-xs font-extrabold px-3 py-1.5 rounded-full border ${
              summary.onlineCount > 0
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200/80'
                : 'bg-amber-50 text-amber-800 border-amber-200/80'
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                summary.onlineCount > 0
                  ? 'bg-emerald-500 animate-pulse'
                  : 'bg-amber-500'
              }`}
            />
            <span>
              {summary.onlineCount > 0
                ? `${summary.onlineCount}/${summary.activeCount} Stocker Worker Online`
                : 'Belum Ada Worker Termux/Lokal Online'}
            </span>
          </span>

          {summary.waitingVerificationCount > 0 && (
            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold px-3 py-1.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300">
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>
                {summary.waitingVerificationCount} Transfer Perlu Verifikasi
              </span>
            </span>
          )}

          {summary.lowStockCount > 0 && (
            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold px-3 py-1.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200/80">
              <BellRing className="w-3.5 h-3.5" />
              <span>{summary.lowStockCount} Akun Stok Menipis</span>
            </span>
          )}
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="inline-flex items-center gap-2">
            <Radio
              className={`w-3.5 h-3.5 ${
                liveRefreshEnabled ? 'text-[#1C6EF2]' : 'text-slate-400'
              }`}
            />
            <span className="text-xs font-bold text-slate-600">
              Auto-Refresh 10d
            </span>
            <LiquidGlassSwitch
              ariaLabel="Aktifkan auto-refresh status Stocker tiap 10 detik"
              checked={liveRefreshEnabled}
              onChange={setLiveRefreshEnabled}
            />
          </div>

          <button
            type="button"
            onClick={() => void handleManualRefresh()}
            disabled={manualRefreshing}
            aria-label="Segarkan antrean dan status Stocker"
            className="h-9 px-3 rounded-xl bg-blue-50 hover:bg-blue-100 text-[#1C6EF2] text-xs font-extrabold inline-flex items-center gap-1.5 disabled:opacity-55 cursor-pointer"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${manualRefreshing ? 'animate-spin' : ''}`}
            />
            <span className="hidden sm:inline">Segarkan</span>
          </button>
        </div>
      </section>

      {/* 1. Stocker KPI Summary */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
        <div className="glass-card rounded-[24px] p-4 sm:p-5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-500">
              Stok Robux Aktif
            </span>
            <div className="w-9 h-9 rounded-xl bg-blue-50 border border-blue-100 text-[#1C6EF2] flex items-center justify-center shrink-0">
              <Coins className="w-4 h-4" strokeWidth={1.9} />
            </div>
          </div>
          <div>
            <p className="text-xl sm:text-2xl font-extrabold text-slate-900 tabular-nums tracking-tight">
              {summary.totalAvailableStock.toLocaleString('id-ID')} R$
            </p>
            <p className="text-[11px] font-semibold text-slate-500 mt-0.5">
              Siap untuk transfer Robux
            </p>
          </div>
        </div>

        <div className="glass-card rounded-[24px] p-4 sm:p-5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-500">
              Akun Stocker
            </span>
            <div className="w-9 h-9 rounded-xl bg-indigo-50 border border-indigo-100 text-indigo-600 flex items-center justify-center shrink-0">
              <Users className="w-4 h-4" strokeWidth={1.9} />
            </div>
          </div>
          <div>
            <p className="text-xl sm:text-2xl font-extrabold text-slate-900 tabular-nums tracking-tight">
              {summary.activeCount}/{summary.totalCount} Aktif
            </p>
            <p className="text-[11px] font-semibold text-slate-500 mt-0.5 truncate">
              {primaryStocker
                ? `Utama: @${primaryStocker.robloxUsername}`
                : 'Belum ada akun terhubung'}
            </p>
          </div>
        </div>

        <div className="glass-card rounded-[24px] p-4 sm:p-5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-500">
              Antrean Transfer
            </span>
            <div className="w-9 h-9 rounded-xl bg-amber-50 border border-amber-100 text-amber-600 flex items-center justify-center shrink-0">
              <Send className="w-4 h-4" strokeWidth={1.9} />
            </div>
          </div>
          <div>
            <p className="text-xl sm:text-2xl font-extrabold text-slate-900 tabular-nums tracking-tight">
              {pendingOrders.length} Order
            </p>
            <p className="text-[11px] font-semibold text-amber-700 mt-0.5">
              {summary.readyToTransfer} siap dieksekusi Stocker
            </p>
          </div>
        </div>

        <div className="glass-card rounded-[24px] p-4 sm:p-5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-500">
              Total Ditransfer
            </span>
            <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-100 text-emerald-600 flex items-center justify-center shrink-0">
              <Wallet className="w-4 h-4" strokeWidth={1.9} />
            </div>
          </div>
          <div>
            <p className="text-xl sm:text-2xl font-extrabold text-slate-900 tabular-nums tracking-tight">
              {summary.totalDispatched.toLocaleString('id-ID')} R$
            </p>
            <p className="text-[11px] font-semibold text-emerald-600 mt-0.5">
              Tercatat otomatis di mutasi
            </p>
          </div>
        </div>
      </section>

      {/* 2. Alur Transfer Robux Stocker (4-Step Banner) */}
      <section className="glass-card rounded-[24px] p-4 sm:p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
          <div>
            <h2 className="text-sm sm:text-base font-extrabold text-slate-900">
              Alur Pengiriman Transfer Robux (1 Dashboard)
            </h2>
            <p className="text-xs text-slate-500">
              Webhook doit.id lunas langsung masuk antrean Worker Termux/PC (0% fee, anti kirim dobel).
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold text-[#1C6EF2] bg-blue-50 border border-blue-100 px-3 py-1 rounded-full self-start sm:self-center shrink-0">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Worker Otomatis · 0% Fee Terima Bersih</span>
          </span>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
          {[
            { step: '01', title: 'Pembeli Bayar', sub: 'Lunas otomatis via doit.id / bukti' },
            { step: '02', title: 'Masuk Antrean DB', sub: 'Auto-assign Stocker online & lock' },
            { step: '03', title: 'Worker Kirim 0%', sub: 'Termux/PC kirim langsung ke Roblox' },
            { step: '04', title: 'Selesai Otomatis', sub: 'Stok terpotong & notif pembeli' },
          ].map((item) => (
            <div
              key={item.step}
              className="rounded-2xl liquid-glass-input px-3 py-2.5 flex items-start gap-2.5"
            >
              <span className="w-6 h-6 rounded-lg bg-blue-50 text-[#1C6EF2] text-[10px] font-extrabold flex items-center justify-center shrink-0 mt-0.5">
                {item.step}
              </span>
              <div className="min-w-0">
                <p className="text-xs font-extrabold text-slate-900 leading-tight">
                  {item.title}
                </p>
                <p className="text-[11px] text-slate-500 leading-snug mt-0.5">
                  {item.sub}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 3. Antrean Transfer Robux Stocker */}
      <section className="glass-card rounded-[26px] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-extrabold text-slate-900">
              Antrean Transfer Stocker
            </h2>
            <p className="text-xs text-slate-500">
              Pesanan aktif yang menunggu konfirmasi bayar atau pengiriman Transfer Robux
            </p>
          </div>
          <span className="text-xs font-extrabold text-[#1C6EF2] bg-blue-50 px-3 py-1 rounded-full tabular-nums">
            {pendingOrders.length} Pesanan Aktif
          </span>
        </div>

        {activeStockers.length === 0 && (
          <div className="rounded-2xl bg-amber-50/90 border border-amber-200/80 p-4 flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div className="text-xs text-amber-900 space-y-0.5">
              <p className="font-extrabold">
                Belum ada Akun Stocker Roblox yang aktif
              </p>
              <p className="text-amber-800/90">
                Hubungkan minimal 1 akun Stocker Roblox pada form di bawah terlebih dahulu untuk mulai mengonfirmasi dan mencatat transfer Robux.
              </p>
            </div>
          </div>
        )}

        {pendingOrders.length === 0 ? (
          <div className="rounded-2xl bg-blue-50/50 border border-blue-100 p-8 text-center space-y-1.5">
            <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto" />
            <p className="text-sm font-extrabold text-slate-900">
              Tidak ada antrean transfer yang tertunda
            </p>
            <p className="text-xs text-slate-500">
              Pesanan baru yang masuk dari pembeli akan langsung muncul di sini untuk diproses Stocker.
            </p>
          </div>
        ) : (
          <div className="space-y-3.5">
            {pendingOrders.map((order) => {
              const chosenStockerId = resolveOrderStockerId(order);
              const chosenStocker = chosenStockerId
                ? stockerMap.get(chosenStockerId) ?? null
                : null;
              const stockEnough =
                chosenStocker !== null &&
                chosenStocker.stockBalance >= order.robuxAmount;
              const isReadyForTransfer =
                order.status === 'processing' || order.status === 'robux_sent';
              const isBusy = busyOrderId === order.id;
              const isStockerChanged =
                isReadyForTransfer &&
                Boolean(chosenStockerId) &&
                chosenStockerId !== (order.stockerId ?? '');
              const assignedStockerObj = order.stockerId
                ? stockerMap.get(order.stockerId) ?? null
                : null;
              const activeJob = latestJobByOrder.get(order.id) ?? null;
              const isJobBusy = Boolean(activeJob && busyJobId === activeJob.id);
              const canSafeRetry =
                activeJob?.status === 'failed' &&
                !activeJob.processAttempted &&
                !activeJob.robloxTransferId;

              return (
                <article
                  key={order.id}
                  data-testid={`stocker-queue-order-${order.id}`}
                  className="rounded-[22px] liquid-glass-input p-4 space-y-3.5"
                >
                  {/* Order Top Info */}
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <RobloxAvatar
                        avatarUrl={order.robloxAvatarUrl}
                        username={order.robloxUsername}
                        size="md"
                      />
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-sm font-mono font-extrabold text-slate-900">
                            {order.id}
                          </span>
                          <span
                            className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${QUEUE_STATUS_STYLE[order.status]}`}
                          >
                            {ORDER_BADGE_LABELS[order.status]}
                          </span>
                          {order.stockerUsername && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200/70">
                              <span
                                className={`w-1.5 h-1.5 rounded-full ${
                                  assignedStockerObj?.bridgeOnline
                                    ? 'bg-emerald-500 animate-pulse'
                                    : 'bg-slate-400'
                                }`}
                              />
                              <span>
                                Stocker: @{order.stockerUsername}
                                {assignedStockerObj?.bridgeOnline
                                  ? ' · Online'
                                  : ' · Offline'}
                              </span>
                            </span>
                          )}
                          {order.autoAssignedAt && (
                            <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200/80">
                              Auto-Assign · doit.id
                            </span>
                          )}
                        </div>

                        <p className="text-sm font-extrabold text-slate-900">
                          Transfer{' '}
                          <span className="text-[#1C6EF2] tabular-nums">
                            {formatRobux(order.robuxAmount)}
                          </span>{' '}
                          ke <strong>@{order.robloxUsername}</strong>
                        </p>

                        <p className="text-xs text-slate-500 tabular-nums">
                          Total bayar: <strong className="text-slate-700">{formatRupiah(order.totalPrice)}</strong> · User ID:{' '}
                          <span className="font-mono">{order.robloxUserId}</span> · {order.createdAt}
                        </p>

                        <div className="flex flex-wrap items-center gap-1.5 pt-0.5 text-[11px] tabular-nums">
                          <span className="px-2 py-0.5 rounded-lg bg-blue-50/90 text-[#1C6EF2] font-bold">
                            Pembeli terima bersih 100%: {order.robuxAmount.toLocaleString('id-ID')} R$ (0% Fee)
                          </span>
                          {activeJob?.status === 'queued' && (
                            <span className="px-2 py-0.5 rounded-lg bg-sky-50 text-sky-700 border border-sky-200/80 font-bold">
                              Dalam Antrean Worker
                            </span>
                          )}
                          {activeJob?.status === 'processing' && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-blue-100 text-[#1C6EF2] font-extrabold">
                              <Loader2 className="w-3 h-3 animate-spin" />
                              <span>Sedang Dikirim Worker...</span>
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {order.proof?.imageDataUrl && (
                        <button
                          type="button"
                          onClick={() =>
                            onViewProof({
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
                        onClick={() => onOpenOrderDetail(order.id)}
                        className="px-3 py-2 rounded-xl bg-white/90 border border-slate-200/80 text-slate-700 hover:bg-slate-50 text-xs font-bold cursor-pointer"
                      >
                        Detail
                      </button>
                    </div>
                  </div>

                  {/* Worker Job Alert Panel: WAITING_VERIFICATION or FAILED */}
                  {activeJob?.status === 'waiting_verification' && (
                    <div
                      data-testid={`job-waiting-${activeJob.id}`}
                      className="rounded-2xl bg-amber-50/95 border border-amber-300 p-3.5 space-y-2.5"
                    >
                      <div className="flex items-start gap-2.5">
                        <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                        <div className="min-w-0 space-y-0.5">
                          <p className="text-xs font-extrabold text-amber-950">
                            Menunggu Verifikasi Manual: Cek My Transactions di Roblox
                          </p>
                          <p className="text-[11px] font-semibold text-amber-900 leading-relaxed">
                            {activeJob.lastError ||
                              'Status transfer belum pasti. Jangan kirim ulang sebelum memastikan transaksi di My Transactions.'}
                          </p>
                          {activeJob.robloxTransferId && (
                            <p className="text-[11px] font-mono font-bold text-amber-800">
                              Ref Roblox: {activeJob.robloxTransferId}
                            </p>
                          )}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          type="button"
                          disabled={isJobBusy}
                          onClick={() =>
                            void handleJobAction(
                              activeJob.id,
                              'confirm_manual',
                              order.id
                            )
                          }
                          className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                        >
                          {isJobBusy ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          )}
                          <span>Konfirmasi Terkirim</span>
                        </button>
                        <button
                          type="button"
                          disabled={isJobBusy}
                          onClick={() =>
                            void handleJobAction(activeJob.id, 'abandon')
                          }
                          className="px-3.5 py-2 rounded-xl bg-white hover:bg-rose-50 border border-rose-200 text-rose-700 text-xs font-extrabold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>Tandai Batal (Belum Masuk)</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {activeJob?.status === 'failed' && (
                    <div
                      data-testid={`job-failed-${activeJob.id}`}
                      className="rounded-2xl bg-rose-50/90 border border-rose-200 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                    >
                      <div className="flex items-start gap-2 min-w-0">
                        <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                        <div className="min-w-0">
                          <p className="text-xs font-extrabold text-rose-900">
                            Pengiriman Otomatis Gagal (Percobaan #{activeJob.attempts})
                          </p>
                          <p className="text-[11px] font-semibold text-rose-800 leading-snug mt-0.5">
                            {activeJob.lastError || 'Roblox menolak transfer.'}
                          </p>
                        </div>
                      </div>
                      {canSafeRetry && (
                        <button
                          type="button"
                          disabled={isJobBusy}
                          onClick={() =>
                            void handleJobAction(activeJob.id, 'retry')
                          }
                          className="px-3.5 py-2 rounded-xl bg-white hover:bg-blue-50 border border-blue-200 text-[#1C6EF2] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 disabled:opacity-50 shrink-0 cursor-pointer"
                        >
                          {isJobBusy ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <RotateCcw className="w-3.5 h-3.5" />
                          )}
                          <span>Kirim Ulang (Retry)</span>
                        </button>
                      )}
                    </div>
                  )}

                  {/* Stocker Selector & Execution Bar */}
                  <div className="rounded-2xl bg-white/85 border border-blue-100/90 p-3.5 space-y-3">
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                      <div className="md:col-span-6">
                        <label className="block text-[11px] font-bold text-slate-500 mb-1">
                          Akun Stocker Pengirim
                        </label>
                        {stockerSelectOptions.length > 0 ? (
                          <LiquidGlassSelect
                            ariaLabel={`Pilih akun Stocker untuk ${order.id}`}
                            value={chosenStockerId}
                            onChange={(val) =>
                              setSelectedStockerByOrder((prev) => ({
                                ...prev,
                                [order.id]: val,
                              }))
                            }
                            options={stockerSelectOptions}
                          />
                        ) : (
                          <div className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2.5 text-xs font-semibold text-slate-400">
                            Hubungkan akun Stocker terlebih dahulu di bawah
                          </div>
                        )}
                      </div>

                      {!isReadyForTransfer ? (
                        <div className="md:col-span-6 flex items-center justify-end">
                          <button
                            type="button"
                            disabled={
                              isBusy || !chosenStocker || !stockEnough
                            }
                            onClick={() => void handleAssignOrder(order)}
                            className="w-full md:w-auto btn-primary-blue h-11 px-5 rounded-xl text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
                          >
                            {isBusy ? (
                              <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                              <UserCheck className="w-4 h-4" />
                            )}
                            <span>Konfirmasi Bayar & Siapkan Transfer</span>
                          </button>
                        </div>
                      ) : (
                        <div className="md:col-span-6 flex flex-wrap items-center gap-2 md:justify-end">
                          {isStockerChanged && chosenStocker && (
                            <button
                              type="button"
                              disabled={isBusy || !stockEnough}
                              onClick={() => void handleReassignOrder(order)}
                              className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                            >
                              {isBusy ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <ArrowRightLeft className="w-3.5 h-3.5" />
                              )}
                              <span>Pindah ke @{chosenStocker.robloxUsername}</span>
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() =>
                              void handleCopy(
                                `user-${order.id}`,
                                order.robloxUsername,
                                'Username pembeli'
                              )
                            }
                            className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200/80 text-slate-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            {copiedKey === `user-${order.id}` ? (
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                            ) : (
                              <ClipboardCopy className="w-3.5 h-3.5" />
                            )}
                            <span>Salin @{order.robloxUsername}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              void handleCopy(
                                `amt-${order.id}`,
                                String(order.robuxAmount),
                                'Nominal Robux'
                              )
                            }
                            className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200/80 text-slate-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer tabular-nums"
                          >
                            {copiedKey === `amt-${order.id}` ? (
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                            ) : (
                              <ClipboardCopy className="w-3.5 h-3.5" />
                            )}
                            <span>Salin {order.robuxAmount}</span>
                          </button>
                        </div>
                      )}
                    </div>

                    {chosenStocker && !stockEnough && (
                      <div className="rounded-xl bg-rose-50 border border-rose-200/80 px-3 py-2 flex items-center justify-between gap-2 text-xs font-bold text-rose-700">
                        <span>
                          Saldo @{chosenStocker.robloxUsername} ({chosenStocker.stockBalance.toLocaleString('id-ID')} R$) kurang untuk kirim {order.robuxAmount.toLocaleString('id-ID')} R$.
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setTopupTargetId(chosenStocker.id);
                            setTopupAmount(
                              String(
                                Math.max(
                                  1000,
                                  order.robuxAmount - chosenStocker.stockBalance
                                )
                              )
                            );
                          }}
                          className="px-2.5 py-1 rounded-lg bg-white text-rose-700 border border-rose-200 hover:bg-rose-100 shrink-0 cursor-pointer"
                        >
                          + Isi Stok
                        </button>
                      </div>
                    )}

                    {isReadyForTransfer && (
                      <div className="pt-2 border-t border-blue-100/80 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                        <input
                          type="text"
                          value={transferNoteByOrder[order.id] ?? ''}
                          onChange={(e) =>
                            setTransferNoteByOrder((prev) => ({
                              ...prev,
                              [order.id]: e.target.value,
                            }))
                          }
                          placeholder="Catatan transfer opsional (misal: sudah dikirim via Transfer Robux)"
                          className="flex-1 rounded-xl liquid-glass-input px-3 py-2.5 text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                        <button
                          type="button"
                          disabled={isBusy || !chosenStocker || !stockEnough}
                          onClick={() => void handleCompleteTransfer(order)}
                          className="h-10 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 disabled:opacity-50 shrink-0 transition-colors cursor-pointer"
                        >
                          {isBusy ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <CheckCircle2 className="w-4 h-4" />
                          )}
                          <span>
                            Transfer Selesai (-{order.robuxAmount.toLocaleString('id-ID')} R$)
                          </span>
                        </button>
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* 4. Hubungkan Akun Stocker + Daftar Stocker & Mutasi */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Form Hubungkan Akun Stocker */}
        <form
          onSubmit={handleConnectSubmit}
          noValidate
          className="lg:col-span-5 glass-card rounded-[26px] p-5 space-y-4 lg:sticky lg:top-6"
        >
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-50 border border-blue-100 text-[#1C6EF2] flex items-center justify-center shrink-0">
              <Link2 className="w-4 h-4" strokeWidth={2} />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-slate-900">
                Hubungkan Akun Stocker
              </h2>
              <p className="text-[11px] text-slate-500">
                Verifikasi akun Roblox resmi pengirim stok Robux
              </p>
            </div>
          </div>

          {/* Lookup Roblox username */}
          <div>
            <label
              htmlFor="stocker-roblox-username"
              className="block text-xs font-bold text-slate-600 mb-1"
            >
              Username Roblox Stocker
            </label>
            <div className="flex items-center gap-2">
              <input
                id="stocker-roblox-username"
                type="text"
                value={lookupInput}
                onChange={(e) => {
                  setLookupInput(e.target.value);
                  setLookupError(null);
                  if (
                    verifiedRoblox &&
                    e.target.value.trim().toLowerCase() !==
                      verifiedRoblox.username.toLowerCase()
                  ) {
                    setVerifiedRoblox(null);
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void handleLookupStocker();
                  }
                }}
                placeholder="Contoh: SultanStockerID"
                className="flex-1 min-w-0 rounded-xl liquid-glass-input px-3 py-2.5 text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <button
                type="button"
                onClick={() => void handleLookupStocker()}
                disabled={lookingUp || !lookupInput.trim()}
                className="h-[42px] px-3.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-[#1C6EF2] text-xs font-extrabold inline-flex items-center gap-1.5 disabled:opacity-50 shrink-0 cursor-pointer"
              >
                {lookingUp ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Search className="w-4 h-4" />
                )}
                <span>Cek Akun</span>
              </button>
            </div>

            {lookupError && (
              <p className="text-xs font-semibold text-rose-600 mt-1.5 flex items-center gap-1">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{lookupError}</span>
              </p>
            )}

            {verifiedRoblox && (
              <div className="mt-2.5 rounded-2xl bg-emerald-50/85 border border-emerald-200/80 p-3 flex items-center gap-3">
                <RobloxAvatar
                  avatarUrl={verifiedRoblox.avatarUrl}
                  username={verifiedRoblox.username}
                  size="sm"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1">
                    <p className="text-xs font-extrabold text-slate-900 truncate">
                      {verifiedRoblox.displayName}
                    </p>
                    <BadgeCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  </div>
                  <p className="text-[11px] font-semibold text-emerald-700 truncate">
                    @{verifiedRoblox.username} · ID: {verifiedRoblox.id}
                  </p>
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="stocker-label"
                className="block text-xs font-bold text-slate-600 mb-1"
              >
                Label Akun
              </label>
              <input
                id="stocker-label"
                type="text"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="Stocker Utama"
                className="w-full rounded-xl liquid-glass-input px-3 py-2.5 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label
                htmlFor="stocker-initial-stock"
                className="block text-xs font-bold text-slate-600 mb-1"
              >
                Saldo Stok Awal (R$)
              </label>
              <input
                id="stocker-initial-stock"
                type="number"
                min={0}
                value={initialStock}
                onChange={(e) => setInitialStock(e.target.value)}
                placeholder="10000"
                className="w-full rounded-xl liquid-glass-input px-3 py-2.5 text-sm font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="stocker-daily-limit"
                className="block text-xs font-bold text-slate-600 mb-1"
              >
                Limit Harian (R$/hari)
              </label>
              <input
                id="stocker-daily-limit"
                type="number"
                min={0}
                value={dailyLimitInput}
                onChange={(e) => setDailyLimitInput(e.target.value)}
                placeholder="10000 (0 = tanpa batas)"
                className="w-full rounded-xl liquid-glass-input px-3 py-2.5 text-sm font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label
                htmlFor="stocker-monthly-limit"
                className="block text-xs font-bold text-slate-600 mb-1"
              >
                Limit Bulanan (R$/bulan)
              </label>
              <input
                id="stocker-monthly-limit"
                type="number"
                min={0}
                value={monthlyLimitInput}
                onChange={(e) => setMonthlyLimitInput(e.target.value)}
                placeholder="0 = ikut limit Roblox"
                className="w-full rounded-xl liquid-glass-input px-3 py-2.5 text-sm font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          <div className="rounded-xl liquid-glass-input px-3.5 py-2.5 flex items-center justify-between gap-2">
            <div>
              <p className="text-xs font-bold text-slate-800">Auto-Assign</p>
              <p className="text-[10px] text-slate-500 leading-tight">
                Otomatis masuk antrean Worker saat doit.id lunas
              </p>
            </div>
            <LiquidGlassSwitch
              ariaLabel="Ikut rotasi auto-assign saat pembayaran lunas"
              checked={autoAssignInput}
              onChange={setAutoAssignInput}
            />
          </div>

          {/* Optional Write-Only Cookie Input when connecting */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <label
                htmlFor="stocker-connect-cookie"
                className="block text-xs font-bold text-slate-600"
              >
                Cookie <code className="font-mono">.ROBLOSECURITY</code>{' '}
                <span className="text-slate-400 font-medium">(Opsional)</span>
              </label>
              <span className="text-[10px] font-bold text-emerald-700">
                AES-256-GCM · Write-Only
              </span>
            </div>
            <div className="relative">
              <input
                id="stocker-connect-cookie"
                type={showConnectCookie ? 'text' : 'password'}
                autoComplete="off"
                spellCheck={false}
                disabled={!stockerCryptoConfigured}
                value={connectCookieInput}
                onChange={(e) => setConnectCookieInput(e.target.value)}
                placeholder={
                  stockerCryptoConfigured
                    ? 'Tempel value .ROBLOSECURITY (atau kosongkan jika pakai .env lokal Termux)'
                    : 'Set STOCKER_COOKIE_ENCRYPTION_KEY di server untuk aktifkan form ini'
                }
                className="w-full rounded-xl liquid-glass-input pl-3 pr-10 py-2.5 text-xs font-mono font-semibold text-slate-900 placeholder:font-sans placeholder:text-slate-400 disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <button
                type="button"
                onClick={() => setShowConnectCookie((prev) => !prev)}
                aria-label="Tampilkan atau sembunyikan cookie"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                {showConnectCookie ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="stocker-low-stock"
                className="block text-xs font-bold text-slate-600 mb-1"
              >
                Peringatan Stok Menipis (R$)
              </label>
              <input
                id="stocker-low-stock"
                type="number"
                min={0}
                value={lowStockThresholdInput}
                onChange={(e) => setLowStockThresholdInput(e.target.value)}
                placeholder="1000 (0 = nonaktif)"
                className="w-full rounded-xl liquid-glass-input px-3 py-2.5 text-sm font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label
                htmlFor="stocker-group-id"
                className="block text-xs font-bold text-slate-600 mb-1"
              >
                Group ID Roblox <span className="text-slate-400 font-medium">(Opsional)</span>
              </label>
              <input
                id="stocker-group-id"
                type="text"
                inputMode="numeric"
                value={groupId}
                onChange={(e) => setGroupId(e.target.value.replace(/\D/g, ''))}
                placeholder="Contoh: 34129876"
                className="w-full rounded-xl liquid-glass-input px-3 py-2.5 text-sm font-mono font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="stocker-notes"
              className="block text-xs font-bold text-slate-600 mb-1"
            >
              Catatan Internal <span className="text-slate-400 font-medium">(Opsional)</span>
            </label>
            <input
              id="stocker-notes"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Misal: Akun khusus order harian & transfer cepat"
              className="w-full rounded-xl liquid-glass-input px-3 py-2.5 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div className="rounded-xl liquid-glass-input px-3.5 py-2.5 flex items-center justify-between gap-2">
            <div>
              <p className="text-xs font-bold text-slate-800">
                Jadikan Stocker Utama
              </p>
              <p className="text-[11px] text-slate-500">
                Otomatis dipilih duluan saat ada pesanan masuk
              </p>
            </div>
            <LiquidGlassSwitch
              ariaLabel="Jadikan akun Stocker utama"
              checked={isPrimary}
              onChange={setIsPrimary}
            />
          </div>

          <button
            type="submit"
            disabled={!verifiedRoblox || connecting}
            className="w-full btn-primary-blue h-12 rounded-full text-white text-sm font-extrabold flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
          >
            {connecting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Plus className="w-4 h-4" />
            )}
            <span>Hubungkan Akun Stocker</span>
          </button>
        </form>

        {/* Right Column: Connected Stockers + Stock Ledger */}
        <div className="lg:col-span-7 space-y-5">
          {/* Connected Stockers List */}
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2 px-1">
              <h2 className="text-sm font-extrabold text-slate-900">
                Akun Stocker Terhubung ({stockers.length})
              </h2>
              <span className="text-[11px] font-semibold text-slate-500">
                Stok terpotong otomatis saat transfer selesai
              </span>
            </div>

            {stockers.length === 0 ? (
              <div className="glass-card rounded-[24px] p-8 text-center space-y-2">
                <Users className="w-8 h-8 text-blue-300 mx-auto" />
                <p className="text-sm font-extrabold text-slate-800">
                  Belum ada akun Stocker terhubung
                </p>
                <p className="text-xs text-slate-500 max-w-sm mx-auto">
                  Masukkan username Roblox akun pengirim stok di form sebelah kiri untuk mulai menghubungkan dan memantau saldo Robux.
                </p>
              </div>
            ) : (
              stockers.map((stocker) => {
                const isTopupOpen = topupTargetId === stocker.id;
                const isCookieOpen = cookieDrawerId === stocker.id;
                const cookieMeta = COOKIE_STATUS_META[stocker.cookieStatus ?? 'none'];
                const isLowStock =
                  stocker.lowStockThreshold > 0 &&
                  stocker.stockBalance <= stocker.lowStockThreshold;
                return (
                  <div
                    key={stocker.id}
                    className={`glass-card rounded-[24px] p-4 sm:p-5 space-y-3.5 ${
                      stocker.isPrimary ? 'ring-2 ring-[#1C6EF2]/40' : ''
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <RobloxAvatar
                          avatarUrl={stocker.robloxAvatarUrl}
                          username={stocker.robloxUsername}
                          size="md"
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="text-sm font-extrabold text-slate-900 truncate">
                              {stocker.label}
                            </p>
                            {stocker.isPrimary && (
                              <span className="inline-flex items-center gap-1 text-[10px] font-extrabold bg-blue-50 text-[#1C6EF2] border border-blue-200/70 px-2 py-0.5 rounded-full">
                                <Star className="w-2.5 h-2.5 fill-current" />
                                <span>Utama</span>
                              </span>
                            )}
                            <span
                              className={`inline-flex items-center gap-1 text-[10px] font-extrabold px-2 py-0.5 rounded-full ${
                                stocker.bridgeOnline
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200/80'
                                  : 'bg-slate-100 text-slate-500'
                              }`}
                            >
                              <span
                                className={`w-1.5 h-1.5 rounded-full ${
                                  stocker.bridgeOnline
                                    ? 'bg-emerald-500 animate-pulse'
                                    : 'bg-slate-400'
                                }`}
                              />
                              <span>
                                {stocker.bridgeOnline
                                  ? stocker.workerLabel || 'Worker Online'
                                  : 'Worker Offline'}
                              </span>
                            </span>
                            <span
                              className={`inline-flex items-center gap-1 text-[10px] font-extrabold px-2 py-0.5 rounded-full ${cookieMeta.badgeClass}`}
                            >
                              <KeyRound className="w-2.5 h-2.5" />
                              <span>{cookieMeta.label}</span>
                            </span>
                            {isLowStock && (
                              <span className="inline-flex items-center gap-1 text-[10px] font-extrabold bg-amber-50 text-amber-700 border border-amber-200/80 px-2 py-0.5 rounded-full">
                                <BellRing className="w-2.5 h-2.5" />
                                <span>Stok Menipis</span>
                              </span>
                            )}
                            {!stocker.active && (
                              <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-rose-50 text-rose-600">
                                Nonaktif
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-500 mt-0.5 truncate">
                            <strong>@{stocker.robloxUsername}</strong> · ID:{' '}
                            <span className="font-mono">{stocker.robloxUserId}</span>
                            {stocker.lastBridgeSeenAt && (
                              <span>
                                {' '}
                                · Terlihat {stocker.lastBridgeSeenAt}
                              </span>
                            )}
                          </p>
                          {stocker.cookieLastError && (
                            <p className="text-[11px] font-semibold text-rose-600 mt-0.5">
                              {stocker.cookieLastError}
                            </p>
                          )}
                          {stocker.notes && (
                            <p className="text-[11px] text-slate-400 truncate mt-0.5">
                              {stocker.notes}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="text-left sm:text-right shrink-0">
                        <p className="text-[11px] font-bold text-slate-400">
                          Saldo Stok
                        </p>
                        <p className="text-xl font-extrabold text-[#1C6EF2] tabular-nums leading-tight">
                          {stocker.stockBalance.toLocaleString('id-ID')} R$
                        </p>
                        {stocker.lastLiveBalance !== undefined && (
                          <p className="text-[11px] font-bold text-indigo-600 tabular-nums">
                            Saldo Live Roblox: {stocker.lastLiveBalance.toLocaleString('id-ID')} R$
                          </p>
                        )}
                        <p className="text-[11px] font-semibold text-emerald-600 tabular-nums">
                          Terkirim: {stocker.totalDispatched.toLocaleString('id-ID')} R$
                          {stocker.reservedBalance > 0
                            ? ` · Tertahan: ${stocker.reservedBalance.toLocaleString('id-ID')} R$`
                            : ''}
                        </p>
                      </div>
                    </div>

                    {/* WIB Daily & Monthly Limit Progress + Auto-Assign Toggle */}
                    <div className="rounded-2xl bg-blue-50/55 border border-blue-100/80 px-3.5 py-2.5 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 tabular-nums">
                          <span className="font-bold text-slate-700">
                            Harian WIB:{' '}
                            <strong className="text-[#1C6EF2]">
                              {stocker.dailyDispatchedToday.toLocaleString('id-ID')}
                            </strong>{' '}
                            /{' '}
                            {stocker.dailyLimit > 0
                              ? `${stocker.dailyLimit.toLocaleString('id-ID')} R$`
                              : 'Bebas'}
                          </span>
                          <span className="font-bold text-slate-600">
                            Bulanan:{' '}
                            <strong className="text-indigo-600">
                              {stocker.monthlyDispatchedThisMonth.toLocaleString('id-ID')}
                            </strong>{' '}
                            /{' '}
                            {stocker.monthlyLimit > 0
                              ? `${stocker.monthlyLimit.toLocaleString('id-ID')} R$`
                              : 'Bebas'}
                          </span>
                          {stocker.perTransferLimit > 0 && (
                            <span className="font-semibold text-slate-500">
                              Maks/tx: {stocker.perTransferLimit.toLocaleString('id-ID')} R$
                            </span>
                          )}
                        </div>
                        <div className="inline-flex items-center gap-2">
                          <span className="font-bold text-slate-600">
                            Auto-Assign
                          </span>
                          <LiquidGlassSwitch
                            ariaLabel={`Auto-Assign ${stocker.label}`}
                            checked={stocker.autoAssignEnabled}
                            onChange={(next) =>
                              void updateStocker(stocker.id, {
                                autoAssignEnabled: next,
                              })
                            }
                          />
                        </div>
                      </div>
                      {stocker.dailyLimit > 0 && (
                        <div className="w-full h-1.5 rounded-full bg-white/90 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all ${
                              stocker.dailyDispatchedToday >= stocker.dailyLimit
                                ? 'bg-rose-500'
                                : stocker.dailyDispatchedToday >=
                                    stocker.dailyLimit * 0.8
                                  ? 'bg-amber-500'
                                  : 'bg-[#1C6EF2]'
                            }`}
                            style={{
                              width: `${Math.min(
                                100,
                                Math.round(
                                  (stocker.dailyDispatchedToday /
                                    stocker.dailyLimit) *
                                    100
                                )
                              )}%`,
                            }}
                          />
                        </div>
                      )}
                    </div>

                    {/* Action Row */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-blue-100/70">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setTopupTargetId(isTopupOpen ? null : stocker.id);
                            if (!isTopupOpen) setCookieDrawerId(null);
                          }}
                          className="px-3 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-[#1C6EF2] text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>{isTopupOpen ? 'Tutup Stok' : 'Isi / Ubah Stok'}</span>
                        </button>

                        <button
                          type="button"
                          data-testid={`btn-cookie-drawer-${stocker.id}`}
                          onClick={() => {
                            setCookieDrawerId(isCookieOpen ? null : stocker.id);
                            if (!isCookieOpen) setTopupTargetId(null);
                          }}
                          className={`px-3 py-1.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer ${
                            isCookieOpen
                              ? 'bg-indigo-600 text-white'
                              : stocker.cookieStatus === 'expired' ||
                                  stocker.cookieStatus === 'challenge_required'
                                ? 'bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200'
                                : 'bg-indigo-50 hover:bg-indigo-100 text-indigo-700'
                          }`}
                        >
                          <KeyRound className="w-3.5 h-3.5" />
                          <span>
                            {isCookieOpen
                              ? 'Tutup Cookie'
                              : stocker.cookieConfigured
                                ? 'Ganti Cookie'
                                : 'Sesi Cookie'}
                          </span>
                        </button>

                        {!stocker.isPrimary && (
                          <button
                            type="button"
                            onClick={() =>
                              void updateStocker(stocker.id, {
                                isPrimary: true,
                              })
                            }
                            className="px-3 py-1.5 rounded-xl bg-white/90 border border-slate-200/80 hover:border-blue-300 text-slate-700 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Star className="w-3.5 h-3.5 text-amber-500" />
                            <span>Jadikan Utama</span>
                          </button>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <LiquidGlassSwitch
                          ariaLabel={`Status aktif ${stocker.label}`}
                          checked={stocker.active}
                          onChange={(checked) =>
                            void updateStocker(stocker.id, { active: checked })
                          }
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmDisconnect({
                              id: stocker.id,
                              label: `${stocker.label} (@${stocker.robloxUsername})`,
                            })
                          }
                          aria-label={`Putuskan ${stocker.label}`}
                          className="w-8 h-8 rounded-xl bg-rose-50 text-rose-600 hover:bg-rose-100 flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Inline Write-Only Cookie `.ROBLOSECURITY` Vault Drawer */}
                    {isCookieOpen && (
                      <div
                        data-testid={`cookie-drawer-${stocker.id}`}
                        className="rounded-2xl bg-indigo-50/65 border border-indigo-200/80 p-3.5 space-y-2.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-xs font-extrabold text-indigo-950 inline-flex items-center gap-1.5">
                            <KeyRound className="w-3.5 h-3.5 text-indigo-600" />
                            <span>
                              Sesi Cookie <code className="font-mono">.ROBLOSECURITY</code> (Write-Only)
                            </span>
                          </p>
                          <span className="text-[10px] font-bold text-indigo-700">
                            {stocker.cookieSource === 'local_env'
                              ? 'Aktif via .env Lokal Worker'
                              : stocker.cookieSource === 'admin_panel'
                                ? `Terenkripsi di Vault${stocker.cookieUpdatedAt ? ` · ${stocker.cookieUpdatedAt}` : ''}`
                                : 'Belum tersimpan di Vault'}
                          </span>
                        </div>

                        {!stockerCryptoConfigured && (
                          <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-[11px] font-semibold text-amber-900">
                            Env server{' '}
                            <code className="font-mono font-bold">
                              STOCKER_COOKIE_ENCRYPTION_KEY
                            </code>{' '}
                            belum diatur. Set 64 karakter hex di server/Vercel untuk menyimpan cookie dari panel ini, atau tempel langsung di{' '}
                            <code className="font-mono font-bold">
                              scripts/stocker-worker/.env
                            </code>{' '}
                            Termux.
                          </div>
                        )}

                        <div className="flex flex-col sm:flex-row gap-2">
                          <div className="relative flex-1">
                            <input
                              type={
                                showCookieDraftId === stocker.id
                                  ? 'text'
                                  : 'password'
                              }
                              autoComplete="off"
                              spellCheck={false}
                              disabled={!stockerCryptoConfigured}
                              value={cookieDraftByStocker[stocker.id] ?? ''}
                              onChange={(e) =>
                                setCookieDraftByStocker((prev) => ({
                                  ...prev,
                                  [stocker.id]: e.target.value,
                                }))
                              }
                              placeholder="Tempel value .ROBLOSECURITY (tidak akan ditampilkan lagi setelah disimpan)"
                              className="w-full rounded-xl bg-white border border-indigo-200 pl-3 pr-9 py-2 text-xs font-mono font-semibold text-slate-900 placeholder:font-sans placeholder:text-slate-400 disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setShowCookieDraftId((prev) =>
                                  prev === stocker.id ? null : stocker.id
                                )
                              }
                              aria-label="Lihat atau sembunyikan draft cookie"
                              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                            >
                              {showCookieDraftId === stocker.id ? (
                                <EyeOff className="w-3.5 h-3.5" />
                              ) : (
                                <Eye className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              disabled={
                                !stockerCryptoConfigured ||
                                cookieBusyId === stocker.id ||
                                !(cookieDraftByStocker[stocker.id] ?? '').trim()
                              }
                              onClick={() => void handleSaveCookie(stocker.id)}
                              className="btn-primary-blue rounded-xl px-3.5 py-2 text-white text-xs font-extrabold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                            >
                              {cookieBusyId === stocker.id ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <ShieldCheck className="w-3.5 h-3.5" />
                              )}
                              <span>Simpan Cookie</span>
                            </button>

                            {stocker.cookieConfigured && (
                              <button
                                type="button"
                                disabled={cookieBusyId === stocker.id}
                                onClick={() =>
                                  void handleDeleteCookie(stocker.id)
                                }
                                className="px-3 py-2 rounded-xl bg-white hover:bg-rose-50 border border-rose-200 text-rose-600 text-xs font-extrabold inline-flex items-center gap-1 disabled:opacity-50 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Hapus</span>
                              </button>
                            )}
                          </div>
                        </div>

                        <p className="text-[11px] text-indigo-900/80 leading-relaxed">
                          Cookie dienkripsi <strong>AES-256-GCM</strong> di tabel terkunci server dan tidak pernah dikirim ke browser. Validasi dilakukan otomatis oleh <strong>Worker Termux/Lokal</strong> dari IP lokal HP-mu agar cookie tidak ter-invalidasi IP cloud. Jika cookie juga diisi di <code className="font-mono">.env</code> Termux, versi lokal akan diprioritaskan.
                        </p>
                      </div>
                    )}

                    {/* Inline Quick Top-up / Adjustment Bar */}
                    {isTopupOpen && (
                      <div className="rounded-2xl bg-blue-50/60 border border-blue-200/70 p-3.5 space-y-2.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {QUICK_TOPUP_PRESETS.map((preset) => (
                            <button
                              key={preset}
                              type="button"
                              onClick={() => setTopupAmount(String(preset))}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold tabular-nums cursor-pointer ${
                                topupAmount === String(preset)
                                  ? 'btn-primary-blue text-white'
                                  : 'bg-white text-slate-700 border border-blue-100 hover:border-blue-300'
                              }`}
                            >
                              +{preset.toLocaleString('id-ID')} R$
                            </button>
                          ))}
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                          <input
                            type="number"
                            value={topupAmount}
                            onChange={(e) => setTopupAmount(e.target.value)}
                            placeholder="Jumlah R$ (pakai - untuk kurangi)"
                            className="sm:col-span-4 rounded-xl bg-white border border-blue-100 px-3 py-2 text-xs font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-500"
                          />
                          <input
                            type="text"
                            value={topupNote}
                            onChange={(e) => setTopupNote(e.target.value)}
                            placeholder="Catatan (opsional, misal restok harian)"
                            className="sm:col-span-5 rounded-xl bg-white border border-blue-100 px-3 py-2 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-blue-500"
                          />
                          <button
                            type="button"
                            disabled={topupBusy}
                            onClick={() => void handleTopupSubmit(stocker.id)}
                            className="sm:col-span-3 btn-primary-blue rounded-xl px-3 py-2 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1 disabled:opacity-50 cursor-pointer"
                          >
                            {topupBusy ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <ArrowRight className="w-3.5 h-3.5" />
                            )}
                            <span>Simpan</span>
                          </button>
                        </div>

                        {/* Inline Low-Stock FCM Alert Threshold */}
                        <div className="pt-2 border-t border-blue-200/60 flex flex-wrap items-center justify-between gap-2">
                          <label
                            htmlFor={`low-stock-${stocker.id}`}
                            className="text-[11px] font-bold text-slate-600 inline-flex items-center gap-1.5"
                          >
                            <BellRing className="w-3.5 h-3.5 text-amber-600" />
                            <span>Batas Peringatan Stok FCM (R$):</span>
                          </label>
                          <div className="flex items-center gap-2">
                            <input
                              id={`low-stock-${stocker.id}`}
                              type="number"
                              min={0}
                              value={
                                thresholdDraftByStocker[stocker.id] ??
                                String(stocker.lowStockThreshold)
                              }
                              onChange={(e) =>
                                setThresholdDraftByStocker((prev) => ({
                                  ...prev,
                                  [stocker.id]: e.target.value,
                                }))
                              }
                              className="w-28 rounded-xl bg-white border border-blue-100 px-2.5 py-1.5 text-xs font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-500"
                            />
                            <button
                              type="button"
                              disabled={thresholdBusyId === stocker.id}
                              onClick={() =>
                                void handleSaveLowStockThreshold(stocker)
                              }
                              className="px-3 py-1.5 rounded-xl bg-white border border-blue-200 hover:bg-blue-50 text-[#1C6EF2] text-xs font-extrabold inline-flex items-center gap-1 disabled:opacity-50 cursor-pointer"
                            >
                              {thresholdBusyId === stocker.id ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : (
                                <Check className="w-3 h-3" />
                              )}
                              <span>Simpan Batas</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </section>

          {/* Stocker Stock Ledger */}
          <section className="glass-card rounded-[26px] p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center">
                  <History className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900">
                    Riwayat Mutasi Stok Stocker
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Catatan otomatis isi stok & setiap transfer Robux ke pembeli
                  </p>
                </div>
              </div>
              <span className="text-[11px] font-bold text-slate-400 tabular-nums">
                {stockerLedger.length} catatan
              </span>
            </div>

            {stockerLedger.length === 0 ? (
              <div className="rounded-2xl bg-slate-50/80 border border-slate-200/70 p-6 text-center text-xs text-slate-500">
                Belum ada riwayat mutasi stok.
              </div>
            ) : (
              <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
                {stockerLedger.slice(0, 20).map((entry) => {
                  const isIn = entry.amount >= 0;
                  const acct = stockerMap.get(entry.stockerId);
                  return (
                    <div
                      key={entry.id}
                      className="rounded-xl liquid-glass-input px-3.5 py-2.5 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                            isIn
                              ? 'bg-emerald-50 text-emerald-600'
                              : 'bg-blue-50 text-[#1C6EF2]'
                          }`}
                        >
                          {isIn ? (
                            <ArrowDownLeft className="w-4 h-4" />
                          ) : (
                            <ArrowUpRight className="w-4 h-4" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-900 truncate">
                            {entry.note}
                          </p>
                          <p className="text-[11px] text-slate-500 truncate">
                            {acct ? `@${acct.robloxUsername}` : 'Stocker'} ·{' '}
                            {entry.createdAt}
                          </p>
                        </div>
                      </div>
                      <div className="text-right shrink-0 tabular-nums">
                        <p
                          className={`text-xs font-extrabold ${
                            isIn ? 'text-emerald-600' : 'text-[#1C6EF2]'
                          }`}
                        >
                          {isIn ? '+' : ''}
                          {entry.amount.toLocaleString('id-ID')} R$
                        </p>
                        <p className="text-[10px] font-semibold text-slate-400">
                          Sisa {entry.balanceAfter.toLocaleString('id-ID')} R$
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>

      {/* 5. Integrasi Worker Lokal (Termux Android / PC / VM) */}
      <AdminStockerBridgeCard />

      {/* Confirm Disconnect Stocker Modal */}
      <LiquidGlassConfirmModal
        open={Boolean(confirmDisconnect)}
        title={`Putuskan ${confirmDisconnect?.label ?? 'Akun Stocker'}?`}
        description="Akun Stocker dan riwayat mutasinya akan dilepas dari dashboard admin. Riwayat pesanan pembeli tetap tersimpan aman."
        confirmLabel="Ya, Putuskan"
        cancelLabel="Batal"
        tone="danger"
        onCancel={() => setConfirmDisconnect(null)}
        onConfirm={() => {
          if (confirmDisconnect) {
            void deleteStocker(confirmDisconnect.id);
          }
          setConfirmDisconnect(null);
        }}
      />
    </div>
  );
}
