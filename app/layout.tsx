import type { Metadata, Viewport } from 'next';
import { Plus_Jakarta_Sans, JetBrains_Mono } from 'next/font/google';
import './globals.css';

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-jakarta',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-mono',
  display: 'swap',
});

const appOrigin = (() => {
  const raw = process.env.APP_URL?.trim();
  if (raw && !raw.includes('localhost') && !raw.includes('127.0.0.1')) {
    try {
      return new URL(raw);
    } catch {
      // Fall through
    }
  }
  return new URL('https://sultanrobux.my.id');
})();

export const metadata: Metadata = {
  metadataBase: appOrigin,
  applicationName: 'Sultan Store',
  title: {
    default: 'Sultan Store | Top Up Robux Terpercaya',
    template: '%s | Sultan Store',
  },
  description:
    'Top up Robux cepat, aman, dan terpercaya di Sultan Store. Cek akun Roblox otomatis, kirim via Transfer Robux terima utuh, QRIS nominal otomatis, dan pantau status pesanan langsung.',
  keywords: [
    'top up robux',
    'beli robux murah',
    'sultan store',
    'sultanrobux',
    'transfer robux indonesia',
    'top up roblox qris',
  ],
  authors: [{ name: 'Sultan Store' }],
  creator: 'Sultan Store',
  publisher: 'Sultan Store',
  alternates: {
    canonical: '/',
  },
  manifest: '/manifest.json',
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: 'any' },
      { url: '/icons/favicon-32x32.png', sizes: '32x32', type: 'image/png' },
      { url: '/icons/favicon-16x16.png', sizes: '16x16', type: 'image/png' },
      { url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
    ],
    shortcut: ['/favicon.ico'],
    apple: [
      {
        url: '/icons/apple-touch-icon.png',
        sizes: '180x180',
        type: 'image/png',
      },
    ],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'Sultan Store',
  },
  openGraph: {
    type: 'website',
    locale: 'id_ID',
    url: '/',
    siteName: 'Sultan Store',
    title: 'Sultan Store | Top Up Robux Terpercaya',
    description:
      'Top up Robux cepat, aman, dan terpercaya via Transfer Robux terima utuh. Bayar praktis pakai QRIS nominal otomatis & pantau status langsung.',
    images: [
      {
        url: '/og-preview.jpg',
        width: 1200,
        height: 630,
        type: 'image/jpeg',
        alt: 'Sultan Store, Top Up Robux Terpercaya',
      },
      {
        url: '/icons/icon-512.png',
        width: 512,
        height: 512,
        type: 'image/png',
        alt: 'Ikon Resmi Sultan Store',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Sultan Store | Top Up Robux Terpercaya',
    description:
      'Top up Robux cepat, aman, dan terpercaya via Transfer Robux terima utuh dengan QRIS nominal otomatis.',
    images: ['/og-preview.jpg'],
  },
  robots: {
    index: true,
    follow: true,
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  minimumScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: 'cover',
  themeColor: '#EEF5FF',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="id"
      className={`${plusJakartaSans.variable} ${jetbrainsMono.variable}`}
    >
      <body
        suppressHydrationWarning
        className="font-sans antialiased text-[#0F172A] bg-[#EEF5FF] selection:bg-blue-500/20 selection:text-blue-900 overflow-x-hidden"
      >
        {children}
      </body>
    </html>
  );
}
