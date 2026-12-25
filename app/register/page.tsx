import type { Metadata } from 'next';
import { SultanStoreApp } from '@/components/layout/SultanStoreApp';

export const metadata: Metadata = {
  title: 'Daftar Akun',
  description:
    'Buat akun member Sultan Store gratis untuk menyimpan akun Roblox dan memantau pesanan top up.',
};

export default function RegisterPage() {
  return <SultanStoreApp initialScreen="auth" initialAuthMode="register" />;
}
