import { getCachedProducts } from './server-cache';
import { getSupabaseAdminClient } from '../supabase/admin';
import type { RobuxProduct } from '../types';

export async function loadServerProducts(): Promise<RobuxProduct[]> {
  try {
    const admin = getSupabaseAdminClient();
    if (!admin) return [];
    return await getCachedProducts(admin);
  } catch (err) {
    console.error('[loadServerProducts] error:', err);
    return [];
  }
}
