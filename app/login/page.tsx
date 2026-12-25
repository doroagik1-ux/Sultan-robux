import type { Metadata } from 'next';
import { SultanStoreApp } from '@/components/layout/SultanStoreApp';

export const metadata: Metadata = {
  title: 'Masuk',
  description:
    'Masuk ke akun Sultan Store untuk mengelola profil Roblox, riwayat pesanan, dan akses admin.',
};

export default function LoginPage() {
  return <SultanStoreApp initialScreen="auth" initialAuthMode="login" />;
}
