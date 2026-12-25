'use client';

import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronRight,
  Clock,
  ShoppingCart,
  Upload,
} from 'lucide-react';
import { useStore } from '@/lib/store/context';
import {
  DELIVERY_METHOD_LABELS,
  formatRupiah,
  ORDER_BADGE_LABELS,
} from '@/lib/store/logic';
import { RobuxCube } from '../shared/RobuxCube';
import { RobloxAvatar } from '../shared/RobloxAccountVerifier';

type OrderFilter = 'semua' | 'waiting_proof' | 'diproses' | 'completed';

export function OrdersListView() {
  const {
    orders,
    openOrderDetail,
    openUploadProof,
    goProducts,
  } = useStore();

  const [filter, setFilter] = useState<OrderFilter>('semua');

  const filtered = useMemo(() => {
    return orders.filter((order) => {
      if (filter === 'semua') return true;
      if (filter === 'waiting_proof') return order.status === 'waiting_proof';
      if (filter === 'completed') return order.status === 'completed';
      return (
        order.status === 'payment_received' ||
        order.status === 'processing' ||
        order.status === 'robux_sent'
      );
    });
  }, [orders, filter]);

  return (
    <div className="space-y-5 pb-24 md:pb-12">
      <div className="pt-1 flex items-center justify-between gap-3">
        <div>
          <h1 className="text-[24px] sm:text-2xl font-extrabold tracking-tight text-slate-900">
            Pesanan Saya
          </h1>
          <p className="text-xs sm:text-sm font-medium text-slate-500">
            Lihat dan pantau semua pesanan Robux kamu
          </p>
        </div>
        <button
          type="button"
          onClick={() => goProducts('semua')}
          className="hidden sm:inline-flex items-center gap-2 btn-primary-blue px-4 py-2.5 rounded-xl text-white text-xs font-bold cursor-pointer"
        >
          <ShoppingCart className="w-4 h-4" />
          <span>Pesan Robux</span>
        </button>
      </div>

      <div
        role="tablist"
        aria-label="Filter status pesanan"
        className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5"
      >
        {(
          [
            { id: 'semua', label: 'Semua' },
            { id: 'waiting_proof', label: 'Menunggu Bayar' },
            { id: 'diproses', label: 'Diproses' },
            { id: 'completed', label: 'Selesai' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={filter === tab.id}
            onClick={() => setFilter(tab.id)}
            className={`px-4 py-2 rounded-full text-xs sm:text-sm font-bold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
              filter === tab.id
                ? 'btn-primary-blue text-white'
                : 'glass-card text-slate-600 hover:text-[#1C6EF2]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="glass-card rounded-[24px] p-10 text-center space-y-3">
          <p className="text-base font-extrabold text-slate-900">
            Belum ada pesanan di kategori ini
          </p>
          <p className="text-sm text-slate-500">
            Pilih paket Robux untuk memulai. Seluruh riwayat pesananmu akan tampil di sini.
          </p>
          <button
            type="button"
            onClick={() => goProducts('semua')}
            className="btn-primary-blue px-5 py-2.5 rounded-xl text-white text-sm font-bold cursor-pointer"
          >
            Lihat Paket Robux
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((order) => {
            const isDone = order.status === 'completed';
            const isWaiting = order.status === 'waiting_proof';
            return (
              <article
                key={order.id}
                className="glass-card rounded-[24px] p-4 sm:p-5 flex flex-col justify-between gap-4 hover:shadow-[0_14px_30px_-10px_rgba(37,99,235,0.16)] transition-shadow"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    {order.robloxAvatarUrl ? (
                      <RobloxAvatar
                        avatarUrl={order.robloxAvatarUrl}
                        username={order.robloxUsername}
                        size="sm"
                      />
                    ) : (
                      <RobuxCube variant="single" size="sm" className="shrink-0" />
                    )}
                    <div className="min-w-0">
                      <p className="text-xs font-mono font-bold text-slate-500 truncate">
                        Pesanan {order.id}
                      </p>
                      <h2 className="text-base font-extrabold text-slate-900 truncate">
                        {order.productName}{' '}
                        {order.quantity > 1 && (
                          <span className="text-xs font-bold text-slate-500">
                            x{order.quantity}
                          </span>
                        )}
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5 truncate">
                        @{order.robloxUsername} ·{' '}
                        {DELIVERY_METHOD_LABELS[order.deliveryMethod ?? 'transfer']}
                      </p>
                    </div>
                  </div>

                  <span
                    className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-[11px] font-bold whitespace-nowrap shrink-0 ${
                      isDone
                        ? 'bg-emerald-500 text-white'
                        : isWaiting
                          ? 'bg-amber-50 text-amber-700 border border-amber-200'
                          : 'bg-blue-50 text-[#1C6EF2] border border-blue-200'
                    }`}
                  >
                    {isDone ? (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    ) : (
                      <Clock className="w-3.5 h-3.5" />
                    )}
                    {isWaiting && order.paymentProvider === 'doit'
                      ? 'Menunggu Bayar'
                      : ORDER_BADGE_LABELS[order.status]}
                  </span>
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-semibold text-slate-400">
                      Total Bayar
                    </p>
                    <p className="text-base font-extrabold text-[#1C6EF2] tabular-nums">
                      {formatRupiah(order.totalPrice)}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    {isWaiting && (
                      <button
                        type="button"
                        onClick={() => openUploadProof(order.id)}
                        className="btn-primary-blue px-3.5 py-2 rounded-xl text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>
                          {order.paymentProvider === 'doit'
                            ? 'Bayar Sekarang'
                            : 'Upload Bukti'}
                        </span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => openOrderDetail(order.id)}
                      className="px-3.5 py-2 rounded-xl bg-blue-50 text-[#1C6EF2] hover:bg-blue-100 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <span>Detail</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
