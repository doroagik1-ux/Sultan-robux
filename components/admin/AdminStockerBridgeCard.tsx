'use client';

import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  KeyRound,
  Loader2,
  Plus,
  ShieldCheck,
  Smartphone,
  TerminalSquare,
  Trash2,
} from 'lucide-react';
import { useStore } from '@/lib/store/context';
import {
  buildTermuxInstallCommands,
  buildWorkerEnvTemplate,
  buildWorkerQuickTestCommands,
} from '@/lib/stocker/worker-setup';
import type { StockerBridgeDiagnostics } from '@/lib/types';
import { LiquidGlassSwitch } from '../shared/LiquidGlassControls';

const SETUP_STEPS = [
  {
    step: '01',
    title: 'Siapkan Termux / PC',
    desc: 'Install Node.js di Termux Android (F-Droid) atau PC/VM, aktifkan wake-lock & baterai Unrestricted.',
  },
  {
    step: '02',
    title: 'Buat Bridge Key',
    desc: 'Buat 1 kunci sltn_rbx_... di bawah lalu tempel ke scripts/stocker-worker/.env.',
  },
  {
    step: '03',
    title: 'Tempel Cookie (.ROBLOSECURITY)',
    desc: 'Tempel di form Sesi Cookie pada kartu Stocker di atas, atau langsung di .env lokal Termux.',
  },
  {
    step: '04',
    title: 'Tes & Jalankan 24 Jam',
    desc: 'Jalankan --check untuk verifikasi saldo live, lalu jalankan daemon worker (0% fee otomatis).',
  },
];

