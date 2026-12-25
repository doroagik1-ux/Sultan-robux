'use client';

import React, { useMemo, useState } from 'react';
import Image from 'next/image';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  LogIn,
  Mail,
  ShieldCheck,
  User,
  UserPlus,
} from 'lucide-react';
import { useAuth } from '@/lib/auth/context';
import { useStore } from '@/lib/store/context';
import { evaluatePasswordStrength } from '@/lib/auth/validation';
import type { AuthMode } from '@/lib/types';

function GoogleBrandMark() {
  return (
    <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.56-5.15 3.56-8.65Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.07 7.93-2.9l-3.87-3a7.17 7.17 0 0 1-10.67-3.77H1.39v3.09A12 12 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.39 14.33A7.2 7.2 0 0 1 5.01 12c0-.81.14-1.6.38-2.33V6.58H1.39a12 12 0 0 0 0 10.84l4-3.09Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.76 0 3.34.61 4.59 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.39 6.58l4 3.09A7.17 7.17 0 0 1 12 4.75Z"
      />
    </svg>
  );
}

export function AuthView() {
  const {
    signInWithEmail,
    signUpWithEmail,
    signInWithGoogle,
    requestPasswordReset,
  } = useAuth();
  const {
    authMode,
    setAuthMode,
    authReturnScreen,
    completeAuthRedirect,
    goAdmin,
    showToast,
  } = useStore();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const errParam = new URLSearchParams(window.location.search).get('error');
    if (errParam === 'cancelled') {
      return 'Login dengan Google dibatalkan. Kamu bisa coba lagi kapan saja.';
    }
    if (errParam === 'state_mismatch') {
      return 'Sesi login Google kedaluwarsa. Silakan klik Masuk dengan Google lagi.';
    }
    if (errParam === 'google_not_configured') {
      return 'Login Google sedang dalam penyiapan. Silakan masuk dengan email terlebih dahulu.';
    }
    if (
      errParam === 'auth_callback_failed' ||
      errParam === 'google_exchange_failed'
    ) {
      return 'Login Google belum berhasil diproses. Silakan klik Masuk dengan Google kembali.';
    }
    return null;
  });
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const passwordStrength = useMemo(
    () => evaluatePasswordStrength(password),
    [password]
  );

  const switchMode = (next: AuthMode) => {
    setAuthMode(next);
    setErrorMsg(null);
    setSuccessMsg(null);
    if (typeof window !== 'undefined') {
      window.history.replaceState(
        null,
        '',
        next === 'register' ? '/register' : '/login'
      );
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    const res = await signInWithEmail(email, password);
    setSubmitting(false);

    if (!res.ok) {
      setErrorMsg(res.error ?? 'Gagal masuk ke akun.');
      return;
    }

    showToast(res.message ?? 'Berhasil masuk!', 'success');
    if (res.user?.role === 'admin') {
      goAdmin();
    } else {
      completeAuthRedirect();
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    const res = await signUpWithEmail({
      displayName,
      email,
      password,
      confirmPassword,
    });
    setSubmitting(false);

    if (!res.ok) {
      setErrorMsg(res.error ?? 'Pendaftaran gagal.');
      return;
    }

    if (res.requiresEmailVerification) {
      setSuccessMsg(
        res.message ??
          'Pendaftaran berhasil! Cek email kamu untuk verifikasi akun.'
      );
      return;
    }

    showToast(res.message ?? 'Akun berhasil dibuat!', 'success');
    completeAuthRedirect();
  };

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    const res = await requestPasswordReset(email);
    setSubmitting(false);

    if (!res.ok) {
      setErrorMsg(res.error ?? 'Gagal mengirim tautan reset password.');
      return;
    }
    setSuccessMsg(
      res.message ?? 'Tautan reset password telah dikirim ke email kamu.'
    );
  };

  const handleGoogleSignIn = async () => {
    setSubmitting(true);
    setGoogleLoading(true);
    setErrorMsg(null);
    const nextPath = authReturnScreen === 'admin' ? '/admin' : '/';
    const res = await signInWithGoogle(nextPath);

    if (!res.ok) {
      setSubmitting(false);
      setGoogleLoading(false);
      setErrorMsg(res.error ?? 'Gagal masuk dengan Google.');
      return;
    }

    showToast('Mengalihkan ke halaman login Google...', 'info');
  };

  const heading =
    authMode === 'register'
      ? 'Buat Akun Baru'
      : authMode === 'reset'
        ? 'Lupa Password?'
        : 'Selamat Datang Kembali';

  const subtitle =
    authMode === 'register'
      ? 'Daftar untuk mulai belanja Robux lebih cepat'
      : authMode === 'reset'
        ? 'Masukkan email kamu untuk menerima link reset'
        : 'Masuk untuk melanjutkan belanja Robux';

  return (
    <div className="min-h-[calc(100dvh-7rem)] flex flex-col items-center justify-center py-6 sm:py-10 px-1">
      <div className="w-full max-w-[420px] space-y-5">
        {/* Centered Logo & Greeting */}
        <div className="text-center space-y-2.5">
          <div className="flex justify-center">
            <Image
              src="/sultan-store-logo.png"
              alt="Sultan Store"
              width={1024}
              height={409}
              priority
              className="w-[240px] sm:w-[265px] h-auto object-contain drop-shadow-[0_8px_18px_rgba(15,23,42,0.14)]"
            />
          </div>
          <div className="space-y-1 pt-1">
            <h1 className="text-[24px] sm:text-[27px] font-extrabold tracking-tight text-slate-900 leading-tight">
              {heading}
            </h1>
            <p className="text-sm font-medium text-slate-500">{subtitle}</p>
          </div>
        </div>

        {/* Alerts */}
        {errorMsg && (
          <div
            role="alert"
            data-testid="auth-error-alert"
            className="rounded-2xl bg-rose-50 border border-rose-200 px-4 py-3 flex items-start gap-2.5 text-rose-700"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <p className="text-xs sm:text-sm font-semibold leading-snug">
              {errorMsg}
            </p>
          </div>
        )}

        {successMsg && (
          <div
            role="status"
            data-testid="auth-success-alert"
            className="rounded-2xl bg-emerald-50 border border-emerald-200 px-4 py-3 flex items-start gap-2.5 text-emerald-800"
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <p className="text-xs sm:text-sm font-semibold leading-snug">
              {successMsg}
            </p>
          </div>
        )}

        {/* LOGIN */}
        {authMode === 'login' && (
          <form onSubmit={handleLoginSubmit} className="space-y-4" noValidate>
            <div className="glass-card rounded-[24px] p-5 space-y-3.5">
              <div>
                <label
                  htmlFor="auth-login-email"
                  className="block text-[13px] font-bold text-slate-800 mb-1.5"
                >
                  Email
                </label>
                <div className="rounded-2xl bg-[#F1F5FA] border border-slate-200/70 px-3.5 py-3 flex items-center gap-2.5 focus-within:ring-2 focus-within:ring-blue-500 focus-within:bg-white transition-colors">
                  <Mail className="w-4 h-4 text-slate-500 shrink-0" strokeWidth={1.9} />
                  <input
                    id="auth-login-email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Masukkan email kamu"
                    className="w-full bg-transparent text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="auth-login-password"
                  className="block text-[13px] font-bold text-slate-800 mb-1.5"
                >
                  Password
                </label>
                <div className="rounded-2xl bg-[#F1F5FA] border border-slate-200/70 px-3.5 py-3 flex items-center gap-2.5 focus-within:ring-2 focus-within:ring-blue-500 focus-within:bg-white transition-colors">
                  <Lock className="w-4 h-4 text-slate-500 shrink-0" strokeWidth={1.9} />
                  <input
                    id="auth-login-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Masukkan password"
                    className="w-full bg-transparent text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={
                      showPassword ? 'Sembunyikan password' : 'Lihat password'
                    }
                    className="text-slate-500 hover:text-slate-800 cursor-pointer"
                  >
                    {showPassword ? (
                      <Eye className="w-4 h-4" strokeWidth={1.9} />
                    ) : (
                      <EyeOff className="w-4 h-4" strokeWidth={1.9} />
                    )}
                  </button>
                </div>
              </div>

              <div className="flex justify-end pt-0.5">
                <button
                  type="button"
                  onClick={() => switchMode('reset')}
                  className="text-[13px] font-bold text-[#1C6EF2] hover:underline cursor-pointer"
                >
                  Lupa Password?
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              data-testid="auth-login-submit"
              className="w-full btn-primary-blue h-[52px] rounded-full text-white text-[15px] font-extrabold flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Memproses...</span>
                </>
              ) : (
                <>
                  <LogIn className="w-[18px] h-[18px]" strokeWidth={2.2} />
                  <span>Masuk</span>
                </>
              )}
            </button>
          </form>
        )}

        {/* REGISTER */}
        {authMode === 'register' && (
          <form onSubmit={handleRegisterSubmit} className="space-y-4" noValidate>
            <div className="glass-card rounded-[24px] p-5 space-y-3.5">
              <div>
                <label
                  htmlFor="auth-reg-name"
                  className="block text-[13px] font-bold text-slate-800 mb-1.5"
                >
                  Nama
                </label>
                <div className="rounded-2xl bg-[#F1F5FA] border border-slate-200/70 px-3.5 py-3 flex items-center gap-2.5 focus-within:ring-2 focus-within:ring-blue-500 focus-within:bg-white transition-colors">
                  <User className="w-4 h-4 text-slate-500 shrink-0" strokeWidth={1.9} />
                  <input
                    id="auth-reg-name"
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Masukkan nama kamu"
                    className="w-full bg-transparent text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="auth-reg-email"
                  className="block text-[13px] font-bold text-slate-800 mb-1.5"
                >
                  Email
                </label>
                <div className="rounded-2xl bg-[#F1F5FA] border border-slate-200/70 px-3.5 py-3 flex items-center gap-2.5 focus-within:ring-2 focus-within:ring-blue-500 focus-within:bg-white transition-colors">
                  <Mail className="w-4 h-4 text-slate-500 shrink-0" strokeWidth={1.9} />
                  <input
                    id="auth-reg-email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Masukkan email kamu"
                    className="w-full bg-transparent text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="auth-reg-password"
                  className="block text-[13px] font-bold text-slate-800 mb-1.5"
                >
                  Password
                </label>
                <div className="rounded-2xl bg-[#F1F5FA] border border-slate-200/70 px-3.5 py-3 flex items-center gap-2.5 focus-within:ring-2 focus-within:ring-blue-500 focus-within:bg-white transition-colors">
                  <Lock className="w-4 h-4 text-slate-500 shrink-0" strokeWidth={1.9} />
                  <input
                    id="auth-reg-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimal 6 karakter"
                    className="w-full bg-transparent text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={
                      showPassword ? 'Sembunyikan password' : 'Lihat password'
                    }
                    className="text-slate-500 hover:text-slate-800 cursor-pointer"
                  >
                    {showPassword ? (
                      <Eye className="w-4 h-4" strokeWidth={1.9} />
                    ) : (
                      <EyeOff className="w-4 h-4" strokeWidth={1.9} />
                    )}
                  </button>
                </div>

                {password.length > 0 && (
                  <div className="mt-2 space-y-1">
                    <div className="flex items-center justify-between text-[11px] font-bold">
                      <span className="text-slate-400">Kekuatan Password</span>
                      <span
                        className={
                          passwordStrength.score >= 4
                            ? 'text-emerald-600'
                            : passwordStrength.score === 3
                              ? 'text-[#1C6EF2]'
                              : 'text-amber-600'
                        }
                      >
                        {passwordStrength.label}
                      </span>
                    </div>
                    <div className="grid grid-cols-4 gap-1">
                      {[1, 2, 3, 4].map((seg) => (
                        <div
                          key={seg}
                          className={`h-1 rounded-full ${
                            seg <= passwordStrength.score
                              ? passwordStrength.score >= 4
                                ? 'bg-emerald-500'
                                : passwordStrength.score === 3
                                  ? 'bg-[#1C6EF2]'
                                  : 'bg-amber-400'
                              : 'bg-slate-200'
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div>
                <label
                  htmlFor="auth-reg-confirm"
                  className="block text-[13px] font-bold text-slate-800 mb-1.5"
                >
                  Konfirmasi Password
                </label>
                <div className="rounded-2xl bg-[#F1F5FA] border border-slate-200/70 px-3.5 py-3 flex items-center gap-2.5 focus-within:ring-2 focus-within:ring-blue-500 focus-within:bg-white transition-colors">
                  <Lock className="w-4 h-4 text-slate-500 shrink-0" strokeWidth={1.9} />
                  <input
                    id="auth-reg-confirm"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Ulangi password"
                    className="w-full bg-transparent text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              data-testid="auth-register-submit"
              className="w-full btn-primary-blue h-[52px] rounded-full text-white text-[15px] font-extrabold flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Mendaftarkan...</span>
                </>
              ) : (
                <>
                  <UserPlus className="w-[18px] h-[18px]" strokeWidth={2.2} />
                  <span>Daftar</span>
                </>
              )}
            </button>
          </form>
        )}

        {/* RESET PASSWORD */}
        {authMode === 'reset' && (
          <form onSubmit={handleResetSubmit} className="space-y-4" noValidate>
            <div className="glass-card rounded-[24px] p-5 space-y-3">
              <div>
                <label
                  htmlFor="auth-reset-email"
                  className="block text-[13px] font-bold text-slate-800 mb-1.5"
                >
                  Email
                </label>
                <div className="rounded-2xl bg-[#F1F5FA] border border-slate-200/70 px-3.5 py-3 flex items-center gap-2.5 focus-within:ring-2 focus-within:ring-blue-500 focus-within:bg-white transition-colors">
                  <Mail className="w-4 h-4 text-slate-500 shrink-0" strokeWidth={1.9} />
                  <input
                    id="auth-reset-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Masukkan email terdaftar"
                    className="w-full bg-transparent text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full btn-primary-blue h-[52px] rounded-full text-white text-[15px] font-extrabold flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Mengirim...</span>
                </>
              ) : (
                <span>Kirim Link Reset</span>
              )}
            </button>
          </form>
        )}

        {/* Divider + Google OAuth Button */}
        {authMode !== 'reset' && (
          <div className="space-y-4">
            <div className="relative flex items-center justify-center">
              <div
                aria-hidden="true"
                className="absolute inset-x-2 top-1/2 h-px bg-slate-300/60"
              />
              <span className="relative bg-[#EFF5FF] px-3.5 text-xs font-medium text-slate-500">
                {authMode === 'register'
                  ? 'atau daftar dengan'
                  : 'atau masuk dengan'}
              </span>
            </div>

            <button
              type="button"
              onClick={() => void handleGoogleSignIn()}
              disabled={submitting}
              data-testid="auth-google-btn"
              className="w-full h-[52px] rounded-full bg-white hover:bg-slate-50 border border-slate-200/90 shadow-[0_6px_18px_-8px_rgba(15,23,42,0.12)] text-slate-800 text-[15px] font-bold flex items-center justify-center gap-2.5 transition-colors disabled:opacity-60 cursor-pointer"
            >
              {googleLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-[#1C6EF2]" />
                  <span>Menghubungkan ke Google...</span>
                </>
              ) : (
                <>
                  <GoogleBrandMark />
                  <span>
                    {authMode === 'register'
                      ? 'Daftar dengan Google'
                      : 'Masuk dengan Google'}
                  </span>
                </>
              )}
            </button>
          </div>
        )}

        {/* Bottom Switch Link */}
        <p className="text-center text-sm font-medium text-slate-600 pt-1">
          {authMode === 'login' ? (
            <>
              Belum punya akun?{' '}
              <button
                type="button"
                data-testid="auth-switch-register"
                onClick={() => switchMode('register')}
                className="font-extrabold text-[#1C6EF2] hover:underline cursor-pointer"
              >
                Daftar sekarang
              </button>
            </>
          ) : authMode === 'register' ? (
            <>
              Sudah punya akun?{' '}
              <button
                type="button"
                data-testid="auth-switch-login"
                onClick={() => switchMode('login')}
                className="font-extrabold text-[#1C6EF2] hover:underline cursor-pointer"
              >
                Masuk sekarang
              </button>
            </>
          ) : (
            <>
              Ingat password kamu?{' '}
              <button
                type="button"
                onClick={() => switchMode('login')}
                className="font-extrabold text-[#1C6EF2] hover:underline cursor-pointer"
              >
                Kembali ke Masuk
              </button>
            </>
          )}
        </p>

        {/* Bottom Security Badge */}
        <div className="flex flex-col items-center gap-2.5 pt-1">
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/80 border border-slate-200/70 shadow-2xs text-xs font-semibold text-slate-700">
            <ShieldCheck className="w-4 h-4 text-slate-800" strokeWidth={1.9} />
            <span>Login aman dan terlindungi</span>
          </div>
        </div>
      </div>
    </div>
  );
}
