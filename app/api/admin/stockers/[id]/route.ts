import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import {
  loadMonthDispatchedByStocker,
  loadReservedByStocker,
  loadTodayDispatchedByStocker,
} from '@/lib/stocker/bridge';
import {
  getServerAuthContext,
  getSupabaseAdminClient,
} from '@/lib/supabase/admin';
import {
  mapStockerAccountRow,
  mapStockerLedgerRow,
  type DbStockerAccountRow,
  type DbStockerLedgerRow,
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
  const stockerId = decodeURIComponent(id);

  try {
    const { data: existingData, error: findErr } = await admin
      .from('stocker_accounts')
      .select('*')
      .eq('id', stockerId)
      .maybeSingle();

    if (findErr) throw findErr;
    if (!existingData) {
      return NextResponse.json(
        { ok: false, error: 'Akun stocker tidak ditemukan.' },
        { status: 404 }
      );
    }

    const existing = existingData as DbStockerAccountRow;
    const body = (await request.json()) as {
      label?: string;
      groupId?: string | null;
      groupName?: string | null;
      dailyLimit?: number;
      monthlyLimit?: number;
      lowStockThreshold?: number;
      autoAssignEnabled?: boolean;
      robloxPlusActive?: boolean;
      isPrimary?: boolean;
      active?: boolean;
      notes?: string;
      stockDelta?: number;
      stockNote?: string;
    };

    const updatePayload: Record<string, unknown> = {};
    let ledgerEntry = null;

    if (typeof body.label === 'string' && body.label.trim()) {
      updatePayload.label = body.label.trim().slice(0, 60);
    }
    if (body.groupId !== undefined) {
      const cleanGroupId = String(body.groupId ?? '')
        .trim()
        .replace(/\D/g, '')
        .slice(0, 15);
      updatePayload.group_id = cleanGroupId || null;
      if (!cleanGroupId) {
        updatePayload.group_name = null;
      } else if (typeof body.groupName === 'string') {
        updatePayload.group_name = body.groupName.trim().slice(0, 80) || null;
      }
    }
    if (typeof body.notes === 'string') {
      updatePayload.notes = body.notes.trim().slice(0, 200);
    }
    if (typeof body.active === 'boolean') {
      updatePayload.active = body.active;
    }
    if (typeof body.dailyLimit === 'number' && Number.isFinite(body.dailyLimit)) {
      updatePayload.daily_limit = Math.max(
        0,
        Math.min(10_000_000, Math.round(body.dailyLimit))
      );
    }
    if (
      typeof body.monthlyLimit === 'number' &&
      Number.isFinite(body.monthlyLimit)
    ) {
      updatePayload.monthly_limit = Math.max(
        0,
        Math.min(100_000_000, Math.round(body.monthlyLimit))
      );
    }
    if (
      typeof body.lowStockThreshold === 'number' &&
      Number.isFinite(body.lowStockThreshold)
    ) {
      updatePayload.low_stock_threshold = Math.max(
        0,
        Math.min(10_000_000, Math.round(body.lowStockThreshold))
      );
    }
    if (typeof body.autoAssignEnabled === 'boolean') {
      updatePayload.auto_assign_enabled = body.autoAssignEnabled;
    }
    if (typeof body.robloxPlusActive === 'boolean') {
      updatePayload.roblox_plus_active = body.robloxPlusActive;
    }

    if (body.isPrimary === true) {
      await admin
        .from('stocker_accounts')
        .update({ is_primary: false })
        .neq('id', stockerId)
        .eq('is_primary', true);
      updatePayload.is_primary = true;
      updatePayload.active = true;
    } else if (body.isPrimary === false) {
      updatePayload.is_primary = false;
    }

    const stockDelta =
      body.stockDelta !== undefined ? Math.round(Number(body.stockDelta) || 0) : 0;

    if (stockDelta !== 0) {
      const nextBalance = existing.stock_balance + stockDelta;
      if (nextBalance < 0) {
        return NextResponse.json(
          {
            ok: false,
            error: `Saldo stok tidak boleh negatif. Sisa saat ini ${existing.stock_balance.toLocaleString('id-ID')} R$.`,
          },
          { status: 400 }
        );
      }
      if (nextBalance > 10_000_000) {
        return NextResponse.json(
          { ok: false, error: 'Saldo stok melebihi batas maksimum.' },
          { status: 400 }
        );
      }
      updatePayload.stock_balance = nextBalance;
      const effectiveThreshold =
        typeof updatePayload.low_stock_threshold === 'number'
          ? updatePayload.low_stock_threshold
          : Math.max(0, Number(existing.low_stock_threshold) || 0);
      if (nextBalance > effectiveThreshold) {
        updatePayload.low_stock_alerted_at = null;
      }
    }

    if (Object.keys(updatePayload).length === 0) {
      return NextResponse.json({
        ok: true,
        stocker: mapStockerAccountRow(existing),
        ledgerEntry: null,
      });
    }

    const { data: updatedRow, error: updateErr } = await admin
      .from('stocker_accounts')
      .update(updatePayload)
      .eq('id', stockerId)
      .select('*')
      .single();

    if (updateErr) throw updateErr;
    const updated = updatedRow as DbStockerAccountRow;

    if (stockDelta !== 0) {
      const ledgerId = `ldg-${Date.now().toString(36)}-${crypto
        .randomBytes(3)
        .toString('hex')}`;
      const cleanNote = String(body.stockNote ?? '').trim().slice(0, 160);
      const { data: ledgerRow } = await admin
        .from('stocker_ledger')
        .insert({
          id: ledgerId,
          stocker_id: stockerId,
          order_id: null,
          entry_type: stockDelta > 0 ? 'topup' : 'adjustment',
          amount: stockDelta,
          balance_after: updated.stock_balance,
          target_roblox_username: updated.roblox_username,
          note:
            cleanNote ||
            (stockDelta > 0
              ? `Isi ulang stok +${stockDelta.toLocaleString('id-ID')} R$`
              : `Penyesuaian stok ${stockDelta.toLocaleString('id-ID')} R$`),
        })
        .select('*')
        .single();
      if (ledgerRow) {
        ledgerEntry = mapStockerLedgerRow(ledgerRow as DbStockerLedgerRow);
      }
    }

    const [todayMap, monthMap, reservedMap] = await Promise.all([
      loadTodayDispatchedByStocker(admin),
      loadMonthDispatchedByStocker(admin),
      loadReservedByStocker(admin),
    ]);
    return NextResponse.json({
      ok: true,
      stocker: mapStockerAccountRow(updated, todayMap.get(updated.id) ?? 0, {
        monthlyDispatchedThisMonth: monthMap.get(updated.id) ?? 0,
        reservedBalance: reservedMap.get(updated.id) ?? 0,
      }),
      ledgerEntry,
    });
  } catch (err) {
    console.error('[PATCH /api/admin/stockers/[id]] error:', err);
    return NextResponse.json(
      { ok: false, error: 'Gagal memperbarui akun stocker.' },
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
  const stockerId = decodeURIComponent(id);

  try {
    const { data: existing } = await admin
      .from('stocker_accounts')
      .select('id, is_primary')
      .eq('id', stockerId)
      .maybeSingle();

    const { error: delErr } = await admin
      .from('stocker_accounts')
      .delete()
      .eq('id', stockerId);

    if (delErr) throw delErr;

    // Promote another active stocker if the primary account was removed
    if (existing?.is_primary) {
      const { data: nextCandidate } = await admin
        .from('stocker_accounts')
        .select('id')
        .eq('active', true)
        .order('created_at', { ascending: true })
        .limit(1)
        .maybeSingle();
      if (nextCandidate?.id) {
        await admin
          .from('stocker_accounts')
          .update({ is_primary: true })
          .eq('id', nextCandidate.id);
      }
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('[DELETE /api/admin/stockers/[id]] error:', err);
    return NextResponse.json(
      { ok: false, error: 'Gagal memutuskan akun stocker.' },
      { status: 500 }
    );
  }
}
