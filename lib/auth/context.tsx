'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import type { User as SupabaseUser } from '@supabase/supabase-js';
import { getSupabaseBrowserClient } from '../supabase/client';
import { validateEmail, validateRegisterInput } from './validation';
import type { AuthProviderMode, AuthUser } from '../types';

export interface AuthActionResult {
  ok: boolean;
  error?: string;
  message?: string;
  user?: AuthUser;
  requiresEmailVerification?: boolean;
}

interface SignUpPayload {
  displayName: string;
  email: string;
  password: string;
  confirmPassword: string;
  whatsapp?: string;
  robloxUsername?: string;
}

interface AuthContextValue {
  user: AuthUser | null;
  isAuthenticated: boolean;
  isAdmin: boolean;
  loading: boolean;
  providerMode: AuthProviderMode;
  signInWithEmail: (
    email: string,
    password: string
  ) => Promise<AuthActionResult>;
  signUpWithEmail: (payload: SignUpPayload) => Promise<AuthActionResult>;
  signInWithGoogle: (nextPath?: string) => Promise<AuthActionResult>;
  requestPasswordReset: (email: string) => Promise<AuthActionResult>;
  signOut: () => Promise<void>;
  updateAuthUserDisplay: (
    patch: Partial<Pick<AuthUser, 'displayName' | 'whatsapp' | 'robloxUsername'>>
  ) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function formatMemberSince(iso?: string): string {
  const date = iso ? new Date(iso) : new Date();
  if (Number.isNaN(date.getTime())) return '';
  const months = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'Mei',
    'Jun',
    'Jul',
    'Agu',
    'Sep',
    'Okt',
    'Nov',
    'Des',
  ];
  return `${months[date.getMonth()]} ${date.getFullYear()}`;
}

function mapSupabaseUser(sbUser: SupabaseUser): AuthUser {
  const appMeta = (sbUser.app_metadata ?? {}) as Record<string, unknown>;
  const userMeta = (sbUser.user_metadata ?? {}) as Record<string, unknown>;
  const role = appMeta.role === 'admin' ? 'admin' : 'customer';
  const email = sbUser.email ?? '';
  const displayName =
    (typeof userMeta.display_name === 'string' && userMeta.display_name) ||
    (typeof userMeta.full_name === 'string' && userMeta.full_name) ||
    (typeof userMeta.name === 'string' && userMeta.name) ||
    email.split('@')[0] ||
    'Member Sultan';

  const avatarUrl =
    (typeof userMeta.avatar_url === 'string' && userMeta.avatar_url) ||
    (typeof userMeta.picture === 'string' && userMeta.picture) ||
    undefined;

  const providers = Array.isArray(appMeta.providers) ? appMeta.providers : [];
  const isGoogle =
    appMeta.provider === 'google' || providers.includes('google');

  return {
    id: sbUser.id,
    email,
    displayName,
    role,
    whatsapp:
      typeof userMeta.whatsapp === 'string' ? userMeta.whatsapp : undefined,
    robloxUsername:
      typeof userMeta.roblox_username === 'string'
        ? userMeta.roblox_username
        : undefined,
    avatarUrl,
    provider: isGoogle ? 'google' : 'email',
    memberSince: formatMemberSince(sbUser.created_at),
  };
}

