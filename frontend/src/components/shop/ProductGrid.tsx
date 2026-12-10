'use client';

import { useCallback, useState } from 'react';
import { ProductCard } from './ProductCard';
import { ProductModal } from './ProductModal';
import type { Product } from '@/lib/types';

export function ProductGrid({ products, columns = 'default' }: { products: Product[]; columns?: 'default' | 'four' }) {
  const [active, setActive] = useState<Product | null>(null);
  const close = useCallback(() => setActive(null), []);
  const cols =
    columns === 'four' ? 'grid-cols-2 lg:grid-cols-4' : 'grid-cols-2 lg:grid-cols-3 xl:grid-cols-4';

  return (
    <>
      <div className={`grid gap-3 sm:gap-6 ${cols}`}>
        {products.map((p) => (
          <ProductCard key={p.id} product={p} onView={setActive} />
        ))}
      </div>
      <ProductModal product={active} onClose={close} />
    </>
  );
}
