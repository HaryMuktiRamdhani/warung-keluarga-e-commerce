'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  ImageOff,
  Loader2,
  Package,
  Pencil,
  Plus,
  Search,
  Tag,
  Trash2,
  ZoomIn,
} from 'lucide-react';
import { PageHeader } from './PageHeader';
import { ProductFormModal } from './ProductFormModal';
import { ExportReportModal } from './ExportReportModal';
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
  const [previewImage, setPreviewImage] = useState<{ url: string; name: string } | null>(null);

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
      toast.success(updated.is_active ? 'Produk diaktifkan' : 'Produk dinonaktifkan');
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
        subtitle="Kelola foto, harga, dan kategori barang dagangan warung"
        action={
          <div className="flex flex-wrap items-center gap-2">
            <ExportReportModal
              title="Laporan Katalog & Sisa Stok Produk"
              subtitle={`Kategori: ${selectedCategory === 'ALL' ? 'Semua Kategori' : selectedCategory}`}
              fileName="laporan_produk_warung"
              columns={[
                { header: 'Nama Produk', key: 'name' },
                { header: 'Kategori', key: 'category' },
                { header: 'Satuan', key: 'unit' },
                { header: 'Harga Jual', key: 'price' },
                { header: 'Sisa Stok', key: 'stock' },
                { header: 'Status', key: 'status' },
              ]}
              rows={filtered.map((p) => ({
                name: p.name,
                category: p.category,
                unit: p.unit,
                price: formatRupiah(p.price),
                stock: `${p.stock} ${p.unit}`,
                status: !p.is_active
                  ? 'Nonaktif'
                  : p.stock === 0
                    ? 'Habis'
                    : p.stock < LOW_STOCK_THRESHOLD
                      ? 'Menipis'
                      : 'Aman',
              }))}
            />
            <button type="button" onClick={() => setCreating(true)} className="btn-primary cursor-pointer">
              <Plus className="size-4" /> Tambah Produk
            </button>
          </div>
        }
      />

      {/* Search Bar */}
      <div className="relative mb-4 max-w-md">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-warung-gray" />
        <input
          className="input pl-10!"
          placeholder="Cari nama produk atau kategori…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      {/* Filter Kategori Horizontal */}
      <div className="-mx-4 mb-6 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
        <button
          type="button"
          onClick={() => setSelectedCategory('ALL')}
          className={`shrink-0 cursor-pointer rounded-full border px-3.5 py-1.5 text-xs font-semibold transition sm:text-sm ${
            selectedCategory === 'ALL'
              ? 'border-warung-green bg-warung-green text-white shadow-xs'
              : 'border-line bg-surface text-warung-ink hover:border-warung-green/50'
          }`}
        >
          Semua <span className="opacity-75">({countByCategory('ALL')})</span>
        </button>

        {filterCategories.map((cat) => {
          const active = selectedCategory.toLowerCase() === cat.toLowerCase();
          return (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`shrink-0 cursor-pointer rounded-full border px-3.5 py-1.5 text-xs font-semibold transition sm:text-sm ${
                active
                  ? 'border-warung-green bg-warung-green text-white shadow-xs'
                  : 'border-line bg-surface text-warung-ink hover:border-warung-green/50'
              }`}
            >
              {cat} <span className="opacity-75">({countByCategory(cat)})</span>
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
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((p) => {
            const low = p.stock < LOW_STOCK_THRESHOLD;
            return (
              <li
                key={p.id}
                className={`card flex flex-col overflow-hidden transition hover:border-warung-green/40 ${
                  p.is_active ? '' : 'opacity-70'
                }`}
              >
                {/* Gambar Produk Besar & Jelas */}
                <div className="relative aspect-4/3 w-full overflow-hidden border-b border-line bg-warung-paper-dim">
                  {p.image_url ? (
                    <button
                      type="button"
                      onClick={() => setPreviewImage({ url: p.image_url!, name: p.name })}
                      className="group relative size-full cursor-pointer"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={p.image_url}
                        alt={p.name}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        className="size-full object-cover transition duration-300 group-hover:scale-105"
                      />
                      <span className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 rounded-lg bg-black/70 px-2.5 py-1 text-[11px] font-medium text-white opacity-0 transition group-hover:opacity-100">
                        <ZoomIn className="size-3.5" /> Perbesar
                      </span>
                    </button>
                  ) : (
                    <div className="grid size-full place-items-center text-warung-gray/40">
                      <ImageOff className="size-10" />
                    </div>
                  )}

                  {/* Badge Kategori & Status */}
                  <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
                    <span className="inline-flex items-center gap-1 rounded-lg bg-black/70 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur-xs">
                      <Tag className="size-3 text-warung-yellow" /> {p.category}
                    </span>
                    {!p.is_active && (
                      <span className="rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-bold text-white">
                        Nonaktif
                      </span>
                    )}
                  </div>
                </div>

                {/* Info Produk */}
                <div className="flex flex-1 flex-col p-4">
                  <h3 className="line-clamp-2 font-display text-base font-bold text-warung-ink">{p.name}</h3>
                  {p.description && (
                    <p className="mt-1 line-clamp-2 text-xs text-warung-gray">{p.description}</p>
                  )}

                  <div className="mt-3 flex items-center justify-between gap-2 rounded-xl bg-warung-paper-dim/70 px-3 py-2.5">
                    <div>
                      <p className="text-[11px] text-warung-gray">Harga Jual</p>
                      <p className="font-mono text-base font-bold text-brand">
                        {formatRupiah(p.price)}
                        <span className="font-sans text-xs font-normal text-warung-gray"> / {p.unit}</span>
                      </p>
                    </div>

                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold ${
                        p.stock === 0
                          ? 'bg-rose-500/15 text-rose-600 dark:text-rose-300'
                          : low
                            ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                            : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      }`}
                    >
                      <Package className="size-3.5" />
                      {p.stock === 0 ? 'Habis' : `Stok ${p.stock}`}
                    </span>
                  </div>

                  {/* Aksi CRUD */}
                  <div className="mt-4 flex items-center gap-1.5 border-t border-line pt-3">
                    <button
                      type="button"
                      onClick={() => setEditing(p)}
                      className="btn-outline flex-1 cursor-pointer justify-center px-3! py-2! text-xs!"
                      disabled={busyId === p.id}
                    >
                      <Pencil className="size-3.5" /> Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleActive(p)}
                      className="btn-ghost cursor-pointer px-3! py-2! text-xs!"
                      disabled={busyId === p.id}
                      title={p.is_active ? 'Nonaktifkan produk' : 'Aktifkan produk'}
                    >
                      {p.is_active ? <EyeOff className="size-4" /> : <CheckCircle2 className="size-4 text-brand" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => remove(p)}
                      className="btn-ghost cursor-pointer px-3! py-2! text-xs! text-rose-600 dark:text-rose-400"
                      disabled={busyId === p.id}
                      title="Hapus produk"
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {/* Modal Form Produk */}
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

      {/* Lightbox Perbesar Gambar Produk */}
      {previewImage && (
        <div
          onClick={() => setPreviewImage(null)}
          className="fixed inset-0 z-50 flex cursor-pointer items-center justify-center bg-black/80 p-4 backdrop-blur-xs"
        >
          <div onClick={(e) => e.stopPropagation()} className="max-w-xl cursor-default overflow-hidden rounded-2xl bg-surface p-3 shadow-2xl">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={previewImage.url} alt={previewImage.name} className="max-h-[75vh] w-full rounded-xl object-contain" />
            <div className="mt-3 flex items-center justify-between px-1">
              <p className="font-display text-sm font-bold text-warung-ink">{previewImage.name}</p>
              <button
                type="button"
                onClick={() => setPreviewImage(null)}
                className="cursor-pointer rounded-lg bg-warung-paper-dim px-3 py-1.5 text-xs font-semibold text-warung-ink"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}