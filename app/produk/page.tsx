import type { Metadata } from 'next';
import { SultanStoreApp } from '@/components/layout/SultanStoreApp';
import { loadServerProducts } from '@/lib/store/server-catalog';

export const revalidate = 60;

export const metadata: Metadata = {
  title: 'Katalog Paket Robux & Daftar Harga',
  description:
    'Daftar harga resmi paket top up Robux Sultan Store mulai dari 100 Robux hingga 4.500 Robux. Metode Transfer Robux terima utuh, pembayaran QRIS & Virtual Account otomatis, proses rata-rata 1–5 menit.',
  alternates: {
    canonical: '/produk',
  },
  openGraph: {
    title: 'Katalog Paket Robux | Sultan Store',
    description:
      'Pilih paket Robux dengan harga tetap transparan, cek akun Roblox otomatis, bayar QRIS / Virtual Account instan, dan pantau status pesanan live.',
    url: '/produk',
    images: [{ url: '/og-preview.jpg', width: 1200, height: 630 }],
  },
};

export default async function ProdukPage() {
  const initialProducts = await loadServerProducts();
  const baseUrl = 'https://sultanrobux.my.id';

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: 'Katalog Paket Top Up Robux Sultan Store',
    description:
      'Produk digital top up Robux Roblox dengan pengiriman Via Transfer Robux (terima utuh) dan pembayaran QRIS / Virtual Account.',
    url: `${baseUrl}/produk`,
    itemListElement: initialProducts.map((product, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      item: {
        '@type': 'Product',
        name: `${product.name} Top Up Roblox`,
        description: product.description,
        url: `${baseUrl}/produk/${encodeURIComponent(product.id)}`,
        image: `${baseUrl}/og-preview.jpg`,
        brand: {
          '@type': 'Brand',
          name: 'Sultan Store',
        },
        offers: {
          '@type': 'Offer',
          priceCurrency: 'IDR',
          price: product.price,
          availability: product.inStock
            ? 'https://schema.org/InStock'
            : 'https://schema.org/OutOfStock',
          url: `${baseUrl}/produk/${encodeURIComponent(product.id)}`,
        },
      },
    })),
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <SultanStoreApp
        initialScreen="products"
        initialProducts={initialProducts}
      />
    </>
  );
}
