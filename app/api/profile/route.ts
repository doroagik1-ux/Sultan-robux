import { after, NextRequest, NextResponse } from 'next/server';
import { sanitizeRobloxAvatarUrl } from '@/lib/security';
import {
  getServerAuthContext,
  getSupabaseAdminClient,
} from '@/lib/supabase/admin';
import { mapProfileRow, type DbProfileRow } from '@/lib/supabase/mappers';
import type { UserProfile } from '@/lib/types';

const ALLOWED_THEMES = new Set(['cobalt', 'obsidian', 'emerald', 'violet']);

export async function PATCH(request: NextRequest) {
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
      { ok: false, error: 'Silakan masuk ke akun terlebih dahulu.' },
      { status: 401 }
    );
  }

  try {
    const patch = (await request.json()) as Partial<UserProfile>;
    const upsertRow: Record<string, unknown> = {
      id: user.id,
      email: user.email ?? '',
    };

    if (typeof patch.displayName === 'string') {
      const clean = patch.displayName.trim().slice(0, 60);
      if (clean) upsertRow.display_name = clean;
    }
    if (typeof patch.whatsapp === 'string') {
      upsertRow.whatsapp = patch.whatsapp.trim().slice(0, 30);
    }
    if (typeof patch.robloxUsername === 'string') {
      upsertRow.roblox_username = patch.robloxUsername.trim().slice(0, 30);
    }
    if (typeof patch.robloxUserId === 'string') {
      const cleanId = patch.robloxUserId.trim();
      upsertRow.roblox_user_id = /^\d{0,20}$/.test(cleanId) ? cleanId : '';
    }
    if (typeof patch.robloxDisplayName === 'string') {
      upsertRow.roblox_display_name =
        patch.robloxDisplayName.trim().slice(0, 60) || null;
    }
    if (patch.robloxAvatarUrl !== undefined) {
      upsertRow.roblox_avatar_url = sanitizeRobloxAvatarUrl(
        patch.robloxAvatarUrl
      );
    }
    if (patch.robloxVerified !== undefined) {
      upsertRow.roblox_verified = Boolean(patch.robloxVerified);
    }
    if (
      typeof patch.avatarTheme === 'string' &&
      ALLOWED_THEMES.has(patch.avatarTheme)
    ) {
      upsertRow.avatar_theme = patch.avatarTheme;
    }
    if (patch.notificationsEnabled !== undefined) {
      upsertRow.notifications_enabled = Boolean(patch.notificationsEnabled);
    }
    if (patch.promoAlertsEnabled !== undefined) {
      upsertRow.promo_alerts_enabled = Boolean(patch.promoAlertsEnabled);
    }

    if (!upsertRow.display_name) {
      const { data: existing } = await admin
        .from('profiles')
        .select('display_name')
        .eq('id', user.id)
        .maybeSingle();
      upsertRow.display_name =
        existing?.display_name ||
        (user.user_metadata?.display_name as string) ||
        (user.user_metadata?.full_name as string) ||
        user.email?.split('@')[0] ||
        'Member Sultan';
    }

    const { data, error } = await admin
      .from('profiles')
      .upsert(upsertRow, { onConflict: 'id' })
      .select('*')
      .single();

    if (error) throw error;

    if (
      patch.notificationsEnabled !== undefined ||
      patch.promoAlertsEnabled !== undefined
    ) {
      const fcmPatch: Record<string, boolean> = {};
      if (patch.notificationsEnabled !== undefined) {
        fcmPatch.order_alerts = Boolean(patch.notificationsEnabled);
      }
      if (patch.promoAlertsEnabled !== undefined) {
        fcmPatch.promo_alerts = Boolean(patch.promoAlertsEnabled);
      }
      after(async () => {
        try {
          await admin
            .from('fcm_tokens')
            .update(fcmPatch)
            .eq('user_id', user.id);
        } catch {
          // Non-critical
        }
      });
    }

    return NextResponse.json({
      ok: true,
      profile: mapProfileRow(data as DbProfileRow, isAdmin),
    });
  } catch (err) {
    console.error('[PATCH /api/profile] error:', err);
    return NextResponse.json(
      { ok: false, error: 'Gagal menyimpan perubahan profil.' },
      { status: 500 }
    );
  }
}
