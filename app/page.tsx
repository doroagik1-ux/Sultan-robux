import { SultanStoreApp } from '@/components/layout/SultanStoreApp';
import { loadServerProducts } from '@/lib/store/server-catalog';

export const revalidate = 60;

export default async function HomePage() {
  const initialProducts = await loadServerProducts();
  return <SultanStoreApp initialProducts={initialProducts} />;
}
