import type { SupabaseClient } from '@supabase/supabase-js';
import {
  mapPaymentMethodRow,
  mapProductRow,
  mapPromoRow,
  type DbPaymentMethodRow,
  type DbProductRow,
  type DbPromoRow,
} from '../supabase/mappers';
import type { PaymentMethodConfig, PromoCode, RobuxProduct } from '../types';

interface CacheBucket<T> {
  data: T | null;
  expiresAt: number;
  inFlight: Promise<T> | null;
}

const CATALOG_TTL_MS = 30_000;

const productsBucket: CacheBucket<RobuxProduct[]> = {
  data: null,
  expiresAt: 0,
  inFlight: null,
};

const promosBucket: CacheBucket<PromoCode[]> = {
  data: null,
  expiresAt: 0,
  inFlight: null,
};

const paymentMethodsBucket: CacheBucket<PaymentMethodConfig[]> = {
  data: null,
  expiresAt: 0,
  inFlight: null,
};

async function readThrough<T>(
  bucket: CacheBucket<T>,
  loader: () => Promise<T>
): Promise<T> {
  const now = Date.now();
  if (bucket.data !== null && now < bucket.expiresAt) {
    return bucket.data;
  }
  if (bucket.inFlight) {
    return bucket.inFlight;
  }
  const promise = loader()
    .then((result) => {
      bucket.data = result;
      bucket.expiresAt = Date.now() + CATALOG_TTL_MS;
      bucket.inFlight = null;
      return result;
    })
    .catch((err) => {
      bucket.inFlight = null;
      throw err;
    });
  bucket.inFlight = promise;
  return promise;
}

export function getCachedProducts(
  admin: SupabaseClient
): Promise<RobuxProduct[]> {
  return readThrough(productsBucket, async () => {
    const { data, error } = await admin
      .from('products')
      .select('*')
      .order('sort_order', { ascending: true })
      .order('robux_amount', { ascending: true });
    if (error) throw error;
    return ((data ?? []) as DbProductRow[]).map(mapProductRow);
  });
}

export function getCachedPromos(admin: SupabaseClient): Promise<PromoCode[]> {
  return readThrough(promosBucket, async () => {
    const { data, error } = await admin
      .from('promos')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) throw error;
    return ((data ?? []) as DbPromoRow[]).map(mapPromoRow);
  });
}

export function getCachedPaymentMethods(
  admin: SupabaseClient
): Promise<PaymentMethodConfig[]> {
  return readThrough(paymentMethodsBucket, async () => {
    const { data, error } = await admin
      .from('payment_methods')
      .select('*')
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: true });
    if (error) return [];
    return ((data ?? []) as DbPaymentMethodRow[]).map(mapPaymentMethodRow);
  });
}

export function invalidateCatalogCache(
  target: 'products' | 'promos' | 'paymentMethods' | 'all' = 'all'
): void {
  if (target === 'products' || target === 'all') {
    productsBucket.data = null;
    productsBucket.expiresAt = 0;
  }
  if (target === 'promos' || target === 'all') {
    promosBucket.data = null;
    promosBucket.expiresAt = 0;
  }
  if (target === 'paymentMethods' || target === 'all') {
    paymentMethodsBucket.data = null;
    paymentMethodsBucket.expiresAt = 0;
  }
}
