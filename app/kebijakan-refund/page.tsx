import type { Metadata } from 'next';
import { PublicLegalShell } from '@/components/layout/PublicLegalShell';

export const metadata: Metadata = {
  title: 'Kebijakan Pengembalian Dana (Refund)',
  description:
    'Kebijakan pengembalian dana (refund) dan garansi pengiriman Robux di Sultan Store.',
  alternates: { canonical: '/kebijakan-refund' },
};

export default function KebijakanRefundPage() {
  return (
    <PublicLegalShell
      badge="Garansi Pelanggan"
      title="Kebijakan Pengembalian Dana (Refund)"
      subtitle="Prosedur transparan pengembalian dana dan garansi keamanan transaksi di Sultan Store."
      updatedAt="24 Desember 2026"
    >
      <section className="space-y-2">
        <h2 className="text-base font-extrabold text-slate-900">
          1. Kondisi yang Berhak Mendapat Pengembalian Dana 100%
        </h2>
        <ul className="list-disc pl-5 space-y-1.5">
          <li>
            Pesanan sudah terverifikasi lunas namun stok Robux habis dan tidak
            dapat dipenuhi dalam waktu maksimal 1x24 jam.
          </li>
          <li>
            Terjadi pembayaran ganda (<em>double payment</em>) atau pembayaran
            masuk setelah invoice kedaluwarsa (<em>late payment</em>) di mana
            pembeli memilih pembatalan pesanan daripada diproses ulang.
          </li>
          <li>
            Kendala teknis dari sistem kami yang mengakibatkan Robux gagal
            terkirim ke akun tujuan.
          </li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-extrabold text-slate-900">
          2. Kondisi yang Tidak Dapat Dikembalikan
        </h2>
        <ul className="list-disc pl-5 space-y-1.5">
          <li>
            Pesanan digital Robux yang statusnya sudah{' '}
            <strong>Selesai</strong> dan berhasil masuk ke akun Roblox tujuan.
          </li>
          <li>
            Kesalahan input username Roblox oleh pembeli yang baru dilaporkan
            setelah proses transfer Robux selesai dilakukan.
          </li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-extrabold text-slate-900">
          3. Cara Mengajukan Refund & Estimasi Waktu
        </h2>
        <p>
          Hubungi Customer Service kami via WhatsApp{' '}
          <strong>0895-2417-8120</strong> atau email{' '}
          <strong>admin@sultanrobux.my.id</strong> dengan menyertakan{' '}
          <strong>ID Pesanan (#RBX-...)</strong>, username Roblox, dan bukti
          pembayaran. Dana pengembalian akan diproses ke rekening bank / e-wallet
          pembeli maksimal dalam <strong>1x24 jam kerja</strong> setelah
          verifikasi selesai.
        </p>
      </section>
    </PublicLegalShell>
  );
}
