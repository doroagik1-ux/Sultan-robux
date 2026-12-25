# Sultan Store

Aplikasi top up Robux produksi di `sultanrobux.my.id`. Dibangun dengan Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS v4, Supabase (PostgreSQL + RLS + Storage), Firebase Cloud Messaging, payment gateway `doit.id`, dan local worker Node.js untuk transfer Robux 0% fee dari Termux, PC, atau VM.

Panduan menjalankan worker di Termux Android dan mengelola cookie `.ROBLOSECURITY` ada di [PANDUAN.md](PANDUAN.md).

## Ringkasan Fitur

- **Storefront**: katalog paket Robux, kalkulator nominal custom (50 sampai 20.000 Robux), verifikasi akun Roblox real-time, pelacakan pesanan publik (`/lacak`), dan halaman legal (`/cara-order`, `/syarat-ketentuan`, `/kebijakan-privasi`, `/kebijakan-refund`).
- **Pembayaran**: QRIS dan Virtual Account otomatis (`doit.id`) dengan webhook HMAC, serta cadangan QRIS dinamis EMVCo dan transfer bank/e-wallet manual.
- **Panel Admin (`/admin`)**: kelola pesanan, akun Stocker, katalog, promo, metode pembayaran, dan notifikasi FCM.
- **Local Stocker Worker (`scripts/stocker-worker/`)**: daemon Node.js tanpa dependensi npm eksternal untuk mengeksekusi transfer web Roblox 0% fee dari IP lokal. Mendukung dua mode cookie: `.env` lokal di perangkat worker, atau form write-only terenkripsi AES-256-GCM di `/admin`.
- **Anti kirim ganda**: antrean `stocker_transfer_jobs` dengan klaim atomik `FOR UPDATE SKIP LOCKED`, flag `process_attempted`, dan eskalasi otomatis ke `waiting_verification` jika hasil transfer tidak pasti.

## Struktur Direktori

```text
app/                 Next.js App Router (pages & API routes)
components/
  admin/             Panel Admin, manajemen pembayaran, Stocker, dan bridge worker
  auth/              Login, registrasi, dan akun pelanggan
  checkout/          Checkout, layar bayar otomatis, upload bukti, dan QRIS dinamis
  layout/            App shell, navigasi, footer, legal shell, modal, dan prompt PWA
  orders/            Daftar pesanan, detail pesanan, dan pelacakan publik
  storefront/        Beranda, katalog, dan detail produk
  shared/            Kontrol UI, verifikator Roblox, ikon Robux, dan kartu FCM
lib/
  auth/              Auth context, validasi, dan sanitasi origin OAuth
  doit/              Client doit.id, preset kanal, settlement, dan test
  firebase/          Firebase client, Admin SDK, dan helper push FCM
  qris/              Generator/parser EMVCo QRIS, image decoder, dan test
  stocker/           Alert stok, auth bridge, crypto AES-256-GCM, helper worker, dan test
  store/             Store context, business logic, seed data, cache, catalog, dan test
  supabase/          Client/Server/Admin Supabase dan row mappers
scripts/
  stocker-worker/    Worker lokal Termux/PC/VM (ESM, tanpa dep npm)
supabase/migrations/ 11 migrasi PostgreSQL idempoten (0001..0011)
```

## Setup Lokal

1. Install dependensi dan salin konfigurasi environment:
   ```bash
   npm install
   cp .env.example .env.local
   ```
2. Isi variabel di `.env.local` (Supabase, `doit.id`, `STOCKER_COOKIE_ENCRYPTION_KEY`, Google OAuth, dan Firebase).
3. Jalankan migrasi database dan verifikasi bucket Storage:
   ```bash
   node scripts/supabase-setup.mjs
   ```
4. Buat atau promosikan akun admin (tidak ada akun admin bawaan di kode):
   ```bash
   node scripts/create-admin.mjs
   # atau promosikan akun yang sudah login:
   node scripts/create-admin.mjs --promote emailkamu@gmail.com
   ```
5. Jalankan server lokal:
   ```bash
   npm run dev
   ```

## Perintah Penting

