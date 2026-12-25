'use client';

import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  QrCode,
} from 'lucide-react';
import { generateDynamicQris } from '@/lib/qris/emvco';
import { formatRupiah } from '@/lib/store/logic';

interface DynamicQrisCardProps {
  qrisPayload?: string;
  amount: number;
  merchantName?: string;
  merchantCity?: string;
  nmid?: string;
  orderId?: string;
  compact?: boolean;
  onToast?: (msg: string, tone?: 'info' | 'success' | 'error') => void;
}

export function DynamicQrisCard({
  qrisPayload,
  amount,
  merchantName,
  merchantCity,
  nmid,
  orderId,
  compact = false,
  onToast,
}: DynamicQrisCardProps) {
  const dynamic = useMemo(() => {
    if (!qrisPayload?.trim()) return null;
    return generateDynamicQris(qrisPayload, amount);
  }, [qrisPayload, amount]);

  const [qrState, setQrState] = useState<{
    payload: string;
    dataUrl: string;
  }>({ payload: '', dataUrl: '' });

  const targetPayload = dynamic?.ok ? dynamic.payload : '';

  useEffect(() => {
    if (!targetPayload) return;
    let cancelled = false;

    QRCode.toDataURL(targetPayload, {
      width: 360,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#0F172A',
        light: '#FFFFFF',
      },
    })
      .then((url) => {
        if (!cancelled) {
          setQrState({ payload: targetPayload, dataUrl: url });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setQrState({ payload: targetPayload, dataUrl: '' });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [targetPayload]);

  if (!qrisPayload?.trim()) {
    return (
      <div className="rounded-2xl bg-amber-50/90 border border-amber-200/80 p-4 flex items-start gap-3">
        <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
        <div className="text-xs text-amber-800 leading-relaxed">
          <p className="font-extrabold">QRIS toko belum diatur</p>
          <p className="mt-0.5">
            Silakan pilih metode transfer bank atau e-wallet, atau tunggu admin mengunggah QRIS toko.
          </p>
        </div>
      </div>
    );
  }

  if (!dynamic || !dynamic.ok) {
    return (
      <div className="rounded-2xl bg-rose-50/90 border border-rose-200/80 p-4 flex items-start gap-3">
        <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
        <p className="text-xs font-semibold text-rose-700">
          {dynamic?.error ?? 'Gagal menyiapkan kode QRIS untuk nominal ini.'}
        </p>
      </div>
    );
  }

  const resolvedMerchant = merchantName || dynamic.merchantName || 'SULTAN STORE';
  const resolvedCity = merchantCity || dynamic.merchantCity;
  const resolvedNmid = nmid || dynamic.nmid;
  const qrDataUrl = qrState.payload === targetPayload ? qrState.dataUrl : '';

  const handleDownloadQris = () => {
    if (!qrDataUrl) return;

    // Render clean branded QRIS PNG with exact amount so mobile buyers can scan from gallery
    const canvas = document.createElement('canvas');
    canvas.width = 720;
    canvas.height = 960;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const qrImg = new window.Image();
    qrImg.onload = () => {
      // Soft light blue-white background
      const grad = ctx.createLinearGradient(0, 0, 0, 960);
      grad.addColorStop(0, '#F0F6FF');
      grad.addColorStop(1, '#FFFFFF');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 720, 960);

      // Header bar
      ctx.fillStyle = '#1C6EF2';
      ctx.fillRect(0, 0, 720, 124);

      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 34px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('QRIS SULTAN STORE', 360, 62);

      ctx.font = '600 20px system-ui, -apple-system, sans-serif';
      ctx.fillStyle = '#DBEAFE';
      ctx.fillText(
        orderId ? `Pesanan ${orderId} · Nominal Otomatis` : 'Nominal Otomatis Terisi',
        360,
        98
      );

      // Merchant info
      ctx.fillStyle = '#0F172A';
      ctx.font = 'bold 30px system-ui, -apple-system, sans-serif';
      ctx.fillText(resolvedMerchant.toUpperCase(), 360, 184);

      if (resolvedNmid) {
        ctx.fillStyle = '#64748B';
        ctx.font = '600 18px monospace';
        ctx.fillText(`NMID: ${resolvedNmid}`, 360, 218);
      }

      // White QR container
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = '#DBEAFE';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.roundRect(120, 248, 480, 480, 28);
      ctx.fill();
      ctx.stroke();

      ctx.drawImage(qrImg, 152, 280, 416, 416);

      // Exact Amount Pill
      ctx.fillStyle = '#EFF6FF';
      ctx.beginPath();
      ctx.roundRect(120, 756, 480, 102, 22);
      ctx.fill();

      ctx.fillStyle = '#475569';
      ctx.font = 'bold 20px system-ui, -apple-system, sans-serif';
      ctx.fillText('TOTAL BAYAR OTOMATIS', 360, 792);

      ctx.fillStyle = '#1C6EF2';
      ctx.font = 'bold 40px system-ui, -apple-system, sans-serif';
      ctx.fillText(formatRupiah(dynamic.amount), 360, 840);

      // Footer
      ctx.fillStyle = '#64748B';
      ctx.font = '500 18px system-ui, -apple-system, sans-serif';
      ctx.fillText(
        'Scan via BCA, Mandiri, BRI, GoPay, DANA, OVO, atau ShopeePay',
        360,
        908
      );

      const link = document.createElement('a');
      const safeOrder = orderId ? orderId.replace(/[^a-zA-Z0-9-]/g, '') : 'Checkout';
      link.download = `QRIS-SultanStore-${safeOrder}-${dynamic.amount}.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();

      onToast?.('Gambar QRIS berhasil diunduh ke perangkatmu!', 'success');
    };
    qrImg.src = qrDataUrl;
  };

  return (
    <div
      data-testid="dynamic-qris-card"
      data-qris-amount={dynamic.amount}
      data-qris-payload={dynamic.payload}
      className={`rounded-[24px] sky-banner-bg border border-white/95 shadow-[0_12px_30px_-12px_rgba(37,99,235,0.2)] ${
        compact ? 'p-4 space-y-3' : 'p-5 space-y-4'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-white/90 text-[#1C6EF2] flex items-center justify-center shadow-2xs">
            <QrCode className="w-4 h-4" strokeWidth={2} />
          </div>
          <div className="min-w-0">
            <p className="text-xs sm:text-sm font-extrabold text-slate-900 leading-tight truncate">
              {resolvedMerchant}
            </p>
            <p className="text-[11px] font-medium text-slate-600 truncate">
              {[resolvedCity, resolvedNmid ? `NMID ${resolvedNmid}` : '']
                .filter(Boolean)
                .join(' · ') || 'QRIS Semua Bank & E-Wallet'}
            </p>
          </div>
        </div>

        <span className="inline-flex items-center gap-1 text-[11px] font-extrabold bg-emerald-500 text-white px-2.5 py-1 rounded-full shadow-2xs whitespace-nowrap">
          <CheckCircle2 className="w-3.5 h-3.5" />
          <span>Nominal Otomatis</span>
        </span>
      </div>

      <div className="flex flex-col sm:flex-row items-center gap-4">
        <div className="bg-white rounded-[22px] p-3 border border-blue-100 shadow-[0_10px_24px_-10px_rgba(15,23,42,0.16)] shrink-0">
          {qrDataUrl ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={qrDataUrl}
              alt={`QRIS pembayaran ${formatRupiah(dynamic.amount)}`}
              data-testid="dynamic-qris-image"
              className={`${compact ? 'w-44 h-44' : 'w-48 h-48 sm:w-52 sm:h-52'} rounded-xl object-contain block`}
            />
          ) : (
            <div
              className={`${compact ? 'w-44 h-44' : 'w-48 h-48 sm:w-52 sm:h-52'} rounded-xl bg-slate-100 animate-pulse flex items-center justify-center text-xs font-bold text-slate-400`}
            >
              Membuat QRIS...
            </div>
          )}
        </div>

        <div className="flex-1 w-full space-y-3 text-center sm:text-left">
          <div className="rounded-2xl bg-white/90 border border-white px-4 py-3 shadow-2xs">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Nominal Terkunci di QRIS
            </p>
            <p
              data-testid="dynamic-qris-amount"
              className="text-2xl font-extrabold text-[#1C6EF2] tabular-nums mt-0.5"
            >
              {formatRupiah(dynamic.amount)}
            </p>
            <p className="text-[11px] font-medium text-slate-500 mt-1 leading-snug">
              Saat di-scan, angka{' '}
              <strong className="text-slate-800">
                {formatRupiah(dynamic.amount)}
              </strong>{' '}
              langsung muncul otomatis, tidak perlu ketik manual.
            </p>
          </div>

          <button
            type="button"
            onClick={handleDownloadQris}
            disabled={!qrDataUrl}
            className="w-full btn-primary-blue h-11 px-4 rounded-xl text-white text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Unduh QRIS ({formatRupiah(dynamic.amount)})</span>
          </button>

          <p className="text-[11px] font-medium text-slate-600">
            Cocok untuk BCA, Mandiri, BRI, BNI, GoPay, DANA, OVO & ShopeePay.
          </p>
        </div>
      </div>
    </div>
  );
}
