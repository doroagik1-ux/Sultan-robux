import { after, NextRequest, NextResponse } from 'next/server';
import { sendPushToUser } from '@/lib/firebase/push';
import {
  advanceOrderStatus,
  formatShortDateTime,
  ORDER_BADGE_LABELS,
  ORDER_STATUS_SEQUENCE,
} from '@/lib/store/logic';
import {
  createSignedProofUrl,
  getServerAuthContext,
  getSupabaseAdminClient,
  PROOF_STORAGE_BUCKET,
} from '@/lib/supabase/admin';
import { mapOrderRow, type DbOrderRow } from '@/lib/supabase/mappers';
import type { OrderStatus } from '@/lib/types';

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
      { ok: false, error: 'Autentikasi diperlukan.' },
      { status: 401 }
    );
  }
  if (!isAdmin) {
    return NextResponse.json(
      { ok: false, error: 'Akses ditolak. Khusus Admin Toko.' },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  const orderId = decodeURIComponent(id);

  try {
    const body = (await request.json()) as { status: OrderStatus };
    if (!ORDER_STATUS_SEQUENCE.includes(body.status)) {
      return NextResponse.json(
        { ok: false, error: 'Status pesanan tidak valid.' },
        { status: 400 }
      );
    }

    const { data: existingData, error: findErr } = await admin
      .from('orders')
      .select('*')
      .eq('id', orderId)
      .maybeSingle();

    if (findErr) throw findErr;
    if (!existingData) {
      return NextResponse.json(
        { ok: false, error: `Pesanan ${orderId} tidak ditemukan.` },
        { status: 404 }
      );
    }

    const existing = existingData as DbOrderRow;

    // Prevent unsafe rollbacks on gateway-paid or already stocker-dispatched orders
    if (body.status === 'waiting_proof' && existing.gateway_status === 'paid') {
      return NextResponse.json(
        {
          ok: false,
          error:
            'Pesanan yang sudah lunas otomatis via doit.id tidak dapat dikembalikan ke Menunggu Bukti.',
        },
        { status: 409 }
      );
    }
    if (
      existing.stocker_dispatched_at &&
      body.status !== 'completed'
    ) {
      return NextResponse.json(
        {
          ok: false,
          error:
            'Transfer Robux untuk pesanan ini sudah diselesaikan Stocker dan stok sudah terpotong.',
        },
        { status: 409 }
      );
    }

    const formattedNow = formatShortDateTime(new Date().toISOString());
    const advanced = advanceOrderStatus(
      mapOrderRow(existing),
      body.status,
      formattedNow
    );

    const { data: updatedRow, error: updateErr } = await admin
      .from('orders')
      .update({
        status: advanced.status,
        timeline: advanced.timeline,
      })
      .eq('id', orderId)
      .select('*')
      .single();

    if (updateErr) throw updateErr;

    if (existing.user_id) {
      const targetUserId = existing.user_id;
      const pushCopy: Record<OrderStatus, { title: string; body: string }> = {
        waiting_proof: {
          title: 'Bukti Transfer Perlu Diunggah Ulang',
          body: `Buka detail pesanan ${orderId} lalu unggah ulang foto bukti transfer yang terbaca jelas.`,
        },
        payment_received: {
          title: 'Pembayaran Diterima',
          body: `Pembayaran untuk pesanan ${orderId} telah dikonfirmasi. Pesananmu sedang diproses.`,
        },
        processing: {
          title: 'Pesanan Sedang Diproses',
          body: `Pengiriman ${existing.product_name} ke akun @${existing.roblox_username} sedang diproses.`,
        },
        robux_sent: {
          title: 'Robux Sudah Dikirim',
          body: `${existing.product_name} (${orderId}) telah dikirim ke akun @${existing.roblox_username}.`,
        },
        completed: {
          title: 'Pesanan Selesai',
          body: `Top up ${existing.product_name} (${orderId}) selesai diproses. Terima kasih telah bertransaksi di Sultan Store.`,
        },
      };
      const copy = pushCopy[body.status];

      after(async () => {
        await Promise.allSettled([
          admin.from('notifications').insert({
            id: `notif-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
            user_id: targetUserId,
            title: `Update Pesanan ${orderId}`,
            message: `Status pesanan diperbarui menjadi: ${ORDER_BADGE_LABELS[body.status]}.`,
            order_id: orderId,
            read: false,
          }),
          sendPushToUser(targetUserId, {
            title: copy.title,
            body: copy.body,
            url: `/lacak?q=${encodeURIComponent(orderId.replace(/^#/, ''))}`,
            orderId,
            tag: `order-status-${orderId}`,
            eventType: 'order_status',
          }),
        ]);
      });
    }

    const updated = updatedRow as DbOrderRow;
    const signed = updated.proof?.storagePath
      ? await createSignedProofUrl(updated.proof.storagePath)
      : null;

    return NextResponse.json({
      ok: true,
      order: mapOrderRow(updated, signed),
    });
  } catch (err) {
    console.error('[PATCH /api/orders/[id]] error:', err);
    return NextResponse.json(
      {
        ok: false,
        error: 'Gagal memperbarui status pesanan.',
      },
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
      { ok: false, error: 'Autentikasi diperlukan.' },
      { status: 401 }
    );
  }
  if (!isAdmin) {
    return NextResponse.json(
      { ok: false, error: 'Akses ditolak. Khusus Admin Toko.' },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  const orderId = decodeURIComponent(id);

  try {
    const { data: existing } = await admin
      .from('orders')
      .select('proof')
      .eq('id', orderId)
      .maybeSingle();

    const storagePath = (existing?.proof as { storagePath?: string } | null)
      ?.storagePath;
    if (storagePath) {
      await admin.storage.from(PROOF_STORAGE_BUCKET).remove([storagePath]);
    }

    const { error: delErr } = await admin
      .from('orders')
      .delete()
      .eq('id', orderId);
    if (delErr) throw delErr;

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('[DELETE /api/orders/[id]] error:', err);
    return NextResponse.json(
      {
        ok: false,
        error: 'Gagal menghapus pesanan.',
      },
      { status: 500 }
    );
  }
}
