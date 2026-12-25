/**
 * Roblox web transfer client (ESM, no external deps).
 * Uses 0% fee transfers and escalates ambiguous process-transfer failures
 * or 403 challenges to WAITING_VERIFICATION instead of auto-retrying.
 */

const WHOAMI_URL = 'https://users.roblox.com/v1/users/authenticated';
const CURRENCY_URL = (userId) =>
  `https://economy.roblox.com/v1/users/${Number(userId)}/currency`;
const USERNAMES_URL = 'https://users.roblox.com/v1/usernames/users';
const CSRF_URL = 'https://auth.roblox.com/v1/authentication-ticket';
const TRANSFER_BASE = 'https://apis.roblox.com/transfer/v1/robux-transfer';
const ORIGIN = 'https://www.roblox.com';
const USER_AGENT =
  'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36';

const SAFE_COOKIE_RE = /^[^\s;\x00-\x1f\x7f]{16,4096}$/;
const USERNAME_RE = /^[A-Za-z0-9_]{3,20}$/;

export const UNCERTAIN_MESSAGE =
  'Status transfer belum pasti: Roblox tidak memberi jawaban jelas. Cek My Transactions sebelum mengonfirmasi atau membatalkan.';

export class CookieFormatError extends Error {
  constructor(message) {
    super(message);
    this.name = 'CookieFormatError';
  }
}

export class InvalidCookieError extends Error {
  constructor(message = 'Cookie .ROBLOSECURITY tidak valid atau sudah kedaluwarsa.') {
    super(message);
    this.name = 'InvalidCookieError';
  }
}

export class ChallengeRequiredError extends Error {
  constructor(challengeId, challengeType = 'generic') {
    super(
      `Roblox meminta verifikasi challenge (${challengeType}). Selesaikan manual di browser Roblox lalu cek My Transactions.`
    );
    this.name = 'ChallengeRequiredError';
    this.challengeId = challengeId;
    this.challengeType = challengeType;
  }
}

export class RobloxApiError extends Error {
  constructor(status, message, { retryable = false, body = null } = {}) {
    super(message);
    this.name = 'RobloxApiError';
    this.status = status;
    this.retryable = retryable;
    this.body = body;
  }
}

export function normalizeCookie(raw) {
  let value = String(raw ?? '').trim();
  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    value = value.slice(1, -1).trim();
  }
  if (value.toLowerCase().startsWith('.roblosecurity=')) {
    value = value.slice('.roblosecurity='.length).trim();
  }
  if (!value) {
    throw new CookieFormatError('Cookie .ROBLOSECURITY wajib diisi.');
  }
  if (!SAFE_COOKIE_RE.test(value)) {
    throw new CookieFormatError('Format cookie .ROBLOSECURITY tidak valid.');
  }
  return value;
}

function extractErrorMessage(payload, fallback) {
  if (payload && typeof payload === 'object') {
    if (Array.isArray(payload.errors) && payload.errors.length > 0) {
      const first = payload.errors[0];
      if (first && typeof first === 'object' && first.message) {
        return String(first.message).slice(0, 300);
      }
    }
    for (const key of ['errorMessage', 'message', 'error', 'title']) {
      if (payload[key]) return String(payload[key]).slice(0, 300);
    }
  }
  return fallback;
}

function extractTransferId(info, fallback) {
  if (info && typeof info === 'object') {
    for (const key of ['transferId', 'transferRequestId', 'receiptId']) {
      const val = info[key];
      if (val !== undefined && val !== null && String(val).trim()) {
        return String(val).trim();
      }
    }
  }
  return fallback || null;
}

function parseChallenge(status, headers, data) {
  if (status !== 403) return null;
  const headerCid = headers?.get?.('rblx-challenge-id');
  if (headerCid) {
    return {
      challengeId: String(headerCid),
      challengeType: String(headers.get('rblx-challenge-type') || 'generic'),
    };
  }
  if (data && typeof data === 'object' && (data.challengeId || data.challenge)) {
    const raw =
      data.challenge && typeof data.challenge === 'object'
        ? data.challenge
        : data;
    const cid = raw.challengeId || raw.challenge_id;
    if (cid) {
      return {
        challengeId: String(cid),
        challengeType: String(raw.challengeType || raw.challenge_type || 'generic'),
      };
    }
  }
  return null;
}

