'use client';

import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  CreditCard,
  Globe,
  Landmark,
  Loader2,
  Pencil,
  Plus,
  QrCode,
  ShieldCheck,
  Smartphone,
  Trash2,
  Upload,
  Zap,
} from 'lucide-react';
import { useStore } from '@/lib/store/context';
import {
  DOIT_PRESET_CHANNELS,
  type DoitPresetChannel,
} from '@/lib/doit/presets';
import { parseQrisPayload } from '@/lib/qris/emvco';
import { decodeQrisImageFile } from '@/lib/qris/decoder';
import { formatRupiah } from '@/lib/store/logic';
import { DynamicQrisCard } from '../checkout/DynamicQrisCard';
import {
  LiquidGlassConfirmModal,
  LiquidGlassSelect,
  LiquidGlassSwitch,
} from '../shared/LiquidGlassControls';
import type { PaymentMethodConfig, PaymentMethodKind } from '@/lib/types';

const TEST_AMOUNTS = [10000, 15000, 45000, 149000];

export function AdminPaymentSection() {
  const {
    paymentMethods,
    doitGateway,
    addPaymentMethod,
    updatePaymentMethod,
    deletePaymentMethod,
    showToast,
  } = useStore();

  const [togglingPresetId, setTogglingPresetId] = useState<string | null>(null);
  const [copiedUrlKey, setCopiedUrlKey] = useState<string | null>(null);

  const qrisMethod = useMemo(
    () =>
      paymentMethods.find(
        (m) => m.kind === 'qris' && (m.provider ?? 'manual') === 'manual'
      ) ?? null,
    [paymentMethods]
  );

  const handleCopyStaticUrl = async (key: string, value: string, label: string) => {
    try {
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(value);
      }
      setCopiedUrlKey(key);
      showToast(`${label} disalin!`, 'success');
      window.setTimeout(() => {
        setCopiedUrlKey((prev) => (prev === key ? null : prev));
      }, 1800);
    } catch {
      showToast(value, 'info');
    }
  };

  const handleToggleDoitPreset = async (preset: DoitPresetChannel) => {
    setTogglingPresetId(preset.id);
    const existing = paymentMethods.find((m) => m.id === preset.id);
    if (existing) {
      await updatePaymentMethod(existing.id, { active: !existing.active });
    } else {
      await addPaymentMethod({
        id: preset.id,
        kind: preset.kind,
        provider: 'doit',
        gatewayRail: preset.rail,
        gatewayBankCode: preset.bankCode,
        name: preset.name,
        shortName: preset.shortName,
        accountNumber: preset.bankCode?.toUpperCase() || 'DOIT-QRIS',
        accountName: 'Pembayaran Otomatis',
        fee: 0,
        badge: preset.badge,
        active: true,
        sortOrder: preset.sortOrder,
      });
    }
    setTogglingPresetId(null);
  };

  // QRIS editor state (null = follow live saved value from store)
  const qrisFileRef = useRef<HTMLInputElement | null>(null);
  const [qrisDraftPayload, setQrisDraftPayload] = useState<string | null>(null);
  const [qrisDraftName, setQrisDraftName] = useState<string | null>(null);
  const [qrisDraftCity, setQrisDraftCity] = useState<string | null>(null);
  const [qrisDraftNmid, setQrisDraftNmid] = useState<string | null>(null);
  const [qrisDecoding, setQrisDecoding] = useState(false);
  const [qrisSaving, setQrisSaving] = useState(false);
  const [qrisError, setQrisError] = useState<string | null>(null);
  const [showManualQrisInput, setShowManualQrisInput] = useState(false);
  const [testAmount, setTestAmount] = useState<number>(10000);

  // Bank / E-Wallet form state (supports Add & Edit)
  const [editingId, setEditingId] = useState<string | null>(null);
  const [kind, setKind] = useState<PaymentMethodKind>('bank');
  const [name, setName] = useState('');
  const [shortName, setShortName] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [accountName, setAccountName] = useState('');
  const [badge, setBadge] = useState('Verifikasi Cepat');
  const [active, setActive] = useState(true);
  const [savingAccount, setSavingAccount] = useState(false);

  const [confirmDelete, setConfirmDelete] = useState<{
    id: string;
    label: string;
  } | null>(null);

  const effectiveQrisPayload =
    qrisDraftPayload ?? qrisMethod?.qrisPayload ?? '';
  const effectiveQrisName =
    qrisDraftName ??
    qrisMethod?.qrisMerchantName ??
    qrisMethod?.accountName ??
    'SULTAN STORE ROBUX';
  const effectiveQrisCity =
    qrisDraftCity ?? qrisMethod?.qrisMerchantCity ?? 'JAKARTA';
  const effectiveQrisNmid =
    qrisDraftNmid ?? qrisMethod?.qrisNmid ?? qrisMethod?.accountNumber ?? '';
  const parsedQris = useMemo(
    () => (effectiveQrisPayload ? parseQrisPayload(effectiveQrisPayload) : null),
    [effectiveQrisPayload]
  );

  const hasUnsavedQris =
    qrisDraftPayload !== null ||
    qrisDraftName !== null ||
    qrisDraftCity !== null ||
    qrisDraftNmid !== null;

  const handleQrisFileUpload = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setQrisError('File harus berupa gambar PNG, JPG, atau WebP.');
      return;
    }

    setQrisDecoding(true);
    setQrisError(null);

    const decoded = await decodeQrisImageFile(file);
    setQrisDecoding(false);

    if (qrisFileRef.current) qrisFileRef.current.value = '';

    if (!decoded.ok || !decoded.rawPayload || !decoded.parsed) {
      setQrisError(
        decoded.error ??
          'QRIS belum terbaca. Coba unggah foto QRIS yang lebih tajam.'
      );
      showToast('Gagal membaca kode QRIS dari gambar.', 'error');
      return;
    }

    setQrisDraftPayload(decoded.rawPayload);
    if (decoded.parsed.merchantName) {
      setQrisDraftName(decoded.parsed.merchantName);
    }
    if (decoded.parsed.merchantCity) {
      setQrisDraftCity(decoded.parsed.merchantCity);
    }
    if (decoded.parsed.nmid) {
      setQrisDraftNmid(decoded.parsed.nmid);
    }
    showToast(
      `QRIS ${decoded.parsed.merchantName || 'toko'} berhasil dibaca! Klik Simpan QRIS Toko untuk mengaktifkan.`,
      'success'
    );
  };

  const handleManualPayloadChange = (raw: string) => {
    setQrisDraftPayload(raw);
    setQrisError(null);
    const trimmed = raw.trim();
    if (trimmed.length >= 32) {
      const check = parseQrisPayload(trimmed);
      if (check.valid) {
        if (check.merchantName) setQrisDraftName(check.merchantName);
        if (check.merchantCity) setQrisDraftCity(check.merchantCity);
        if (check.nmid) setQrisDraftNmid(check.nmid);
      }
    }
  };

  const handleSaveQris = async () => {
    const payloadToSave = effectiveQrisPayload.trim();
    if (!payloadToSave) {
      setQrisError('Unggah gambar QRIS atau masukkan kode QRIS terlebih dahulu.');
      return;
    }
    const check = parseQrisPayload(payloadToSave);
    if (!check.valid) {
      setQrisError(check.error ?? 'Kode QRIS tidak valid.');
      showToast(check.error ?? 'Kode QRIS tidak valid.', 'error');
      return;
    }

    setQrisSaving(true);
    setQrisError(null);

    const merchantName =
      effectiveQrisName.trim() || check.merchantName || 'SULTAN STORE';
    const merchantCity =
      effectiveQrisCity.trim() || check.merchantCity || 'JAKARTA';
    const nmid = effectiveQrisNmid.trim() || check.nmid || 'QRIS';

    const saved = qrisMethod
      ? await updatePaymentMethod(qrisMethod.id, {
          qrisPayload: check.normalizedPayload ?? payloadToSave,
          qrisMerchantName: merchantName,
          qrisMerchantCity: merchantCity,
          qrisNmid: nmid,
          accountName: merchantName,
          accountNumber: nmid,
          badge: 'Nominal Otomatis',
          active: true,
        })
      : await addPaymentMethod({
          kind: 'qris',
          name: 'QRIS Semua Bank & E-Wallet',
          shortName: 'QRIS',
          accountNumber: nmid,
          accountName: merchantName,
          fee: 0,
          badge: 'Nominal Otomatis',
          active: true,
          qrisPayload: check.normalizedPayload ?? payloadToSave,
          qrisMerchantName: merchantName,
          qrisMerchantCity: merchantCity,
          qrisNmid: nmid,
        });

    setQrisSaving(false);
    if (saved) {
      setQrisDraftPayload(null);
      setQrisDraftName(null);
      setQrisDraftCity(null);
      setQrisDraftNmid(null);
    } else {
      setQrisError(
        'Gagal menyimpan QRIS ke server. Draft QRIS masih tersimpan di halaman ini, silakan klik Simpan QRIS Toko kembali.'
      );
    }
  };

  const resetAccountForm = () => {
    setEditingId(null);
    setKind('bank');
    setName('');
    setShortName('');
    setAccountNumber('');
    setAccountName('');
    setBadge('Verifikasi Cepat');
    setActive(true);
  };

  const startEditAccount = (method: PaymentMethodConfig) => {
    setEditingId(method.id);
    setKind(method.kind);
    setName(method.name);
    setShortName(method.shortName);
    setAccountNumber(method.accountNumber);
    setAccountName(method.accountName);
    setBadge(method.badge);
    setActive(method.active);
  };

  const handleSaveAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !shortName.trim()) {
      showToast('Isi nama metode dan label singkat terlebih dahulu.', 'error');
      return;
    }
    if (kind !== 'qris' && (!accountNumber.trim() || !accountName.trim())) {
      showToast('Isi nomor rekening/HP dan nama pemilik rekening.', 'error');
      return;
    }

    setSavingAccount(true);
    const payload: Omit<PaymentMethodConfig, 'id'> = {
      kind,
      name: name.trim(),
      shortName: shortName.trim(),
      accountNumber: accountNumber.trim(),
      accountName: accountName.trim(),
      fee: 0,
      badge: badge.trim() || 'Aktif',
      active,
    };

    const ok = editingId
      ? await updatePaymentMethod(editingId, payload)
      : await addPaymentMethod(payload);

    setSavingAccount(false);
    if (ok) {
      resetAccountForm();
    }
  };

  const nonQrisMethods = paymentMethods.filter(
    (m) => m.kind !== 'qris' && (m.provider ?? 'manual') === 'manual'
  );

  const publicOrigin = 'https://sultanrobux.my.id';
  const kycProductUrl = `${publicOrigin}/produk`;
  const doitWebhookUrl = `${publicOrigin}/api/webhooks/doit`;

  return (
    <div className="space-y-6" data-testid="admin-payment-tab">
      {/* Automatic gateway (doit.id) */}
      <section
        data-testid="admin-doit-section"
        className="glass-card rounded-[26px] p-5 sm:p-6 space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-indigo-50 border border-indigo-100 text-indigo-600 flex items-center justify-center shrink-0">
              <Zap className="w-5 h-5" strokeWidth={1.9} />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-extrabold text-slate-900">
                Payment Gateway Otomatis (doit.id)
              </h2>
              <p className="text-xs text-slate-500">
                QRIS & Virtual Account terverifikasi otomatis tanpa bukti transfer, langsung masuk antrean Stocker.
              </p>
            </div>
          </div>

          <span
            className={`inline-flex items-center gap-1.5 text-xs font-extrabold px-3 py-1.5 rounded-full border shrink-0 ${
              doitGateway.mode === 'live'
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : doitGateway.mode === 'sandbox'
                  ? 'bg-amber-50 text-amber-800 border-amber-200'
                  : 'bg-slate-100 text-slate-600 border-slate-200'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>
              {doitGateway.mode === 'live'
                ? 'Production Aktif (pb_live)'
                : doitGateway.mode === 'sandbox'
                  ? 'Sandbox Aktif (pb_test)'
                  : 'Menunggu API Key Server'}
            </span>
          </span>
        </div>

        {/* KYC URL & Webhook Copy Boxes */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="rounded-2xl liquid-glass-input p-3.5 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-bold text-slate-500 flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5 text-[#1C6EF2]" />
                <span>URL Website Produk/Layanan (Syarat KYC doit.id)</span>
              </p>
              <p className="text-xs sm:text-sm font-mono font-bold text-slate-900 truncate mt-0.5">
                {kycProductUrl}
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                void handleCopyStaticUrl(
                  'kyc',
                  kycProductUrl,
                  'URL Website Produk'
                )
              }
              className="px-3 py-2 rounded-xl bg-blue-50 hover:bg-blue-100 text-[#1C6EF2] text-xs font-extrabold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
            >
              {copiedUrlKey === 'kyc' ? (
                <Check className="w-3.5 h-3.5 text-emerald-600" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              <span>Salin</span>
            </button>
          </div>

          <div className="rounded-2xl liquid-glass-input p-3.5 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-bold text-slate-500 flex items-center gap-1.5">
                <Code2 className="w-3.5 h-3.5 text-indigo-600" />
                <span>
                  Webhook URL (Menu Developer doit.id ·{' '}
                  {doitGateway.webhookSecretConfigured
                    ? 'HMAC Aktif'
                    : 'Secret Opsional'}
                  )
                </span>
              </p>
              <p className="text-xs sm:text-sm font-mono font-bold text-slate-900 truncate mt-0.5">
                {doitWebhookUrl}
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                void handleCopyStaticUrl(
                  'webhook',
                  doitWebhookUrl,
                  'Webhook URL doit.id'
                )
              }
              className="px-3 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-extrabold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
            >
              {copiedUrlKey === 'webhook' ? (
                <Check className="w-3.5 h-3.5 text-emerald-600" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              <span>Salin</span>
            </button>
          </div>
        </div>

        {!doitGateway.configured && (
          <div className="rounded-2xl bg-amber-50/90 border border-amber-200/80 px-4 py-3 text-xs text-amber-900 leading-relaxed">
            Tambahkan <code className="font-mono font-bold">DOIT_API_KEY</code>{' '}
            (<code className="font-mono">pb_test_...</code> untuk sandbox atau{' '}
            <code className="font-mono">pb_live_...</code> untuk produksi) dan{' '}
            <code className="font-mono font-bold">DOIT_WEBHOOK_SECRET</code> di
            Environment Variables server/Vercel, lalu aktifkan kanal otomatis di bawah.
          </div>
        )}

        {/* Preset Channels Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {DOIT_PRESET_CHANNELS.map((preset) => {
            const saved = paymentMethods.find((m) => m.id === preset.id);
            const isActive = Boolean(saved?.active);
            const isBusy = togglingPresetId === preset.id;
            return (
              <div
                key={preset.id}
                className={`rounded-2xl p-3.5 border flex items-center justify-between gap-3 transition-colors ${
                  isActive
                    ? 'bg-blue-50/75 border-blue-200'
                    : 'bg-white/80 border-slate-200/80'
                }`}
              >
                <div className="min-w-0">
                  <p className="text-xs sm:text-sm font-extrabold text-slate-900 truncate">
                    {preset.shortName}
                  </p>
                  <p className="text-[11px] font-semibold text-slate-500 truncate">
                    {preset.name}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void handleToggleDoitPreset(preset)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-extrabold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 ${
                    isActive
                      ? 'bg-emerald-500 text-white hover:bg-emerald-600'
                      : 'bg-white border border-blue-200 text-[#1C6EF2] hover:bg-blue-50'
                  }`}
                >
                  {isBusy ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : isActive ? (
                    'Aktif'
                  ) : (
                    'Aktifkan'
                  )}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Manual dynamic QRIS fallback */}
      <section
        data-testid="admin-qris-section"
        className="glass-card rounded-[26px] p-5 sm:p-6 space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-blue-50 border border-blue-100 text-[#1C6EF2] flex items-center justify-center shrink-0">
              <QrCode className="w-5 h-5" strokeWidth={1.9} />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-extrabold text-slate-900">
                QRIS Manual Toko (Nominal Dinamis)
              </h2>
              <p className="text-xs text-slate-500">
                Cadangan verifikasi manual: unggah QRIS statis toko agar nominal pesanan otomatis terisi saat dipindai.
              </p>
            </div>
          </div>

          {qrisMethod && (
            <div className="inline-flex items-center gap-2.5 px-3 py-1.5 rounded-2xl liquid-glass-input">
              <span className="text-xs font-bold text-slate-700">
                {qrisMethod.active ? 'QRIS Aktif' : 'QRIS Nonaktif'}
              </span>
              <LiquidGlassSwitch
                ariaLabel="Aktifkan pembayaran QRIS"
                checked={qrisMethod.active}
                onChange={(next) =>
                  void updatePaymentMethod(qrisMethod.id, { active: next })
                }
              />
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left: Upload & Metadata */}
          <div className="lg:col-span-6 space-y-4">
            <input
              ref={qrisFileRef}
              type="file"
              accept="image/*"
              data-testid="admin-qris-file-input"
              onChange={(e) => void handleQrisFileUpload(e)}
              className="hidden"
              aria-label="Upload foto QRIS toko"
            />

            <div className="rounded-[22px] border-2 border-dashed border-blue-200 bg-blue-50/45 p-5 text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-white shadow-xs text-[#1C6EF2] flex items-center justify-center mx-auto">
                {qrisDecoding ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : (
                  <Upload className="w-5 h-5" />
                )}
              </div>
              <div>
                <p className="text-sm font-extrabold text-slate-900">
                  {qrisDecoding
                    ? 'Membaca kode QRIS...'
                    : 'Upload Gambar QRIS Statis Toko'}
                </p>
                <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                  Bisa pakai foto QRIS dari BCA, BRI, Mandiri, GoPay Merchant, DANA Bisnis, atau ShopeePay (PNG / JPG).
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                <button
                  type="button"
                  disabled={qrisDecoding}
                  onClick={() => qrisFileRef.current?.click()}
                  className="btn-primary-blue px-5 py-2.5 rounded-full text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Pilih Foto QRIS</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowManualQrisInput((prev) => !prev)}
                  className="px-4 py-2.5 rounded-full bg-white hover:bg-blue-50 border border-blue-100 text-slate-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Code2 className="w-3.5 h-3.5 text-[#1C6EF2]" />
                  <span>
                    {showManualQrisInput
                      ? 'Sembunyikan Kode'
                      : 'Tempel Kode QRIS'}
                  </span>
                </button>
              </div>
            </div>

            {qrisError && (
              <div
                role="alert"
                className="rounded-2xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 flex items-start gap-2 text-xs font-bold text-rose-700"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{qrisError}</span>
              </div>
            )}

            {parsedQris?.valid && (
              <div
                className={`rounded-2xl px-4 py-3 flex items-start gap-2.5 border ${
                  hasUnsavedQris
                    ? 'bg-amber-50/90 border-amber-200/80'
                    : 'bg-emerald-50/90 border-emerald-200/80'
                }`}
              >
                <CheckCircle2
                  className={`w-4 h-4 shrink-0 mt-0.5 ${
                    hasUnsavedQris ? 'text-amber-600' : 'text-emerald-600'
                  }`}
                />
                <div
                  className={`text-xs space-y-0.5 min-w-0 ${
                    hasUnsavedQris ? 'text-amber-900' : 'text-emerald-900'
                  }`}
                >
                  <p className="font-extrabold">
                    {hasUnsavedQris
                      ? 'QRIS Valid · Belum Disimpan (klik Simpan QRIS Toko)'
                      : 'QRIS Aktif & Tersimpan · Nominal Otomatis'}
                  </p>
                  <p className="opacity-90 truncate">
                    Merchant: <strong>{parsedQris.merchantName || '-'}</strong>
                    {parsedQris.merchantCity
                      ? ` (${parsedQris.merchantCity})`
                      : ''}
                    {parsedQris.nmid ? ` · NMID ${parsedQris.nmid}` : ''}
                  </p>
                </div>
              </div>
            )}

            {showManualQrisInput && (
              <div>
                <label
                  htmlFor="admin-qris-raw"
                  className="block text-xs font-bold text-slate-600 mb-1"
                >
                  Kode String QRIS (EMVCo)
                </label>
                <textarea
                  id="admin-qris-raw"
                  data-testid="admin-qris-raw-input"
                  rows={3}
                  value={effectiveQrisPayload}
                  onChange={(e) => handleManualPayloadChange(e.target.value)}
                  placeholder="00020101021126..."
                  className="w-full rounded-xl liquid-glass-input px-3 py-2.5 text-xs font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
                />
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="admin-qris-merchant"
                  className="block text-xs font-bold text-slate-600 mb-1"
                >
                  Nama Merchant QRIS
                </label>
                <input
                  id="admin-qris-merchant"
                  type="text"
                  value={effectiveQrisName}
                  onChange={(e) => setQrisDraftName(e.target.value)}
                  placeholder="SULTAN STORE ROBUX"
                  className="w-full rounded-xl liquid-glass-input px-3 py-2.5 text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label
                  htmlFor="admin-qris-nmid"
                  className="block text-xs font-bold text-slate-600 mb-1"
                >
                  NMID (Terisi Otomatis)
                </label>
                <input
                  id="admin-qris-nmid"
                  type="text"
                  value={effectiveQrisNmid}
                  onChange={(e) => setQrisDraftNmid(e.target.value)}
                  placeholder="ID1026884910294"
                  className="w-full rounded-xl liquid-glass-input px-3 py-2.5 text-sm font-mono font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            <button
              type="button"
              disabled={qrisSaving}
              data-testid="admin-qris-save-btn"
              onClick={() => void handleSaveQris()}
              className="w-full btn-primary-blue h-12 rounded-full text-white text-sm font-extrabold flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
            >
              {qrisSaving ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Menyimpan QRIS...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Simpan QRIS Toko</span>
                </>
              )}
            </button>
          </div>

          {/* Right: Live Dynamic QRIS Simulator */}
          <div className="lg:col-span-6 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-extrabold text-slate-700">
                Coba Simulasi Nominal Otomatis:
              </p>
              <div className="flex flex-wrap items-center gap-1.5">
                {TEST_AMOUNTS.map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => setTestAmount(amt)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold tabular-nums transition-colors cursor-pointer ${
                      testAmount === amt
                        ? 'btn-primary-blue text-white'
                        : 'bg-white/85 border border-blue-100 text-slate-600 hover:text-[#1C6EF2]'
                    }`}
                  >
                    {formatRupiah(amt)}
                  </button>
                ))}
              </div>
            </div>

            <DynamicQrisCard
              qrisPayload={effectiveQrisPayload}
              amount={testAmount}
              merchantName={effectiveQrisName}
              merchantCity={effectiveQrisCity}
              nmid={effectiveQrisNmid}
              compact
              onToast={showToast}
            />
          </div>
        </div>
      </section>

      {/* Bank & e-wallet accounts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <form
          onSubmit={handleSaveAccount}
          noValidate
          className="lg:col-span-5 glass-card rounded-[26px] p-5 space-y-4 lg:sticky lg:top-6"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CreditCard className="w-4 h-4 text-[#1C6EF2]" />
              <h2 className="text-base font-extrabold text-slate-900">
                {editingId
                  ? 'Edit Rekening / E-Wallet'
                  : 'Tambah Rekening / E-Wallet'}
              </h2>
            </div>
            {editingId && (
              <button
                type="button"
                onClick={resetAccountForm}
                className="text-xs font-bold text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                Batal
              </button>
            )}
          </div>

          <div>
            <label
              htmlFor="admin-pay-kind"
              className="block text-xs font-bold text-slate-600 mb-1"
            >
              Jenis Pembayaran
            </label>
            <LiquidGlassSelect
              id="admin-pay-kind"
              testId="admin-pay-kind-select"
              ariaLabel="Pilih jenis pembayaran"
              value={kind}
              onChange={(val) => setKind(val as PaymentMethodKind)}
              options={[
                {
                  value: 'bank',
                  label: 'Transfer Bank',
                  description: 'BCA, Mandiri, BRI, BNI, SeaBank, dll.',
                },
                {
                  value: 'ewallet',
                  label: 'E-Wallet',
                  description: 'DANA, GoPay, OVO, ShopeePay, LinkAja',
                },
              ]}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="admin-pay-short"
                className="block text-xs font-bold text-slate-600 mb-1"
              >
                Label Singkat
              </label>
              <input
                id="admin-pay-short"
                data-testid="admin-pay-short-input"
                type="text"
                value={shortName}
                onChange={(e) => setShortName(e.target.value)}
                placeholder="BCA / Mandiri / DANA"
                className="w-full rounded-xl liquid-glass-input px-3 py-2.5 text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div>
              <label
                htmlFor="admin-pay-badge"
                className="block text-xs font-bold text-slate-600 mb-1"
              >
                Info Singkat
              </label>
              <input
                id="admin-pay-badge"
                type="text"
                value={badge}
                onChange={(e) => setBadge(e.target.value)}
                placeholder="Verifikasi Cepat"
                className="w-full rounded-xl liquid-glass-input px-3 py-2.5 text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="admin-pay-name"
              className="block text-xs font-bold text-slate-600 mb-1"
            >
              Nama Metode Lengkap
            </label>
            <input
              id="admin-pay-name"
              data-testid="admin-pay-name-input"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Transfer Bank Mandiri"
              className="w-full rounded-xl liquid-glass-input px-3 py-2.5 text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div>
            <label
              htmlFor="admin-pay-number"
              className="block text-xs font-bold text-slate-600 mb-1"
            >
              {kind === 'ewallet' ? 'Nomor HP / E-Wallet' : 'Nomor Rekening'}
            </label>
            <input
              id="admin-pay-number"
              data-testid="admin-pay-number-input"
              type="text"
              value={accountNumber}
              onChange={(e) => setAccountNumber(e.target.value)}
              placeholder={
                kind === 'ewallet' ? 'Contoh: 08xxxxxxxxxx' : 'Contoh: 1234567890'
              }
              className="w-full rounded-xl liquid-glass-input px-3 py-2.5 text-sm font-mono font-extrabold text-slate-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div>
            <label
              htmlFor="admin-pay-holder"
              className="block text-xs font-bold text-slate-600 mb-1"
            >
              Atas Nama
            </label>
            <input
              id="admin-pay-holder"
              data-testid="admin-pay-holder-input"
              type="text"
              value={accountName}
              onChange={(e) => setAccountName(e.target.value)}
              placeholder="SULTAN STORE OFFICIAL"
              className="w-full rounded-xl liquid-glass-input px-3 py-2.5 text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div className="rounded-xl liquid-glass-input px-3.5 py-2.5 flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-700">
              Tampilkan di Checkout
            </span>
            <LiquidGlassSwitch
              ariaLabel="Aktifkan metode di Checkout"
              checked={active}
              onChange={setActive}
            />
          </div>

          <button
            type="submit"
            disabled={savingAccount}
            data-testid="admin-pay-save-btn"
            className="w-full btn-primary-blue h-12 rounded-full text-white text-sm font-extrabold flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
          >
            {savingAccount ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : editingId ? (
              <CheckCircle2 className="w-4 h-4" />
            ) : (
              <Plus className="w-4 h-4" />
            )}
            <span>
              {editingId ? 'Simpan Perubahan Rekening' : 'Tambah Rekening'}
            </span>
          </button>
        </form>

        <div className="lg:col-span-7 space-y-3">
          {nonQrisMethods.map((method) => {
            const isEditing = editingId === method.id;
            return (
              <div
                key={method.id}
                data-testid={`admin-pay-card-${method.id}`}
                className={`glass-card rounded-[22px] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-all ${
                  isEditing ? 'ring-2 ring-[#1C6EF2]' : ''
                }`}
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="w-11 h-11 rounded-2xl bg-blue-50 border border-blue-100 text-[#1C6EF2] flex items-center justify-center shrink-0">
                    {method.kind === 'ewallet' ? (
                      <Smartphone className="w-5 h-5" />
                    ) : (
                      <Landmark className="w-5 h-5" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="text-sm font-extrabold text-slate-900">
                        {method.shortName}
                      </p>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          method.active
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        {method.active ? 'Aktif' : 'Nonaktif'}
                      </span>
                      {method.badge && (
                        <span className="text-[10px] font-bold bg-blue-50 text-[#1C6EF2] px-2 py-0.5 rounded-full">
                          {method.badge}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 truncate mt-0.5">
                      {method.name} · a.n. <strong>{method.accountName}</strong>
                    </p>
                    <p className="text-sm font-mono font-extrabold text-[#1C6EF2] tabular-nums mt-0.5">
                      {method.accountNumber}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <LiquidGlassSwitch
                    ariaLabel={`Aktifkan ${method.shortName}`}
                    checked={method.active}
                    onChange={(next) =>
                      void updatePaymentMethod(method.id, { active: next })
                    }
                  />
                  <button
                    type="button"
                    data-testid={`admin-pay-edit-${method.id}`}
                    onClick={() => startEditAccount(method)}
                    aria-label={`Edit ${method.shortName}`}
                    className="w-9 h-9 rounded-xl bg-blue-50 text-[#1C6EF2] hover:bg-blue-100 flex items-center justify-center cursor-pointer"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setConfirmDelete({
                        id: method.id,
                        label: method.name,
                      })
                    }
                    disabled={paymentMethods.length <= 1}
                    aria-label={`Hapus ${method.shortName}`}
                    className="w-9 h-9 rounded-xl bg-rose-50 text-rose-600 hover:bg-rose-100 disabled:opacity-40 flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <LiquidGlassConfirmModal
        open={Boolean(confirmDelete)}
        title={`Hapus ${confirmDelete?.label ?? ''}?`}
        description="Metode pembayaran ini akan dihapus dan tidak lagi muncul di halaman Checkout."
        confirmLabel="Ya, Hapus"
        cancelLabel="Batal"
        tone="danger"
        onCancel={() => setConfirmDelete(null)}
        onConfirm={() => {
          if (confirmDelete) {
            void deletePaymentMethod(confirmDelete.id);
          }
          setConfirmDelete(null);
        }}
      />
    </div>
  );
}
