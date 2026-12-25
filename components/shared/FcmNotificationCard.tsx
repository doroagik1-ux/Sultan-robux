'use client';

import React, { useEffect, useState } from 'react';
import {
  BellOff,
  BellRing,
  CheckCircle2,
  Loader2,
  Send,
  Smartphone,
} from 'lucide-react';
import { useAuth } from '@/lib/auth/context';
import { useStore } from '@/lib/store/context';
import {
  getNotificationPermissionState,
  getSavedLocalFcmToken,
  isFcmConfigured,
  registerDeviceForFcm,
  unregisterDeviceForFcm,
} from '@/lib/firebase/client';

interface FcmNotificationCardProps {
  variant: 'admin' | 'customer';
}

export function FcmNotificationCard({ variant }: FcmNotificationCardProps) {
  const { isAuthenticated } = useAuth();
  const { profile, showToast } = useStore();

  const [permission, setPermission] = useState<
    NotificationPermission | 'unsupported'
  >('default');
  const [localToken, setLocalToken] = useState<string | null>(null);
  const [deviceCount, setDeviceCount] = useState<number>(0);
  const [busy, setBusy] = useState(false);
  const [testing, setTesting] = useState(false);

  const configured = isFcmConfigured();

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      setPermission(getNotificationPermissionState());
      setLocalToken(getSavedLocalFcmToken());
    });

    if (isAuthenticated && configured) {
      fetch('/api/fcm/register', { cache: 'no-store' })
        .then((r) => r.json())
        .then((d: { ok?: boolean; count?: number; adminCount?: number }) => {
          if (!active || !d.ok) return;
          setDeviceCount(
            variant === 'admin' ? (d.adminCount ?? 0) : (d.count ?? 0)
          );
        })
        .catch(() => {});
    }

    return () => {
      active = false;
    };
  }, [configured, isAuthenticated, variant]);

  const isActive = permission === 'granted' && Boolean(localToken);

  const handleEnable = async () => {
    if (busy) return;
    setBusy(true);
    const res = await registerDeviceForFcm({
      orderAlerts: profile.notificationsEnabled,
      promoAlerts: profile.promoAlertsEnabled,
    });
    setBusy(false);

    setPermission(getNotificationPermissionState());

    if (!res.ok || !res.token) {
      showToast(res.error ?? 'Gagal mengaktifkan notifikasi HP.', 'error');
      return;
    }

    setLocalToken(res.token);
    setDeviceCount((prev) => Math.max(1, prev));
    showToast(
      variant === 'admin'
        ? 'Notifikasi Admin aktif. Pesanan masuk, pelunasan, dan peringatan Stocker akan langsung dikirim ke perangkat ini.'
        : 'Notifikasi aktif. Kamu akan menerima pembaruan status pesanan langsung di perangkat ini.',
      'success'
    );
  };

  const handleDisable = async () => {
    if (busy) return;
    setBusy(true);
    await unregisterDeviceForFcm();
    setBusy(false);
    setLocalToken(null);
    setDeviceCount((prev) => Math.max(0, prev - 1));
    showToast('Notifikasi layar HP untuk perangkat ini dimatikan.', 'info');
  };

  const handleSendTest = async () => {
    if (testing) return;
    setTesting(true);
    try {
      const res = await fetch('/api/fcm/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: localToken ?? undefined }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        sent?: number;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        showToast(data.error ?? 'Gagal mengirim tes notifikasi.', 'error');
      } else {
        showToast('Tes notifikasi terkirim ke perangkat ini!', 'success');
      }
    } catch {
      showToast('Koneksi terputus saat mengirim tes notifikasi.', 'error');
    } finally {
      setTesting(false);
    }
  };

  if (!configured) return null;

  return (
    <section
      data-testid={`fcm-card-${variant}`}
      className={
        variant === 'admin'
          ? 'glass-card rounded-[26px] p-5 space-y-3.5'
          : 'glass-card rounded-[24px] p-4 sm:p-5 space-y-3.5'
      }
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <div
            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
              isActive
                ? 'bg-emerald-50 text-emerald-600'
                : 'bg-blue-50 text-[#1C6EF2]'
            }`}
          >
            {isActive ? (
              <BellRing className="w-4 h-4" strokeWidth={2} />
            ) : (
              <Smartphone className="w-4 h-4" strokeWidth={2} />
            )}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <h3 className="text-sm font-extrabold text-slate-900 leading-tight">
                {variant === 'admin'
                  ? 'Notifikasi Perangkat Admin'
                  : 'Notifikasi Perangkat'}
              </h3>
              {isActive && (
                <span className="inline-flex items-center gap-1 text-[10px] font-extrabold bg-emerald-50 text-emerald-700 border border-emerald-200/80 px-2 py-0.5 rounded-full">
                  <CheckCircle2 className="w-3 h-3" />
                  <span>Aktif</span>
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">
              {variant === 'admin'
                ? 'Terima notifikasi instan untuk pesanan masuk, pembayaran lunas, bukti transfer, dan peringatan Stocker meski browser ditutup.'
                : 'Terima pembaruan status pesanan dan konfirmasi pengiriman Robux langsung di perangkat meski web ditutup.'}
            </p>
          </div>
        </div>
      </div>

      {permission === 'denied' && (
        <p className="text-[11px] font-semibold text-rose-600 bg-rose-50 border border-rose-200/80 rounded-xl px-3 py-2">
          Izin notifikasi sedang diblokir browser. Buka ikon gembok/pengaturan situs di address bar lalu ubah Notifikasi ke Izinkan.
        </p>
      )}

      {permission === 'unsupported' && (
        <p className="text-[11px] font-semibold text-amber-700 bg-amber-50 border border-amber-200/80 rounded-xl px-3 py-2">
          Di iPhone/iPad, klik tombol Bagikan lalu pilih Tambahkan ke Layar Utama (Add to Home Screen) untuk mengaktifkan notifikasi layar.
        </p>
      )}

      {isActive ? (
        <div className="space-y-2.5">
          {variant === 'admin' && deviceCount > 0 && (
            <p className="text-[11px] font-bold text-emerald-700 bg-emerald-50/80 border border-emerald-200/60 rounded-xl px-3 py-2">
              {deviceCount} perangkat admin terdaftar menerima notifikasi operasional.
            </p>
          )}
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={testing}
              data-testid={`fcm-test-btn-${variant}`}
              onClick={() => void handleSendTest()}
              className="flex-1 btn-primary-blue h-10 px-3.5 rounded-xl text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 disabled:opacity-60 cursor-pointer"
            >
              {testing ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Send className="w-3.5 h-3.5" />
              )}
              <span>{testing ? 'Mengirim...' : 'Tes Notifikasi'}</span>
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleDisable()}
              aria-label="Matikan notifikasi HP perangkat ini"
              className="h-10 px-3 rounded-xl bg-slate-100 hover:bg-rose-50 text-slate-600 hover:text-rose-600 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              <BellOff className="w-3.5 h-3.5" />
              <span>Matikan</span>
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          disabled={busy || permission === 'unsupported'}
          data-testid={`fcm-enable-btn-${variant}`}
          onClick={() => void handleEnable()}
          className="w-full btn-primary-blue h-11 px-4 rounded-xl text-white text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
        >
          {busy ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Mengaktifkan...</span>
            </>
          ) : (
            <>
              <BellRing className="w-4 h-4" />
              <span>Aktifkan Notifikasi</span>
            </>
          )}
        </button>
      )}
    </section>
  );
}
