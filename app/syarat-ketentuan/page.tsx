import type { Metadata } from 'next';
import Link from 'next/link';
import { PublicLegalShell } from '@/components/layout/PublicLegalShell';

export const metadata: Metadata = {
  title: 'Syarat & Ketentuan Layanan',
  description:
    'Syarat dan ketentuan pembelian produk digital Robux di Sultan Store (sultanrobux.my.id).',
  alternates: { canonical: '/syarat-ketentuan' },
};

export default function SyaratKetentuanPage() {
  return (
    <PublicLegalShell
      badge="Dokumen Legal Resmi"
      title="Syarat & Ketentuan Layanan"
      subtitle="Ketentuan penggunaan layanan pembelian dan pengiriman top up Robux di Sultan Store (sultanrobux.my.id)."
      updatedAt="25 Desember 2026"
    >
      <section className="space-y-2">
        <h2 className="text-base font-extrabold text-slate-900">
          1. Ruang Lingkup Layanan
        </h2>
        <p>
          <strong>Sultan Store</strong> menyediakan layanan penjualan produk
          digital berupa top up <strong>Robux Roblox</strong> dengan harga
          transparan dalam mata uang Rupiah (IDR) dan metode pengiriman{' '}
          <strong>Via Transfer Robux (Terima Bersih)</strong>. Seluruh daftar
          paket dan harga resmi tercantum pada halaman{' '}
          <Link href="/produk" className="text-[#1C6EF2] font-bold hover:underline">
            Katalog Produk Sultan Store
          </Link>
          .
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-extrabold text-slate-900">
          2. Tanggung Jawab Data Akun Pembeli
        </h2>
        <ul className="list-disc pl-5 space-y-1.5">
          <li>
            Pembeli wajib memastikan <strong>Username Roblox</strong> yang
            diinput saat checkout sudah sesuai dengan profil dan avatar Roblox
            milik sendiri.
          </li>
          <li>
            Sultan Store <strong>tidak pernah meminta password, PIN, maupun kode OTP</strong>{' '}
            akun Roblox pembeli.
          </li>
          <li>
            Kesalahan penulisan username Roblox setelah Robux berhasil dikirim
            menjadi tanggung jawab pembeli.
          </li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-extrabold text-slate-900">
          3. Harga, Pembayaran & Verifikasi
        </h2>
        <ul className="list-disc pl-5 space-y-1.5">
          <li>
            Harga yang ditampilkan pada halaman produk dan ringkasan checkout
            adalah harga tetap yang harus dibayarkan pembeli (sudah memperhitungkan
            diskon promo bila digunakan).
          </li>
          <li>
            Pembayaran diproses melalui kanal resmi yang tersedia di halaman
            checkout (QRIS & Virtual Account Bank otomatis maupun rekening resmi
            toko).
          </li>
          <li>
            Pesanan yang telah terverifikasi lunas akan langsung masuk ke antrean
            pengiriman otomatis pada jam operasional{' '}
            <strong>08.00 – 23.00 WIB</strong> setiap hari (estimasi 1–5 menit,
            maksimal 1–10 menit saat antrean padat).
          </li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-extrabold text-slate-900">
          4. Pembatalan & Pengembalian Dana
        </h2>
        <p>
          Produk digital yang sudah selesai dikirim ke akun Roblox tujuan
          bersifat final. Jika terjadi kendala stok atau kegagalan pengiriman
          dari pihak kami, pembeli berhak atas pengembalian dana penuh sesuai{' '}
          <Link
            href="/kebijakan-refund"
            className="text-[#1C6EF2] font-bold hover:underline"
          >
            Kebijakan Pengembalian Dana
          </Link>
          .
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-extrabold text-slate-900">
          5. Kontak Layanan Pelanggan
        </h2>
        <p>
          Apabila terdapat pertanyaan terkait pesanan, pembayaran, atau ketentuan
          layanan, hubungi CS Sultan Store melalui WhatsApp{' '}
          <strong>0895-2417-8120</strong> atau email{' '}
          <strong>admin@sultanrobux.my.id</strong>.
        </p>
      </section>
    </PublicLegalShell>
  );
}
