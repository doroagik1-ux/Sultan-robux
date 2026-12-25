/**
 * Client-safe helpers for the local Stocker worker (Termux / PC / VM).
 * Web transfers run with 0% fee (net = sent).
 */

export type TransferOutcome =
  | 'COMPLETED'
  | 'WAITING_VERIFICATION'
  | 'FAILED'
  | 'RETRYABLE';

export interface RobloxApiErrorShape {
  status: number;
  message: string;
  retryable?: boolean;
  body?: unknown;
}

export const UNCERTAIN_TRANSFER_MESSAGE =
  'Status transfer belum pasti: Roblox tidak memberi jawaban jelas. Cek My Transactions sebelum mengonfirmasi atau membatalkan.';

/**
 * Classifies non-process Roblox API errors (lookup, transfer-limit, initiate-transfer).
 */
export function classifyRobloxTransferFailure(
  exc: RobloxApiErrorShape
): { outcome: TransferOutcome; message: string; cookieExpired?: boolean } {
  const msg = String(exc.message ?? '').trim();
  const body =
    exc.body && typeof exc.body === 'object'
      ? (exc.body as Record<string, unknown>)
      : {};
  const bodyMsg = String(body.errorMessage ?? body.message ?? '').trim();
  const textLow = `${msg} ${bodyMsg}`.toLowerCase();

  if (exc.status === 401) {
    return {
      outcome: 'FAILED',
      message: 'Cookie .ROBLOSECURITY tidak valid atau sudah kedaluwarsa.',
      cookieExpired: true,
    };
  }
  if (exc.status === 429) {
    return {
      outcome: 'RETRYABLE',
      message: 'Roblox membatasi permintaan (HTTP 429).',
    };
  }
  if (exc.status >= 500) {
    const detail = bodyMsg || msg;
    return {
      outcome: 'RETRYABLE',
      message: detail
        ? `${detail} (HTTP ${exc.status})`
        : `Roblox sedang gangguan (HTTP ${exc.status}).`,
    };
  }
  if (exc.retryable) {
    return {
      outcome: 'RETRYABLE',
      message: bodyMsg || msg || `Roblox HTTP ${exc.status}`,
    };
  }
  if (
    textLow.includes('minimum transfer amount') ||
    textLow.includes('below the minimum')
  ) {
    const minimum = body.minimumTransferAmount;
    return {
      outcome: 'FAILED',
      message: minimum
        ? `Nominal minimal ${minimum} Robux.`
        : bodyMsg || msg || 'Nominal di bawah batas minimal Roblox.',
    };
  }
  if (
    textLow.includes('maximum transfer amount') ||
    (textLow.includes('exceeds') && textLow.includes('maximum'))
  ) {
    return {
      outcome: 'FAILED',
      message: bodyMsg || msg || 'Nominal melebihi batas maksimal transfer.',
    };
  }
  if (
    ['insufficient', 'not enough', 'insufficient_funds', 'balance'].some((k) =>
      textLow.includes(k)
    )
  ) {
    return { outcome: 'FAILED', message: 'Saldo Robux pengirim kurang.' };
  }
  if (
    [
      'recipient not found',
      'receiver not found',
      'receiver_not_found',
      'user not found',
      'does not exist',
      'not found',
    ].some((k) => textLow.includes(k))
  ) {
    return { outcome: 'FAILED', message: 'Penerima tidak ditemukan di Roblox.' };
  }
  if (textLow.includes('daily') || textLow.includes('daily_limit_exceeded')) {
    return { outcome: 'FAILED', message: 'Batas transfer harian Roblox tercapai.' };
  }
  if (textLow.includes('monthly')) {
    return {
      outcome: 'FAILED',
      message: 'Batas transfer bulanan Roblox tercapai.',
    };
  }
  if (textLow.includes('pin') || textLow.includes('pin_invalid')) {
    return { outcome: 'FAILED', message: bodyMsg || 'PIN Roblox tidak valid.' };
  }
  if (textLow.includes('challenge')) {
    return {
      outcome: 'WAITING_VERIFICATION',
      message:
        msg ||
        'Roblox meminta verifikasi challenge (403). Selesaikan manual di Roblox lalu cek My Transactions.',
    };
  }

  return {
    outcome: 'FAILED',
    message: bodyMsg || msg || `Roblox menolak transfer (HTTP ${exc.status}).`,
  };
}

/**
 * Classifies errors during `process-transfer/{id}` (the step that moves Robux).
 * Timeouts, socket drops, 5xx, 403 challenges, and unknown responses escalate
 * to WAITING_VERIFICATION instead of auto-retrying to avoid double sends.
 */
