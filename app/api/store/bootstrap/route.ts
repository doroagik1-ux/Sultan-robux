import { NextRequest, NextResponse } from 'next/server';
import { getDoitPublicStatus } from '@/lib/doit/client';
import {
  GUEST_ORDERS_COOKIE,
  readSignedGuestOrderIds,
} from '@/lib/security';
import {
  getCachedPaymentMethods,
  getCachedProducts,
  getCachedPromos,
} from '@/lib/store/server-cache';
import {
  loadMonthDispatchedByStocker,
  loadReservedByStocker,
  loadTodayDispatchedByStocker,
} from '@/lib/stocker/bridge';
import { isStockerCryptoConfigured } from '@/lib/stocker/crypto';
import {
  getServerAuthContext,
  getSupabaseAdminClient,
} from '@/lib/supabase/admin';
import {
  hydrateOrdersWithSignedUrls,
  mapNotificationRow,
  mapProfileRow,
  mapStockerAccountRow,
  mapStockerBridgeKeyRow,
  mapStockerLedgerRow,
  mapStockerTransferJobRow,
  type DbNotificationRow,
  type DbOrderRow,
  type DbProfileRow,
  type DbStockerAccountRow,
  type DbStockerBridgeKeyRow,
  type DbStockerLedgerRow,
  type DbStockerTransferJobRow,
} from '@/lib/supabase/mappers';

