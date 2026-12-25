'use client';

import React, { useEffect, useState } from 'react';
import Image from 'next/image';
import { motion, AnimatePresence } from 'motion/react';
import {
  ArrowRight,
  Bell,
  ChevronRight,
  Headset,
  PackageSearch,
  Search,
  ShieldCheck,
  TicketPercent,
  Timer,
  User,
} from 'lucide-react';
import { useStore } from '@/lib/store/context';
import { HERO_SLIDES } from '@/lib/store/seed-data';
import { formatRupiah } from '@/lib/store/logic';
import { RobuxCube } from '../shared/RobuxCube';

export function HomeView() {
  const {
    products,
    unreadCount,
    goProducts,
    goTrack,
    openProductDetail,
    goAccount,
    setPromoModalOpen,
    setNotifModalOpen,
    openHelpModal,
  } = useStore();

  const [activeSlide, setActiveSlide] = useState(0);
  const [quickTrackInput, setQuickTrackInput] = useState('');

  useEffect(() => {
    const timer = window.setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % HERO_SLIDES.length);
    }, 5500);
    return () => window.clearInterval(timer);
  }, []);

  const featuredProducts = products.filter((p) => p.featured).slice(0, 4);
  const displayProducts =
    featuredProducts.length > 0 ? featuredProducts : products.slice(0, 4);

  const slide = HERO_SLIDES[activeSlide];

  const handleSlideAction = () => {
    if (slide.action === 'promo') {
      setPromoModalOpen(true);
    } else if (slide.action === 'custom') {
      goProducts('custom');
    } else {
      goProducts('semua');
    }
  };

  return (
    <div className="space-y-5 md:space-y-7 pb-24 md:pb-12">
      {/* Mobile Header */}
      <div className="flex md:hidden items-center justify-between gap-2 pt-2 pb-1">
        <div className="relative h-14 sm:h-16 flex-1 min-w-0 overflow-visible">
          <Image
            src="/sultan-store-logo.png"
            alt="Sultan Store, Top Up Robux Terpercaya"
            width={1024}
            height={409}
            priority
            className="pointer-events-none select-none absolute left-0 top-1/2 -translate-y-1/2 w-full max-w-[260px] sm:max-w-[310px] h-auto max-h-[104px] sm:max-h-[124px] object-contain object-left drop-shadow-[0_4px_10px_rgba(15,23,42,0.14)]"
          />
          <h1 className="sr-only">Sultan Store</h1>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setNotifModalOpen(true)}
            aria-label={`Buka notifikasi (${unreadCount} belum dibaca)`}
            className="relative w-11 h-11 rounded-full glass-card flex items-center justify-center text-slate-700 hover:text-blue-600 transition-colors cursor-pointer"
          >
            <Bell className="w-5 h-5" />
            {unreadCount > 0 && (
              <span className="absolute top-2.5 right-2.5 w-2.5 h-2.5 rounded-full bg-rose-500 ring-2 ring-white" />
            )}
          </button>
          <button
            type="button"
            onClick={goAccount}
            aria-label="Buka akun saya"
            className="w-11 h-11 rounded-full glass-card flex items-center justify-center text-slate-700 hover:text-blue-600 transition-colors cursor-pointer"
          >
            <User className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Desktop Hero Grid: Main Sky-Blue Hero Card + Official Brand Identity Card */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-8 relative overflow-hidden rounded-[28px] sky-banner-bg border border-white/90 shadow-[0_14px_38px_-12px_rgba(37,99,235,0.22)] p-6 sm:p-8 flex flex-col justify-between min-h-[205px] md:min-h-[250px]">
          <div className="relative z-10 flex items-center justify-between gap-3 sm:gap-4">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={slide.id}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.2 }}
                className="max-w-[58%] sm:max-w-[56%]"
              >
                <h2 className="text-[28px] sm:text-4xl font-extrabold tracking-tight text-[#0B1528] leading-[1.08] whitespace-pre-line text-balance">
                  {slide.title}
                </h2>
                <p className="mt-2.5 text-[13.5px] sm:text-base font-medium text-slate-600 leading-snug whitespace-pre-line">
                  {slide.subtitle}
                </p>
                <button
                  type="button"
                  onClick={handleSlideAction}
                  className="mt-4 hidden sm:inline-flex items-center gap-2 btn-primary-blue text-white text-sm font-semibold px-5 py-2.5 rounded-xl transition-transform cursor-pointer"
                >
                  <span>{slide.ctaLabel}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </motion.div>
            </AnimatePresence>

            <div
              onClick={handleSlideAction}
              role="presentation"
              className="shrink-0 pr-1 sm:pr-6 cursor-pointer select-none"
            >
              <RobuxCube variant="frosted" />
            </div>
          </div>

          <div className="relative z-10 mt-5 flex items-center justify-center sm:justify-start gap-2">
            {HERO_SLIDES.map((s, idx) => (
              <button
                key={s.id}
                type="button"
                aria-label={`Slide ${idx + 1}: ${s.title.replace('\n', ' ')}`}
                onClick={() => setActiveSlide(idx)}
                className={`h-2 rounded-full transition-all cursor-pointer ${
                  idx === activeSlide
                    ? 'w-7 bg-white shadow-sm'
                    : 'w-2 bg-white/55 hover:bg-white/80'
                }`}
              />
            ))}
          </div>
        </div>

        {/* Desktop Brand Card with Metallic Sultan Store Emblem */}
        <div className="hidden lg:flex lg:col-span-4 glass-card rounded-[28px] p-6 flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-semibold text-blue-600">
                Top Up Robux Terpercaya
              </span>
              <button
                type="button"
                onClick={() => setNotifModalOpen(true)}
                aria-label={`Buka notifikasi (${unreadCount} belum dibaca)`}
                className="relative w-10 h-10 rounded-full bg-blue-50/80 hover:bg-blue-100/80 flex items-center justify-center text-slate-700 hover:text-blue-700 transition-colors cursor-pointer"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-rose-500 ring-2 ring-white" />
                )}
              </button>
            </div>

            <div className="py-1 flex items-center justify-center">
              <Image
                src="/sultan-store-logo.png"
                alt="Sultan Store, Top Up Robux Terpercaya"
                width={1024}
                height={409}
                priority
                className="w-full max-w-[295px] h-auto object-contain drop-shadow-[0_6px_14px_rgba(15,23,42,0.12)]"
              />
            </div>

            <p className="mt-3.5 text-sm text-slate-600 leading-relaxed">
              Top up Robux legal, cepat, dan aman. Prosesnya bisa kamu pantau langsung dari pembayaran sampai Robux masuk ke akun.
            </p>
          </div>

          <div className="pt-4 mt-4 border-t border-slate-100 flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Proses 1–5 menit</span>
            <button
              type="button"
              onClick={() => openHelpModal()}
              className="text-[#1C6EF2] font-semibold hover:underline cursor-pointer"
            >
              Hubungi CS
            </button>
          </div>
        </div>
      </section>

      {/* 3 Trust Feature Cards */}
      <section aria-label="Keunggulan Sultan Store">
        <div className="grid grid-cols-3 gap-3 sm:gap-4">
          <button
            type="button"
            onClick={() => goProducts('semua')}
            className="glass-card rounded-[20px] px-2.5 py-4 sm:py-5 flex flex-col items-center justify-center gap-2 text-center hover:-translate-y-0.5 transition-transform cursor-pointer"
          >
            <div className="w-10 h-10 rounded-2xl bg-blue-50/90 border border-blue-100/80 flex items-center justify-center text-[#1C6EF2]">
              <Timer className="w-5 h-5" strokeWidth={1.85} />
            </div>
            <span className="text-[12px] sm:text-sm font-bold text-slate-800 whitespace-nowrap">
              Proses Cepat
            </span>
          </button>

          <button
            type="button"
            onClick={() => openHelpModal('SECURITY')}
            className="glass-card rounded-[20px] px-2.5 py-4 sm:py-5 flex flex-col items-center justify-center gap-2 text-center hover:-translate-y-0.5 transition-transform cursor-pointer"
          >
            <div className="w-10 h-10 rounded-2xl bg-emerald-50/90 border border-emerald-100/80 flex items-center justify-center text-emerald-600">
              <ShieldCheck className="w-5 h-5" strokeWidth={1.85} />
            </div>
            <span className="text-[12px] sm:text-sm font-bold text-slate-800 whitespace-nowrap">
              Aman
            </span>
          </button>

          <button
            type="button"
            onClick={() => openHelpModal()}
            className="glass-card rounded-[20px] px-2.5 py-4 sm:py-5 flex flex-col items-center justify-center gap-2 text-center hover:-translate-y-0.5 transition-transform cursor-pointer"
          >
            <div className="w-10 h-10 rounded-2xl bg-sky-50/90 border border-sky-100/80 flex items-center justify-center text-sky-600">
              <Headset className="w-5 h-5" strokeWidth={1.85} />
            </div>
            <span className="text-[12px] sm:text-sm font-bold text-slate-800 whitespace-nowrap">
              CS Responsif
            </span>
          </button>
        </div>
      </section>

      {/* Paket Robux Grid */}
      <section aria-labelledby="paket-robux-heading" className="space-y-3.5">
        <div className="flex items-center justify-between">
          <h2
            id="paket-robux-heading"
            className="text-[20px] sm:text-2xl font-extrabold tracking-tight text-slate-900"
          >
            Paket Robux
          </h2>
          <button
            type="button"
            onClick={() => goProducts('semua')}
            className="inline-flex items-center gap-1 text-sm font-semibold text-slate-600 hover:text-[#1C6EF2] transition-colors py-1.5 px-1 cursor-pointer whitespace-nowrap"
          >
            <span>Lihat Semua</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
          {displayProducts.map((product) => (
            <button
              key={product.id}
              type="button"
              onClick={() => openProductDetail(product)}
              className="group glass-card rounded-[20px] sm:rounded-[22px] p-2.5 sm:p-4 flex items-center justify-between gap-1.5 sm:gap-2.5 text-left hover:-translate-y-0.5 hover:shadow-[0_14px_30px_-10px_rgba(37,99,235,0.18)] transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            >
              <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                <RobuxCube
                  variant="single"
                  size="xs"
                  className="sm:scale-110 shrink-0 group-hover:scale-115 transition-transform"
                />
                <div className="min-w-0">
                  <p className="text-[12.5px] sm:text-[15px] font-extrabold text-slate-900 leading-tight whitespace-nowrap">
                    {product.name}
                  </p>
                  <p className="text-[12px] sm:text-sm font-bold text-[#1C6EF2] tabular-nums mt-0.5 whitespace-nowrap">
                    {formatRupiah(product.price)}
                  </p>
                </div>
              </div>
              <span
                aria-hidden="true"
                className="w-6 h-6 sm:w-8 sm:h-8 rounded-full bg-blue-50 text-[#1C6EF2] group-hover:bg-[#1C6EF2] group-hover:text-white flex items-center justify-center shrink-0 transition-colors"
              >
                <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* Promo Spesial Banner */}
      <section aria-label="Promo Spesial">
        <button
          type="button"
          onClick={() => setPromoModalOpen(true)}
          className="w-full relative overflow-hidden rounded-[24px] sky-banner-bg border border-white/90 shadow-[0_10px_28px_-10px_rgba(37,99,235,0.18)] px-4 py-4 sm:px-6 sm:py-5 flex items-center justify-between gap-3 sm:gap-4 text-left hover:-translate-y-0.5 transition-transform cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
        >
          <div className="flex items-center gap-3.5 sm:gap-4 min-w-0">
            <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-gradient-to-br from-[#3B93FF] to-[#125CE0] shadow-[0_8px_18px_-4px_rgba(37,99,235,0.45)] flex items-center justify-center text-white shrink-0">
              <TicketPercent className="w-5 h-5 sm:w-6 sm:h-6" strokeWidth={1.85} />
            </div>
            <div className="min-w-0">
              <p className="text-[15px] sm:text-lg font-extrabold text-slate-900 leading-tight">
                Promo Spesial
              </p>
              <p className="text-xs sm:text-sm font-medium text-slate-600 mt-0.5 leading-snug">
                Gunakan kode voucher aktif agar top up lebih hemat.
              </p>
            </div>
          </div>
          <span
            aria-hidden="true"
            className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-white/80 text-[#1C6EF2] flex items-center justify-center shrink-0 shadow-sm"
          >
            <ArrowRight className="w-4 h-4 sm:w-5 sm:h-5" />
          </span>
        </button>
      </section>

      {/* Quick Public Order Tracking Widget */}
      <section aria-label="Lacak Pesanan Cepat">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            goTrack(quickTrackInput.trim());
          }}
          className="glass-card rounded-[24px] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-blue-50 text-[#1C6EF2] flex items-center justify-center shrink-0">
              <PackageSearch className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-sm sm:text-base font-extrabold text-slate-900 leading-tight">
                Lacak Pesanan
              </p>
              <p className="text-xs text-slate-500 mt-0.5">
                Cek status pesananmu pakai ID Pesanan atau Username Roblox
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto sm:min-w-[320px]">
            <div className="flex-1 min-w-0 rounded-xl bg-[#F4F8FF] border border-blue-100 px-3 py-2.5 flex items-center gap-2 focus-within:ring-2 focus-within:ring-blue-500 focus-within:bg-white">
              <Search className="w-4 h-4 text-slate-400 shrink-0" />
              <label htmlFor="home-quick-track" className="sr-only">
                ID Pesanan atau Username Roblox
              </label>
              <input
                id="home-quick-track"
                type="text"
                value={quickTrackInput}
                onChange={(e) => setQuickTrackInput(e.target.value)}
                placeholder="#RBX-... atau Username"
                className="w-full bg-transparent text-xs sm:text-sm font-bold text-slate-900 placeholder:text-slate-400 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="btn-primary-blue px-4 py-2.5 rounded-xl text-white text-xs sm:text-sm font-bold whitespace-nowrap shrink-0 cursor-pointer"
            >
              Lacak
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