export function AdminStockerBridgeCard() {
  const {
    stockerBridgeKeys,
    createStockerBridgeKey,
    toggleStockerBridgeKey,
    deleteStockerBridgeKey,
    showToast,
  } = useStore();

  const [keyLabel, setKeyLabel] = useState('Worker Termux Utama');
  const [creating, setCreating] = useState(false);
  const [freshPlaintextKey, setFreshPlaintextKey] = useState<string | null>(
    null
  );
  const [showGuide, setShowGuide] = useState(false);
  const [guideTab, setGuideTab] = useState<'termux' | 'env' | 'run'>('env');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const [testingBridge, setTestingBridge] = useState(false);
  const [diagnostics, setDiagnostics] =
    useState<StockerBridgeDiagnostics | null>(null);

  const termuxScript = useMemo(() => buildTermuxInstallCommands(), []);

  const envTemplate = useMemo(
    () =>
      buildWorkerEnvTemplate({
        baseUrl: 'https://sultanrobux.my.id',
        bridgeKeyPlaceholder:
          freshPlaintextKey ?? 'PASTE_SLTN_RBX_BRIDGE_KEY_DI_SINI',
      }),
    [freshPlaintextKey]
  );

  const runCommands = useMemo(() => buildWorkerQuickTestCommands(), []);

  const activeContent =
    guideTab === 'termux'
      ? termuxScript
      : guideTab === 'env'
        ? envTemplate
        : runCommands;

  const handleCopy = async (id: string, text: string, label: string) => {
    try {
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(text);
      }
      setCopiedKey(id);
      showToast(`${label} berhasil disalin!`, 'success');
      window.setTimeout(() => {
        setCopiedKey((prev) => (prev === id ? null : prev));
      }, 1800);
    } catch {
      showToast('Gagal menyalin ke clipboard.', 'error');
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (creating) return;
    setCreating(true);
    const res = await createStockerBridgeKey(
      keyLabel.trim() || 'Worker Termux Utama'
    );
    setCreating(false);
    if (res.ok && res.plaintextKey) {
      setFreshPlaintextKey(res.plaintextKey);
      setGuideTab('env');
      setShowGuide(true);
    }
  };

  const handleTestBridgeConnection = async () => {
    if (testingBridge) return;
    setTestingBridge(true);
    try {
      const res = await fetch('/api/admin/stocker-bridge/status', {
        cache: 'no-store',
      });
      const data = (await res.json()) as {
        ok: boolean;
        diagnostics?: StockerBridgeDiagnostics;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.diagnostics) {
        showToast(
          data.error ?? 'Gagal memeriksa status koneksi Worker Lokal.',
          'error'
        );
        return;
      }
      setDiagnostics(data.diagnostics);
      showToast(
        data.diagnostics.ready
          ? `Worker siap! ${data.diagnostics.onlineStockerCount} akun Stocker sedang online.`
          : 'Hasil pemeriksaan siap. Lihat catatan pada kartu diagnostik.',
        data.diagnostics.ready ? 'success' : 'info'
      );
    } catch {
      showToast('Koneksi terputus saat menguji Worker Bridge.', 'error');
    } finally {
      setTestingBridge(false);
    }
  };

  return (
    <section
      data-testid="admin-stocker-bridge-card"
      className="glass-card rounded-[26px] p-5 sm:p-6 space-y-5"
    >
      {/* Header + Test Connection Button */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-2xl bg-indigo-50 border border-indigo-100 text-indigo-600 flex items-center justify-center shrink-0">
            <Smartphone className="w-5 h-5" strokeWidth={1.9} />
          </div>
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-extrabold text-slate-900">
              Worker Lokal Otomatis (Termux Android / PC / VM)
            </h2>
            <p className="text-xs text-slate-500">
              Kirim Robux <strong>0% fee (terima bersih)</strong> dari IP lokal HP/PC dengan proteksi anti kirim ganda dan 2 mode cookie (<code className="font-mono font-bold">.env</code> lokal atau Vault Admin).
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void handleTestBridgeConnection()}
            disabled={testingBridge}
            data-testid="btn-test-stocker-bridge"
            className="h-9 px-3.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-[#1C6EF2] text-xs font-extrabold inline-flex items-center gap-1.5 disabled:opacity-55 cursor-pointer"
          >
            {testingBridge ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Activity className="w-3.5 h-3.5" />
            )}
            <span>Uji Koneksi Worker</span>
          </button>

          <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold bg-emerald-50 text-emerald-700 border border-emerald-200/80 px-3 py-1.5 rounded-full">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>SHA-256 + AES-256-GCM</span>
          </span>
        </div>
      </div>

      {/* Quick 4-Step Setup Guide */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
        {SETUP_STEPS.map((item) => (
          <div
            key={item.step}
            className="rounded-2xl liquid-glass-input px-3.5 py-3 flex items-start gap-2.5"
          >
            <span className="w-6 h-6 rounded-lg bg-indigo-50 text-indigo-600 text-[10px] font-extrabold flex items-center justify-center shrink-0 mt-0.5">
              {item.step}
            </span>
            <div className="min-w-0">
              <p className="text-xs font-extrabold text-slate-900 leading-tight">
                {item.title}
              </p>
              <p className="text-[11px] text-slate-500 leading-snug mt-1">
                {item.desc}
              </p>
            </div>
          </div>
        ))}
      </div>

      {/* Live Diagnostics Panel */}
      {diagnostics && (
        <div
          data-testid="stocker-bridge-diagnostics"
          className={`rounded-2xl border p-4 space-y-3 ${
            diagnostics.ready
              ? 'bg-emerald-50/90 border-emerald-200'
              : 'bg-amber-50/90 border-amber-200'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {diagnostics.ready ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
              )}
              <p
                className={`text-xs font-extrabold ${
                  diagnostics.ready ? 'text-emerald-900' : 'text-amber-900'
                }`}
              >
                {diagnostics.ready
                  ? 'Worker Lokal Siap Mengirim Robux Otomatis'
                  : 'Worker Lokal Belum Aktif Penuh'}
              </p>
            </div>
            <span className="text-[11px] font-semibold text-slate-500">
              Dicek {diagnostics.checkedAt}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <div className="rounded-xl bg-white/90 border border-white px-3 py-2">
              <p className="text-[10px] font-bold text-slate-500">
                Bridge Key Aktif
              </p>
              <p className="text-sm font-extrabold text-slate-900 tabular-nums">
                {diagnostics.activeBridgeKeyCount}
              </p>
            </div>
            <div className="rounded-xl bg-white/90 border border-white px-3 py-2">
              <p className="text-[10px] font-bold text-slate-500">
                Stocker Online
              </p>
              <p className="text-sm font-extrabold text-slate-900 tabular-nums">
                {diagnostics.onlineStockerCount}/{diagnostics.activeStockerCount}
              </p>
            </div>
            <div className="rounded-xl bg-white/90 border border-white px-3 py-2">
              <p className="text-[10px] font-bold text-slate-500">
                Antrean Siap
              </p>
              <p className="text-sm font-extrabold text-slate-900 tabular-nums">
                {diagnostics.readyQueueCount} Order
              </p>
            </div>
            <div className="rounded-xl bg-white/90 border border-white px-3 py-2">
              <p className="text-[10px] font-bold text-slate-500">
                Perlu Verifikasi
              </p>
              <p
                className={`text-sm font-extrabold tabular-nums ${
                  diagnostics.waitingVerificationCount > 0
                    ? 'text-amber-700'
                    : 'text-emerald-700'
                }`}
              >
                {diagnostics.waitingVerificationCount} Job
              </p>
            </div>
          </div>

          {diagnostics.stockers.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {diagnostics.stockers.map((st) => (
                <span
                  key={st.id}
                  className={`inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-1 rounded-full bg-white/90 border ${
                    st.online
                      ? 'border-emerald-200 text-emerald-700'
                      : 'border-slate-200 text-slate-600'
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      st.online
                        ? 'bg-emerald-500 animate-pulse'
                        : 'bg-slate-400'
                    }`}
                  />
                  <span>
                    @{st.robloxUsername} ·{' '}
                    {st.online
                      ? st.workerLabel || 'Online'
                      : st.lastSeenAt
                        ? `Terakhir ${st.lastSeenAt}`
                        : 'Belum pernah sync'}
                    {st.cookieStatus !== 'none' ? ` · ${st.cookieStatus}` : ''}
                  </span>
                </span>
              ))}
            </div>
          )}

          {diagnostics.warnings.length > 0 && (
            <ul className="space-y-1 text-[11px] font-semibold text-amber-900 list-disc pl-4">
              {diagnostics.warnings.map((w, idx) => (
                <li key={idx}>{w}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Create Bridge Key Form */}
      <form
        onSubmit={handleCreate}
        className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end"
      >
        <div className="sm:col-span-9">
          <label
            htmlFor="bridge-key-label"
            className="block text-[11px] font-bold text-slate-600 mb-1"
          >
            Nama Perangkat / Kunci Worker
          </label>
          <input
            id="bridge-key-label"
            type="text"
            value={keyLabel}
            onChange={(e) => setKeyLabel(e.target.value)}
            placeholder="Worker Termux HP Utama"
            className="w-full rounded-xl liquid-glass-input px-3 py-2.5 text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
        <div className="sm:col-span-3">
          <button
            type="submit"
            disabled={creating}
            className="w-full btn-primary-blue h-[38px] px-4 rounded-xl text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 disabled:opacity-55 cursor-pointer"
          >
            {creating ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Plus className="w-4 h-4" />
            )}
            <span>Buat Bridge Key</span>
          </button>
        </div>
      </form>

      {/* One-time Plaintext Key Alert */}
      {freshPlaintextKey && (
        <div className="rounded-2xl bg-emerald-50/95 border border-emerald-200 p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-extrabold text-emerald-900">
              Bridge API Key baru dibuat. Salin sekarang (hanya ditampilkan sekali).
            </p>
            <button
              type="button"
              onClick={() =>
                void handleCopy('fresh-key', freshPlaintextKey, 'Bridge API Key')
              }
              className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
            >
              {copiedKey === 'fresh-key' ? (
                <Check className="w-3.5 h-3.5" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              <span>Salin Key</span>
            </button>
          </div>
          <p className="font-mono text-xs font-bold text-emerald-950 bg-white/90 border border-emerald-200 rounded-xl px-3 py-2 break-all select-all">
            {freshPlaintextKey}
          </p>
        </div>
      )}

      {/* Existing Keys List */}
      {stockerBridgeKeys.length > 0 && (
        <div className="space-y-2">
          {stockerBridgeKeys.map((item) => (
            <div
              key={item.id}
              className="rounded-2xl liquid-glass-input px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <KeyRound className="w-4 h-4 text-indigo-600 shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-extrabold text-slate-900 truncate">
                    {item.label}{' '}
                    <span className="font-mono text-slate-500 font-semibold">
                      ({item.keyPrefix})
                    </span>
                  </p>
                  <p className="text-[11px] text-slate-500 truncate">
                    Dibuat {item.createdAt}
                    {item.lastUsedAt
                      ? ` · Terakhir aktif ${item.lastUsedAt}`
                      : ' · Belum dipakai'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <LiquidGlassSwitch
                  ariaLabel={`Aktifkan Bridge Key ${item.label}`}
                  checked={item.active}
                  onChange={(next) => void toggleStockerBridgeKey(item.id, next)}
                />
                <button
                  type="button"
                  onClick={() => void deleteStockerBridgeKey(item.id)}
                  aria-label={`Hapus Bridge Key ${item.label}`}
                  className="w-8 h-8 rounded-xl bg-rose-50 text-rose-600 hover:bg-rose-100 flex items-center justify-center cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Termux / PC / VM Worker Setup Drawer */}
      <div className="pt-2 border-t border-blue-100/80 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setShowGuide((prev) => !prev)}
            className="text-xs font-extrabold text-[#1C6EF2] hover:underline inline-flex items-center gap-1.5 cursor-pointer"
          >
            <TerminalSquare className="w-4 h-4" />
            <span>
              {showGuide
                ? 'Sembunyikan Panduan Setup Worker Termux / PC'
                : 'Lihat Panduan Setup & Template .env Worker Termux / PC'}
            </span>
          </button>

          <button
            type="button"
            onClick={() =>
              void handleCopy(
                `guide-${guideTab}`,
                activeContent,
                guideTab === 'termux'
                  ? 'Perintah Setup Termux'
                  : guideTab === 'env'
                    ? 'Template .env Worker'
                    : 'Perintah Jalankan Worker'
              )
            }
            className="px-3.5 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-[#1C6EF2] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
          >
            {copiedKey === `guide-${guideTab}` ? (
              <Check className="w-3.5 h-3.5 text-emerald-600" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            <span>
              {guideTab === 'termux'
                ? 'Salin Setup Termux'
                : guideTab === 'env'
                  ? 'Salin Template .env'
                  : 'Salin Perintah Run'}
            </span>
          </button>
        </div>

        {showGuide && (
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setGuideTab('termux')}
                className={`px-3 py-1.5 rounded-xl text-xs font-extrabold cursor-pointer transition-colors inline-flex items-center gap-1.5 ${
                  guideTab === 'termux'
                    ? 'btn-primary-blue text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200/80'
                }`}
              >
                <Smartphone className="w-3.5 h-3.5" />
                <span>1. Setup Termux Android</span>
              </button>
              <button
                type="button"
                onClick={() => setGuideTab('env')}
                className={`px-3 py-1.5 rounded-xl text-xs font-extrabold cursor-pointer transition-colors inline-flex items-center gap-1.5 ${
                  guideTab === 'env'
                    ? 'btn-primary-blue text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200/80'
                }`}
              >
                <Code2 className="w-3.5 h-3.5" />
                <span>2. File .env Lokal (2 Mode Cookie)</span>
              </button>
              <button
                type="button"
                onClick={() => setGuideTab('run')}
                className={`px-3 py-1.5 rounded-xl text-xs font-extrabold cursor-pointer transition-colors inline-flex items-center gap-1.5 ${
                  guideTab === 'run'
                    ? 'btn-primary-blue text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200/80'
                }`}
              >
                <TerminalSquare className="w-3.5 h-3.5" />
                <span>3. Jalankan &amp; Tes (--check)</span>
              </button>
            </div>

            <pre className="rounded-2xl bg-slate-950 text-slate-100 text-[11px] font-mono p-4 overflow-x-auto max-h-[360px] leading-relaxed">
              <code>{activeContent}</code>
            </pre>
          </div>
        )}
      </div>
    </section>
  );
}
