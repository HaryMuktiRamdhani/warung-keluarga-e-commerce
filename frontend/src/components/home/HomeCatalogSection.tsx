'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, PackageSearch, Search, ShoppingCart, X } from 'lucide-react';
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

  // Dengarkan filter kategori cepat dari custom event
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
    <section id="produk" className="container-page scroll-mt-24 py-14 sm:py-20">
      {/* Header Section Clean */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">
            <span className="size-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
            KATALOG ONLINE
          </p>
          <h2 className="mt-2 font-display text-2xl font-bold tracking-tight text-[#141A21] dark:text-white sm:text-3xl">
            Produk Pilihan Harian
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Stok sembako, makanan, minuman, dan kebutuhan harian siap diambil atau diantar.
          </p>
        </div>

        <Link
          href="/produk"
          className="group hidden shrink-0 items-center gap-1.5 text-sm font-semibold text-[#141A21] transition-colors hover:text-[#B8890D] dark:text-slate-200 dark:hover:text-[#F5C242] sm:inline-flex"
        >
          Lihat Semua
          <ArrowRight className="size-4 transition-transform duration-200 group-hover:translate-x-0.5" />
        </Link>
      </div>

      {/* Unified Clean Toolbar: Search + Sort */}
      <div className="mt-6 flex flex-col gap-2 rounded-2xl border border-line bg-[#F7F8FA] p-2 dark:bg-[#141B22] sm:flex-row sm:items-center sm:p-2.5">
        <div className="relative flex flex-1 items-center rounded-xl border border-black/[0.06] bg-white transition-[border-color,box-shadow] duration-150 focus-within:border-[#F5C242] focus-within:ring-2 focus-within:ring-[#F5C242]/20 dark:border-white/[0.08] dark:bg-[#0F1419]">
          <Search className="pointer-events-none ml-3.5 size-4 shrink-0 text-slate-400 dark:text-slate-500" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari beras, minyak, mie, atau minuman…"
            style={{ outline: 'none', boxShadow: 'none' }}
            className="w-full min-w-0 border-0! bg-transparent px-3 py-2.5 text-sm text-[#141A21] outline-none! ring-0! placeholder:text-slate-400 focus:border-0! focus:outline-none! focus:ring-0! focus-visible:outline-none! dark:text-white dark:placeholder:text-slate-500"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Hapus pencarian"
              className="mr-2 flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-full text-slate-400 transition-colors hover:bg-black/5 hover:text-[#141A21] dark:hover:bg-white/10 dark:hover:text-white"
            >
              <X className="size-3.5" />
            </button>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-2 sm:pl-1">
          <label htmlFor="home-sort" className="whitespace-nowrap pl-1 text-xs font-medium text-slate-500 dark:text-slate-400 sm:pl-0">
            Urutkan:
          </label>
          <select
            id="home-sort"
            value={sort}
            onChange={(e) => setSort(e.target.value as SortKey)}
            style={{ outline: 'none', boxShadow: 'none' }}
            className="w-full cursor-pointer rounded-xl border border-black/[0.06] bg-white px-3 py-2.5 text-xs font-semibold text-[#141A21] transition-[border-color,box-shadow] duration-150 focus:border-[#F5C242] focus:ring-2 focus:ring-[#F5C242]/20 dark:border-white/[0.08] dark:bg-[#0F1419] dark:text-white sm:w-auto"
          >
            {SORT_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Category Filter Pills (1 baris scrollable di mobile) */}
      <div className="no-scrollbar mt-4 flex flex-nowrap items-center gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0">
        {categories.map((cat) => {
          const active = category === cat.value;
          return (
            <button
              key={cat.value}
              type="button"
              onClick={() => setCategory(cat.value)}
              aria-pressed={active}
              className={`shrink-0 cursor-pointer whitespace-nowrap rounded-full px-4 py-2 text-xs transition-[background-color,border-color,color,box-shadow] duration-150 sm:text-[13px] ${
                active
                  ? 'bg-[#F5C242] font-semibold text-[#141A21] shadow-[0_6px_16px_-6px_rgba(245,194,66,0.5)]'
                  : 'border border-black/[0.06] bg-[#F7F8FA] font-medium text-slate-600 hover:border-black/15 hover:text-[#141A21] dark:border-white/[0.08] dark:bg-[#171F28] dark:text-slate-300 dark:hover:border-white/20 dark:hover:text-white'
              }`}
            >
              {cat.label}
            </button>
          );
        })}
      </div>

      {/* Grid Produk */}
      {displayedProducts.length === 0 ? (
        <div className="mx-auto mt-10 max-w-md rounded-2xl border border-line bg-surface px-6 py-14 text-center shadow-soft">
          <PackageSearch className="mx-auto size-10 text-slate-400" />
          <p className="mt-3 font-display text-base font-bold text-[#141A21] dark:text-white">
            Produk tidak ditemukan
          </p>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Coba kata kunci lain atau pilih kategori Semua.
          </p>
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setCategory('semua');
            }}
            className="btn-primary mt-5 cursor-pointer rounded-full! px-6!"
          >
            Reset Filter
          </button>
        </div>
      ) : (
        <div className="mt-7 grid grid-cols-2 gap-3.5 sm:gap-5 md:grid-cols-3 lg:grid-cols-4">
          {displayedProducts.map((product, idx) => (
            <ProductCard
              key={product.id}
              product={product}
              index={idx}
              onView={setSelectedProduct}
              isFavorite={favoriteIds.has(product.id)}
              onToggleFavorite={() => toggleFavorite(product.id)}
            />
          ))}
        </div>
      )}

      {/* Tombol CTA Lihat Semua Produk */}
      <div className="mt-10 flex flex-col items-center gap-3 text-center">
        <Link
          href="/produk"
          className="inline-flex items-center gap-2 rounded-full border border-black/12 bg-white px-7 py-3 text-sm font-semibold text-[#141A21] shadow-xs transition-[background-color,border-color,color] duration-200 hover:border-[#F5C242] hover:bg-[#F5C242] dark:border-white/15 dark:bg-[#171F28] dark:text-white dark:hover:border-[#F5C242] dark:hover:bg-[#F5C242] dark:hover:text-[#141A21]"
        >
          Lihat Semua Produk ({products.length}) <ArrowRight className="size-4" />
        </Link>
        {filtered.length > 8 && (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Menampilkan 8 dari {filtered.length} produk yang cocok.
          </p>
        )}
      </div>

      <ProductModal product={selectedProduct} onClose={() => setSelectedProduct(null)} />

      {/* Floating Mini-Cart Glass Bar */}
      {items.length > 0 && count > 0 && (
        <div className="fixed inset-x-3 bottom-24 z-[45] lg:inset-x-0 lg:bottom-5 lg:px-4">
          <div className="mx-auto flex max-w-2xl items-center justify-between gap-4 rounded-2xl border border-slate-900/10 bg-white/88 px-4 py-3 shadow-[0_14px_40px_rgba(15,23,42,0.16)] backdrop-blur-xl transition-[background-color,border-color] duration-200 dark:border-white/15 dark:bg-slate-900/82 dark:shadow-[0_16px_44px_rgba(0,0,0,0.5)] sm:px-5 sm:py-3.5">
            <div className="flex items-center gap-3">
              <div className="relative flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#F5C242] text-[#141A21]">
                <ShoppingCart className="size-5" />
                <span className="absolute -right-1.5 -top-1.5 flex size-5 items-center justify-center rounded-full bg-emerald-600 font-mono text-[10px] font-bold tabular-nums text-white">
                  {count}
                </span>
              </div>
              <div>
                <p className="text-xs text-slate-600 dark:text-slate-400">{count} barang di keranjang</p>
                <p className="font-mono text-base font-bold tabular-nums text-[#141A21] dark:text-white sm:text-lg">
                  {formatRupiah(total)}
                </p>
              </div>
            </div>

            <Link
              href="/cart"
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#F5C242] px-5 py-2.5 text-xs font-bold text-[#141A21] shadow-xs transition-colors hover:bg-[#E8B32E] sm:text-sm"
            >
              Checkout <ArrowRight className="size-4" />
            </Link>
          </div>
        </div>
      )}
    </section>
  );
}
