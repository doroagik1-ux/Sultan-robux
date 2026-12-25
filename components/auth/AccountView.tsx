'use client';

import React, { useEffect, useState } from 'react';
import {
  Bell,
  CheckCircle2,
  ChevronRight,
  Clock,
  Download,
  FileText,
  Headset,
  LogIn,
  LogOut,
  PackageSearch,
  Pencil,
  RotateCcw,
  Settings,
  Shield,
  ShieldCheck,
  ShoppingBag,
  User,
  UserPlus,
  X,
} from 'lucide-react';
import { useAuth } from '@/lib/auth/context';
import { useStore } from '@/lib/store/context';
import {
  deriveDeterministicUserId,
  validateRobloxUsername,
} from '@/lib/store/logic';
import { RobuxCube } from '../shared/RobuxCube';
import { RobloxAccountVerifier, RobloxAvatar } from '../shared/RobloxAccountVerifier';
import { LiquidGlassSwitch } from '../shared/LiquidGlassControls';
import { FcmNotificationCard } from '../shared/FcmNotificationCard';
import { isStandalonePwa, openPwaInstallPrompt } from '../layout/PwaInstallPrompt';
import type { UserProfile } from '@/lib/types';

type AccountModalType = 'roblox' | 'profile' | 'settings' | null;

const AVATAR_GRADIENTS: Record<UserProfile['avatarTheme'], string> = {
  cobalt: 'from-[#60A5FA] via-[#2563EB] to-[#1E3A8A]',
  obsidian: 'from-[#64748B] via-[#334155] to-[#0F172A]',
  emerald: 'from-[#34D399] via-[#10B981] to-[#065F46]',
  violet: 'from-[#A78BFA] via-[#7C3AED] to-[#4C1D95]',
};

