import { BbmStation } from '@/components/bbm/BbmStation';
import { getActiveBbmProducts } from '@/lib/products';
import { pageMeta } from '@/lib/seo';
import { site } from '@/lib/site';

export const metadata = pageMeta(
  'BBM Eceran',
  `Cek stok dan harga BBM eceran (Pertalite, Pertamax), hitung takaran Liter, estimasi jarak tempuh, dan pesan online di ${site.namaWarung}.`,
  '/bbm-eceran',
);

export default async function BbmEceranPage() {
  const products = await getActiveBbmProducts();
  return <BbmStation products={products} />;
}