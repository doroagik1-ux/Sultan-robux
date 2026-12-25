import { NextRequest, NextResponse } from 'next/server';
import {
  getServerAuthContext,
  getSupabaseAdminClient,
} from '@/lib/supabase/admin';

export async function PATCH(request: NextRequest) {
  const admin = getSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json(
      { ok: false, error: 'Layanan belum tersedia saat ini.' },
      { status: 503 }
    );
  }

  const { user } = await getServerAuthContext();
  if (!user) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = (await request.json()) as { id?: string; all?: boolean };
    if (body.all) {
      const { error } = await admin
        .from('notifications')
        .update({ read: true })
        .eq('user_id', user.id)
        .eq('read', false);
      if (error) throw error;
    } else if (body.id) {
      const { error } = await admin
        .from('notifications')
        .update({ read: true })
        .eq('id', body.id)
        .eq('user_id', user.id);
      if (error) throw error;
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('[PATCH /api/notifications] error:', err);
    return NextResponse.json(
      { ok: false, error: 'Gagal memperbarui notifikasi.' },
      { status: 500 }
    );
  }
}
