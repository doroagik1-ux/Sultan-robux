import { NextRequest, NextResponse } from 'next/server';
import {
  getServerAuthContext,
  getSupabaseAdminClient,
} from '@/lib/supabase/admin';

export async function GET() {
  const admin = getSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json(
      { ok: false, error: 'Layanan belum tersedia.' },
      { status: 503 }
    );
  }

  const { user, isAdmin } = await getServerAuthContext();
  if (!user) {
    return NextResponse.json({ ok: true, count: 0, adminCount: 0 });
  }

  try {
    const [ownRes, adminRes] = await Promise.all([
      admin
        .from('fcm_tokens')
        .select('token', { count: 'exact', head: true })
        .eq('user_id', user.id),
      isAdmin
        ? admin
            .from('fcm_tokens')
            .select('token', { count: 'exact', head: true })
            .eq('role', 'admin')
        : Promise.resolve({ count: 0 }),
    ]);

    return NextResponse.json({
      ok: true,
      count: ownRes.count ?? 0,
      adminCount: adminRes.count ?? 0,
    });
  } catch {
    return NextResponse.json({ ok: true, count: 0, adminCount: 0 });
  }
}

export async function POST(request: NextRequest) {
  const admin = getSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json(
      { ok: false, error: 'Layanan belum tersedia.' },
      { status: 503 }
    );
  }

  const { user, isAdmin } = await getServerAuthContext();
  if (!user) {
    return NextResponse.json(
      { ok: false, error: 'Masuk ke akun dulu untuk mengaktifkan notifikasi HP.' },
      { status: 401 }
    );
  }

  try {
    const body = (await request.json()) as {
      token?: string;
      deviceLabel?: string;
      orderAlerts?: boolean;
      promoAlerts?: boolean;
    };

    const token = String(body.token ?? '').trim();
    if (!token || token.length < 30 || token.length > 512) {
      return NextResponse.json(
        { ok: false, error: 'Token notifikasi perangkat tidak valid.' },
        { status: 400 }
      );
    }

    const deviceLabel = String(body.deviceLabel ?? 'Browser').trim().slice(0, 80);

    const { error } = await admin.from('fcm_tokens').upsert(
      {
        token,
        user_id: user.id,
        role: isAdmin ? 'admin' : 'customer',
        device_label: deviceLabel,
        order_alerts: body.orderAlerts !== false,
        promo_alerts: body.promoAlerts !== false,
      },
      { onConflict: 'token' }
    );

    if (error) throw error;

    return NextResponse.json({
      ok: true,
      role: isAdmin ? 'admin' : 'customer',
    });
  } catch (err) {
    console.error('[POST /api/fcm/register] error:', err);
    return NextResponse.json(
      { ok: false, error: 'Gagal menyimpan token notifikasi perangkat.' },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  const admin = getSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json({ ok: true });
  }

  const { user } = await getServerAuthContext();
  if (!user) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = (await request.json().catch(() => ({}))) as { token?: string };
    const token = String(body.token ?? '').trim();

    if (token) {
      await admin
        .from('fcm_tokens')
        .delete()
        .eq('token', token)
        .eq('user_id', user.id);
    } else {
      await admin.from('fcm_tokens').delete().eq('user_id', user.id);
    }

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { ok: false, error: 'Gagal menonaktifkan notifikasi.' },
      { status: 500 }
    );
  }
}
