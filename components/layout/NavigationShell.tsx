'use client';

import React, { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { motion } from 'motion/react';
import {
  ChevronDown,
  ClipboardList,
  Home,
  LayoutGrid,
  LogIn,
  LogOut,
  PackageSearch,
  Shield,
  User,
} from 'lucide-react';
import { useAuth } from '@/lib/auth/context';
import { useStore } from '@/lib/store/context';
import type { ActiveScreen } from '@/lib/types';

const NAV_ITEMS: {
  id: ActiveScreen;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'home', label: 'Beranda', icon: Home },
  { id: 'products', label: 'Produk', icon: LayoutGrid },
  { id: 'track', label: 'Lacak', icon: PackageSearch },
  { id: 'orders', label: 'Pesanan', icon: ClipboardList },
  { id: 'account', label: 'Akun', icon: User },
];

export function DesktopTopBar() {
  const {
    screen,
    goHome,
    goProducts,
    goTrack,
    goOrders,
    goAccount,
    goAdmin,
    goAuth,
    showToast,
  } = useStore();
  const { user, isAuthenticated, isAdmin, signOut } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', onPointerDown);
    return () => window.removeEventListener('mousedown', onPointerDown);
  }, [menuOpen]);

  // Admin accounts operate exclusively in the dedicated Panel Admin workspace
  if (isAdmin) {
    return null;
  }

  const handleNav = (id: ActiveScreen) => {
    setMenuOpen(false);
    if (id === 'home') goHome();
    else if (id === 'products') goProducts('semua');
    else if (id === 'track') goTrack();
    else if (id === 'orders') goOrders();
    else if (id === 'account') goAccount();
  };

  const activeTab: ActiveScreen =
    screen === 'product-detail' || screen === 'checkout'
      ? 'products'
      : screen === 'order-detail' || screen === 'upload-proof'
        ? 'orders'
        : screen === 'admin' || screen === 'auth'
          ? 'account'
          : screen;

  const initials = (user?.displayName || 'SS').slice(0, 2).toUpperCase();

  return (
    <header className="hidden md:block sticky top-0 z-40 bg-white/88 backdrop-blur-2xl saturate-[185%] border-b border-white/95 shadow-[0_6px_24px_-12px_rgba(37,99,235,0.14)] overflow-visible">
      <div className="relative max-w-6xl mx-auto px-6 h-16 flex items-center justify-between gap-6">
        <button
          type="button"
          onClick={goHome}
          aria-label="Sultan Store Beranda"
          className="relative h-10 w-[180px] lg:w-[205px] shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded-xl cursor-pointer overflow-visible"
        >
          <Image
            src="/sultan-store-logo.png"
            alt="Sultan Store"
            width={1024}
            height={409}
            priority
            className="pointer-events-none select-none absolute left-0 top-1/2 -translate-y-1/2 h-[74px] lg:h-[84px] w-auto max-w-none object-contain drop-shadow-[0_4px_10px_rgba(15,23,42,0.14)]"
          />
        </button>

        <nav
          aria-label="Navigasi Utama"
          className="md:absolute md:left-1/2 md:-translate-x-1/2 flex items-center gap-5 lg:gap-7 text-sm font-semibold"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                className={`relative py-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  isActive
                    ? 'text-[#1C6EF2]'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {item.label}
                {isActive && (
                  <motion.span
                    layoutId="desktopNavUnderline"
                    className="absolute left-0 right-0 -bottom-[1px] h-[2.5px] rounded-full bg-[#1C6EF2]"
                    transition={{ type: 'spring', stiffness: 450, damping: 32 }}
                  />
                )}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-2.5 shrink-0">
          {isAuthenticated && user ? (
            <div ref={menuRef} className="relative">
              <button
                type="button"
                data-testid="navbar-user-menu-btn"
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen((prev) => !prev)}
                className="inline-flex items-center gap-2 pl-1.5 pr-3 py-1.5 rounded-xl bg-blue-50/90 hover:bg-blue-100/80 border border-blue-100 text-slate-800 transition-colors cursor-pointer"
              >
                {user.avatarUrl ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={user.avatarUrl}
                    alt={user.displayName}
                    referrerPolicy="no-referrer"
                    className="w-7 h-7 rounded-lg object-cover shrink-0 ring-1 ring-white"
                  />
                ) : (
                  <span
                    className={`w-7 h-7 rounded-lg text-white text-[11px] font-extrabold flex items-center justify-center shrink-0 ${
                      isAdmin
                        ? 'bg-gradient-to-br from-indigo-600 to-blue-700'
                        : 'bg-gradient-to-br from-[#3B93FF] to-[#125CE0]'
                    }`}
                  >
                    {initials}
                  </span>
                )}
                <span className="hidden lg:inline text-xs font-extrabold max-w-[92px] truncate">
                  {user.displayName}
                </span>
                {isAdmin && (
                  <span className="text-[10px] font-extrabold px-1.5 py-0.5 rounded-md bg-indigo-100 text-indigo-700">
                    Admin
                  </span>
                )}
                <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
              </button>

              {menuOpen && (
                <div className="absolute right-0 top-12 z-50 w-60 liquid-glass-popover rounded-2xl p-2 space-y-1">
                  <div className="px-3 py-2 border-b border-slate-100">
                    <p className="text-xs font-extrabold text-slate-900 truncate">
                      {user.displayName}
                    </p>
                    <p className="text-[11px] text-slate-500 truncate">
                      {user.email}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      goAccount();
                    }}
                    className="w-full px-3 py-2 rounded-xl text-left text-xs font-bold text-slate-700 hover:bg-blue-50 hover:text-[#1C6EF2] flex items-center gap-2 cursor-pointer"
                  >
                    <User className="w-4 h-4" />
                    <span>Akun Saya</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      goOrders();
                    }}
                    className="w-full px-3 py-2 rounded-xl text-left text-xs font-bold text-slate-700 hover:bg-blue-50 hover:text-[#1C6EF2] flex items-center gap-2 cursor-pointer"
                  >
                    <ClipboardList className="w-4 h-4" />
                    <span>Pesanan Saya</span>
                  </button>

                  {isAdmin && (
                    <button
                      type="button"
                      data-testid="navbar-admin-link"
                      onClick={() => {
                        setMenuOpen(false);
                        goAdmin();
                      }}
                      className="w-full px-3 py-2 rounded-xl text-left text-xs font-bold text-indigo-700 bg-indigo-50/70 hover:bg-indigo-100/80 flex items-center gap-2 cursor-pointer"
                    >
                      <Shield className="w-4 h-4" />
                      <span>Panel Admin Toko</span>
                    </button>
                  )}

                  <div className="pt-1 border-t border-slate-100">
                    <button
                      type="button"
                      data-testid="navbar-signout-btn"
                      onClick={async () => {
                        setMenuOpen(false);
                        await signOut();
                        showToast('Kamu sudah keluar dari akun.', 'info');
                        goHome();
                      }}
                      className="w-full px-3 py-2 rounded-xl text-left text-xs font-bold text-rose-600 hover:bg-rose-50 flex items-center gap-2 cursor-pointer"
                    >
                      <LogOut className="w-4 h-4" />
                      <span>Keluar</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <button
              type="button"
              data-testid="navbar-login-btn"
              onClick={() => goAuth('login', screen)}
              className="px-3.5 py-2.5 rounded-xl bg-blue-50/90 hover:bg-blue-100/90 text-[#1C6EF2] text-sm font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              <LogIn className="w-4 h-4" strokeWidth={2} />
              <span>Masuk</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => goProducts('semua')}
            className="btn-primary-blue px-4 lg:px-5 py-2.5 rounded-xl text-sm font-semibold text-white whitespace-nowrap shrink-0 transition-transform cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2"
          >
            Top Up Robux
          </button>
        </div>
      </div>
    </header>
  );
}

export function MobileBottomNav() {
  const { isAdmin } = useAuth();
  const { screen, goHome, goProducts, goTrack, goOrders, goAccount, stats } =
    useStore();

  if (isAdmin) return null;

  const showBottomNav =
    screen === 'home' ||
    screen === 'products' ||
    screen === 'track' ||
    screen === 'orders' ||
    screen === 'account';

  if (!showBottomNav) return null;

  const handleNav = (id: ActiveScreen) => {
    if (id === 'home') goHome();
    else if (id === 'products') goProducts('semua');
    else if (id === 'track') goTrack();
    else if (id === 'orders') goOrders();
    else if (id === 'account') goAccount();
  };

  return (
    <nav
      aria-label="Navigasi Bawah"
      className="md:hidden fixed bottom-3 left-3 right-3 z-40"
    >
      <div className="glass-pill rounded-[28px] px-1.5 py-1.5 grid grid-cols-5 items-center gap-0.5">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = screen === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNav(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`relative flex flex-col items-center justify-center min-h-[52px] rounded-[22px] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                isActive ? 'text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {isActive && (
                <motion.span
                  layoutId="mobileBottomActivePill"
                  className="absolute inset-0 rounded-[22px] btn-primary-blue"
                  transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                />
              )}
              <span className="relative z-10 flex items-center justify-center">
                <Icon
                  className={`w-[21px] h-[21px] ${
                    isActive ? 'stroke-[2.3]' : 'stroke-[1.9]'
                  }`}
                />
                {item.id === 'orders' && stats.waitingProof > 0 && !isActive && (
                  <span className="absolute -top-1 -right-2 min-w-[16px] h-[16px] px-1 rounded-full bg-[#1C6EF2] text-white text-[9px] font-bold flex items-center justify-center tabular-nums">
                    {stats.waitingProof}
                  </span>
                )}
              </span>
              <span
                className={`relative z-10 text-[11px] leading-tight mt-0.5 whitespace-nowrap ${
                  isActive ? 'font-bold text-white' : 'font-medium text-slate-600'
                }`}
              >
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
