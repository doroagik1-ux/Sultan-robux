import type { Metadata } from 'next';
import { SultanStoreApp } from '@/components/layout/SultanStoreApp';

export const metadata: Metadata = {
  title: 'Lacak Pesanan',
  description:
    'Lacak status pesanan top up Robux Sultan Store secara real-time cukup dengan ID Pesanan atau Username Roblox.',
};

export default async function LacakPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; order?: string }>;
}) {
  const params = await searchParams;
  const query = params.q ?? params.order ?? '';

  return <SultanStoreApp initialScreen="track" initialTrackQuery={query} />;
}
