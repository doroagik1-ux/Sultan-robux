'use client';

import React, { useState } from 'react';
import {
  ArrowLeftRight,
  BadgePercent,
  ChevronLeft,
  Headset,
  Minus,
  Plus,
  Share2,
  ShieldCheck,
  ShoppingCart,
  Timer,
  TrendingUp,
} from 'lucide-react';
import { useStore } from '@/lib/store/context';
import {
  formatRobux,
  formatRupiah,
} from '@/lib/store/logic';
import { RobuxCube } from '../shared/RobuxCube';

export function ProductDetailView() {
  const {
    selectedProduct,
    products,
    goBack,
    startCheckout,
    showToast,
    openHelpModal,
  } = useStore();

  const product = selectedProduct ?? products[1] ?? products[0];
  const [quantity, setQuantity] = useState(1);

  if (!product) return null;

  const totalPrice = product.price * quantity;
  const totalRobux = product.robuxAmount * quantity;

  const handleShare = async () => {
    const productUrl =
      typeof window !== 'undefined' && !product.id.startsWith('rbx-custom')
        ? `${window.location.origin}/produk/${encodeURIComponent(product.id)}`
        : 'https://sultanrobux.my.id/produk';
    const shareText = `${product.name} (${formatRupiah(product.price)}) di Sultan Store: ${productUrl}`;
    try {
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(productUrl);
      }
      showToast('Link halaman produk berhasil disalin!', 'success');
    } catch {
      showToast(shareText, 'info');
    }
  };

  return (
    <div className="space-y-5 pb-10">
      <div className="flex items-center justify-between gap-3 pt-1">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={goBack}
            aria-label="Kembali"
            className="w-11 h-11 rounded-full glass-card flex items-center justify-center text-slate-800 hover:text-[#1C6EF2] transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <h1 className="text-[20px] sm:text-2xl font-extrabold tracking-tight text-slate-900">
            Detail Produk
          </h1>
        </div>

        <button
          type="button"
          onClick={handleShare}
          aria-label="Bagikan produk"
          className="w-11 h-11 rounded-full glass-card flex items-center justify-center text-slate-800 hover:text-[#1C6EF2] transition-colors cursor-pointer"
        >
          <Share2 className="w-5 h-5" />
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-6 space-y-4">
          <div className="relative overflow-hidden rounded-[28px] sky-banner-bg border border-white/95 shadow-[0_14px_34px_-12px_rgba(37,99,235,0.22)] h-56 sm:h-72 flex items-center justify-center">
            {product.badge && (
              <span
                className={`absolute top-4 right-4 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold text-white shadow-md ${
                  product.badge === 'Populer'
                    ? 'bg-gradient-to-r from-[#9333EA] to-[#6366F1]'
                    : 'bg-gradient-to-r from-[#38BDF8] to-[#2563EB]'
                }`}
              >
                {product.badge === 'Populer' ? (
                  <TrendingUp className="w-3.5 h-3.5" strokeWidth={2.2} />
                ) : (
                  <BadgePercent className="w-3.5 h-3.5" strokeWidth={2.2} />
                )}
                {product.badge}
              </span>
            )}
            <RobuxCube variant={product.stackStyle} size="xl" />
          </div>

          <div className="space-y-2">
            <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900">
              {product.name}
            </h2>
            <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
              {product.description}
            </p>
          </div>
        </div>

        <div className="lg:col-span-6 space-y-4">
          <div className="grid grid-cols-3 gap-3">
            <div className="glass-card rounded-[20px] py-3.5 px-2 flex flex-col items-center gap-1.5 text-center">
              <Timer className="w-5 h-5 text-[#1C6EF2]" strokeWidth={1.85} />
              <span className="text-[12px] font-bold text-slate-800 whitespace-nowrap">
                Proses Cepat
              </span>
            </div>
            <div className="glass-card rounded-[20px] py-3.5 px-2 flex flex-col items-center gap-1.5 text-center">
              <ShieldCheck className="w-5 h-5 text-emerald-600" strokeWidth={1.85} />
              <span className="text-[12px] font-bold text-slate-800 whitespace-nowrap">
                Aman
              </span>
            </div>
            <button
              type="button"
              onClick={() => openHelpModal()}
              className="glass-card rounded-[20px] py-3.5 px-2 flex flex-col items-center gap-1.5 text-center hover:bg-white transition-colors cursor-pointer"
            >
              <Headset className="w-5 h-5 text-sky-600" strokeWidth={1.85} />
              <span className="text-[12px] font-bold text-slate-800 whitespace-nowrap">
                CS Responsif
              </span>
            </button>
          </div>

          <div className="glass-card rounded-[22px] p-5 flex items-center justify-between gap-4">
            <div>
              <p className="text-xs font-semibold text-slate-500">Harga</p>
              <p className="text-2xl sm:text-3xl font-extrabold text-[#1C6EF2] tabular-nums mt-0.5">
                {formatRupiah(totalPrice)}
              </p>
              {product.originalPrice && (
                <p className="text-xs text-slate-400 line-through tabular-nums">
                  {formatRupiah(product.originalPrice * quantity)}
                </p>
              )}
            </div>
            <div className="bg-blue-50/90 border border-blue-100 rounded-2xl px-3.5 py-2.5 flex items-center gap-2.5 shrink-0">
              <RobuxCube variant="single" size="xs" />
              <span className="text-sm font-bold text-[#1C6EF2] tabular-nums whitespace-nowrap">
                {formatRobux(totalRobux)}
              </span>
            </div>
          </div>

          <div className="rounded-[20px] bg-blue-50/70 border border-blue-100 px-4 py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-white text-[#1C6EF2] flex items-center justify-center shrink-0 shadow-xs">
                <ArrowLeftRight className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-extrabold text-slate-800">
                  Pengiriman Via Transfer Robux
                </p>
                <p className="text-[11px] font-medium text-slate-500">
                  Masuk utuh{' '}
                  <strong className="text-[#1C6EF2] tabular-nums">
                    {formatRobux(totalRobux)}
                  </strong>{' '}
                  ke akun Roblox kamu tanpa potongan pajak
                </p>
              </div>
            </div>
          </div>

          <div className="glass-card rounded-[22px] px-5 py-4 flex items-center justify-between">
            <span className="text-base font-bold text-slate-900">Jumlah</span>
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                disabled={quantity <= 1}
                aria-label="Kurangi jumlah"
                className="w-11 h-11 rounded-full bg-white shadow-sm border border-slate-100 flex items-center justify-center text-slate-800 hover:bg-blue-50 disabled:opacity-40 transition-colors cursor-pointer"
              >
                <Minus className="w-4 h-4" />
              </button>
              <span
                data-testid="product-quantity"
                className="min-w-[28px] text-center text-lg font-extrabold text-slate-900 tabular-nums"
              >
                {quantity}
              </span>
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.min(99, q + 1))}
                aria-label="Tambah jumlah"
                className="w-11 h-11 rounded-full bg-white shadow-sm border border-slate-100 flex items-center justify-center text-slate-800 hover:bg-blue-50 transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={() => startCheckout(product, quantity)}
            className="w-full btn-primary-blue h-14 rounded-full text-white text-base font-bold flex items-center justify-center gap-2.5 transition-transform cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2"
          >
            <ShoppingCart className="w-5 h-5" />
            <span>Beli Sekarang</span>
          </button>
        </div>
      </div>
    </div>
  );
}
