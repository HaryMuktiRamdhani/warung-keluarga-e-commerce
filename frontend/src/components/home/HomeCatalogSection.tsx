'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, PackageSearch, Search, ShoppingCart, Sparkles, X } from 'lucide-react';
import { ProductCard } from '@/components/shop/ProductCard';
import { ProductModal } from '@/components/shop/ProductModal';
import { useAuth } from '@/components/providers/AuthProvider';
import { useCart } from '@/components/providers/CartProvider';
import { useToast } from '@/components/providers/ToastProvider';
import { apiFetch, errorMessage } from '@/lib/api';
import { formatRupiah } from '@/lib/format';
import { SORT_OPTIONS, sortProducts, type SortKey } from '@/lib/product';
import type { Product } from '@/lib/types';

export function HomeCatalogSection({ products }: { products: Product[] }) {
  const { user } = useAuth();
  const { items, count, total } = useCart();
  const toast = useToast();

  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('semua');
  const [sort, setSort] = useState<SortKey>('terlaris');
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [favoriteIds, setFavoriteIds] = useState<Set<string>>(new Set());

  // Dengarkan pencarian dari Hero
  useEffect(() => {
    const onHeroSearch = (e: Event) => {
      const detail = (e as CustomEvent<string>).detail;
      if (typeof detail === 'string') setQuery(detail);
    };
    window.addEventListener('home-product-search', onHeroSearch);
    return () => window.removeEventListener('home-product-search', onHeroSearch);
  }, []);

  // Dengarkan filter kategori cepat dari Hero
  useEffect(() => {
    const onHeroCategory = (e: Event) => {
      const detail = (e as CustomEvent<string>).detail;
      if (typeof detail === 'string') setCategory(detail);
    };
    window.addEventListener('home-product-category', onHeroCategory);
    return () => window.removeEventListener('home-product-category', onHeroCategory);
  }, []);

  useEffect(() => {
    if (!user) {
      setFavoriteIds(new Set());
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

  // Tampilkan maksimal 8 produk di beranda agar halaman tetap ringkas dan nyaman discroll
  const displayedProducts = filtered.slice(0, 8);

  return (
    <section id="produk" className="container-page scroll-mt-20 py-16 sm:py-20">
      {/* Header Center Berkarakter */}
      <div className="mx-auto max-w-2xl text-center">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-warung-green/10 px-3.5 py-1 text-xs font-semibold uppercase tracking-wider text-brand">
          <Sparkles className="size-3.5" /> Belanja Online Praktis
        </span>
        <h2 className="mt-3 font-display text-3xl font-extrabold tracking-tight text-warung-ink sm:text-4xl">
          Etalase Produk Warung
        </h2>
        <p className="mt-2.5 text-sm leading-relaxed text-warung-gray sm:text-base">
          Pilih kebutuhan harian langsung dari layar Anda, atur jumlahnya, lalu lanjutkan ke keranjang untuk diambil
          atau diantar ke rumah.
        </p>
      </div>

      {/* Filter Kategori Center */}
      <div className="mt-8 flex flex-wrap items-center justify-center gap-2">
        {categories.map((cat) => {
          const active = category === cat.value;
          return (
            <button
              key={cat.value}
              type="button"
              onClick={() => setCategory(cat.value)}
              className={`cursor-pointer rounded-full px-4 py-2 text-xs font-semibold transition sm:text-sm ${
                active
                  ? 'bg-warung-green text-white shadow-soft'
                  : 'border border-line bg-surface text-warung-ink/80 hover:border-warung-green/40 hover:text-brand'
              }`}
            >
              {cat.label}
            </button>
          );
        })}
      </div>

      {/* Bar Pencarian & Urutan */}
      <div className="mx-auto mt-5 flex max-w-3xl flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-warung-gray" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter nama produk di etalase…"
            className="w-full rounded-xl border border-line bg-surface py-2.5 pl-10 pr-9 text-sm text-warung-ink outline-none focus:border-warung-green"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Hapus pencarian"
              className="absolute right-2.5 top-1/2 flex size-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-warung-gray hover:text-warung-ink"
            >
              <X className="size-3.5" />
            </button>
          )}
        </div>

        <div className="flex items-center justify-center gap-2">
          <label htmlFor="home-sort" className="text-xs font-medium text-warung-gray">
            Urutkan:
          </label>
          <select
            id="home-sort"
            value={sort}
            onChange={(e) => setSort(e.target.value as SortKey)}
            className="cursor-pointer rounded-xl border border-line bg-surface px-3 py-2.5 text-xs font-semibold text-warung-ink outline-none focus:border-warung-green"
          >
            {SORT_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Grid Produk */}
      {displayedProducts.length === 0 ? (
        <div className="card mx-auto mt-10 max-w-md px-6 py-14 text-center">
          <PackageSearch className="mx-auto size-10 text-warung-gray/60" />
          <p className="mt-3 font-display text-base font-bold text-warung-ink">Produk tidak ditemukan</p>
          <p className="mt-1 text-sm text-warung-gray">Coba kata kunci lain atau pilih kategori Semua.</p>
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setCategory('semua');
            }}
            className="btn-primary mt-4 cursor-pointer"
          >
            Reset Filter
          </button>
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-2 gap-4 sm:gap-5 md:grid-cols-3 lg:grid-cols-4">
          {displayedProducts.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              onView={setSelectedProduct}
              isFavorite={favoriteIds.has(product.id)}
              onToggleFavorite={() => toggleFavorite(product.id)}
            />
          ))}
        </div>
      )}

      {/* Tombol CTA Lihat Semua Katalog */}
      <div className="mt-10 flex flex-col items-center gap-3 text-center">
        <Link href="/produk" className="btn-primary px-7! py-3.5! text-sm">
          Lihat Semua Katalog ({products.length} Produk) <ArrowRight className="size-4" />
        </Link>
        {filtered.length > 8 && (
          <p className="text-xs text-warung-gray">
            Menampilkan 8 dari {filtered.length} produk yang cocok. Klik tombol di atas untuk melihat seluruhnya.
          </p>
        )}
      </div>

      <ProductModal product={selectedProduct} onClose={() => setSelectedProduct(null)} />

      {/* Floating Mini-Cart Bar saat ada item di keranjang */}
      {items.length > 0 && count > 0 && (
        <div className="fixed inset-x-0 bottom-4 z-40 px-4">
          <div className="mx-auto flex max-w-2xl items-center justify-between gap-4 rounded-2xl border border-warung-green/30 bg-warung-green-dark px-5 py-3.5 text-white shadow-2xl backdrop-blur-md">
            <div className="flex items-center gap-3">
              <div className="relative flex size-10 shrink-0 items-center justify-center rounded-xl bg-warung-yellow text-warung-green-dark">
                <ShoppingCart className="size-5" />
                <span className="absolute -right-1.5 -top-1.5 flex size-5 items-center justify-center rounded-full bg-red-600 font-mono text-[10px] font-bold text-white">
                  {count}
                </span>
              </div>
              <div>
                <p className="text-xs text-white/75">{count} barang di keranjang</p>
                <p className="font-mono text-base font-extrabold text-warung-yellow sm:text-lg">
                  {formatRupiah(total)}
                </p>
              </div>
            </div>

            <Link
              href="/cart"
              className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-warung-yellow px-4 py-2.5 text-xs font-extrabold text-warung-green-dark shadow-sm transition hover:brightness-105 sm:text-sm"
            >
              Checkout <ArrowRight className="size-4" />
            </Link>
          </div>
        </div>
      )}
    </section>
  );
}