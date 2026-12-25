# Security Policy

Dokumen ini menjelaskan versi yang didukung, kontrol keamanan yang diterapkan di `sultanrobux.my.id`, dan cara melaporkan kerentanan.

## Supported Versions

| Version | Supported | Notes |
| --- | --- | --- |
| `2.0.x` | Yes | Active production branch (`main`) |
| `< 2.0.0` | No | Legacy releases |

## Security Controls

### Edge & HTTP Headers
- Domain produksi dilindungi Cloudflare WAF (blokir path eksploitasi seperti `/.env`, `/.git`, `*.php`, blokir `x-middleware-subrequest`, blokir scanner UA, rate limit API, dan Always Use HTTPS).
- `next.config.ts` menerapkan `Content-Security-Policy`, `Strict-Transport-Security`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, dan `poweredByHeader: false`.

### Auth, RBAC & OAuth
- Sesi diverifikasi lewat local ES256 JWKS (`getClaims()`) dan role admin hanya dibaca dari `auth.users.app_metadata.role === 'admin'`.
- First-party Google OAuth (`/api/auth/google` -> `/auth/callback`) memvalidasi allowlist `Host`/`Origin`, menyaring parameter `next` agar tidak terjadi open redirect, dan memverifikasi cookie `HttpOnly` bertanda tangan HMAC-SHA256 (`state` + SHA-256 `nonce`) dengan `crypto.timingSafeEqual`.

### Pembayaran & Integritas Pesanan
- ID pesanan dibangkitkan menggunakan `crypto.randomBytes` (6 karakter alfanumerik tanpa huruf ambigu, zona waktu WIB) dengan retry jika terjadi kolisi.
- Webhook `doit.id` (`/api/webhooks/doit`) memverifikasi header `PayBridge-Signature` dengan `crypto.timingSafeEqual`, jendela replay +-10 menit, deduplikasi `payment_webhook_events`, dan RPC atomik `mark_order_gateway_paid`.
- Pesanan pembayaran otomatis menolak endpoint `/api/orders/[id]/proof` (HTTP 400).
- Upload bukti transfer manual wajib berupa foto asli yang lolos pemeriksaan magic bytes biner (`JPEG`, `PNG`, `WebP`), dicegah regresi status, disimpan di private bucket `payment-proofs`, dan dilindungi cookie guest bertanda tangan HMAC (`sultan_guest_orders`).
- Endpoint `/api/orders/track` (min. 4 karakter, exact match) dan `/api/store/bootstrap` (non-admin) menyaring metadata internal Stocker, URL bukti privat, dan kredensial gateway.

### Local Stocker Worker & Cookie Vault
- Sesi `.ROBLOSECURITY` yang disimpan lewat `/admin` dienkripsi menggunakan AES-256-GCM dengan kunci server-only `STOCKER_COOKIE_ENCRYPTION_KEY` di tabel `stocker_credentials` (write-only, tidak pernah dikirim balik ke browser). Mode `.env` lokal juga tersedia jika tidak ingin menyimpan cookie di server.
- Bridge API Key (`sltn_rbx_...`) hanya tampil sekali saat dibuat dan disimpan sebagai hash SHA-256 di `stocker_bridge_keys`.
- Klaim antrean memakai `FOR UPDATE SKIP LOCKED`, menandai `process_attempted = true` sebelum memindahkan Robux, dan mengeskalasi status ambigu (`403 Challenge`, timeout, 5xx) ke `waiting_verification` tanpa auto-retry.

### Database RLS (13 Public Tables)
- Seluruh 13 tabel publik mengaktifkan Row Level Security (`profiles`, `products`, `promos`, `orders`, `notifications`, `payment_methods`, `fcm_tokens`, `stocker_accounts`, `stocker_ledger`, `payment_webhook_events`, `stocker_bridge_keys`, `stocker_credentials`, `stocker_transfer_jobs`).
- Hak `INSERT`, `UPDATE`, dan `DELETE` langsung melalui PostgREST untuk `anon` dan `authenticated` dicabut penuh sehingga seluruh mutasi melewati validasi API server.
- Tabel operasional sensitif menolak pembacaan langsung `anon` (`42501`).
- Tidak ada akun admin default di source code; pembuatan atau promosi admin dilakukan secara lokal lewat `scripts/create-admin.mjs`.

## Reporting a Vulnerability

Jika menemukan celah keamanan, laporkan secara privat (jangan buat public issue) melalui:
1. GitHub Security Advisories di repository ini.
2. WhatsApp pengelola: `https://wa.me/6289524178120` dengan subjek `[SECURITY REPORT]`.

Sertakan ringkasan celah, dampak, langkah reproduksi, serta file atau endpoint terkait. Konfirmasi awal ditargetkan dalam 24-48 jam.
