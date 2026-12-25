import type { Metadata } from 'next';
import { PublicLegalShell } from '@/components/layout/PublicLegalShell';

export const metadata: Metadata = {
  title: 'Kebijakan Privasi',
  description:
    'Kebijakan privasi dan perlindungan data pelanggan Sultan Store (sultanrobux.my.id).',
  alternates: { canonical: '/kebijakan-privasi' },
};

export default function KebijakanPrivasiPage() {
  return (
    <PublicLegalShell
      badge="Perlindungan Data"
      title="Kebijakan Privasi"
      subtitle="Komitmen Sultan Store dalam menjaga kerahasiaan dan keamanan data pribadi pelanggan."
      updatedAt="24 Desember 2026"
    >
      <section className="space-y-2">
        <h2 className="text-base font-extrabold text-slate-900">
          1. Data yang Kami Kumpulkan
        </h2>
        <ul className="list-disc pl-5 space-y-1.5">
          <li>
            <strong>Informasi Akun Roblox Publik:</strong> Username, User ID,
            Display Name, dan foto avatar publik dari API resmi Roblox untuk
            memastikan pengiriman tepat sasaran.
          </li>
          <li>
            <strong>Informasi Akun Pelanggan (Opsional):</strong> Nama tampilan,
            alamat email (login email/Google), serta nomor WhatsApp apabila
            pembeli membuat akun di Sultan Store.
          </li>
          <li>
            <strong>Data Transaksi:</strong> Nomor pesanan, nominal transaksi,
            metode pembayaran, status pembayaran dari mitra payment gateway, dan
            riwayat pengiriman.
          </li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-extrabold text-slate-900">
          2. Penggunaan Data
        </h2>
        <p>
          Data pelanggan digunakan semata-mata untuk memverifikasi akun tujuan
          pengiriman Robux, memproses pembayaran melalui mitra payment gateway
          berizin, mengirim notifikasi status pesanan, serta membantu penyelesaian
          kendala oleh tim Customer Service. Kami tidak pernah menjual atau
          menyewakan data pelanggan kepada pihak ketiga mana pun.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-extrabold text-slate-900">
          3. Keamanan & Penyimpanan Data
        </h2>
        <p>
          Seluruh lalu lintas data dienkripsi menggunakan HTTPS/TLS dengan
          perlindungan firewall aplikasi web (WAF). Data bukti pembayaran
          disimpan pada penyimpanan privat berbatas waktu akses, dan Sultan Store
          tidak menyimpan informasi sensitif kartu kredit, PIN m-banking, atau
          kata sandi akun Roblox pengguna.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-extrabold text-slate-900">
          4. Hak Pelanggan & Penghapusan Data
        </h2>
        <p>
          Pelanggan dapat meminta pembaruan atau penghapusan data akun kapan
          saja dengan menghubungi <strong>admin@sultanrobux.my.id</strong> atau
          WhatsApp CS <strong>0895-2417-8120</strong>.
        </p>
      </section>
    </PublicLegalShell>
  );
}
