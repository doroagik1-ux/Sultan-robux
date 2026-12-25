import { NextRequest, NextResponse } from 'next/server';
import { invalidateCatalogCache } from '@/lib/store/server-cache';
import {
  getServerAuthContext,
  getSupabaseAdminClient,
} from '@/lib/supabase/admin';
import { mapProductRow, type DbProductRow } from '@/lib/supabase/mappers';
import type { RobuxProduct } from '@/lib/types';

const ALLOWED_BADGES = new Set(['Populer', 'Hemat', 'Custom']);
const ALLOWED_STACKS = new Set(['single', 'double', 'stack', 'mega']);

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
  if (!user) return NextResponse.json({ ok: false, error: 'Silakan masuk sebagai admin.' }, { status: 401 });
  if (!isAdmin) return NextResponse.json({ ok: false, error: 'Khusus pengelola toko.' }, { status: 403 });

  const { id } = await context.params;
  try {
    const patch = (await request.json()) as Partial<RobuxProduct>;
    const updateObj: Record<string, unknown> = {};

    if (patch.robuxAmount !== undefined) {
      const amt = Math.round(Number(patch.robuxAmount));
      if (!Number.isFinite(amt) || amt < 10 || amt > 1_000_000) {
        return NextResponse.json({ ok: false, error: 'Jumlah Robux tidak valid.' }, { status: 400 });
      }
      updateObj.robux_amount = amt;
    }
    if (patch.price !== undefined) {
      const prc = Math.round(Number(patch.price));
      if (!Number.isFinite(prc) || prc < 1000) {
        return NextResponse.json({ ok: false, error: 'Harga minimal Rp1.000.' }, { status: 400 });
      }
      updateObj.price = prc;
    }
    if (typeof patch.name === 'string' && patch.name.trim()) {
      updateObj.name = patch.name.trim().slice(0, 80);
    }
    if (typeof patch.shortDesc === 'string') {
      updateObj.short_desc = patch.shortDesc.trim().slice(0, 140);
    }
    if (typeof patch.description === 'string') {
      updateObj.description = patch.description.trim().slice(0, 400);
    }
    if (patch.originalPrice !== undefined) {
      updateObj.original_price =
        patch.originalPrice === null ? null : Math.max(0, Math.round(Number(patch.originalPrice)));
    }
    if (patch.badge !== undefined) {
      updateObj.badge =
        typeof patch.badge === 'string' && ALLOWED_BADGES.has(patch.badge)
          ? patch.badge
          : null;
    }
    if (typeof patch.stackStyle === 'string' && ALLOWED_STACKS.has(patch.stackStyle)) {
      updateObj.stack_style = patch.stackStyle;
    }
    if (patch.featured !== undefined) updateObj.featured = Boolean(patch.featured);
    if (patch.inStock !== undefined) updateObj.in_stock = Boolean(patch.inStock);

    if (Object.keys(updateObj).length === 0) {
      return NextResponse.json(
        { ok: false, error: 'Tidak ada perubahan produk yang dikirim.' },
        { status: 400 }
      );
    }

    const { data, error } = await admin
      .from('products')
      .update(updateObj)
      .eq('id', decodeURIComponent(id))
      .select('*')
      .single();

    if (error) throw error;
    invalidateCatalogCache('products');
    return NextResponse.json({ ok: true, product: mapProductRow(data as DbProductRow) });
  } catch (err) {
    console.error('[PATCH /api/admin/products/[id]] error:', err);
    return NextResponse.json(
      { ok: false, error: 'Gagal memperbarui paket produk.' },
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
  if (!user) return NextResponse.json({ ok: false, error: 'Silakan masuk sebagai admin.' }, { status: 401 });
  if (!isAdmin) return NextResponse.json({ ok: false, error: 'Khusus pengelola toko.' }, { status: 403 });

  const { id } = await context.params;
  try {
    const { error } = await admin
      .from('products')
      .delete()
      .eq('id', decodeURIComponent(id));
    if (error) throw error;
    invalidateCatalogCache('products');
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('[DELETE /api/admin/products/[id]] error:', err);
    return NextResponse.json(
      { ok: false, error: 'Gagal menghapus paket produk.' },
      { status: 500 }
    );
  }
}
