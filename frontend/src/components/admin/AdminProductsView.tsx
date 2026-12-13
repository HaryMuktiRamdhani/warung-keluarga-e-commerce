'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  Eye,
  EyeOff,
  ImageOff,
  Loader2,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { PageHeader } from './PageHeader';
import { ProductFormModal } from './ProductFormModal';
import { useToast } from '@/components/providers/ToastProvider';
import { apiFetch, errorMessage } from '@/lib/api';
import { formatRupiah } from '@/lib/format';
import { LOW_STOCK_THRESHOLD } from '@/lib/constants';
import type { Product } from '@/lib/types';

const DEFAULT_CATEGORIES = [
  'Makanan',
  'Minuman',
  'Sembako',
  'Kebutuhan Harian',
  'Lauk Pauk',
];

const isBbmProduct = (p: Product) =>
  p.category.toLowerCase().includes('bbm') ||
  p.name.toLowerCase().includes('pertalite') ||
  p.name.toLowerCase().includes('pertamax');

export function AdminProductsView() {
  const toast = useToast();
  const [products, setProducts] = useState<Product[] | null>(null);
  const [query, setQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [editing, setEditing] = useState<Product | null>(null);
  const [creating, setCreating] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<Product[]>('/api/admin/products')
      .then((all) => setProducts(all.filter((p) => !isBbmProduct(p))))
      .catch((e) => {
        toast.error(errorMessage(e));
        setProducts([]);
      });
  }, [toast]);

  const categories = useMemo(
    () =>
      Array.from(
        new Set([
          ...DEFAULT_CATEGORIES,
          ...(products ?? []).map((p) => p.category.trim()).filter(Boolean),
        ]),
      ).sort(),
    [products],
  );

  const filterCategories = useMemo(
    () =>
      Array.from(
        new Set([
          ...(products ?? []).map((p) => p.category.trim()).filter(Boolean),
          ...DEFAULT_CATEGORIES,
        ]),
      ).sort(),
    [products],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (products ?? []).filter((p) => {
      const matchCategory =
        selectedCategory === 'ALL' ||
        p.category.trim().toLowerCase() === selectedCategory.toLowerCase();
      const matchQuery =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q);
      return matchCategory && matchQuery;
    });
  }, [products, query, selectedCategory]);

  const countByCategory = (cat: string) => {
    if (!products) return 0;
    if (cat === 'ALL') return products.length;
    return products.filter(
      (p) => p.category.trim().toLowerCase() === cat.toLowerCase(),
    ).length;
  };

  function upsert(p: Product) {
    if (isBbmProduct(p)) return;
    setProducts((prev) => {
      const list = prev ?? [];
      return list.some((x) => x.id === p.id)
        ? list.map((x) => (x.id === p.id ? p : x))
        : [p, ...list];
    });
    setEditing(null);
    setCreating(false);
  }

  async function toggleActive(p: Product) {
    setBusyId(p.id);
    try {
      const updated = await apiFetch<Product>(`/api/admin/products/${p.id}`, {
        method: 'PUT',
        body: JSON.stringify({ is_active: !p.is_active }),
      });
      upsert(updated);
      toast.success(
        updated.is_active ? 'Produk diaktifkan' : 'Produk dinonaktifkan',
      );
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusyId(null);
    }
  }

  async function remove(p: Product) {
    if (
      !window.confirm(
        `Hapus permanen “${p.name}”? Riwayat pesanan lama tetap tersimpan. Tindakan ini tidak bisa dibatalkan.`,
      )
    )
      return;
    setBusyId(p.id);
    try {
      await apiFetch(`/api/admin/products/${p.id}`, { method: 'DELETE' });
      setProducts((prev) => prev?.filter((x) => x.id !== p.id) ?? prev);
      toast.success('Produk dihapus');
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <>
      <PageHeader
        title="Manajemen Produk Warung"
        subtitle="Kelola barang kelontong, sembako, makanan, dan kebutuhan harian"
        action={
          <button onClick={() => setCreating(true)} className="btn-primary">
            <Plus className="size-4" /> Tambah Produk
          </button>
        }
      />

      {/* Search Bar */}
      <div className="relative mb-3 max-w-md">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-warung-gray" />
        <input
          className="input pl-10!"
          placeholder="Cari produk atau kategori…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      {/* Filter Kategori Horizontal */}
      <div className="-mx-4 mb-5 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
        <button
          type="button"
          onClick={() => setSelectedCategory('ALL')}
          className={`shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition sm:text-sm ${
            selectedCategory === 'ALL'
              ? 'border-warung-green bg-warung-green text-white'
              : 'border-line bg-surface text-warung-ink hover:border-warung-green/50'
          }`}
        >
          Semua <span className="opacity-75">({countByCategory('ALL')})</span>
        </button>

        {filterCategories.map((cat) => {
          const active =
            selectedCategory.toLowerCase() === cat.toLowerCase();
          return (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition sm:text-sm ${
                active
                  ? 'border-warung-green bg-warung-green text-white'
                  : 'border-line bg-surface text-warung-ink hover:border-warung-green/50'
              }`}
            >
              {cat}{' '}
              <span className="opacity-75">({countByCategory(cat)})</span>
            </button>
          );
        })}
      </div>

      {products === null ? (
        <div className="grid place-items-center py-24 text-warung-gray">
          <Loader2 className="size-8 animate-spin" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="card px-6 py-16 text-center text-sm text-warung-gray">
          Produk tidak ditemukan pada kategori ini.
        </div>
      ) : (
        <ul className="grid gap-3 lg:grid-cols-2">
          {filtered.map((p) => {
            const low = p.stock < LOW_STOCK_THRESHOLD;
            return (
              <li
                key={p.id}
                className={`card flex gap-3 p-3 sm:p-4 ${p.is_active ? '' : 'opacity-70'}`}
              >
                <div className="size-20 shrink-0 overflow-hidden rounded-xl bg-warung-paper-dim sm:size-24">
                  {p.image_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={p.image_url}
                      alt={p.name}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      className="size-full object-cover"
                    />
                  ) : (
                    <div className="grid size-full place-items-center text-warung-gray/50">
                      <ImageOff className="size-6" />
                    </div>
                  )}
                </div>
                <div className="flex min-w-0 flex-1 flex-col">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="line-clamp-2 text-sm font-semibold sm:text-base">
                      {p.name}
                    </h3>
                    {!p.is_active && (
                      <span className="shrink-0 rounded-full bg-gray-200 dark:bg-white/15 px-2 py-0.5 text-xs font-medium text-gray-600 dark:text-gray-300">
                        Nonaktif
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-warung-gray">{p.category}</p>
                  <p className="mt-1 text-sm">
                    <span className="font-display font-bold text-brand">
                      {formatRupiah(p.price)}
                    </span>
                    <span className="text-warung-gray"> / {p.unit}</span>
                    <span
                      className={`ml-2 rounded-full px-2 py-0.5 text-xs font-semibold ${low ? 'bg-rose-100 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300' : 'bg-emerald-100 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-300'}`}
                    >
                      Stok {p.stock}
                    </span>
                  </p>
                  <div className="mt-auto flex flex-wrap gap-1 pt-2">
                    <button
                      onClick={() => setEditing(p)}
                      className="btn-outline px-3! py-1.5! text-xs!"
                      disabled={busyId === p.id}
                    >
                      <Pencil className="size-3.5" /> Edit
                    </button>
                    <button
                      onClick={() => toggleActive(p)}
                      className="btn-ghost px-3! py-1.5! text-xs!"
                      disabled={busyId === p.id}
                    >
                      {p.is_active ? (
                        <EyeOff className="size-3.5" />
                      ) : (
                        <Eye className="size-3.5" />
                      )}
                      {p.is_active ? 'Nonaktifkan' : 'Aktifkan'}
                    </button>
                    <button
                      onClick={() => remove(p)}
                      className="btn-ghost px-3! py-1.5! text-xs! text-rose-600 dark:text-rose-400"
                      disabled={busyId === p.id}
                    >
                      <Trash2 className="size-3.5" /> Hapus
                    </button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {(creating || editing) && (
        <ProductFormModal
          key={editing?.id ?? 'new'}
          product={editing}
          categories={categories}
          onClose={() => {
            setEditing(null);
            setCreating(false);
          }}
          onSaved={upsert}
        />
      )}
    </>
  );
}