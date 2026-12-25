import type { MulticastMessage } from 'firebase-admin/messaging';
import { getSupabaseAdminClient } from '@/lib/supabase/admin';
import { getFirebaseMessaging } from './admin';

export interface PushPayload {
  title: string;
  body: string;
  url?: string;
  orderId?: string;
  tag?: string;
  eventType?: 'new_order' | 'proof_uploaded' | 'order_status' | 'promo' | 'test';
  requireInteraction?: boolean;
}

const DEAD_TOKEN_CODES = new Set([
  'messaging/registration-token-not-registered',
  'messaging/invalid-registration-token',
  'messaging/mismatched-credential',
]);

async function dispatchToTokens(
  tokens: string[],
  payload: PushPayload
): Promise<{ sent: number; failed: number; pruned: number }> {
  const uniqueTokens = Array.from(new Set(tokens.filter(Boolean)));
  if (uniqueTokens.length === 0) {
    return { sent: 0, failed: 0, pruned: 0 };
  }

  const messaging = getFirebaseMessaging();
  if (!messaging) {
    return { sent: 0, failed: uniqueTokens.length, pruned: 0 };
  }

  const appUrl = (process.env.APP_URL || 'https://sultanrobux.my.id').replace(
    /\/+$/,
    ''
  );
  const relativePath = payload.url?.startsWith('/') ? payload.url : '/';
  const fullLink = `${appUrl}${relativePath}`;

  const FCM_BATCH_LIMIT = 500;
  let totalSent = 0;
  let totalFailed = 0;
  const deadTokens: string[] = [];

  for (let i = 0; i < uniqueTokens.length; i += FCM_BATCH_LIMIT) {
    const batchTokens = uniqueTokens.slice(i, i + FCM_BATCH_LIMIT);
    const message: MulticastMessage = {
      tokens: batchTokens,
      notification: {
        title: payload.title,
        body: payload.body,
      },
      data: {
        title: payload.title,
        body: payload.body,
        url: relativePath,
        orderId: payload.orderId ?? '',
        eventType: payload.eventType ?? 'order_status',
        tag: payload.tag ?? `sultan-${Date.now()}`,
        requireInteraction: payload.requireInteraction ? '1' : '0',
      },
      webpush: {
        headers: {
          Urgency: 'high',
          TTL: '86400',
        },
        notification: {
          title: payload.title,
          body: payload.body,
          icon: '/icons/icon-192.png',
          badge: '/icons/icon-192.png',
          tag: payload.tag ?? 'sultan-store',
          renotify: true,
          requireInteraction: Boolean(payload.requireInteraction),
        },
        fcmOptions: {
          link: fullLink,
        },
      },
      android: {
        priority: 'high',
        notification: {
          sound: 'default',
          priority: 'max',
          defaultVibrateTimings: true,
        },
      },
      apns: {
        headers: {
          'apns-priority': '10',
        },
        payload: {
          aps: {
            sound: 'default',
            badge: 1,
          },
        },
      },
    };

    try {
      const res = await messaging.sendEachForMulticast(message);
      totalSent += res.successCount;
      totalFailed += res.failureCount;

      res.responses.forEach((item, idx) => {
        if (
          !item.success &&
          item.error?.code &&
          DEAD_TOKEN_CODES.has(item.error.code)
        ) {
          deadTokens.push(batchTokens[idx]);
        }
      });
    } catch {
      totalFailed += batchTokens.length;
    }
  }

  if (deadTokens.length > 0) {
    const admin = getSupabaseAdminClient();
    if (admin) {
      await admin.from('fcm_tokens').delete().in('token', deadTokens);
    }
  }

  return {
    sent: totalSent,
    failed: totalFailed,
    pruned: deadTokens.length,
  };
}

export async function sendPushToAdmins(payload: PushPayload) {
  const admin = getSupabaseAdminClient();
  if (!admin) return { sent: 0, failed: 0, pruned: 0 };

  const { data } = await admin
    .from('fcm_tokens')
    .select('token')
    .eq('role', 'admin')
    .eq('order_alerts', true);

  const tokens = (data ?? []).map((r) => String(r.token));
  return dispatchToTokens(tokens, {
    ...payload,
    url: payload.url ?? '/admin',
    requireInteraction: payload.requireInteraction ?? true,
  });
}

export async function sendPushToUser(userId: string, payload: PushPayload) {
  const admin = getSupabaseAdminClient();
  if (!admin || !userId) return { sent: 0, failed: 0, pruned: 0 };

  const { data } = await admin
    .from('fcm_tokens')
    .select('token')
    .eq('user_id', userId)
    .eq('order_alerts', true);

  const tokens = (data ?? []).map((r) => String(r.token));
  return dispatchToTokens(tokens, payload);
}

export async function sendPromoPushBroadcast(payload: PushPayload) {
  const admin = getSupabaseAdminClient();
  if (!admin) return { sent: 0, failed: 0, pruned: 0 };

  const { data } = await admin
    .from('fcm_tokens')
    .select('token')
    .eq('promo_alerts', true);

  const tokens = (data ?? []).map((r) => String(r.token));
  return dispatchToTokens(tokens, {
    ...payload,
    eventType: 'promo',
    url: payload.url ?? '/',
  });
}

export async function sendPushToSingleToken(token: string, payload: PushPayload) {
  return dispatchToTokens([token], payload);
}
