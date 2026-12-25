import crypto from 'node:crypto';
import type { DoitGatewayStatus, DoitRail } from '../types';

export const DEFAULT_DOIT_BASE_URL = 'https://pay.doit.id';
const WEBHOOK_REPLAY_WINDOW_SEC = 600; // ±10 minutes

export interface DoitServerConfig {
  apiKey: string;
  webhookSecret: string;
  baseUrl: string;
  mode: 'unconfigured' | 'sandbox' | 'live';
}

export function detectDoitMode(apiKey: string): 'unconfigured' | 'sandbox' | 'live' {
  const trimmed = apiKey.trim();
  if (!trimmed) return 'unconfigured';
  if (trimmed.startsWith('pb_live_')) return 'live';
  if (trimmed.startsWith('pb_test_')) return 'sandbox';
  return 'sandbox';
}

export function getDoitServerConfig(): DoitServerConfig {
  const apiKey = (process.env.DOIT_API_KEY ?? '').trim();
  const webhookSecret = (process.env.DOIT_WEBHOOK_SECRET ?? '').trim();
  const rawBase = (process.env.DOIT_API_BASE_URL ?? DEFAULT_DOIT_BASE_URL).trim();
  const baseUrl = rawBase.replace(/\/+$/, '') || DEFAULT_DOIT_BASE_URL;
  return {
    apiKey,
    webhookSecret,
    baseUrl,
    mode: detectDoitMode(apiKey),
  };
}

export function getDoitPublicStatus(): DoitGatewayStatus {
  const cfg = getDoitServerConfig();
  return {
    configured: cfg.mode !== 'unconfigured',
    mode: cfg.mode,
    webhookSecretConfigured: Boolean(cfg.webhookSecret),
  };
}

export interface CreateDoitPaymentInput {
  amount: number;
  rail: DoitRail;
  bankCode?: string;
  reference: string;
  idempotencyKey: string;
  expiresIn?: number;
  returnUrl?: string;
  customer?: {
    name?: string;
    phone?: string;
    email?: string;
  };
}

export interface DoitPaymentResult {
  id: string;
  status: 'pending' | 'paid' | 'expired' | 'failed';
  amount: number;
  fee: number;
  rail: string;
  reference: string;
  qrContent: string | null;
  vaNumber: string | null;
  hostedUrl: string | null;
  expiresAt: string | null;
  paidAt: string | null;
  latePayment: boolean;
  raw: Record<string, unknown>;
}

function asString(val: unknown): string | null {
  return typeof val === 'string' && val.trim() ? val.trim() : null;
}

function asNumber(val: unknown): number {
  const n = Number(val);
  return Number.isFinite(n) ? Math.round(n) : 0;
}

export function normalizeDoitStatus(
  raw: unknown
): 'pending' | 'paid' | 'expired' | 'failed' {
  const s = String(raw ?? '').trim().toLowerCase();
  if (s === 'paid' || s === 'settled' || s === 'succeeded' || s === 'completed') {
    return 'paid';
  }
  if (s === 'expired') return 'expired';
  if (s === 'failed' || s === 'cancelled' || s === 'canceled') return 'failed';
  return 'pending';
}

export function parseDoitPaymentResponse(
  rawBody: Record<string, unknown>
): DoitPaymentResult {
  const data =
    rawBody.data && typeof rawBody.data === 'object' && !Array.isArray(rawBody.data)
      ? (rawBody.data as Record<string, unknown>)
      : rawBody;

  const id = asString(data.id) ?? asString(rawBody.id) ?? '';
  const status = normalizeDoitStatus(data.status ?? rawBody.status);
  const amount = asNumber(data.amount ?? rawBody.amount);
  const fee = Math.max(
    0,
    asNumber(data.fee_amount ?? data.fee ?? rawBody.fee_amount ?? rawBody.fee)
  );
  const rail = asString(data.rail ?? rawBody.rail) ?? 'qris';
  const reference = asString(data.reference ?? rawBody.reference) ?? '';
  const qrContent =
    asString(data.qr_content) ??
    asString(data.qr_string) ??
    asString(rawBody.qr_content) ??
    null;
  const vaNumber =
    asString(data.va_number) ??
    asString(data.account_number) ??
    asString(rawBody.va_number) ??
    null;
  const hostedUrl =
    asString(data.hosted_url) ??
    asString(data.checkout_url) ??
    asString(data.payment_url) ??
    asString(rawBody.hosted_url) ??
    null;
  const expiresAt =
    asString(data.expires_at) ?? asString(rawBody.expires_at) ?? null;
  const paidAt = asString(data.paid_at) ?? asString(rawBody.paid_at) ?? null;
  const latePayment = Boolean(data.bayar_telat ?? rawBody.bayar_telat);

  return {
    id,
    status,
    amount,
    fee,
    rail,
    reference,
    qrContent,
    vaNumber,
    hostedUrl,
    expiresAt,
    paidAt,
    latePayment,
    raw: rawBody,
  };
}

