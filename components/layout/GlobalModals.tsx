'use client';

import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  Bell,
  CheckCheck,
  CheckCircle2,
  Copy,
  Headset,
  Info,
  MessageSquare,
  Send,
  ShieldCheck,
  TicketPercent,
  X,
} from 'lucide-react';
import { useStore } from '@/lib/store/context';
import { formatRupiah } from '@/lib/store/logic';

const FAQ_ITEMS = [
  {
    q: 'Berapa lama proses pengiriman Robux?',
    a: 'Pembayaran QRIS dan Virtual Account terverifikasi otomatis. Setelah lunas, Robux rata-rata masuk dalam 1–5 menit pada jam operasional 08.00–23.00 WIB.',
  },
  {
    q: 'Apakah transaksi di Sultan Store aman?',
    a: '100% aman dan legal. Kami hanya memerlukan Username Roblox kamu dan tidak pernah meminta password akun.',
  },
  {
    q: 'Bagaimana jika salah menulis Username Roblox?',
    a: 'Segera hubungi CS melalui WhatsApp di bawah dengan menyertakan ID Pesanan sebelum status berubah menjadi Robux Dikirim.',
  },
];

export function GlobalModals() {
  const {
    promos,
    notifications,
    promoModalOpen,
    setPromoModalOpen,
    notifModalOpen,
    setNotifModalOpen,
    helpModalOrderId,
    closeHelpModal,
    markAllNotificationsRead,
    markNotificationRead,
    openOrderDetail,
    goProducts,
    toast,
    showToast,
    dismissToast,
  } = useStore();

  const [csMessage, setCsMessage] = useState('');

  const csWhatsapp = (
    process.env.NEXT_PUBLIC_CS_WHATSAPP || '6289524178120'
  ).replace(/[^\d]/g, '');
  const activePromos = promos.filter((p) => p.active);

  const buildWhatsappUrl = (customText?: string) => {
    const hasOrder =
      helpModalOrderId &&
      helpModalOrderId !== 'GENERAL' &&
      helpModalOrderId !== 'SECURITY';
    const trimmed = (customText ?? '').trim();
    const text = trimmed
      ? hasOrder
        ? `Halo Admin Sultan Store, terkait pesanan ${helpModalOrderId}:\n${trimmed}`
        : `Halo Admin Sultan Store,\n${trimmed}`
      : hasOrder
        ? `Halo Admin Sultan Store, saya butuh bantuan terkait pesanan ${helpModalOrderId}.`
        : 'Halo Admin Sultan Store, saya butuh bantuan top up Robux.';
    return `https://wa.me/${csWhatsapp}?text=${encodeURIComponent(text)}`;
  };

  const handleCopyPromo = async (code: string) => {
    try {
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(code);
      }
      showToast(
        `Kode promo ${code} disalin! Gunakan di halaman Checkout.`,
        'success'
      );
    } catch {
      showToast(`Gunakan kode ${code} di Checkout.`, 'info');
    }
  };

  const handleSendHelp = (e: React.FormEvent) => {
    e.preventDefault();
    const waUrl = buildWhatsappUrl(csMessage);
    if (typeof window !== 'undefined') {
      window.open(waUrl, '_blank', 'noopener,noreferrer');
    }
    setCsMessage('');
    showToast('Membuka WhatsApp CS Sultan Store...', 'success');
  };

  return (
    <>
      {promoModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Promo Spesial Sultan Store"
          onClick={() => setPromoModalOpen(false)}
          className="fixed inset-0 z-50 liquid-glass-backdrop flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-lg liquid-glass-surface rounded-t-[30px] sm:rounded-[30px] p-6 space-y-4 max-h-[85dvh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-blue-50 text-[#1C6EF2] flex items-center justify-center">
                  <TicketPercent className="w-5 h-5" strokeWidth={1.85} />
                </div>
                <div>
                  <h2 className="text-lg font-extrabold text-slate-900">
                    Promo Spesial
                  </h2>
                  <p className="text-xs text-slate-500">
                    Salin kode voucher dan pakai saat Checkout
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPromoModalOpen(false)}
                aria-label="Tutup promo"
                className="w-9 h-9 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              {activePromos.length === 0 ? (
                <div className="rounded-2xl bg-blue-50/70 border border-blue-100 p-5 text-center space-y-1">
                  <p className="text-sm font-extrabold text-slate-900">
                    Belum ada voucher aktif saat ini
                  </p>
                  <p className="text-xs text-slate-500">
                    Aktifkan Notifikasi Layar HP di halaman Akun supaya langsung dapat kabar saat promo baru rilis.
                  </p>
                </div>
              ) : (
                activePromos.map((promo) => (
                  <div
                    key={promo.id}
                    className="rounded-2xl sky-banner-bg border border-blue-100 p-4 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-mono font-extrabold text-[#1C6EF2]">
                        {promo.code}
                      </p>
                      <p className="text-sm font-extrabold text-slate-900 mt-0.5">
                        {promo.title}
                      </p>
                      <p className="text-xs text-slate-600 mt-0.5">
                        {promo.description}
                      </p>
                      <p className="text-[11px] font-medium text-slate-500 mt-1">
                        Min. {formatRupiah(promo.minSpend)} · Berlaku s/d{' '}
                        {promo.expiresLabel}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopyPromo(promo.code)}
                      className="btn-primary-blue px-3.5 py-2.5 rounded-xl text-white text-xs font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>Salin</span>
                    </button>
                  </div>
                ))
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                setPromoModalOpen(false);
                goProducts('semua');
              }}
              className="w-full py-3 rounded-xl bg-slate-900 text-white text-sm font-bold hover:bg-slate-800 cursor-pointer"
            >
              Belanja Paket Robux Sekarang
            </button>
          </div>
        </div>
      )}

      {notifModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Notifikasi Sultan Store"
          onClick={() => setNotifModalOpen(false)}
          className="fixed inset-0 z-50 liquid-glass-backdrop flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md liquid-glass-surface rounded-t-[30px] sm:rounded-[30px] p-6 space-y-4 max-h-[85dvh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-blue-50 text-[#1C6EF2] flex items-center justify-center">
                  <Bell className="w-5 h-5" />
                </div>
                <h2 className="text-lg font-extrabold text-slate-900">
                  Notifikasi
                </h2>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={markAllNotificationsRead}
                  className="text-xs font-bold text-[#1C6EF2] hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  <span>Tandai dibaca</span>
                </button>
                <button
                  type="button"
                  onClick={() => setNotifModalOpen(false)}
                  aria-label="Tutup notifikasi"
                  className="w-9 h-9 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="space-y-2.5">
              {notifications.length === 0 ? (
                <div className="rounded-2xl bg-slate-50 border border-slate-100 p-6 text-center space-y-1">
                  <p className="text-sm font-extrabold text-slate-800">
                    Belum ada notifikasi
                  </p>
                  <p className="text-xs text-slate-500">
                    Update status pesanan dan info promo kamu akan muncul di sini.
                  </p>
                </div>
              ) : (
                notifications.map((notif) => (
                  <button
                    key={notif.id}
                    type="button"
                    onClick={() => {
                      markNotificationRead(notif.id);
                      if (notif.orderId) {
                        setNotifModalOpen(false);
                        openOrderDetail(notif.orderId);
                      }
                    }}
                    className={`w-full text-left rounded-2xl p-3.5 border transition-colors cursor-pointer ${
                      notif.read
                        ? 'bg-slate-50/70 border-slate-100'
                        : 'bg-blue-50/70 border-blue-200'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-extrabold text-slate-900">
                        {notif.title}
                      </p>
                      {!notif.read && (
                        <span className="w-2 h-2 rounded-full bg-[#1C6EF2] mt-1.5 shrink-0" />
                      )}
                    </div>
                    <p className="text-xs text-slate-600 mt-1">{notif.message}</p>
                    <p className="text-[11px] font-medium text-slate-400 mt-1.5 tabular-nums">
                      {notif.createdAt}
                    </p>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {helpModalOrderId && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Pusat Bantuan Sultan Store"
          onClick={() => {
            closeHelpModal();
          }}
          className="fixed inset-0 z-50 liquid-glass-backdrop flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-lg liquid-glass-surface rounded-t-[30px] sm:rounded-[30px] p-6 space-y-5 max-h-[88dvh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-blue-50 text-[#1C6EF2] flex items-center justify-center">
                  {helpModalOrderId === 'SECURITY' ? (
                    <ShieldCheck className="w-5 h-5" />
                  ) : (
                    <Headset className="w-5 h-5" strokeWidth={1.85} />
                  )}
                </div>
                <div>
                  <h2 className="text-lg font-extrabold text-slate-900">
                    {helpModalOrderId === 'SECURITY'
                      ? 'Jaminan Keamanan Sultan Store'
                      : 'Pusat Bantuan & CS'}
                  </h2>
                  <p className="text-xs text-slate-500">
                    {helpModalOrderId !== 'GENERAL' &&
                    helpModalOrderId !== 'SECURITY'
                      ? `Terkait pesanan ${helpModalOrderId}`
                      : 'Layanan cepat 08.00–23.00 WIB'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  closeHelpModal();
                }}
                aria-label="Tutup pusat bantuan"
                className="w-9 h-9 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2.5">
              {FAQ_ITEMS.map((item) => (
                <div
                  key={item.q}
                  className="rounded-2xl bg-slate-50 border border-slate-100 p-3.5"
                >
                  <p className="text-xs font-extrabold text-slate-900">
                    {item.q}
                  </p>
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                    {item.a}
                  </p>
                </div>
              ))}
            </div>

            <form onSubmit={handleSendHelp} className="space-y-3" noValidate>
              <div className="flex items-center justify-between gap-2 text-xs font-extrabold text-slate-800">
                <span className="inline-flex items-center gap-2">
                  <MessageSquare className="w-4 h-4 text-[#1C6EF2]" />
                  <label htmlFor="cs-help-message">Chat CS via WhatsApp</label>
                </span>
                <span className="font-mono text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full">
                  0895-2417-8120
                </span>
              </div>
              <textarea
                id="cs-help-message"
                rows={3}
                maxLength={500}
                value={csMessage}
                onChange={(e) => setCsMessage(e.target.value)}
                placeholder={
                  helpModalOrderId !== 'GENERAL' &&
                  helpModalOrderId !== 'SECURITY'
                    ? `Halo CS, saya butuh bantuan untuk pesanan ${helpModalOrderId}...`
                    : 'Tulis pertanyaan atau kendala transaksi kamu (opsional), lalu klik tombol WhatsApp di bawah...'
                }
                className="w-full rounded-2xl bg-slate-50 border border-slate-200 p-3 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
              />
              <button
                type="submit"
                data-testid="cs-whatsapp-submit"
                className="w-full h-12 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-extrabold flex items-center justify-center gap-2 shadow-[0_8px_20px_-6px_rgba(5,150,105,0.45)] transition-colors cursor-pointer"
              >
                <Send className="w-4 h-4" />
                <span>Lanjut Chat WhatsApp CS</span>
              </button>
            </form>
          </div>
        </div>
      )}

      <div className="fixed top-[max(14px,env(safe-area-inset-top))] md:top-20 inset-x-3 sm:inset-x-6 z-[60] flex justify-center pointer-events-none">
        <AnimatePresence mode="wait">
          {toast && (
            <motion.div
              key={toast.id}
              initial={{ opacity: 0, y: -12, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -10, scale: 0.97 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
              role="status"
              aria-live="polite"
              className="pointer-events-auto w-full max-w-[460px] sm:w-auto sm:max-w-[600px]"
            >
              <div
                data-testid="liquid-glass-toast"
                className={`relative overflow-hidden w-full pl-3 pr-2.5 py-2.5 rounded-2xl text-[13px] sm:text-sm font-bold flex items-center gap-2.5 liquid-glass-popover ${
                  toast.tone === 'error'
                    ? 'border-rose-200/90 text-rose-800'
                    : toast.tone === 'success'
                      ? 'border-emerald-200/90 text-slate-900'
                      : 'border-blue-200/90 text-slate-900'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`w-7 h-7 rounded-xl flex items-center justify-center shrink-0 ${
                    toast.tone === 'error'
                      ? 'bg-rose-50 text-rose-600'
                      : toast.tone === 'success'
                        ? 'bg-emerald-50 text-emerald-600'
                        : 'bg-blue-50 text-[#1C6EF2]'
                  }`}
                >
                  {toast.tone === 'error' ? (
                    <AlertCircle className="w-4 h-4" strokeWidth={2.1} />
                  ) : toast.tone === 'success' ? (
                    <CheckCircle2 className="w-4 h-4" strokeWidth={2.1} />
                  ) : (
                    <Info className="w-4 h-4" strokeWidth={2.1} />
                  )}
                </span>
                <span className="flex-1 min-w-0 leading-snug break-words">
                  {toast.text}
                </span>
                <button
                  type="button"
                  onClick={dismissToast}
                  aria-label="Tutup notifikasi toast"
                  className="w-6 h-6 rounded-full hover:bg-slate-200/60 text-slate-400 hover:text-slate-700 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
                <motion.span
                  aria-hidden="true"
                  initial={{ scaleX: 1 }}
                  animate={{ scaleX: 0 }}
                  transition={{ duration: 3.1, ease: 'linear' }}
                  style={{ transformOrigin: 'left' }}
                  className={`absolute bottom-0 left-0 right-0 h-[2.5px] ${
                    toast.tone === 'error'
                      ? 'bg-rose-500/80'
                      : toast.tone === 'success'
                        ? 'bg-emerald-500/80'
                        : 'bg-[#1C6EF2]/80'
                  }`}
                />
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </>
  );
}
