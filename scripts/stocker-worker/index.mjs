#!/usr/bin/env node
/**
 * Local Stocker worker for Termux, PC, or VM (Node.js 20+, no external deps).
 * Cookie priority: local .env first, then /admin vault when USE_ADMIN_COOKIES=true.
 *
 * Usage:
 *   node scripts/stocker-worker/index.mjs --check
 *   node scripts/stocker-worker/index.mjs
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ChallengeRequiredError,
  CookieFormatError,
  executeRobloxTransfer,
  InvalidCookieError,
  normalizeCookie,
  validateCookieLive,
} from './roblox-transfer-client.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function ts() {
  return new Date().toLocaleTimeString('id-ID', {
    hour12: false,
    timeZone: 'Asia/Jakarta',
  });
}

function log(level, msg) {
  console.log(`[${ts()} WIB] [${level}] ${msg}`);
}

function loadEnvFile(envPath) {
  if (!fs.existsSync(envPath)) return false;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
  return true;
}

function fingerprint(cookie) {
  return crypto
    .createHash('sha256')
    .update(`cookie-fp:${cookie}`, 'utf8')
    .digest('hex')
    .slice(0, 16);
}

/**
 * Collects all local `.env` cookies keyed by lowercase username OR numeric Roblox User ID.
 */