```bash
npm run dev                  # dev server di port 3000
npm run typecheck            # tsc --noEmit
npm run lint                 # eslint .
npm test                     # 36 unit test (node --test)
npm run verify               # typecheck + lint + test
npm run build                # production build
node scripts/e2e-verify.mjs  # 15 E2E check ke produksi (auto-cleanup)
```

## Referensi API Utama

| Method | Endpoint | Akses | Kegunaan |
| --- | --- | --- | --- |
| `GET` | `/api/store/bootstrap` | Publik / Auth | Muat katalog, promo aktif, kanal bayar, profil, notifikasi, dan order |
| `POST` | `/api/orders` | Publik / Auth | Buat order baru, cek akun Roblox di server, buat instruksi QRIS/VA |
| `GET` / `POST` | `/api/orders/[id]/payment-status` | Owner / Admin | Sinkron status bayar atau buat ulang pembayaran kedaluwarsa |
| `POST` | `/api/orders/[id]/proof` | Owner / Admin | Unggah bukti transfer manual (cek magic bytes + private Storage) |
| `PATCH` / `DELETE` | `/api/orders/[id]` | Admin | Ubah status order atau hapus order beserta file bukti |
| `GET` | `/api/orders/track?q=...` | Publik | Lacak order (exact ID atau exact username Roblox, min. 4 karakter) |
| `POST` | `/api/webhooks/doit` | Webhook HMAC | Settlement otomatis `doit.id` dan auto-assign Stocker online |
| `POST` | `/api/stocker/worker/{sync,claim,report}` | Bridge Key | Heartbeat worker, klaim antrean, dan laporan hasil transfer |
| `GET` / `POST` / `PATCH` / `DELETE` | `/api/admin/stockers/*` | Admin | Kelola akun Stocker, stok, cookie vault, dispatch, dan job antrean |
| `GET` / `POST` / `PATCH` / `DELETE` | `/api/admin/stocker-bridge/*` | Admin | Kelola Bridge Key dan cek status worker |
| `POST` / `PATCH` / `DELETE` | `/api/admin/{products,promos,payment-methods}/*` | Admin | CRUD katalog, promo, dan metode pembayaran |
| `GET` | `/api/roblox/lookup` | Publik | Lookup profil dan avatar Roblox dengan cache 5 menit |
| `GET` | `/api/auth/google`, `/auth/callback` | Publik | First-party Google OAuth 2.0 |
| `PATCH` | `/api/profile`, `/api/notifications` | Auth | Update profil/akun Roblox dan status baca notifikasi |
| `GET` / `POST` / `DELETE` | `/api/fcm/register`, `/api/fcm/test` | Auth | Kelola token perangkat FCM dan uji notifikasi |

## Migrasi Database

File migrasi berada di `supabase/migrations/`:

1. `0001_sultan_store_schema.sql`: tabel inti (`profiles`, `products`, `promos`, `orders`, `notifications`), bucket `payment-proofs`, helper `private.is_admin()`.
2. `0002_payment_methods.sql`: tabel `payment_methods`.
3. `0003_delivery_transfer.sql`: dukungan metode kirim `transfer`.
4. `0004_google_oauth_profile_trigger.sql`: sinkronisasi profil dari Google OAuth.
5. `0005_fcm_tokens.sql`: tabel `fcm_tokens`.
6. `0006_security_hardening_rls.sql`: lockdown direct write PostgREST dan penguatan RLS.
7. `0007_stocker_accounts.sql`: tabel `stocker_accounts`, `stocker_ledger`, dan RPC pengurangan stok atomik.
8. `0008_doit_payment_gateway.sql`: kolom gateway `doit.id`, `payment_webhook_events`, dan RPC settlement.
9. `0009_stocker_auto_assign_and_experience_api.sql`: auto-assign berbasis limit WIB, `stocker_bridge_keys`, dan receipt transfer.
10. `0010_stocker_live_heartbeat_and_alerts.sql`: prioritas Stocker online dan threshold peringatan stok menipis.
11. `0011_stocker_termux_worker.sql`: `stocker_credentials` (vault AES-256-GCM) dan `stocker_transfer_jobs`.

Detail keamanan dan prosedur pelaporan celah ada di [SECURITY.md](SECURITY.md). Lisensi proyek menggunakan MIT ([LICENSE](LICENSE)).
