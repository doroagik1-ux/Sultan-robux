import type { Metadata } from 'next';
import { SultanStoreApp } from '@/components/layout/SultanStoreApp';

export const metadata: Metadata = {
  title: 'Panel Admin',
  description:
    'Panel manajemen pesanan, katalog Robux, dan promo khusus Admin Toko Sultan Store.',
};

export default function AdminPage() {
  return <SultanStoreApp initialScreen="admin" />;
}
