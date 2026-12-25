'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  ExternalLink,
  Headset,
  Loader2,
  PackageSearch,
  Search,
  Send,
  Share2,
  ShoppingCart,
  Upload,
  X,
} from 'lucide-react';
import { useStore } from '@/lib/store/context';
import {
  calculateGamepassTax,
  DELIVERY_METHOD_LABELS,
  formatRobux,
  formatRupiah,
  getOrderProgressPercent,
  ORDER_BADGE_LABELS,
  ORDER_STATUS_SEQUENCE,
  searchTrackableOrders,
} from '@/lib/store/logic';
import { RobloxAvatar } from '../shared/RobloxAccountVerifier';
import { RobuxCube } from '../shared/RobuxCube';
import type { Order } from '@/lib/types';

export function TrackOrderView() {
  const {
    orders,
    trackQuery,
    setTrackQuery,
    openOrderDetail,
    openUploadProof,
    openHelpModal,
    goProducts,
    showToast,
  } = useStore();

  const [inputVal, setInputVal] = useState(trackQuery);
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [remoteState, setRemoteState] = useState<{
    query: string;
    loading: boolean;
    orders: Order[];
  }>({ query: '', loading: false, orders: [] });

  const submittedQuery = trackQuery;

  useEffect(() => {
    const clean = submittedQuery.trim();
    if (clean.length < 4) return;

    const controller = new AbortController();
    let active = true;

    queueMicrotask(() => {
      if (active) {
        setRemoteState((prev) => ({ ...prev, query: clean, loading: true }));
      }
    });

    fetch(`/api/orders/track?q=${encodeURIComponent(clean)}`, {
      signal: controller.signal,
      cache: 'no-store',
    })
      .then((res) => res.json())
      .then((data: { ok?: boolean; orders?: Order[] }) => {
        if (!active) return;
        setRemoteState({
          query: clean,
          loading: false,
          orders: data.ok && Array.isArray(data.orders) ? data.orders : [],
        });
      })
      .catch((err) => {
        if (!active || (err as Error).name === 'AbortError') return;
        setRemoteState({ query: clean, loading: false, orders: [] });
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [submittedQuery]);

  const localMatches = useMemo(
    () => searchTrackableOrders(orders, submittedQuery),
    [orders, submittedQuery]
  );

  const matches = useMemo(() => {
    const clean = submittedQuery.trim();
    if (remoteState.query === clean && remoteState.orders.length > 0) {
      const merged = new Map<string, Order>();
      for (const ord of remoteState.orders) merged.set(ord.id, ord);
      for (const ord of localMatches) {
        if (!merged.has(ord.id)) merged.set(ord.id, ord);
      }
      return Array.from(merged.values());
    }
    return localMatches;
  }, [localMatches, remoteState, submittedQuery]);

  const isSearchingRemote =
    submittedQuery.trim().length >= 4 && remoteState.loading;

  const focusedOrder = useMemo(() => {
    if (matches.length === 0) return null;
    if (selectedOrderId) {
      const exact = matches.find((o) => o.id === selectedOrderId);
      if (exact) return exact;
    }
    return matches[0];
  }, [matches, selectedOrderId]);

  const runSearch = (raw: string) => {
    const clean = raw.trim();
    setInputVal(clean);
    setTrackQuery(clean);
    setSelectedOrderId(null);

    if (typeof window !== 'undefined') {
      const cleanParam = clean.replace(/^#/, '');
      const nextUrl = cleanParam
        ? `/lacak?q=${encodeURIComponent(cleanParam)}`
        : '/lacak';
      window.history.replaceState(null, '', nextUrl);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    runSearch(inputVal);
  };

  const handleCopyShareLink = async (orderId: string) => {
    const cleanId = orderId.replace(/^#/, '');
    const shareUrl =
      typeof window !== 'undefined'
        ? `${window.location.origin}/lacak?q=${encodeURIComponent(cleanId)}`
        : `/lacak?q=${encodeURIComponent(cleanId)}`;
    try {
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(shareUrl);
      }
      showToast('Link lacak pesanan berhasil disalin!', 'success');
    } catch {
      showToast(shareUrl, 'info');
    }
  };

  const recentOrderSamples = orders.slice(0, 3);

  return (
    <div className="space-y-5 pb-24 md:pb-12">
      {/* Header */}
      <div className="pt-1 flex items-center justify-between gap-3">
        <div>
          <h1 className="text-[24px] sm:text-2xl font-extrabold tracking-tight text-slate-900">
            Lacak Pesanan
          </h1>
          <p className="text-xs sm:text-sm font-medium text-slate-500">
            Masukkan ID Pesanan atau Username Roblox untuk cek status top up kamu
          </p>
        </div>
        <button
          type="button"
          onClick={() => goProducts('semua')}
          className="hidden sm:inline-flex items-center gap-2 btn-primary-blue px-4 py-2.5 rounded-xl text-white text-xs font-bold cursor-pointer shrink-0"
        >
          <ShoppingCart className="w-4 h-4" />
          <span>Pesan Robux</span>
        </button>
      </div>

      {/* Search Hero Card */}
      <section className="rounded-[26px] sky-banner-bg border border-white/95 shadow-[0_12px_32px_-12px_rgba(37,99,235,0.22)] p-5 sm:p-6 space-y-4">
        <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-2.5">
          <div className="w-full sm:flex-1 min-w-0 rounded-2xl bg-white/95 border border-white shadow-sm px-4 py-3 flex items-center gap-3 focus-within:ring-2 focus-within:ring-blue-500">
            <Search className="w-5 h-5 text-[#1C6EF2] shrink-0" />
            <label htmlFor="public-track-input" className="sr-only">
              Masukkan ID Pesanan atau Username Roblox
            </label>
            <input
              id="public-track-input"
              data-testid="public-track-input"
              type="text"
              value={inputVal}
              onChange={(e) => setInputVal(e.target.value)}
              placeholder="Contoh: #RBX-20261214-K7M4P9 atau Username Roblox"
              className="w-full bg-transparent text-sm sm:text-base font-bold text-slate-900 placeholder:text-slate-400 focus:outline-none"
            />
            {inputVal && (
              <button
                type="button"
                onClick={() => runSearch('')}
                aria-label="Hapus pencarian"
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
          <button
            type="submit"
            disabled={isSearchingRemote}
            data-testid="public-track-submit"
            className="btn-primary-blue px-6 py-3.5 rounded-2xl text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 disabled:opacity-60 cursor-pointer"
          >
            {isSearchingRemote ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <PackageSearch className="w-4 h-4" />
            )}
            <span>{isSearchingRemote ? 'Mencari...' : 'Lacak Sekarang'}</span>
          </button>
        </form>

        {recentOrderSamples.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-semibold text-slate-600">Coba cepat:</span>
            {recentOrderSamples.map((ord) => (
              <button
                key={ord.id}
                type="button"
                onClick={() => runSearch(ord.id)}
                className="px-2.5 py-1 rounded-xl bg-white/85 hover:bg-white border border-white text-slate-700 hover:text-[#1C6EF2] font-mono font-bold transition-colors cursor-pointer"
              >
                {ord.id}
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Results Area */}
      {!submittedQuery.trim() ? (
        <div className="glass-card rounded-[26px] p-8 text-center space-y-3">
          <div className="w-14 h-14 rounded-2xl bg-blue-50 text-[#1C6EF2] flex items-center justify-center mx-auto">
            <PackageSearch className="w-7 h-7" />
          </div>
          <h2 className="text-lg font-extrabold text-slate-900">
            Masukkan ID Pesanan atau Username Roblox
          </h2>
          <p className="text-sm text-slate-500 max-w-md mx-auto leading-relaxed">
            Cukup masukkan ID Pesanan (contoh: #RBX-...) atau Username Roblox kamu untuk melihat status pembayaran dan pengiriman Robux.
          </p>
        </div>
      ) : matches.length === 0 ? (
        <div
          data-testid="track-empty-result"
          className="glass-card rounded-[26px] p-8 text-center space-y-3"
        >
          <p className="text-base font-extrabold text-slate-900">
            Pesanan &ldquo;{submittedQuery}&rdquo; tidak ditemukan
          </p>
          <p className="text-sm text-slate-500 max-w-md mx-auto">
            Pastikan ID Pesanan lengkap (contoh: #RBX-20261214-K7M4P9) atau Username Roblox persis tanpa salah ketik (min. 4 karakter).
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => runSearch('')}
              className="px-4 py-2.5 rounded-xl bg-slate-100 text-slate-700 hover:bg-slate-200 text-xs font-bold cursor-pointer"
            >
              Reset Pencarian
            </button>
            <button
              type="button"
              onClick={() => openHelpModal()}
              className="btn-primary-blue px-4 py-2.5 rounded-xl text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Headset className="w-3.5 h-3.5" strokeWidth={1.9} />
              <span>Hubungi CS</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {matches.length > 1 && (
            <div className="space-y-2">
              <p className="text-xs font-bold text-slate-500 px-1">
                Ditemukan {matches.length} pesanan cocok. Pilih salah satu untuk melihat progres:
              </p>
              <div className="flex items-center gap-2.5 overflow-x-auto no-scrollbar pb-1">
                {matches.map((ord) => {
                  const active = focusedOrder?.id === ord.id;
                  return (
                    <button
                      key={ord.id}
                      type="button"
                      onClick={() => setSelectedOrderId(ord.id)}
                      className={`px-3.5 py-2.5 rounded-2xl border text-left transition-all shrink-0 cursor-pointer ${
                        active
                          ? 'bg-blue-50/95 border-[#1C6EF2] ring-1 ring-[#1C6EF2]'
                          : 'glass-card hover:bg-white'
                      }`}
                    >
                      <p className="text-xs font-mono font-extrabold text-slate-900">
                        {ord.id}
                      </p>
                      <p className="text-[11px] font-semibold text-slate-500 mt-0.5">
                        {ord.productName} ·{' '}
                        {ord.status === 'waiting_proof' &&
                        ord.paymentProvider === 'doit'
                          ? 'Menunggu Bayar'
                          : ORDER_BADGE_LABELS[ord.status]}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {focusedOrder && (
            <div
              data-testid="track-result-card"
              className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start"
            >
              {/* Left: Live Progress & Timeline */}
              <section className="lg:col-span-7 glass-card rounded-[26px] p-5 sm:p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-mono font-bold text-slate-500">
                      Pesanan {focusedOrder.id}
                    </p>
                    <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 mt-0.5">
                      {focusedOrder.productName}{' '}
                      <span className="text-sm font-bold text-[#1C6EF2] tabular-nums">
                        ({formatRobux(focusedOrder.robuxAmount)})
                      </span>
                    </h2>
                  </div>

                  <span
                    data-testid="track-status-badge"
                    className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap ${
                      focusedOrder.status === 'completed'
                        ? 'bg-emerald-500 text-white'
                        : focusedOrder.status === 'waiting_proof'
                          ? 'bg-amber-100 text-amber-800 border border-amber-200'
                          : 'btn-primary-blue text-white'
                    }`}
                  >
                    {focusedOrder.status === 'completed' ? (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    ) : (
                      <Clock className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {focusedOrder.status === 'waiting_proof' &&
                      focusedOrder.paymentProvider === 'doit'
                        ? 'Menunggu Bayar'
                        : ORDER_BADGE_LABELS[focusedOrder.status]}
                    </span>
                  </span>
                </div>

                {/* Progress Bar */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span className="text-slate-500">Progres Pesanan</span>
                    <span className="text-[#1C6EF2] tabular-nums">
                      {getOrderProgressPercent(focusedOrder.status)}%
                    </span>
                  </div>
                  <div className="h-2.5 w-full rounded-full bg-blue-100 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        focusedOrder.status === 'completed'
                          ? 'bg-emerald-500'
                          : 'bg-gradient-to-r from-[#3B93FF] to-[#125CE0]'
                      }`}
                      style={{
                        width: `${getOrderProgressPercent(focusedOrder.status)}%`,
                      }}
                    />
                  </div>
                </div>

                {/* 5-step timeline */}
                <ol className="space-y-1.5">
                  {focusedOrder.timeline.map((step, idx) => {
                    const currentIdx = ORDER_STATUS_SEQUENCE.indexOf(
                      focusedOrder.status
                    );
                    const isReached = idx <= currentIdx;
                    const isCurrent = idx === currentIdx;
                    const isLast = idx === focusedOrder.timeline.length - 1;
                    return (
                      <li
                        key={step.status}
                        className={`relative flex items-center justify-between gap-3 px-3 py-2.5 rounded-2xl ${
                          isCurrent ? 'bg-[#EAF3FF]/90' : ''
                        }`}
                      >
                        {!isLast && (
                          <span
                            aria-hidden="true"
                            className={`absolute left-[25px] top-[36px] w-[2px] h-[calc(100%-14px)] ${
                              idx < currentIdx ? 'bg-emerald-500' : 'bg-slate-200'
                            }`}
                          />
                        )}
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className={`relative z-10 w-6 h-6 rounded-full flex items-center justify-center shrink-0 ${
                              isReached
                                ? focusedOrder.status === 'completed' && idx === 4
                                  ? 'bg-[#1C6EF2] text-white'
                                  : 'bg-emerald-500 text-white'
                                : 'bg-slate-100 border border-slate-200 text-slate-300'
                            }`}
                          >
                            <Check className="w-3.5 h-3.5 stroke-[2.8]" />
                          </div>
                          <div className="min-w-0">
                            <p
                              className={`text-sm font-extrabold leading-tight ${
                                isReached ? 'text-slate-900' : 'text-slate-400'
                              }`}
                            >
                              {step.label}
                            </p>
                            <p className="text-xs text-slate-500 tabular-nums mt-0.5">
                              {step.timestamp ?? 'Menunggu proses sebelumnya'}
                            </p>
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              </section>

              {/* Right: Account, Delivery & Actions */}
              <div className="lg:col-span-5 space-y-4">
                <section className="glass-card rounded-[24px] p-5 space-y-4">
                  <div className="flex items-center gap-3">
                    <RobloxAvatar
                      avatarUrl={focusedOrder.robloxAvatarUrl}
                      username={focusedOrder.robloxUsername}
                      size="md"
                    />
                    <div className="min-w-0">
                      <p className="text-[11px] font-semibold text-slate-500">
                        Akun Roblox Tujuan
                      </p>
                      <p className="text-base font-extrabold text-slate-900 truncate">
                        {focusedOrder.robloxDisplayName ||
                          focusedOrder.robloxUsername}
                      </p>
                      <p className="text-xs font-mono text-slate-500 truncate">
                        @{focusedOrder.robloxUsername} · ID: {focusedOrder.robloxUserId}
                      </p>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-slate-100 space-y-2 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500 font-medium inline-flex items-center gap-1.5">
                        <Send className="w-3.5 h-3.5 text-[#1C6EF2]" />
                        <span>Metode Pengiriman</span>
                      </span>
                      <span className="font-extrabold text-slate-900">
                        {
                          DELIVERY_METHOD_LABELS[
                            focusedOrder.deliveryMethod ?? 'transfer'
                          ]
                        }
                      </span>
                    </div>

                    {focusedOrder.deliveryMethod === 'gamepass' && (
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-500 font-medium">
                          Target Harga Gamepass
                        </span>
                        <span className="font-extrabold text-[#1C6EF2] tabular-nums">
                          {(
                            focusedOrder.gamepassPrice ??
                            calculateGamepassTax(focusedOrder.robuxAmount)
                              .gamepassPrice
                          ).toLocaleString('id-ID')}{' '}
                          R$ (Tax 30%)
                        </span>
                      </div>
                    )}

                    {focusedOrder.gamepassUrl && (
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-500 font-medium">
                          Link Gamepass
                        </span>
                        <a
                          href={focusedOrder.gamepassUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-bold text-[#1C6EF2] hover:underline inline-flex items-center gap-1"
                        >
                          <span>
                            {focusedOrder.gamepassName ||
                              `#${focusedOrder.gamepassId}`}
                          </span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    )}

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                      <span className="text-slate-500 font-medium">
                        Total Bayar
                      </span>
                      <span className="text-base font-extrabold text-[#1C6EF2] tabular-nums">
                        {formatRupiah(focusedOrder.totalPrice)}
                      </span>
                    </div>
                  </div>
                </section>

                {(() => {
                  const isOwnedInSession = orders.some(
                    (o) => o.id === focusedOrder.id
                  );
                  return (
                    <>
                      <div
                        className={`grid gap-2.5 ${
                          isOwnedInSession ? 'grid-cols-2' : 'grid-cols-1'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            void handleCopyShareLink(focusedOrder.id)
                          }
                          className="glass-card rounded-2xl py-3 px-3.5 text-xs font-extrabold text-slate-800 hover:text-[#1C6EF2] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Share2 className="w-4 h-4 text-[#1C6EF2]" />
                          <span>Salin Link Lacak</span>
                        </button>
                        {isOwnedInSession && (
                          <button
                            type="button"
                            onClick={() => openOrderDetail(focusedOrder.id)}
                            className="glass-card rounded-2xl py-3 px-3.5 text-xs font-extrabold text-slate-800 hover:text-[#1C6EF2] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <RobuxCube
                              variant="single"
                              size="xs"
                              className="!w-4 !h-4"
                            />
                            <span>Detail Penuh</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                      {isOwnedInSession &&
                        focusedOrder.status === 'waiting_proof' && (
                          <button
                            type="button"
                            onClick={() => openUploadProof(focusedOrder.id)}
                            className="w-full btn-primary-blue h-12 rounded-2xl text-white text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
                          >
                            <Upload className="w-4 h-4" />
                            <span>
                              {focusedOrder.paymentProvider === 'doit'
                                ? 'Bayar Sekarang'
                                : 'Upload Bukti Pembayaran'}
                            </span>
                          </button>
                        )}
                    </>
                  );
                })()}

                <button
                  type="button"
                  onClick={() => openHelpModal(focusedOrder.id)}
                  className="w-full py-3 rounded-2xl bg-blue-50/90 hover:bg-blue-100 text-[#1E40AF] text-xs font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Headset className="w-4 h-4 text-[#1C6EF2]" strokeWidth={1.9} />
                  <span>Butuh Bantuan untuk Pesanan Ini?</span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
