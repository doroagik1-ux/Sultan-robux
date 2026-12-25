import type { UserProfile } from '../types';

export const EMPTY_PROFILE: UserProfile = {
  displayName: '',
  roleLabel: 'Pelanggan',
  memberSince: '',
  robloxUsername: '',
  robloxUserId: '',
  robloxDisplayName: '',
  robloxAvatarUrl: '',
  robloxVerified: false,
  email: '',
  whatsapp: '',
  avatarTheme: 'cobalt',
  notificationsEnabled: true,
  promoAlertsEnabled: true,
};

export const DELIVERY_METHODS = [
  {
    id: 'transfer' as const,
    name: 'Via Transfer Robux',
    shortName: 'Transfer Robux',
    badge: 'Terima Bersih · 0% Potongan',
    eta: 'Proses 1–5 menit setelah lunas',
    taxInfo: 'Terima utuh tanpa potongan',
    description:
      'Robux dikirim langsung ke akun Roblox kamu tanpa potongan pajak setelah pembayaran terkonfirmasi.',
    active: true,
  },
];

export const HERO_SLIDES = [
  {
    id: 'slide-1',
    title: 'Top Up\nRobux',
    subtitle: 'Proses cepat, aman,\ndan terpercaya.',
    ctaLabel: 'Pilih Paket',
    action: 'products' as const,
  },
  {
    id: 'slide-2',
    title: 'Promo &\nVoucher',
    subtitle: 'Cek kode voucher spesial\nyang sedang aktif hari ini.',
    ctaLabel: 'Cek Promo',
    action: 'promo' as const,
  },
  {
    id: 'slide-3',
    title: 'Custom\nRobux',
    subtitle: 'Bebas tentukan jumlah\nRobux sesuai budget.',
    ctaLabel: 'Hitung Custom',
    action: 'custom' as const,
  },
];