export function AccountView() {
  const {
    user,
    isAuthenticated,
    isAdmin,
    signOut,
    updateAuthUserDisplay,
  } = useAuth();
  const {
    profile,
    stats,
    unreadCount,
    goOrders,
    goTrack,
    goAdmin,
    goAuth,
    setNotifModalOpen,
    openHelpModal,
    updateProfile,
    refreshStore,
    showToast,
  } = useStore();

  const [modal, setModal] = useState<AccountModalType>(null);
  const [isInstalledApp, setIsInstalledApp] = useState(false);

  useEffect(() => {
    queueMicrotask(() => {
      setIsInstalledApp(isStandalonePwa());
    });
  }, []);

  const [robloxInput, setRobloxInput] = useState(profile.robloxUsername);
  const [robloxIdInput, setRobloxIdInput] = useState(profile.robloxUserId);
  const [robloxDisplayNameInput, setRobloxDisplayNameInput] = useState(
    profile.robloxDisplayName ?? ''
  );
  const [robloxAvatarInput, setRobloxAvatarInput] = useState(
    profile.robloxAvatarUrl ?? ''
  );
  const [robloxVerifiedInput, setRobloxVerifiedInput] = useState(
    Boolean(profile.robloxVerified)
  );
  const [robloxError, setRobloxError] = useState<string | null>(null);

  const [displayName, setDisplayName] = useState(profile.displayName);
  const [email, setEmail] = useState(profile.email);
  const [whatsapp, setWhatsapp] = useState(profile.whatsapp);
  const [avatarTheme, setAvatarTheme] = useState<UserProfile['avatarTheme']>(
    profile.avatarTheme
  );

  const openRobloxModal = () => {
    setRobloxInput(profile.robloxUsername);
    setRobloxIdInput(profile.robloxUserId);
    setRobloxDisplayNameInput(profile.robloxDisplayName ?? '');
    setRobloxAvatarInput(profile.robloxAvatarUrl ?? '');
    setRobloxVerifiedInput(Boolean(profile.robloxVerified));
    setRobloxError(null);
    setModal('roblox');
  };

  const effectiveDisplayName = user?.displayName || profile.displayName;
  const effectiveEmail = user?.email || profile.email;
  const effectiveWhatsapp = user?.whatsapp || profile.whatsapp;
  const effectiveRoleLabel = isAdmin ? 'Admin Toko' : 'Pelanggan';
  const effectiveMemberSince = user?.memberSince || profile.memberSince;

  const openProfileModal = () => {
    setDisplayName(effectiveDisplayName);
    setEmail(effectiveEmail);
    setWhatsapp(effectiveWhatsapp);
    setAvatarTheme(profile.avatarTheme);
    setModal('profile');
  };

  const handleSaveRoblox = (e: React.FormEvent) => {
    e.preventDefault();
    const check = validateRobloxUsername(robloxInput);
    if (!check.valid) {
      setRobloxError(check.error);
      return;
    }
    updateProfile({
      robloxUsername: robloxInput.trim(),
      robloxUserId:
        robloxIdInput.trim() || deriveDeterministicUserId(robloxInput),
      robloxDisplayName: robloxDisplayNameInput.trim() || undefined,
      robloxAvatarUrl: robloxAvatarInput.trim() || undefined,
      robloxVerified: robloxVerifiedInput,
    });
    updateAuthUserDisplay({ robloxUsername: robloxInput.trim() });
    setModal(null);
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName.trim()) {
      showToast('Nama tampilan tidak boleh kosong.', 'error');
      return;
    }
    updateProfile({
      displayName: displayName.trim(),
      email: email.trim(),
      whatsapp: whatsapp.trim(),
      avatarTheme,
    });
    updateAuthUserDisplay({
      displayName: displayName.trim(),
      whatsapp: whatsapp.trim(),
    });
    setModal(null);
  };

  if (!isAuthenticated || !user) {
    return (
      <div className="space-y-5 pb-24 md:pb-12">
        <div className="pt-1">
          <h1 className="text-[24px] sm:text-2xl font-extrabold tracking-tight text-slate-900">
            Akun Saya
          </h1>
          <p className="text-xs sm:text-sm font-medium text-slate-500">
            Masuk untuk menyimpan profil Roblox & memantau seluruh riwayat pesanan
          </p>
        </div>

        <section
          data-testid="account-guest-gate"
          className="rounded-[28px] sky-banner-bg border border-white/95 shadow-[0_14px_34px_-12px_rgba(37,99,235,0.22)] p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6"
        >
          <div className="space-y-2.5 max-w-xl">
            <div className="inline-flex items-center gap-1.5 bg-white/85 text-[#1C6EF2] px-3 py-1 rounded-full text-xs font-extrabold">
              <ShieldCheck className="w-4 h-4" strokeWidth={2} />
              <span>Member Sultan Store</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 leading-tight">
              Masuk ke Akun Sultan Store
            </h2>
            <p className="text-xs sm:text-sm font-medium text-slate-600 leading-relaxed">
              Masuk atau daftar akun gratis agar akun Roblox kamu tersimpan dan seluruh riwayat pesanan mudah dipantau kapan saja.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
            <button
              type="button"
              data-testid="account-guest-login-btn"
              onClick={() => goAuth('login', 'account')}
              className="btn-primary-blue px-6 py-3.5 rounded-2xl text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <LogIn className="w-4 h-4" strokeWidth={2} />
              <span>Masuk Sekarang</span>
            </button>
            <button
              type="button"
              data-testid="account-guest-register-btn"
              onClick={() => goAuth('register', 'account')}
              className="px-6 py-3.5 rounded-2xl bg-white hover:bg-blue-50 border border-white text-slate-800 text-sm font-extrabold inline-flex items-center justify-center gap-2 shadow-sm cursor-pointer"
            >
              <UserPlus className="w-4 h-4 text-[#1C6EF2]" strokeWidth={2} />
              <span>Daftar Gratis</span>
            </button>
          </div>
        </section>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          <button
            type="button"
            onClick={() => goTrack('')}
            className="glass-card rounded-[22px] px-4 py-4 flex items-center justify-between gap-3 text-left hover:bg-white transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-11 h-11 rounded-2xl bg-blue-50 text-[#1C6EF2] flex items-center justify-center shrink-0">
                <PackageSearch className="w-5 h-5" strokeWidth={1.85} />
              </div>
              <div className="min-w-0">
                <p className="text-[15px] font-extrabold text-slate-900">
                  Lacak Pesanan
                </p>
                <p className="text-xs font-medium text-slate-500 truncate">
                  Cek status top up tanpa login cukup pakai ID Pesanan
                </p>
              </div>
            </div>
            <ChevronRight className="w-5 h-5 text-slate-400 shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => openHelpModal()}
            className="glass-card rounded-[22px] px-4 py-4 flex items-center justify-between gap-3 text-left hover:bg-white transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-11 h-11 rounded-2xl bg-blue-50 text-[#1C6EF2] flex items-center justify-center shrink-0">
                <Headset className="w-5 h-5" strokeWidth={1.85} />
              </div>
              <div className="min-w-0">
                <p className="text-[15px] font-extrabold text-slate-900">
                  Pusat Bantuan & CS
                </p>
                <p className="text-xs font-medium text-slate-500 truncate">
                  FAQ dan layanan pelanggan responsif
                </p>
              </div>
            </div>
            <ChevronRight className="w-5 h-5 text-slate-400 shrink-0" />
          </button>

          {!isInstalledApp && (
            <button
              type="button"
              data-testid="guest-install-pwa-btn"
              onClick={openPwaInstallPrompt}
              className="md:col-span-2 glass-card rounded-[22px] px-4 py-4 flex items-center justify-between gap-3 text-left hover:bg-white transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/icons/icon-192.png"
                  alt="Install Aplikasi Sultan Store"
                  width={44}
                  height={44}
                  className="w-11 h-11 rounded-2xl object-cover shadow-xs ring-1 ring-white shrink-0"
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <p className="text-[15px] font-extrabold text-slate-900">
                      Install Aplikasi Sultan Store
                    </p>
                    <Download className="w-3.5 h-3.5 text-[#1C6EF2] shrink-0" />
                  </div>
                  <p className="text-xs font-medium text-slate-500 truncate">
                    Pasang di layar utama untuk akses cepat &amp; notifikasi instan
                  </p>
                </div>
              </div>
              <ChevronRight className="w-5 h-5 text-slate-400 shrink-0" />
            </button>
          )}
        </div>
      </div>
    );
  }

  const initials = effectiveDisplayName.slice(0, 2).toUpperCase();

  return (
    <div className="space-y-5 pb-24 md:pb-12">
      <div className="flex items-center justify-between gap-3 pt-1">
        <div>
          <h1 className="text-[24px] sm:text-2xl font-extrabold tracking-tight text-slate-900">
            Akun Saya
          </h1>
          <p className="text-xs sm:text-sm font-medium text-slate-500">
            Kelola profil, akun Roblox, dan pesanan kamu
          </p>
        </div>

        <button
          type="button"
          onClick={() => setNotifModalOpen(true)}
          aria-label={`Notifikasi (${unreadCount} belum dibaca)`}
          className="relative w-11 h-11 rounded-full glass-card flex items-center justify-center text-slate-800 hover:text-[#1C6EF2] transition-colors shrink-0 cursor-pointer"
        >
          <Bell className="w-5 h-5" />
          {unreadCount > 0 && (
            <span className="absolute top-2.5 right-2.5 w-2.5 h-2.5 rounded-full bg-rose-500 ring-2 ring-white" />
          )}
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-5 space-y-4">
          <section className="relative overflow-hidden rounded-[26px] sky-banner-bg border border-white/95 shadow-[0_12px_30px_-10px_rgba(37,99,235,0.2)] p-5 flex items-center gap-4">
            <div className="relative shrink-0">
              {user.avatarUrl ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={user.avatarUrl}
                  alt={effectiveDisplayName}
                  referrerPolicy="no-referrer"
                  className="w-[76px] h-[76px] rounded-full object-cover ring-4 ring-white shadow-md bg-white"
                />
              ) : (
                <div
                  className={`w-[76px] h-[76px] rounded-full bg-gradient-to-br ${AVATAR_GRADIENTS[profile.avatarTheme]} ring-4 ring-white shadow-md flex items-center justify-center text-white text-2xl font-extrabold tracking-tight`}
                >
                  {initials}
                </div>
              )}
              <button
                type="button"
                onClick={openProfileModal}
                aria-label="Ubah profil"
                className="absolute -bottom-1 -right-1 w-8 h-8 rounded-full btn-primary-blue text-white flex items-center justify-center ring-2 ring-white cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="min-w-0">
              <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 truncate">
                {effectiveDisplayName}
              </h2>
              <p className="text-xs font-medium text-slate-600 truncate">
                {effectiveEmail}
              </p>
              <div
                className={`mt-1.5 inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full text-xs font-bold ${
                  isAdmin
                    ? 'bg-indigo-100 text-indigo-700'
                    : 'bg-blue-100/90 text-[#1C6EF2]'
                }`}
              >
                {isAdmin ? (
                  <Shield className="w-3.5 h-3.5" />
                ) : (
                  <User className="w-3.5 h-3.5" />
                )}
                <span>{effectiveRoleLabel}</span>
              </div>
              {effectiveMemberSince && (
                <p className="text-xs font-medium text-slate-600 mt-1.5">
                  Bergabung sejak {effectiveMemberSince}
                </p>
              )}
            </div>
          </section>

          <div className="grid grid-cols-3 gap-3">
            <button
              type="button"
              onClick={goOrders}
              className="glass-card rounded-[22px] p-4 flex flex-col items-center justify-center text-center gap-1 hover:-translate-y-0.5 transition-transform cursor-pointer"
            >
              <ShoppingBag className="w-5 h-5 text-violet-500" />
              <span
                data-testid="stat-total-orders"
                className="text-2xl font-extrabold text-slate-900 tabular-nums mt-0.5"
              >
                {stats.total}
              </span>
              <span className="text-[11px] font-semibold text-slate-500 whitespace-nowrap">
                Total Pesanan
              </span>
            </button>

            <button
              type="button"
              onClick={goOrders}
              className="glass-card rounded-[22px] p-4 flex flex-col items-center justify-center text-center gap-1 hover:-translate-y-0.5 transition-transform cursor-pointer"
            >
              <CheckCircle2 className="w-5 h-5 text-emerald-500" />
              <span
                data-testid="stat-completed-orders"
                className="text-2xl font-extrabold text-slate-900 tabular-nums mt-0.5"
              >
                {stats.completed}
              </span>
              <span className="text-[11px] font-semibold text-slate-500 whitespace-nowrap">
                Selesai
              </span>
            </button>

            <button
              type="button"
              onClick={goOrders}
              className="glass-card rounded-[22px] p-4 flex flex-col items-center justify-center text-center gap-1 hover:-translate-y-0.5 transition-transform cursor-pointer"
            >
              <Clock className="w-5 h-5 text-[#1C6EF2]" />
              <span
                data-testid="stat-inprogress-orders"
                className="text-2xl font-extrabold text-slate-900 tabular-nums mt-0.5"
              >
                {stats.inProgress}
              </span>
              <span className="text-[11px] font-semibold text-slate-500 whitespace-nowrap">
                Diproses
              </span>
            </button>
          </div>

          <FcmNotificationCard variant={isAdmin ? 'admin' : 'customer'} />
        </div>

        <div className="lg:col-span-7 space-y-3">
          <button
            type="button"
            onClick={goOrders}
            className="w-full glass-card rounded-[22px] px-4 py-4 flex items-center justify-between gap-3 text-left hover:bg-white transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-11 h-11 rounded-2xl bg-blue-50 text-[#1C6EF2] flex items-center justify-center shrink-0">
                <FileText className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-[15px] font-extrabold text-slate-900">
                  Riwayat Pesanan
                </p>
                <p className="text-xs font-medium text-slate-500 truncate">
                  Lihat dan pantau semua pesanan
                </p>
              </div>
            </div>
            <ChevronRight className="w-5 h-5 text-slate-400 shrink-0" />
          </button>

          <button
            type="button"
            onClick={openRobloxModal}
            className="w-full glass-card rounded-[22px] px-4 py-4 flex items-center justify-between gap-3 text-left hover:bg-white transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              {profile.robloxAvatarUrl ? (
                <RobloxAvatar
                  avatarUrl={profile.robloxAvatarUrl}
                  username={profile.robloxUsername}
                  size="sm"
                  className="!w-11 !h-11"
                />
              ) : (
                <div className="w-11 h-11 rounded-2xl bg-slate-100/80 flex items-center justify-center shrink-0">
                  <RobuxCube variant="single" size="xs" />
                </div>
              )}
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <p className="text-[15px] font-extrabold text-slate-900">
                    Akun Roblox
                  </p>
                  {profile.robloxVerified && (
                    <span className="text-[10px] font-bold bg-emerald-100 text-emerald-700 px-2 py-0.5 rounded-full">
                      Terverifikasi
                    </span>
                  )}
                </div>
                <p className="text-xs font-medium text-slate-500 truncate tabular-nums">
                  {profile.robloxUsername ? (
                    <>
                      {profile.robloxDisplayName
                        ? `${profile.robloxDisplayName} (@${profile.robloxUsername})`
                        : `@${profile.robloxUsername}`}
                      {profile.robloxUserId ? ` · ID: ${profile.robloxUserId}` : ''}
                    </>
                  ) : (
                    'Belum terhubung · Ketuk untuk menambahkan akun Roblox'
                  )}
                </p>
              </div>
            </div>
            <ChevronRight className="w-5 h-5 text-slate-400 shrink-0" />
          </button>

          <button
            type="button"
            onClick={openProfileModal}
            className="w-full glass-card rounded-[22px] px-4 py-4 flex items-center justify-between gap-3 text-left hover:bg-white transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-11 h-11 rounded-2xl bg-blue-50 text-[#1C6EF2] flex items-center justify-center shrink-0">
                <User className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-[15px] font-extrabold text-slate-900">
                  Profil Saya
                </p>
                <p className="text-xs font-medium text-slate-500 truncate">
                  Ubah informasi pribadi
                </p>
              </div>
            </div>
            <ChevronRight className="w-5 h-5 text-slate-400 shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => setModal('settings')}
            className="w-full glass-card rounded-[22px] px-4 py-4 flex items-center justify-between gap-3 text-left hover:bg-white transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-11 h-11 rounded-2xl bg-blue-50 text-[#1C6EF2] flex items-center justify-center shrink-0">
                <Settings className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-[15px] font-extrabold text-slate-900">
                  Pengaturan
                </p>
                <p className="text-xs font-medium text-slate-500 truncate">
                  Notifikasi, keamanan, dan preferensi
                </p>
              </div>
            </div>
            <ChevronRight className="w-5 h-5 text-slate-400 shrink-0" />
          </button>

          {!isInstalledApp && (
            <button
              type="button"
              data-testid="account-install-pwa-btn"
              onClick={openPwaInstallPrompt}
              className="w-full glass-card rounded-[22px] px-4 py-4 flex items-center justify-between gap-3 text-left hover:bg-white transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/icons/icon-192.png"
                  alt="Install Aplikasi Sultan Store"
                  width={44}
                  height={44}
                  className="w-11 h-11 rounded-2xl object-cover shadow-xs ring-1 ring-white shrink-0"
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <p className="text-[15px] font-extrabold text-slate-900">
                      Install Aplikasi Sultan Store
                    </p>
                    <Download className="w-3.5 h-3.5 text-[#1C6EF2] shrink-0" />
                  </div>
                  <p className="text-xs font-medium text-slate-500 truncate">
                    Pasang di layar utama untuk akses cepat &amp; notifikasi instan
                  </p>
                </div>
              </div>
              <ChevronRight className="w-5 h-5 text-slate-400 shrink-0" />
            </button>
          )}

          <button
            type="button"
            onClick={() => openHelpModal()}
            className="w-full glass-card rounded-[22px] px-4 py-4 flex items-center justify-between gap-3 text-left hover:bg-white transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-11 h-11 rounded-2xl bg-blue-50 text-[#1C6EF2] flex items-center justify-center shrink-0">
                <Headset className="w-5 h-5" strokeWidth={1.85} />
              </div>
              <div className="min-w-0">
                <p className="text-[15px] font-extrabold text-slate-900">
                  Pusat Bantuan
                </p>
                <p className="text-xs font-medium text-slate-500 truncate">
                  FAQ dan hubungi kami
                </p>
              </div>
            </div>
            <ChevronRight className="w-5 h-5 text-slate-400 shrink-0" />
          </button>

          {isAdmin && (
            <button
              type="button"
              data-testid="account-open-admin-btn"
              onClick={goAdmin}
              className="w-full rounded-[22px] sky-banner-bg border border-white/95 shadow-sm px-4 py-4 flex items-center justify-between gap-3 text-left hover:brightness-[0.98] transition-all cursor-pointer"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-11 h-11 rounded-2xl btn-primary-blue text-white flex items-center justify-center shrink-0">
                  <Shield className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-[15px] font-extrabold text-slate-900">
                    Panel Admin Toko
                  </p>
                  <p className="text-xs font-semibold text-blue-800/80 truncate">
                    Kelola katalog produk, promo & verifikasi pesanan
                  </p>
                </div>
              </div>
              <ChevronRight className="w-5 h-5 text-[#1C6EF2] shrink-0" />
            </button>
          )}

          <button
            type="button"
            data-testid="account-signout-btn"
            onClick={async () => {
              await signOut();
              showToast('Kamu sudah keluar dari akun.', 'info');
            }}
            className="w-full glass-card rounded-[22px] px-4 py-3.5 flex items-center justify-center gap-2 text-sm font-bold text-rose-600 hover:bg-rose-50/90 transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" strokeWidth={2} />
            <span>Keluar dari Akun</span>
          </button>
        </div>
      </div>

      {modal && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setModal(null)}
          className="fixed inset-0 z-50 liquid-glass-backdrop flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md liquid-glass-surface rounded-t-[30px] sm:rounded-[30px] p-6 space-y-5 max-h-[88dvh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-extrabold text-slate-900">
                {modal === 'roblox'
                  ? 'Akun Roblox Tersimpan'
                  : modal === 'profile'
                    ? 'Edit Profil Saya'
                    : 'Pengaturan Akun'}
              </h3>
              <button
                type="button"
                onClick={() => setModal(null)}
                aria-label="Tutup modal"
                className="w-9 h-9 rounded-full bg-slate-100 text-slate-600 hover:text-slate-900 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {modal === 'roblox' && (
              <form onSubmit={handleSaveRoblox} className="space-y-4" noValidate>
                <RobloxAccountVerifier
                  inputId="edit-roblox-username"
                  username={robloxInput}
                  userId={robloxIdInput}
                  displayName={robloxDisplayNameInput}
                  avatarUrl={robloxAvatarInput}
                  verified={robloxVerifiedInput}
                  compact
                  onUsernameChange={(val) => {
                    setRobloxInput(val);
                    setRobloxIdInput('');
                    setRobloxDisplayNameInput('');
                    setRobloxAvatarInput('');
                    setRobloxVerifiedInput(false);
                    setRobloxError(null);
                  }}
                  onAccountVerified={(acc) => {
                    if (acc) {
                      setRobloxInput(acc.username);
                      setRobloxIdInput(acc.id);
                      setRobloxDisplayNameInput(acc.displayName);
                      setRobloxAvatarInput(acc.avatarUrl);
                      setRobloxVerifiedInput(true);
                    } else {
                      setRobloxVerifiedInput(false);
                    }
                  }}
                />
                {robloxError && (
                  <p className="text-xs font-semibold text-rose-600">
                    {robloxError}
                  </p>
                )}

                <button
                  type="submit"
                  className="w-full btn-primary-blue h-12 rounded-xl text-white font-bold text-sm cursor-pointer"
                >
                  Simpan Akun Roblox
                </button>
              </form>
            )}

            {modal === 'profile' && (
              <form onSubmit={handleSaveProfile} className="space-y-4" noValidate>
                <div>
                  <label
                    htmlFor="edit-display-name"
                    className="block text-xs font-bold text-slate-600 mb-1.5"
                  >
                    Nama Tampilan
                  </label>
                  <input
                    id="edit-display-name"
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    className="w-full rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5 text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label
                    htmlFor="edit-email"
                    className="block text-xs font-bold text-slate-600 mb-1.5"
                  >
                    Email
                  </label>
                  <input
                    id="edit-email"
                    type="email"
                    value={email}
                    readOnly
                    disabled
                    className="w-full rounded-xl bg-slate-100 border border-slate-200 px-3.5 py-2.5 text-sm font-medium text-slate-500 cursor-not-allowed"
                  />
                </div>

                <div>
                  <label
                    htmlFor="edit-wa"
                    className="block text-xs font-bold text-slate-600 mb-1.5"
                  >
                    WhatsApp
                  </label>
                  <input
                    id="edit-wa"
                    type="tel"
                    value={whatsapp}
                    onChange={(e) => setWhatsapp(e.target.value)}
                    className="w-full rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5 text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <p className="text-xs font-bold text-slate-600 mb-2">
                    Warna Avatar
                  </p>
                  <div className="flex items-center gap-3">
                    {(['cobalt', 'obsidian', 'emerald', 'violet'] as const).map(
                      (theme) => (
                        <button
                          key={theme}
                          type="button"
                          onClick={() => setAvatarTheme(theme)}
                          aria-label={`Pilih tema avatar ${theme}`}
                          className={`w-10 h-10 rounded-full bg-gradient-to-br ${AVATAR_GRADIENTS[theme]} cursor-pointer ${
                            avatarTheme === theme
                              ? 'ring-2 ring-offset-2 ring-[#1C6EF2]'
                              : ''
                          }`}
                        />
                      )
                    )}
                  </div>
                </div>

                <button
                  type="submit"
                  className="w-full btn-primary-blue h-12 rounded-xl text-white font-bold text-sm cursor-pointer"
                >
                  Simpan Perubahan
                </button>
              </form>
            )}

            {modal === 'settings' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-3 p-3.5 rounded-2xl liquid-glass-input">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-900">
                      Notifikasi Status Pesanan
                    </p>
                    <p className="text-xs text-slate-500">
                      Beri tahu saat pembayaran diverifikasi & Robux dikirim
                    </p>
                  </div>
                  <LiquidGlassSwitch
                    testId="switch-order-notifications"
                    ariaLabel="Notifikasi Status Pesanan"
                    checked={profile.notificationsEnabled}
                    onChange={(next) =>
                      void updateProfile({ notificationsEnabled: next })
                    }
                  />
                </div>

                <div className="flex items-center justify-between gap-3 p-3.5 rounded-2xl liquid-glass-input">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-900">
                      Info Promo & Diskon
                    </p>
                    <p className="text-xs text-slate-500">
                      Terima update kode voucher terbaru Sultan Store
                    </p>
                  </div>
                  <LiquidGlassSwitch
                    testId="switch-promo-alerts"
                    ariaLabel="Info Promo & Diskon"
                    checked={profile.promoAlertsEnabled}
                    onChange={(next) =>
                      void updateProfile({ promoAlertsEnabled: next })
                    }
                  />
                </div>

                <div className="pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => {
                      void refreshStore();
                      showToast('Data akun terbaru berhasil dimuat.', 'info');
                      setModal(null);
                    }}
                    className="w-full py-3 px-4 rounded-xl bg-blue-50 text-[#1C6EF2] hover:bg-blue-100 text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>Muat Ulang Data Akun</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
