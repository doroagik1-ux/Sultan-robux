'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  BadgeCheck,
  CheckCircle2,
  ExternalLink,
  Loader2,
  RefreshCw,
  Search,
  UserCheck,
} from 'lucide-react';
import { validateRobloxUsername } from '@/lib/store/logic';
import { RobuxCube } from './RobuxCube';
import type { RobloxVerifiedAccount } from '@/lib/types';

interface RobloxAccountVerifierProps {
  username: string;
  userId?: string;
  displayName?: string;
  avatarUrl?: string;
  verified?: boolean;
  inputId?: string;
  compact?: boolean;
  onUsernameChange: (username: string) => void;
  onAccountVerified: (account: RobloxVerifiedAccount | null) => void;
  onLookupStatusChange?: (status: 'idle' | 'loading' | 'verified' | 'not_found' | 'error') => void;
}

export function RobloxAvatar({
  avatarUrl,
  username,
  size = 'md',
  className = '',
}: {
  avatarUrl?: string;
  username: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);

  const dims = {
    xs: 'w-7 h-7 text-[10px]',
    sm: 'w-9 h-9 text-xs',
    md: 'w-12 h-12 text-sm',
    lg: 'w-14 h-14 text-base',
  }[size];

  const imgFailed = Boolean(avatarUrl && failedUrl === avatarUrl);

  if (avatarUrl && !imgFailed) {
    return (
      /* eslint-disable-next-line @next/next/no-img-element */
      <img
        src={avatarUrl}
        alt={`Avatar Roblox ${username}`}
        onError={() => setFailedUrl(avatarUrl)}
        className={`${dims} rounded-2xl object-cover bg-blue-50 border border-blue-100 shadow-sm shrink-0 ${className}`}
      />
    );
  }

  return (
    <div
      aria-hidden="true"
      className={`${dims} rounded-2xl bg-gradient-to-br from-[#60A5FA] via-[#2563EB] to-[#1E40AF] text-white font-extrabold flex items-center justify-center shadow-sm shrink-0 ${className}`}
    >
      {(username.trim().slice(0, 2) || 'RB').toUpperCase()}
    </div>
  );
}

const CLIENT_CACHE_TTL_MS = 5 * 60_000;
const clientRobloxCache = new Map<
  string,
  { account: RobloxVerifiedAccount; passesLoaded: boolean; expiresAt: number }
>();

