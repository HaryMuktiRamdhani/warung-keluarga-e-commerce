'use client';

import { useEffect, useRef, useState } from 'react';
import { ImagePlus, Loader2, X } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { compressImage } from '@/lib/image';
import { apiFetch, errorMessage } from '@/lib/api';
import { useToast } from '@/components/providers/ToastProvider';
import type { Product } from '@/lib/types';

const BUCKET = 'product-images';
const ALLOWED = ['image/jpeg', 'image/png', 'image/webp'];
const NEW_CATEGORY_OPTION = '__NEW_CATEGORY__';

interface Props {
  product: Product | null; // null = produk baru
  categories: string[];
  onClose: () => void;
  onSaved: (p: Product) => void;
}

export function ProductFormModal({ product, categories, onClose, onSaved }: Props) {
  const toast = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [saving, setSaving] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(product?.image_url ?? null);

  const initialCategory = product?.category ?? categories[0] ?? 'Kebutuhan Harian';
  const [isCustomCategory, setIsCustomCategory] = useState(
    Boolean(product?.category && !categories.includes(product.category)),
  );

  const [form, setForm] = useState({
    name: product?.name ?? '',
    description: product?.description ?? '',
    price: product ? String(product.price) : '',
    stock: product ? String(product.stock) : '0',
    category: initialCategory,
    unit: product?.unit ?? 'pcs',
    badge: product?.badge ?? '',
    is_new: product?.is_new ?? false,
    is_active: product?.is_active ?? true,
  });

  useEffect(() => {
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = '';
    };
  }, []);

  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  function pickFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    if (!ALLOWED.includes(f.type)) return toast.error('Format gambar harus JPG, PNG, atau WebP');
    if (f.size > 15 * 1024 * 1024) return toast.error('Ukuran gambar terlalu besar (maks 15 MB)');
    setFile(f);
  }

  async function uploadImage(): Promise<string> {
    const supabase = createClient();
    const blob = await compressImage(file!);
    const ext = blob.type === 'image/webp' ? 'webp' : blob.type === 'image/png' ? 'png' : 'jpg';
    const path = `${crypto.randomUUID()}.${ext}`;
    const { error } = await supabase.storage.from(BUCKET).upload(path, blob, { contentType: blob.type, cacheControl: '31536000' });
    if (error) throw new Error(`Upload gambar gagal: ${error.message}`);
    return supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.name.trim()) return toast.error('Nama produk wajib diisi');
    if (form.price === '' || Number(form.price) < 0) return toast.error('Harga tidak valid');
    if (!form.category.trim()) return toast.error('Kategori wajib diisi');

    setSaving(true);
    try {
      let image_url = product?.image_url ?? null;
      if (file) image_url = await uploadImage();

      const payload = {
        name: form.name.trim(),
        description: form.description.trim() || null,
        price: Number(form.price),
        stock: product ? product.stock : 0,
        category: form.category.trim(),
        unit: form.unit.trim() || 'pcs',
        image_url,
        badge: form.badge || null,
        is_new: form.is_new,
        is_active: form.is_active,
      };

      const saved = product
        ? await apiFetch<Product>(`/api/admin/products/${product.id}`, { method: 'PUT', body: JSON.stringify(payload) })
        : await apiFetch<Product>('/api/admin/products', { method: 'POST', body: JSON.stringify(payload) });

      toast.success(product ? 'Produk diperbarui' : 'Produk ditambahkan');
      onSaved(saved);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-4" role="dialog" aria-modal="true">
      <form
        onSubmit={handleSubmit}
        className="flex max-h-[92dvh] w-full max-w-lg flex-col rounded-t-3xl bg-surface shadow-soft-lg sm:rounded-2xl"
      >
        <header className="flex items-center justify-between border-b border-line px-5 py-4">
          <h2 className="text-lg font-bold">{product ? 'Edit Produk' : 'Tambah Produk Baru'}</h2>
          <button type="button" onClick={onClose} aria-label="Tutup" className="cursor-pointer rounded-lg p-1.5 hover:bg-black/5 dark:hover:bg-white/10">
            <X className="size-5" />
          </button>
        </header>

        <div className="space-y-4 overflow-y-auto px-5 py-4">
          <div>
            <span className="label">Foto Produk</span>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="group relative grid aspect-video w-full cursor-pointer place-items-center overflow-hidden rounded-xl border-2 border-dashed border-line-strong bg-warung-paper hover:border-warung-green/50"
            >
              {preview ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={preview} alt="Pratinjau" referrerPolicy="no-referrer" className="size-full object-cover" />
              ) : (
                <span className="flex flex-col items-center gap-1 text-sm text-warung-gray">
                  <ImagePlus className="size-7" /> Pilih gambar (JPG/PNG/WebP)
                </span>
              )}
              {preview && (
                <span className="absolute inset-0 grid place-items-center bg-black/40 text-sm font-medium text-white opacity-0 transition group-hover:opacity-100">
                  Ganti gambar
                </span>
              )}
            </button>
            <input ref={fileRef} type="file" accept={ALLOWED.join(',')} className="hidden" onChange={pickFile} />
            <p className="mt-1 text-xs text-warung-gray">Gambar dikompres otomatis lalu disimpan di Supabase Storage.</p>
          </div>

          <div>
            <label className="label" htmlFor="p-name">
              Nama Produk
            </label>
            <input id="p-name" className="input" value={form.name} onChange={set('name')} required maxLength={120} />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label" htmlFor="p-price">
                Harga (Rp)
              </label>
              <input id="p-price" type="number" inputMode="numeric" min={0} step={1} className="input" value={form.price} onChange={set('price')} required />
            </div>
            <div>
              <label className="label" htmlFor="p-stock">
                Stok Saat Ini
              </label>
              <input
                id="p-stock"
                type="number"
                readOnly
                disabled
                className="input cursor-not-allowed bg-warung-paper-dim/80 opacity-80"
                value={product ? form.stock : '0'}
              />
              <p className="mt-1 text-[11px] text-warung-gray">
                {product
                  ? 'Stok dikelola lewat menu Barang Masuk / Opname.'
                  : 'Stok awal otomatis 0. Isi stok lewat menu Barang Masuk.'}
              </p>
            </div>
            <div>
              <label className="label" htmlFor="p-category">
                Kategori
              </label>
              <select
                id="p-category"
                className="input cursor-pointer"
                value={isCustomCategory ? NEW_CATEGORY_OPTION : form.category}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === NEW_CATEGORY_OPTION) {
                    setIsCustomCategory(true);
                    setForm((f) => ({ ...f, category: '' }));
                  } else {
                    setIsCustomCategory(false);
                    setForm((f) => ({ ...f, category: val }));
                  }
                }}
              >
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
                <option value={NEW_CATEGORY_OPTION}>+ Tambah Kategori Baru...</option>
              </select>

              {isCustomCategory && (
                <input
                  type="text"
                  className="input mt-2"
                  placeholder="Ketik nama kategori baru…"
                  value={form.category}
                  onChange={set('category')}
                  autoFocus
                  required
                  maxLength={60}
                />
              )}
            </div>
            <div>
              <label className="label" htmlFor="p-unit">
                Satuan
              </label>
              <input id="p-unit" className="input" placeholder="bungkus, kg, liter…" value={form.unit} onChange={set('unit')} maxLength={20} />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label" htmlFor="p-badge">
                Label di kartu
              </label>
              <select id="p-badge" className="input cursor-pointer" value={form.badge} onChange={(e) => setForm((f) => ({ ...f, badge: e.target.value }))}>
                <option value="">Tanpa label</option>
                <option value="best-seller">Terlaris</option>
                <option value="promo">Promo</option>
                <option value="baru">Baru</option>
              </select>
            </div>
            <label className="mt-7 flex cursor-pointer items-center gap-2 text-sm">
              <input type="checkbox" checked={form.is_new} onChange={(e) => setForm((f) => ({ ...f, is_new: e.target.checked }))} className="size-4 accent-[#1f5c3f]" />
              Produk baru
            </label>
          </div>

          <div>
            <label className="label" htmlFor="p-desc">
              Deskripsi
            </label>
            <textarea id="p-desc" rows={3} className="input" value={form.description} onChange={set('description')} maxLength={2000} />
          </div>

          <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-line p-3">
            <input
              type="checkbox"
              checked={form.is_active}
              onChange={(e) => setForm((f) => ({ ...f, is_active: e.target.checked }))}
              className="size-4 accent-[#1f5c3f]"
            />
            <span className="text-sm">
              <span className="block font-medium">Tampilkan di toko</span>
              <span className="text-xs text-warung-gray">Nonaktifkan untuk menyembunyikan produk dari customer.</span>
            </span>
          </label>
        </div>

        <footer className="flex justify-end gap-2 border-t border-line px-5 py-4">
          <button type="button" onClick={onClose} className="btn-ghost cursor-pointer" disabled={saving}>
            Batal
          </button>
          <button type="submit" className="btn-primary cursor-pointer" disabled={saving}>
            {saving && <Loader2 className="size-4 animate-spin" />} {product ? 'Simpan Perubahan' : 'Tambah Produk'}
          </button>
        </footer>
      </form>
    </div>
  );
}