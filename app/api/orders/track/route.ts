import { NextRequest, NextResponse } from 'next/server';
import { normalizeOrderLookupQuery } from '@/lib/store/logic';
import { getSupabaseAdminClient } from '@/lib/supabase/admin';
import { mapOrderRow, type DbOrderRow } from '@/lib/supabase/mappers';

export async function GET(request: NextRequest) {
  const rawQuery = request.nextUrl.searchParams.get('q') ?? '';
  const normalized = normalizeOrderLookupQuery(rawQuery);

  // Require at least 4 characters and exact match (prevents bulk order scraping with `?q=rb`)
  const safeToken = normalized.replace(/[^a-z0-9_-]/g, '');
  if (!safeToken || safeToken.length < 4 || safeToken.length > 40) {
    return NextResponse.json({ ok: true, orders: [] });
  }

  const admin = getSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json(
      { ok: false, orders: [], error: 'Layanan pelacakan belum tersedia.' },
      { status: 503 }
    );
  }

  try {
    const looksLikeOrderId = safeToken.startsWith('rbx-');
    const query = looksLikeOrderId
      ? admin
          .from('orders')
          .select('*')
          .ilike('id', `#${safeToken}`)
          .limit(1)
      : admin
          .from('orders')
          .select('*')
          .ilike('roblox_username', safeToken)
          .order('created_at', { ascending: false })
          .limit(10);

    const { data, error } = await query;
    if (error) throw error;

    // Sanitized public tracking payload (never exposes signed proof URLs, gateway secrets/QR/VA, or internal Stocker identities)
    const orders = ((data ?? []) as DbOrderRow[]).map((row) => {
      const mapped = mapOrderRow(row, null);
      const safeTimeline = mapped.timeline.map((step) => ({
        status: step.status,
        label: step.label,
        timestamp: step.timestamp,
        note: step.note
          ? step.note
              .replace(
                /\b(?:via\s+|oleh\s+)?(?:Tim\s+)?Stocker(?:\s+@[A-Za-z0-9_]+)?/gi,
                'Tim Sultan Store'
              )
              .replace(/\bvia\s+doit\.id\b/gi, 'otomatis')
          : undefined,
      }));
      return {
        ...mapped,
        timeline: safeTimeline,
        proof: undefined,
        gatewayPaymentId: undefined,
        gatewayQrContent: undefined,
        gatewayVaNumber: undefined,
        gatewayHostedUrl: undefined,
        gatewayFee: undefined,
        stockerId: undefined,
        stockerUsername: undefined,
        stockerTransferNote: undefined,
        autoAssignedAt: undefined,
        robloxTransferReceiptId: undefined,
      };
    });

    return NextResponse.json({ ok: true, orders });
  } catch (err) {
    console.error('[GET /api/orders/track] error:', err);
    return NextResponse.json(
      {
        ok: false,
        error: 'Gagal melacak pesanan. Coba lagi beberapa saat.',
        orders: [],
      },
      { status: 500 }
    );
  }
}
