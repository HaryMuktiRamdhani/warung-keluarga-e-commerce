import { createClient } from '@/lib/supabase/server';
import type { Product } from '@/lib/types';

const isBbmProduct = (p: Product) => {
  const category = (p.category ?? '').toLowerCase();
  const name = (p.name ?? '').toLowerCase();
  return (
    category.includes('bbm') ||
    name.includes('pertalite') ||
    name.includes('pertamax') ||
    name.includes('solar') ||
    name.includes('dex')
  );
};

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