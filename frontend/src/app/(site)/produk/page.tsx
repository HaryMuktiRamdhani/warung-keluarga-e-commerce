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

function CatalogSkeleton() {
  return (
    <div className="min-h-screen bg-[#F7F8FA] pb-28 pt-24 dark:bg-[#0D1117] sm:pt-28 lg:pt-32">
      <div className="container-page">
        <div className="border-b border-black/[0.06] pb-6 dark:border-white/[0.07]">
          <div className="h-3 w-28 animate-pulse rounded-full bg-black/[0.06] dark:bg-white/[0.08]" />
          <div className="mt-3 flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
            <div className="space-y-2.5">
              <div className="h-9 w-56 animate-pulse rounded-xl bg-black/[0.06] dark:bg-white/[0.08]" />
              <div className="h-4 w-72 animate-pulse rounded-lg bg-black/[0.05] dark:bg-white/[0.06]" />
            </div>
            <div className="h-11 w-full animate-pulse rounded-full bg-black/[0.05] dark:bg-white/[0.06] lg:max-w-sm" />
          </div>
          <div className="mt-6 flex gap-2 overflow-hidden">
            {Array.from({ length: 6 }).map((_, i) => (
              <div
                key={i}
                className="h-8.5 w-24 shrink-0 animate-pulse rounded-full bg-black/[0.05] dark:bg-white/[0.06]"
              />
            ))}
          </div>
        </div>

        <div className="mt-5 flex items-center justify-between gap-3">
          <div className="flex gap-2">
            <div className="h-8.5 w-28 animate-pulse rounded-full bg-black/[0.05] dark:bg-white/[0.06]" />
            <div className="h-8.5 w-24 animate-pulse rounded-full bg-black/[0.05] dark:bg-white/[0.06]" />
          </div>
          <div className="h-8.5 w-40 animate-pulse rounded-full bg-black/[0.05] dark:bg-white/[0.06]" />
        </div>

        <div className="mt-5 grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {Array.from({ length: 10 }).map((_, i) => (
            <div
              key={i}
              className="overflow-hidden rounded-2xl border border-black/[0.06] bg-white dark:border-white/[0.07] dark:bg-[#141B23]"
            >
              <div className="aspect-square w-full animate-pulse bg-black/[0.04] dark:bg-white/[0.05]" />
              <div className="space-y-2.5 p-3">
                <div className="h-4 w-4/5 animate-pulse rounded bg-black/[0.06] dark:bg-white/[0.08]" />
                <div className="h-3 w-1/2 animate-pulse rounded bg-black/[0.04] dark:bg-white/[0.06]" />
                <div className="flex items-center justify-between pt-2">
                  <div className="h-4 w-20 animate-pulse rounded bg-black/[0.06] dark:bg-white/[0.08]" />
                  <div className="size-8.5 animate-pulse rounded-full bg-black/[0.06] dark:bg-white/[0.08]" />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default async function ProdukPage() {
  const products = await getActiveProducts();
  return (
    <Suspense fallback={<CatalogSkeleton />}>
      <Catalog products={products} />
    </Suspense>
  );
}