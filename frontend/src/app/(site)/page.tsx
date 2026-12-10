import { Hero } from '@/components/shop/Hero';
import { Catalog } from '@/components/shop/Catalog';
import { SectionHeading } from '@/components/ui/SectionHeading';
import {
  CtaSection,
  KeunggulanSection,
  ProdukTerlarisSection,
  PromoHighlightSection,
  StatistikSection,
  TestimoniSection,
} from '@/components/home/HomeSections';
import { getActiveProducts } from '@/lib/products';
import { pageMeta } from '@/lib/seo';
import { site } from '@/lib/site';

export const metadata = pageMeta('Beranda', site.deskripsiSingkat, '/');

export default async function HomePage() {
  const products = await getActiveProducts();
  return (
    <>
      <Hero />
      <section id="produk" className="container-page scroll-mt-20 py-16">
        <SectionHeading
          eyebrow="Belanja Online"
          title="Produk Kami"
          description="Cari kebutuhan Anda, tambahkan ke keranjang, lalu checkout."
        />
        <div className="mt-10">
          <Catalog products={products} />
        </div>
      </section>
      <KeunggulanSection />
      <ProdukTerlarisSection products={products} />
      <StatistikSection />
      <PromoHighlightSection />
      <TestimoniSection />
      <CtaSection />
    </>
  );
}
