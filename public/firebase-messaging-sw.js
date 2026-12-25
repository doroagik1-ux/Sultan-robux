importScripts('https://www.gstatic.com/firebasejs/11.6.1/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/11.6.1/firebase-messaging-compat.js');

const PWA_CACHE_NAME = 'sultan-store-pwa-v2';
const PRECACHE_URLS = [
  '/offline',
  '/manifest.json',
  '/favicon.ico',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/sultan-store-logo.png',
];

firebase.initializeApp({
  apiKey: 'AIzaSyCxtqb1U1Dwv118pk3daMn3xjSywwm68uI',
  authDomain: 'sultan-store-75f2a.firebaseapp.com',
  projectId: 'sultan-store-75f2a',
  storageBucket: 'sultan-store-75f2a.firebasestorage.app',
  messagingSenderId: '1029872118247',
  appId: '1:1029872118247:web:c85d524a541339fa1b3542',
});

const messaging = firebase.messaging();

function sanitizeSwPath(raw) {
  if (typeof raw !== 'string') return '/admin';
  const trimmed = raw.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.includes('\\')) {
    return '/admin';
  }
  return trimmed;
}

// PWA cache & offline fallback
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(PWA_CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .catch(() => {})
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith('sultan-store-pwa-') && key !== PWA_CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  // Strictly bypass cross-origin, API routes, and auth callbacks so data & cookies stay live
  if (
    url.origin !== self.location.origin ||
    url.pathname.startsWith('/api/') ||
    url.pathname.startsWith('/auth/') ||
    url.pathname.startsWith('/.well-known/')
  ) {
    return;
  }

  // Navigation requests: network-first, graceful /offline page when disconnected
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req).catch(async () => {
        const cachedOffline = await caches.match('/offline');
        if (cachedOffline) return cachedOffline;
        return new Response('Koneksi terputus. Silakan periksa internet kamu.', {
          status: 503,
          headers: { 'Content-Type': 'text/plain; charset=utf-8' },
        });
      })
    );
    return;
  }

  // Static app icons & immutable Next.js static bundles: stale-while-revalidate
  if (
    url.pathname.startsWith('/icons/') ||
    url.pathname.startsWith('/_next/static/') ||
    url.pathname === '/sultan-store-logo.png' ||
    url.pathname === '/favicon.ico'
  ) {
    event.respondWith(
      caches.open(PWA_CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(req);
        const networkPromise = fetch(req)
          .then((res) => {
            if (res && res.status === 200) {
              cache.put(req, res.clone()).catch(() => {});
            }
            return res;
          })
          .catch(() => cached);
        return cached || networkPromise;
      })
    );
  }
});

// FCM background push notifications
messaging.onBackgroundMessage((payload) => {
  if (payload?.notification) {
    return;
  }

  const title = payload?.data?.title || 'Notifikasi Sultan Store';
  const body =
    payload?.data?.body || 'Buka Panel Admin untuk melihat detail pesanan.';
  const url = sanitizeSwPath(payload?.data?.url);
  const tag = payload?.data?.tag || 'sultan-store';
  const requireInteraction = payload?.data?.requireInteraction === '1';

  self.registration.showNotification(title, {
    body,
    icon: '/icons/icon-192.png',
    badge: '/icons/icon-192.png',
    tag,
    renotify: true,
    requireInteraction,
    data: { url },
  });
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetPath = sanitizeSwPath(
    event.notification?.data?.url ||
      event.notification?.data?.FCM_MSG?.data?.url ||
      '/admin'
  );

  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((clientList) => {
        const targetUrl = new URL(targetPath, self.location.origin).href;
        for (const client of clientList) {
          if ('focus' in client) {
            client.focus();
            if ('navigate' in client && client.url !== targetUrl) {
              return client.navigate(targetUrl);
            }
            return client;
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(targetUrl);
        }
        return undefined;
      })
  );
});
