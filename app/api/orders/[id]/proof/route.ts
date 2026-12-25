import { after, NextRequest, NextResponse } from 'next/server';
import { sendPushToAdmins } from '@/lib/firebase/push';
import {
  GUEST_ORDERS_COOKIE,
  readSignedGuestOrderIds,
  verifyImageMagicBytes,
} from '@/lib/security';
import {
  advanceOrderStatus,
  formatRupiah,
  formatShortDateTime,
} from '@/lib/store/logic';
import {
  createSignedProofUrl,
  getServerAuthContext,
  getSupabaseAdminClient,
  PROOF_STORAGE_BUCKET,
} from '@/lib/supabase/admin';
import { mapOrderRow, type DbOrderRow } from '@/lib/supabase/mappers';
import type { PaymentProof, StoreNotification } from '@/lib/types';

const MAX_BYTES = 5 * 1024 * 1024;

function extFromVerifiedMime(mime: 'image/jpeg' | 'image/png' | 'image/webp'): string {
  if (mime === 'image/png') return 'png';
  if (mime === 'image/webp') return 'webp';
  return 'jpg';
}

export async function POST(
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

  const { id } = await context.params;
  const orderId = decodeURIComponent(id).trim();
  const { user, isAdmin } = await getServerAuthContext();

  try {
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

    // Ownership guard: logged-in owner, admin, OR verified HMAC-signed guest cookie
    if (existing.user_id) {
      if (!isAdmin && user?.id !== existing.user_id) {
        return NextResponse.json(
          { ok: false, error: 'Kamu tidak punya akses ke pesanan ini.' },
          { status: 403 }
        );
      }
    } else if (!isAdmin) {
      const guestOrderIds = readSignedGuestOrderIds(
        request.cookies.get(GUEST_ORDERS_COOKIE)?.value
      );
      if (!guestOrderIds.includes(existing.id)) {
        return NextResponse.json(
          {
            ok: false,
            error:
              'Sesi pesanan tidak cocok. Gunakan browser yang sama saat membuat pesanan atau hubungi CS.',
          },
          { status: 403 }
        );
      }
    }

    // Automatic gateway orders do not accept manual proof uploads
    if (existing.payment_provider === 'doit') {
      return NextResponse.json(
        {
          ok: false,
          error:
            'Pesanan dengan pembayaran otomatis diverifikasi langsung oleh sistem dan tidak memerlukan unggah bukti manual.',
        },
        { status: 400 }
      );
    }

    // Status transition guard: prevent regressing an already-verified/completed order
    if (existing.status !== 'waiting_proof' && !isAdmin) {
      return NextResponse.json(
        {
          ok: false,
          error:
            'Bukti transfer untuk pesanan ini sudah diterima atau sedang diproses.',
        },
        { status: 409 }
      );
    }

    const formData = await request.formData();
    const fileEntry = formData.get('file');
    const bankName = String(formData.get('bankName') ?? 'Transfer')
      .trim()
      .slice(0, 40);
    const refNumber = String(formData.get('refNumber') ?? '')
      .trim()
      .slice(0, 40);
    const note = String(formData.get('note') ?? '').trim().slice(0, 200);
    const cropped = formData.get('cropped') === 'true';

    // Real photo upload is mandatory in production (no demo receipt bypass)
    if (!fileEntry || !(fileEntry instanceof File) || fileEntry.size <= 0) {
      return NextResponse.json(
        { ok: false, error: 'Foto bukti transfer wajib diunggah.' },
        { status: 400 }
      );
    }

    if (fileEntry.size > MAX_BYTES) {
      return NextResponse.json(
        { ok: false, error: 'Ukuran gambar maksimal 5 MB.' },
        { status: 400 }
      );
    }

    const arrayBuffer = await fileEntry.arrayBuffer();
    const verifiedMime = verifyImageMagicBytes(new Uint8Array(arrayBuffer));
    if (!verifiedMime) {
      return NextResponse.json(
        {
          ok: false,
          error: 'File tidak valid. Unggah gambar asli berformat JPG, PNG, atau WebP.',
        },
        { status: 400 }
      );
    }

    const folder = user?.id ?? existing.user_id ?? 'guest';
    const safeOrderSlug = orderId.replace(/[^a-zA-Z0-9-_]/g, '');
    const ext = extFromVerifiedMime(verifiedMime);
    const objectPath = `${folder}/${safeOrderSlug}-${Date.now()}.${ext}`;

    const { error: uploadErr } = await admin.storage
      .from(PROOF_STORAGE_BUCKET)
      .upload(objectPath, arrayBuffer, {
        contentType: verifiedMime,
        upsert: true,
      });

    if (uploadErr) {
      console.error('[POST /api/orders/[id]/proof] upload error:', uploadErr);
      return NextResponse.json(
        {
          ok: false,
          error: 'Gagal mengunggah foto bukti transfer. Coba beberapa saat lagi.',
        },
        { status: 500 }
      );
    }

    const formattedNow = formatShortDateTime(new Date().toISOString());
    const proofPayload: PaymentProof = {
      imageDataUrl: '',
      storagePath: objectPath,
      refNumber,
      bankName,
      uploadedAt: formattedNow,
      note,
      cropped,
    };

    const currentMapped = mapOrderRow(existing);
    const advanced = advanceOrderStatus(
      currentMapped,
      'payment_received',
      formattedNow
    );

    const { data: updatedRow, error: updateErr } = await admin
      .from('orders')
      .update({
        status: advanced.status,
        timeline: advanced.timeline,
        proof: proofPayload,
      })
      .eq('id', orderId)
      .select('*')
      .single();

    if (updateErr) throw updateErr;

    const signedUrl = await createSignedProofUrl(objectPath);

    let notification: StoreNotification | null = null;
    const notifUserId = existing.user_id ?? user?.id;
    if (notifUserId) {
      const notifId = `notif-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
      const notifTitle = 'Bukti Pembayaran Terkirim';
      const notifMessage = `Bukti transfer untuk ${orderId} sudah diterima dan sedang dicek admin.`;
      notification = {
        id: notifId,
        title: notifTitle,
        message: notifMessage,
        createdAt: formattedNow,
        read: false,
        orderId,
      };
      after(async () => {
        try {
          await admin.from('notifications').insert({
            id: notifId,
            user_id: notifUserId,
            title: notifTitle,
            message: notifMessage,
            order_id: orderId,
            read: false,
          });
        } catch {
          // Non-critical
        }
      });
    }

    // Push high-priority FCM alert to Admin phones when buyer uploads transfer proof
    after(async () => {
      await sendPushToAdmins({
        title: `[Bukti Transfer] ${orderId}`,
        body: `${existing.product_name} (${formatRupiah(existing.total_price)}) telah mengunggah bukti transfer. Silakan periksa di Panel Admin.`,
        url: '/admin',
        orderId,
        tag: `order-proof-${orderId}`,
        eventType: 'proof_uploaded',
        requireInteraction: true,
      });
    });

    return NextResponse.json({
      ok: true,
      storagePath: objectPath,
      order: mapOrderRow(updatedRow as DbOrderRow, signedUrl),
      notification,
    });
  } catch (err) {
    console.error('[POST /api/orders/[id]/proof] error:', err);
    return NextResponse.json(
      {
        ok: false,
        error: 'Gagal mengunggah bukti pembayaran. Silakan coba lagi.',
      },
      { status: 500 }
    );
  }
}
