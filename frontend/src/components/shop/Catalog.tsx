'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import {
  ArrowRight,
  Check,
  Heart,
  LayoutGrid,
  List,
  PackagePlus,
  PackageSearch,
  RotateCcw,
  Search,
  ShoppingCart,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { ProductCard } from './ProductCard';
import { ProductModal } from './ProductModal';
import { ProductRequestModal } from './ProductRequestModal';
import { useAuth } from '@/components/providers/AuthProvider';
import { useCart } from '@/components/providers/CartProvider';
import { useToast } from '@/components/providers/ToastProvider';
import { apiFetch, errorMessage } from '@/lib/api';
import { formatRupiah } from '@/lib/format';
import { SORT_OPTIONS, sortProducts, type SortKey } from '@/lib/product';
import { site } from '@/lib/site';
import type { Product } from '@/lib/types';

function MiniCartBar({ count, total }: { count: number; total: number }) {
  return (
    <div
      role="region"
      aria-label="Ringkasan keranjang belanja"
      className="flex items-center justify-between gap-3 rounded-full border border-white/[0.12] bg-[#141A21]/95 p-2 pl-2.5 text-white shadow-[0_18px_50px_-14px_rgba(0,0,0,0.55)] backdrop-blur-md dark:bg-[#19212C]/95 sm:pl-3"
    >
      <div className="flex min-w-0 items-center gap-3">
        <div
          data-cart-target-fallback="true"
          className="relative flex size-10 shrink-0 items-center justify-center rounded-full bg-white/10 text-white"
        >
          <ShoppingCart className="size-4.5" />
          <span
            data-cart-badge="true"
            className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#F5C242] px-1 font-mono text-[10px] font-bold leading-none text-[#141A21] ring-2 ring-[#141A21]"
          >
            {count > 99 ? '99+' : count}
          </span>
        </div>

        <div className="min-w-0">
          <p className="truncate text-[11px] font-medium text-slate-300">
            {count} barang di keranjang
          </p>
          <p className="truncate font-mono text-sm font-bold leading-tight tabular-nums text-white sm:text-[15px]">
            {formatRupiah(total)}
          </p>
        </div>
      </div>

      <Link
        href="/cart"
        className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#F5C242] px-4 py-2.5 text-xs font-bold text-[#141A21] transition hover:bg-[#F7CE5B] active:scale-[0.97] sm:px-5 sm:text-sm"
      >
        Checkout
        <ArrowRight className="size-4" />
      </Link>
    </div>
  );
}

