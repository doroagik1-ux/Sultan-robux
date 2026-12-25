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

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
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

  const { id } = await context.params;
  const methodId = decodeURIComponent(id);

  try {
    const body = (await request.json()) as {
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
      qrisMerchantName?: string;
      qrisMerchantCity?: string;
      qrisNmid?: string;
    };

    const updateFields: Record<string, unknown> = {};
    if (body.kind && ['bank', 'qris', 'ewallet'].includes(body.kind)) {
      updateFields.kind = body.kind;
    }
    if (body.provider && ['manual', 'doit'].includes(body.provider)) {
      updateFields.provider = body.provider;
    }
    if (body.gatewayRail && ['qris', 'va', 'transfer'].includes(body.gatewayRail)) {
      updateFields.gateway_rail = body.gatewayRail;
    }
    if (typeof body.gatewayBankCode === 'string') {
      updateFields.gateway_bank_code =
        body.gatewayBankCode.trim().toLowerCase().slice(0, 16) || null;
    }
    if (typeof body.name === 'string' && body.name.trim()) {
      updateFields.name = body.name.trim().slice(0, 80);
    }
    if (typeof body.shortName === 'string' && body.shortName.trim()) {
      updateFields.short_name = body.shortName.trim().slice(0, 32);
    }
    if (typeof body.accountNumber === 'string') {
      updateFields.account_number = body.accountNumber.trim().slice(0, 60);
    }
    if (typeof body.accountName === 'string') {
      updateFields.account_name = body.accountName.trim().slice(0, 80);
    }
    if (typeof body.badge === 'string') {
      updateFields.badge = body.badge.trim().slice(0, 40);
    }
    if (typeof body.fee === 'number' && body.fee >= 0) {
      updateFields.fee = Math.round(body.fee);
    }
    if (typeof body.active === 'boolean') {
      updateFields.active = body.active;
    }

    if (typeof body.qrisPayload === 'string') {
      const clean = body.qrisPayload.trim();
      if (!clean) {
        updateFields.qris_payload = null;
        updateFields.qris_merchant_name = null;
        updateFields.qris_merchant_city = null;
        updateFields.qris_nmid = null;
      } else {
        const parsed = parseQrisPayload(clean);
        if (!parsed.valid) {
          return NextResponse.json(
            { ok: false, error: parsed.error ?? 'Kode QRIS tidak valid.' },
            { status: 400 }
          );
        }
        updateFields.qris_payload = parsed.normalizedPayload ?? clean;
        updateFields.qris_merchant_name =
          body.qrisMerchantName?.trim() || parsed.merchantName || null;
        updateFields.qris_merchant_city =
          body.qrisMerchantCity?.trim() || parsed.merchantCity || null;
        updateFields.qris_nmid = body.qrisNmid?.trim() || parsed.nmid || null;
        if (!body.accountName && parsed.merchantName) {
          updateFields.account_name = parsed.merchantName;
        }
        if (!body.accountNumber && parsed.nmid) {
          updateFields.account_number = parsed.nmid;
        }
      }
    }

    if (Object.keys(updateFields).length === 0) {
      return NextResponse.json(
        { ok: false, error: 'Tidak ada perubahan metode pembayaran yang dikirim.' },
        { status: 400 }
      );
    }

    const { data, error } = await admin
      .from('payment_methods')
      .update(updateFields)
      .eq('id', methodId)
      .select('*')
      .single();

    if (error) throw error;
    invalidateCatalogCache('paymentMethods');

    return NextResponse.json({
      ok: true,
      paymentMethod: mapPaymentMethodRow(data as DbPaymentMethodRow),
    });
  } catch (err) {
    console.error('[PATCH /api/admin/payment-methods/[id]] error:', err);
    return NextResponse.json(
      { ok: false, error: 'Gagal menyimpan pengaturan pembayaran.' },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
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

  const { id } = await context.params;
  const methodId = decodeURIComponent(id);

  try {
    const { count } = await admin
      .from('payment_methods')
      .select('*', { count: 'exact', head: true });
    if ((count ?? 0) <= 1) {
      return NextResponse.json(
        { ok: false, error: 'Minimal 1 metode pembayaran harus tetap ada.' },
        { status: 400 }
      );
    }

    const { error } = await admin
      .from('payment_methods')
      .delete()
      .eq('id', methodId);
    if (error) throw error;
    invalidateCatalogCache('paymentMethods');

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('[DELETE /api/admin/payment-methods/[id]] error:', err);
    return NextResponse.json(
      { ok: false, error: 'Gagal menghapus metode pembayaran.' },
      { status: 500 }
    );
  }
}
