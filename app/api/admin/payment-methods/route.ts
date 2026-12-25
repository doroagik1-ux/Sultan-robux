import { NextRequest, NextResponse } from 'next/server';
import { parseQrisPayload } from '@/lib/qris/emvco';
import { invalidateCatalogCache } from '@/lib/store/server-cache';
import {
  getServerAuthContext,
  getSupabaseAdminClient,
} from '@/lib/supabase/admin';
import {
  mapPaymentMethodRow,
  type DbPaymentMethodRow,
} from '@/lib/supabase/mappers';
import type {
  DoitRail,
  PaymentMethodKind,
  PaymentProvider,
} from '@/lib/types';

export async function POST(request: NextRequest) {
  const admin = getSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json(
      { ok: false, error: 'Layanan belum tersedia saat ini.' },
      { status: 503 }
    );
  }

  const { user, isAdmin } = await getServerAuthContext();
  if (!user) {
    return NextResponse.json(
      { ok: false, error: 'Silakan masuk sebagai admin.' },
      { status: 401 }
    );
  }
  if (!isAdmin) {
    return NextResponse.json(
      { ok: false, error: 'Khusus pengelola toko.' },
      { status: 403 }
    );
  }

  try {
    const body = (await request.json()) as {
      id?: string;
      kind?: PaymentMethodKind;
      provider?: PaymentProvider;
      gatewayRail?: DoitRail;
      gatewayBankCode?: string;
      name?: string;
      shortName?: string;
      accountNumber?: string;
      accountName?: string;
      badge?: string;
      fee?: number;
      active?: boolean;
      qrisPayload?: string;
      sortOrder?: number;
    };

    const provider: PaymentProvider =
      body.provider === 'doit' ? 'doit' : 'manual';
    const gatewayRail: DoitRail | null =
      provider === 'doit'
        ? body.gatewayRail === 'va' || body.gatewayRail === 'transfer'
          ? body.gatewayRail
          : 'qris'
        : null;
    const gatewayBankCode: string | null =
      provider === 'doit' && body.gatewayBankCode?.trim()
        ? body.gatewayBankCode.trim().toLowerCase().slice(0, 16)
        : null;

    const kind: PaymentMethodKind =
      body.kind === 'qris' || body.kind === 'ewallet' ? body.kind : 'bank';
    const name = String(body.name ?? '').trim().slice(0, 80);
    const shortName = String(body.shortName ?? '').trim().slice(0, 32);
    const accountNumber = String(body.accountNumber ?? '').trim().slice(0, 60);
    const accountName = String(body.accountName ?? '').trim().slice(0, 80);
    const badge = String(body.badge ?? '').trim().slice(0, 40);
    const fee = Math.max(0, Math.round(Number(body.fee) || 0));

    if (!name || !shortName) {
      return NextResponse.json(
        { ok: false, error: 'Nama metode dan label singkat wajib diisi.' },
        { status: 400 }
      );
    }

    let qrisPayload: string | null = null;
    let qrisMerchantName: string | null = null;
    let qrisMerchantCity: string | null = null;
    let qrisNmid: string | null = null;

    if (provider === 'manual') {
      if (kind === 'qris' && body.qrisPayload?.trim()) {
        const parsed = parseQrisPayload(body.qrisPayload);
        if (!parsed.valid) {
          return NextResponse.json(
            { ok: false, error: parsed.error ?? 'Kode QRIS tidak valid.' },
            { status: 400 }
          );
        }
        qrisPayload = parsed.normalizedPayload ?? body.qrisPayload.trim();
        qrisMerchantName = parsed.merchantName || accountName || null;
        qrisMerchantCity = parsed.merchantCity || null;
        qrisNmid = parsed.nmid || accountNumber || null;
      } else if (kind !== 'qris' && (!accountNumber || !accountName)) {
        return NextResponse.json(
          { ok: false, error: 'Nomor rekening dan nama pemilik wajib diisi.' },
          { status: 400 }
        );
      }
    }

    const requestedId = String(body.id ?? '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '')
      .slice(0, 36);
    const slug = shortName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 18);
    const id = requestedId || `${slug || kind}-${String(Date.now()).slice(-5)}`;

    const { data, error } = await admin
      .from('payment_methods')
      .upsert(
        {
          id,
          kind,
          provider,
          gateway_rail: gatewayRail,
          gateway_bank_code: gatewayBankCode,
          name,
          short_name: shortName,
          account_number:
            provider === 'doit'
              ? gatewayBankCode?.toUpperCase() || 'DOIT-QRIS'
              : qrisNmid || accountNumber,
          account_name:
            provider === 'doit'
              ? 'Otomatis via doit.id'
              : qrisMerchantName || accountName,
          badge:
            badge ||
            (provider === 'doit'
              ? 'Otomatis · Instan'
              : kind === 'qris'
                ? 'Nominal Otomatis'
                : 'Aktif'),
          fee,
          active: body.active !== false,
          qris_payload: qrisPayload,
          qris_merchant_name: qrisMerchantName,
          qris_merchant_city: qrisMerchantCity,
          qris_nmid: qrisNmid,
          sort_order:
            typeof body.sortOrder === 'number'
              ? Math.round(body.sortOrder)
              : provider === 'doit'
                ? 5
                : 20,
        },
        { onConflict: 'id' }
      )
      .select('*')
      .single();

    if (error) throw error;
    invalidateCatalogCache('paymentMethods');

    return NextResponse.json(
      {
        ok: true,
        paymentMethod: mapPaymentMethodRow(data as DbPaymentMethodRow),
      },
      { status: 201 }
    );
  } catch (err) {
    console.error('[POST /api/admin/payment-methods] error:', err);
    return NextResponse.json(
      { ok: false, error: 'Gagal menambah metode pembayaran.' },
      { status: 500 }
    );
  }
}