export function RobloxAccountVerifier({
  username,
  userId,
  displayName,
  avatarUrl,
  verified,
  inputId = 'roblox-username-verifier',
  compact = false,
  onUsernameChange,
  onAccountVerified,
  onLookupStatusChange,
}: RobloxAccountVerifierProps) {
  const [status, setStatus] = useState<
    'idle' | 'loading' | 'verified' | 'not_found' | 'error'
  >(verified && avatarUrl ? 'verified' : 'idle');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [account, setAccount] = useState<RobloxVerifiedAccount | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const validation = validateRobloxUsername(username);

  const updateStatus = useCallback(
    (next: 'idle' | 'loading' | 'verified' | 'not_found' | 'error') => {
      setStatus(next);
      onLookupStatusChange?.(next);
    },
    [onLookupStatusChange]
  );

  const lookupAccount = useCallback(
    async (targetUsername: string, forceRefresh = false) => {
      const check = validateRobloxUsername(targetUsername);
      if (!check.valid) {
        setErrorMsg(check.error);
        setAccount(null);
        onAccountVerified(null);
        updateStatus('error');
        return;
      }

      const cleanTarget = targetUsername.trim();
      const cacheKey = cleanTarget.toLowerCase();

      if (!forceRefresh) {
        const cached = clientRobloxCache.get(cacheKey);
        if (cached && Date.now() < cached.expiresAt) {
          setAccount(cached.account);
          onAccountVerified(cached.account);
          setErrorMsg(null);
          updateStatus('verified');
          return;
        }
      }

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      updateStatus('loading');
      setErrorMsg(null);

      try {
        const params = new URLSearchParams({
          username: cleanTarget,
        });
        if (forceRefresh) params.set('refresh', '1');

        const res = await fetch(`/api/roblox/lookup?${params.toString()}`, {
          signal: controller.signal,
        });
        const payload = (await res.json()) as {
          ok: boolean;
          passesLoaded?: boolean;
          account?: RobloxVerifiedAccount;
          error?: string;
        };

        if (!res.ok || !payload.ok || !payload.account) {
          setAccount(null);
          onAccountVerified(null);
          setErrorMsg(
            payload.error ?? 'Username Roblox tidak ditemukan.'
          );
          updateStatus(res.status === 404 ? 'not_found' : 'error');
          return;
        }

        const verifiedAcc = payload.account;
        const passesLoaded = Boolean(
          payload.passesLoaded || verifiedAcc.places.length === 0
        );
        clientRobloxCache.set(cacheKey, {
          account: verifiedAcc,
          passesLoaded,
          expiresAt: Date.now() + CLIENT_CACHE_TTL_MS,
        });
        clientRobloxCache.set(verifiedAcc.username.toLowerCase(), {
          account: verifiedAcc,
          passesLoaded,
          expiresAt: Date.now() + CLIENT_CACHE_TTL_MS,
        });

        setAccount(verifiedAcc);
        onAccountVerified(verifiedAcc);
        updateStatus('verified');
      } catch (err) {
        if ((err as Error).name === 'AbortError') return;
        setAccount(null);
        onAccountVerified(null);
        setErrorMsg(
          'Tidak bisa terhubung ke server verifikasi Roblox. Coba lagi.'
        );
        updateStatus('error');
      }
    },
    [onAccountVerified, updateStatus]
  );

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const shownAvatar = account?.avatarUrl || avatarUrl || '';
  const shownDisplayName = account?.displayName || displayName || username;
  const shownUsername = account?.username || username;
  const shownUserId = account?.id || userId || '';
  const isVerifiedView =
    status === 'verified' && Boolean(shownUserId) && validation.valid;

  return (
    <div className="space-y-3">
      <div className="rounded-2xl bg-[#F4F8FF] border border-blue-100/90 px-3.5 py-2.5 flex items-center gap-2.5 focus-within:ring-2 focus-within:ring-blue-500 focus-within:bg-white transition-colors">
        <RobuxCube variant="single" size="xs" className="shrink-0" />
        <div className="flex-1 min-w-0">
          <label
            htmlFor={inputId}
            className="block text-[11px] font-semibold text-slate-500"
          >
            Username Roblox
          </label>
          <input
            id={inputId}
            type="text"
            value={username}
            onChange={(e) => {
              onUsernameChange(e.target.value);
              setAccount(null);
              setErrorMsg(null);
              updateStatus('idle');
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                void lookupAccount(username);
              }
            }}
            placeholder="Masukkan username Roblox kamu"
            className="w-full bg-transparent text-sm sm:text-base font-extrabold text-slate-900 placeholder:text-slate-400 focus:outline-none"
          />
        </div>
        <button
          type="button"
          onClick={() => void lookupAccount(username)}
          disabled={status === 'loading' || !username.trim()}
          data-testid="verify-roblox-btn"
          className="btn-primary-blue px-3.5 py-2 rounded-xl text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50 shrink-0 cursor-pointer"
        >
          {status === 'loading' ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>Cek...</span>
            </>
          ) : (
            <>
              <Search className="w-3.5 h-3.5" />
              <span>Cek Akun</span>
            </>
          )}
        </button>
      </div>

      {status === 'loading' && (
        <div className="rounded-2xl bg-blue-50/70 border border-blue-100 px-4 py-3 flex items-center gap-3 animate-pulse">
          <div className="w-12 h-12 rounded-2xl bg-blue-100 shrink-0" />
          <div className="space-y-2 flex-1">
            <div className="h-3.5 bg-blue-100 rounded-full w-36" />
            <div className="h-3 bg-blue-100/80 rounded-full w-48" />
          </div>
        </div>
      )}

      {isVerifiedView && (
        <div
          data-testid="verified-roblox-card"
          className="rounded-2xl bg-gradient-to-r from-emerald-50/90 via-white to-blue-50/70 border border-emerald-200/80 p-3.5 flex items-center justify-between gap-3 shadow-sm"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="relative shrink-0">
              <RobloxAvatar
                avatarUrl={shownAvatar}
                username={shownUsername}
                size={compact ? 'sm' : 'md'}
                className="ring-2 ring-emerald-400/70"
              />
              <span
                aria-hidden="true"
                className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-emerald-500 text-white flex items-center justify-center ring-2 ring-white"
              >
                <CheckCircle2 className="w-3 h-3" />
              </span>
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <p className="text-sm font-extrabold text-slate-900 truncate">
                  {shownDisplayName}
                </p>
                {account?.hasVerifiedBadge && (
                  <BadgeCheck
                    aria-label="Akun Roblox Terverifikasi"
                    className="w-4 h-4 text-[#1C6EF2] shrink-0"
                  />
                )}
                <span className="inline-flex items-center gap-1 text-[10px] font-bold bg-emerald-100 text-emerald-700 px-2 py-0.5 rounded-full">
                  <UserCheck className="w-3 h-3" />
                  Ditemukan
                </span>
              </div>
              <p className="text-xs font-semibold text-slate-600 truncate tabular-nums mt-0.5">
                @{shownUsername} · ID: <span className="font-mono">{shownUserId}</span>
              </p>
              {account && !compact && (
                <p className="text-[11px] font-medium text-slate-500 mt-0.5">
                  {account.isBanned
                    ? 'Peringatan: Akun ini sedang berstatus banned di Roblox!'
                    : 'Akun Roblox aktif dan siap menerima Transfer Robux'}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => void lookupAccount(shownUsername, true)}
              aria-label="Muat ulang data akun Roblox"
              className="w-8 h-8 rounded-xl bg-white border border-slate-200/80 text-slate-600 hover:text-[#1C6EF2] flex items-center justify-center cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
            <a
              href={`https://www.roblox.com/users/${shownUserId}/profile`}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Buka profil di Roblox"
              className="w-8 h-8 rounded-xl bg-white border border-slate-200/80 text-slate-600 hover:text-[#1C6EF2] flex items-center justify-center"
            >
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
      )}

      {(status === 'not_found' || status === 'error') && errorMsg && (
        <div
          role="alert"
          className="rounded-2xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 flex items-start gap-2.5 text-rose-700"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <p className="text-xs font-semibold leading-relaxed">{errorMsg}</p>
        </div>
      )}

      {status === 'idle' && !isVerifiedView && !compact && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
          <p className="text-[11px] font-medium text-slate-500">
            Klik <strong>Cek Akun</strong> untuk memastikan avatar dan akun Roblox kamu sudah benar sebelum membayar.
          </p>
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] text-slate-400">Contoh:</span>
            {['Roblox', 'Builderman'].map((sample) => (
              <button
                key={sample}
                type="button"
                onClick={() => {
                  onUsernameChange(sample);
                  void lookupAccount(sample);
                }}
                className="text-[11px] font-bold text-[#1C6EF2] bg-blue-50 hover:bg-blue-100 px-2 py-0.5 rounded-lg cursor-pointer"
              >
                {sample}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
