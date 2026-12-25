import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';
import {
  computeCookieFingerprint,
  decryptStockerCookie,
  encryptStockerCookie,
  isStockerCryptoConfigured,
  normalizeRoblosecurityCookie,
  StockerCookieValidationError,
} from './crypto.ts';
import {
  classifyProcessTransferFailure,
  classifyRobloxTransferFailure,
} from './worker-setup.ts';
import { executeRobloxTransfer } from '../../scripts/stocker-worker/roblox-transfer-client.mjs';

const TEST_HEX_KEY = crypto.randomBytes(32).toString('hex');
const SAMPLE_COOKIE =
  '_|WARNING:-DO-NOT-SHARE-THIS.--Sharing-this-will-allow-someone-to-log-in-as-you.|_TESTTOKEN1234567890';

function mockResponse(
  status: number,
  body: unknown,
  headersObj: Record<string, string> = {}
): Response {
  const hdrs = new Headers(headersObj);
  const text = typeof body === 'string' ? body : JSON.stringify(body);
  return {
    status,
    ok: status >= 200 && status < 300,
    headers: hdrs,
    async text() {
      return text;
    },
    async json() {
      return JSON.parse(text);
    },
  } as unknown as Response;
}

test('normalizeRoblosecurityCookie strips prefix/quotes and rejects header injection', () => {
  assert.equal(
    normalizeRoblosecurityCookie(` ".ROBLOSECURITY=${SAMPLE_COOKIE}" `),
    SAMPLE_COOKIE
  );
  assert.throws(
    () => normalizeRoblosecurityCookie(''),
    StockerCookieValidationError
  );
  assert.throws(
    () => normalizeRoblosecurityCookie('short'),
    StockerCookieValidationError
  );
  assert.throws(
    () => normalizeRoblosecurityCookie(`${SAMPLE_COOKIE}; injected=1`),
    StockerCookieValidationError
  );
  assert.throws(
    () => normalizeRoblosecurityCookie(`${SAMPLE_COOKIE}\r\nX-Evil: 1`),
    StockerCookieValidationError
  );
});

test('encryptStockerCookie / decryptStockerCookie round-trips via AES-256-GCM and detects tampering', () => {
  assert.equal(isStockerCryptoConfigured(TEST_HEX_KEY), true);
  assert.equal(isStockerCryptoConfigured('short-key'), false);

  const encrypted = encryptStockerCookie(SAMPLE_COOKIE, TEST_HEX_KEY);
  assert.ok(encrypted.startsWith('v1:'));
  assert.equal(encrypted.includes(SAMPLE_COOKIE), false);

  const decrypted = decryptStockerCookie(encrypted, TEST_HEX_KEY);
  assert.equal(decrypted, SAMPLE_COOKIE);

  // Tamper ciphertext -> GCM auth tag verification must throw
  const parts = encrypted.split(':');
  parts[3] = `${parts[3].slice(0, -2)}AA`;
  assert.throws(() => decryptStockerCookie(parts.join(':'), TEST_HEX_KEY));

  // Wrong key -> must throw
  const wrongKey = crypto.randomBytes(32).toString('hex');
  assert.throws(() => decryptStockerCookie(encrypted, wrongKey));

  const fp1 = computeCookieFingerprint(SAMPLE_COOKIE);
  const fp2 = computeCookieFingerprint(SAMPLE_COOKIE);
  assert.equal(fp1.length, 16);
  assert.equal(fp1, fp2);
});

test('classifyRobloxTransferFailure & classifyProcessTransferFailure enforce anti-double-send outcomes', () => {
  assert.equal(
    classifyRobloxTransferFailure({ status: 401, message: 'Unauthorized' }).outcome,
    'FAILED'
  );
  assert.equal(
    classifyRobloxTransferFailure({ status: 429, message: 'Too Many Requests' })
      .outcome,
    'RETRYABLE'
  );
  assert.equal(
    classifyRobloxTransferFailure({
      status: 400,
      message: 'Insufficient funds',
    }).outcome,
    'FAILED'
  );

  // Process-transfer uncertain errors MUST become WAITING_VERIFICATION
  assert.equal(
    classifyProcessTransferFailure({
      kind: 'api_error',
      apiError: { status: 503, message: 'Service Unavailable' },
    }).outcome,
    'WAITING_VERIFICATION'
  );
  assert.equal(
    classifyProcessTransferFailure({
      kind: 'unknown',
      errorName: 'AbortError',
    }).outcome,
    'WAITING_VERIFICATION'
  );
  assert.equal(
    classifyProcessTransferFailure({
      kind: 'challenge',
    }).outcome,
    'WAITING_VERIFICATION'
  );
  // Explicit 4xx or success:false is a clear rejection -> FAILED
  assert.equal(
    classifyProcessTransferFailure({
      kind: 'api_error',
      apiError: {
        status: 200,
        message: 'ditolak',
        body: { success: false, errorMessage: 'Insufficient funds' },
      },
    }).outcome,
    'FAILED'
  );
});

