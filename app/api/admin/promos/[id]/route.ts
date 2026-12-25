import { NextRequest, NextResponse } from 'next/server';
import { invalidateCatalogCache } from '@/lib/store/server-cache';
import {
  getServerAuthContext,
  getSupabaseAdminClient,
} from '@/lib/supabase/admin';
import { mapPromoRow, type DbPromoRow } from '@/lib/supabase/mappers';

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
  if (!user) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  if (!isAdmin) return NextResponse.json({ ok: false, error: 'Forbidden' }, { status: 403 });

  const { id } = await context.params;
  try {
    const body = (await request.json()) as { active?: boolean };
    const { data, error } = await admin
      .from('promos')
      .update({ active: Boolean(body.active) })
      .eq('id', decodeURIComponent(id))
      .select('*')
      .single();

    if (error) throw error;
    invalidateCatalogCache('promos');
    return NextResponse.json({ ok: true, promo: mapPromoRow(data as DbPromoRow) });
  } catch (err) {
    console.error('[PATCH /api/admin/promos/[id]] error:', err);
    return NextResponse.json(
      { ok: false, error: 'Gagal memperbarui status promo.' },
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
  if (!user) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  if (!isAdmin) return NextResponse.json({ ok: false, error: 'Forbidden' }, { status: 403 });

  const { id } = await context.params;
  try {
    const { error } = await admin
      .from('promos')
      .delete()
      .eq('id', decodeURIComponent(id));
    if (error) throw error;
    invalidateCatalogCache('promos');
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('[DELETE /api/admin/promos/[id]] error:', err);
    return NextResponse.json(
      { ok: false, error: 'Gagal menghapus kode promo.' },
      { status: 500 }
    );
  }
}
