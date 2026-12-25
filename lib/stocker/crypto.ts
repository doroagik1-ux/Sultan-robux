import crypto from 'node:crypto';

const BLOB_PREFIX = 'v1';
const IV_BYTES = 12;
const TAG_BYTES = 16;

// Printable non-whitespace ASCII, strictly forbidding ';', '\r', '\n', and spaces to prevent header injection.
const SAFE_COOKIE_VALUE_RE = /^[^\s;\x00-\x1f\x7f]{16,4096}$/;

export class StockerCookieValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'StockerCookieValidationError';
  }
}

export class StockerCryptoConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'StockerCryptoConfigError';
  }
}

/**
 * Extracts and validates the raw `.ROBLOSECURITY` value from pasted input
 * (accepting either raw value or `.ROBLOSECURITY=...`, optionally wrapped in quotes).
 */
export function normalizeRoblosecurityCookie(raw: string | null | undefined): string {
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
    throw new StockerCookieValidationError(
      'Cookie .ROBLOSECURITY wajib diisi.'
    );
  }
  if (value.length > 4096) {
    throw new StockerCookieValidationError(
      'Cookie .ROBLOSECURITY terlalu panjang atau tidak valid.'
    );
  }
  if (!SAFE_COOKIE_VALUE_RE.test(value)) {
    throw new StockerCookieValidationError(
      'Format cookie .ROBLOSECURITY tidak valid (pastikan hanya menyalin isi Value tanpa spasi/baris baru).'
    );
  }
  return value;
}

/**
 * Derives a 32-byte AES-256 key from `STOCKER_COOKIE_ENCRYPTION_KEY`.
 * Accepts either a 64-char hex string (exact 32 bytes) or a >= 32-char UTF-8 secret
 * hashed via SHA-256 with a domain separator.
 */
function resolveEncryptionKey(explicitKey?: string): Buffer {
  const raw = (explicitKey ?? process.env.STOCKER_COOKIE_ENCRYPTION_KEY ?? '').trim();
  if (!raw) {
    throw new StockerCryptoConfigError(
      'Variabel server STOCKER_COOKIE_ENCRYPTION_KEY belum diatur. Tambahkan 64 karakter hex di environment server.'
    );
  }
  if (/^[0-9a-fA-F]{64}$/.test(raw)) {
    return Buffer.from(raw, 'hex');
  }
  if (raw.length < 32) {
    throw new StockerCryptoConfigError(
      'STOCKER_COOKIE_ENCRYPTION_KEY terlalu pendek (minimal 32 karakter atau 64 karakter hex).'
    );
  }
  return crypto
    .createHash('sha256')
    .update(`sultan-stocker-cookie-v1:${raw}`, 'utf8')
    .digest();
}

export function isStockerCryptoConfigured(explicitKey?: string): boolean {
  try {
    resolveEncryptionKey(explicitKey);
    return true;
  } catch {
    return false;
  }
}

export function encryptStockerCookie(
  plaintextCookie: string,
  explicitKey?: string
): string {
  const normalized = normalizeRoblosecurityCookie(plaintextCookie);
  const key = resolveEncryptionKey(explicitKey);
  const iv = crypto.randomBytes(IV_BYTES);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv, {
    authTagLength: TAG_BYTES,
  });
  const encrypted = Buffer.concat([
    cipher.update(normalized, 'utf8'),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return [
    BLOB_PREFIX,
    iv.toString('base64url'),
    tag.toString('base64url'),
    encrypted.toString('base64url'),
  ].join(':');
}

export function decryptStockerCookie(
  encryptedBlob: string,
  explicitKey?: string
): string {
  const raw = String(encryptedBlob ?? '').trim();
  const parts = raw.split(':');
  if (parts.length !== 4 || parts[0] !== BLOB_PREFIX) {
    throw new Error('Format ciphertext cookie tidak valid.');
  }
  const key = resolveEncryptionKey(explicitKey);
  const iv = Buffer.from(parts[1], 'base64url');
  const tag = Buffer.from(parts[2], 'base64url');
  const ciphertext = Buffer.from(parts[3], 'base64url');
  if (iv.length !== IV_BYTES || tag.length !== TAG_BYTES || ciphertext.length === 0) {
    throw new Error('Metadata enkripsi cookie rusak.');
  }
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv, {
    authTagLength: TAG_BYTES,
  });
  decipher.setAuthTag(tag);
  const decrypted = Buffer.concat([
    decipher.update(ciphertext),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}

/**
 * Computes a short, non-reversible fingerprint so workers can detect when a
 * cookie was rotated in `/admin` without ever exposing plaintext values in logs.
 */
export function computeCookieFingerprint(plaintextCookie: string): string {
  return crypto
    .createHash('sha256')
    .update(`cookie-fp:${plaintextCookie}`, 'utf8')
    .digest('hex')
    .slice(0, 16);
}
