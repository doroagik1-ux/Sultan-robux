import type { Metadata } from 'next';
import Link from 'next/link';
import { CheckCircle2, CreditCard, Search, Send, ShoppingBag } from 'lucide-react';
import { PublicLegalShell } from '@/components/layout/PublicLegalShell';

export const metadata: Metadata = {
  title: 'Cara Pemesanan & FAQ',
  description:
    'Panduan lengkap cara top up Robux Via Transfer Robux dengan pembayaran QRIS dan Virtual Account otomatis di Sultan Store.',
  alternates: { canonical: '/cara-order' },
};

const STEPS = [
  {
    step: '01',
    title: 'Pilih Paket Robux',
    desc: 'Buka halaman Katalog Produk dan pilih nominal Robux mulai dari 100 Robux hingga 4.500 Robux (atau nominal Custom sesuai kebutuhan).',
    icon: ShoppingBag,
  },
  {
    step: '02',
    title: 'Verifikasi Username Roblox',
    desc: 'Masukkan username Roblox kamu (tanpa password). Sistem akan otomatis menampilkan avatar & User ID untuk memastikan tujuan pengiriman akurat.',
    icon: Search,
  },
  {
    step: '03',
    title: 'Selesaikan Pembayaran Otomatis',
    desc: 'Pilih metode pembayaran QRIS atau Virtual Account Bank yang tersedia. Status pembayaran langsung terverifikasi otomatis begitu dana diterima.',
    icon: CreditCard,
  },
  {
    step: '04',
    title: 'Robux Ditransfer & Pantau Live',
    desc: 'Sistem kami memproses pengiriman Via Transfer Robux (terima bersih utuh) ke akun kamu. Status pesanan dapat dipantau real-time di halaman Lacak Pesanan.',
    icon: Send,
  },
];

export default function CaraOrderPage() {
  return (
    <PublicLegalShell
      badge="Panduan Pelanggan"
      title="Cara Pemesanan & FAQ"
      subtitle="Alur pembelian top up Robux yang cepat, transparan, dan aman dari pemilihan paket hingga Robux masuk ke akunmu."
      updatedAt="25 Desember 2026"
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {STEPS.map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.step}
              className="rounded-2xl liquid-glass-input p-4 space-y-2"
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-extrabold text-[#1C6EF2] bg-blue-50 px-2.5 py-0.5 rounded-full">
                  Langkah {item.step}
                </span>
                <Icon className="w-4 h-4 text-[#1C6EF2]" />
              </div>
              <h2 className="text-sm font-extrabold text-slate-900">
                {item.title}
              </h2>
              <p className="text-xs text-slate-600 leading-relaxed">
                {item.desc}
              </p>
            </div>
          );
        })}
      </div>

      <section className="space-y-3 pt-2">
        <h2 className="text-base font-extrabold text-slate-900">
          Pertanyaan yang Sering Ditanyakan (FAQ)
        </h2>
        <div className="space-y-3">
          {[
            {
              q: 'Apakah saya harus memberikan password akun Roblox?',
              a: 'Tidak pernah. Sultan Store hanya membutuhkan username Roblox publik untuk verifikasi akun tujuan pengiriman.',
            },
            {
              q: 'Berapa lama Robux masuk setelah saya membayar?',
              a: 'Pada jam operasional (08.00 – 23.00 WIB setiap hari), pesanan rata-rata diproses dalam 1–5 menit setelah pembayaran terkonfirmasi (maksimal 1–10 menit saat antrean padat).',
            },
            {
              q: 'Bagaimana cara mengecek status pesanan saya?',
              a: 'Gunakan halaman Lacak Pesanan dengan memasukkan ID Pesanan (#RBX-...) atau username Roblox kamu.',
            },
          ].map((faq) => (
            <div
              key={faq.q}
              className="rounded-2xl bg-blue-50/50 border border-blue-100 p-4 space-y-1"
            >
              <p className="text-xs sm:text-sm font-extrabold text-slate-900 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#1C6EF2] shrink-0" />
                <span>{faq.q}</span>
              </p>
              <p className="text-xs text-slate-600 pl-6 leading-relaxed">
                {faq.a}
              </p>
            </div>
          ))}
        </div>
      </section>

      <div className="pt-2 flex flex-wrap items-center gap-3">
        <Link
          href="/produk"
          className="btn-primary-blue px-6 py-3 rounded-full text-white text-sm font-bold"
        >
          Mulai Belanja Paket Robux
        </Link>
        <Link
          href="/lacak"
          className="px-5 py-3 rounded-full bg-white border border-blue-100 text-slate-800 hover:text-[#1C6EF2] text-sm font-bold"
        >
          Lacak Pesanan
        </Link>
      </div>
    </PublicLegalShell>
  );
}
