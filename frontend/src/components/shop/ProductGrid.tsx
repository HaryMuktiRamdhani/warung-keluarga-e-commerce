'use client';

import { useCallback, useEffect, useState } from 'react';
import { Heart } from 'lucide-react';
import { ProductCard } from './ProductCard';
import { ProductModal } from './ProductModal';
import { useAuth } from '@/components/providers/AuthProvider';
import { useToast } from '@/components/providers/ToastProvider';
import { apiFetch, errorMessage } from '@/lib/api';
import type { Product } from '@/lib/types';

export function ProductGrid({
  products,
  columns = 'default',
  enableFavoritesFilter = true,
}: {
  products: Product[];
  columns?: 'default' | 'four';
  enableFavoritesFilter?: boolean;
}) {
  const { user } = useAuth();
  const toast = useToast();
  const [active, setActive] = useState<Product | null>(null);
  const [favoriteIds, setFavoriteIds] = useState<Set<string>>(new Set());
  const [onlyFavorites, setOnlyFavorites] = useState(false);

  const close = useCallback(() => setActive(null), []);

  useEffect(() => {
    if (!user) {
      setFavoriteIds(new Set());
      setOnlyFavorites(false);
      return;
    }
    apiFetch<Array<{ product_id: string }>>('/api/favorites')
      .then((rows) => setFavoriteIds(new Set(rows.map((r) => r.product_id))))
      .catch(() => null);
  }, [user]);

  const toggleFavorite = useCallback(
    async (productId: string) => {
      if (!user) {
        toast.error('Silakan masuk terlebih dahulu untuk menyimpan produk favorit');
        return;
      }
      // Optimistic update
      setFavoriteIds((prev) => {
        const next = new Set(prev);
        if (next.has(productId)) next.delete(productId);
        else next.add(productId);
        return next;
      });
      try {
        const res = await apiFetch<{ product_id: string; is_favorite: boolean }>(`/api/favorites/${productId}`, {
          method: 'POST',
        });
        toast.success(res.is_favorite ? 'Ditambahkan ke Favorit' : 'Dihapus dari Favorit');
      } catch (e) {
        toast.error(errorMessage(e));
      }
    },
    [user, toast],
  );

  const visibleProducts = onlyFavorites ? products.filter((p) => favoriteIds.has(p.id)) : products;
  const cols = columns === 'four' ? 'grid-cols-2 lg:grid-cols-4' : 'grid-cols-2 lg:grid-cols-3 xl:grid-cols-4';

  return (
    <>
      {enableFavoritesFilter && user && favoriteIds.size > 0 && (
        <div className="mb-5 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setOnlyFavorites(false)}
            className={`rounded-full border px-4 py-1.5 text-xs font-semibold transition ${
              !onlyFavorites
                ? 'border-warung-green bg-warung-green text-white'
                : 'border-line bg-surface hover:border-warung-green/50'
            }`}
          >
            Semua Produk ({products.length})
          </button>
          <button
            type="button"
            onClick={() => setOnlyFavorites(true)}
            className={`inline-flex items-center gap-1.5 rounded-full border px-4 py-1.5 text-xs font-semibold transition ${
              onlyFavorites
                ? 'border-rose-600 bg-rose-600 text-white'
                : 'border-line bg-surface hover:border-rose-400'
            }`}
          >
            <Heart className="size-3.5 fill-current" /> Favorit Saya ({products.filter((p) => favoriteIds.has(p.id)).length})
          </button>
        </div>
      )}

      {visibleProducts.length === 0 ? (
        <div className="card p-10 text-center text-sm text-warung-gray">
          Belum ada produk favorit di kategori ini.
        </div>
      ) : (
        <div className={`grid gap-3.5 sm:gap-5 ${cols}`}>
          {visibleProducts.map((p, idx) => (
            <ProductCard
              key={p.id}
              product={p}
              index={idx}
              onView={setActive}
              isFavorite={favoriteIds.has(p.id)}
              onToggleFavorite={() => toggleFavorite(p.id)}
            />
          ))}
        </div>
      )}

      <ProductModal product={active} onClose={close} />
    </>
  );
}