export function Catalog({ products }: { products: Product[] }) {
  const { user } = useAuth();
  const { items, count, total } = useCart();
  const toast = useToast();
  const router = useRouter();
  const searchParams = useSearchParams();

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const pendingFavRef = useRef<Set<string>>(new Set());

  const urlKategori = searchParams.get('kategori');
  const urlCari = searchParams.get('cari');

  const [query, setQuery] = useState(urlCari ?? '');
  const [category, setCategory] = useState(
    urlKategori && urlKategori.trim() ? urlKategori.trim() : 'semua',
  );
  const [sort, setSort] = useState<SortKey>('terlaris');
  const [onlyAvailable, setOnlyAvailable] = useState(false);
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [favoriteIds, setFavoriteIds] = useState<Set<string>>(new Set());
  const [openRequestModal, setOpenRequestModal] = useState(false);
  const [searchFocused, setSearchFocused] = useState(false);

  // Sinkronkan filter dengan query URL dari Navbar (/produk?kategori=... atau ?cari=...)
  useEffect(() => {
    setCategory(urlKategori && urlKategori.trim() ? urlKategori.trim() : 'semua');
    if (urlCari !== null) {
      setQuery(urlCari);
    }
  }, [urlKategori, urlCari]);

  // Shortcut keyboard "/" untuk fokus cepat ke pencarian
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (
        tag === 'input' ||
        tag === 'textarea' ||
        tag === 'select' ||
        target?.isContentEditable
      ) {
        return;
      }
      e.preventDefault();
      searchInputRef.current?.focus();
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Muat daftar produk favorit milik user yang sedang login
  useEffect(() => {
    let active = true;
    if (!user) {
      setFavoriteIds(new Set());
      setOnlyFavorites(false);
      return;
    }
    apiFetch<Array<{ product_id: string }>>('/api/favorites')
      .then((rows) => {
        if (active) {
          setFavoriteIds(new Set(rows.map((r) => r.product_id)));
        }
      })
      .catch(() => null);
    return () => {
      active = false;
    };
  }, [user]);

  const updateUrlParams = useCallback(
    (nextCategory: string, nextQuery?: string) => {
      const params = new URLSearchParams(searchParams.toString());
      if (nextCategory === 'semua') {
        params.delete('kategori');
      } else {
        params.set('kategori', nextCategory);
      }
      if (nextQuery !== undefined) {
        if (nextQuery.trim()) params.set('cari', nextQuery.trim());
        else params.delete('cari');
      }
      const qs = params.toString();
      router.replace(qs ? `/produk?${qs}` : '/produk', { scroll: false });
    },
    [router, searchParams],
  );

  const handleSelectCategory = useCallback(
    (nextCat: string) => {
      setCategory(nextCat);
      updateUrlParams(nextCat);
    },
    [updateUrlParams],
  );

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

  function handleOpenRequest() {
    if (!user) {
      toast.error('Silakan login terlebih dahulu untuk me-request barang');
      return;
    }
    setOpenRequestModal(true);
  }

  const categories = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of products) {
      const cat = (p.category ?? '').trim() || 'Lainnya';
      counts.set(cat, (counts.get(cat) ?? 0) + 1);
    }
    return [
      { value: 'semua', label: 'Semua', count: products.length },
      ...Array.from(counts.entries())
        .sort(([a], [b]) => a.localeCompare(b, 'id'))
        .map(([cat, cnt]) => ({ value: cat, label: cat, count: cnt })),
    ];
  }, [products]);

  const availableCount = useMemo(
    () => products.filter((p) => Number(p.stock ?? 0) > 0).length,
    [products],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = products.filter((p) => {
      const pCat = (p.category ?? '').trim() || 'Lainnya';
      const matchCat =
        category === 'semua' || pCat.toLowerCase() === category.toLowerCase();
      const matchStock = !onlyAvailable || Number(p.stock ?? 0) > 0;
      const matchFav = !onlyFavorites || favoriteIds.has(p.id);
      const matchQuery =
        !q ||
        (p.name ?? '').toLowerCase().includes(q) ||
        pCat.toLowerCase().includes(q) ||
        (p.description ?? '').toLowerCase().includes(q);
      return matchCat && matchStock && matchFav && matchQuery;
    });
    return sortProducts(list, sort);
  }, [products, query, category, sort, onlyAvailable, onlyFavorites, favoriteIds]);

  const hasActiveFilters =
    query.trim() !== '' || category !== 'semua' || onlyAvailable || onlyFavorites;

  const showMiniCart = items.length > 0 && count > 0;

  function resetFilters() {
    setQuery('');
    setCategory('semua');
    setOnlyAvailable(false);
    setOnlyFavorites(false);
    if (urlKategori || urlCari) {
      router.replace('/produk', { scroll: false });
    }
  }

  const quickCategories = useMemo(
    () => categories.filter((c) => c.value !== 'semua').slice(0, 3),
    [categories],
  );

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-[#F7F8FA] text-[#141A21] dark:bg-[#0D1117] dark:text-white">
        {/* Main Container — ruang atas lega agar tidak tertindih floating Navbar */}
        <div
          className={`container-page pt-24 sm:pt-28 lg:pt-32 ${
            showMiniCart ? 'pb-44 lg:pb-32' : 'pb-28 lg:pb-20'
          }`}
        >
          {/* Header Bersih Selaras dengan Halaman Home */}
          <header className="border-b border-black/[0.06] pb-6 dark:border-white/[0.07]">
            <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-end">
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                className="max-w-xl"
              >
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
                  Katalog Produk
                </p>
                <h1 className="mt-2 font-display text-3xl font-extrabold tracking-tight text-[#141A21] dark:text-white sm:text-4xl">
                  Belanja di {site.namaWarung}
                </h1>
                <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
                  <span className="tabular-nums font-medium text-[#141A21] dark:text-slate-200">
                    {availableCount}
                  </span>{' '}
                  produk siap diambil atau diantar ke rumah.
                </p>
              </motion.div>

              {/* Kotak Pencarian Pill Bersih */}
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, delay: 0.05, ease: [0.22, 1, 0.36, 1] }}
                className="relative w-full lg:max-w-sm"
              >
                <Search
                  className={`pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 transition-colors ${
                    searchFocused
                      ? 'text-[#B37E00] dark:text-[#F5C242]'
                      : 'text-slate-400 dark:text-slate-500'
                  }`}
                />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={query}
                  onFocus={() => setSearchFocused(true)}
                  onBlur={() => setSearchFocused(false)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                      if (query) {
                        setQuery('');
                        if (urlCari) updateUrlParams(category, '');
                      } else {
                        e.currentTarget.blur();
                      }
                    }
                  }}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Cari beras, minyak, mie, sabun…"
                  aria-label="Cari produk"
                  className="h-11 w-full rounded-full border border-black/[0.08] bg-white pl-11 pr-12 text-sm text-[#141A21] outline-none transition placeholder:text-slate-400 focus:border-[#F5C242] focus:ring-2 focus:ring-[#F5C242]/20 dark:border-white/[0.09] dark:bg-[#141B23] dark:text-white dark:placeholder:text-slate-500 dark:focus:border-[#F5C242]/70"
                />
                {query ? (
                  <button
                    type="button"
                    onClick={() => {
                      setQuery('');
                      if (urlCari) updateUrlParams(category, '');
                      searchInputRef.current?.focus();
                    }}
                    aria-label="Hapus pencarian"
                    className="absolute right-2.5 top-1/2 flex size-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-slate-400 transition hover:bg-black/[0.06] hover:text-[#141A21] dark:hover:bg-white/10 dark:hover:text-white"
                  >
                    <X className="size-3.5" />
                  </button>
                ) : (
                  !searchFocused && (
                    <kbd className="pointer-events-none absolute right-3.5 top-1/2 hidden -translate-y-1/2 items-center justify-center rounded-md border border-black/[0.08] bg-black/[0.03] px-1.5 py-0.5 font-mono text-[10px] font-medium text-slate-400 dark:border-white/10 dark:bg-white/[0.05] dark:text-slate-500 sm:inline-flex">
                      /
                    </kbd>
                  )
                )}
              </motion.div>
            </div>

            {/* Filter Kategori Horizontal dengan Indikator Sliding Halus */}
            <nav
              aria-label="Kategori produk"
              className="-mx-4 mt-6 flex snap-x gap-1.5 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0 [&::-webkit-scrollbar]:hidden"
            >
              {categories.map((cat) => {
                const active =
                  cat.value === 'semua'
                    ? category === 'semua'
                    : category.toLowerCase() === cat.value.toLowerCase();
                return (
                  <button
                    key={cat.value}
                    type="button"
                    onClick={() => handleSelectCategory(cat.value)}
                    aria-pressed={active}
                    className={`relative shrink-0 snap-start cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                      active
                        ? 'text-[#141A21]'
                        : 'text-slate-600 hover:bg-black/[0.05] hover:text-[#141A21] dark:text-slate-300 dark:hover:bg-white/[0.07] dark:hover:text-white'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="catalog-active-category"
                        transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                        className="absolute inset-0 rounded-full bg-[#F5C242]"
                      />
                    )}
                    <span className="relative z-10 inline-flex items-center gap-1.5">
                      {cat.label}
                      <span
                        className={`font-mono text-[10px] tabular-nums ${
                          active
                            ? 'text-[#141A21]/70'
                            : 'text-slate-400 dark:text-slate-500'
                        }`}
                      >
                        {cat.count}
                      </span>
                    </span>
                  </button>
                );
              })}
            </nav>
          </header>

          {/* Toolbar Ringkas — tanpa card berat bertumpuk */}
          <div className="mt-5 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setOnlyAvailable((v) => !v)}
                aria-pressed={onlyAvailable}
                className={`inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold transition active:scale-[0.97] ${
                  onlyAvailable
                    ? 'border-[#141A21] bg-[#141A21] text-white dark:border-[#F5C242]/50 dark:bg-[#F5C242]/15 dark:text-[#F5C242]'
                    : 'border-black/[0.08] bg-white text-slate-600 hover:border-black/20 hover:text-[#141A21] dark:border-white/[0.08] dark:bg-[#141B23] dark:text-slate-300 dark:hover:border-white/20 dark:hover:text-white'
                }`}
              >
                <Check
                  className={`size-3.5 transition-opacity ${
                    onlyAvailable ? 'opacity-100' : 'opacity-45'
                  }`}
                />
                Stok Tersedia
              </button>

              <button
                type="button"
                onClick={() => {
                  if (!user) {
                    toast.error(
                      'Silakan masuk terlebih dahulu untuk melihat produk favorit',
                    );
                    return;
                  }
                  setOnlyFavorites((v) => !v);
                }}
                aria-pressed={onlyFavorites}
                className={`inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold transition active:scale-[0.97] ${
                  onlyFavorites
                    ? 'border-rose-500/35 bg-rose-500/10 text-rose-600 dark:border-rose-400/35 dark:bg-rose-500/15 dark:text-rose-300'
                    : 'border-black/[0.08] bg-white text-slate-600 hover:border-black/20 hover:text-[#141A21] dark:border-white/[0.08] dark:bg-[#141B23] dark:text-slate-300 dark:hover:border-white/20 dark:hover:text-white'
                }`}
              >
                <Heart
                  className={`size-3.5 transition-colors ${
                    onlyFavorites ? 'fill-current text-rose-500' : 'opacity-65'
                  }`}
                />
                Favorit
                {favoriteIds.size > 0 && (
                  <span className="font-mono text-[11px] tabular-nums opacity-75">
                    {favoriteIds.size}
                  </span>
                )}
              </button>

              <AnimatePresence>
                {hasActiveFilters && (
                  <motion.button
                    type="button"
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.9 }}
                    transition={{ duration: 0.16 }}
                    onClick={resetFilters}
                    className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full px-3 text-xs font-medium text-slate-500 transition hover:bg-black/[0.05] hover:text-[#141A21] dark:text-slate-400 dark:hover:bg-white/[0.06] dark:hover:text-white"
                  >
                    <RotateCcw className="size-3.5" />
                    Reset
                  </motion.button>
                )}
              </AnimatePresence>
            </div>

            <div className="flex items-center justify-between gap-3 sm:justify-end">
              <span className="text-xs text-slate-500 dark:text-slate-400">
                <strong className="font-mono font-semibold tabular-nums text-[#141A21] dark:text-white">
                  {filtered.length}
                </strong>{' '}
                produk
              </span>

              <div className="flex items-center gap-2">
                {/* Dropdown Urutkan */}
                <div className="relative flex h-9 items-center gap-1.5 rounded-full border border-black/[0.08] bg-white px-3 transition hover:border-black/20 dark:border-white/[0.08] dark:bg-[#141B23] dark:hover:border-white/20">
                  <SlidersHorizontal className="size-3.5 shrink-0 text-slate-400" />
                  <select
                    id="sort"
                    aria-label="Urutkan produk"
                    value={sort}
                    onChange={(e) => setSort(e.target.value as SortKey)}
                    className="cursor-pointer bg-transparent pr-1 text-xs font-semibold text-[#141A21] outline-none dark:text-white"
                  >
                    {SORT_OPTIONS.map((o) => (
                      <option
                        key={o.value}
                        value={o.value}
                        className="bg-white text-[#141A21] dark:bg-[#141B23] dark:text-white"
                      >
                        {o.label}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Switcher Grid / List dengan sliding indicator */}
                <div
                  role="group"
                  aria-label="Mode tampilan produk"
                  className="inline-flex h-9 items-center rounded-full border border-black/[0.08] bg-white p-0.5 dark:border-white/[0.08] dark:bg-[#141B23]"
                >
                  <button
                    type="button"
                    onClick={() => setViewMode('grid')}
                    aria-label="Tampilan grid"
                    aria-pressed={viewMode === 'grid'}
                    title="Tampilan Grid"
                    className={`relative grid size-7.5 cursor-pointer place-items-center rounded-full transition-colors ${
                      viewMode === 'grid'
                        ? 'text-[#141A21]'
                        : 'text-slate-400 hover:text-[#141A21] dark:hover:text-white'
                    }`}
                  >
                    {viewMode === 'grid' && (
                      <motion.span
                        layoutId="catalog-view-mode"
                        transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                        className="absolute inset-0 rounded-full bg-[#F5C242]"
                      />
                    )}
                    <LayoutGrid className="relative z-10 size-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('list')}
                    aria-label="Tampilan daftar"
                    aria-pressed={viewMode === 'list'}
                    title="Tampilan Daftar"
                    className={`relative grid size-7.5 cursor-pointer place-items-center rounded-full transition-colors ${
                      viewMode === 'list'
                        ? 'text-[#141A21]'
                        : 'text-slate-400 hover:text-[#141A21] dark:hover:text-white'
                    }`}
                  >
                    {viewMode === 'list' && (
                      <motion.span
                        layoutId="catalog-view-mode"
                        transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                        className="absolute inset-0 rounded-full bg-[#F5C242]"
                      />
                    )}
                    <List className="relative z-10 size-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Grid / List Produk */}
          {filtered.length === 0 ? (
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
              className="mx-auto mt-10 max-w-md rounded-3xl border border-black/[0.06] bg-white px-6 py-12 text-center dark:border-white/[0.07] dark:bg-[#141B23]"
            >
              <div className="mx-auto grid size-12 place-items-center rounded-2xl bg-black/[0.04] text-slate-400 dark:bg-white/[0.06] dark:text-slate-400">
                <PackageSearch className="size-6" />
              </div>
              <h2 className="mt-4 font-display text-lg font-bold text-[#141A21] dark:text-white">
                Produk tidak ditemukan
              </h2>
              <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
                Belum ada barang yang cocok dengan pencarian atau filter aktif.
              </p>

              <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
                <button
                  type="button"
                  onClick={handleOpenRequest}
                  className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-full bg-[#F5C242] px-5 py-2.5 text-xs font-bold text-[#141A21] transition hover:bg-[#F7CE5B] active:scale-[0.97] sm:text-sm"
                >
                  <PackagePlus className="size-4" />
                  Request {query.trim() ? `"${query.trim().slice(0, 18)}"` : 'Barang'}
                </button>
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-full border border-black/[0.1] bg-transparent px-5 py-2.5 text-xs font-semibold text-[#141A21] transition hover:bg-black/[0.04] dark:border-white/[0.12] dark:text-white dark:hover:bg-white/[0.06] sm:text-sm"
                  >
                    Tampilkan Semua
                  </button>
                )}
              </div>

              {quickCategories.length > 0 && (
                <div className="mt-6 border-t border-black/[0.06] pt-4 dark:border-white/[0.07]">
                  <p className="text-[11px] font-medium text-slate-400">
                    Coba lihat kategori lain
                  </p>
                  <div className="mt-2.5 flex flex-wrap justify-center gap-1.5">
                    {quickCategories.map((c) => (
                      <button
                        key={c.value}
                        type="button"
                        onClick={() => {
                          setQuery('');
                          setOnlyFavorites(false);
                          setOnlyAvailable(false);
                          handleSelectCategory(c.value);
                        }}
                        className="cursor-pointer rounded-full bg-black/[0.04] px-3 py-1 text-xs font-medium text-slate-600 transition hover:bg-black/[0.08] hover:text-[#141A21] dark:bg-white/[0.06] dark:text-slate-300 dark:hover:bg-white/[0.1] dark:hover:text-white"
                      >
                        {c.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </motion.div>
          ) : (
            <motion.div
              key={`${viewMode}-${category}-${sort}-${onlyAvailable}-${onlyFavorites}`}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              className={
                viewMode === 'grid'
                  ? 'mt-5 grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5'
                  : 'mt-5 grid grid-cols-1 gap-3 md:grid-cols-2'
              }
            >
              {filtered.map((product, index) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  index={index}
                  layout={viewMode}
                  onView={setSelectedProduct}
                  isFavorite={favoriteIds.has(product.id)}
                  onToggleFavorite={() => toggleFavorite(product.id)}
                />
              ))}
            </motion.div>
          )}

          {/* Banner Request Barang Minimalis */}
          <div className="mt-10 flex flex-col items-start justify-between gap-4 rounded-3xl border border-black/[0.07] bg-white p-5 dark:border-white/[0.07] dark:bg-[#141B23] sm:flex-row sm:items-center sm:p-6">
            <div className="flex items-start gap-3.5">
              <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-[#F5C242]/15 text-[#A87600] dark:text-[#F5C242]">
                <PackagePlus className="size-5" />
              </span>
              <div>
                <h2 className="font-display text-sm font-bold text-[#141A21] dark:text-white sm:text-base">
                  Barang yang dicari belum ada?
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 sm:text-sm">
                  Kirim usulan produk supaya bisa kami stok di kulakan berikutnya.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleOpenRequest}
              className="inline-flex w-full shrink-0 cursor-pointer items-center justify-center gap-2 rounded-full bg-[#F5C242] px-5 py-2.5 text-xs font-bold text-[#141A21] transition hover:bg-[#F7CE5B] active:scale-[0.97] sm:w-auto sm:text-sm"
            >
              <PackagePlus className="size-4" />
              Request Barang
            </button>
          </div>
        </div>

        {/* Modal Detail Produk */}
        <ProductModal
          product={selectedProduct}
          onClose={() => setSelectedProduct(null)}
          isFavorite={selectedProduct ? favoriteIds.has(selectedProduct.id) : false}
          onToggleFavorite={
            selectedProduct
              ? () => toggleFavorite(selectedProduct.id)
              : undefined
          }
        />

        {/* Modal Request Barang Baru */}
        <ProductRequestModal
          open={openRequestModal}
          initialName={query.trim()}
          onClose={() => setOpenRequestModal(false)}
        />

        {/* Floating Mini-Cart Bar (aman di atas bottom dock mobile) */}
        <AnimatePresence>
          {showMiniCart && (
            <motion.div
              initial={{ opacity: 0, y: 24, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 20, scale: 0.96 }}
              transition={{ type: 'spring', stiffness: 400, damping: 30 }}
              className="pointer-events-none fixed inset-x-0 bottom-[92px] z-40 px-4 lg:bottom-6"
            >
              <div className="pointer-events-auto mx-auto max-w-md lg:max-w-lg">
                <MiniCartBar count={count} total={total} />
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}