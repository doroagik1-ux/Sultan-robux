'use client';

import React from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
  Clock,
  CreditCard,
  FileText,
  Headset,
  Mail,
  MessageCircle,
  ShieldCheck,
} from 'lucide-react';

const CS_WHATSAPP_NUMBER =
  (process.env.NEXT_PUBLIC_CS_WHATSAPP ?? '089524178120').replace(/\D/g, '') ||
  '089524178120';
const CS_WA_INTERNATIONAL = CS_WHATSAPP_NUMBER.startsWith('0')
  ? `62${CS_WHATSAPP_NUMBER.slice(1)}`
  : CS_WHATSAPP_NUMBER;
const CS_WA_DISPLAY = '0895-2417-8120';
const CS_EMAIL = 'admin@sultanrobux.my.id';

export function StoreFooter() {
  return (
    <footer
      aria-label="Informasi Toko dan Legalitas Sultan Store"
      className="w-full max-w-6xl mx-auto px-4 sm:px-6 pt-4 pb-28 md:pb-10"
    >
      <div className="glass-card rounded-[28px] p-6 sm:p-8 space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
          {/* Brand & Business Description */}
          <div className="md:col-span-5 space-y-3">
            <Link
              href="/"
              className="inline-block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded-xl"
            >
              <Image
                src="/sultan-store-logo.png"
                alt="Sultan Store, Top Up Robux Terpercaya"
                width={1024}
                height={409}
                className="h-12 w-auto object-contain drop-shadow-[0_3px_8px_rgba(15,23,42,0.12)]"
              />
            </Link>
            <p className="text-xs sm:text-[13px] text-slate-600 leading-relaxed max-w-md">
              <strong>Sultan Store</strong> adalah layanan penjualan produk
              digital top up Robux Roblox terpercaya di Indonesia dengan metode{' '}
              <strong>Transfer Robux (Terima Bersih)</strong>, verifikasi akun
              otomatis, dan pembayaran instan yang aman.
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold bg-blue-50 text-[#1C6EF2] border border-blue-100 px-2.5 py-1 rounded-full">
                <CreditCard className="w-3.5 h-3.5" />
                <span>QRIS & Virtual Account</span>
              </span>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200/80 px-2.5 py-1 rounded-full">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Tanpa Password Akun</span>
              </span>
            </div>
          </div>

          {/* Layanan & Navigasi */}
          <div className="md:col-span-3 space-y-2.5">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-900">
              Produk & Panduan
            </h2>
            <ul className="space-y-2 text-xs sm:text-[13px] font-semibold text-slate-600">
              <li>
                <Link
                  href="/produk"
                  className="hover:text-[#1C6EF2] transition-colors"
                >
                  Katalog Paket Robux
                </Link>
              </li>
              <li>
                <Link
                  href="/cara-order"
                  className="hover:text-[#1C6EF2] transition-colors"
                >
                  Cara Pemesanan & FAQ
                </Link>
              </li>
              <li>
                <Link
                  href="/lacak"
                  className="hover:text-[#1C6EF2] transition-colors"
                >
                  Lacak Status Pesanan
                </Link>
              </li>
              <li>
                <Link
                  href="/syarat-ketentuan"
                  className="hover:text-[#1C6EF2] transition-colors inline-flex items-center gap-1.5"
                >
                  <FileText className="w-3.5 h-3.5 text-slate-400" />
                  <span>Syarat & Ketentuan</span>
                </Link>
              </li>
              <li>
                <Link
                  href="/kebijakan-privasi"
                  className="hover:text-[#1C6EF2] transition-colors"
                >
                  Kebijakan Privasi
                </Link>
              </li>
              <li>
                <Link
                  href="/kebijakan-refund"
                  className="hover:text-[#1C6EF2] transition-colors"
                >
                  Kebijakan Pengembalian Dana
                </Link>
              </li>
            </ul>
          </div>

          {/* Kontak & Jam Operasional */}
          <div className="md:col-span-4 space-y-2.5">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-900">
              Layanan Pelanggan (CS)
            </h2>
            <div className="space-y-2 text-xs sm:text-[13px] text-slate-600">
              <a
                href={`https://wa.me/${CS_WA_INTERNATIONAL}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2 font-bold text-slate-800 hover:text-[#1C6EF2] transition-colors"
              >
                <MessageCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>WhatsApp CS: {CS_WA_DISPLAY}</span>
              </a>
              <a
                href={`mailto:${CS_EMAIL}`}
                className="flex items-center gap-2 font-semibold hover:text-[#1C6EF2] transition-colors"
              >
                <Mail className="w-4 h-4 text-[#1C6EF2] shrink-0" />
                <span>{CS_EMAIL}</span>
              </a>
              <p className="flex items-center gap-2 font-medium">
                <Clock className="w-4 h-4 text-slate-400 shrink-0" />
                <span>Operasional: 08.00 – 23.00 WIB (Setiap Hari)</span>
              </p>
              <p className="flex items-start gap-2 text-[11px] text-slate-500 pt-1 leading-relaxed">
                <Headset className="w-3.5 h-3.5 text-[#1C6EF2] shrink-0 mt-0.5" />
                <span>
                  Estimasi pengiriman Robux rata-rata 1–5 menit (maks. 1–10
                  menit saat antrean padat) pada jam operasional setelah
                  pembayaran terkonfirmasi.
                </span>
              </p>
            </div>
          </div>
        </div>

        <div className="pt-4 border-t border-blue-100/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] font-medium text-slate-500">
          <p>
            &copy; {new Date().getFullYear()} Sultan Store (sultanrobux.my.id).
            Seluruh hak cipta dilindungi.
          </p>
          <p>
            Sultan Store adalah toko top-up independen dan tidak berafiliasi
            secara resmi dengan Roblox Corporation.
          </p>
        </div>
      </div>
    </footer>
  );
}
