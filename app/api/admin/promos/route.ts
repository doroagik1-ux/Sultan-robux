import crypto from 'node:crypto';
import { after, NextRequest, NextResponse } from 'next/server';
import { sendPromoPushBroadcast } from '@/lib/firebase/push';
import { invalidateCatalogCache } from '@/lib/store/server-cache';
import {
  getServerAuthContext,
  getSupabaseAdminClient,
} from '@/lib/supabase/admin';
import { mapPromoRow, type DbPromoRow } from '@/lib/supabase/mappers';
import type { PromoCode } from '@/lib/types';

export async function POST(request: NextRequest) {
  const admin = getSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json(
      { ok: false, error: 'Layanan belum tersedia saat ini.' },
      { status: 503 }
    );
  }

  const { user, isAdmin } = await getServerAuthContext();
  if (!user) return NextResponse.json({ ok: false, error: 'Silakan masuk sebagai admin.' }, { status: 401 });
  if (!isAdmin) return NextResponse.json({ ok: false, error: 'Khusus pengelola toko.' }, { status: 403 });

  try {
    const body = (await request.json()) as Partial<Omit<PromoCode, 'id'>>;
    const cleanCode = String(body.code ?? '')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9_-]/g, '')
      .slice(0, 24);
    const discountType = body.discountType === 'fixed' ? 'fixed' : 'percent';
    const val = Math.round(Number(body.value));

    if (!cleanCode || cleanCode.length < 3 || !Number.isFinite(val) || val <= 0) {
      return NextResponse.json(
        { ok: false, error: 'Kode promo (min. 3 karakter) dan nilai diskon wajib diisi.' },
        { status: 400 }
      );
    }

    if (discountType === 'percent' && val > 90) {
      return NextResponse.json(
        { ok: false, error: 'Diskon persentase maksimal 90%.' },
        { status: 400 }
      );
    }

    const { data, error } = await admin
      .from('promos')
      .insert({
        id: `promo-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        code: cleanCode,
        title: String(body.title ?? '').trim().slice(0, 80) || `Diskon ${cleanCode}`,
        description:
          String(body.description ?? '').trim().slice(0, 200) ||
          `Promo spesial ${cleanCode}`,
        discount_type: discountType,
        value: val,
        min_spend: Math.max(0, Math.round(Number(body.minSpend) || 0)),
        active: body.active ?? true,
        expires_label: String(body.expiresLabel ?? '31 Des 2026').trim().slice(0, 40),
      })
      .select('*')
      .single();

    if (error) {
      if (error.code === '23505') {
        return NextResponse.json(
          { ok: false, error: `Kode promo ${cleanCode} sudah terdaftar.` },
          { status: 409 }
        );
      }
      throw error;
    }

    invalidateCatalogCache('promos');
    const createdPromo = mapPromoRow(data as DbPromoRow);
    if (createdPromo.active) {
      after(async () => {
        await sendPromoPushBroadcast({
          title: `Promo Baru Sultan Store: ${createdPromo.code}`,
          body: `${createdPromo.title}. Gunakan kode ${createdPromo.code} saat checkout untuk potongan harga langsung.`,
          url: '/',
          tag: `promo-${createdPromo.code}`,
        });
      });
    }
    return NextResponse.json(
      { ok: true, promo: createdPromo },
      { status: 201 }
    );
  } catch (err) {
    console.error('[POST /api/admin/promos] error:', err);
    return NextResponse.json(
      { ok: false, error: 'Gagal menambahkan kode promo.' },
      { status: 500 }
    );
  }
}