export function buildDoitCreatePayload(
  input: CreateDoitPaymentInput
): Record<string, unknown> {
  const amount = Math.max(1000, Math.round(input.amount));
  const defaultExpiry = input.rail === 'qris' ? 3600 : 86400;
  const expiresIn = Math.max(60, Math.round(input.expiresIn ?? defaultExpiry));

  const payload: Record<string, unknown> = {
    amount,
    rail: input.rail,
    reference: input.reference.trim(),
    expires_in: expiresIn,
  };

  if ((input.rail === 'va' || input.rail === 'transfer') && input.bankCode) {
    payload.va_bank = input.bankCode.trim().toLowerCase();
  }

  if (input.returnUrl && /^https?:\/\//i.test(input.returnUrl)) {
    payload.return_url = input.returnUrl;
  }

  if (input.customer) {
    const cleanCustomer: Record<string, string> = {};
    if (input.customer.name?.trim()) {
      cleanCustomer.name = input.customer.name.trim().slice(0, 80);
    }
    if (input.customer.phone?.trim()) {
      cleanCustomer.phone = input.customer.phone.trim().slice(0, 24);
    }
    if (input.customer.email?.trim()) {
      cleanCustomer.email = input.customer.email.trim().slice(0, 120);
    }
    if (Object.keys(cleanCustomer).length > 0) {
      payload.customer = cleanCustomer;
    }
  }

  return payload;
}

export async function createDoitPayment(
  input: CreateDoitPaymentInput
): Promise<
  | { ok: true; payment: DoitPaymentResult }
  | { ok: false; status: number; error: string }
