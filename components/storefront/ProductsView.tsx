'use client';

import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  BadgePercent,
  ChevronLeft,
  LayoutGrid,
  Search,
  ShoppingCart,
  SlidersHorizontal,
  TicketPercent,
  TrendingUp,
  X,
} from 'lucide-react';
import { useStore } from '@/lib/store/context';
import {
  calculateCustomRobuxPrice,
  filterProducts,
  formatRobux,
  formatRupiah,
} from '@/lib/store/logic';
import { RobuxCube } from '../shared/RobuxCube';
import { LiquidGlassSlider } from '../shared/LiquidGlassControls';
import type { ProductCategory, RobuxProduct } from '@/lib/types';

const FILTER_TABS: {
  id: ProductCategory;
  label: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}[] = [
  { id: 'semua', label: 'Semua', icon: LayoutGrid },
  { id: 'populer', label: 'Populer', icon: TrendingUp },
  { id: 'hemat', label: 'Hemat', icon: BadgePercent },
  { id: 'custom', label: 'Custom', icon: SlidersHorizontal },
];

export function ProductsView() {
  const {
    products,
    productCategory,
    setProductCategory,
    openProductDetail,
    startCheckout,
    setPromoModalOpen,
    goHome,
  } = useStore();

  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [customAmount, setCustomAmount] = useState(750);

  const filteredProducts = useMemo(
    () => filterProducts(products, productCategory, searchQuery),
    [products, productCategory, searchQuery]
  );

  const customCalc = useMemo(
    () => calculateCustomRobuxPrice(customAmount),
    [customAmount]
  );

  const buildCustomProduct = (): RobuxProduct => ({
    id: `rbx-custom-${customCalc.clampedAmount}`,
    robuxAmount: customCalc.clampedAmount,
    name: formatRobux(customCalc.clampedAmount),
    shortDesc: 'Jumlah Robux sesuai kebutuhan kamu.',
    description: `Paket Custom ${formatRobux(customCalc.clampedAmount)} dengan kurs ${formatRupiah(customCalc.unitRate)}/Robux${customCalc.discountPercent > 0 ? ` (hemat ${customCalc.discountPercent}%)` : ''}.`,
    price: customCalc.price,
    badge: 'Custom',
    stackStyle:
      customCalc.clampedAmount >= 1000
        ? 'mega'
        : customCalc.clampedAmount >= 500
          ? 'stack'
          : customCalc.clampedAmount >= 250
            ? 'double'
            : 'single',
    featured: false,
    inStock: true,
  });

  return (
    <div className="space-y-5 pb-24 md:pb-12">
      <div className="flex items-center justify-between gap-3 pt-1">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={goHome}
            aria-label="Kembali ke Beranda"
            className="w-11 h-11 rounded-full glass-card flex items-center justify-center text-slate-800 hover:text-[#1C6EF2] transition-colors shrink-0 cursor-pointer"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <div className="min-w-0">
            <h1 className="text-[22px] sm:text-2xl font-extrabold tracking-tight text-slate-900 leading-tight truncate">
              Produk Robux
            </h1>
            <p className="text-xs sm:text-sm font-medium text-slate-500 truncate">
              Pilih nominal Robux sesuai kebutuhanmu
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setSearchOpen((prev) => !prev);
            if (searchOpen) setSearchQuery('');
          }}
          aria-label={searchOpen ? 'Tutup pencarian' : 'Cari paket Robux'}
          className="w-11 h-11 rounded-full glass-card flex items-center justify-center text-slate-800 hover:text-[#1C6EF2] transition-colors shrink-0 cursor-pointer"
        >
          {searchOpen ? (
            <X className="w-5 h-5" />
          ) : (
            <Search className="w-5 h-5" />
          )}
        </button>
      </div>

      {searchOpen && (
        <div className="glass-card rounded-2xl px-4 py-2.5 flex items-center gap-3">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <label htmlFor="product-search" className="sr-only">
            Cari paket Robux
          </label>
          <input
            id="product-search"
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari jumlah Robux (misal: 300, 1.000)..."
            autoFocus
            className="w-full bg-transparent text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Hapus pencarian"
              className="text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      )}

      <div
        role="tablist"
        aria-label="Filter kategori Robux"
        className="grid grid-cols-4 sm:flex items-center gap-1.5 sm:gap-2 py-0.5"
      >
        {FILTER_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = productCategory === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setProductCategory(tab.id)}
              className={`inline-flex items-center justify-center gap-1 sm:gap-1.5 px-2 sm:px-4 py-2 sm:py-2.5 rounded-full text-[11px] sm:text-sm font-bold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                active
                  ? 'btn-primary-blue text-white'
                  : 'glass-card text-slate-700 hover:text-[#1C6EF2]'
              }`}
            >
              <Icon
                strokeWidth={1.9}
                className={`w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0 ${
                  active
                    ? 'text-white'
                    : tab.id === 'populer'
                      ? 'text-indigo-600'
                      : tab.id === 'hemat'
                        ? 'text-emerald-600'
                        : 'text-[#1C6EF2]'
                }`}
              />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {productCategory === 'custom' ? (
        <section className="glass-card rounded-[26px] p-5 sm:p-7 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-lg sm:text-xl font-extrabold text-slate-900">
                Kalkulator Custom Robux
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                Tentukan sendiri jumlah Robux mulai 50 sampai 20.000. Semakin besar nominalnya, semakin hemat.
              </p>
            </div>
            <div className="flex items-center gap-3 bg-blue-50/80 rounded-2xl px-4 py-2.5 shrink-0">
              <RobuxCube variant="double" size="sm" />
              <div>
                <p className="text-xs font-medium text-slate-500">
                  Kurs saat ini
                </p>
                <p className="text-sm font-extrabold text-[#1C6EF2] tabular-nums">
                  {formatRupiah(customCalc.unitRate)} / Robux
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-center">
            <div className="space-y-4">
              <div>
                <label
                  htmlFor="custom-robux-input"
                  className="block text-xs font-bold text-slate-600 mb-1.5"
                >
                  Jumlah Robux
                </label>
                <input
                  id="custom-robux-input"
                  type="number"
                  min={50}
                  max={20000}
                  step={50}
                  value={customAmount}
                  onChange={(e) =>
                    setCustomAmount(Number(e.target.value) || 50)
                  }
                  className="w-full rounded-2xl liquid-glass-input px-4 py-3 text-lg font-extrabold text-slate-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <LiquidGlassSlider
                testId="custom-robux-slider"
                ariaLabel="Geser jumlah Custom Robux"
                min={50}
                max={5000}
                step={50}
                value={Math.min(5000, Math.max(50, customAmount))}
                onChange={(val) => setCustomAmount(val)}
              />

              <div className="flex flex-wrap gap-2">
                {[150, 400, 750, 1500, 3000].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setCustomAmount(preset)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold tabular-nums transition-colors cursor-pointer ${
                      customAmount === preset
                        ? 'bg-[#1C6EF2] text-white'
                        : 'bg-blue-50 text-slate-700 hover:bg-blue-100'
                    }`}
                  >
                    {preset.toLocaleString('id-ID')} R$
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-2xl sky-banner-bg border border-white p-5 space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-slate-600">
                  Total Robux
                </span>
                <span className="text-lg font-extrabold text-slate-900 tabular-nums">
                  {formatRobux(customCalc.clampedAmount)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-600">
                  Metode Pengiriman
                </span>
                <span className="text-xs font-extrabold text-[#1E40AF] bg-white/80 px-2.5 py-1 rounded-lg">
                  Via Transfer Robux · Terima Utuh
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-slate-600">
                  Estimasi Harga
                </span>
                <span className="text-2xl font-extrabold text-[#1C6EF2] tabular-nums">
                  {formatRupiah(customCalc.price)}
                </span>
              </div>
              {customCalc.discountPercent > 0 && (
                <p className="text-xs font-bold text-emerald-700">
                  Otomatis dapat potongan hemat {customCalc.discountPercent}% untuk nominal ini.
                </p>
              )}
              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => openProductDetail(buildCustomProduct())}
                  className="py-3 px-4 rounded-xl bg-white text-slate-800 font-bold text-sm hover:bg-blue-50 transition-colors cursor-pointer"
                >
                  Lihat Detail
                </button>
                <button
                  type="button"
                  onClick={() => startCheckout(buildCustomProduct(), 1)}
                  className="btn-primary-blue py-3 px-4 rounded-xl text-white font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
                >
                  <ShoppingCart className="w-4 h-4" />
                  <span>Beli Custom</span>
                </button>
              </div>
            </div>
          </div>
        </section>
      ) : (
        <>
          {filteredProducts.length === 0 ? (
            <div className="glass-card rounded-[24px] p-10 text-center space-y-3">
              <p className="text-base font-bold text-slate-800">
                Paket tidak ditemukan
              </p>
              <p className="text-sm text-slate-500">
                Coba ubah kata kunci pencarian atau pilih kategori lain.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setProductCategory('semua');
                }}
                className="btn-primary-blue px-5 py-2.5 rounded-xl text-sm font-bold text-white cursor-pointer"
              >
                Tampilkan Semua Paket
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5 sm:gap-5">
              {filteredProducts.map((product) => (
                <article
                  key={product.id}
                  className="glass-card rounded-[24px] p-3.5 sm:p-4 flex flex-col justify-between hover:-translate-y-0.5 hover:shadow-[0_16px_34px_-12px_rgba(37,99,235,0.2)] transition-all"
                >
                  <div>
                    <button
                      type="button"
                      onClick={() => openProductDetail(product)}
                      className="w-full relative rounded-[18px] bg-gradient-to-b from-[#EAF3FF] via-[#F4F9FF] to-white/60 pt-8 pb-5 flex items-center justify-center cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                    >
                      {product.badge && (
                        <span
                          className={`absolute top-2 right-2 z-10 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10.5px] font-bold text-white shadow-sm ${
                            product.badge === 'Populer'
                              ? 'bg-gradient-to-r from-[#9333EA] to-[#6366F1]'
                              : 'bg-gradient-to-r from-[#38BDF8] to-[#2563EB]'
                          }`}
                        >
                          {product.badge === 'Populer' ? (
                            <TrendingUp className="w-3 h-3" strokeWidth={2.2} />
                          ) : (
                            <BadgePercent className="w-3 h-3" strokeWidth={2.2} />
                          )}
                          {product.badge}
                        </span>
                      )}
                      <RobuxCube
                        variant={product.stackStyle}
                        size="lg"
                        className="group-hover:scale-105 transition-transform"
                      />
                    </button>

                    <button
                      type="button"
                      onClick={() => openProductDetail(product)}
                      className="w-full text-left mt-3 cursor-pointer"
                    >
                      <h2 className="text-[16px] sm:text-[17px] font-extrabold text-slate-900 leading-tight">
                        {product.name}
                      </h2>
                      <p className="text-[12px] sm:text-[13px] text-slate-500 mt-1 line-clamp-2 min-h-[34px]">
                        {product.shortDesc}
                      </p>
                    </button>
                  </div>

                  <div className="mt-3.5 pt-1 flex items-center justify-between gap-2">
                    <div className="bg-blue-50/90 text-[#1C6EF2] font-extrabold text-[13px] sm:text-sm px-3 py-2 rounded-xl tabular-nums">
                      {formatRupiah(product.price)}
                    </div>
                    <button
                      type="button"
                      onClick={() => startCheckout(product, 1)}
                      aria-label={`Beli langsung ${product.name}`}
                      className="btn-primary-blue w-10 h-10 rounded-xl text-white flex items-center justify-center shrink-0 transition-transform cursor-pointer"
                    >
                      <ShoppingCart className="w-[18px] h-[18px]" />
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </>
      )}

      <button
        type="button"
        onClick={() => setPromoModalOpen(true)}
        className="w-full relative overflow-hidden rounded-[24px] sky-banner-bg border border-white/90 shadow-[0_10px_28px_-10px_rgba(37,99,235,0.18)] px-5 py-4 flex items-center justify-between gap-4 text-left hover:-translate-y-0.5 transition-transform cursor-pointer"
      >
        <div className="flex items-center gap-4 min-w-0">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#3B93FF] to-[#125CE0] flex items-center justify-center text-white shrink-0 shadow-md">
            <TicketPercent className="w-6 h-6" strokeWidth={1.85} />
          </div>
          <div className="min-w-0">
            <p className="text-base font-extrabold text-slate-900">
              Promo Spesial
            </p>
            <p className="text-xs sm:text-sm font-medium text-slate-600 mt-0.5">
              Pakai kode voucher aktif untuk potongan harga langsung.
            </p>
          </div>
        </div>
        <span
          aria-hidden="true"
          className="w-10 h-10 rounded-full bg-white/80 text-[#1C6EF2] flex items-center justify-center shrink-0"
        >
          <ArrowRight className="w-5 h-5" />
        </span>
      </button>
    </div>
  );
}
