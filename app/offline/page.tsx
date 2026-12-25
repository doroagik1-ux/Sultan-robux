'use client';

import React from 'react';
import Link from 'next/link';
import { RefreshCw, WifiOff } from 'lucide-react';

export default function OfflinePage() {
  return (
    <div className="min-h-dvh flex items-center justify-center p-4">
      <div className="w-full max-w-md liquid-glass-surface rounded-[30px] p-7 sm:p-8 text-center space-y-5">
        <div className="relative mx-auto w-20 h-20">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/icons/icon-192.png"
            alt="Sultan Store"
            width={80}
            height={80}
            className="w-20 h-20 rounded-[22px] object-cover shadow-[0_12px_28px_-6px_rgba(15,23,42,0.28)] ring-2 ring-white"
          />
          <span className="absolute -bottom-1.5 -right-1.5 w-8 h-8 rounded-full bg-amber-500 text-white flex items-center justify-center ring-2 ring-white shadow-sm">
            <WifiOff className="w-4 h-4" strokeWidth={2.2} />
          </span>
        </div>

        <div className="space-y-1.5">
          <h1 className="text-xl font-extrabold tracking-tight text-slate-900">
            Koneksi Internet Terputus
          </h1>
          <p className="text-xs sm:text-sm font-medium text-slate-500 leading-relaxed">
            Pastikan Wi-Fi atau paket data kamu aktif supaya bisa lanjut top up Robux dan memantau status pesanan di Sultan Store.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="w-full sm:flex-1 btn-primary-blue h-12 px-5 rounded-full text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
            <span>Coba Muat Ulang</span>
          </button>
          <Link
            href="/"
            className="w-full sm:w-auto px-5 h-12 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-bold inline-flex items-center justify-center"
          >
            Beranda
          </Link>
        </div>
      </div>
    </div>
  );
}
