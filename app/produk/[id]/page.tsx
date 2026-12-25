import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { SultanStoreApp } from '@/components/layout/SultanStoreApp';
import { loadServerProducts } from '@/lib/store/server-catalog';
import { formatRupiah } from '@/lib/store/logic';

export const revalidate = 60;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const products = await loadServerProducts();
  const product = products.find((p) => p.id === decodeURIComponent(id));

  if (!product) {
    return {
      title: 'Paket Robux Tidak Ditemukan',
    };
  }

  return {
    title: `Beli ${product.name} (${formatRupiah(product.price)})`,
    description: `${product.description} Harga tetap ${formatRupiah(product.price)}, kirim Via Transfer Robux terima utuh, bayar QRIS & Virtual Account otomatis.`,
    alternates: {
      canonical: `/produk/${encodeURIComponent(product.id)}`,
    },
    openGraph: {
      title: `${product.name} (${formatRupiah(product.price)}) | Sultan Store`,
      description: product.description,
      url: `/produk/${encodeURIComponent(product.id)}`,
      images: [{ url: '/og-preview.jpg', width: 1200, height: 630 }],
    },
  };
}

export default async function ProductDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const decodedId = decodeURIComponent(id);
  const initialProducts = await loadServerProducts();
  const matched = initialProducts.find((p) => p.id === decodedId);

  if (initialProducts.length > 0 && !matched) {
    notFound();
  }

  const baseUrl = 'https://sultanrobux.my.id';
  const jsonLd = matched
    ? {
        '@context': 'https://schema.org',
        '@type': 'Product',
        name: `${matched.name} Top Up Roblox`,
        description: matched.description,
        image: `${baseUrl}/og-preview.jpg`,
        brand: { '@type': 'Brand', name: 'Sultan Store' },
        offers: {
          '@type': 'Offer',
          priceCurrency: 'IDR',
          price: matched.price,
          availability: matched.inStock
            ? 'https://schema.org/InStock'
            : 'https://schema.org/OutOfStock',
          url: `${baseUrl}/produk/${encodeURIComponent(matched.id)}`,
        },
      }
    : null;

  return (
    <>
      {jsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
      )}
      <SultanStoreApp
        initialScreen="product-detail"
        initialProducts={initialProducts}
        initialSelectedProductId={matched?.id ?? decodedId}
      />
    </>
  );
}
