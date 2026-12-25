'use client';

import React, { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  CheckCircle2,
  ChevronLeft,
  Copy,
  CreditCard,
  Info,
  Loader2,
  LogIn,
  Package,
  ReceiptText,
  Send,
  ShoppingCart,
  Tag,
  User,
} from 'lucide-react';
import { useAuth } from '@/lib/auth/context';
import { useStore } from '@/lib/store/context';
import { DELIVERY_METHODS } from '@/lib/store/seed-data';
import {
  applyPromoCode,
  formatRobux,
  formatRupiah,
  validateRobloxUsername,
} from '@/lib/store/logic';
import { RobuxCube } from '../shared/RobuxCube';
import { RobloxAccountVerifier } from '../shared/RobloxAccountVerifier';
import { DynamicQrisCard } from './DynamicQrisCard';

export function CheckoutView() {
  const { isAuthenticated } = useAuth();
  const {
    checkoutDraft,
    products,
    promos,
    paymentMethods,
    profile,
    goBack,
    goProducts,
    goAuth,
    updateCheckoutDraft,
    createOrderFromDraft,
    showToast,
  } = useStore();

  const [promoInput, setPromoInput] = useState(checkoutDraft?.promoCode ?? '');
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [lookupStatus, setLookupStatus] = useState<
    'idle' | 'loading' | 'verified' | 'not_found' | 'error'
  >(checkoutDraft?.robloxVerified ? 'verified' : 'idle');

  const activePaymentMethods = useMemo(
    () => paymentMethods.filter((m) => m.active),
    [paymentMethods]
  );

  const draft = checkoutDraft ?? {
    product: products[1] ?? products[0],
    quantity: 1,
    robloxUsername: profile.robloxUsername,
    robloxUserId: profile.robloxUserId,
    robloxDisplayName: profile.robloxDisplayName,
    robloxAvatarUrl: profile.robloxAvatarUrl,
    robloxVerified: profile.robloxVerified,
    deliveryMethod: 'transfer' as const,
    gamepassId: '',
    gamepassUrl: '',
    gamepassName: '',
    paymentMethod:
      activePaymentMethods[0]?.id ?? paymentMethods[0]?.id ?? 'qris',
    promoCode: '',
  };

  const subtotal = (draft.product?.price ?? 0) * draft.quantity;
  const totalRobux = (draft.product?.robuxAmount ?? 0) * draft.quantity;

  const usernameValidation = useMemo(
    () => validateRobloxUsername(draft.robloxUsername),
    [draft.robloxUsername]
  );

  const promoResult = useMemo(() => {
    const raw = applyPromoCode(subtotal, draft.promoCode, promos);
    if (!raw.valid) return raw;
    const minPayable = 1000;
    const clampedDiscount = Math.min(
      raw.discount,
      Math.max(0, subtotal - minPayable)
    );
    return {
      ...raw,
      discount: clampedDiscount,
      finalTotal: Math.max(minPayable, subtotal - clampedDiscount),
    };
  }, [subtotal, draft.promoCode, promos]);

  const selectedMethod =
    activePaymentMethods.find((m) => m.id === draft.paymentMethod) ??
    activePaymentMethods[0] ??
    paymentMethods[0];

  const activeDeliveryMethods = useMemo(
    () => DELIVERY_METHODS.filter((d) => d.active),
    []
  );

  const selectedDelivery =
    activeDeliveryMethods.find((d) => d.id === draft.deliveryMethod) ??
    activeDeliveryMethods[0] ??
    DELIVERY_METHODS[0];

  const handleApplyPromo = () => {
    const res = applyPromoCode(subtotal, promoInput, promos);
    if (!promoInput.trim()) {
      updateCheckoutDraft({ promoCode: '' });
      return;
    }
    if (res.valid) {
      updateCheckoutDraft({ promoCode: promoInput.trim().toUpperCase() });
      showToast(res.message, 'success');
    } else {
      updateCheckoutDraft({ promoCode: '' });
      showToast(res.message, 'error');
    }
  };

  const handleCopyAccount = async () => {
    try {
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(
          selectedMethod.accountNumber.replace(/\s+/g, '')
        );
      }
      showToast('Nomor rekening disalin!', 'success');
    } catch {
      showToast(`Rekening: ${selectedMethod.accountNumber}`, 'info');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingOrder) return;
    if (!usernameValidation.valid) {
      setSubmitError(usernameValidation.error);
      showToast(
        usernameValidation.error ?? 'Periksa kembali username Roblox kamu.',
        'error'
      );
      return;
    }
    if (lookupStatus === 'not_found') {
      const msg =
        'Username Roblox tidak ditemukan. Periksa kembali ejaan lalu klik Cek Akun.';
      setSubmitError(msg);
      showToast(msg, 'error');
      return;
    }
    setSubmitError(null);
    setSubmittingOrder(true);
    const res = await createOrderFromDraft();
    setSubmittingOrder(false);
    if (!res.ok && res.error) {
      setSubmitError(res.error);
    }
  };

  if (!checkoutDraft) {
    return (
      <div className="glass-card rounded-[24px] p-8 text-center space-y-4 my-6">
        <p className="text-lg font-bold text-slate-900">
          Belum ada paket yang dipilih
        </p>
        <button
          type="button"
          onClick={() => goProducts('semua')}
          className="btn-primary-blue px-6 py-3 rounded-xl text-white font-bold text-sm cursor-pointer"
        >
          Pilih Paket Robux
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5 pb-12" noValidate>
      <div className="flex items-center gap-3 pt-1">
        <button
          type="button"
          onClick={goBack}
          aria-label="Kembali"
          className="w-11 h-11 rounded-full glass-card flex items-center justify-center text-slate-800 hover:text-[#1C6EF2] transition-colors shrink-0 cursor-pointer"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
        <div>
          <h1 className="text-[22px] sm:text-2xl font-extrabold tracking-tight text-slate-900 leading-tight">
            Checkout
          </h1>
          <p className="text-xs sm:text-sm font-medium text-slate-500">
            Cek akun Roblox, pilih cara kirim, lalu selesaikan pembayaran
          </p>
        </div>
      </div>

      <div className="max-w-lg mx-auto px-2 pt-1">
        <div className="relative flex items-center justify-between">
          <div
            aria-hidden="true"
            className="absolute left-8 right-8 top-4 h-[2px] bg-blue-100"
          />
          {[
            { step: 1, label: 'Pesanan', active: true },
            { step: 2, label: 'Pembayaran', active: false },
            { step: 3, label: 'Selesai', active: false },
          ].map((item) => (
            <div
              key={item.step}
              className="relative z-10 flex flex-col items-center gap-1.5"
            >
              <div
                className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-extrabold tabular-nums ${
                  item.active
                    ? 'btn-primary-blue text-white'
                    : 'bg-blue-100/90 text-slate-500'
                }`}
              >
                {item.step}
              </div>
              <span
                className={`text-xs font-bold ${
                  item.active ? 'text-[#1C6EF2]' : 'text-slate-600'
                }`}
              >
                {item.label}
              </span>
            </div>
          ))}
        </div>
      </div>

      {!isAuthenticated && (
        <div className="glass-card rounded-[20px] px-4 py-3 flex flex-wrap items-center justify-between gap-3 border border-blue-200/80">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-blue-50 text-[#1C6EF2] flex items-center justify-center shrink-0">
              <LogIn className="w-4 h-4" strokeWidth={1.9} />
            </div>
            <p className="text-xs font-semibold text-slate-700">
              Punya akun Sultan Store? Masuk supaya riwayat pesanan dan akun Roblox kamu tersimpan otomatis.
            </p>
          </div>
          <button
            type="button"
            onClick={() => goAuth('login', 'checkout')}
            className="px-3.5 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-[#1C6EF2] text-xs font-extrabold whitespace-nowrap shrink-0 cursor-pointer"
          >
            Masuk / Daftar
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-7 space-y-5">
          {/* Detail Pesanan */}
          <section className="glass-card rounded-[24px] p-5 space-y-4">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-blue-50 text-[#1C6EF2] flex items-center justify-center">
                <Package className="w-4 h-4" strokeWidth={1.85} />
              </div>
              <h2 className="text-base font-extrabold text-slate-900">
                Detail Pesanan
              </h2>
            </div>

            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3.5 min-w-0">
                <RobuxCube variant="single" size="md" className="shrink-0" />
                <div className="min-w-0">
                  <p className="text-base sm:text-lg font-extrabold text-slate-900 truncate">
                    {draft.product.name}
                  </p>
                  <p className="text-xs sm:text-sm font-medium text-slate-500 tabular-nums">
                    Total diterima bersih: {formatRobux(totalRobux)}
                  </p>
                </div>
              </div>
              <div className="text-right shrink-0">
                <span className="inline-block bg-slate-100 text-slate-700 text-xs font-bold px-2.5 py-0.5 rounded-lg tabular-nums">
                  x{draft.quantity}
                </span>
                <p className="text-base sm:text-lg font-extrabold text-[#1C6EF2] tabular-nums mt-1">
                  {formatRupiah(subtotal)}
                </p>
              </div>
            </div>
          </section>

          {/* Data Akun Roblox (Real API Verification) */}
          <section className="glass-card rounded-[24px] p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-blue-50 text-[#1C6EF2] flex items-center justify-center">
                  <User className="w-4 h-4" />
                </div>
                <h2 className="text-base font-extrabold text-slate-900">
                  Data Akun Roblox
                </h2>
              </div>
              <span className="text-[11px] font-bold text-[#1C6EF2] bg-blue-50 px-2.5 py-1 rounded-full">
                Cek Otomatis
              </span>
            </div>

            <RobloxAccountVerifier
              inputId="checkout-roblox-username"
              username={draft.robloxUsername}
              userId={draft.robloxUserId}
              displayName={draft.robloxDisplayName}
              avatarUrl={draft.robloxAvatarUrl}
              verified={draft.robloxVerified}
              onUsernameChange={(nextVal) => {
                updateCheckoutDraft({
                  robloxUsername: nextVal,
                  robloxUserId: '',
                  robloxDisplayName: '',
                  robloxAvatarUrl: '',
                  robloxVerified: false,
                });
                if (submitError) setSubmitError(null);
              }}
              onAccountVerified={(acc) => {
                if (acc) {
                  updateCheckoutDraft({
                    robloxUsername: acc.username,
                    robloxUserId: acc.id,
                    robloxDisplayName: acc.displayName,
                    robloxAvatarUrl: acc.avatarUrl,
                    robloxVerified: true,
                  });
                  showToast(
                    `Akun Roblox @${acc.username} terverifikasi!`,
                    'success'
                  );
                } else {
                  updateCheckoutDraft({ robloxVerified: false });
                }
              }}
              onLookupStatusChange={setLookupStatus}
            />

            {submitError && (
              <p
                role="alert"
                className="text-xs font-semibold text-rose-600 px-1"
              >
                {submitError}
              </p>
            )}

            <div className="rounded-2xl bg-[#E7F0FF] px-4 py-3 flex items-start gap-3">
              <Info className="w-4 h-4 text-[#1C6EF2] shrink-0 mt-0.5" />
              <p className="text-xs sm:text-[13px] font-medium text-[#1E40AF] leading-relaxed">
                Pastikan avatar dan username Roblox sesuai akunmu. Sultan Store tidak pernah meminta password akun Roblox.
              </p>
            </div>
          </section>

          {/* Metode Pengiriman Robux (Aktif: Via Transfer Robux) */}
          <section className="glass-card rounded-[24px] p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-blue-50 text-[#1C6EF2] flex items-center justify-center">
                  <Send className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-base font-extrabold text-slate-900">
                    Metode Pengiriman Robux
                  </h2>
                  <p className="text-xs text-slate-500">
                    Pengiriman langsung Via Transfer Robux, terima utuh tanpa potongan
                  </p>
                </div>
              </div>
              <span className="text-[11px] font-extrabold px-2.5 py-1 rounded-full bg-indigo-100 text-indigo-700 whitespace-nowrap shrink-0">
                Terima Bersih
              </span>
            </div>

            <div className="space-y-3">
              {activeDeliveryMethods.map((method) => (
                <div
                  key={method.id}
                  data-testid={`delivery-method-${method.id}`}
                  className="rounded-2xl p-4 bg-blue-50/85 border border-[#1C6EF2] ring-1 ring-[#1C6EF2] flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-white text-[#1C6EF2] flex items-center justify-center shrink-0 shadow-2xs">
                      <ArrowLeftRight className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-extrabold text-slate-900">
                        {method.name}
                      </p>
                      <p className="text-xs font-semibold text-slate-600 mt-0.5">
                        {method.eta} · {method.badge}
                      </p>
                    </div>
                  </div>
                  <CheckCircle2 className="w-5 h-5 text-[#1C6EF2] shrink-0" />
                </div>
              ))}

              <div
                data-testid="delivery-transfer-info"
                className="rounded-2xl bg-indigo-50/80 border border-indigo-200/80 p-4 space-y-3"
              >
                <p className="text-xs text-indigo-950/85 leading-relaxed">
                  Robux masuk utuh{' '}
                  <strong>{formatRobux(totalRobux)}</strong> ke akun{' '}
                  <strong>@{draft.robloxUsername || 'kamu'}</strong> tanpa
                  potongan pajak. Setelah pembayaran terkonfirmasi, pengiriman
                  Robux langsung diproses ke akun tujuan.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] font-bold text-indigo-900/90">
                  <div className="rounded-xl bg-white/85 border border-indigo-100 px-3 py-2 flex items-center gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                    <span>Masuk penuh {formatRobux(totalRobux)}</span>
                  </div>
                  <div className="rounded-xl bg-white/85 border border-indigo-100 px-3 py-2 flex items-center gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                    <span>Proses otomatis 1–5 menit</span>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Metode Pembayaran */}
          <section className="glass-card rounded-[24px] p-5 space-y-3.5">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-blue-50 text-[#1C6EF2] flex items-center justify-center">
                <CreditCard className="w-4 h-4" />
              </div>
              <h2 className="text-base font-extrabold text-slate-900">
                Metode Pembayaran
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {activePaymentMethods.map((method) => {
                const selected = selectedMethod?.id === method.id;
                return (
                  <button
                    key={method.id}
                    type="button"
                    data-testid={`checkout-pay-${method.id}`}
                    onClick={() =>
                      updateCheckoutDraft({ paymentMethod: method.id })
                    }
                    className={`rounded-2xl p-3.5 text-left border transition-all cursor-pointer ${
                      selected
                        ? 'bg-blue-50/90 border-[#1C6EF2] ring-1 ring-[#1C6EF2]'
                        : 'bg-white/70 border-slate-100 hover:border-blue-200'
                    }`}
                  >
                    <p className="text-sm font-extrabold text-slate-900">
                      {method.shortName}
                    </p>
                    <p className="text-[11px] font-medium text-slate-500 mt-0.5">
                      {method.badge}
                    </p>
                  </button>
                );
              })}
            </div>

            {selectedMethod?.provider === 'doit' ? (
              <div
                data-testid="checkout-doit-info"
                className="rounded-2xl bg-blue-50/80 border border-blue-200/80 px-4 py-3.5 flex items-start gap-3"
              >
                <CheckCircle2 className="w-5 h-5 text-[#1C6EF2] shrink-0 mt-0.5" />
                <div className="space-y-1 text-xs">
                  <p className="font-extrabold text-slate-900">
                    {selectedMethod.name} · Verifikasi Otomatis Instan
                  </p>
                  <p className="text-slate-600 leading-relaxed">
                    Setelah klik <strong>Buat Pesanan</strong>, kode{' '}
                    {selectedMethod.gatewayRail === 'va'
                      ? 'Virtual Account'
                      : 'QRIS otomatis'}{' '}
                    langsung tampil dengan nominal pas{' '}
                    <strong className="text-[#1C6EF2] tabular-nums">
                      {formatRupiah(promoResult.finalTotal)}
                    </strong>
                    . Status langsung lunas otomatis tanpa upload bukti transfer.
                  </p>
                </div>
              </div>
            ) : selectedMethod?.kind === 'qris' ? (
              <DynamicQrisCard
                qrisPayload={selectedMethod.qrisPayload}
                amount={promoResult.finalTotal}
                merchantName={
                  selectedMethod.qrisMerchantName || selectedMethod.accountName
                }
                merchantCity={selectedMethod.qrisMerchantCity}
                nmid={selectedMethod.qrisNmid || selectedMethod.accountNumber}
                onToast={showToast}
              />
            ) : selectedMethod ? (
              <div className="rounded-2xl bg-white/80 border border-blue-100 px-4 py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold text-slate-500">
                    {selectedMethod.name} · {selectedMethod.accountName}
                  </p>
                  <p
                    data-testid="checkout-account-number"
                    className="text-sm font-extrabold font-mono text-slate-900 tabular-nums mt-0.5"
                  >
                    {selectedMethod.accountNumber}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleCopyAccount}
                  className="px-3 py-2 rounded-xl bg-blue-50 text-[#1C6EF2] hover:bg-blue-100 text-xs font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>Salin</span>
                </button>
              </div>
            ) : null}
          </section>
        </div>

        <div className="lg:col-span-5 space-y-5 lg:sticky lg:top-24">
          <section className="glass-card rounded-[24px] p-5 space-y-3">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-blue-50 text-[#1C6EF2] flex items-center justify-center">
                <Tag className="w-4 h-4" />
              </div>
              <h2 className="text-base font-extrabold text-slate-900">
                Kode Promo
              </h2>
            </div>
            <div className="flex gap-2">
              <label htmlFor="promo-code-input" className="sr-only">
                Kode Promo
              </label>
              <input
                id="promo-code-input"
                type="text"
                value={promoInput}
                onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
                placeholder="Contoh: SULTAN10"
                className="flex-1 min-w-0 rounded-xl bg-[#F4F8FF] border border-blue-100 px-3.5 py-2.5 text-sm font-bold text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <button
                type="button"
                onClick={handleApplyPromo}
                className="px-4 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Terapkan
              </button>
            </div>
            {promoResult.valid && (
              <p className="text-xs font-bold text-emerald-600">
                {promoResult.message}
              </p>
            )}
          </section>

          <section className="glass-card rounded-[24px] p-5 space-y-4">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-blue-50 text-[#1C6EF2] flex items-center justify-center">
                <ReceiptText className="w-4 h-4" strokeWidth={1.85} />
              </div>
              <h2 className="text-base font-extrabold text-slate-900">
                Ringkasan Pembayaran
              </h2>
            </div>

            <div className="space-y-2.5 text-sm">
              <div className="flex items-center justify-between text-slate-600">
                <span className="font-medium">Metode Kirim</span>
                <span className="font-bold text-slate-900">
                  {selectedDelivery.shortName}
                </span>
              </div>
              <div className="flex items-center justify-between text-slate-600">
                <span className="font-medium">Harga Produk</span>
                <span className="font-bold text-slate-900 tabular-nums">
                  {formatRupiah(subtotal)}
                </span>
              </div>
              {promoResult.valid && (
                <div className="flex items-center justify-between text-emerald-600">
                  <span className="font-medium">
                    Diskon ({promoResult.promo?.code})
                  </span>
                  <span className="font-bold tabular-nums">
                    -{formatRupiah(promoResult.discount)}
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between text-slate-600">
                <span className="font-medium">Biaya Layanan</span>
                <span className="font-bold text-emerald-600">Gratis</span>
              </div>
              <div className="border-t border-slate-100 pt-3 flex items-center justify-between">
                <span className="text-base font-extrabold text-slate-900">
                  Total
                </span>
                <span
                  data-testid="checkout-total"
                  className="text-2xl font-extrabold text-[#1C6EF2] tabular-nums"
                >
                  {formatRupiah(promoResult.finalTotal)}
                </span>
              </div>
            </div>
          </section>

          <button
            type="submit"
            disabled={submittingOrder}
            className="w-full btn-primary-blue h-14 rounded-full text-white text-base font-bold flex items-center justify-center gap-2.5 disabled:opacity-60 transition-transform cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2"
          >
            {submittingOrder ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                <span>Membuat Pesanan...</span>
              </>
            ) : (
              <>
                <ShoppingCart className="w-5 h-5" />
                <span>Buat Pesanan</span>
              </>
            )}
          </button>
        </div>
      </div>
    </form>
  );
}