export function classifyProcessTransferFailure(input: {
  kind: 'invalid_cookie' | 'challenge' | 'connect_error' | 'api_error' | 'unknown';
  apiError?: RobloxApiErrorShape;
  errorName?: string;
  message?: string;
}): {
  outcome: TransferOutcome;
  message: string;
  cookieExpired?: boolean;
  challengeRequired?: boolean;
} {
  if (input.kind === 'invalid_cookie') {
    return {
      outcome: 'FAILED',
      message:
        input.message ||
        'Cookie .ROBLOSECURITY tidak valid atau sudah kedaluwarsa.',
      cookieExpired: true,
    };
  }
  if (input.kind === 'challenge') {
    return {
      outcome: 'WAITING_VERIFICATION',
      message:
        input.message ||
        'Roblox meminta verifikasi challenge (403). Cek My Transactions & selesaikan verifikasi secara manual di browser Roblox.',
      challengeRequired: true,
    };
  }
  if (input.kind === 'connect_error') {
    return {
      outcome: 'RETRYABLE',
      message: 'Tidak bisa terhubung ke server Roblox sebelum permintaan terkirim.',
    };
  }
  if (input.kind === 'api_error' && input.apiError) {
    const { status, body } = input.apiError;
    const isClear4xxRejection =
      status >= 400 && status < 500 && status !== 408 && status !== 409 && status !== 429;
    const isExplicitFalse =
      status < 400 &&
      Boolean(body) &&
      typeof body === 'object' &&
      (body as Record<string, unknown>).success === false;

    if (isClear4xxRejection || isExplicitFalse) {
      return classifyRobloxTransferFailure(input.apiError);
    }
    return {
      outcome: 'WAITING_VERIFICATION',
      message: `${UNCERTAIN_TRANSFER_MESSAGE} (HTTP ${status})`,
    };
  }

  return {
    outcome: 'WAITING_VERIFICATION',
    message: `${UNCERTAIN_TRANSFER_MESSAGE} (${input.errorName || 'NetworkError'})`,
  };
}

export function buildTermuxInstallCommands(): string {
  return `# 1. Install Termux versi resmi dari F-Droid / GitHub (bukan Play Store lama)
# 2. Di Pengaturan Android -> Aplikasi -> Termux -> Baterai -> pilih "Tidak dibatasi"
# 3. Jalankan perintah berikut di dalam Termux:

pkg update -y && pkg upgrade -y
pkg install -y nodejs git

# Aktifkan wake-lock agar worker tetap jalan saat layar mati
termux-wake-lock

# Masuk ke folder project (atau clone repo / salin folder scripts/stocker-worker)
cd ~/sultan-store`;
}

export function buildWorkerEnvTemplate(options: {
  baseUrl?: string;
  bridgeKeyPlaceholder?: string;
} = {}): string {
  const baseUrl = (options.baseUrl ?? 'https://sultanrobux.my.id').replace(
    /\/+$/,
    ''
  );
  const keyText =
    options.bridgeKeyPlaceholder ?? 'PASTE_SLTN_RBX_BRIDGE_KEY_DI_SINI';

  return `# Save as scripts/stocker-worker/.env (do not commit to Git)

SULTAN_API_URL="${baseUrl}"
SULTAN_BRIDGE_KEY="${keyText}"
WORKER_LABEL="Termux HP Utama"

POLL_INTERVAL_MS=2500
DELAY_BETWEEN_MS=2500

# Cookie source:
# 1. Local .env (priority): set ROBLOX_COOKIE_<username> or ROBLOX_COOKIES_JSON,
#    and set USE_ADMIN_COOKIES=false if you do not want server-stored cookies.
# ROBLOX_COOKIE_NamaUsernameStocker="_|WARNING:-DO-NOT-SHARE-THIS..."
# ROBLOX_COOKIES_JSON='{"123456789":"_|WARNING:-DO-NOT-SHARE-THIS..."}'

# 2. Admin panel vault: keep true to pull encrypted cookies saved in /admin -> Stocker.
USE_ADMIN_COOKIES=true`;
}

export function buildWorkerQuickTestCommands(): string {
  return `# 1. Tes validasi cookie, saldo live & limit dari IP HP/Termux (tanpa kirim Robux):
node scripts/stocker-worker/index.mjs --check

# 2. Jalankan worker 24 jam (otomatis kirim saat webhook doit.id lunas):
node scripts/stocker-worker/index.mjs

# Tips: pakai tmux di Termux supaya tetap jalan walau terminal ditutup:
# pkg install -y tmux
# tmux new -s sultan-worker "node scripts/stocker-worker/index.mjs"`;
}