export function mapApiFailure(err) {
  const msg = String(err.message ?? '').trim();
  const body = err.body && typeof err.body === 'object' ? err.body : {};
  const bodyMsg = String(body.errorMessage ?? body.message ?? '').trim();
  const textLow = `${msg} ${bodyMsg}`.toLowerCase();

  if (err.status === 401) {
    return {
      outcome: 'FAILED',
      error: 'Cookie .ROBLOSECURITY tidak valid atau sudah kedaluwarsa.',
      cookieExpired: true,
    };
  }
  if (err.status === 429) {
    return { outcome: 'RETRYABLE', error: 'Roblox membatasi permintaan (HTTP 429).' };
  }
  if (err.status >= 500) {
    const detail = bodyMsg || msg;
    return {
      outcome: 'RETRYABLE',
      error: detail
        ? `${detail} (HTTP ${err.status})`
        : `Roblox sedang gangguan (HTTP ${err.status}).`,
    };
  }
  if (err.retryable) {
    return { outcome: 'RETRYABLE', error: bodyMsg || msg || `Roblox HTTP ${err.status}` };
  }
  if (
    textLow.includes('minimum transfer amount') ||
    textLow.includes('below the minimum')
  ) {
    const minimum = body.minimumTransferAmount;
    return {
      outcome: 'FAILED',
      error: minimum ? `Nominal minimal ${minimum} Robux.` : bodyMsg || msg,
    };
  }
  if (
    textLow.includes('maximum transfer amount') ||
    (textLow.includes('exceeds') && textLow.includes('maximum'))
  ) {
    return { outcome: 'FAILED', error: bodyMsg || msg };
  }
  if (
    ['insufficient', 'not enough', 'insufficient_funds', 'balance'].some((k) =>
      textLow.includes(k)
    )
  ) {
    return { outcome: 'FAILED', error: 'Saldo Robux pengirim kurang.' };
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
    return { outcome: 'FAILED', error: 'Penerima tidak ditemukan di Roblox.' };
  }
  if (textLow.includes('daily') || textLow.includes('daily_limit_exceeded')) {
    return { outcome: 'FAILED', error: 'Batas transfer harian Roblox tercapai.' };
  }
  if (textLow.includes('monthly')) {
    return { outcome: 'FAILED', error: 'Batas transfer bulanan Roblox tercapai.' };
  }
  if (textLow.includes('pin') || textLow.includes('pin_invalid')) {
    return { outcome: 'FAILED', error: bodyMsg || 'PIN Roblox tidak valid.' };
  }
  if (textLow.includes('challenge')) {
    return {
      outcome: 'WAITING_VERIFICATION',
      error: msg || 'Roblox meminta verifikasi challenge (403).',
      challengeRequired: true,
    };
  }
  return {
    outcome: 'FAILED',
    error: bodyMsg || msg || `Roblox menolak transfer (HTTP ${err.status}).`,
  };
}

export function mapProcessFailure(err) {
  if (err instanceof InvalidCookieError) {
    return { outcome: 'FAILED', error: err.message, cookieExpired: true };
  }
  if (err instanceof ChallengeRequiredError) {
    return {
      outcome: 'WAITING_VERIFICATION',
      error: err.message,
      challengeRequired: true,
    };
  }
  if (err instanceof RobloxApiError) {
    const clear4xx =
      err.status >= 400 &&
      err.status < 500 &&
      err.status !== 408 &&
      err.status !== 409 &&
      err.status !== 429;
    const explicitFalse =
      err.status < 400 &&
      err.body &&
      typeof err.body === 'object' &&
      err.body.success === false;
    if (clear4xx || explicitFalse) {
      return mapApiFailure(err);
    }
    return {
      outcome: 'WAITING_VERIFICATION',
      error: `${UNCERTAIN_MESSAGE} (HTTP ${err.status})`,
    };
  }
  return {
    outcome: 'WAITING_VERIFICATION',
    error: `${UNCERTAIN_MESSAGE} (${err?.name || 'NetworkError'})`,
  };
}

