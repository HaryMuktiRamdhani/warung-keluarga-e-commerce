'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  ImagePlus,
  Images,
  Loader2,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Star,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { PageHeader } from './PageHeader';
import { useToast } from '@/components/providers/ToastProvider';
import { createClient } from '@/lib/supabase/client';
import { compressImage } from '@/lib/image';
import { apiFetch, errorMessage } from '@/lib/api';

export interface GalleryItem {
  id: string;
  title: string;
  category: string;
  description: string | null;
  image_url: string;
  is_featured: boolean;
  is_active: boolean;
  sort_order: number;
  created_at: string;
}

const BUCKET = 'product-images';
const ALLOWED = ['image/jpeg', 'image/png', 'image/webp'];
const CATEGORIES = ['Warung', 'Produk', 'Rak Barang', 'BBM', 'Area Depan'];

export function AdminGalleryView() {
  const toast = useToast();
  const fileRef = useRef<HTMLInputElement>(null);

  const [items, setItems] = useState<GalleryItem[] | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [query, setQuery] = useState('');

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Warung');
  const [description, setDescription] = useState('');
  const [isFeatured, setIsFeatured] = useState(false);
  const [sortOrder, setSortOrder] = useState('0');
  const [imageUrl, setImageUrl] = useState('');
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const data = await apiFetch<GalleryItem[]>('/api/admin/gallery');
      setItems(data);
    } catch (e) {
      toast.error(errorMessage(e));
      setItems([]);
    }
  }, [toast]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!imageFile) return;
    const obj = URL.createObjectURL(imageFile);
    setImagePreview(obj);
    return () => URL.revokeObjectURL(obj);
  }, [imageFile]);

  function resetForm() {
    setEditingId(null);
    setTitle('');
    setCategory('Warung');
    setDescription('');
    setIsFeatured(false);
    setSortOrder('0');
    setImageUrl('');
    setImageFile(null);
    setImagePreview(null);
  }

  function openCreate() {
    if (showForm && !editingId) {
      setShowForm(false);
      return;
    }
    resetForm();
    setShowForm(true);
  }

  function openEdit(item: GalleryItem) {
    setEditingId(item.id);
    setTitle(item.title);
    setCategory(item.category || 'Warung');
    setDescription(item.description || '');
    setIsFeatured(Boolean(item.is_featured));
    setSortOrder(String(item.sort_order ?? 0));
    setImageUrl(item.image_url);
    setImageFile(null);
    setImagePreview(item.image_url);
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handlePickFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    if (!ALLOWED.includes(f.type)) {
      toast.error('Format foto harus JPG, PNG, atau WebP');
      return;
    }
    if (f.size > 15 * 1024 * 1024) {
      toast.error('Ukuran file maksimal 15 MB');
      return;
    }
    setImageFile(f);
  }

  async function uploadFile(file: File): Promise<string> {
    const supabase = createClient();
    const blob = await compressImage(file);
    const ext = blob.type === 'image/webp' ? 'webp' : blob.type === 'image/png' ? 'png' : 'jpg';
    const path = `gallery/${crypto.randomUUID()}.${ext}`;
    const { error } = await supabase.storage.from(BUCKET).upload(path, blob, {
      contentType: blob.type,
      cacheControl: '31536000',
    });
    if (error) throw new Error(`Gagal upload foto: ${error.message}`);
    return supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!imageFile && !imageUrl) {
      toast.error('Silakan pilih foto dari perangkat terlebih dahulu');
      return;
    }

    setSaving(true);
    try {
      let finalUrl = imageUrl;
      if (imageFile) {
        finalUrl = await uploadFile(imageFile);
      }

      const payload = {
        title: title.trim(),
        category,
        description: description.trim() || null,
        image_url: finalUrl,
        is_featured: isFeatured,
        sort_order: Number(sortOrder || 0),
      };

      if (editingId) {
        await apiFetch(`/api/admin/gallery/${editingId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        toast.success('Foto galeri diperbarui!');
      } else {
        await apiFetch('/api/admin/gallery', {
          method: 'POST',
          body: JSON.stringify({ ...payload, is_active: true }),
        });
        toast.success('Foto baru ditambahkan ke galeri!');
      }

      resetForm();
      setShowForm(false);
      await load();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(item: GalleryItem) {
    try {
      await apiFetch(`/api/admin/gallery/${item.id}`, {
        method: 'PUT',
        body: JSON.stringify({ is_active: !item.is_active }),
      });
      toast.success(item.is_active ? 'Foto disembunyikan dari galeri' : 'Foto ditampilkan di galeri');
      await load();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  }

  async function toggleFeatured(item: GalleryItem) {
    try {
      await apiFetch(`/api/admin/gallery/${item.id}`, {
        method: 'PUT',
        body: JSON.stringify({ is_featured: !item.is_featured }),
      });
      toast.success(!item.is_featured ? 'Ditandai sebagai Foto Unggulan' : 'Status unggulan dilepas');
      await load();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  }

  async function remove(item: GalleryItem) {
    if (!window.confirm(`Hapus permanen foto “${item.title}”?`)) return;
    try {
      await apiFetch(`/api/admin/gallery/${item.id}`, { method: 'DELETE' });
      toast.success('Foto dihapus dari galeri');
      await load();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  }

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (items ?? []).filter((item) => {
      const matchCat = selectedCategory === 'ALL' || item.category.toLowerCase() === selectedCategory.toLowerCase();
      const matchQuery =
        !q ||
        item.title.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        (item.description ?? '').toLowerCase().includes(q);
      return matchCat && matchQuery;
    });
  }, [items, selectedCategory, query]);

  const countByCat = (cat: string) => {
    if (!items) return 0;
    if (cat === 'ALL') return items.length;
    return items.filter((i) => i.category.toLowerCase() === cat.toLowerCase()).length;
  };

  return (
    <>
      <PageHeader
        title="Manajemen Galeri Warung"
        subtitle="Upload, atur kategori, dan tentukan foto suasana warung, produk, rak barang, dan area BBM"
        action={
          <button type="button" onClick={openCreate} className="btn-primary cursor-pointer">
            {showForm && !editingId ? <X className="size-4" /> : <Plus className="size-4" />}
            {showForm && !editingId ? 'Tutup Form' : 'Upload Foto Baru'}
          </button>
        }
      />

      {/* Form Upload / Edit Galeri */}
      {showForm && (
        <form onSubmit={handleSubmit} className="card mb-6 grid gap-5 p-6 lg:grid-cols-12">
          <div className="flex items-center justify-between border-b border-line pb-3.5 lg:col-span-12">
            <div className="flex items-center gap-2">
              <Images className="size-5 text-brand" />
              <h2 className="font-display text-base font-bold">
                {editingId ? `Edit Foto: ${title}` : 'Tambah Foto ke Galeri Warung'}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => {
                resetForm();
                setShowForm(false);
              }}
              className="btn-ghost cursor-pointer py-1! text-xs"
            >
              <X className="size-4" /> Batal
            </button>
          </div>

          {/* Kiri: Upload Foto */}
          <div className="space-y-2 lg:col-span-5">
            <span className="label">Foto Dokumentasi *</span>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="group relative flex aspect-4/3 w-full cursor-pointer items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed border-line-strong bg-warung-paper transition hover:border-warung-green/60"
            >
              {imagePreview ? (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={imagePreview} alt="Preview Galeri" className="size-full object-cover" />
                  <span className="absolute inset-0 flex items-center justify-center bg-black/50 text-xs font-semibold text-white opacity-0 transition group-hover:opacity-100">
                    Klik untuk Ganti Foto
                  </span>
                </>
              ) : (
                <div className="flex flex-col items-center gap-2 px-4 text-center text-xs text-warung-gray">
                  <ImagePlus className="size-8 text-brand" />
                  <span className="font-semibold text-warung-ink">Pilih Foto dari Perangkat</span>
                  <span>JPG, PNG, atau WebP (Otomatis dikompres)</span>
                </div>
              )}
            </button>
            <input ref={fileRef} type="file" accept={ALLOWED.join(',')} className="hidden" onChange={handlePickFile} />
          </div>

          {/* Kanan: Detail Foto */}
          <div className="grid gap-4 sm:grid-cols-2 lg:col-span-7">
            <div className="sm:col-span-2">
              <label className="label">Judul Foto *</label>
              <input
                required
                className="input"
                placeholder="Contoh: Tampak Depan Warung Mamah Zihan"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>

            <div>
              <label className="label">Kategori Galeri *</label>
              <select
                className="input cursor-pointer"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="label">Urutan Tampil (Angka Kecil = Lebih Awal)</label>
              <input
                type="number"
                className="input font-mono"
                value={sortOrder}
                onChange={(e) => setSortOrder(e.target.value)}
              />
            </div>

            <div className="sm:col-span-2">
              <label className="label">Keterangan Singkat (Opsional)</label>
              <textarea
                rows={3}
                className="input resize-none"
                placeholder="Deskripsi suasana atau detail foto yang tampil saat pengunjung membuka foto…"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>

            <div className="sm:col-span-2">
              <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-line bg-warung-paper-dim/60 p-3 text-sm">
                <input
                  type="checkbox"
                  checked={isFeatured}
                  onChange={(e) => setIsFeatured(e.target.checked)}
                  className="size-4 accent-warung-green"
                />
                <div>
                  <p className="font-semibold text-warung-ink">Jadikan Foto Unggulan (Spotlight)</p>
                  <p className="text-xs text-warung-gray">
                    Foto unggulan akan tampil dengan ukuran kartu lebih besar di bagian atas halaman Galeri publik.
                  </p>
                </div>
              </label>
            </div>
          </div>

          <div className="flex justify-end gap-2 border-t border-line pt-4 lg:col-span-12">
            <button type="submit" disabled={saving} className="btn-primary cursor-pointer px-6!">
              {saving && <Loader2 className="size-4 animate-spin" />}
              {editingId ? 'Simpan Perubahan' : 'Simpan ke Galeri'}
            </button>
          </div>
        </form>
      )}

      {/* Search & Filter Kategori */}
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative max-w-sm flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-warung-gray" />
          <input
            className="input pl-10!"
            placeholder="Cari judul atau keterangan foto…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
      </div>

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
          Semua <span className="opacity-75">({countByCat('ALL')})</span>
        </button>

        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setSelectedCategory(cat)}
            className={`shrink-0 cursor-pointer rounded-full border px-3.5 py-1.5 text-xs font-semibold transition sm:text-sm ${
              selectedCategory === cat
                ? 'border-warung-green bg-warung-green text-white shadow-xs'
                : 'border-line bg-surface text-warung-ink hover:border-warung-green/50'
            }`}
          >
            {cat} <span className="opacity-75">({countByCat(cat)})</span>
          </button>
        ))}
      </div>

      {/* Grid Kartu Foto Admin */}
      {items === null ? (
        <div className="grid place-items-center py-24 text-warung-gray">
          <Loader2 className="size-8 animate-spin" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="card px-6 py-16 text-center text-sm text-warung-gray">
          Belum ada foto galeri pada kategori ini. Klik &quot;Upload Foto Baru&quot; untuk menambahkan.
        </div>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filtered.map((item) => (
            <li
              key={item.id}
              className={`card flex flex-col overflow-hidden transition hover:border-warung-green/40 ${
                !item.is_active ? 'opacity-65' : ''
              }`}
            >
              <div className="relative aspect-4/3 w-full overflow-hidden border-b border-line bg-warung-paper-dim">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={item.image_url} alt={item.title} className="size-full object-cover" />

                <div className="absolute left-2.5 top-2.5 flex flex-wrap gap-1.5">
                  <span className="inline-flex items-center gap-1 rounded-lg bg-black/70 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur-xs">
                    <Tag className="size-3 text-warung-yellow" /> {item.category}
                  </span>
                  {item.is_featured && (
                    <span className="inline-flex items-center gap-1 rounded-lg bg-warung-yellow px-2 py-1 text-[10px] font-bold text-warung-green-dark">
                      <Sparkles className="size-3" /> Unggulan
                    </span>
                  )}
                </div>

                {!item.is_active && (
                  <span className="absolute bottom-2.5 right-2.5 rounded-lg bg-rose-600 px-2.5 py-1 text-[10px] font-bold text-white">
                    Disembunyikan
                  </span>
                )}
              </div>

              <div className="flex flex-1 flex-col justify-between p-4">
                <div>
                  <h3 className="line-clamp-1 font-display text-sm font-bold text-warung-ink">{item.title}</h3>
                  {item.description ? (
                    <p className="mt-1 line-clamp-2 text-xs text-warung-gray">{item.description}</p>
                  ) : (
                    <p className="mt-1 text-xs italic text-warung-gray/60">Tanpa keterangan</p>
                  )}
                </div>

                <div className="mt-4 flex items-center justify-between gap-1 border-t border-line pt-3">
                  <button
                    type="button"
                    onClick={() => openEdit(item)}
                    className="btn-outline flex-1 cursor-pointer justify-center px-2.5! py-1.5! text-xs!"
                  >
                    <Pencil className="size-3.5" /> Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleFeatured(item)}
                    className="btn-ghost cursor-pointer px-2.5! py-1.5!"
                    title={item.is_featured ? 'Lepas foto unggulan' : 'Jadikan foto unggulan'}
                  >
                    <Star
                      className={`size-4 ${
                        item.is_featured ? 'fill-amber-400 text-amber-400' : 'text-warung-gray'
                      }`}
                    />
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleActive(item)}
                    className="btn-ghost cursor-pointer px-2.5! py-1.5!"
                    title={item.is_active ? 'Sembunyikan dari publik' : 'Tampilkan ke publik'}
                  >
                    {item.is_active ? (
                      <EyeOff className="size-4 text-warung-gray" />
                    ) : (
                      <CheckCircle2 className="size-4 text-brand" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => remove(item)}
                    className="btn-ghost cursor-pointer px-2.5! py-1.5! text-rose-600 dark:text-rose-400"
                    title="Hapus foto"
                  >
                    <Trash2 className="size-4" />
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}