> {
  const cfg = getDoitServerConfig();
  if (!cfg.apiKey) {
    return {
      ok: false,
      status: 503,
      error:
        'Kanal pembayaran otomatis sedang belum tersedia. Silakan pilih metode pembayaran lain atau hubungi CS.',
    };
  }

  const body = buildDoitCreatePayload(input);
  try {
    const res = await fetch(`${cfg.baseUrl}/v1/payments`, {
      method: 'POST',
      signal: AbortSignal.timeout(12_000),
      headers: {
        Authorization: `Bearer ${cfg.apiKey}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'Idempotency-Key': input.idempotencyKey.trim().slice(0, 80),
      },
      body: JSON.stringify(body),
      cache: 'no-store',
    });

    const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) {
      const msg =
        asString(json.message) ??
        asString(json.error) ??
        (json.error && typeof json.error === 'object'
          ? asString((json.error as Record<string, unknown>).message)
          : null) ??
        `Gagal membuat instruksi pembayaran otomatis (HTTP ${res.status}).`;
      return { ok: false, status: res.status, error: msg };
    }

    const payment = parseDoitPaymentResponse(json);
    if (!payment.id) {
      return {
        ok: false,
        status: 502,
        error: 'Layanan pembayaran tidak mengembalikan ID transaksi. Silakan coba lagi.',
      };
    }

    return { ok: true, payment };
  } catch (err) {
    console.error('[doit.createDoitPayment] error:', err);
    return {
      ok: false,
      status: 504,
      error: 'Layanan pembayaran sedang sibuk. Silakan coba beberapa saat lagi.',
    };
  }
}

export async function getDoitPayment(
  paymentId: string
): Promise<
  | { ok: true; payment: DoitPaymentResult }
  | { ok: false; status: number; error: string }
> {
  const cfg = getDoitServerConfig();
  if (!cfg.apiKey) {
    return {
      ok: false,
      status: 503,
      error: 'Kanal pembayaran otomatis sedang belum tersedia.',
    };
  }

  const cleanId = paymentId.trim();
  if (!cleanId) {
    return { ok: false, status: 400, error: 'ID pembayaran tidak valid.' };
  }

  try {
    const res = await fetch(
      `${cfg.baseUrl}/v1/payments/${encodeURIComponent(cleanId)}`,
      {
        method: 'GET',
        signal: AbortSignal.timeout(8_000),
        headers: {
          Authorization: `Bearer ${cfg.apiKey}`,
          Accept: 'application/json',
        },
        cache: 'no-store',
      }
    );

    const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) {
      const msg =
        asString(json.message) ??
        asString(json.error) ??
        `Gagal mengambil status pembayaran (HTTP ${res.status}).`;
      return { ok: false, status: res.status, error: msg };
    }

    return { ok: true, payment: parseDoitPaymentResponse(json) };
  } catch (err) {
    console.error('[doit.getDoitPayment] error:', err);
    return {
      ok: false,
      status: 504,
      error: 'Gagal memeriksa status pembayaran saat ini. Silakan coba beberapa saat lagi.',
    };
  }
}

function timingSafeHexEqual(expectedHex: string, receivedHex: string): boolean {
  const a = Buffer.from(expectedHex.toLowerCase(), 'utf8');
  const b = Buffer.from(receivedHex.toLowerCase(), 'utf8');
  if (a.length === 0 || a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Verifies the `PayBridge-Signature` header from doit.id webhooks.
 * Supports primary PayBridge format `t=<unix_sec>,v1=<hex_hmac_sha256(secret, t + "." + rawBody)>`
 * with replay window protection (±5 minutes), plus plain hex HMAC fallback when no timestamp is sent.
 */
export function verifyDoitWebhookSignature(
  signatureHeader: string | null | undefined,
  rawBody: string,
  secret: string,
  nowMs = Date.now()
): { valid: boolean; reason?: string } {
  const cleanSecret = secret.trim();
  if (!cleanSecret) {
    return { valid: false, reason: 'Webhook secret not configured' };
  }

  const header = (signatureHeader ?? '').trim();
  if (!header) {
    return { valid: false, reason: 'Missing PayBridge-Signature header' };
  }

  // Primary format: t=1710000000,v1=<hex> (supports multiple v1 entries for secret rotation)
  if (header.includes('t=') && header.includes('v1=')) {
    let timestampStr = '';
    const v1Signatures: string[] = [];

    for (const part of header.split(',')) {
      const idx = part.indexOf('=');
      if (idx === -1) continue;
      const key = part.slice(0, idx).trim();
      const val = part.slice(idx + 1).trim();
      if (key === 't' && /^\d{9,13}$/.test(val)) {
        timestampStr = val;
      } else if (key === 'v1' && /^[a-fA-F0-9]{64}$/.test(val)) {
        v1Signatures.push(val);
      }
    }

    if (!timestampStr || v1Signatures.length === 0) {
      return { valid: false, reason: 'Malformed PayBridge-Signature header' };
    }

    const parsedTs = Number(timestampStr);
    const tsSeconds = parsedTs > 1_000_000_000_000 ? Math.floor(parsedTs / 1000) : parsedTs;
    const nowSeconds = Math.floor(nowMs / 1000);
    if (Math.abs(nowSeconds - tsSeconds) > WEBHOOK_REPLAY_WINDOW_SEC) {
      return { valid: false, reason: 'Signature timestamp outside replay window' };
    }

    const expected = crypto
      .createHmac('sha256', cleanSecret)
      .update(`${timestampStr}.${rawBody}`)
      .digest('hex');

    const matched = v1Signatures.some((sig) => timingSafeHexEqual(expected, sig));
    return matched
      ? { valid: true }
      : { valid: false, reason: 'HMAC digest mismatch' };
  }

  // Fallback format: plain 64-char hex HMAC-SHA256(secret, rawBody)
  const stripped = header.replace(/^sha256=/i, '').trim();
  if (/^[a-fA-F0-9]{64}$/.test(stripped)) {
    const expected = crypto
      .createHmac('sha256', cleanSecret)
      .update(rawBody)
      .digest('hex');
    return timingSafeHexEqual(expected, stripped)
      ? { valid: true }
      : { valid: false, reason: 'Plain HMAC digest mismatch' };
  }

  return { valid: false, reason: 'Unsupported signature header format' };
}