export class RobloxWebSession {
  constructor(cookie, { fetchImpl = globalThis.fetch, timeoutMs = 25_000 } = {}) {
    this.cookie = normalizeCookie(cookie);
    this._fetch = fetchImpl;
    this._timeoutMs = timeoutMs;
    this._csrf = null;
  }

  _headers(extra = {}) {
    return {
      Cookie: `.ROBLOSECURITY=${this.cookie}`,
      Accept: 'application/json',
      'User-Agent': USER_AGENT,
      ...extra,
    };
  }

  async _fetchJson(method, url, { payload, headers } = {}) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this._timeoutMs);
    try {
      const res = await this._fetch(url, {
        method,
        headers,
        body: payload !== undefined ? JSON.stringify(payload) : undefined,
        signal: controller.signal,
      });
      const text = await res.text();
      let data = {};
      if (text) {
        try {
          data = JSON.parse(text);
        } catch {
          data = text;
        }
      }
      return { status: res.status, headers: res.headers, text, data };
    } finally {
      clearTimeout(timer);
    }
  }

  _assertOk(status, headers, data, what) {
    if (status >= 200 && status < 300) return;
    if (status === 401) throw new InvalidCookieError();
    const challenge = parseChallenge(status, headers, data);
    if (challenge) {
      throw new ChallengeRequiredError(
        challenge.challengeId,
        challenge.challengeType
      );
    }
    const msg = extractErrorMessage(
      data,
      `Roblox membalas HTTP ${status} saat ${what}.`
    );
    throw new RobloxApiError(status, msg, {
      retryable: status === 429 || status >= 500,
      body: data,
    });
  }

  async authenticated() {
    const { status, data } = await this._fetchJson('GET', WHOAMI_URL, {
      headers: this._headers(),
    });
    if (status === 401) throw new InvalidCookieError();
    if (status >= 400) {
      throw new RobloxApiError(
        status,
        `Roblox membalas HTTP ${status} saat memeriksa cookie.`,
        { retryable: status === 429 || status >= 500, body: data }
      );
    }
    if (!data || typeof data !== 'object' || !data.id) {
      throw new InvalidCookieError();
    }
    return {
      id: Number(data.id),
      name: String(data.name || ''),
      displayName: String(data.displayName || data.name || ''),
    };
  }

  async currency(userId) {
    const resolvedId = userId ?? (await this.authenticated()).id;
    const { status, data } = await this._fetchJson(
      'GET',
      CURRENCY_URL(resolvedId),
      { headers: this._headers() }
    );
    if (status === 401) throw new InvalidCookieError();
    if (status >= 400) {
      throw new RobloxApiError(
        status,
        `Roblox membalas HTTP ${status} saat membaca saldo.`,
        { retryable: status === 429 || status >= 500, body: data }
      );
    }
    return Math.max(0, Number(data?.robux) || 0);
  }

  async csrfToken() {
    if (this._csrf) return this._csrf;
    const { status, headers } = await this._fetchJson('POST', CSRF_URL, {
      payload: {},
      headers: this._headers({
        'Content-Type': 'application/json',
        Origin: ORIGIN,
        Referer: `${ORIGIN}/`,
      }),
    });
    if (status === 401) throw new InvalidCookieError();
    const token = headers?.get?.('x-csrf-token');
    if (!token) {
      throw new RobloxApiError(403, 'Roblox tidak memberikan token CSRF.');
    }
    this._csrf = token;
    return token;
  }

  async _requestWithCsrf(method, url, payload) {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const token = await this.csrfToken();
      const res = await this._fetchJson(method, url, {
        payload,
        headers: this._headers({
          'Content-Type': 'application/json',
          Origin: ORIGIN,
          Referer: `${ORIGIN}/upgrades/robux`,
          'X-CSRF-TOKEN': token,
        }),
      });
      const hasChallenge = Boolean(
        parseChallenge(res.status, res.headers, res.data)
      );
      if (
        res.status === 403 &&
        !hasChallenge &&
        attempt === 0 &&
        (res.text.toLowerCase().includes('xsrf') ||
          res.headers?.get?.('x-csrf-token'))
      ) {
        this._csrf = res.headers?.get?.('x-csrf-token') || null;
        continue;
      }
      return res;
    }
    throw new RobloxApiError(403, 'Gagal memperbarui token CSRF Roblox.');
  }

  async transferLimits() {
    const { status, headers, data } = await this._fetchJson(
      'GET',
      `${TRANSFER_BASE}/user-transfer-limit`,
      { headers: this._headers() }
    );
    this._assertOk(status, headers, data, 'membaca batas transfer');
    if (!data || typeof data !== 'object') {
      throw new RobloxApiError(status, 'Format batas transfer tidak dikenal.', {
        body: data,
      });
    }
    return data;
  }

  async initiateTransfer(senderId, receiverId) {
    const { status, headers, data } = await this._requestWithCsrf(
      'POST',
      `${TRANSFER_BASE}/initiate-transfer`,
      {
        senderId: Number(senderId),
        recipientId: Number(receiverId),
        transferOrigin: 0,
      }
    );
    this._assertOk(status, headers, data, 'memulai transfer');
    if (!data || typeof data !== 'object' || !data.transferRequestId) {
      throw new RobloxApiError(
        status,
        'Roblox tidak mengembalikan transferRequestId.',
        { body: data }
      );
    }
    return data;
  }

  async processTransfer(senderId, transferRequestId, amount) {
    const { status, headers, data } = await this._requestWithCsrf(
      'POST',
      `${TRANSFER_BASE}/process-transfer/${encodeURIComponent(
        String(transferRequestId)
      )}`,
      {
        senderId: Number(senderId),
        transferRequestId: String(transferRequestId),
        robuxAmount: Number(amount),
      }
    );
    this._assertOk(status, headers, data, 'memproses transfer');
    if (!data || typeof data !== 'object' || data.success !== true) {
      throw new RobloxApiError(
        status,
        extractErrorMessage(data, 'Transfer tidak dikonfirmasi sukses oleh Roblox.'),
        { body: data }
      );
    }
    return data;
  }
}

