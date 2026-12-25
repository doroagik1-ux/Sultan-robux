import crypto from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';

export const BRIDGE_KEY_PREFIX = 'sltn_rbx_';
export const STOCKER_ONLINE_WINDOW_MS = 45_000;
export const STOCKER_HEARTBEAT_WRITE_THROTTLE_MS = 10_000;
export const LOW_STOCK_ALERT_COOLDOWN_MS = 4 * 60 * 60 * 1000;

export function isStockerBridgeOnline(
  lastSeenIso: string | null | undefined,
  nowMs = Date.now()
): boolean {
  if (!lastSeenIso) return false;
  const seenMs = Date.parse(lastSeenIso);
  if (Number.isNaN(seenMs)) return false;
  const diff = nowMs - seenMs;
  return diff >= -5_000 && diff <= STOCKER_ONLINE_WINDOW_MS;
}

export function shouldStampBridgeHeartbeat(
  lastSeenIso: string | null | undefined,
  nowMs = Date.now()
): boolean {
  if (!lastSeenIso) return true;
  const seenMs = Date.parse(lastSeenIso);
  if (Number.isNaN(seenMs)) return true;
  return nowMs - seenMs >= STOCKER_HEARTBEAT_WRITE_THROTTLE_MS;
}

export function shouldTriggerLowStockAlert(input: {
  stockBalance: number;
  lowStockThreshold: number;
  lastAlertedIso?: string | null;
  nowMs?: number;
}): boolean {
  const threshold = Math.max(0, Math.round(Number(input.lowStockThreshold) || 0));
  if (threshold <= 0) return false;
  const balance = Math.max(0, Math.round(Number(input.stockBalance) || 0));
  if (balance > threshold) return false;
  if (!input.lastAlertedIso) return true;
  const alertedMs = Date.parse(input.lastAlertedIso);
  if (Number.isNaN(alertedMs)) return true;
  const nowMs = input.nowMs ?? Date.now();
  return nowMs - alertedMs >= LOW_STOCK_ALERT_COOLDOWN_MS;
}

export function hashBridgeKey(plaintextKey: string): string {
  return crypto.createHash('sha256').update(plaintextKey.trim()).digest('hex');
}

export function generateBridgeKey(): {
  plaintextKey: string;
  keyPrefix: string;
  keyHash: string;
} {
  const randomPart = crypto.randomBytes(24).toString('hex');
  const plaintextKey = `${BRIDGE_KEY_PREFIX}${randomPart}`;
  return {
    plaintextKey,
    keyPrefix: `${plaintextKey.slice(0, 15)}...${plaintextKey.slice(-4)}`,
    keyHash: hashBridgeKey(plaintextKey),
  };
}

export function verifyBridgeKeyHash(
  plaintextKey: string,
  expectedHashHex: string
): boolean {
  const computed = hashBridgeKey(plaintextKey);
  const a = Buffer.from(computed, 'utf8');
  const b = Buffer.from(expectedHashHex.trim().toLowerCase(), 'utf8');
  if (a.length === 0 || a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Returns the ISO UTC timestamp corresponding to 00:00:00 WIB (Asia/Jakarta, UTC+7)
 * of the current calendar day in Jakarta.
 */
export function getWibStartOfDayIso(now = new Date()): string {
  const wibOffsetMs = 7 * 60 * 60 * 1000;
  const shifted = new Date(now.getTime() + wibOffsetMs);
  shifted.setUTCHours(0, 0, 0, 0);
  return new Date(shifted.getTime() - wibOffsetMs).toISOString();
}

/**
 * Returns the ISO UTC timestamp corresponding to 00:00:00 WIB on the 1st day
 * of the current calendar month in Jakarta.
 */
export function getWibStartOfMonthIso(now = new Date()): string {
  const wibOffsetMs = 7 * 60 * 60 * 1000;
  const shifted = new Date(now.getTime() + wibOffsetMs);
  shifted.setUTCDate(1);
  shifted.setUTCHours(0, 0, 0, 0);
  return new Date(shifted.getTime() - wibOffsetMs).toISOString();
}

export async function loadTodayDispatchedByStocker(
  admin: SupabaseClient
): Promise<Map<string, number>> {
  const map = new Map<string, number>();
  const sinceIso = getWibStartOfDayIso();
  const { data, error } = await admin
    .from('stocker_ledger')
    .select('stocker_id, amount')
    .eq('entry_type', 'dispatch')
    .gte('created_at', sinceIso);

  if (error || !Array.isArray(data)) return map;
  for (const row of data as Array<{ stocker_id: string; amount: number }>) {
    const prev = map.get(row.stocker_id) ?? 0;
    map.set(row.stocker_id, prev + Math.abs(Number(row.amount) || 0));
  }
  return map;
}

export async function loadMonthDispatchedByStocker(
  admin: SupabaseClient
): Promise<Map<string, number>> {
  const map = new Map<string, number>();
  const sinceIso = getWibStartOfMonthIso();
  const { data, error } = await admin
    .from('stocker_ledger')
    .select('stocker_id, amount')
    .eq('entry_type', 'dispatch')
    .gte('created_at', sinceIso);

  if (error || !Array.isArray(data)) return map;
  for (const row of data as Array<{ stocker_id: string; amount: number }>) {
    const prev = map.get(row.stocker_id) ?? 0;
    map.set(row.stocker_id, prev + Math.abs(Number(row.amount) || 0));
  }
  return map;
}

export async function loadReservedByStocker(
  admin: SupabaseClient
): Promise<Map<string, number>> {
  const map = new Map<string, number>();
  const { data, error } = await admin
    .from('stocker_transfer_jobs')
    .select('stocker_id, amount')
    .in('status', ['queued', 'processing', 'waiting_verification']);

  if (error || !Array.isArray(data)) return map;
  for (const row of data as Array<{ stocker_id: string; amount: number }>) {
    const prev = map.get(row.stocker_id) ?? 0;
    map.set(row.stocker_id, prev + Math.max(0, Number(row.amount) || 0));
  }
  return map;
}

export async function authenticateBridgeRequest(
  admin: SupabaseClient,
  authHeader: string | null
): Promise<
  | {
      ok: true;
      keyId: string;
      label: string;
      universeId: string | null;
    }
  | { ok: false; error: string }
> {
  const raw = (authHeader ?? '').trim();
  if (!raw.toLowerCase().startsWith('bearer ')) {
    return { ok: false, error: 'Header Authorization Bearer wajib disertakan.' };
  }
  const token = raw.slice(7).trim();
  if (!token.startsWith(BRIDGE_KEY_PREFIX) || token.length < 32) {
    return { ok: false, error: 'Format Bridge API Key tidak valid.' };
  }

  const computedHash = hashBridgeKey(token);
  const { data, error } = await admin
    .from('stocker_bridge_keys')
    .select('id, label, key_hash, universe_id, active')
    .eq('key_hash', computedHash)
    .maybeSingle();

  if (error || !data) {
    return { ok: false, error: 'Bridge API Key tidak dikenal.' };
  }

  const row = data as {
    id: string;
    label: string;
    key_hash: string;
    universe_id: string | null;
    active: boolean;
  };

  if (!row.active || !verifyBridgeKeyHash(token, row.key_hash)) {
    return { ok: false, error: 'Bridge API Key sudah nonaktif atau tidak valid.' };
  }

  // Fire-and-forget last_used_at stamp
  void admin
    .from('stocker_bridge_keys')
    .update({ last_used_at: new Date().toISOString() })
    .eq('id', row.id);

  return {
    ok: true,
    keyId: row.id,
    label: row.label,
    universeId: row.universe_id,
  };
}
