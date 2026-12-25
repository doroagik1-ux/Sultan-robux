'use client';

import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import {
  deleteToken,
  getMessaging,
  getToken,
  isSupported,
  onMessage,
  type Messaging,
} from 'firebase/messaging';

const LOCAL_FCM_TOKEN_KEY = 'sultan_store_fcm_token_v1';

export interface ForegroundFcmMessage {
  title: string;
  body: string;
  url?: string;
  orderId?: string;
  eventType?: string;
}

function getFirebaseClientConfig() {
  const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY?.trim();
  const authDomain = process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN?.trim();
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim();
  const storageBucket = process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET?.trim();
  const messagingSenderId =
    process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID?.trim();
  const appId = process.env.NEXT_PUBLIC_FIREBASE_APP_ID?.trim();
  const vapidKey = process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY?.trim();

  if (!apiKey || !projectId || !messagingSenderId || !appId || !vapidKey) {
    return null;
  }

  return {
    config: {
      apiKey,
      authDomain: authDomain || `${projectId}.firebaseapp.com`,
      projectId,
      storageBucket: storageBucket || `${projectId}.firebasestorage.app`,
      messagingSenderId,
      appId,
    },
    vapidKey,
  };
}

let cachedClientApp: FirebaseApp | null = null;

function ensureFirebaseClientApp(): {
  app: FirebaseApp;
  vapidKey: string;
} | null {
  const cfg = getFirebaseClientConfig();
  if (!cfg) return null;
  if (!cachedClientApp) {
    cachedClientApp =
      getApps().length > 0 ? getApp() : initializeApp(cfg.config);
  }
  return { app: cachedClientApp, vapidKey: cfg.vapidKey };
}

export function isFcmConfigured(): boolean {
  return Boolean(getFirebaseClientConfig());
}

export function getNotificationPermissionState():
  | NotificationPermission
  | 'unsupported' {
  if (
    typeof window === 'undefined' ||
    !('Notification' in window) ||
    !('serviceWorker' in navigator)
  ) {
    return 'unsupported';
  }
  return Notification.permission;
}

export function getSavedLocalFcmToken(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(LOCAL_FCM_TOKEN_KEY);
  } catch {
    return null;
  }
}

function detectDeviceLabel(): string {
  if (typeof navigator === 'undefined') return 'Browser';
  const ua = navigator.userAgent;
  if (/Android/i.test(ua)) return 'Android HP';
  if (/iPhone|iPad/i.test(ua)) return 'iPhone / iOS';
  if (/Windows/i.test(ua)) return 'PC Windows';
  if (/Macintosh/i.test(ua)) return 'Mac';
  return 'Browser';
}

export async function registerDeviceForFcm(options?: {
  orderAlerts?: boolean;
  promoAlerts?: boolean;
}): Promise<{ ok: boolean; token?: string; error?: string }> {
  if (typeof window === 'undefined') {
    return { ok: false, error: 'Hanya tersedia di browser.' };
  }

  if (!('Notification' in window) || !('serviceWorker' in navigator)) {
    return {
      ok: false,
      error:
        'Browser ini belum mendukung notifikasi push. Di iPhone, tambahkan dulu ke Layar Utama (Add to Home Screen).',
    };
  }

  const supported = await isSupported().catch(() => false);
  if (!supported) {
    return {
      ok: false,
      error:
        'Notifikasi push butuh HTTPS (sultanrobux.my.id) atau browser Chrome/Edge/Safari PWA.',
    };
  }

  const init = ensureFirebaseClientApp();
  if (!init) {
    return { ok: false, error: 'Konfigurasi notifikasi push belum lengkap.' };
  }

  try {
    let permission = Notification.permission;
    if (permission === 'default') {
      permission = await Notification.requestPermission();
    }

    if (permission !== 'granted') {
      return {
        ok: false,
        error:
          'Izin notifikasi ditolak di browser. Aktifkan izin notifikasi di pengaturan situs browser kamu.',
      };
    }

    const registration = await navigator.serviceWorker.register(
      '/firebase-messaging-sw.js',
      { scope: '/' }
    );
    await navigator.serviceWorker.ready;

    const messaging = getMessaging(init.app);
    const token = await getToken(messaging, {
      vapidKey: init.vapidKey,
      serviceWorkerRegistration: registration,
    });

    if (!token) {
      return {
        ok: false,
        error: 'Gagal mendapatkan token notifikasi perangkat.',
      };
    }

    const res = await fetch('/api/fcm/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        token,
        deviceLabel: detectDeviceLabel(),
        orderAlerts: options?.orderAlerts ?? true,
        promoAlerts: options?.promoAlerts ?? true,
      }),
    });

    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      error?: string;
    };

    if (!res.ok || !data.ok) {
      return {
        ok: false,
        error: data.error ?? 'Gagal mendaftarkan perangkat ke server.',
      };
    }

    try {
      window.localStorage.setItem(LOCAL_FCM_TOKEN_KEY, token);
    } catch {
      // Ignore storage error
    }

    return { ok: true, token };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : 'Gagal mengaktifkan notifikasi push.',
    };
  }
}

export async function unregisterDeviceForFcm(): Promise<boolean> {
  const token = getSavedLocalFcmToken();
  try {
    await fetch('/api/fcm/register', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: token ?? undefined }),
    });
  } catch {
    // Ignore network failure on unregister
  }

  try {
    const init = ensureFirebaseClientApp();
    if (init && (await isSupported().catch(() => false))) {
      const messaging = getMessaging(init.app);
      await deleteToken(messaging).catch(() => {});
    }
    window.localStorage.removeItem(LOCAL_FCM_TOKEN_KEY);
  } catch {
    // Ignore cleanup errors
  }

  return true;
}

export async function subscribeForegroundFcm(
  handler: (msg: ForegroundFcmMessage) => void
): Promise<() => void> {
  if (typeof window === 'undefined') return () => {};
  const supported = await isSupported().catch(() => false);
  if (!supported) return () => {};

  const init = ensureFirebaseClientApp();
  if (!init) return () => {};

  let messaging: Messaging;
  try {
    messaging = getMessaging(init.app);
  } catch {
    return () => {};
  }

  return onMessage(messaging, (payload) => {
    const title =
      payload.notification?.title ||
      payload.data?.title ||
      'Notifikasi Sultan Store';
    const body = payload.notification?.body || payload.data?.body || '';
    handler({
      title,
      body,
      url: payload.data?.url,
      orderId: payload.data?.orderId,
      eventType: payload.data?.eventType,
    });
  });
}