export async function resolveRobloxUsername(
  username,
  { fetchImpl = globalThis.fetch, timeoutMs = 15_000 } = {}
) {
  const clean = String(username ?? '').trim();
  if (!USERNAME_RE.test(clean)) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchImpl(USERNAMES_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'User-Agent': USER_AGENT,
      },
      body: JSON.stringify({ usernames: [clean], excludeBannedUsers: true }),
      signal: controller.signal,
    });
    if (res.status === 429 || res.status >= 500) {
      throw new RobloxApiError(
        res.status,
        `Roblox membalas HTTP ${res.status} saat mencari penerima.`,
        { retryable: true }
      );
    }
    if (!res.ok) return null;
    const data = await res.json();
    const found = Array.isArray(data?.data) ? data.data[0] : null;
    if (!found || !found.id) return null;
    return {
      id: Number(found.id),
      username: String(found.name || clean),
      displayName: String(found.displayName || found.name || clean),
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function validateCookieLive(
  cookie,
  { fetchImpl = globalThis.fetch, timeoutMs = 20_000 } = {}
) {
  const web = new RobloxWebSession(cookie, { fetchImpl, timeoutMs });
  const me = await web.authenticated();
  const robux = await web.currency(me.id);
  let limits = {};
  try {
    limits = await web.transferLimits();
  } catch (err) {
    if (err instanceof InvalidCookieError || err instanceof ChallengeRequiredError) {
      throw err;
    }
    limits = {};
  }
  return {
    id: me.id,
    name: me.name,
    displayName: me.displayName,
    robux,
    perTransferLimit: Math.max(0, Number(limits.perTransferLimit) || 0),
    dailyLimit: Math.max(0, Number(limits.dailyLimit) || 0),
    monthlyLimit: Math.max(0, Number(limits.monthlyLimit) || 0),
  };
}

/**
 * Full 0%-fee web transfer execution with strict pre-checks & anti-double-send reporting.
 */
export async function executeRobloxTransfer({
  cookie,
  senderUserId,
  recipientUsername,
  recipientUserId,
  amount,
  dailyUsedWib = 0,
  monthlyUsedWib = 0,
  fetchImpl = globalThis.fetch,
  timeoutMs = 25_000,
  onProcessStart,
}) {
  const safeAmount = Math.round(Number(amount) || 0);
  if (safeAmount <= 0) {
    return { outcome: 'FAILED', error: 'Nominal Robux tidak valid.' };
  }

  let web;
  try {
    web = new RobloxWebSession(cookie, { fetchImpl, timeoutMs });
  } catch (err) {
    return { outcome: 'FAILED', error: err.message };
  }

  // 1) Resolve / confirm recipient User ID
  let resolvedReceiverId = recipientUserId ? Number(recipientUserId) : null;
  if (!resolvedReceiverId || !Number.isFinite(resolvedReceiverId)) {
    try {
      const found = await resolveRobloxUsername(recipientUsername, {
        fetchImpl,
        timeoutMs,
      });
      resolvedReceiverId = found?.id ?? null;
    } catch {
      return {
        outcome: 'RETRYABLE',
        error: 'Roblox tidak bisa dihubungi saat mencari username penerima.',
      };
    }
  }
  if (!resolvedReceiverId) {
    return { outcome: 'FAILED', error: 'Penerima tidak ditemukan di Roblox.' };
  }

  // 2) Check live Roblox transfer limits
  let limits;
  try {
    limits = await web.transferLimits();
  } catch (err) {
    if (err instanceof InvalidCookieError) {
      return {
        outcome: 'FAILED',
        error: err.message,
        cookieExpired: true,
        receiverUserId: resolvedReceiverId,
      };
    }
    if (err instanceof ChallengeRequiredError) {
      return {
        outcome: 'WAITING_VERIFICATION',
        error: err.message,
        challengeRequired: true,
        receiverUserId: resolvedReceiverId,
      };
    }
    if (err instanceof RobloxApiError) {
      return { ...mapApiFailure(err), receiverUserId: resolvedReceiverId };
    }
    return {
      outcome: 'RETRYABLE',
      error: `Koneksi ke Roblox terputus saat cek limit (${err?.name || 'Error'}).`,
      receiverUserId: resolvedReceiverId,
    };
  }

  const perLimit = Math.max(0, Number(limits.perTransferLimit) || 0);
  if (perLimit > 0 && safeAmount > perLimit) {
    return {
      outcome: 'FAILED',
      error: `Nominal melebihi batas ${perLimit} Robux per transfer.`,
      receiverUserId: resolvedReceiverId,
    };
  }
  const dailyLimit = Math.max(0, Number(limits.dailyLimit) || 0);
  if (dailyLimit > 0 && dailyUsedWib + safeAmount > dailyLimit) {
    const left = Math.max(0, dailyLimit - dailyUsedWib);
    return {
      outcome: 'FAILED',
      error: `Batas transfer harian Roblox tercapai (sisa ${left} Robux).`,
      receiverUserId: resolvedReceiverId,
    };
  }
  const monthlyLimit = Math.max(0, Number(limits.monthlyLimit) || 0);
  if (monthlyLimit > 0 && monthlyUsedWib + safeAmount > monthlyLimit) {
    const left = Math.max(0, monthlyLimit - monthlyUsedWib);
    return {
      outcome: 'FAILED',
      error: `Batas transfer bulanan Roblox tercapai (sisa ${left} Robux).`,
      receiverUserId: resolvedReceiverId,
    };
  }

  let resolvedSenderId = senderUserId ? Number(senderUserId) : null;
  if (!resolvedSenderId) {
    try {
      resolvedSenderId = (await web.authenticated()).id;
    } catch (err) {
      if (err instanceof InvalidCookieError) {
        return {
          outcome: 'FAILED',
          error: err.message,
          cookieExpired: true,
          receiverUserId: resolvedReceiverId,
        };
      }
      return {
        outcome: 'RETRYABLE',
        error: 'Gagal memeriksa akun pengirim di Roblox.',
        receiverUserId: resolvedReceiverId,
      };
    }
  }

  // initiate-transfer (safe to retry on network drop because no Robux moved yet)
  let init;
  try {
    init = await web.initiateTransfer(resolvedSenderId, resolvedReceiverId);
  } catch (err) {
    if (err instanceof InvalidCookieError) {
      return {
        outcome: 'FAILED',
        error: err.message,
        cookieExpired: true,
        receiverUserId: resolvedReceiverId,
      };
    }
    if (err instanceof ChallengeRequiredError) {
      return {
        outcome: 'WAITING_VERIFICATION',
        error: err.message,
        challengeRequired: true,
        receiverUserId: resolvedReceiverId,
      };
    }
    if (err instanceof RobloxApiError) {
      return { ...mapApiFailure(err), receiverUserId: resolvedReceiverId };
    }
    return {
      outcome: 'RETRYABLE',
      error: 'Koneksi ke Roblox terputus saat initiate-transfer.',
      receiverUserId: resolvedReceiverId,
    };
  }

  const transferRequestId = String(init.transferRequestId || '').trim();
  if (!transferRequestId) {
    return {
      outcome: 'FAILED',
      error: 'Roblox tidak mengembalikan transferRequestId.',
      receiverUserId: resolvedReceiverId,
    };
  }

  const minAmt = Math.max(0, Number(init.minimumTransferAmount) || 0);
  const maxAmt = Math.max(0, Number(init.maximumTransferAmount) || perLimit);
  if (minAmt > 0 && safeAmount < minAmt) {
    return {
      outcome: 'FAILED',
      error: `Nominal minimal ${minAmt} Robux.`,
      transferId: transferRequestId,
      receiverUserId: resolvedReceiverId,
    };
  }
  if (maxAmt > 0 && safeAmount > maxAmt) {
    return {
      outcome: 'FAILED',
      error: `Nominal melebihi batas ${maxAmt} Robux per transfer.`,
      transferId: transferRequestId,
      receiverUserId: resolvedReceiverId,
    };
  }
  const liveBalanceBefore =
    typeof init.senderRobuxBalance === 'number'
      ? init.senderRobuxBalance
      : null;
  if (liveBalanceBefore !== null && safeAmount > liveBalanceBefore) {
    return {
      outcome: 'FAILED',
      error: `Saldo Robux pengirim di Roblox kurang (sisa ${liveBalanceBefore} R$).`,
      transferId: transferRequestId,
      receiverUserId: resolvedReceiverId,
    };
  }

  // 4) Stamp `process_started` on server right before calling `process-transfer`
  if (typeof onProcessStart === 'function') {
    await onProcessStart(transferRequestId);
  }

  // 5) process-transfer (ONLY step that actually moves Robux!)
  try {
    await web.processTransfer(resolvedSenderId, transferRequestId, safeAmount);
  } catch (err) {
    return {
      ...mapProcessFailure(err),
      transferId: transferRequestId,
      receiverUserId: resolvedReceiverId,
    };
  }

  const finalTransferId = extractTransferId(init.robuxTransfer, transferRequestId);
  const liveBalanceAfter =
    liveBalanceBefore !== null ? Math.max(0, liveBalanceBefore - safeAmount) : null;

  return {
    outcome: 'COMPLETED',
    transferId: finalTransferId,
    receiverUserId: resolvedReceiverId,
    liveBalanceAfter,
  };
}
