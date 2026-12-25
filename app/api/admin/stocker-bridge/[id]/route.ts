import { NextRequest, NextResponse } from 'next/server';
import {
  getServerAuthContext,
  getSupabaseAdminClient,
} from '@/lib/supabase/admin';
import {
  mapStockerBridgeKeyRow,
  type DbStockerBridgeKeyRow,
} from '@/lib/supabase/mappers';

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
  const keyId = decodeURIComponent(id);

  try {
    const body = (await request.json()) as { active?: boolean; label?: string };
    const update: Record<string, unknown> = {};
    if (typeof body.active === 'boolean') update.active = body.active;
    if (typeof body.label === 'string' && body.label.trim()) {
      update.label = body.label.trim().slice(0, 60);
    }

    const { data, error } = await admin
      .from('stocker_bridge_keys')
      .update(update)
      .eq('id', keyId)
      .select('*')
      .single();

    if (error) throw error;
    return NextResponse.json({
      ok: true,
      bridgeKey: mapStockerBridgeKeyRow(data as DbStockerBridgeKeyRow),
    });
  } catch (err) {
    console.error('[PATCH /api/admin/stocker-bridge/[id]] error:', err);
    return NextResponse.json(
      { ok: false, error: 'Gagal memperbarui Bridge API Key.' },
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
  const keyId = decodeURIComponent(id);

  try {
    const { error } = await admin
      .from('stocker_bridge_keys')
      .delete()
      .eq('id', keyId);
    if (error) throw error;
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('[DELETE /api/admin/stocker-bridge/[id]] error:', err);
    return NextResponse.json(
      { ok: false, error: 'Gagal menghapus Bridge API Key.' },
      { status: 500 }
    );
  }
}
