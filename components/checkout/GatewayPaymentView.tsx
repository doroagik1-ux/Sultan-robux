'use client';

import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronLeft,
  Clock,
  Copy,
  Download,
  ExternalLink,
  Landmark,
  Loader2,
  QrCode,
  RefreshCw,
  ShieldCheck,
  ShoppingCart,
} from 'lucide-react';
import { useStore } from '@/lib/store/context';
import { formatRupiah } from '@/lib/store/logic';
import type { Order } from '@/lib/types';

function formatCountdown(msRemaining: number): string {
  const totalSec = Math.max(0, Math.floor(msRemaining / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return hrs > 0
    ? `${pad(hrs)}:${pad(mins)}:${pad(secs)}`
    : `${pad(mins)}:${pad(secs)}`;
}

export function GatewayPaymentView({ order }: { order: Order }) {
  const {
    paymentMethods,
    goBack,
    syncOrderPaymentStatus,
    retryOrderPayment,
    openHelpModal,
    showToast,
  } = useStore();

  const [qrState, setQrState] = useState<{
    source: string;
    dataUrl: string;
  }>({ source: '', dataUrl: '' });
  const [checking, setChecking] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const method = useMemo(
    () => paymentMethods.find((m) => m.id === order.paymentMethod) ?? null,
    [order.paymentMethod, paymentMethods]
  );

  // Render QRIS image directly from doit.id `qr_content`
  useEffect(() => {
    const source = order.gatewayQrContent ?? '';
    if (!source) return;
    let cancelled = false;
    void QRCode.toDataURL(source, {
      errorCorrectionLevel: 'M',
      margin: 2,
      width: 440,
      color: { dark: '#0B1528', light: '#FFFFFF' },
    })
      .then((url) => {
        if (!cancelled) setQrState({ source, dataUrl: url });
      })
      .catch(() => {
        if (!cancelled) setQrState({ source, dataUrl: '' });
      });
    return () => {
      cancelled = true;
    };
  }, [order.gatewayQrContent]);

  const qrDataUrl =
    order.gatewayQrContent && qrState.source === order.gatewayQrContent
      ? qrState.dataUrl
      : '';

  // Countdown tick
  useEffect(() => {
    if (!order.gatewayExpiresAt || order.gatewayStatus === 'paid') return;
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [order.gatewayExpiresAt, order.gatewayStatus]);

  const expiresMs = order.gatewayExpiresAt
    ? new Date(order.gatewayExpiresAt).getTime()
    : null;
  const remainingMs =
    expiresMs !== null && !Number.isNaN(expiresMs) ? expiresMs - nowMs : null;
  const isExpired =
    order.gatewayStatus === 'expired' ||
    (remainingMs !== null && remainingMs <= 0 && order.gatewayStatus !== 'paid');

  // Auto-poll payment status every 5 seconds while tab is visible,
  // and immediately re-sync when the buyer returns from their m-banking / e-wallet app.
  useEffect(() => {
    if (
      order.status !== 'waiting_proof' ||
      order.gatewayStatus === 'paid' ||
      isExpired
    ) {
      return;
    }
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void syncOrderPaymentStatus(order.id, true);
      }
    }, 5000);
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void syncOrderPaymentStatus(order.id, true);
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [isExpired, order.gatewayStatus, order.id, order.status, syncOrderPaymentStatus]);

  const handleCopy = async (key: string, value: string, label: string) => {
    try {
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(value);
      }
      setCopiedField(key);
      showToast(`${label} berhasil disalin!`, 'success');
      window.setTimeout(() => {
        setCopiedField((prev) => (prev === key ? null : prev));
      }, 1800);
    } catch {
      showToast(`${label}: ${value}`, 'info');
    }
  };

  const handleDownloadQr = () => {
    if (!qrDataUrl) return;
    const link = document.createElement('a');
    link.href = qrDataUrl;
    link.download = `QRIS-${order.id.replace(/[^A-Za-z0-9_-]/g, '')}.png`;
    link.click();
    showToast('Gambar QRIS disimpan ke perangkat.', 'success');
  };

  const handleManualCheck = async () => {
    if (checking) return;
    setChecking(true);
    await syncOrderPaymentStatus(order.id, false);
    setChecking(false);
  };

  const handleRetry = async () => {
    if (retrying) return;
    setRetrying(true);
    await retryOrderPayment(order.id);
    setRetrying(false);
  };

  const isQris =
    order.gatewayRail === 'qris' || Boolean(order.gatewayQrContent);

  return (
    <div className="space-y-5 pb-12" data-testid="gateway-payment-view">
      {/* Header */}
      <div className="flex items-center gap-3 pt-1">
        <button
          type="button"
          onClick={goBack}
          aria-label="Kembali"
          className="w-11 h-11 rounded-full glass-card flex items-center justify-center text-slate-800 hover:text-[#1C6EF2] transition-colors shrink-0 cursor-pointer"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
        <div className="min-w-0">
          <h1 className="text-[20px] sm:text-2xl font-extrabold tracking-tight text-slate-900 leading-tight truncate">
            Pembayaran Otomatis
          </h1>
          <p className="text-xs sm:text-sm font-medium text-slate-500 truncate">
            Verifikasi otomatis instan, tanpa perlu upload bukti transfer
          </p>
        </div>
      </div>

      {/* Order Summary Strip */}
      <div className="glass-card rounded-[22px] p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-11 h-11 rounded-2xl bg-blue-50 text-[#1C6EF2] flex items-center justify-center shrink-0">
            <ShoppingCart className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-sm sm:text-base font-extrabold text-slate-900 font-mono truncate">
              Pesanan {order.id}
            </p>
            <p className="text-xs sm:text-sm font-semibold text-slate-500 tabular-nums">
              {order.productName} • @{order.robloxUsername}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {remainingMs !== null && !isExpired && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-amber-50 border border-amber-200/80 text-amber-800 text-xs font-extrabold tabular-nums">
              <Clock className="w-3.5 h-3.5" />
              <span>{formatCountdown(remainingMs)}</span>
            </span>
          )}
          <span
            className={`text-xs font-bold px-3 py-1.5 rounded-full whitespace-nowrap ${
              isExpired
                ? 'bg-rose-50 text-rose-700 border border-rose-200'
                : 'btn-primary-blue text-white'
            }`}
          >
            {isExpired ? 'Kedaluwarsa' : 'Menunggu Bayar'}
          </span>
        </div>
      </div>

      {/* Expired Banner */}
      {isExpired && (
        <div className="rounded-[24px] bg-rose-50/95 border border-rose-200 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5">
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <p className="text-sm font-extrabold text-rose-900">
                Batas waktu pembayaran sudah berakhir
              </p>
              <p className="text-xs text-rose-700">
                Klik tombol di samping untuk membuat QRIS / Virtual Account baru tanpa perlu ulang checkout.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={retrying}
            onClick={() => void handleRetry()}
            className="btn-primary-blue px-5 py-2.5 rounded-xl text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shrink-0 disabled:opacity-60 cursor-pointer"
          >
            {retrying ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <RefreshCw className="w-4 h-4" />
            )}
            <span>Buat Pembayaran Baru</span>
          </button>
        </div>
      )}

      {/* Main Payment Card */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <section className="lg:col-span-7 glass-card rounded-[26px] p-5 sm:p-6 space-y-5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-blue-50 text-[#1C6EF2] flex items-center justify-center">
                {isQris ? (
                  <QrCode className="w-5 h-5" />
                ) : (
                  <Landmark className="w-5 h-5" />
                )}
              </div>
              <div>
                <h2 className="text-base font-extrabold text-slate-900">
                  {method?.name?.replace(/\s*\(doit\.id\)/gi, '') ??
                    (isQris
                      ? 'QRIS Otomatis'
                      : 'Virtual Account Otomatis')}
                </h2>
                <p className="text-xs text-slate-500">
                  Verifikasi otomatis tanpa perlu kirim bukti transfer
                </p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1 text-[11px] font-extrabold bg-emerald-50 text-emerald-700 border border-emerald-200/80 px-2.5 py-1 rounded-full shrink-0">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Otomatis</span>
            </span>
          </div>

          {/* Total Amount Box */}
          <div className="rounded-2xl sky-banner-bg border border-white/95 p-4 flex items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Total Bayar Pas
              </p>
              <p className="text-2xl sm:text-3xl font-extrabold text-[#1C6EF2] tabular-nums tracking-tight mt-0.5">
                {formatRupiah(order.totalPrice)}
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                void handleCopy(
                  'amount',
                  String(order.totalPrice),
                  'Nominal pembayaran'
                )
              }
              className="px-3.5 py-2 rounded-xl bg-white/90 hover:bg-white text-[#1C6EF2] text-xs font-extrabold inline-flex items-center gap-1.5 shadow-2xs cursor-pointer"
            >
              {copiedField === 'amount' ? (
                <Check className="w-3.5 h-3.5 text-emerald-600" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              <span>Salin Nominal</span>
            </button>
          </div>

          {/* QRIS Display */}
          {isQris && qrDataUrl && !isExpired ? (
            <div className="flex flex-col items-center gap-4 pt-1">
              <div className="p-4 rounded-[24px] bg-white border border-blue-100 shadow-[0_12px_30px_-14px_rgba(37,99,235,0.22)]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={qrDataUrl}
                  alt={`QRIS Pembayaran ${order.id}`}
                  className="w-56 h-56 sm:w-64 sm:h-64 object-contain"
                />
              </div>
              <p className="text-xs text-slate-600 text-center max-w-sm leading-relaxed">
                Scan QRIS menggunakan <strong>BCA Mobile, Livin&apos;, BRImo, DANA, GoPay, OVO, atau ShopeePay</strong>. Nominal{' '}
                <strong>{formatRupiah(order.totalPrice)}</strong> sudah terkunci otomatis.
              </p>
              <button
                type="button"
                onClick={handleDownloadQr}
                className="px-5 py-2.5 rounded-full bg-blue-50 hover:bg-blue-100 text-[#1C6EF2] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Unduh Gambar QRIS</span>
              </button>
            </div>
          ) : null}

          {/* Virtual Account Display */}
          {!isQris && order.gatewayVaNumber && !isExpired ? (
            <div className="rounded-2xl liquid-glass-input p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-500">
                  Nomor Virtual Account ({(order.gatewayBankCode || 'BANK').toUpperCase()})
                </span>
                <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                  Cek Otomatis
                </span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-xl sm:text-2xl font-extrabold font-mono text-slate-900 tracking-wider tabular-nums break-all">
                  {order.gatewayVaNumber}
                </p>
                <button
                  type="button"
                  onClick={() =>
                    void handleCopy(
                      'va',
                      order.gatewayVaNumber ?? '',
                      'Nomor Virtual Account'
                    )
                  }
                  className="btn-primary-blue px-4 py-2 rounded-xl text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {copiedField === 'va' ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>Salin Nomor VA</span>
                </button>
              </div>
              <p className="text-xs text-slate-500 leading-relaxed">
                Transfer sesuai nominal pas melalui menu <strong>Virtual Account</strong> di m-banking / ATM. Pembayaran terdeteksi otomatis dalam beberapa detik.
              </p>
            </div>
          ) : null}

          {/* Hosted Checkout Link (always offered as alternate) */}
          {order.gatewayHostedUrl && !isExpired && (
            <div className="pt-1 flex flex-wrap items-center justify-center gap-2.5">
              <a
                href={order.gatewayHostedUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full sm:w-auto px-5 py-3 rounded-full bg-white/95 border border-blue-200/80 hover:border-[#1C6EF2] text-slate-800 hover:text-[#1C6EF2] text-xs font-extrabold inline-flex items-center justify-center gap-2 transition-colors"
              >
                <span>Buka Halaman Pembayaran Alternatif</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          )}
        </section>

        {/* Right Side: Live Auto-Check & Guide */}
        <div className="lg:col-span-5 space-y-4">
          <section className="glass-card rounded-[24px] p-5 space-y-4">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                <CheckCircle2 className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">
                  Status Terpantau Otomatis
                </h3>
                <p className="text-[11px] text-slate-500">
                  Halaman ini mengecek status otomatis setiap 5 detik
                </p>
              </div>
            </div>

            <ol className="space-y-2 text-xs text-slate-600 list-decimal pl-4 leading-relaxed">
              <li>
                Selesaikan pembayaran sesuai nominal pas{' '}
                <strong className="text-slate-900">
                  {formatRupiah(order.totalPrice)}
                </strong>
                .
              </li>
              <li>
                Tidak perlu screenshot atau upload bukti transfer secara manual.
              </li>
              <li>
                Begitu dana diterima, status otomatis berubah menjadi{' '}
                <strong className="text-[#1C6EF2]">Pembayaran Diterima</strong>{' '}
                dan sistem kami langsung memproses pengiriman Robux ke{' '}
                <strong>@{order.robloxUsername}</strong>.
              </li>
            </ol>

            {order.gatewayPaymentId && (
              <p className="text-[11px] font-mono text-slate-400 pt-1">
                ID Pembayaran: {order.gatewayPaymentId}
              </p>
            )}

            <button
              type="button"
              disabled={checking}
              onClick={() => void handleManualCheck()}
              className="w-full btn-primary-blue h-12 rounded-full text-white text-sm font-extrabold flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
            >
              {checking ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Memeriksa Pembayaran...</span>
                </>
              ) : (
                <>
                  <RefreshCw className="w-4 h-4" />
                  <span>Cek Status Pembayaran</span>
                </>
              )}
            </button>
          </section>

          <button
            type="button"
            onClick={() => openHelpModal(order.id)}
            className="w-full py-3.5 px-4 rounded-2xl glass-card text-xs font-bold text-slate-600 hover:text-[#1C6EF2] transition-colors cursor-pointer"
          >
            Sudah bayar tapi status belum berubah? Hubungi CS WhatsApp
          </button>
        </div>
      </div>
    </div>
  );
}
