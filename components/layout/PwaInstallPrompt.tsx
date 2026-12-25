'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  BellRing,
  CheckCircle2,
  Download,
  Loader2,
  PlusSquare,
  Share,
  ShieldCheck,
  Smartphone,
  X,
  Zap,
} from 'lucide-react';
import { useStore } from '@/lib/store/context';

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{
    outcome: 'accepted' | 'dismissed';
    platform: string;
  }>;
  prompt(): Promise<void>;
}

const DISMISS_UNTIL_KEY = 'sultan_pwa_install_dismissed_until_v1';
const DISMISS_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const OPEN_EVENT_NAME = 'sultan:open-pwa-install';

export function isStandalonePwa(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: fullscreen)').matches ||
    nav.standalone === true ||
    document.referrer.startsWith('android-app://')
  );
}

export function openPwaInstallPrompt(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(OPEN_EVENT_NAME));
}

function isIosSafariBrowser(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent;
  const isIosDevice =
    /iPad|iPhone|iPod/i.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isSafari = /Safari/i.test(ua) && !/CriOS|FxiOS|EdgiOS/i.test(ua);
  return isIosDevice && isSafari;
}

function isDismissedRecently(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const raw = window.localStorage.getItem(DISMISS_UNTIL_KEY);
    if (!raw) return false;
    return Date.now() < Number(raw);
  } catch {
    return false;
  }
}

function markDismissedForCooldown(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      DISMISS_UNTIL_KEY,
      String(Date.now() + DISMISS_COOLDOWN_MS)
    );
  } catch {
    // Ignore storage quota errors
  }
}

type InstallSurfaceMode = 'native' | 'ios' | 'guide';