function isSameAuthUser(a: AuthUser | null, b: AuthUser | null): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return (
    a.id === b.id &&
    a.email === b.email &&
    a.role === b.role &&
    a.displayName === b.displayName &&
    a.whatsapp === b.whatsapp &&
    a.robloxUsername === b.robloxUsername &&
    a.avatarUrl === b.avatarUrl
  );
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const providerMode: AuthProviderMode = 'supabase';
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  const setUserDeduped = useCallback((next: AuthUser | null) => {
    setUser((prev) => (isSameAuthUser(prev, next) ? prev : next));
  }, []);

  useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      queueMicrotask(() => setLoading(false));
      return;
    }

    let active = true;
    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!active) return;
        setUserDeduped(
          data.session?.user ? mapSupabaseUser(data.session.user) : null
        );
        setLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setUserDeduped(null);
        setLoading(false);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      setUserDeduped(session?.user ? mapSupabaseUser(session.user) : null);
      setLoading(false);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [setUserDeduped]);

  const signInWithEmail = useCallback(
    async (email: string, password: string): Promise<AuthActionResult> => {
      const emailCheck = validateEmail(email);
      if (!emailCheck.valid) {
        return { ok: false, error: emailCheck.error ?? 'Email tidak valid.' };
      }
      if (!password) {
        return { ok: false, error: 'Password wajib diisi.' };
      }

      const supabase = getSupabaseBrowserClient();
      if (!supabase) {
        return {
          ok: false,
          error: 'Layanan login sedang tidak tersedia. Coba sebentar lagi.',
        };
      }

      const cleanEmail = email.trim().toLowerCase();
      const { data, error } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password,
      });

      if (error || !data.user) {
        return {
          ok: false,
          error:
            error?.message === 'Invalid login credentials'
              ? 'Email atau password salah. Periksa kembali akun kamu.'
              : 'Gagal masuk ke akun. Coba lagi sebentar.',
        };
      }

      const mapped = mapSupabaseUser(data.user);
      setUser(mapped);
      return {
        ok: true,
        user: mapped,
        message: `Selamat datang kembali, ${mapped.displayName}!`,
      };
    },
    []
  );

  const signUpWithEmail = useCallback(
    async (payload: SignUpPayload): Promise<AuthActionResult> => {
      const check = validateRegisterInput(payload);
      if (!check.valid) {
        return {
          ok: false,
          error: check.error ?? 'Data pendaftaran belum lengkap.',
        };
      }

      const supabase = getSupabaseBrowserClient();
      if (!supabase) {
        return {
          ok: false,
          error:
            'Layanan pendaftaran sedang tidak tersedia. Coba sebentar lagi.',
        };
      }

      const cleanEmail = payload.email.trim().toLowerCase();
      const cleanName = payload.displayName.trim();
      const redirectTo =
        typeof window !== 'undefined'
          ? `${window.location.origin}/auth/callback?next=/`
          : undefined;

      const { data, error } = await supabase.auth.signUp({
        email: cleanEmail,
        password: payload.password,
        options: {
          emailRedirectTo: redirectTo,
          data: {
            display_name: cleanName,
            whatsapp: payload.whatsapp?.trim() ?? '',
            roblox_username: payload.robloxUsername?.trim() ?? '',
          },
        },
      });

      if (error) {
        return {
          ok: false,
          error:
            error.message.toLowerCase().includes('already registered')
              ? 'Email ini sudah terdaftar. Silakan masuk atau reset password.'
              : 'Pendaftaran belum berhasil. Periksa data kamu lalu coba lagi.',
        };
      }

      if (data.user && data.session) {
        const mapped = mapSupabaseUser(data.user);
        setUser(mapped);
        return {
          ok: true,
          user: mapped,
          message: `Akun ${mapped.displayName} berhasil dibuat!`,
        };
      }

      return {
        ok: true,
        requiresEmailVerification: true,
        message:
          'Pendaftaran berhasil! Cek inbox email kamu untuk link verifikasi akun.',
      };
    },
    []
  );

  const signInWithGoogle = useCallback(
    async (nextPath = '/'): Promise<AuthActionResult> => {
      if (typeof window !== 'undefined') {
        window.location.assign(
          `/api/auth/google?next=${encodeURIComponent(nextPath)}`
        );
      }
      return { ok: true, message: 'Mengalihkan ke login Google...' };
    },
    []
  );

  const requestPasswordReset = useCallback(
    async (email: string): Promise<AuthActionResult> => {
      const check = validateEmail(email);
      if (!check.valid) {
        return { ok: false, error: check.error ?? 'Email tidak valid.' };
      }

      const supabase = getSupabaseBrowserClient();
      if (!supabase) {
        return {
          ok: false,
          error: 'Layanan reset password sedang tidak tersedia.',
        };
      }

      const redirectTo =
        typeof window !== 'undefined'
          ? `${window.location.origin}/auth/callback?next=/login`
          : undefined;
      const { error } = await supabase.auth.resetPasswordForEmail(
        email.trim().toLowerCase(),
        { redirectTo }
      );
      if (error) {
        return {
          ok: false,
          error: 'Gagal mengirim tautan reset password. Coba sebentar lagi.',
        };
      }

      return {
        ok: true,
        message: `Jika email ${email.trim()} terdaftar, link reset password sudah dikirim ke inbox kamu.`,
      };
    },
    []
  );

  const signOut = useCallback(async () => {
    const supabase = getSupabaseBrowserClient();
    if (supabase) {
      await supabase.auth.signOut();
    }
    setUser(null);
  }, []);

  const updateAuthUserDisplay = useCallback(
    (
      patch: Partial<
        Pick<AuthUser, 'displayName' | 'whatsapp' | 'robloxUsername'>
      >
    ) => {
      setUser((prev) => (prev ? { ...prev, ...patch } : prev));
    },
    []
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isAuthenticated: Boolean(user),
      isAdmin: user?.role === 'admin',
      loading,
      providerMode,
      signInWithEmail,
      signUpWithEmail,
      signInWithGoogle,
      requestPasswordReset,
      signOut,
      updateAuthUserDisplay,
    }),
    [
      user,
      loading,
      providerMode,
      signInWithEmail,
      signUpWithEmail,
      signInWithGoogle,
      requestPasswordReset,
      signOut,
      updateAuthUserDisplay,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
