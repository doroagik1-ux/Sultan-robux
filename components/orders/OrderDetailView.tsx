'use client';

import React, { useState } from 'react';
import {
  ArrowRightCircle,
  Check,
  CheckCircle2,
  ChevronLeft,
  ClipboardList,
  Copy,
  CreditCard,
  ExternalLink,
  FileText,
  HardDrive,
  Headset,
  MoreHorizontal,
  Package,
  Send,
  Settings,
  Share2,
  ShoppingCart,
  Upload,
  User,
  X,
  ZoomIn,
} from 'lucide-react';
import { useAuth } from '@/lib/auth/context';
import { useStore } from '@/lib/store/context';
import {
  calculateGamepassTax,
  DELIVERY_METHOD_LABELS,
  formatRupiah,
  getNextOrderStatus,
  ORDER_BADGE_LABELS,
  ORDER_STATUS_SEQUENCE,
} from '@/lib/store/logic';
import { RobuxCube } from '../shared/RobuxCube';
import { RobloxAvatar } from '../shared/RobloxAccountVerifier';
import type { OrderStatus } from '@/lib/types';

function TimelineRightIcon({ status }: { status: OrderStatus }) {
  if (status === 'waiting_proof') {
    return <FileText className="w-4 h-4 text-[#1C6EF2]" />;
  }
  if (status === 'payment_received') {
    return <CreditCard className="w-4 h-4 text-[#1C6EF2]" />;
  }
  if (status === 'processing') {
    return <Settings className="w-4 h-4 text-[#1C6EF2]" />;
  }
  if (status === 'robux_sent') {
    return <RobuxCube variant="single" size="xs" className="!w-5 !h-5" />;
  }
  return <Check className="w-4 h-4 text-[#1C6EF2]" />;
}

