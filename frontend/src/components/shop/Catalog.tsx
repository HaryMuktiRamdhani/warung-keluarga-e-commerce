'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowRight,
  CheckCircle2,
  Heart,
  LayoutGrid,
  List,
  PackagePlus,
  PackageSearch,
  RotateCcw,
  Search,
  ShoppingBag,
  ShoppingCart,
  SlidersHorizontal,
  Sparkles,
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
      className="flex items-center justify-between gap-3 rounded-2xl border border-warung-green/35 bg-warung-green-dark/95 px-3.5 py-3 text-white shadow-xl backdrop-blur-md dark:border-emerald-500/25 dark:bg-slate-900/95 sm:px-5 sm:py-3.5"
    >
      <div className="flex min-w-0 items-center gap-3">
        <div className="relative flex size-10 shrink-0 items-center justify-center rounded-xl bg-warung-yellow text-warung-green-dark sm:size-11">
          <ShoppingCart className="size-5" />
          <span className="absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-emerald-500 px-1 font-mono text-[10px] font-bold leading-none text-white ring-2 ring-warung-green-dark dark:ring-slate-900">
            {count > 99 ? '99+' : count}
          </span>
        </div>
        <div className="min-w-0">
          <p className="truncate text-xs text-white/75">
            {count} barang di keranjang
          </p>
          <p className="truncate font-mono text-base font-extrabold leading-tight text-white sm:text-lg">
            {formatRupiah(total)}
          </p>
        </div>
      </div>

      <Link
        href="/cart"
        className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-warung-yellow px-4 py-2.5 text-xs font-extrabold text-warung-green-dark shadow-sm transition hover:brightness-105 sm:px-5 sm:text-sm"
      >
        Checkout <ArrowRight className="size-4" />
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

  const urlKategori = searchParams.get('kategori');
  const urlCari = searchParams.get('cari');

  const [query, setQuery] = useState(urlCari ?? '');
  const [category, setCategory] = useState(urlKategori ?? 'semua');
  const [sort, setSort] = useState<SortKey>('terlaris');
  const [onlyAvailable, setOnlyAvailable] = useState(false);
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [favoriteIds, setFavoriteIds] = useState<Set<string>>(new Set());
  const [openRequestModal, setOpenRequestModal] = useState(false);

  // Sinkronkan filter dengan query URL dari Navbar (/produk?kategori=... atau ?cari=...)
  useEffect(() => {
    setCategory(urlKategori && urlKategori.trim() ? urlKategori : 'semua');
    if (urlCari !== null) {
      setQuery(urlCari);
    }
  }, [urlKategori, urlCari]);

  // Muat daftar produk favorit milik user yang sedang login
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
        toast.success(res.is_favorite ? 'Ditambahkan ke Favorit' : 'Dihapus dari Favorit');
      } catch (e) {
        // Kembalikan state jika permintaan ke server gagal
        setFavoriteIds((prev) => {
          const next = new Set(prev);
          if (next.has(productId)) next.delete(productId);
          else next.add(productId);
          return next;
        });
        toast.error(errorMessage(e));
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
      counts.set(p.category, (counts.get(p.category) ?? 0) + 1);
    }
    return [
      { value: 'semua', label: 'Semua Produk', count: products.length },
      ...Array.from(counts.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([cat, cnt]) => ({ value: cat, label: cat, count: cnt })),
    ];
  }, [products]);

  const availableCount = useMemo(() => products.filter((p) => p.stock > 0).length, [products]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = products.filter((p) => {
      const matchCat =
        category === 'semua' || p.category.toLowerCase() === category.toLowerCase();
      const matchStock = !onlyAvailable || p.stock > 0;
      const matchFav = !onlyFavorites || favoriteIds.has(p.id);
      const matchQuery =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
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

  return (
    <div className="min-h-screen pb-32 lg:pb-28">
      {/* Hero Header Katalog Produk */}
      <section className="relative overflow-hidden border-b border-line bg-linear-to-b from-warung-green-dark via-warung-green-dark to-warung-paper py-14 text-white dark:to-transparent sm:py-18">
        <div className="container-page">
          <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
            <div className="max-w-2xl space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-2 rounded-full bg-white/12 px-3.5 py-1 text-xs font-semibold uppercase tracking-wider text-warung-yellow backdrop-blur-xs">
                  <ShoppingBag className="size-3.5" /> Katalog Belanja Warung
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 px-3 py-1 text-xs font-semibold text-emerald-300">
                  <Sparkles className="size-3.5" /> {availableCount} Produk Ready Stok
                </span>
              </div>

              <h1 className="font-display text-3xl font-bold tracking-tight sm:text-5xl">
                Produk {site.namaWarung}
              </h1>
              <p className="text-sm leading-relaxed text-white/80 sm:text-base">
                Pilih kebutuhan sembako, makanan, minuman, hingga perlengkapan harian. Klik produk untuk melihat
                detail lengkap atau atur jumlah langsung dari katalog.
              </p>
            </div>

            {/* Kotak Pencarian Besar di Hero */}
            <div className="relative w-full lg:max-w-md">
              <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-warung-gray" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Cari beras, minyak goreng, mie instan, sabun…"
                className="w-full rounded-2xl border border-white/15 bg-surface py-3.5 pl-11 pr-10 text-sm text-warung-ink shadow-soft outline-none focus:border-warung-yellow"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Hapus pencarian"
                  className="absolute right-3 top-1/2 flex size-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-warung-gray hover:bg-black/5 hover:text-warung-ink"
                >
                  <X className="size-4" />
                </button>
              )}
            </div>
          </div>

          {/* Pill Filter Kategori Horizontal */}
          <div className="-mx-4 mt-8 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0 [&::-webkit-scrollbar]:hidden">
            {categories.map((cat) => {
              const active =
                cat.value === 'semua'
                  ? category === 'semua'
                  : category.toLowerCase() === cat.value.toLowerCase();
              return (
                <button
                  key={cat.value}
                  type="button"
                  onClick={() => setCategory(cat.value)}
                  className={`shrink-0 cursor-pointer rounded-full px-4 py-2 text-xs font-semibold transition sm:text-sm ${
                    active
                      ? 'bg-warung-yellow text-warung-green-dark shadow-md'
                      : 'bg-white/10 text-white/85 hover:bg-white/20 hover:text-white'
                  }`}
                >
                  {cat.label} <span className="opacity-75">({cat.count})</span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Toolbar Filter Lanjutan, Urutan & Mode Tampilan */}
      <section className="container-page pt-6 sm:pt-8">
        {/* Bar Checkout Mobile & Tablet (seperti Home, sticky tepat di bawah navbar atas) */}
        {showMiniCart && (
          <div className="sticky top-[74px] z-30 mb-5 lg:hidden">
            <MiniCartBar count={count} total={total} />
          </div>
        )}

        <div className="card flex flex-col justify-between gap-4 p-4 sm:flex-row sm:items-center">
          {/* Kiri: Quick Filter Chips & Info Jumlah */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setOnlyAvailable((v) => !v)}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                onlyAvailable
                  ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                  : 'border-line bg-warung-paper-dim/50 text-warung-ink hover:border-warung-green/40'
              }`}
            >
              <CheckCircle2 className="size-3.5" /> Stok Tersedia
            </button>

            <button
              type="button"
              onClick={() => {
                if (!user) {
                  toast.error('Silakan masuk terlebih dahulu untuk melihat produk favorit');
                  return;
                }
                setOnlyFavorites((v) => !v);
              }}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                onlyFavorites
                  ? 'border-rose-500 bg-rose-500/15 text-rose-600 dark:text-rose-300'
                  : 'border-line bg-warung-paper-dim/50 text-warung-ink hover:border-warung-green/40'
              }`}
            >
              <Heart className={`size-3.5 ${onlyFavorites ? 'fill-current' : ''}`} />
              Favorit {favoriteIds.size > 0 ? `(${favoriteIds.size})` : ''}
            </button>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex cursor-pointer items-center gap-1 rounded-xl px-2.5 py-2 text-xs font-medium text-warung-gray hover:text-brand"
              >
                <RotateCcw className="size-3.5" /> Reset
              </button>
            )}
          </div>

          {/* Kanan: Urutkan + Toggle Grid / List */}
          <div className="flex items-center justify-between gap-3 sm:justify-end">
            <span className="text-xs text-warung-gray">
              Menampilkan <strong className="text-warung-ink">{filtered.length}</strong> produk
            </span>

            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1.5 rounded-xl border border-line bg-warung-paper-dim/50 px-2.5 py-1.5">
                <SlidersHorizontal className="size-3.5 text-warung-gray" />
                <select
                  id="sort"
                  aria-label="Urutkan produk"
                  value={sort}
                  onChange={(e) => setSort(e.target.value as SortKey)}
                  className="cursor-pointer bg-transparent text-xs font-semibold text-warung-ink outline-none"
                >
                  {SORT_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value} className="bg-surface text-warung-ink">
                      {o.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* Switch Grid / List */}
              <div className="inline-flex rounded-xl border border-line bg-warung-paper-dim/50 p-1">
                <button
                  type="button"
                  onClick={() => setViewMode('grid')}
                  aria-label="Tampilan grid"
                  title="Tampilan Grid"
                  className={`cursor-pointer rounded-lg p-1.5 transition ${
                    viewMode === 'grid'
                      ? 'bg-warung-green text-white shadow-2xs'
                      : 'text-warung-gray hover:text-warung-ink'
                  }`}
                >
                  <LayoutGrid className="size-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  aria-label="Tampilan daftar"
                  title="Tampilan Daftar Ringkas"
                  className={`cursor-pointer rounded-lg p-1.5 transition ${
                    viewMode === 'list'
                      ? 'bg-warung-green text-white shadow-2xs'
                      : 'text-warung-gray hover:text-warung-ink'
                  }`}
                >
                  <List className="size-4" />
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Hasil Produk */}
        {filtered.length === 0 ? (
          <div className="card mx-auto mt-10 max-w-md px-6 py-14 text-center">
            <PackageSearch className="mx-auto size-11 text-warung-gray/50" />
            <h2 className="mt-3 font-display text-lg font-bold text-warung-ink">Produk Tidak Ditemukan</h2>
            <p className="mt-1 text-sm text-warung-gray">
              Tidak ada produk yang cocok dengan filter atau kata kunci pencarian Anda.
            </p>
            <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-center">
              <button
                type="button"
                onClick={handleOpenRequest}
                className="btn-primary cursor-pointer justify-center"
              >
                <PackagePlus className="size-4" />
                Request {query.trim() ? `"${query.trim().slice(0, 20)}"` : 'Barang'}
              </button>
              {hasActiveFilters && (
                <button type="button" onClick={resetFilters} className="btn-outline cursor-pointer justify-center">
                  Tampilkan Semua
                </button>
              )}
            </div>
          </div>
        ) : (
          <div
            className={
              viewMode === 'grid'
                ? 'mt-7 grid grid-cols-2 gap-4 sm:gap-5 md:grid-cols-3 lg:grid-cols-4'
                : 'mt-7 grid grid-cols-1 gap-3.5 md:grid-cols-2'
            }
          >
            {filtered.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                layout={viewMode}
                onView={setSelectedProduct}
                isFavorite={favoriteIds.has(product.id)}
                onToggleFavorite={() => toggleFavorite(product.id)}
              />
            ))}
          </div>
        )}

        {/* Banner Ajakan Request Barang di Bawah Katalog */}
        <div className="card mt-10 flex flex-col items-start justify-between gap-4 border-dashed border-warung-green/40 bg-warung-green/5 p-5 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-warung-green/15 text-brand">
              <PackagePlus className="size-5" />
            </span>
            <div>
              <h3 className="font-display text-sm font-bold text-warung-ink sm:text-base">
                Barang yang dicari belum ada di warung?
              </h3>
              <p className="mt-0.5 text-xs text-warung-gray sm:text-sm">
                Titip request produk di sini supaya bisa kami pertimbangkan untuk kulakan berikutnya.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleOpenRequest}
            className="btn-primary w-full shrink-0 cursor-pointer justify-center py-2.5! text-xs sm:w-auto sm:text-sm"
          >
            <PackagePlus className="size-4" /> Request Barang
          </button>
        </div>
      </section>

      {/* Modal Detail Produk */}
      <ProductModal product={selectedProduct} onClose={() => setSelectedProduct(null)} />

      {/* Modal Request Barang Baru */}
      <ProductRequestModal
        open={openRequestModal}
        initialName={query.trim()}
        onClose={() => setOpenRequestModal(false)}
      />

      {/* Floating Mini-Cart Bar khusus Desktop (lg+, tidak ada bottom navbar) */}
      {showMiniCart && (
        <div className="pointer-events-none fixed inset-x-0 bottom-5 z-40 hidden px-4 lg:block">
          <div className="pointer-events-auto mx-auto max-w-2xl">
            <MiniCartBar count={count} total={total} />
          </div>
        </div>
      )}
    </div>
  );
}