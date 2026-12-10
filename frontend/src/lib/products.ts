import { createClient } from '@/lib/supabase/server';
import type { Product } from '@/lib/types';

/** Produk aktif untuk publik (RLS hanya mengizinkan produk aktif). */
export async function getActiveProducts(): Promise<Product[]> {
  const supabase = await createClient();
  const { data } = await supabase.from('products').select('*').eq('is_active', true).order('created_at', { ascending: false });
  return (data ?? []) as Product[];
}
