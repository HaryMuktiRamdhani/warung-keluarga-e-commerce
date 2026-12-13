import { BbmStation } from '@/components/bbm/BbmStation';
import { getActiveBbmProducts } from '@/lib/products';
import { pageMeta } from '@/lib/seo';

export const metadata = pageMeta(
  'BBM Eceran',
  'Cek stok dan harga BBM eceran (Pertalite, Pertamax), hitung takaran Liter, dan pesan online di Warung Mamah Zihan.',
  '/bbm-eceran',
);

export default async function BbmEceranPage() {
  const products = await getActiveBbmProducts();
  return <BbmStation products={products} />;
}