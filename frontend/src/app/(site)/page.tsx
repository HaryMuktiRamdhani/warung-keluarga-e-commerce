import { Hero } from '@/components/shop/Hero';
import { HomeCatalogSection } from '@/components/home/HomeCatalogSection';
import {
  CtaSection,
  PromoHighlightSection,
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
      <HomeCatalogSection products={products} />
      <PromoHighlightSection />
      <TestimoniSection />
      <CtaSection />
    </>
  );
}