export function PwaInstallPrompt() {
  const { showToast } = useStore();

  const deferredPromptRef = useRef<BeforeInstallPromptEvent | null>(null);
  const autoTimerRef = useRef<number | null>(null);

  const [visible, setVisible] = useState(false);
  const [manualModal, setManualModal] = useState(false);
  const [installed, setInstalled] = useState(false);
  const [mode, setMode] = useState<InstallSurfaceMode>('guide');
  const [installing, setInstalling] = useState(false);

  const clearAutoTimer = useCallback(() => {
    if (autoTimerRef.current !== null) {
      window.clearTimeout(autoTimerRef.current);
      autoTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    // Native app feel: lock pinch-to-zoom, Safari gesture zoom, double-tap zoom, and Ctrl+wheel zoom
    const preventGestureZoom = (e: Event) => {
      e.preventDefault();
    };
    const preventPinchTouch = (e: TouchEvent) => {
      if (e.touches.length > 1) {
        e.preventDefault();
      }
    };
    const preventCtrlWheelZoom = (e: WheelEvent) => {
      if (e.ctrlKey) {
        e.preventDefault();
      }
    };

    document.addEventListener('gesturestart', preventGestureZoom, {
      passive: false,
    });
    document.addEventListener('gesturechange', preventGestureZoom, {
      passive: false,
    });
    document.addEventListener('gestureend', preventGestureZoom, {
      passive: false,
    });
    document.addEventListener('touchmove', preventPinchTouch, {
      passive: false,
    });
    window.addEventListener('wheel', preventCtrlWheelZoom, { passive: false });

    return () => {
      document.removeEventListener('gesturestart', preventGestureZoom);
      document.removeEventListener('gesturechange', preventGestureZoom);
      document.removeEventListener('gestureend', preventGestureZoom);
      document.removeEventListener('touchmove', preventPinchTouch);
      window.removeEventListener('wheel', preventCtrlWheelZoom);
    };
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    // Register unified PWA + FCM Service Worker at scope '/' for all visitors
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker
        .register('/firebase-messaging-sw.js', { scope: '/' })
        .catch(() => {});
    }

    if (isStandalonePwa()) {
      queueMicrotask(() => setInstalled(true));
      return;
    }

    const ios = isIosSafariBrowser();
    if (ios) {
      queueMicrotask(() => setMode('ios'));
      if (!isDismissedRecently()) {
        autoTimerRef.current = window.setTimeout(() => {
          setManualModal(false);
          setVisible(true);
        }, 2800);
      }
    }

    const onBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      deferredPromptRef.current = event as BeforeInstallPromptEvent;
      setMode('native');
      if (!isDismissedRecently()) {
        clearAutoTimer();
        autoTimerRef.current = window.setTimeout(() => {
          setManualModal(false);
          setVisible(true);
        }, 2200);
      }
    };

    const onAppInstalled = () => {
      deferredPromptRef.current = null;
      clearAutoTimer();
      setVisible(false);
      setInstalled(true);
      showToast('Aplikasi Sultan Store berhasil dipasang!', 'success');
    };

    const onManualOpen = () => {
      if (isStandalonePwa()) {
        showToast('Aplikasi Sultan Store sudah terpasang di perangkat ini.', 'info');
        return;
      }
      clearAutoTimer();
      if (deferredPromptRef.current) {
        setMode('native');
      } else if (isIosSafariBrowser()) {
        setMode('ios');
      } else {
        setMode('guide');
      }
      setManualModal(true);
      setVisible(true);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt);
    window.addEventListener('appinstalled', onAppInstalled);
    window.addEventListener(OPEN_EVENT_NAME, onManualOpen);

    return () => {
      clearAutoTimer();
      window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt);
      window.removeEventListener('appinstalled', onAppInstalled);
      window.removeEventListener(OPEN_EVENT_NAME, onManualOpen);
    };
  }, [clearAutoTimer, showToast]);

  const handleDismiss = () => {
    markDismissedForCooldown();
    setVisible(false);
    setManualModal(false);
  };

  const handleInstallClick = async () => {
    const promptEvent = deferredPromptRef.current;
    if (!promptEvent) {
      handleDismiss();
      return;
    }
    setInstalling(true);
    try {
      await promptEvent.prompt();
      const choice = await promptEvent.userChoice;
      deferredPromptRef.current = null;
      if (choice.outcome === 'accepted') {
        setVisible(false);
        setManualModal(false);
      } else {
        markDismissedForCooldown();
        setVisible(false);
        setManualModal(false);
      }
    } catch {
      showToast(
        'Gunakan menu browser lalu pilih "Install Aplikasi" untuk memasang.',
        'info'
      );
      setVisible(false);
      setManualModal(false);
    } finally {
      setInstalling(false);
    }
  };

  if (installed) return null;

  const cardBody = (
    <div
      data-testid="pwa-install-popup"
      role="dialog"
      aria-modal={manualModal ? 'true' : undefined}
      aria-label="Install Aplikasi Sultan Store"
      onClick={(e) => e.stopPropagation()}
      className="relative overflow-hidden liquid-glass-surface rounded-[28px] p-5 space-y-4 w-full"
    >
      {/* Top highlight */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-12 -right-10 w-44 h-44 rounded-full bg-gradient-to-br from-[#3B93FF]/25 via-[#60A5FA]/15 to-transparent blur-2xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-6 top-0 h-[1.5px] bg-gradient-to-r from-transparent via-white to-transparent"
      />

      {/* Header with New Square Sultan Store App Icon */}
      <div className="relative flex items-start gap-3.5 pr-7">
        <div className="relative shrink-0">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/icons/icon-192.png"
            alt="Ikon Aplikasi Sultan Store"
            width={60}
            height={60}
            className="w-[60px] h-[60px] rounded-[18px] object-cover ring-2 ring-white shadow-[0_10px_24px_-6px_rgba(15,23,42,0.32)]"
          />
          <span
            aria-hidden="true"
            className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-emerald-500 text-white flex items-center justify-center ring-2 ring-white shadow-xs"
          >
            <CheckCircle2 className="w-3 h-3" strokeWidth={2.5} />
          </span>
        </div>

        <div className="min-w-0 pt-0.5">
          <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider text-[#1C6EF2] bg-blue-50/90 border border-blue-200/70 px-2 py-0.5 rounded-full">
            <Smartphone className="w-3 h-3" />
            <span>Aplikasi Resmi</span>
          </span>
          <h2 className="text-[16px] font-extrabold tracking-tight text-slate-900 leading-tight mt-1">
            Install Sultan Store
          </h2>
          <p className="text-xs font-medium text-slate-600 leading-snug mt-0.5">
            Top up Robux 1 ketuk dari layar utama &amp; terima notifikasi pesanan instan.
          </p>
        </div>

        <button
          type="button"
          onClick={handleDismiss}
          data-testid="pwa-install-close"
          aria-label="Tutup popup install aplikasi"
          className="absolute top-0 right-0 w-8 h-8 rounded-full bg-white/85 hover:bg-slate-100 border border-slate-200/80 text-slate-500 hover:text-slate-800 flex items-center justify-center transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Feature highlights */}
      <div className="relative grid grid-cols-3 gap-2">
        {[
          { icon: Zap, label: 'Buka Instan' },
          { icon: BellRing, label: 'Notif Layar HP' },
          { icon: ShieldCheck, label: 'Ringan & Aman' },
        ].map(({ icon: Icon, label }) => (
          <div
            key={label}
            className="rounded-xl liquid-glass-input px-2 py-2 flex flex-col items-center justify-center text-center gap-1"
          >
            <Icon className="w-3.5 h-3.5 text-[#1C6EF2]" strokeWidth={2.1} />
            <span className="text-[10.5px] font-bold text-slate-700 leading-tight">
              {label}
            </span>
          </div>
        ))}
      </div>

      {/* Platform-specific Install Action */}
      {mode === 'native' ? (
        <div className="relative flex items-center gap-2.5 pt-0.5">
          <button
            type="button"
            disabled={installing}
            data-testid="pwa-install-confirm"
            onClick={() => void handleInstallClick()}
            className="flex-1 btn-primary-blue h-11 px-4 rounded-2xl text-white text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
          >
            {installing ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Memasang...</span>
              </>
            ) : (
              <>
                <Download className="w-4 h-4" strokeWidth={2.2} />
                <span>Install Aplikasi</span>
              </>
            )}
          </button>
          <button
            type="button"
            onClick={handleDismiss}
            className="h-11 px-4 rounded-2xl bg-white/80 hover:bg-slate-100 border border-slate-200/80 text-slate-600 text-xs font-bold shrink-0 cursor-pointer"
          >
            Nanti Saja
          </button>
        </div>
      ) : mode === 'ios' ? (
        <div className="relative space-y-2.5">
          <div className="rounded-2xl liquid-glass-input p-3 space-y-2 text-xs text-slate-700">
            <div className="flex items-center gap-2.5">
              <span className="w-6 h-6 rounded-lg bg-blue-50 text-[#1C6EF2] flex items-center justify-center shrink-0">
                <Share className="w-3.5 h-3.5" />
              </span>
              <p className="font-semibold leading-snug">
                1. Tekan ikon <strong>Bagikan (Share)</strong> di bilah bawah Safari.
              </p>
            </div>
            <div className="flex items-center gap-2.5">
              <span className="w-6 h-6 rounded-lg bg-blue-50 text-[#1C6EF2] flex items-center justify-center shrink-0">
                <PlusSquare className="w-3.5 h-3.5" />
              </span>
              <p className="font-semibold leading-snug">
                2. Pilih <strong>Tambahkan ke Layar Utama</strong> lalu tekan <strong>Tambah</strong>.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleDismiss}
            className="w-full btn-primary-blue h-11 rounded-2xl text-white text-xs sm:text-sm font-extrabold cursor-pointer"
          >
            Mengerti, Siap Pasang
          </button>
        </div>
      ) : (
        <div className="relative space-y-2.5">
          <div className="rounded-2xl liquid-glass-input p-3 text-xs font-semibold text-slate-700 leading-relaxed">
            Buka menu browser (<strong>⋮</strong>) atau ikon <strong>Install</strong> di ujung kanan address bar, lalu pilih <strong>Install Aplikasi / Tambahkan ke Layar Utama</strong>.
          </div>
          <button
            type="button"
            onClick={handleDismiss}
            className="w-full btn-primary-blue h-11 rounded-2xl text-white text-xs sm:text-sm font-extrabold cursor-pointer"
          >
            Mengerti
          </button>
        </div>
      )}
    </div>
  );

  return (
    <AnimatePresence>
      {visible &&
        (manualModal ? (
          <motion.div
            key="pwa-modal-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={handleDismiss}
            className="fixed inset-0 z-50 liquid-glass-backdrop flex items-end sm:items-center justify-center p-3.5 sm:p-4"
          >
            <motion.div
              initial={{ opacity: 0, y: 24, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 16, scale: 0.96 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="w-full max-w-[400px]"
            >
              {cardBody}
            </motion.div>
          </motion.div>
        ) : (
          <motion.div
            key="pwa-floating-card"
            initial={{ opacity: 0, y: 28, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.96 }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            className="fixed z-40 bottom-[88px] inset-x-3.5 md:bottom-6 md:right-6 md:left-auto md:w-[392px]"
          >
            {cardBody}
          </motion.div>
        ))}
    </AnimatePresence>
  );
}
