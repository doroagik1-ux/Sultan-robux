'use client';

import React, { useRef, useState } from 'react';
import {
  ChevronLeft,
  Copy,
  Crop,
  HardDriveUpload,
  Info,
  Landmark,
  Loader2,
  MessageSquareText,
  ReceiptText,
  RefreshCw,
  ShoppingCart,
  Upload,
  X,
} from 'lucide-react';
import { useStore } from '@/lib/store/context';
import { formatShortDateTime, formatRupiah } from '@/lib/store/logic';
import { DynamicQrisCard } from './DynamicQrisCard';
import { GatewayPaymentView } from './GatewayPaymentView';

function compressImageToFile(
  file: File
): Promise<{ dataUrl: string; compressedFile: File }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new window.Image();
      img.onload = () => {
        const maxDim = 1080;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve({ dataUrl: String(reader.result), compressedFile: file });
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
        canvas.toBlob(
          (blob) => {
            if (!blob) {
              resolve({ dataUrl, compressedFile: file });
              return;
            }
            const nextFile = new File([blob], `proof-${Date.now()}.jpg`, {
              type: 'image/jpeg',
            });
            resolve({ dataUrl, compressedFile: nextFile });
          },
          'image/jpeg',
          0.85
        );
      };
      img.onerror = reject;
      img.src = String(reader.result);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export function UploadProofView() {
  const {
    activeOrder,
    paymentMethods,
    goBack,
    goOrders,
    submitPaymentProof,
    showToast,
  } = useStore();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [proofImage, setProofImage] = useState<string>(
    activeOrder?.proof?.imageDataUrl ?? ''
  );
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [cropped, setCropped] = useState(false);
  const [note, setNote] = useState(activeOrder?.proof?.note ?? '');
  const [uploading, setUploading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!activeOrder) {
    return (
      <div className="glass-card rounded-[24px] p-8 text-center space-y-4 my-6">
        <p className="text-base font-bold text-slate-900">
          Pesanan tidak ditemukan
        </p>
        <button
          type="button"
          onClick={goOrders}
          className="btn-primary-blue px-5 py-2.5 rounded-xl text-white font-bold text-sm cursor-pointer"
        >
          Lihat Daftar Pesanan
        </button>
      </div>
    );
  }

  // Orders paid via doit.id gateway use the real-time automatic QRIS/VA payment screen
  if (activeOrder.paymentProvider === 'doit') {
    return <GatewayPaymentView order={activeOrder} />;
  }

  const paymentMethod =
    paymentMethods.find((m) => m.id === activeOrder.paymentMethod) ??
    paymentMethods[0];
  const hasProof = Boolean(proofImage && proofFile);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setErrorMsg('Format file harus berupa gambar (JPG, PNG, atau WebP).');
      return;
    }
    try {
      const { dataUrl, compressedFile } = await compressImageToFile(file);
      setProofImage(dataUrl);
      setProofFile(compressedFile);
      setErrorMsg(null);
      showToast('Foto bukti transfer siap dikirim.', 'success');
    } catch {
      setErrorMsg('Gagal membaca file gambar. Coba file lain.');
    }
  };

  const handleClearProof = () => {
    setProofImage('');
    setProofFile(null);
    setCropped(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleCopyAccountNumber = async () => {
    if (!paymentMethod) return;
    try {
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(
          paymentMethod.accountNumber.replace(/\s+/g, '')
        );
      }
      showToast('Nomor rekening disalin!', 'success');
    } catch {
      showToast(`Rekening: ${paymentMethod.accountNumber}`, 'info');
    }
  };

  const handleCopyNominal = async () => {
    try {
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(String(activeOrder.totalPrice));
      }
      showToast(
        `Nominal ${formatRupiah(activeOrder.totalPrice)} disalin!`,
        'success'
      );
    } catch {
      showToast(`Nominal: ${formatRupiah(activeOrder.totalPrice)}`, 'info');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (uploading) return;
    if (!proofFile || !proofImage) {
      setErrorMsg('Silakan unggah foto/screenshot bukti transfer terlebih dahulu.');
      showToast('Foto bukti pembayaran belum dipilih.', 'error');
      return;
    }
    setErrorMsg(null);
    setUploading(true);
    const res = await submitPaymentProof(activeOrder.id, {
      file: proofFile,
      proof: {
        imageDataUrl: proofImage,
        refNumber: '',
        bankName: paymentMethod?.shortName ?? 'Transfer',
        uploadedAt: formatShortDateTime(new Date().toISOString()),
        note: note.trim().slice(0, 200),
        cropped,
      },
    });
    setUploading(false);
    if (!res.ok && res.error) {
      setErrorMsg(res.error);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5 pb-12" noValidate>
      <div className="flex items-center gap-3 pt-1">
        <button
          type="button"
          onClick={goBack}
          aria-label="Kembali"
          className="w-11 h-11 rounded-full glass-card flex items-center justify-center text-slate-800 hover:text-[#1C6EF2] transition-colors shrink-0 cursor-pointer"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
        <div className="min-w-0">
          <h1 className="text-[20px] sm:text-2xl font-extrabold tracking-tight text-slate-900 leading-tight truncate">
            Upload Bukti Pembayaran
          </h1>
          <p className="text-xs sm:text-sm font-medium text-slate-500 truncate">
            Unggah bukti transfer agar pesananmu segera diproses
          </p>
        </div>
      </div>

      <div className="glass-card rounded-[22px] p-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-11 h-11 rounded-2xl bg-blue-50 text-[#1C6EF2] flex items-center justify-center shrink-0">
            <ShoppingCart className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-sm sm:text-base font-extrabold text-slate-900 font-mono truncate">
              Pesanan {activeOrder.id}
            </p>
            <p className="text-xs sm:text-sm font-semibold text-slate-500 tabular-nums">
              {activeOrder.productName} • {formatRupiah(activeOrder.totalPrice)}
            </p>
          </div>
        </div>
        <span className="btn-primary-blue text-white text-[11px] sm:text-xs font-bold px-3 py-1.5 rounded-full whitespace-nowrap shrink-0">
          Menunggu Bukti
        </span>
      </div>

      {paymentMethod?.kind === 'qris' ? (
        <DynamicQrisCard
          qrisPayload={paymentMethod.qrisPayload}
          amount={activeOrder.totalPrice}
          merchantName={
            paymentMethod.qrisMerchantName || paymentMethod.accountName
          }
          merchantCity={paymentMethod.qrisMerchantCity}
          nmid={paymentMethod.qrisNmid || paymentMethod.accountNumber}
          orderId={activeOrder.id}
          onToast={showToast}
        />
      ) : paymentMethod ? (
        <div className="glass-card rounded-[20px] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-blue-50 text-[#1C6EF2] flex items-center justify-center shrink-0">
              <Landmark className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-slate-500">
                Transfer ke {paymentMethod.name}
              </p>
              <p className="text-sm font-extrabold font-mono text-slate-900 tabular-nums">
                {paymentMethod.accountNumber} · {paymentMethod.accountName}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopyAccountNumber}
              className="px-3 py-2 rounded-xl bg-white border border-blue-100 text-slate-700 hover:text-[#1C6EF2] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>Salin Rek</span>
            </button>
            <button
              type="button"
              onClick={handleCopyNominal}
              className="px-3 py-2 rounded-xl bg-blue-50 text-[#1C6EF2] hover:bg-blue-100 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>Salin Nominal</span>
            </button>
          </div>
        </div>
      ) : null}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <section className="lg:col-span-7 glass-card rounded-[26px] p-5 space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-blue-50 text-[#1C6EF2] flex items-center justify-center">
              <ReceiptText className="w-4 h-4" strokeWidth={1.85} />
            </div>
            <h2 className="text-base font-extrabold text-slate-900">
              Foto Bukti Transfer
            </h2>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleFileChange}
            className="hidden"
            aria-label="Pilih file foto bukti pembayaran"
          />

          {hasProof ? (
            <div className="space-y-3.5">
              <div className="relative rounded-[22px] sky-banner-bg p-4 sm:p-6 flex items-center justify-center overflow-hidden min-h-[260px]">
                <button
                  type="button"
                  onClick={handleClearProof}
                  aria-label="Hapus bukti pembayaran"
                  className="absolute top-3 right-3 z-10 w-9 h-9 rounded-full bg-white/95 shadow-md flex items-center justify-center text-slate-700 hover:text-rose-600 transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>

                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={proofImage}
                  alt="Preview bukti transfer"
                  className={`rounded-2xl shadow-lg transition-transform duration-200 max-h-[300px] ${
                    cropped
                      ? 'w-56 h-56 object-cover scale-105'
                      : 'w-auto max-w-full object-contain'
                  }`}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="glass-card rounded-full py-3 px-4 text-sm font-bold text-slate-800 hover:text-[#1C6EF2] flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4 text-[#1C6EF2]" />
                  <span>Ganti Foto</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCropped((prev) => !prev);
                    showToast(
                      cropped
                        ? 'Tampilan penuh dikembalikan.'
                        : 'Mode potong fokus struk aktif.',
                      'info'
                    );
                  }}
                  className={`rounded-full py-3 px-4 text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                    cropped
                      ? 'bg-blue-100 text-[#1C6EF2] border border-blue-200'
                      : 'glass-card text-slate-800 hover:text-[#1C6EF2]'
                  }`}
                >
                  <Crop className="w-4 h-4 text-[#1C6EF2]" />
                  <span>{cropped ? 'Reset Potong' : 'Potong'}</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="rounded-[22px] border-2 border-dashed border-blue-200 bg-blue-50/40 p-7 text-center space-y-4">
              <div className="w-14 h-14 rounded-2xl bg-white shadow-sm text-[#1C6EF2] flex items-center justify-center mx-auto">
                <Upload className="w-6 h-6" />
              </div>
              <div>
                <p className="text-sm font-extrabold text-slate-900">
                  Unggah Foto / Screenshot Bukti Transfer
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Format JPG, PNG, atau WebP (maks. 5 MB). Pastikan nominal & tanggal transfer terbaca jelas.
                </p>
              </div>
              <div className="flex items-center justify-center pt-1">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full sm:w-auto btn-primary-blue px-6 py-3 rounded-xl text-white text-xs sm:text-sm font-bold cursor-pointer"
                >
                  Pilih Foto Bukti Transfer
                </button>
              </div>
            </div>
          )}

          {errorMsg && (
            <p role="alert" className="text-xs font-bold text-rose-600">
              {errorMsg}
            </p>
          )}
        </section>

        <div className="lg:col-span-5 space-y-4">
          <section className="glass-card rounded-[24px] p-5 space-y-3">
            <div className="flex items-center gap-2">
              <MessageSquareText
                className="w-4 h-4 text-[#1C6EF2]"
                strokeWidth={1.85}
              />
              <label
                htmlFor="proof-note-textarea"
                className="text-sm font-extrabold text-slate-900"
              >
                Keterangan{' '}
                <span className="font-medium text-slate-500">(Opsional)</span>
              </label>
            </div>

            <div className="rounded-2xl bg-[#F6F9FF] border border-blue-100/80 p-3.5 focus-within:ring-2 focus-within:ring-blue-500 focus-within:bg-white transition-colors">
              <textarea
                id="proof-note-textarea"
                rows={3}
                maxLength={200}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Contoh: Sudah transfer via QRIS BCA a.n. Budi..."
                className="w-full bg-transparent text-sm font-medium text-slate-800 placeholder:text-slate-400 resize-none focus:outline-none"
              />
              <div className="text-right text-[11px] font-semibold text-slate-400 tabular-nums">
                {note.length}/200
              </div>
            </div>
          </section>

          <div className="glass-card rounded-[20px] px-4 py-3.5 flex items-start gap-3">
            <Info className="w-4 h-4 text-[#1C6EF2] shrink-0 mt-0.5" />
            <p className="text-xs font-medium text-slate-600 leading-relaxed">
              Pastikan foto bukti transfer jelas, tidak terpotong, dan nominalnya pas{' '}
              <span className="font-extrabold text-[#1C6EF2] tabular-nums">
                {formatRupiah(activeOrder.totalPrice)}
              </span>
              .
            </p>
          </div>

          <button
            type="submit"
            disabled={uploading || !hasProof}
            data-testid="upload-proof-submit"
            className="w-full btn-primary-blue h-14 rounded-full text-white text-base font-bold flex items-center justify-center gap-2.5 disabled:opacity-55 transition-transform cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2"
          >
            {uploading ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                <span>Mengunggah Bukti Pembayaran...</span>
              </>
            ) : (
              <>
                <HardDriveUpload className="w-4 h-4" />
                <span>Kirim Bukti Pembayaran</span>
              </>
            )}
          </button>
        </div>
      </div>
    </form>
  );
}