function loadLocalCookies() {
  const map = new Map();

  const jsonRaw = (process.env.ROBLOX_COOKIES_JSON || '').trim();
  if (jsonRaw) {
    try {
      const parsed = JSON.parse(jsonRaw);
      if (parsed && typeof parsed === 'object') {
        for (const [k, v] of Object.entries(parsed)) {
          if (typeof v === 'string' && v.trim()) {
            map.set(k.trim().toLowerCase(), v.trim());
          }
        }
      }
    } catch {
      log('WARN', 'ROBLOX_COOKIES_JSON tidak valid (harus objek JSON).');
    }
  }

  for (const [key, val] of Object.entries(process.env)) {
    if (!key.startsWith('ROBLOX_COOKIE_') || !val || !val.trim()) continue;
    const suffix = key.slice('ROBLOX_COOKIE_'.length).trim().toLowerCase();
    if (suffix) {
      map.set(suffix, val.trim());
    }
  }

  return map;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function apiPost(apiBase, bridgeKey, endpoint, body, { retries = 1 } = {}) {
  let lastErr;
  for (let i = 0; i < retries; i += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20_000);
    try {
      const res = await fetch(`${apiBase}${endpoint}`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${bridgeKey}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg = data?.error || `HTTP ${res.status}`;
        if (res.status >= 500 && i + 1 < retries) {
          await sleep(1500 * (i + 1));
          continue;
        }
        throw new Error(`${endpoint} -> ${res.status}: ${msg}`);
      }
      return data;
    } catch (err) {
      lastErr = err;
      if (i + 1 < retries) {
        await sleep(1500 * (i + 1));
        continue;
      }
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastErr;
}

async function runCheckOnly(apiBase, bridgeKey, workerId, workerLabel, useAdminCookies, localCookies) {
  log('INFO', 'Mode --check: memvalidasi cookie, saldo live & limit Roblox dari IP lokal...');

  const targets = [];

  if (apiBase && bridgeKey) {
    try {
      const syncRes = await apiPost(apiBase, bridgeKey, '/api/stocker/worker/sync', {
        workerId,
        workerLabel,
        includeAdminCookies: useAdminCookies,
      });
      for (const acc of syncRes.accounts || []) {
        const localHit =
          localCookies.get(String(acc.robloxUserId)) ||
          localCookies.get(String(acc.robloxUsername || '').toLowerCase());
        const cookie = localHit || (useAdminCookies ? acc.adminCookie : null);
        const source = localHit ? 'local_env' : cookie ? 'admin_panel' : null;
        targets.push({
          label: acc.label,
          robloxUsername: acc.robloxUsername,
          robloxUserId: String(acc.robloxUserId),
          cookie,
          source,
        });
      }
    } catch (err) {
      log('ERROR', `Gagal terhubung ke Sultan Store (${apiBase}): ${err.message}`);
      process.exitCode = 1;
      return;
    }
  } else {
    for (const [k, cookie] of localCookies.entries()) {
      targets.push({
        label: `Lokal (${k})`,
        robloxUsername: k,
        robloxUserId: /^\d+$/.test(k) ? k : '',
        cookie,
        source: 'local_env',
      });
    }
  }

  if (targets.length === 0) {
    log('WARN', 'Tidak ada akun Stocker / cookie yang ditemukan untuk dicek.');
    return;
  }

  const reports = [];
  let hasError = false;

  for (const t of targets) {
    if (!t.cookie) {
      log('WARN', `@${t.robloxUsername} (${t.label}): belum ada cookie (.env lokal maupun /admin).`);
      continue;
    }
    try {
      const normalized = normalizeCookie(t.cookie);
      const info = await validateCookieLive(normalized);
      if (t.robloxUserId && String(info.id) !== String(t.robloxUserId)) {
        hasError = true;
        const mismatchMsg = `Cookie milik @${info.name} (ID ${info.id}), bukan @${t.robloxUsername} (ID ${t.robloxUserId}).`;
        log('ERROR', `${t.label}: ${mismatchMsg}`);
        reports.push({
          robloxUserId: t.robloxUserId,
          cookieSource: t.source,
          cookieStatus: 'expired',
          error: mismatchMsg,
        });
        continue;
      }
      log(
        'OK',
        `@${info.name} (ID ${info.id}) [${t.source}] | Saldo: ${info.robux.toLocaleString('id-ID')} R$ | Limit per-kirim: ${info.perTransferLimit || '-'} | Harian: ${info.dailyLimit || '-'} | Bulanan: ${info.monthlyLimit || '-'}`
      );
      if (t.robloxUserId) {
        reports.push({
          robloxUserId: t.robloxUserId,
          cookieSource: t.source,
          cookieStatus: 'valid',
          liveBalance: info.robux,
          perTransferLimit: info.perTransferLimit,
          dailyLimit: info.dailyLimit,
          monthlyLimit: info.monthlyLimit,
          error: null,
        });
      }
    } catch (err) {
      hasError = true;
      const isChallenge = err instanceof ChallengeRequiredError;
      const isInvalid =
        err instanceof InvalidCookieError || err instanceof CookieFormatError;
      const status = isChallenge ? 'challenge_required' : 'expired';
      log('ERROR', `@${t.robloxUsername} [${t.source}]: ${err.message}`);
      if (t.robloxUserId && (isChallenge || isInvalid)) {
        reports.push({
          robloxUserId: t.robloxUserId,
          cookieSource: t.source,
          cookieStatus: status,
          error: err.message,
        });
      }
    }
  }

  if (apiBase && bridgeKey && reports.length > 0) {
    try {
      await apiPost(apiBase, bridgeKey, '/api/stocker/worker/sync', {
        workerId,
        workerLabel,
        includeAdminCookies: false,
        reports,
      });
      log('OK', 'Hasil cek saldo & status cookie berhasil disinkronkan ke Panel Admin.');
    } catch (err) {
      log('WARN', `Gagal lapor hasil cek ke server: ${err.message}`);
    }
  }

  if (hasError) process.exitCode = 1;
}

async function main() {
  const args = process.argv.slice(2);
  const isCheckMode = args.includes('--check') || args.includes('--dry-run');
  const envFlagIdx = args.indexOf('--env');
  const customEnvPath =
    envFlagIdx >= 0 && args[envFlagIdx + 1]
      ? path.resolve(args[envFlagIdx + 1])
      : path.join(__dirname, '.env');

  loadEnvFile(customEnvPath);

  const apiBase = String(process.env.SULTAN_API_URL || '')
    .trim()
    .replace(/\/+$/, '');
  const bridgeKey = String(process.env.SULTAN_BRIDGE_KEY || '').trim();
  const workerLabel = String(
    process.env.WORKER_LABEL || `Worker ${os.hostname()}`
  )
    .trim()
    .slice(0, 60);
  const workerId = `wrk-${crypto
    .createHash('sha256')
    .update(`${os.hostname()}:${workerLabel}`)
    .digest('hex')
    .slice(0, 12)}`;

  const useAdminCookies =
    String(process.env.USE_ADMIN_COOKIES ?? 'true').toLowerCase() !== 'false';
  const pollMs = Math.max(
    1500,
    Math.min(30_000, Number(process.env.POLL_INTERVAL_MS) || 2500)
  );
  const syncMs = Math.max(
    10_000,
    Math.min(120_000, Number(process.env.SYNC_INTERVAL_MS) || 20_000)
  );
  const delayBetweenMs = Math.max(
    500,
    Math.min(30_000, Number(process.env.DELAY_BETWEEN_MS) || 2500)
  );

  const localCookies = loadLocalCookies();

  if (isCheckMode) {
    await runCheckOnly(
      apiBase,
      bridgeKey,
      workerId,
      workerLabel,
      useAdminCookies,
      localCookies
    );
    return;
  }

  if (!apiBase || !bridgeKey) {
    log(
      'ERROR',
      'SULTAN_API_URL dan SULTAN_BRIDGE_KEY wajib diisi di scripts/stocker-worker/.env (buat Bridge Key di Panel Admin -> Tab Stocker).'
    );
    process.exit(2);
  }

  log(
    'INFO',
    `Sultan Store Local Worker aktif (${workerLabel}) -> ${apiBase} | Poll ${pollMs}ms | Admin Cookies: ${useAdminCookies ? 'ON' : 'OFF (Lokal Only)'}`
  );

  let stopping = false;
  for (const sig of ['SIGINT', 'SIGTERM']) {
    process.on(sig, () => {
      if (!stopping) {
        stopping = true;
        log('INFO', `Menerima sinyal ${sig}, menutup worker dengan aman...`);
      }
    });
  }

  // Runtime state per stocker robloxUserId
  // { stockerId, robloxUserId, robloxUsername, label, cookie, source, fp, status, lastValidatedAt }
  const accountState = new Map();
  let lastSyncAt = 0;

  async function syncWithServer(forceValidateAll = false) {
    const seenIds = Array.from(accountState.keys());
    const syncRes = await apiPost(apiBase, bridgeKey, '/api/stocker/worker/sync', {
      workerId,
      workerLabel,
      includeAdminCookies: useAdminCookies,
      seenRobloxUserIds: seenIds,
    });

    const accounts = Array.isArray(syncRes.accounts) ? syncRes.accounts : [];
    const activeIds = new Set();
    const pendingReports = [];
    const now = Date.now();

    for (const acc of accounts) {
      const uid = String(acc.robloxUserId);
      activeIds.add(uid);
      const localHit =
        localCookies.get(uid) ||
        localCookies.get(String(acc.robloxUsername || '').toLowerCase());
      const rawCookie = localHit || (useAdminCookies ? acc.adminCookie : null);
      const source = localHit ? 'local_env' : rawCookie ? 'admin_panel' : null;
      const prev = accountState.get(uid);

      if (!rawCookie) {
        accountState.set(uid, {
          stockerId: acc.stockerId,
          robloxUserId: uid,
          robloxUsername: acc.robloxUsername,
          label: acc.label,
          cookie: null,
          source: null,
          fp: null,
          status: 'none',
          lastValidatedAt: now,
        });
        continue;
      }

      let normalized;
      try {
        normalized = normalizeCookie(rawCookie);
      } catch (err) {
        accountState.set(uid, {
          stockerId: acc.stockerId,
          robloxUserId: uid,
          robloxUsername: acc.robloxUsername,
          label: acc.label,
          cookie: null,
          source,
          fp: null,
          status: 'expired',
          lastValidatedAt: now,
        });
        pendingReports.push({
          robloxUserId: uid,
          cookieSource: source,
          cookieStatus: 'expired',
          error: err.message,
        });
        continue;
      }

      const fp = fingerprint(normalized);
      const cookieChanged = !prev || prev.fp !== fp || prev.source !== source;
      const dueForRefresh =
        forceValidateAll ||
        !prev ||
        prev.status === 'pending_check' ||
        acc.cookieStatus === 'pending_check' ||
        (prev.status === 'valid' && now - prev.lastValidatedAt >= 45_000);

      if (!cookieChanged && !dueForRefresh) {
        prev.stockerId = acc.stockerId;
        prev.robloxUsername = acc.robloxUsername;
        prev.label = acc.label;
        continue;
      }

      // Validate live against Roblox from THIS local IP
      try {
        const info = await validateCookieLive(normalized);
        if (String(info.id) !== uid) {
          const mismatchErr = `Cookie milik @${info.name} (ID ${info.id}), tidak cocok dengan Stocker @${acc.robloxUsername} (ID ${uid}).`;
          log('ERROR', mismatchErr);
          accountState.set(uid, {
            stockerId: acc.stockerId,
            robloxUserId: uid,
            robloxUsername: acc.robloxUsername,
            label: acc.label,
            cookie: null,
            source,
            fp,
            status: 'expired',
            lastValidatedAt: now,
          });
          pendingReports.push({
            robloxUserId: uid,
            cookieSource: source,
            cookieStatus: 'expired',
            error: mismatchErr,
          });
          continue;
        }

        if (cookieChanged || !prev || prev.status !== 'valid') {
          log(
            'OK',
            `Stocker siap: @${info.name} [${source}] | Saldo live: ${info.robux.toLocaleString('id-ID')} R$ | Limit/tx: ${info.perTransferLimit || '-'}`
          );
        }

        accountState.set(uid, {
          stockerId: acc.stockerId,
          robloxUserId: uid,
          robloxUsername: acc.robloxUsername,
          label: acc.label,
          cookie: normalized,
          source,
          fp,
          status: 'valid',
          lastValidatedAt: now,
        });

        pendingReports.push({
          robloxUserId: uid,
          cookieSource: source,
          cookieStatus: 'valid',
          liveBalance: info.robux,
          perTransferLimit: info.perTransferLimit,
          dailyLimit: info.dailyLimit,
          monthlyLimit: info.monthlyLimit,
          error: null,
        });
      } catch (err) {
        const isChallenge = err instanceof ChallengeRequiredError;
        const isInvalid = err instanceof InvalidCookieError;
        if (isChallenge || isInvalid) {
          const nextStatus = isChallenge ? 'challenge_required' : 'expired';
          log('WARN', `@${acc.robloxUsername} [${source}]: ${err.message}`);
          accountState.set(uid, {
            stockerId: acc.stockerId,
            robloxUserId: uid,
            robloxUsername: acc.robloxUsername,
            label: acc.label,
            cookie: null,
            source,
            fp,
            status: nextStatus,
            lastValidatedAt: now,
          });
          pendingReports.push({
            robloxUserId: uid,
            cookieSource: source,
            cookieStatus: nextStatus,
            error: err.message,
          });
        } else {
          log(
            'WARN',
            `Gagal cek saldo sementara @${acc.robloxUsername}: ${err.message}`
          );
        }
      }
    }

    for (const uid of accountState.keys()) {
      if (!activeIds.has(uid)) accountState.delete(uid);
    }

    if (pendingReports.length > 0) {
      await apiPost(apiBase, bridgeKey, '/api/stocker/worker/sync', {
        workerId,
        workerLabel,
        includeAdminCookies: false,
        reports: pendingReports,
      });
    }

    lastSyncAt = Date.now();
  }

  while (!stopping) {
    try {
      if (Date.now() - lastSyncAt >= syncMs || lastSyncAt === 0) {
        await syncWithServer(lastSyncAt === 0);
      }

      const readyIds = Array.from(accountState.values())
        .filter((s) => s.status === 'valid' && Boolean(s.cookie))
        .map((s) => s.robloxUserId);

      if (readyIds.length === 0) {
        await sleep(pollMs);
        continue;
      }

      const claimRes = await apiPost(
        apiBase,
        bridgeKey,
        '/api/stocker/worker/claim',
        {
          workerId,
          workerLabel,
          readyRobloxUserIds: readyIds,
          leaseSeconds: 90,
        }
      );

      if (claimRes.recoveredCount > 0) {
        log(
          'WARN',
          `${claimRes.recoveredCount} job terputus dipindahkan ke WAITING_VERIFICATION (cek /admin).`
        );
      }

      const job = claimRes.job;
      if (!job) {
        await sleep(pollMs);
        continue;
      }

      const acct = accountState.get(String(job.stockerUserId));
      if (!acct || !acct.cookie) {
        await apiPost(
          apiBase,
          bridgeKey,
          '/api/stocker/worker/report',
          {
            jobId: job.jobId,
            action: 'failed',
            error: 'Cookie lokal akun Stocker tidak tersedia saat eksekusi.',
            cookieExpired: true,
          },
          { retries: 3 }
        );
        await sleep(pollMs);
        continue;
      }

      log(
        'SEND',
        `${job.orderId}: mengirim ${job.amount.toLocaleString('id-ID')} R$ ke @${job.receiverUsername} via @${job.stockerUsername} (percobaan #${job.attempts})...`
      );

      const result = await executeRobloxTransfer({
        cookie: acct.cookie,
        senderUserId: Number(job.stockerUserId),
        recipientUsername: job.receiverUsername,
        recipientUserId: job.receiverUserId,
        amount: job.amount,
        dailyUsedWib: Number(job.dailyUsedWib) || 0,
        monthlyUsedWib: Number(job.monthlyUsedWib) || 0,
        onProcessStart: async (transferRequestId) => {
          await apiPost(
            apiBase,
            bridgeKey,
            '/api/stocker/worker/report',
            {
              jobId: job.jobId,
              action: 'process_started',
              robloxTransferId: transferRequestId,
            },
            { retries: 2 }
          );
        },
      });

      const reportAction =
        result.outcome === 'COMPLETED'
          ? 'completed'
          : result.outcome === 'RETRYABLE'
            ? 'retryable'
            : result.outcome === 'WAITING_VERIFICATION'
              ? 'waiting_verification'
              : 'failed';

      await apiPost(
        apiBase,
        bridgeKey,
        '/api/stocker/worker/report',
        {
          jobId: job.jobId,
          action: reportAction,
          robloxTransferId: result.transferId || null,
          receiverUserId: result.receiverUserId
            ? String(result.receiverUserId)
            : null,
          error: result.error || null,
          cookieExpired: Boolean(result.cookieExpired),
          challengeRequired: Boolean(result.challengeRequired),
          liveBalanceAfter:
            typeof result.liveBalanceAfter === 'number'
              ? result.liveBalanceAfter
              : null,
        },
        { retries: 3 }
      );

      if (result.outcome === 'COMPLETED') {
        log(
          'DONE',
          `${job.orderId} SUKSES! ${job.amount.toLocaleString('id-ID')} R$ -> @${job.receiverUsername} (Ref: ${result.transferId || '-'})`
        );
      } else if (result.outcome === 'WAITING_VERIFICATION') {
        log(
          'WAIT',
          `${job.orderId} MENUNGGU VERIFIKASI (Ref: ${result.transferId || '-'}): ${result.error}`
        );
        if (result.challengeRequired) {
          acct.status = 'challenge_required';
          acct.cookie = null;
        }
      } else if (result.outcome === 'RETRYABLE') {
        log('RETRY', `${job.orderId} dijadwalkan ulang: ${result.error}`);
      } else {
        log('FAIL', `${job.orderId} GAGAL: ${result.error}`);
        if (result.cookieExpired) {
          acct.status = 'expired';
          acct.cookie = null;
        }
      }

      await sleep(delayBetweenMs);
    } catch (err) {
      log('ERROR', `Loop worker: ${err?.message || err}`);
      await sleep(Math.max(pollMs, 5000));
    }
  }

  log('INFO', 'Worker berhenti dengan bersih.');
}

main().catch((err) => {
  log('FATAL', err?.stack || err?.message || String(err));
  process.exit(1);
});
