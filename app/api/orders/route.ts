import { after, NextRequest, NextResponse } from 'next/server';
import { createDoitPayment, getDoitServerConfig } from '@/lib/doit/client';
import { sendPushToAdmins } from '@/lib/firebase/push';
import { getRequestOrigin } from '@/lib/auth/oauth-origin';
import {
  createSignedGuestOrderCookie,
  generateCryptoOrderId,
  GUEST_ORDERS_COOKIE,
  readSignedGuestOrderIds,
  sanitizeRobloxAvatarUrl,
} from '@/lib/security';
import {
  getCachedPaymentMethods,
  getCachedProducts,
  getCachedPromos,
} from '@/lib/store/server-cache';
import {
  applyPromoCode,
  calculateCustomRobuxPrice,
  createInitialTimeline,
  formatRobux,
  formatRupiah,
  formatShortDateTime,
  validateRobloxUsername,
} from '@/lib/store/logic';

async function verifyRobloxUsernameServerSide(
  username: string
): Promise<
  | { ok: true; userId: string; username: string; displayName: string }
  | { ok: false; status: number; error: string }
> {
  try {
    const res = await fetch('https://users.roblox.com/v1/usernames/users', {
      method: 'POST',
      signal: AbortSignal.timeout(4500),
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        usernames: [username],
        excludeBannedUsers: false,
      }),
      cache: 'no-store',
    });
    if (res.status === 429) {
      return {
        ok: false,
        status: 429,
        error:
          'Server Roblox sedang sibuk. Klik Cek Akun atau coba beberapa saat lagi.',
      };
    }
    if (!res.ok) {
      return {
        ok: false,
        status: 502,
        error:
          'Gagal memverifikasi username Roblox ke server Roblox. Coba lagi sebentar.',
      };
    }
    const data = (await res.json()) as {
      data?: Array<{ id: number; name: string; displayName?: string }>;
    };
    const matched = data.data?.[0];
    if (!matched || !matched.id) {
      return {
        ok: false,
        status: 400,
        error: `Username Roblox "${username}" tidak ditemukan di Roblox. Cek ejaan lalu klik Cek Akun terlebih dahulu.`,
      };
    }
    return {
      ok: true,
      userId: String(matched.id),
      username: matched.name,
      displayName: matched.displayName || matched.name,
    };
  } catch {
    return {
      ok: false,
      status: 502,
      error:
        'Tidak dapat memverifikasi akun Roblox saat ini. Klik Cek Akun terlebih dahulu lalu coba lagi.',
    };
  }
}
import {
  getServerAuthContext,
  getSupabaseAdminClient,
} from '@/lib/supabase/admin';
import { mapOrderRow, type DbOrderRow } from '@/lib/supabase/mappers';
import type {
  DeliveryMethodId,
  PaymentMethodId,
  StoreNotification,
} from '@/lib/types';

