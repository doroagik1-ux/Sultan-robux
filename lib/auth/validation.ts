export interface PasswordStrengthResult {
  score: 0 | 1 | 2 | 3 | 4;
  label: 'Sangat Lemah' | 'Lemah' | 'Sedang' | 'Kuat';
  checks: {
    minLength: boolean;
    hasLetter: boolean;
    hasNumber: boolean;
    hasUpperOrSymbol: boolean;
  };
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function validateEmail(email: string): { valid: boolean; error: string | null } {
  const clean = email.trim();
  if (!clean) {
    return { valid: false, error: 'Alamat email wajib diisi.' };
  }
  if (!EMAIL_REGEX.test(clean)) {
    return { valid: false, error: 'Format alamat email tidak valid.' };
  }
  return { valid: true, error: null };
}

export function evaluatePasswordStrength(password: string): PasswordStrengthResult {
  const checks = {
    minLength: password.length >= 8,
    hasLetter: /[a-zA-Z]/.test(password),
    hasNumber: /\d/.test(password),
    hasUpperOrSymbol: /[A-Z]/.test(password) || /[^a-zA-Z0-9]/.test(password),
  };

  let raw = 0;
  if (password.length >= 6) raw += 1;
  if (checks.minLength) raw += 1;
  if (checks.hasLetter && checks.hasNumber) raw += 1;
  if (checks.hasUpperOrSymbol && checks.minLength) raw += 1;

  const score = Math.min(4, raw) as 0 | 1 | 2 | 3 | 4;
  const label: PasswordStrengthResult['label'] =
    score <= 1 ? 'Sangat Lemah' : score === 2 ? 'Lemah' : score === 3 ? 'Sedang' : 'Kuat';

  return { score, label, checks };
}

export function validateRegisterInput(input: {
  displayName: string;
  email: string;
  password: string;
  confirmPassword: string;
}): { valid: boolean; error: string | null } {
  if (input.displayName.trim().length < 2) {
    return { valid: false, error: 'Nama tampilan minimal 2 karakter.' };
  }
  const emailCheck = validateEmail(input.email);
  if (!emailCheck.valid) return emailCheck;
  if (input.password.length < 6) {
    return { valid: false, error: 'Password minimal 6 karakter.' };
  }
  if (input.password !== input.confirmPassword) {
    return { valid: false, error: 'Konfirmasi password tidak cocok.' };
  }
  return { valid: true, error: null };
}
