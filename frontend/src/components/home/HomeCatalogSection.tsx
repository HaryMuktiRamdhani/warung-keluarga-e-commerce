'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, PackageSearch, Search, X } from 'lucide-react';
import { ProductCard } from '@/components/shop/ProductCard';
import { ProductModal } from '@/components/shop/ProductModal';
import { useAuth } from '@/components/providers/AuthProvider';
import { useToast } from '@/components/providers/ToastProvider';
import { apiFetch, errorMessage } from '@/lib/api';
import { SORT_OPTIONS, sortProducts, type SortKey } from '@/lib/product';
import type { Product } from '@/lib/types';

// 2 baris × 5 kolom di desktop (xl), 5 baris × 2 kolom di mobile
const DISPLAY_LIMIT = 10;

export function HomeCatalogSection({ products }: { products: Product[] }) {
  const { user } = useAuth();
  const toast = useToast();
  const pendingFavRef = useRef<Set<string>>(new Set());
  const mountedRef = useRef(true);

  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('semua');
  const [sort, setSort] = useState<SortKey>('terlaris');
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [favoriteIds, setFavoriteIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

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
    let active = true;
    if (!user) {
      setFavoriteIds(new Set());
      return;
    }
    apiFetch<Array<{ product_id: string }>>('/api/favorites')
      .then((rows) => {
        if (active && Array.isArray(rows)) {
          setFavoriteIds(new Set(rows.map((r) => r.product_id)));
        }
      })
      .catch(() => null);
    return () => {
      active = false;
    };
  }, [user]);

  const toggleFavorite = useCallback(
    async (productId: string) => {
      if (!user) {
        toast.error('Silakan masuk terlebih dahulu untuk menyimpan produk favorit');
        return;
      }
      if (pendingFavRef.current.has(productId)) return;

      pendingFavRef.current.add(productId);
      setFavoriteIds((prev) => {
        const next = new Set(prev);
        if (next.has(productId)) next.delete(productId);
        else next.add(productId);
        return next;
      });

      try {
        const res = await apiFetch<{ product_id: string; is_favorite: boolean }>(
          `/api/favorites/${productId}`,
          { method: 'POST' },
        );
        if (!mountedRef.current) return;
        setFavoriteIds((prev) => {
          const next = new Set(prev);
          if (res.is_favorite) next.add(productId);
          else next.delete(productId);
          return next;
        });
        toast.success(
          res.is_favorite ? 'Ditambahkan ke Favorit' : 'Dihapus dari Favorit',
        );
      } catch (e) {
        if (!mountedRef.current) return;
        setFavoriteIds((prev) => {
          const next = new Set(prev);
          if (next.has(productId)) next.delete(productId);
          else next.add(productId);
          return next;
        });
        toast.error(errorMessage(e));
      } finally {
        pendingFavRef.current.delete(productId);
      }
    },
    [user, toast],
  );

  const categories = useMemo(
    () => [
      { value: 'semua', label: 'Semua' },
      ...Array.from(
        new Set(products.map((p) => (p.category ?? '').trim() || 'Lainnya')),
      )
        .sort((a, b) => a.localeCompare(b, 'id'))
        .map((c) => ({ value: c, label: c })),
    ],
    [products],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = products.filter((p) => {
      const pCat = (p.category ?? '').trim() || 'Lainnya';
      const matchCat = category === 'semua' || pCat === category;
      const matchQuery =
        !q ||
        (p.name ?? '').toLowerCase().includes(q) ||
        (p.description ?? '').toLowerCase().includes(q);
      return matchCat && matchQuery;
    });
    return sortProducts(list, sort);
  }, [products, query, category, sort]);

  const displayedProducts = useMemo(
    () => filtered.slice(0, DISPLAY_LIMIT),
    [filtered],
  );

  return (
    <section id="produk" className="container-page scroll-mt-24 py-14 sm:py-20">
      {/* Header Section */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">
            <span className="size-1.5 rounded-full bg-[#F5C242]" aria-hidden="true" />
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
      <div className="mt-6 flex flex-col gap-2 rounded-2xl border border-black/[0.06] bg-[#F7F8FA] p-2 dark:border-white/[0.08] dark:bg-[#141B22] sm:flex-row sm:items-center sm:p-2.5">
        <div className="relative flex flex-1 items-center rounded-xl border border-black/[0.06] bg-white transition-[border-color,box-shadow] duration-150 focus-within:border-[#F5C242] focus-within:ring-2 focus-within:ring-[#F5C242]/20 dark:border-white/[0.08] dark:bg-[#0F1419]">
          <Search className="pointer-events-none ml-3.5 size-4 shrink-0 text-slate-400 dark:text-slate-500" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari beras, minyak, mie, atau minuman…"
            aria-label="Cari produk"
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
          <label
            htmlFor="home-sort"
            className="whitespace-nowrap pl-1 text-xs font-medium text-slate-500 dark:text-slate-400 sm:pl-0"
          >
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
              <option
                key={o.value}
                value={o.value}
                className="bg-white text-[#141A21] dark:bg-[#0F1419] dark:text-white"
              >
                {o.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Category Filter Pills */}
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

      {/* Grid Produk 5 Kolom — Seragam dengan Halaman /produk */}
      {displayedProducts.length === 0 ? (
        <div className="mx-auto mt-10 max-w-md rounded-2xl border border-black/[0.07] bg-white px-6 py-14 text-center shadow-soft dark:border-white/[0.08] dark:bg-[#141B22]">
          <PackageSearch className="mx-auto size-10 text-slate-400 dark:text-slate-500" />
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
        <div className="mt-7 grid grid-cols-2 gap-3 sm:gap-3.5 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {displayedProducts.map((product, idx) => (
            <ProductCard
              key={product.id}
              product={product}
              index={idx}
              onView={setSelectedProduct}
              isFavorite={favoriteIds.has(product.id)}
              onToggleFavorite={() => void toggleFavorite(product.id)}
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
          Lihat Semua Produk (<span className="font-mono tabular-nums">{products.length}</span>)
          <ArrowRight className="size-4" />
        </Link>
        {filtered.length > DISPLAY_LIMIT && (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Menampilkan <span className="font-mono tabular-nums">{DISPLAY_LIMIT}</span> dari{' '}
            <span className="font-mono tabular-nums">{filtered.length}</span> produk yang cocok.
          </p>
        )}
      </div>

      <ProductModal
        product={selectedProduct}
        onClose={() => setSelectedProduct(null)}
        isFavorite={selectedProduct ? favoriteIds.has(selectedProduct.id) : false}
        onToggleFavorite={
          selectedProduct ? () => void toggleFavorite(selectedProduct.id) : undefined
        }
      />
    </section>
  );
}