export async function GET(request: NextRequest) {
  const admin = getSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json(
      { ok: false, configured: false, error: 'Layanan belum tersedia saat ini.' },
      { status: 503 }
    );
  }

  const { user, isAdmin } = await getServerAuthContext();

  // Only trust guest order IDs from HMAC-signed httpOnly cookie (never from query string)
  const guestOrderIds = !user
    ? readSignedGuestOrderIds(request.cookies.get(GUEST_ORDERS_COOKIE)?.value)
    : [];

  try {
    const profilePromise = user
      ? admin.from('profiles').select('*').eq('id', user.id).maybeSingle()
      : Promise.resolve({ data: null, error: null });

    const ordersPromise = user
      ? isAdmin
        ? admin
            .from('orders')
            .select('*')
            .order('created_at', { ascending: false })
            .limit(100)
        : admin
            .from('orders')
            .select('*')
            .eq('user_id', user.id)
            .order('created_at', { ascending: false })
            .limit(100)
      : guestOrderIds.length > 0
        ? admin
            .from('orders')
            .select('*')
            .in('id', guestOrderIds)
            .is('user_id', null)
            .order('created_at', { ascending: false })
        : Promise.resolve({ data: [], error: null });

    const notificationsPromise = user
      ? admin
          .from('notifications')
          .select('*')
          .eq('user_id', user.id)
          .order('created_at', { ascending: false })
          .limit(30)
      : Promise.resolve({ data: [], error: null });

    const stockersPromise =
      user && isAdmin
        ? admin
            .from('stocker_accounts')
            .select('*')
            .order('is_primary', { ascending: false })
            .order('active', { ascending: false })
            .order('created_at', { ascending: true })
        : Promise.resolve({ data: [], error: null });

    const stockerLedgerPromise =
      user && isAdmin
        ? admin
            .from('stocker_ledger')
            .select('*')
            .order('created_at', { ascending: false })
            .limit(40)
        : Promise.resolve({ data: [], error: null });

    const todayDispatchedPromise =
      user && isAdmin
        ? loadTodayDispatchedByStocker(admin)
        : Promise.resolve(new Map<string, number>());

    const monthDispatchedPromise =
      user && isAdmin
        ? loadMonthDispatchedByStocker(admin)
        : Promise.resolve(new Map<string, number>());

    const reservedPromise =
      user && isAdmin
        ? loadReservedByStocker(admin)
        : Promise.resolve(new Map<string, number>());

    const stockerCredsPromise =
      user && isAdmin
        ? admin.from('stocker_credentials').select('stocker_id')
        : Promise.resolve({ data: [], error: null });

    const transferJobsPromise =
      user && isAdmin
        ? admin
            .from('stocker_transfer_jobs')
            .select('*')
            .order('created_at', { ascending: false })
            .limit(60)
        : Promise.resolve({ data: [], error: null });

    const bridgeKeysPromise =
      user && isAdmin
        ? admin
            .from('stocker_bridge_keys')
            .select('*')
            .order('created_at', { ascending: false })
            .limit(20)
        : Promise.resolve({ data: [], error: null });

    const [
      products,
      allPromos,
      allPaymentMethods,
      profileRes,
      ordersRes,
      notificationsRes,
      stockersRes,
      stockerLedgerRes,
      todayDispatchedMap,
      monthDispatchedMap,
      reservedMap,
      stockerCredsRes,
      transferJobsRes,
      bridgeKeysRes,
    ] = await Promise.all([
      getCachedProducts(admin),
      getCachedPromos(admin),
      getCachedPaymentMethods(admin),
      profilePromise,
      ordersPromise,
      notificationsPromise,
      stockersPromise,
      stockerLedgerPromise,
      todayDispatchedPromise,
      monthDispatchedPromise,
      reservedPromise,
      stockerCredsPromise,
      transferJobsPromise,
      bridgeKeysPromise,
    ]);

    if (ordersRes.error) throw ordersRes.error;
    if (notificationsRes.error) throw notificationsRes.error;

    const promos = isAdmin ? allPromos : allPromos.filter((p) => p.active);
    const paymentMethods = isAdmin
      ? allPaymentMethods
      : allPaymentMethods.filter((m) => m.active);

    const rawOrders = await hydrateOrdersWithSignedUrls(
      (ordersRes.data ?? []) as DbOrderRow[]
    );
    const orders = isAdmin
      ? rawOrders
      : rawOrders.map((ord) => ({
          ...ord,
          stockerId: undefined,
          stockerUsername: undefined,
          stockerTransferNote: undefined,
          autoAssignedAt: undefined,
          timeline: ord.timeline.map((step) => ({
            ...step,
            note: step.note
              ? step.note
                  .replace(
                    /\b(?:via\s+|oleh\s+)?(?:Tim\s+)?Stocker(?:\s+@[A-Za-z0-9_]+)?/gi,
                    'Tim Sultan Store'
                  )
                  .replace(/\bvia\s+doit\.id\b/gi, 'otomatis')
              : undefined,
          })),
        }));
    const notifications = (
      (notificationsRes.data ?? []) as DbNotificationRow[]
    ).map(mapNotificationRow);

    const credStockerIds = new Set(
      !stockerCredsRes.error && Array.isArray(stockerCredsRes.data)
        ? (stockerCredsRes.data as Array<{ stocker_id: string }>).map(
            (r) => r.stocker_id
          )
        : []
    );

    const stockers =
      user && isAdmin && !stockersRes.error
        ? ((stockersRes.data ?? []) as DbStockerAccountRow[]).map((row) =>
            mapStockerAccountRow(row, todayDispatchedMap.get(row.id) ?? 0, {
              monthlyDispatchedThisMonth: monthDispatchedMap.get(row.id) ?? 0,
              reservedBalance: reservedMap.get(row.id) ?? 0,
              cookieConfigured:
                credStockerIds.has(row.id) ||
                (row.cookie_status ?? 'none') !== 'none',
            })
          )
        : undefined;

    const stockerLedger =
      user && isAdmin && !stockerLedgerRes.error
        ? ((stockerLedgerRes.data ?? []) as DbStockerLedgerRow[]).map(
            mapStockerLedgerRow
          )
        : undefined;

    const stockerBridgeKeys =
      user && isAdmin && !bridgeKeysRes.error
        ? ((bridgeKeysRes.data ?? []) as DbStockerBridgeKeyRow[]).map(
            mapStockerBridgeKeyRow
          )
        : undefined;

    const stockerTransferJobs =
      user && isAdmin && !transferJobsRes.error
        ? ((transferJobsRes.data ?? []) as DbStockerTransferJobRow[]).map(
            mapStockerTransferJobRow
          )
        : undefined;

    let profile = null;
    if (user && profileRes.data) {
      profile = mapProfileRow(profileRes.data as DbProfileRow, isAdmin);
    }

    return NextResponse.json({
      ok: true,
      configured: true,
      isAdmin,
      products,
      promos,
      paymentMethods,
      profile,
      orders,
      notifications,
      ...(user && isAdmin
        ? {
            doitGateway: getDoitPublicStatus(),
            stockerCryptoConfigured: isStockerCryptoConfigured(),
          }
        : {}),
      ...(stockers ? { stockers } : {}),
      ...(stockerLedger ? { stockerLedger } : {}),
      ...(stockerBridgeKeys ? { stockerBridgeKeys } : {}),
      ...(stockerTransferJobs ? { stockerTransferJobs } : {}),
    });
  } catch (err) {
    console.error('[GET /api/store/bootstrap] error:', err);
    return NextResponse.json(
      {
        ok: false,
        error: 'Gagal memuat data toko. Muat ulang halaman sebentar lagi.',
      },
      { status: 500 }
    );
  }
}
