import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { invalidateCatalogCache } from '@/lib/store/server-cache';
import {
  getServerAuthContext,
  getSupabaseAdminClient,
} from '@/lib/supabase/admin';
import { mapProductRow, type DbProductRow } from '@/lib/supabase/mappers';
import type { ProductBadge, RobuxProduct } from '@/lib/types';

const ALLOWED_BADGES = new Set(['Populer', 'Hemat', 'Custom']);
const ALLOWED_STACKS = new Set(['single', 'double', 'stack', 'mega']);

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
    return NextResponse.json({ ok: false, error: 'Silakan masuk sebagai admin.' }, { status: 401 });
  }
  if (!isAdmin) {
    return NextResponse.json({ ok: false, error: 'Khusus pengelola toko.' }, { status: 403 });
  }

  try {
    const body = (await request.json()) as Partial<Omit<RobuxProduct, 'id'>>;
    const robuxAmount = Math.round(Number(body.robuxAmount));
    const price = Math.round(Number(body.price));

    if (!Number.isFinite(robuxAmount) || robuxAmount < 10 || robuxAmount > 1_000_000 || !Number.isFinite(price) || price < 1000) {
      return NextResponse.json(
        { ok: false, error: 'Jumlah Robux minimal 10 dan harga minimal Rp1.000.' },
        { status: 400 }
      );
    }

    const originalPrice =
      body.originalPrice !== undefined && body.originalPrice !== null
        ? Math.max(price, Math.round(Number(body.originalPrice)))
        : null;
    const badge =
      typeof body.badge === 'string' && ALLOWED_BADGES.has(body.badge)
        ? (body.badge as ProductBadge)
        : null;
    const stackStyle =
      typeof body.stackStyle === 'string' && ALLOWED_STACKS.has(body.stackStyle)
        ? body.stackStyle
        : 'stack';

    const id = `rbx-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;
    const { data, error } = await admin
      .from('products')
      .insert({
        id,
        robux_amount: robuxAmount,
        name: String(body.name ?? '').trim().slice(0, 80) || `${robuxAmount.toLocaleString('id-ID')} Robux`,
        short_desc: String(body.shortDesc ?? '').trim().slice(0, 140) || 'Paket Robux resmi Sultan Store.',
        description:
          String(body.description ?? '').trim().slice(0, 400) ||
          String(body.shortDesc ?? '').trim().slice(0, 140) ||
          `Paket ${robuxAmount.toLocaleString('id-ID')} Robux resmi Sultan Store.`,
        price,
        original_price: originalPrice,
        badge,
        stack_style: stackStyle,
        featured: Boolean(body.featured),
        in_stock: body.inStock ?? true,
        sort_order: 99,
      })
      .select('*')
      .single();

    if (error) throw error;
    invalidateCatalogCache('products');
    return NextResponse.json(
      { ok: true, product: mapProductRow(data as DbProductRow) },
      { status: 201 }
    );
  } catch (err) {
    console.error('[POST /api/admin/products] error:', err);
    return NextResponse.json(
      { ok: false, error: 'Gagal menambahkan paket Robux.' },
      { status: 500 }
    );
  }
}