export function OrderDetailView() {
  const { isAdmin } = useAuth();
  const {
    activeOrder,
    goBack,
    goOrders,
    goAdmin,
    openUploadProof,
    updateOrderStatus,
    openHelpModal,
    showToast,
  } = useStore();

  const [menuOpen, setMenuOpen] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  if (!activeOrder) {
    return (
      <div className="glass-card rounded-[24px] p-8 text-center space-y-4 my-6">
        <p className="text-base font-bold text-slate-900">
          Pesanan tidak ditemukan
        </p>
        <button
          type="button"
          onClick={isAdmin ? goAdmin : goOrders}
          className="btn-primary-blue px-5 py-2.5 rounded-xl text-white text-sm font-bold cursor-pointer"
        >
          {isAdmin ? 'Kembali ke Panel Admin' : 'Kembali ke Pesanan'}
        </button>
      </div>
    );
  }

  const currentIdx = ORDER_STATUS_SEQUENCE.indexOf(activeOrder.status);
  const nextStatus = getNextOrderStatus(activeOrder.status);
  const isCompleted = activeOrder.status === 'completed';

  const handleCopyRobloxInfo = async () => {
    const text = `Username: ${activeOrder.robloxUsername} | User ID: ${activeOrder.robloxUserId}`;
    try {
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(activeOrder.robloxUserId);
      }
      showToast('User ID & info akun Roblox disalin!', 'success');
    } catch {
      showToast(text, 'info');
    }
  };

  const handleCopyOrderId = async () => {
    try {
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(activeOrder.id);
      }
      showToast(`Nomor pesanan ${activeOrder.id} disalin!`, 'success');
    } catch {
      showToast(activeOrder.id, 'info');
    }
    setMenuOpen(false);
  };

  const handleCopyTrackLink = async () => {
    const cleanId = activeOrder.id.replace(/^#/, '');
    const trackUrl =
      typeof window !== 'undefined'
        ? `${window.location.origin}/lacak?q=${encodeURIComponent(cleanId)}`
        : `/lacak?q=${encodeURIComponent(cleanId)}`;
    try {
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(trackUrl);
      }
      showToast('Link lacak pesanan berhasil disalin!', 'success');
    } catch {
      showToast(trackUrl, 'info');
    }
    setMenuOpen(false);
  };

  const deliveryMethod = activeOrder.deliveryMethod ?? 'transfer';
  const resolvedGamepassPrice =
    deliveryMethod === 'gamepass'
      ? activeOrder.gamepassPrice ??
        calculateGamepassTax(activeOrder.robuxAmount).gamepassPrice
      : null;

  return (
    <div className="space-y-5 pb-12">
      <div className="relative flex items-center justify-between gap-3 pt-1">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={isAdmin ? goAdmin : goBack}
            aria-label="Kembali"
            className="w-11 h-11 rounded-full glass-card flex items-center justify-center text-slate-800 hover:text-[#1C6EF2] transition-colors shrink-0 cursor-pointer"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <div className="min-w-0">
            <h1 className="text-[20px] sm:text-2xl font-extrabold tracking-tight text-slate-900 leading-tight truncate">
              Detail Pesanan
            </h1>
            <p className="text-xs sm:text-sm font-medium text-slate-500 truncate">
              Pantau perkembangan pesanan kamu di sini
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setMenuOpen((prev) => !prev)}
          aria-label="Opsi pesanan lainnya"
          aria-expanded={menuOpen}
          className="w-11 h-11 rounded-full glass-card flex items-center justify-center text-slate-800 hover:text-[#1C6EF2] transition-colors shrink-0 cursor-pointer"
        >
          <MoreHorizontal className="w-5 h-5" />
        </button>

        {menuOpen && (
          <div className="absolute right-0 top-14 z-30 w-56 liquid-glass-popover rounded-2xl p-2 space-y-1">
            <button
              type="button"
              onClick={handleCopyOrderId}
              className="w-full px-3 py-2.5 rounded-xl text-left text-xs font-bold text-slate-700 hover:bg-blue-50 hover:text-[#1C6EF2] flex items-center gap-2 cursor-pointer"
            >
              <Copy className="w-4 h-4" />
              <span>Salin ID Pesanan</span>
            </button>
            <button
              type="button"
              onClick={handleCopyTrackLink}
              className="w-full px-3 py-2.5 rounded-xl text-left text-xs font-bold text-slate-700 hover:bg-blue-50 hover:text-[#1C6EF2] flex items-center gap-2 cursor-pointer"
            >
              <Share2 className="w-4 h-4" />
              <span>Salin Link Lacak</span>
            </button>
            {isAdmin && nextStatus && (
              <button
                type="button"
                onClick={() => {
                  void updateOrderStatus(activeOrder.id, nextStatus);
                  setMenuOpen(false);
                }}
                className="w-full px-3 py-2.5 rounded-xl text-left text-xs font-bold text-emerald-700 hover:bg-emerald-50 flex items-center gap-2 cursor-pointer"
              >
                <ArrowRightCircle className="w-4 h-4" strokeWidth={1.9} />
                <span>Lanjut: {ORDER_BADGE_LABELS[nextStatus]}</span>
              </button>
            )}
          </div>
        )}
      </div>

      <div className="rounded-[22px] sky-banner-bg border border-white/95 shadow-[0_10px_28px_-10px_rgba(37,99,235,0.18)] p-4 sm:p-5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-11 h-11 rounded-2xl bg-white/80 text-[#1C6EF2] flex items-center justify-center shrink-0 shadow-sm">
            <ShoppingCart className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-sm sm:text-base font-extrabold text-slate-900 font-mono truncate">
              Pesanan {activeOrder.id}
            </p>
            <p className="text-xs sm:text-sm font-semibold text-slate-600 tabular-nums">
              {activeOrder.productName} • {formatRupiah(activeOrder.totalPrice)}
            </p>
          </div>
        </div>

        <span
          data-testid="order-status-badge"
          className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap shrink-0 shadow-sm ${
            isCompleted
              ? 'bg-emerald-500 text-white'
              : activeOrder.status === 'waiting_proof'
                ? 'btn-primary-blue text-white'
                : 'bg-blue-600 text-white'
          }`}
        >
          <CheckCircle2 className="w-3.5 h-3.5" />
          <span>
            {activeOrder.status === 'waiting_proof' &&
            activeOrder.paymentProvider === 'doit'
              ? 'Menunggu Bayar'
              : ORDER_BADGE_LABELS[activeOrder.status]}
          </span>
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <section className="lg:col-span-7 glass-card rounded-[26px] p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-blue-50 text-[#1C6EF2] flex items-center justify-center">
                <ClipboardList className="w-4 h-4" />
              </div>
              <h2 className="text-base font-extrabold text-slate-900">
                Status Pesanan
              </h2>
            </div>

            {!isAdmin && activeOrder.status === 'waiting_proof' && (
              <button
                type="button"
                onClick={() => openUploadProof(activeOrder.id)}
                className="btn-primary-blue px-3 py-1.5 rounded-xl text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>
                  {activeOrder.paymentProvider === 'doit'
                    ? 'Bayar Sekarang'
                    : 'Upload Bukti'}
                </span>
              </button>
            )}
          </div>

          <ol className="space-y-1">
            {activeOrder.timeline.map((step, idx) => {
              const isReached = idx <= currentIdx;
              const isFinalCompleted = idx === 4 && isCompleted;
              const isCurrentStep = idx === currentIdx;
              const isLast = idx === activeOrder.timeline.length - 1;

              return (
                <li
                  key={step.status}
                  className={`relative flex items-center justify-between gap-3 px-3 py-2.5 rounded-2xl transition-colors ${
                    isFinalCompleted || (isCurrentStep && isReached)
                      ? 'bg-[#EAF3FF]/90'
                      : ''
                  }`}
                >
                  {!isLast && (
                    <span
                      aria-hidden="true"
                      className={`absolute left-[26px] top-[38px] w-[2.5px] h-[calc(100%-16px)] ${
                        idx < currentIdx
                          ? idx === 3 && isCompleted
                            ? 'bg-gradient-to-b from-emerald-500 to-[#1C6EF2]'
                            : 'bg-emerald-500'
                          : 'bg-slate-200'
                      }`}
                    />
                  )}

                  <div className="flex items-center gap-3.5 min-w-0">
                    <div
                      className={`relative z-10 w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${
                        isFinalCompleted
                          ? 'bg-[#1C6EF2] text-white shadow-[0_4px_12px_rgba(28,110,242,0.4)]'
                          : isReached
                            ? 'bg-emerald-500 text-white'
                            : 'bg-slate-100 border-2 border-slate-200 text-slate-300'
                      }`}
                    >
                      <Check className="w-4 h-4 stroke-[2.8]" />
                    </div>

                    <div className="min-w-0">
                      <p
                        className={`text-sm font-extrabold leading-tight ${
                          isReached ? 'text-slate-900' : 'text-slate-400'
                        }`}
                      >
                        {step.label}
                      </p>
                      <p
                        className={`text-xs mt-0.5 tabular-nums ${
                          isReached
                            ? 'text-slate-500 font-medium'
                            : 'text-slate-400'
                        }`}
                      >
                        {isFinalCompleted
                          ? [step.timestamp, step.note ?? 'Pesanan telah selesai']
                              .filter(Boolean)
                              .join(' · ')
                          : step.timestamp ?? 'Menunggu proses'}
                      </p>
                    </div>
                  </div>

                  <div
                    className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
                      isReached ? 'bg-[#DCEBFF]' : 'bg-slate-100/80 opacity-60'
                    }`}
                  >
                    <TimelineRightIcon status={step.status} />
                  </div>
                </li>
              );
            })}
          </ol>

          {isAdmin && nextStatus && activeOrder.status !== 'waiting_proof' && (
            <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-3">
              <span className="text-xs font-medium text-slate-500">
                Update status:
              </span>
              <button
                type="button"
                onClick={() => void updateOrderStatus(activeOrder.id, nextStatus)}
                className="px-3.5 py-2 rounded-xl bg-blue-50 text-[#1C6EF2] hover:bg-blue-100 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ArrowRightCircle className="w-3.5 h-3.5" strokeWidth={1.9} />
                <span>Set {ORDER_BADGE_LABELS[nextStatus]}</span>
              </button>
            </div>
          )}
        </section>

        <div className="lg:col-span-5 space-y-4">
          <section className="glass-card rounded-[24px] p-5 space-y-3.5">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-blue-50 text-[#1C6EF2] flex items-center justify-center">
                <Package className="w-4 h-4" strokeWidth={1.85} />
              </div>
              <h2 className="text-base font-extrabold text-slate-900">
                Detail Produk
              </h2>
            </div>

            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <RobuxCube variant="single" size="sm" className="shrink-0" />
                <div className="min-w-0">
                  <p className="text-base font-extrabold text-slate-900 truncate">
                    {activeOrder.productName}
                  </p>
                  <p className="text-xs font-medium text-slate-500">
                    Paket Robux
                  </p>
                </div>
              </div>
              <div className="text-right shrink-0">
                <span className="inline-block bg-slate-100 text-slate-700 text-xs font-bold px-2.5 py-0.5 rounded-lg tabular-nums">
                  x{activeOrder.quantity}
                </span>
                <p className="text-base font-extrabold text-[#1C6EF2] tabular-nums mt-1">
                  {formatRupiah(activeOrder.totalPrice)}
                </p>
              </div>
            </div>
          </section>

          <section className="glass-card rounded-[24px] p-5 space-y-3.5">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-blue-50 text-[#1C6EF2] flex items-center justify-center">
                <User className="w-4 h-4" />
              </div>
              <h2 className="text-base font-extrabold text-slate-900">
                Informasi Akun Roblox
              </h2>
            </div>

            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 flex-1 min-w-0">
                <RobloxAvatar
                  avatarUrl={activeOrder.robloxAvatarUrl}
                  username={activeOrder.robloxUsername}
                  size="sm"
                />
                <div className="space-y-1 flex-1 min-w-0 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500 font-medium text-xs">Username</span>
                    <span className="font-extrabold text-slate-900 truncate">
                      @{activeOrder.robloxUsername}
                    </span>
                  </div>
                  {activeOrder.robloxDisplayName && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500 font-medium text-xs">Nama Tampilan</span>
                      <span className="font-bold text-slate-700 truncate text-xs">
                        {activeOrder.robloxDisplayName}
                      </span>
                    </div>
                  )}
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500 font-medium text-xs">User ID</span>
                    <span className="font-extrabold font-mono text-slate-900 tabular-nums text-xs">
                      {activeOrder.robloxUserId}
                    </span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={handleCopyRobloxInfo}
                aria-label="Salin informasi akun Roblox"
                className="w-11 h-11 rounded-2xl bg-blue-50 text-[#1C6EF2] hover:bg-blue-100 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
              >
                <Copy className="w-4 h-4" />
              </button>
            </div>

            <div className="pt-3 border-t border-slate-100 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500 font-medium inline-flex items-center gap-1.5">
                  <Send className="w-3.5 h-3.5 text-[#1C6EF2]" />
                  <span>Metode Kirim</span>
                </span>
                <span className="font-extrabold text-slate-900">
                  {DELIVERY_METHOD_LABELS[deliveryMethod]}
                </span>
              </div>
              {resolvedGamepassPrice && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500 font-medium">
                    Target Harga Gamepass
                  </span>
                  <span className="font-extrabold text-[#1C6EF2] tabular-nums">
                    {resolvedGamepassPrice.toLocaleString('id-ID')} R$ (Tax 30%)
                  </span>
                </div>
              )}
              {activeOrder.gamepassUrl && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500 font-medium">
                    Gamepass Terlampir
                  </span>
                  <a
                    href={activeOrder.gamepassUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-bold text-[#1C6EF2] hover:underline inline-flex items-center gap-1 truncate max-w-[180px]"
                  >
                    <span className="truncate">
                      {activeOrder.gamepassName || `#${activeOrder.gamepassId}`}
                    </span>
                    <ExternalLink className="w-3 h-3 shrink-0" />
                  </a>
                </div>
              )}
            </div>
          </section>

          {activeOrder.paymentProvider === 'doit' && (
            <section className="glass-card rounded-[22px] p-4 space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-extrabold text-slate-800">
                  Pembayaran Otomatis
                </span>
                <span
                  className={`font-bold px-2.5 py-0.5 rounded-full text-[11px] ${
                    activeOrder.gatewayStatus === 'paid'
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200/80'
                      : activeOrder.gatewayStatus === 'expired'
                        ? 'bg-rose-50 text-rose-700 border border-rose-200/80'
                        : 'bg-blue-50 text-[#1C6EF2] border border-blue-200/80'
                  }`}
                >
                  {activeOrder.gatewayStatus === 'paid'
                    ? activeOrder.gatewayLatePayment
                      ? 'Lunas (Bayar Telat)'
                      : 'Lunas Otomatis'
                    : activeOrder.gatewayStatus === 'expired'
                      ? 'Kedaluwarsa'
                      : 'Menunggu Bayar'}
                </span>
              </div>
              {activeOrder.gatewayPaymentId && (
                <p className="text-[11px] font-mono text-slate-500">
                  ID Transaksi: {activeOrder.gatewayPaymentId}
                  {activeOrder.gatewayPaidAt
                    ? ` · Lunas ${activeOrder.gatewayPaidAt}`
                    : ''}
                </p>
              )}
              {activeOrder.robloxTransferReceiptId && (
                <p className="text-[11px] font-mono text-emerald-700">
                  ID Transfer Roblox: {activeOrder.robloxTransferReceiptId}
                </p>
              )}
            </section>
          )}

          {activeOrder.proof && (
            <section
              data-testid="order-proof-card"
              className="glass-card rounded-[22px] p-4 space-y-3"
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-extrabold text-slate-800">
                  Bukti Transfer ({activeOrder.proof.bankName})
                </span>
                <span className="font-mono text-slate-500">
                  Ref {activeOrder.proof.refNumber}
                </span>
              </div>

              {activeOrder.proof.storagePath && (
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200/80 px-2.5 py-1 rounded-full">
                  <HardDrive className="w-3 h-3" />
                  <span>Bukti transfer sudah diterima</span>
                </span>
              )}

              {activeOrder.proof.imageDataUrl && (
                <button
                  type="button"
                  onClick={() => setLightboxOpen(true)}
                  className="group relative w-full rounded-2xl overflow-hidden border border-blue-100 bg-slate-50 block cursor-pointer"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={activeOrder.proof.imageDataUrl}
                    alt={`Bukti transfer pesanan ${activeOrder.id}`}
                    data-testid="order-proof-image"
                    className="w-full max-h-52 object-cover group-hover:scale-[1.02] transition-transform"
                  />
                  <span className="absolute bottom-2.5 right-2.5 bg-slate-900/75 text-white text-[11px] font-bold px-2.5 py-1 rounded-lg inline-flex items-center gap-1 backdrop-blur-xs">
                    <ZoomIn className="w-3.5 h-3.5" />
                    <span>Perbesar</span>
                  </span>
                </button>
              )}

              {activeOrder.proof.note && (
                <p className="text-xs text-slate-600 bg-slate-50 rounded-xl p-2.5">
                  &ldquo;{activeOrder.proof.note}&rdquo;
                </p>
              )}
            </section>
          )}

          {lightboxOpen && activeOrder.proof?.imageDataUrl && (
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Pratinjau bukti pembayaran"
              onClick={() => setLightboxOpen(false)}
              className="fixed inset-0 z-50 liquid-glass-backdrop flex items-center justify-center p-4"
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="relative max-w-2xl w-full liquid-glass-surface rounded-[28px] p-4 space-y-2.5"
              >
                <div className="flex items-center justify-between px-2 pt-1">
                  <p className="text-xs font-extrabold text-slate-800">
                    Bukti Transfer {activeOrder.id}
                  </p>
                  <button
                    type="button"
                    onClick={() => setLightboxOpen(false)}
                    aria-label="Tutup pratinjau"
                    className="w-8 h-8 rounded-full bg-slate-100 text-slate-700 flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={activeOrder.proof.imageDataUrl}
                  alt={`Bukti transfer ${activeOrder.id}`}
                  className="w-full max-h-[75dvh] object-contain rounded-xl bg-slate-50"
                />
              </div>
            </div>
          )}

          {!isAdmin && (
            <button
              type="button"
              onClick={() => openHelpModal(activeOrder.id)}
              className="w-full h-14 rounded-full sky-banner-bg border border-white/95 shadow-[0_8px_22px_-8px_rgba(37,99,235,0.22)] text-[#1E40AF] font-extrabold text-base flex items-center justify-center gap-2.5 hover:brightness-[0.98] transition-all cursor-pointer"
            >
              <Headset className="w-5 h-5 text-[#1C6EF2]" strokeWidth={1.85} />
              <span>Butuh Bantuan?</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
