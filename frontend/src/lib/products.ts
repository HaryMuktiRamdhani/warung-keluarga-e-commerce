import { createClient } from '@/lib/supabase/server';
import type { Product } from '@/lib/types';

const isBbmProduct = (p: Product) =>
  p.category.toLowerCase().includes('bbm') ||
  p.name.toLowerCase().includes('pertalite') ||
  p.name.toLowerCase().includes('pertamax');

/** Produk aktif untuk katalog umum (sembako & kebutuhan harian, tanpa BBM Eceran). */
export async function getActiveProducts(): Promise<Product[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from('products')
    .select('*')
    .eq('is_active', true)
    .order('created_at', { ascending: false });
  return ((data ?? []) as Product[]).filter((p) => !isBbmProduct(p));
}

/** Produk aktif khusus layanan BBM Eceran. */
export async function getActiveBbmProducts(): Promise<Product[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from('products')
    .select('*')
    .eq('is_active', true)
    .order('created_at', { ascending: true });
  return ((data ?? []) as Product[]).filter(isBbmProduct);
}