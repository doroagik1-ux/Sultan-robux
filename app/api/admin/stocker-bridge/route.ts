import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { generateBridgeKey } from '@/lib/stocker/bridge';
import {
  getServerAuthContext,
  getSupabaseAdminClient,
} from '@/lib/supabase/admin';
import {
  mapStockerBridgeKeyRow,
  type DbStockerBridgeKeyRow,
} from '@/lib/supabase/mappers';

export async function GET() {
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

  try {
    const { data, error } = await admin
      .from('stocker_bridge_keys')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(20);
    if (error) throw error;

    return NextResponse.json({
      ok: true,
      keys: ((data ?? []) as DbStockerBridgeKeyRow[]).map(mapStockerBridgeKeyRow),
    });
  } catch (err) {
    console.error('[GET /api/admin/stocker-bridge] error:', err);
    return NextResponse.json(
      { ok: false, error: 'Gagal memuat kunci Worker Stocker.' },
      { status: 500 }
    );
  }
}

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

  try {
    const body = (await request.json().catch(() => ({}))) as {
      label?: string;
      universeId?: string;
    };

    const label =
      String(body.label ?? '').trim().slice(0, 60) || 'Worker Termux Utama';
    const cleanUniverseId = String(body.universeId ?? '')
      .trim()
      .replace(/\D/g, '')
      .slice(0, 20);

    const generated = generateBridgeKey();
    const id = `brk-${Date.now().toString(36)}-${crypto
      .randomBytes(2)
      .toString('hex')}`;

    const { data, error } = await admin
      .from('stocker_bridge_keys')
      .insert({
        id,
        label,
        key_prefix: generated.keyPrefix,
        key_hash: generated.keyHash,
        universe_id: cleanUniverseId || null,
        active: true,
      })
      .select('*')
      .single();

    if (error) throw error;

    return NextResponse.json(
      {
        ok: true,
        bridgeKey: mapStockerBridgeKeyRow(data as DbStockerBridgeKeyRow),
        // Plaintext key returned ONCE upon creation; only SHA-256 hash is stored
        plaintextKey: generated.plaintextKey,
      },
      { status: 201 }
    );
  } catch (err) {
    console.error('[POST /api/admin/stocker-bridge] error:', err);
    return NextResponse.json(
      { ok: false, error: 'Gagal membuat Bridge API Key baru.' },
      { status: 500 }
    );
  }
}
