import React from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowLeft, ShoppingBag } from 'lucide-react';
import { StoreFooter } from './StoreFooter';

export function PublicLegalShell({
  badge,
  title,
  subtitle,
  updatedAt,
  children,
}: {
  badge: string;
  title: string;
  subtitle: string;
  updatedAt: string;
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-dvh flex flex-col">
      <header className="sticky top-0 z-40 bg-white/88 backdrop-blur-2xl saturate-[185%] border-b border-white/95 shadow-[0_6px_24px_-12px_rgba(37,99,235,0.14)]">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <Link href="/" className="inline-flex items-center">
            <Image
              src="/sultan-store-logo.png"
              alt="Sultan Store"
              width={1024}
              height={409}
              priority
              className="h-12 w-auto object-contain"
            />
          </Link>
          <div className="flex items-center gap-2">
            <Link
              href="/"
              className="px-3.5 py-2 rounded-xl bg-white/90 border border-blue-100 text-slate-700 hover:text-[#1C6EF2] text-xs sm:text-sm font-bold inline-flex items-center gap-1.5"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Beranda</span>
            </Link>
            <Link
              href="/produk"
              className="btn-primary-blue px-4 py-2 rounded-xl text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5"
            >
              <ShoppingBag className="w-4 h-4" />
              <span>Lihat Produk</span>
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-4xl mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-6">
        <section className="rounded-[28px] sky-banner-bg border border-white/95 shadow-[0_14px_34px_-12px_rgba(37,99,235,0.2)] p-6 sm:p-8 space-y-2.5">
          <span className="inline-block text-[11px] font-extrabold uppercase tracking-wider text-[#1C6EF2] bg-white/85 px-3 py-1 rounded-full">
            {badge}
          </span>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
            {title}
          </h1>
          <p className="text-sm sm:text-base font-medium text-slate-600 leading-relaxed max-w-2xl">
            {subtitle}
          </p>
          <p className="text-[11px] font-semibold text-slate-500 pt-1">
            Terakhir diperbarui: {updatedAt}
          </p>
        </section>

        <article className="glass-card rounded-[28px] p-6 sm:p-8 space-y-6 text-sm text-slate-700 leading-relaxed">
          {children}
        </article>
      </main>

      <StoreFooter />
    </div>
  );
}