test('executeRobloxTransfer runs limits -> CSRF -> initiate -> onProcessStart -> process (0% fee)', async () => {
  const calls: Array<{ url: string; method?: string }> = [];
  let processStartRef: string | null = null;

  const mockFetch = (async (
    input: string | URL | Request,
    opts?: RequestInit
  ): Promise<Response> => {
    const url = String(input);
    calls.push({ url, method: opts?.method });
    if (url.includes('/user-transfer-limit')) {
      return mockResponse(200, {
        perTransferLimit: 5000,
        dailyLimit: 10000,
        monthlyLimit: 50000,
      });
    }
    if (url.includes('/authentication-ticket')) {
      return mockResponse(403, {}, { 'x-csrf-token': 'csrf-abc-123' });
    }
    if (url.includes('/initiate-transfer')) {
      return mockResponse(200, {
        transferRequestId: 'RXT-777',
        robuxTransfer: { transferId: 99911 },
        senderRobuxBalance: 1500,
        minimumTransferAmount: 10,
        maximumTransferAmount: 5000,
      });
    }
    if (url.includes('/process-transfer/RXT-777')) {
      return mockResponse(200, { success: true });
    }
    throw new Error(`Unexpected URL: ${url}`);
  }) as typeof fetch;

  const res = await executeRobloxTransfer({
    cookie: SAMPLE_COOKIE,
    senderUserId: 555,
    recipientUsername: 'Roblox',
    recipientUserId: 1,
    amount: 100,
    dailyUsedWib: 200,
    monthlyUsedWib: 1000,
    fetchImpl: mockFetch,
    onProcessStart: async (ref: string) => {
      processStartRef = ref;
    },
  });

  assert.equal(res.outcome, 'COMPLETED');
  assert.equal(res.transferId, '99911');
  assert.equal(res.liveBalanceAfter, 1400);
  assert.equal(processStartRef, 'RXT-777');
  assert.equal(calls.length, 4);
});

test('executeRobloxTransfer escalates 403 challenge and process-transfer timeout to WAITING_VERIFICATION (no auto-retry/bypass)', async () => {
  // 1) 403 challenge on initiate -> WAITING_VERIFICATION with challengeRequired: true
  const challengeFetch = (async (
    input: string | URL | Request
  ): Promise<Response> => {
    const url = String(input);
    if (url.includes('/user-transfer-limit')) {
      return mockResponse(200, { perTransferLimit: 5000 });
    }
    if (url.includes('/authentication-ticket')) {
      return mockResponse(403, {}, { 'x-csrf-token': 'csrf-1' });
    }
    if (url.includes('/initiate-transfer')) {
      return mockResponse(
        403,
        { errors: [{ message: 'Challenge is required' }] },
        { 'rblx-challenge-id': 'chal-123', 'rblx-challenge-type': 'arkose' }
      );
    }
    throw new Error(`Unexpected URL: ${url}`);
  }) as typeof fetch;

  const chalRes = await executeRobloxTransfer({
    cookie: SAMPLE_COOKIE,
    senderUserId: 555,
    recipientUsername: 'Roblox',
    recipientUserId: 1,
    amount: 100,
    fetchImpl: challengeFetch,
    onProcessStart: undefined,
  });
  assert.equal(chalRes.outcome, 'WAITING_VERIFICATION');
  assert.equal(chalRes.challengeRequired, true);

  // 2) Network abort during process-transfer -> WAITING_VERIFICATION with transferRequestId preserved
  const abortFetch = (async (
    input: string | URL | Request
  ): Promise<Response> => {
    const url = String(input);
    if (url.includes('/user-transfer-limit')) {
      return mockResponse(200, { perTransferLimit: 5000 });
    }
    if (url.includes('/authentication-ticket')) {
      return mockResponse(403, {}, { 'x-csrf-token': 'csrf-2' });
    }
    if (url.includes('/initiate-transfer')) {
      return mockResponse(200, {
        transferRequestId: 'RXT-TIMEOUT-1',
        senderRobuxBalance: 1000,
        minimumTransferAmount: 10,
        maximumTransferAmount: 5000,
      });
    }
    if (url.includes('/process-transfer/RXT-TIMEOUT-1')) {
      const err = new Error('The operation was aborted');
      err.name = 'AbortError';
      throw err;
    }
    throw new Error(`Unexpected URL: ${url}`);
  }) as typeof fetch;

  const abortRes = await executeRobloxTransfer({
    cookie: SAMPLE_COOKIE,
    senderUserId: 555,
    recipientUsername: 'Roblox',
    recipientUserId: 1,
    amount: 100,
    fetchImpl: abortFetch,
    onProcessStart: undefined,
  });
  assert.equal(abortRes.outcome, 'WAITING_VERIFICATION');
  assert.equal(abortRes.transferId, 'RXT-TIMEOUT-1');
});

test('executeRobloxTransfer enforces daily/monthly/balance limits before touching process-transfer', async () => {
  let processCalled = false;
  const mockFetch = (async (
    input: string | URL | Request
  ): Promise<Response> => {
    const url = String(input);
    if (url.includes('/user-transfer-limit')) {
      return mockResponse(200, {
        perTransferLimit: 5000,
        dailyLimit: 500,
        monthlyLimit: 1000,
      });
    }
    if (url.includes('/process-transfer')) {
      processCalled = true;
    }
    throw new Error(`Should not have reached ${url}`);
  }) as typeof fetch;

  const res = await executeRobloxTransfer({
    cookie: SAMPLE_COOKIE,
    senderUserId: 555,
    recipientUsername: 'Roblox',
    recipientUserId: 1,
    amount: 200,
    dailyUsedWib: 400,
    fetchImpl: mockFetch,
    onProcessStart: undefined,
  });

  assert.equal(res.outcome, 'FAILED');
  assert.ok(res.error.toLowerCase().includes('harian'));
  assert.equal(processCalled, false);
});
