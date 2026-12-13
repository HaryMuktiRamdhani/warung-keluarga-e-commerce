import { BbmStation } from '@/components/bbm/BbmStation';
import { getActiveProducts } from '@/lib/products';
import { pageMeta } from '@/lib/seo';

export const metadata = pageMeta(
  'BBM Eceran',
  'Cek stok dan harga BBM eceran (Pertalite, Pertamax), hitung takaran Rupiah ke Liter, dan pesan online di Warung Mamah Zihan.',
  '/bbm-eceran',
);

export default async function BbmEceranPage() {
  const products = await getActiveProducts();
  return <BbmStation products={products} />;
}