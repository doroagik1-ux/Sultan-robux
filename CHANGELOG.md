# Changelog

All notable changes to Sultan Store (`sultanrobux.my.id`) are documented here.
Format follows Semantic Versioning.

## [2.0.0] - 2026-12-25

### Added
- Automatic payments via `doit.id` (QRIS and Virtual Account Mandiri/BNI/BRI/BSI) with HMAC webhook verification (`PayBridge-Signature`), idempotent settlement RPC, and proof-upload anti-bypass guard.
- Portable local Stocker worker (`scripts/stocker-worker/`) with zero external npm dependencies for Termux Android, PC, or VM, executing 0% fee web transfers from a local IP.
- Two `.ROBLOSECURITY` cookie modes: local `.env` on the worker host or write-only AES-256-GCM vault (`stocker_credentials`) in `/admin`.
- Anti-double-send transfer queue (`0011_stocker_termux_worker.sql`) using `FOR UPDATE SKIP LOCKED`, `process_attempted` lock, `waiting_verification` escalation, and admin confirm/abandon/retry controls.
- Operator runbook in `PANDUAN.md` and live production E2E verification script (`scripts/e2e-verify.mjs`).

### Changed
- Cleaned storefront, payment views, legal pages, notifications, and API errors to remove vendor/internal jargon (`doit.id`, `Stocker`) from buyer-facing surfaces and strip Stocker fields for non-admin users in `/api/store/bootstrap` and `/api/orders/track`.
- Reorganized `components/` (`admin`, `auth`, `checkout`, `layout`, `orders`, `storefront`, `shared`) and `lib/` (`auth`, `doit`, `firebase`, `qris`, `stocker`, `store`, `supabase`) into domain folders.
- Removed unused Gamepass/places requests from `/api/roblox/lookup` to speed up account verification.
- Added `npm run typecheck` (`tsc --noEmit`) and `npm run verify` (`typecheck` + `lint` + 36 unit tests).

### Removed
- Legacy Roblox Experience map bridge (`lib/stocker-bridge-luau.ts`, `/api/stocker/bridge/*`).
- Unused files, dead routes, and unused dependencies: `.eslintrc.json`, `lib/utils.ts`, `/api/roblox/gamepass`, `/api/support`, duplicate `app/favicon.ico`, `autoprefixer`, `class-variance-authority`, `clsx`, `tailwind-merge`, `@tailwindcss/typography`, and `@types/pg`.

## [1.1.1] - 2026-12-14

### Fixed & Improved
- Fixed toast layout width and transition stacking (`AnimatePresence mode="wait"`).
- Isolated admin accounts to `/admin` so admin sessions do not mix with customer navigation.
- Added `public/og-preview.jpg` (1200x630) and OpenGraph/Twitter Card metadata.

## [1.1.0] - 2026-12-14

### Added
- Multi-resolution `favicon.ico`, Apple touch icon, and PWA/TWA adaptive icons.
- Unified PWA + FCM Service Worker (`public/firebase-messaging-sw.js`) with `/offline` fallback, Web App Manifest, and `/.well-known/assetlinks.json`.
- Custom PWA install prompt (`components/layout/PwaInstallPrompt.tsx`) with Android, desktop, and iOS Safari instructions.

## [1.0.0] - 2026-12-14

### Added
- Initial storefront with Robux catalog, custom calculator (50-20.000 R$), real-time Roblox lookup, public order tracking (`/lacak`), and WhatsApp CS modal.
- Dynamic EMVCo QRIS generator/decoder (TLV + CRC-16/CCITT-FALSE) and manual payment management.
- First-party Google OAuth, Supabase Auth with `app_metadata.role` RBAC, and `scripts/create-admin.mjs`.
- Firebase Cloud Messaging push notifications for admins and customers.
- Admin panel with overview KPIs, orders, catalog, promos, and payment settings.

### Security
- `0006_security_hardening_rls.sql`: revoked direct PostgREST writes for `anon`/`authenticated` and hardened RLS policies.
- Server-side binary magic-bytes validation for proof uploads, HMAC-signed guest order cookie, cryptographic WIB order IDs, OAuth redirect sanitization, and HTTP security headers.