export async function POST(request: NextRequest) {
  const admin = getSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json(
      { ok: false, error: 'Layanan pesanan sedang tidak tersedia.' },
      { status: 503 }
    );
  }

  try {
    const body = (await request.json()) as {
      productId?: string;
      robuxAmount?: number;
      quantity?: number;
      robloxUsername?: string;
      robloxUserId?: string;
      robloxDisplayName?: string;
      robloxAvatarUrl?: string;
      paymentMethod?: PaymentMethodId;
      promoCode?: string;
    };

    const usernameCheck = validateRobloxUsername(body.robloxUsername ?? '');
    if (!usernameCheck.valid) {
      return NextResponse.json(
        {
          ok: false,
          error: usernameCheck.error ?? 'Username Roblox tidak valid.',
        },
        { status: 400 }
      );
    }

    const productId = String(body.productId ?? '').trim().slice(0, 60);
    if (!productId) {
      return NextResponse.json(
        { ok: false, error: 'Paket produk wajib dipilih.' },
        { status: 400 }
      );
    }

    const isCustomProduct = productId.startsWith('rbx-custom-');
    const hasPromoInput = Boolean(body.promoCode?.trim());

    const [{ user }, products, promos, paymentMethods] = await Promise.all([
      getServerAuthContext(),
      isCustomProduct ? Promise.resolve([]) : getCachedProducts(admin),
      hasPromoInput ? getCachedPromos(admin) : Promise.resolve([]),
      getCachedPaymentMethods(admin),
    ]);

    const quantity = Math.max(
      1,
      Math.min(20, Math.round(Number(body.quantity) || 1))
    );
    const deliveryMethod: DeliveryMethodId = 'transfer';

    const activePayments = paymentMethods.filter((m) => m.active);
    if (activePayments.length === 0) {
      return NextResponse.json(
        {
          ok: false,
          error:
            'Metode pembayaran toko sedang belum tersedia. Silakan hubungi CS.',
        },
        { status: 503 }
      );
    }

    const requestedPayment = String(body.paymentMethod ?? '')
      .trim()
      .toLowerCase();
    const matchedPayment = activePayments.find(
      (m) => m.id.toLowerCase() === requestedPayment
    );
    if (!matchedPayment) {
      return NextResponse.json(
        {
          ok: false,
          error: 'Metode pembayaran yang dipilih sudah tidak aktif. Pilih metode lain.',
        },
        { status: 400 }
      );
    }

    const isDoitPayment = matchedPayment.provider === 'doit';
    if (isDoitPayment && !getDoitServerConfig().apiKey) {
      return NextResponse.json(
        {
          ok: false,
          error:
            'Kanal pembayaran otomatis sedang dalam penyiapan. Silakan pilih metode pembayaran lain atau hubungi CS.',
        },
        { status: 503 }
      );
    }

    let productName = '';
    let unitRobux = 0;
    let unitPrice = 0;

    if (isCustomProduct) {
      const calc = calculateCustomRobuxPrice(Number(body.robuxAmount) || 100);
      unitRobux = calc.clampedAmount;
      unitPrice = calc.price;
      productName = formatRobux(calc.clampedAmount);
    } else {
      const prod = products.find((p) => p.id === productId);
      if (!prod) {
        return NextResponse.json(
          { ok: false, error: 'Paket produk tidak ditemukan di katalog.' },
          { status: 404 }
        );
      }
      if (!prod.inStock) {
        return NextResponse.json(
          { ok: false, error: `Stok paket ${prod.name} sedang habis.` },
          { status: 400 }
        );
      }
      productName = prod.name;
      unitRobux = prod.robuxAmount;
      unitPrice = prod.price;
    }

    const subtotal = unitPrice * quantity;
    const totalRobux = unitRobux * quantity;

    const activePromos = hasPromoInput ? promos.filter((p) => p.active) : [];
    const promoRes = hasPromoInput
      ? applyPromoCode(subtotal, body.promoCode ?? '', activePromos)
      : {
          valid: false,
          discount: 0,
          finalTotal: subtotal,
          promo: null,
          message: '',
        };

    // Enforce Rp1.000 minimum payable total so DB total_price always matches doit.id minimum amount
    const MIN_PAYABLE_TOTAL = 1000;
    const rawDiscount = promoRes.valid ? promoRes.discount : 0;
    const clampedDiscount = Math.min(
      rawDiscount,
      Math.max(0, subtotal - MIN_PAYABLE_TOTAL)
    );
    const finalPayableTotal = Math.max(
      MIN_PAYABLE_TOTAL,
      subtotal - clampedDiscount
    );

    const now = new Date();
    const formattedNow = formatShortDateTime(now.toISOString());
    let cleanUsername = (body.robloxUsername ?? '').trim();
    const rawRobloxId = String(body.robloxUserId ?? '').trim();
    let resolvedUserId = /^\d{1,20}$/.test(rawRobloxId) ? rawRobloxId : '';
    let safeDisplayName =
      typeof body.robloxDisplayName === 'string' &&
      body.robloxDisplayName.trim()
        ? body.robloxDisplayName.trim().slice(0, 60)
        : null;

    // Never fabricate a fake Roblox User ID: verify server-side if client skipped "Cek Akun"
    if (!resolvedUserId) {
      const verified = await verifyRobloxUsernameServerSide(cleanUsername);
      if (!verified.ok) {
        return NextResponse.json(
          { ok: false, error: verified.error },
          { status: verified.status }
        );
      }
      resolvedUserId = verified.userId;
      cleanUsername = verified.username;
      if (!safeDisplayName) {
        safeDisplayName = verified.displayName.slice(0, 60);
      }
    }

    const safeAvatarUrl = sanitizeRobloxAvatarUrl(body.robloxAvatarUrl);

    // Insert with crypto-random order ID & retry on unlikely PK collision (23505)
    let createdRow: DbOrderRow | null = null;
    let orderId = '';
    let lastError: unknown = null;

    for (let attempt = 0; attempt < 3; attempt += 1) {
      orderId = generateCryptoOrderId(now);
      const insertPayload = {
        id: orderId,
        user_id: user?.id ?? null,
        product_id: productId,
        product_name: productName,
        robux_amount: totalRobux,
        quantity,
        unit_price: unitPrice,
        discount_amount: clampedDiscount,
        promo_code: promoRes.valid ? (promoRes.promo?.code ?? null) : null,
        total_price: finalPayableTotal,
        roblox_username: cleanUsername,
        roblox_user_id: resolvedUserId,
        roblox_display_name: safeDisplayName,
        roblox_avatar_url: safeAvatarUrl,
        delivery_method: deliveryMethod,
        gamepass_price: null,
        gamepass_id: null,
        gamepass_url: null,
        gamepass_name: null,
        payment_method: matchedPayment.id,
        payment_provider: isDoitPayment ? 'doit' : 'manual',
        gateway_rail: isDoitPayment ? (matchedPayment.gatewayRail ?? 'qris') : null,
        gateway_bank_code: isDoitPayment ? (matchedPayment.gatewayBankCode ?? null) : null,
        gateway_status: isDoitPayment ? 'pending' : null,
        status: 'waiting_proof',
        timeline: createInitialTimeline(formattedNow),
        proof: null,
      };

      const { data, error } = await admin
        .from('orders')
        .insert(insertPayload)
        .select('*')
        .single();

      if (!error && data) {
        createdRow = data as DbOrderRow;
        break;
      }

      lastError = error;
      if (error?.code !== '23505') {
        break;
      }
    }

    if (!createdRow) {
      throw lastError ?? new Error('Insert order failed');
    }

    // If paid via doit.id gateway, create payment instruction immediately (rollback draft order on error)
    if (isDoitPayment) {
      const origin = getRequestOrigin(request);
      const cleanRef = orderId.replace(/^#/, '');
      const gwRes = await createDoitPayment({
        amount: finalPayableTotal,
        rail: matchedPayment.gatewayRail ?? 'qris',
        bankCode: matchedPayment.gatewayBankCode,
        reference: cleanRef,
        idempotencyKey: `order-${cleanRef}`,
        returnUrl: `${origin}/lacak?q=${encodeURIComponent(cleanRef)}`,
        customer: {
          name: `@${cleanUsername}`,
          email: user?.email || undefined,
        },
      });

      if (!gwRes.ok) {
        await admin.from('orders').delete().eq('id', orderId);
        return NextResponse.json(
          { ok: false, error: gwRes.error },
          { status: gwRes.status >= 400 ? gwRes.status : 502 }
        );
      }

      const { data: gwUpdated, error: gwUpdateErr } = await admin
        .from('orders')
        .update({
          gateway_payment_id: gwRes.payment.id,
          gateway_status: gwRes.payment.status,
          gateway_qr_content: gwRes.payment.qrContent,
          gateway_va_number: gwRes.payment.vaNumber,
          gateway_hosted_url: gwRes.payment.hostedUrl,
          gateway_expires_at: gwRes.payment.expiresAt,
          gateway_fee: gwRes.payment.fee,
        })
        .eq('id', orderId)
        .select('*')
        .single();

      if (gwUpdateErr) throw gwUpdateErr;
      createdRow = gwUpdated as DbOrderRow;
    }

    let notification: StoreNotification | null = null;
    if (user) {
      const notifId = `notif-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
      const notifTitle = `Pesanan ${orderId} Dibuat`;
      const notifMessage = isDoitPayment
        ? `Silakan selesaikan pembayaran otomatis (${matchedPayment.shortName}) untuk ${productName}.`
        : `Silakan selesaikan pembayaran dan upload bukti untuk ${productName}.`;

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
            user_id: user.id,
            title: notifTitle,
            message: notifMessage,
            order_id: orderId,
            read: false,
          });
        } catch {
          // Non-critical notification persistence failure
        }
      });
    }

    // Push FCM alert straight to Admin phones (non-blocking)
    after(async () => {
      await sendPushToAdmins({
        title: isDoitPayment
          ? `[Order Baru] Menunggu Bayar ${orderId}`
          : `[Order Baru] ${orderId}`,
        body: isDoitPayment
          ? `${productName} (${formatRupiah(finalPayableTotal)}) dari @${cleanUsername} via ${matchedPayment.shortName}. Otomatis lunas saat pembayaran diterima.`
          : `${productName} (${formatRupiah(finalPayableTotal)}) dari @${cleanUsername}. Menunggu bukti transfer untuk verifikasi di Panel Admin.`,
        url: '/admin',
        orderId,
        tag: `order-new-${orderId}`,
        eventType: 'new_order',
        requireInteraction: !isDoitPayment,
      });
    });

    const response = NextResponse.json(
      {
        ok: true,
        order: mapOrderRow(createdRow),
        notification,
      },
      { status: 201 }
    );

    // Issue HMAC-signed httpOnly cookie binding this guest order to this browser session
    if (!user) {
      const existingIds = readSignedGuestOrderIds(
        request.cookies.get(GUEST_ORDERS_COOKIE)?.value
      );
      const signedVal = createSignedGuestOrderCookie([orderId, ...existingIds]);
      const isHttps =
        request.headers.get('x-forwarded-proto')?.startsWith('https') ||
        request.url.startsWith('https://');
      response.cookies.set(GUEST_ORDERS_COOKIE, signedVal, {
        httpOnly: true,
        sameSite: 'lax',
        secure: Boolean(isHttps),
        path: '/',
        maxAge: 60 * 60 * 24 * 30, // 30 days
      });
    }

    return response;
  } catch (err) {
    console.error('[POST /api/orders] error:', err);
    return NextResponse.json(
      {
        ok: false,
        error: 'Gagal membuat pesanan baru. Silakan coba lagi sebentar.',
      },
      { status: 500 }
    );
  }
}
