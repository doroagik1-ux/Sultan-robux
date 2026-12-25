import { NextRequest, NextResponse } from 'next/server';
import {
  sendPushToAdmins,
  sendPushToSingleToken,
  sendPushToUser,
} from '@/lib/firebase/push';
import {
  getServerAuthContext,
  getSupabaseAdminClient,
} from '@/lib/supabase/admin';

export async function POST(request: NextRequest) {
  const { user, isAdmin } = await getServerAuthContext();
  if (!user) {
    return NextResponse.json(
      { ok: false, error: 'Silakan masuk ke akun terlebih dahulu.' },
      { status: 401 }
    );
  }

  try {
    const body = (await request.json().catch(() => ({}))) as {
      token?: string;
    };

    const payload = isAdmin
      ? {
          title: '[Tes Notifikasi] Panel Admin Aktif',
          body: 'Notifikasi pesanan masuk, pembayaran lunas, bukti transfer, dan peringatan Stocker sudah terhubung ke perangkat ini.',
          url: '/admin',
          tag: `sultan-test-${Date.now()}`,
          eventType: 'test' as const,
          requireInteraction: true,
        }
      : {
          title: 'Notifikasi Sultan Store Aktif',
          body: 'Kamu akan menerima pembaruan langsung di perangkat setiap status pesanan Robux berubah.',
          url: '/',
          tag: `sultan-test-${Date.now()}`,
          eventType: 'test' as const,
        };

    const token = String(body.token ?? '').trim();
    let res: { sent: number; failed: number };

    if (token) {
      const admin = getSupabaseAdminClient();
      if (!admin) {
        return NextResponse.json(
          { ok: false, error: 'Layanan belum tersedia.' },
          { status: 503 }
        );
      }
      const { data: owned } = await admin
        .from('fcm_tokens')
        .select('token')
        .eq('token', token)
        .eq('user_id', user.id)
        .maybeSingle();

      if (!owned) {
        return NextResponse.json(
          {
            ok: false,
            error:
              'Perangkat ini belum terdaftar atas akun kamu. Klik Aktifkan Notifikasi kembali.',
          },
          { status: 403 }
        );
      }
      res = await sendPushToSingleToken(token, payload);
    } else {
      res = isAdmin
        ? await sendPushToAdmins(payload)
        : await sendPushToUser(user.id, payload);
    }

    if (res.sent === 0) {
      return NextResponse.json(
        {
          ok: false,
          error:
            'Belum ada perangkat terdaftar. Klik Aktifkan Notifikasi terlebih dahulu.',
        },
        { status: 400 }
      );
    }

    return NextResponse.json({ ok: true, sent: res.sent });
  } catch (err) {
    console.error('[POST /api/fcm/test] error:', err);
    return NextResponse.json(
      { ok: false, error: 'Gagal mengirim tes notifikasi.' },
      { status: 500 }
    );
  }
}
