'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  EyeOff,
  ImagePlus,
  Loader2,
  Pencil,
  Percent,
  Plus,
  ShoppingBag,
  Tag,
  Ticket,
  Trash2,
  X,
} from 'lucide-react';
import { PageHeader } from './PageHeader';
import { useToast } from '@/components/providers/ToastProvider';
import { createClient } from '@/lib/supabase/client';
import { compressImage } from '@/lib/image';
import { apiFetch, errorMessage } from '@/lib/api';
import { formatDate, formatRupiah } from '@/lib/format';
import type { PromoCoupon } from '@/lib/types';

const BUCKET = 'product-images';
const ALLOWED = ['image/jpeg', 'image/png', 'image/webp'];

function toDateTimeLocal(iso?: string | null) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function AdminPromosView() {
  const toast = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [promos, setPromos] = useState<PromoCoupon[] | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [code, setCode] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);

  const [promoType, setPromoType] = useState<'harian' | 'mingguan' | 'bulanan'>('harian');
  const [discountType, setDiscountType] = useState<'fixed' | 'percent'>('fixed');
  const [discountValue, setDiscountValue] = useState('5000');
  const [maxDiscount, setMaxDiscount] = useState('');
  const [minPurchase, setMinPurchase] = useState('30000');
  const [usageLimit, setUsageLimit] = useState('');
  const [expiresAt, setExpiresAt] = useState('');

  const load = useCallback(async () => {
    try {
      const data = await apiFetch<PromoCoupon[]>('/api/admin/promos');
      setPromos(data);
    } catch (e) {
      toast.error(errorMessage(e));
      setPromos([]);
    }
  }, [toast]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!imageFile) return;
    const objectUrl = URL.createObjectURL(imageFile);
    setImagePreview(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [imageFile]);

  function resetForm() {
    setEditingId(null);
    setCode('');
    setTitle('');
    setDescription('');
    setImageUrl('');
    setImageFile(null);
    setImagePreview(null);
    setPromoType('harian');
    setDiscountType('fixed');
    setDiscountValue('5000');
    setMaxDiscount('');
    setMinPurchase('30000');
    setUsageLimit('');
    setExpiresAt('');
  }

  function openCreateForm() {
    if (showForm && !editingId) {
      setShowForm(false);
      return;
    }
    resetForm();
    setShowForm(true);
  }

  function openEditForm(p: PromoCoupon) {
    setEditingId(p.id);
    setCode(p.code);
    setTitle(p.title);
    setDescription(p.description || '');
    setImageUrl(p.image_url || '');
    setImageFile(null);
    setImagePreview(p.image_url || null);
    setPromoType(p.promo_type || 'harian');
    setDiscountType(p.discount_type || 'fixed');
    setDiscountValue(String(p.discount_value ?? 0));
    setMaxDiscount(p.max_discount ? String(p.max_discount) : '');
    setMinPurchase(String(p.min_purchase ?? 0));
    setUsageLimit(p.usage_limit ? String(p.usage_limit) : '');
    setExpiresAt(toDateTimeLocal(p.expires_at));
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handlePickFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    if (!ALLOWED.includes(f.type)) {
      toast.error('Format gambar harus JPG, PNG, atau WebP');
      return;
    }
    if (f.size > 15 * 1024 * 1024) {
      toast.error('Ukuran file maksimal 15 MB');
      return;
    }
    setImageFile(f);
  }

  async function uploadBannerFile(file: File): Promise<string> {
    const supabase = createClient();
    const blob = await compressImage(file);
    const ext = blob.type === 'image/webp' ? 'webp' : blob.type === 'image/png' ? 'png' : 'jpg';
    const path = `promos/${crypto.randomUUID()}.${ext}`;
    const { error } = await supabase.storage.from(BUCKET).upload(path, blob, {
      contentType: blob.type,
      cacheControl: '31536000',
    });
    if (error) throw new Error(`Gagal upload banner: ${error.message}`);
    return supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      let finalImageUrl: string | null = imageUrl.trim() || null;
      if (imageFile) {
        finalImageUrl = await uploadBannerFile(imageFile);
      }

      const payload = {
        code: code.trim().toUpperCase(),
        title: title.trim(),
        description: description.trim() || null,
        image_url: finalImageUrl,
        promo_type: promoType,
        discount_type: discountType,
        discount_value: Number(discountValue || 0),
        max_discount: discountType === 'percent' && maxDiscount ? Number(maxDiscount) : null,
        min_purchase: Number(minPurchase || 0),
        usage_limit: usageLimit ? Number(usageLimit) : null,
        expires_at: expiresAt ? new Date(expiresAt).toISOString() : null,
      };

      if (editingId) {
        await apiFetch(`/api/admin/promos/${editingId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        toast.success('Promo berhasil diperbarui!');
      } else {
        await apiFetch('/api/admin/promos', {
          method: 'POST',
          body: JSON.stringify({ ...payload, is_active: true }),
        });
        toast.success('Promo baru berhasil dibuat!');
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

  async function toggleActive(p: PromoCoupon) {
    try {
      await apiFetch(`/api/admin/promos/${p.id}`, {
        method: 'PUT',
        body: JSON.stringify({ is_active: !p.is_active }),
      });
      toast.success(p.is_active ? 'Promo dinonaktifkan' : 'Promo diaktifkan');
      await load();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  }

  async function deletePromo(p: PromoCoupon) {
    if (!window.confirm(`Hapus permanen promo ${p.code}?`)) return;
    try {
      await apiFetch(`/api/admin/promos/${p.id}`, { method: 'DELETE' });
      toast.success('Promo dihapus');
      await load();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  }

  return (
    <>
      <PageHeader
        title="Promo & Kupon Diskon"
        subtitle="Kelola banner promo berlangsung dan kode voucher belanja pelanggan"
        action={
          <button type="button" onClick={openCreateForm} className="btn-primary cursor-pointer py-2!">
            {showForm && !editingId ? <X className="size-4" /> : <Plus className="size-4" />}
            {showForm && !editingId ? 'Tutup Form' : 'Buat Promo Baru'}
          </button>
        }
      />

      {/* Form Tambah / Edit Promo */}
      {showForm && (
        <form onSubmit={handleSubmit} className="card mb-6 grid gap-5 p-6 lg:grid-cols-12">
          <div className="flex items-center justify-between border-b border-line pb-3.5 lg:col-span-12">
            <div className="flex items-center gap-2">
              <Ticket className="size-5 text-brand" />
              <h2 className="font-display text-base font-bold">
                {editingId ? `Edit Promo: ${code}` : 'Tambah Promo / Kupon Baru'}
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

          {/* Kiri: Upload Gambar Banner dari Perangkat */}
          <div className="space-y-2 lg:col-span-4">
            <span className="label">Gambar Banner Promo (Opsional)</span>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="group relative flex aspect-16/10 w-full cursor-pointer items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed border-line-strong bg-warung-paper transition hover:border-warung-green/60"
            >
              {imagePreview ? (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={imagePreview} alt="Preview Banner" className="size-full object-cover" />
                  <span className="absolute inset-0 flex items-center justify-center bg-black/45 text-xs font-semibold text-white opacity-0 transition group-hover:opacity-100">
                    Ganti Gambar dari Perangkat
                  </span>
                </>
              ) : (
                <div className="flex flex-col items-center gap-1.5 px-4 text-center text-xs text-warung-gray">
                  <ImagePlus className="size-7 text-brand" />
                  <span className="font-semibold text-warung-ink">Pilih Gambar dari Perangkat</span>
                  <span>Format JPG, PNG, atau WebP</span>
                </div>
              )}
            </button>
            <input ref={fileRef} type="file" accept={ALLOWED.join(',')} className="hidden" onChange={handlePickFile} />
            {imagePreview && (
              <button
                type="button"
                onClick={() => {
                  setImageFile(null);
                  setImageUrl('');
                  setImagePreview(null);
                }}
                className="cursor-pointer text-xs font-medium text-rose-500 hover:underline"
              >
                Hapus gambar banner
              </button>
            )}
          </div>

          {/* Kanan: Detail Form */}
          <div className="grid gap-4 sm:grid-cols-2 lg:col-span-8">
            <div>
              <label className="label">Kode Promo / Kupon *</label>
              <input
                required
                className="input font-mono uppercase"
                placeholder="Contoh: HEMAT10"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
              />
            </div>
            <div>
              <label className="label">Judul Promo *</label>
              <input
                required
                className="input"
                placeholder="Contoh: Promo Akhir Pekan"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>
            <div>
              <label className="label">Jenis Potongan *</label>
              <select
                className="input cursor-pointer"
                value={discountType}
                onChange={(e) => setDiscountType(e.target.value as 'fixed' | 'percent')}
              >
                <option value="fixed">Nominal Tetap (Rupiah)</option>
                <option value="percent">Persentase (%)</option>
              </select>
            </div>
            <div>
              <label className="label">
                {discountType === 'fixed' ? 'Nominal Potongan (Rp)' : 'Persentase Diskon (%)'}
              </label>
              <input
                type="number"
                required
                min={0}
                max={discountType === 'percent' ? 100 : undefined}
                className="input font-mono"
                value={discountValue}
                onChange={(e) => setDiscountValue(e.target.value)}
              />
            </div>
            {discountType === 'percent' && (
              <div>
                <label className="label">Maksimal Potongan (Rp)</label>
                <input
                  type="number"
                  min={1}
                  className="input font-mono"
                  placeholder="Contoh: 15000"
                  value={maxDiscount}
                  onChange={(e) => setMaxDiscount(e.target.value)}
                />
              </div>
            )}
            <div>
              <label className="label">Minimal Belanja (Rp)</label>
              <input
                type="number"
                min={0}
                className="input font-mono"
                value={minPurchase}
                onChange={(e) => setMinPurchase(e.target.value)}
              />
            </div>
            <div>
              <label className="label">Kategori Tampilan</label>
              <select
                className="input cursor-pointer"
                value={promoType}
                onChange={(e) => setPromoType(e.target.value as 'harian' | 'mingguan' | 'bulanan')}
              >
                <option value="harian">Promo Hari Ini</option>
                <option value="mingguan">Promo Mingguan</option>
                <option value="bulanan">Promo Bulanan</option>
              </select>
            </div>
            <div>
              <label className="label">Kuota Pemakaian (Opsional)</label>
              <input
                type="number"
                min={1}
                className="input font-mono"
                placeholder="Kosong = Tanpa batas"
                value={usageLimit}
                onChange={(e) => setUsageLimit(e.target.value)}
              />
            </div>
            <div>
              <label className="label">Berlaku Sampai (Opsional)</label>
              <input
                type="datetime-local"
                className="input"
                value={expiresAt}
                onChange={(e) => setExpiresAt(e.target.value)}
              />
            </div>
            <div className="sm:col-span-2">
              <label className="label">Deskripsi / Syarat & Ketentuan</label>
              <input
                className="input"
                placeholder="Keterangan singkat yang dilihat pelanggan…"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 border-t border-line pt-4 lg:col-span-12">
            <button type="submit" disabled={saving} className="btn-primary cursor-pointer px-6!">
              {saving && <Loader2 className="size-4 animate-spin" />}
              {editingId ? 'Simpan Perubahan' : 'Terbitkan Promo'}
            </button>
          </div>
        </form>
      )}

      {/* Daftar Kartu Promo (Thumbnail proporsional di samping agar tidak kebesaran) */}
      {promos === null ? (
        <div className="grid place-items-center py-20 text-warung-gray">
          <Loader2 className="size-8 animate-spin" />
        </div>
      ) : promos.length === 0 ? (
        <div className="card p-12 text-center text-sm text-warung-gray">
          Belum ada promo. Klik &quot;Buat Promo Baru&quot; untuk menambahkan.
        </div>
      ) : (
        <div className="grid gap-4 xl:grid-cols-2">
          {promos.map((p) => (
            <div
              key={p.id}
              className={`card flex flex-col justify-between gap-4 p-4 sm:p-5 ${!p.is_active ? 'opacity-65' : ''}`}
            >
              <div className="flex flex-col gap-4 sm:flex-row">
                {/* Thumbnail Banner Proporsional & Jelas */}
                <div className="h-32 w-full shrink-0 overflow-hidden rounded-xl border border-line bg-warung-paper-dim sm:h-28 sm:w-40">
                  {p.image_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={p.image_url} alt={p.title} className="size-full object-cover" />
                  ) : (
                    <div className="flex size-full flex-col items-center justify-center gap-1 bg-warung-green/8 text-brand">
                      <Ticket className="size-7" />
                      <span className="font-mono text-[10px] font-bold uppercase">Voucher</span>
                    </div>
                  )}
                </div>

                {/* Info Utama Promo */}
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-lg bg-warung-yellow/25 px-2.5 py-1 font-mono text-xs font-bold text-warung-ink">
                      <Tag className="size-3.5 text-brand" /> {p.code}
                    </span>
                    <span className="rounded-full bg-warung-paper-dim px-2.5 py-0.5 text-[11px] font-semibold capitalize text-warung-gray">
                      {p.promo_type}
                    </span>
                  </div>

                  <h3 className="mt-2 truncate font-display text-base font-bold text-warung-ink">{p.title}</h3>
                  {p.description && <p className="mt-0.5 line-clamp-2 text-xs text-warung-gray">{p.description}</p>}

                  <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                    {p.discount_value > 0 && (
                      <span className="inline-flex items-center gap-1 font-bold text-brand">
                        <Percent className="size-3.5" />
                        {p.discount_type === 'fixed'
                          ? formatRupiah(p.discount_value)
                          : `${p.discount_value}%${p.max_discount ? ` (maks. ${formatRupiah(p.max_discount)})` : ''}`}
                      </span>
                    )}
                    {p.min_purchase > 0 && (
                      <span className="inline-flex items-center gap-1 text-warung-gray">
                        <ShoppingBag className="size-3" /> Min. {formatRupiah(p.min_purchase)}
                      </span>
                    )}
                    <span className="text-warung-gray">
                      Terpakai: <strong className="text-warung-ink">{p.used_count}</strong>
                      {p.usage_limit ? `/${p.usage_limit}` : ''}
                    </span>
                  </div>

                  {p.expires_at && (
                    <p className="mt-1 inline-flex items-center gap-1 text-[11px] text-warung-gray">
                      <Calendar className="size-3" /> Berlaku s/d {formatDate(p.expires_at)}
                    </p>
                  )}
                </div>
              </div>

              {/* Aksi CRUD */}
              <div className="flex items-center justify-between gap-2 border-t border-line pt-3">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openEditForm(p)}
                    className="btn-outline cursor-pointer py-1.5! text-xs!"
                  >
                    <Pencil className="size-3.5" /> Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleActive(p)}
                    className="btn-ghost cursor-pointer py-1.5! text-xs!"
                  >
                    {p.is_active ? (
                      <>
                        <EyeOff className="size-3.5" /> Nonaktifkan
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="size-3.5 text-brand" /> Aktifkan
                      </>
                    )}
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => deletePromo(p)}
                  className="btn-ghost cursor-pointer py-1.5! text-xs! text-rose-600 dark:text-rose-400"
                >
                  <Trash2 className="size-3.5" /> Hapus
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}