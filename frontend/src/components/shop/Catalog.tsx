'use client';

import { useMemo, useState } from 'react';
import { PackageSearch } from 'lucide-react';
import { SearchBox } from '@/components/ui/SearchBox';
import { CategoryFilter } from '@/components/ui/CategoryFilter';
import { ProductGrid } from './ProductGrid';
import { SORT_OPTIONS, sortProducts, type SortKey } from '@/lib/product';
import type { Product } from '@/lib/types';

/** Katalog: pencarian, filter kategori, urutan (Terlaris / Baru / Harga), grid produk + detail. */
export function Catalog({ products }: { products: Product[] }) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('semua');
  const [sort, setSort] = useState<SortKey>('terlaris');

  const categories = useMemo(
    () => [
      { value: 'semua', label: 'Semua' },
      ...Array.from(new Set(products.map((p) => p.category)))
        .sort()
        .map((c) => ({ value: c, label: c })),
    ],
    [products],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = products.filter(
      (p) =>
        (category === 'semua' || p.category === category) &&
        (!q || p.name.toLowerCase().includes(q) || (p.description ?? '').toLowerCase().includes(q)),
    );
    return sortProducts(list, sort);
  }, [products, query, category, sort]);

  return (
    <div>
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="w-full lg:max-w-sm">
          <SearchBox value={query} onChange={setQuery} />
        </div>
        <div className="flex items-center gap-2">
          <label htmlFor="sort" className="whitespace-nowrap text-sm text-warung-gray">
            Urutkan:
          </label>
          <select
            id="sort"
            value={sort}
            onChange={(e) => setSort(e.target.value as SortKey)}
            className="rounded-xl border border-warung-green/15 bg-surface px-3 py-2.5 text-sm text-warung-ink outline-none focus:border-warung-green"
          >
            {SORT_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="mt-5">
        <CategoryFilter categories={categories} active={category} onChange={setCategory} />
      </div>

      {filtered.length === 0 ? (
        <div className="card mt-10 grid place-items-center gap-2 px-6 py-14 text-center">
          <PackageSearch className="size-10 text-warung-gray/60" />
          <p className="font-semibold">Produk tidak ditemukan</p>
          <p className="text-sm text-warung-gray">Tidak ada produk yang cocok dengan pencarian Anda.</p>
        </div>
      ) : (
        <div className="mt-8">
          <ProductGrid products={filtered} />
        </div>
      )}
    </div>
  );
}
