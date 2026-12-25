import type { SupabaseClient } from '@supabase/supabase-js';
import { sendPushToAdmins } from '@/lib/firebase/push';
import { shouldTriggerLowStockAlert } from '@/lib/stocker/bridge';
import type { DbStockerAccountRow } from '@/lib/supabase/mappers';

/**
 * Checks whether a Stocker's remaining Robux stock has dropped to or below its
 * configured `low_stock_threshold` and dispatches an FCM alert to Admins at
 * most once per 4-hour cooldown window.
 */
export async function maybeSendLowStockAdminAlert(
  admin: SupabaseClient,
  stocker: Pick<
    DbStockerAccountRow,
    | 'id'
    | 'label'
    | 'roblox_username'
    | 'stock_balance'
    | 'low_stock_threshold'
    | 'low_stock_alerted_at'
  >
): Promise<boolean> {
  const threshold = Math.max(0, Number(stocker.low_stock_threshold) || 0);
  const balance = Math.max(0, Number(stocker.stock_balance) || 0);

  if (
    !shouldTriggerLowStockAlert({
      stockBalance: balance,
      lowStockThreshold: threshold,
      lastAlertedIso: stocker.low_stock_alerted_at,
    })
  ) {
    return false;
  }

  try {
    const nowIso = new Date().toISOString();
    await admin
      .from('stocker_accounts')
      .update({ low_stock_alerted_at: nowIso })
      .eq('id', stocker.id);

    await sendPushToAdmins({
      title: `[Stok Menipis] @${stocker.roblox_username}`,
      body: `Sisa stok ${stocker.label} tinggal ${balance.toLocaleString('id-ID')} R$ (batas peringatan ${threshold.toLocaleString('id-ID')} R$). Segera isi stok agar antrean transfer tetap lancar.`,
      url: '/admin',
      tag: `stocker-low-stock-${stocker.id}`,
      eventType: 'order_status',
      requireInteraction: true,
    });
    return true;
  } catch (err) {
    console.error('[maybeSendLowStockAdminAlert] error:', err);
    return false;
  }
}
