import { Catalog } from '@/components/shop/Catalog';
import { PageHeading } from '@/components/ui/SectionHeading';
import { getActiveProducts } from '@/lib/products';
import { pageMeta } from '@/lib/seo';

export const metadata = pageMeta(
  'Produk',
  'Katalog lengkap produk warung: makanan, minuman, sembako, kebutuhan harian, dan lainnya.',
  '/produk',
);

export default async function ProdukPage() {
  const products = await getActiveProducts();
  return (
    <section className="container-page py-14">
      <PageHeading
        eyebrow="Katalog Produk"
        title="Semua Produk"
        description="Temukan kebutuhan harian Anda, mulai dari makanan, minuman, sembako, hingga kebutuhan rumah tangga."
      />
      <div className="mt-8">
        <Catalog products={products} />
      </div>
    </section>
  );
}
