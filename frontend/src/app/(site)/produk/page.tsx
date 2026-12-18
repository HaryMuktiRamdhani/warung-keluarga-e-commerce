import { Suspense } from 'react';
import { Catalog } from '@/components/shop/Catalog';
import { getActiveProducts } from '@/lib/products';
import { pageMeta } from '@/lib/seo';
import { site } from '@/lib/site';

export const metadata = pageMeta(
  'Katalog Produk',
  `Belanja online kebutuhan harian, sembako, makanan, minuman, dan keperluan rumah tangga di ${site.namaWarung}.`,
  '/produk',
);

export default async function ProdukPage() {
  const products = await getActiveProducts();
  return (
    <Suspense>
      <Catalog products={products} />
    </Suspense>
  );
}