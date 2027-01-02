'use client';

import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import {
  AlertCircle,
  Eye,
  EyeOff,
  ImagePlus,
  Loader2,
  Lock,
  RotateCcw,
  Save,
  Sparkles,
  Upload,
  X,
  ZoomIn,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { compressImage } from '@/lib/image';
import { apiFetch, errorMessage } from '@/lib/api';
import { formatRupiah } from '@/lib/format';
import { useToast } from '@/components/providers/ToastProvider';
import type { Product } from '@/lib/types';

const BUCKET = 'product-images';
const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
const MAX_IMAGE_BYTES = 15 * 1024 * 1024;
const NEW_CATEGORY_OPTION = '__NEW_CATEGORY__';
const DEFAULT_CATEGORY = 'Kebutuhan Harian';

const EASE_OUT = [0.22, 1, 0.36, 1] as const;
const SPRING_PILL = { type: 'spring' as const, stiffness: 460, damping: 36 };

const BADGE_OPTIONS = [
  { value: '', label: 'Tanpa' },
  { value: 'best-seller', label: 'Terlaris' },
  { value: 'promo', label: 'Promo' },
  { value: 'baru', label: 'Baru' },
] as const;

const UNIT_SUGGESTIONS = [
  'pcs',
  'bungkus',
  'kg',
  'gram',
  'liter',
  'botol',
  'sachet',
  'pack',
  'renteng',
  'box',
  'galon',
  'tabung',
  'dus',
  'ikat',
] as const;

const INPUT_BASE =
  'w-full rounded-2xl border border-black/[0.08] bg-[#F7F8FA] px-3 py-2 text-sm text-[#141A21] placeholder:text-slate-400 outline-none transition focus:border-[#B8890D] focus:bg-white focus:ring-2 focus:ring-[#F5C242]/25 dark:border-white/[0.08] dark:bg-[#171F28] dark:text-white dark:placeholder:text-slate-500 dark:focus:border-[#F5C242] dark:focus:bg-[#1E2732]';

const LABEL_BASE = 'mb-1 block text-[11px] font-semibold tracking-wide text-slate-600 dark:text-slate-300';

type SaveStage = 'idle' | 'compressing' | 'uploading' | 'saving';
type FieldErrors = Partial<Record<'name' | 'price' | 'category', string>>;

interface Props {
  product: Product | null;
  categories: string[];
  onClose: () => void;
  onSaved: (p: Product) => void;
}

interface ToggleCardProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  title: string;
  hint: string;
  icon: React.ReactNode;
  disabled?: boolean;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function generateUploadId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function ToggleCard({ checked, onChange, title, hint, icon, disabled }: ToggleCardProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`flex w-full cursor-pointer items-center justify-between gap-2.5 rounded-2xl border px-3 py-2.5 text-left transition disabled:cursor-not-allowed disabled:opacity-60 ${
        checked
          ? 'border-[#F5C242]/50 bg-[#F5C242]/[0.08] dark:border-[#F5C242]/35 dark:bg-[#F5C242]/[0.08]'
          : 'border-black/[0.07] bg-[#F7F8FA] hover:bg-black/[0.02] dark:border-white/[0.08] dark:bg-[#171F28] dark:hover:bg-[#1E2732]'
      }`}
    >
      <div className="flex min-w-0 items-center gap-2.5">
        <span
          className={`flex size-8 shrink-0 items-center justify-center rounded-xl transition ${
            checked
              ? 'bg-[#F5C242] text-[#141A21]'
              : 'bg-white text-slate-500 dark:bg-[#1E2732] dark:text-slate-400'
          }`}
        >
          {icon}
        </span>
        <div className="min-w-0">
          <p className="truncate text-xs font-bold text-[#141A21] dark:text-white">{title}</p>
          <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">{hint}</p>
        </div>
      </div>

      <span
        className={`relative flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors ${
          checked ? 'bg-[#F5C242]' : 'bg-slate-300 dark:bg-slate-600'
        }`}
      >
        <motion.span
          layout
          transition={SPRING_PILL}
          className={`size-4 rounded-full bg-white shadow-xs ${checked ? 'ml-auto' : 'mr-auto'}`}
        />
      </span>
    </button>
  );
}

interface ImageLightboxProps {
  src: string;
  alt: string;
  onClose: () => void;
}

function ImageLightbox({ src, alt, onClose }: ImageLightboxProps) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.18 }}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Pratinjau foto produk"
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 p-4 backdrop-blur-xs"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.94, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 6 }}
        transition={{ duration: 0.22, ease: EASE_OUT }}
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-sm rounded-3xl border border-black/[0.08] bg-white p-3.5 shadow-2xl dark:border-white/[0.1] dark:bg-[#141B22]"
      >
        <div className="mb-2.5 flex items-center justify-between gap-2 px-1">
          <span className="truncate font-display text-xs font-bold text-[#141A21] dark:text-white">{alt}</span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup pratinjau"
            className="flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-full border border-black/[0.08] text-slate-600 transition hover:bg-slate-100 dark:border-white/[0.08] dark:text-slate-300 dark:hover:bg-[#1E2732]"
          >
            <X className="size-3.5" />
          </button>
        </div>
        <div className="flex aspect-square w-full items-center justify-center overflow-hidden rounded-2xl border border-black/[0.06] bg-[#F7F8FA] p-3 dark:border-white/[0.08] dark:bg-[#171F28]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={src} alt={alt} referrerPolicy="no-referrer" decoding="async" className="size-full object-contain" />
        </div>
      </motion.div>
    </motion.div>
  );
}

export function ProductFormModal({ product, categories, onClose, onSaved }: Props) {
  const toast = useToast();
  const formRef = useRef<HTMLFormElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const mountedRef = useRef(true);

  const titleId = useId();
  const nameId = useId();
  const priceId = useId();
  const stockId = useId();
  const categoryId = useId();
  const customCategoryId = useId();
  const unitId = useId();
  const unitListId = useId();
  const descId = useId();
  const badgeLayoutId = useId();

  const categoryOptions = useMemo(
    () => Array.from(new Set(categories.map((c) => c.trim()).filter(Boolean))),
    [categories],
  );

  const initialCategory = (product?.category?.trim() || categoryOptions[0] || DEFAULT_CATEGORY);

  const initialSnapshot = useMemo(
    () => ({
      name: product?.name ?? '',
      description: product?.description ?? '',
      price: product ? String(product.price) : '',
      category: initialCategory,
      unit: product?.unit ?? 'pcs',
      badge: product?.badge ?? '',
      is_new: product?.is_new ?? false,
      is_active: product?.is_active ?? true,
    }),
    [product, initialCategory],
  );

  const [form, setForm] = useState(initialSnapshot);
  const [isCustomCategory, setIsCustomCategory] = useState(
    () => Boolean(product?.category?.trim() && !categoryOptions.includes(product.category.trim())) || categoryOptions.length === 0,
  );
  const [file, setFile] = useState<File | null>(null);
  const [filePreviewUrl, setFilePreviewUrl] = useState<string | null>(null);
  const [removeExistingImage, setRemoveExistingImage] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [zoomOpen, setZoomOpen] = useState(false);
  const [saveStage, setSaveStage] = useState<SaveStage>('idle');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [confirmClose, setConfirmClose] = useState(false);

  const saving = saveStage !== 'idle';
  const existingImageUrl = product?.image_url ?? null;
  const activePreview = filePreviewUrl ?? (removeExistingImage ? null : existingImageUrl);

  const isDirty = useMemo(() => {
    if (file !== null) return true;
    if (removeExistingImage && Boolean(existingImageUrl)) return true;
    return (
      form.name.trim() !== initialSnapshot.name.trim() ||
      form.description.trim() !== initialSnapshot.description.trim() ||
      form.price !== initialSnapshot.price ||
      form.category.trim() !== initialSnapshot.category.trim() ||
      form.unit.trim() !== initialSnapshot.unit.trim() ||
      form.badge !== initialSnapshot.badge ||
      form.is_new !== initialSnapshot.is_new ||
      form.is_active !== initialSnapshot.is_active
    );
  }, [form, initialSnapshot, file, removeExistingImage, existingImageUrl]);

  const parsedPrice = form.price.trim() === '' ? null : Number(form.price);
  const pricePreview =
    parsedPrice !== null && Number.isFinite(parsedPrice) && parsedPrice >= 0 ? formatRupiah(parsedPrice) : null;

  useEffect(() => {
    mountedRef.current = true;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      mountedRef.current = false;
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  useEffect(() => {
    if (!file) {
      setFilePreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setFilePreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const handleRequestClose = useCallback(() => {
    if (saving) return;
    if (isDirty) {
      setConfirmClose(true);
      return;
    }
    onClose();
  }, [saving, isDirty, onClose]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (zoomOpen) {
          setZoomOpen(false);
          return;
        }
        if (confirmClose) {
          setConfirmClose(false);
          return;
        }
        handleRequestClose();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (!saving && !zoomOpen) {
          formRef.current?.requestSubmit();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [zoomOpen, confirmClose, saving, handleRequestClose]);

  function clearFieldError(field: keyof FieldErrors) {
    setErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  }

  function validateAndSetFile(selected: File | undefined) {
    if (!selected) return;
    if (!(ALLOWED_MIME_TYPES as readonly string[]).includes(selected.type)) {
      toast.error('Format gambar harus JPG, PNG, atau WebP.');
      return;
    }
    if (selected.size > MAX_IMAGE_BYTES) {
      toast.error('Ukuran gambar terlalu besar (maks 15 MB).');
      return;
    }
    setRemoveExistingImage(false);
    setFile(selected);
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    validateAndSetFile(e.target.files?.[0]);
    e.target.value = '';
  }

  function handleRemoveImage() {
    if (file) {
      setFile(null);
      return;
    }
    if (existingImageUrl) {
      setRemoveExistingImage(true);
    }
  }

  function handleDrop(e: React.DragEvent<HTMLButtonElement>) {
    e.preventDefault();
    setIsDragging(false);
    validateAndSetFile(e.dataTransfer.files?.[0]);
  }

  async function uploadImage(selectedFile: File): Promise<string> {
    setSaveStage('compressing');
    const blob = await compressImage(selectedFile);
    const ext = blob.type === 'image/webp' ? 'webp' : blob.type === 'image/png' ? 'png' : 'jpg';
    const path = `${generateUploadId()}.${ext}`;

    if (mountedRef.current) setSaveStage('uploading');
    const supabase = createClient();
    const { error } = await supabase.storage
      .from(BUCKET)
      .upload(path, blob, { contentType: blob.type, cacheControl: '31536000' });

    if (error) throw new Error(`Upload gambar gagal: ${error.message}`);
    return supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;

    const nextErrors: FieldErrors = {};
    const trimmedName = form.name.trim();
    const trimmedCategory = form.category.trim();
    const priceNum = Number(form.price);

    if (!trimmedName) nextErrors.name = 'Wajib diisi';
    if (form.price.trim() === '' || !Number.isFinite(priceNum) || priceNum < 0) {
      nextErrors.price = 'Harga tidak valid';
    }
    if (!trimmedCategory) nextErrors.category = 'Wajib diisi';

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      const firstMsg =
        nextErrors.name ? 'Nama produk wajib diisi' : nextErrors.price ? 'Harga tidak valid' : 'Kategori wajib diisi';
      toast.error(firstMsg);
      return;
    }

    setErrors({});
    setConfirmClose(false);
    setSaveStage('saving');

    try {
      let image_url: string | null = removeExistingImage ? null : existingImageUrl;
      if (file) {
        image_url = await uploadImage(file);
        if (mountedRef.current) setSaveStage('saving');
      }

      const payload = {
        name: trimmedName,
        description: form.description.trim() || null,
        price: Math.round(priceNum),
        stock: product ? product.stock : 0,
        category: trimmedCategory,
        unit: form.unit.trim() || 'pcs',
        image_url,
        badge: form.badge || null,
        is_new: form.is_new,
        is_active: form.is_active,
      };

      const saved = product
        ? await apiFetch<Product>(`/api/admin/products/${product.id}`, {
            method: 'PUT',
            body: JSON.stringify(payload),
          })
        : await apiFetch<Product>('/api/admin/products', {
            method: 'POST',
            body: JSON.stringify(payload),
          });

      toast.success(product ? 'Produk diperbarui' : 'Produk ditambahkan');
      onSaved(saved);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      if (mountedRef.current) setSaveStage('idle');
    }
  }

  const submitLabel =
    saveStage === 'compressing'
      ? 'Mengompres…'
      : saveStage === 'uploading'
        ? 'Mengunggah…'
        : saveStage === 'saving'
          ? 'Menyimpan…'
          : product
            ? 'Simpan'
            : 'Tambah Produk';

  return (
    <MotionConfig reducedMotion="user">
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.18 }}
        onClick={handleRequestClose}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-[2px] sm:items-center sm:p-4"
      >
        <motion.form
          ref={formRef}
          noValidate
          onSubmit={handleSubmit}
          onClick={(e) => e.stopPropagation()}
          initial={{ opacity: 0, y: 18, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 12, scale: 0.98 }}
          transition={{ duration: 0.24, ease: EASE_OUT }}
          className="flex max-h-[92dvh] w-full max-w-[496px] flex-col overflow-hidden rounded-t-3xl border border-black/[0.08] bg-white shadow-2xl sm:rounded-3xl dark:border-white/[0.08] dark:bg-[#141B22]"
        >
          {/* Header */}
          <header className="flex shrink-0 items-center justify-between gap-3 border-b border-black/[0.06] px-5 py-3.5 dark:border-white/[0.08]">
            <div className="min-w-0">
              <div className="mb-0.5 flex items-center gap-2">
                <span className="size-1.5 rounded-full bg-[#F5C242]" />
                <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#B8890D] dark:text-[#F5C242]">
                  {product ? 'Edit Katalog' : 'Produk Baru'}
                </span>
                {isDirty && (
                  <span className="rounded-full bg-[#F5C242]/15 px-2 py-px text-[10px] font-semibold text-[#B8890D] dark:text-[#F5C242]">
                    Diubah
                  </span>
                )}
              </div>
              <h2 id={titleId} className="truncate font-display text-base font-bold tracking-tight text-[#141A21] dark:text-white">
                {product ? product.name : 'Tambah Produk'}
              </h2>
            </div>

            <button
              type="button"
              onClick={handleRequestClose}
              disabled={saving}
              aria-label="Tutup form"
              className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full border border-black/[0.08] text-slate-500 transition hover:bg-slate-100 hover:text-[#141A21] disabled:opacity-50 dark:border-white/[0.08] dark:text-slate-400 dark:hover:bg-[#1E2732] dark:hover:text-white"
            >
              <X className="size-4" />
            </button>
          </header>

          {/* Body */}
          <div className="space-y-3.5 overflow-y-auto px-5 py-4">
            {/* Baris 1: Foto Persegi Ringkas + Nama & Kategori */}
            <div className="flex items-start gap-3.5">
              <div className="shrink-0">
                <div className="relative">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => fileRef.current?.click()}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setIsDragging(true);
                    }}
                    onDragLeave={() => setIsDragging(false)}
                    onDrop={handleDrop}
                    aria-label={activePreview ? 'Ganti foto produk' : 'Unggah foto produk'}
                    className={`group relative flex size-[88px] cursor-pointer items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed transition sm:size-24 ${
                      isDragging
                        ? 'border-[#F5C242] bg-[#F5C242]/10'
                        : 'border-black/[0.12] bg-[#F7F8FA] hover:border-[#B8890D]/60 dark:border-white/[0.12] dark:bg-[#171F28] dark:hover:border-[#F5C242]/60'
                    }`}
                  >
                    {activePreview ? (
                      <>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={activePreview}
                          alt={form.name.trim() || 'Pratinjau produk'}
                          referrerPolicy="no-referrer"
                          decoding="async"
                          className="size-full object-contain p-1.5"
                        />
                        <span className="absolute inset-0 flex flex-col items-center justify-center gap-0.5 bg-black/50 text-[10px] font-semibold text-white opacity-0 transition group-hover:opacity-100">
                          <Upload className="size-3.5" />
                          Ganti
                        </span>
                      </>
                    ) : (
                      <span className="flex flex-col items-center gap-1 px-1 text-center text-[10px] font-medium text-slate-500 dark:text-slate-400">
                        <ImagePlus className="size-5 text-slate-400 dark:text-slate-500" />
                        <span>{isDragging ? 'Lepas' : 'Foto'}</span>
                      </span>
                    )}
                  </button>

                  {activePreview && !saving && (
                    <>
                      <button
                        type="button"
                        onClick={() => setZoomOpen(true)}
                        aria-label="Perbesar foto"
                        className="absolute -bottom-1.5 -left-1.5 flex size-6 cursor-pointer items-center justify-center rounded-full border border-black/[0.08] bg-white text-slate-600 shadow-sm transition hover:bg-slate-100 dark:border-white/[0.12] dark:bg-[#1E2732] dark:text-slate-200 dark:hover:bg-[#273240]"
                      >
                        <ZoomIn className="size-3" />
                      </button>
                      <button
                        type="button"
                        onClick={handleRemoveImage}
                        aria-label={file ? 'Batalkan foto baru' : 'Hapus foto'}
                        className="absolute -top-1.5 -right-1.5 flex size-6 cursor-pointer items-center justify-center rounded-full border border-black/[0.08] bg-white text-red-500 shadow-sm transition hover:bg-red-50 dark:border-white/[0.12] dark:bg-[#1E2732] dark:text-red-400 dark:hover:bg-red-500/20"
                      >
                        <X className="size-3" />
                      </button>
                    </>
                  )}
                </div>

                <input
                  ref={fileRef}
                  type="file"
                  accept={ALLOWED_MIME_TYPES.join(',')}
                  className="hidden"
                  onChange={handleFileChange}
                />

                <div className="mt-1.5 flex justify-center">
                  {file ? (
                    <span className="font-mono text-[10px] tabular-nums text-[#B8890D] dark:text-[#F5C242]">
                      {formatFileSize(file.size)}
                    </span>
                  ) : removeExistingImage && existingImageUrl ? (
                    <button
                      type="button"
                      onClick={() => setRemoveExistingImage(false)}
                      className="inline-flex cursor-pointer items-center gap-1 text-[10px] font-semibold text-[#B8890D] hover:underline dark:text-[#F5C242]"
                    >
                      <RotateCcw className="size-2.5" />
                      Pulihkan
                    </button>
                  ) : (
                    <span className="text-[10px] text-slate-400 dark:text-slate-500">JPG · PNG · WebP</span>
                  )}
                </div>
              </div>

              <div className="min-w-0 flex-1 space-y-2.5">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor={nameId} className={LABEL_BASE}>
                      Nama Produk <span className="text-red-500">*</span>
                    </label>
                    {errors.name && <span className="mb-1 text-[10px] font-medium text-red-500">{errors.name}</span>}
                  </div>
                  <input
                    id={nameId}
                    type="text"
                    required
                    maxLength={120}
                    placeholder="Contoh: Indomie Goreng Original"
                    value={form.name}
                    onChange={(e) => {
                      clearFieldError('name');
                      setForm((f) => ({ ...f, name: e.target.value }));
                    }}
                    className={`${INPUT_BASE} ${
                      errors.name ? 'border-red-400 focus:border-red-500 focus:ring-red-500/20 dark:border-red-500/60' : ''
                    }`}
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor={isCustomCategory ? customCategoryId : categoryId} className={LABEL_BASE}>
                      Kategori <span className="text-red-500">*</span>
                    </label>
                    {errors.category && (
                      <span className="mb-1 text-[10px] font-medium text-red-500">{errors.category}</span>
                    )}
                  </div>
                  <select
                    id={categoryId}
                    value={isCustomCategory ? NEW_CATEGORY_OPTION : form.category}
                    onChange={(e) => {
                      const val = e.target.value;
                      clearFieldError('category');
                      if (val === NEW_CATEGORY_OPTION) {
                        setIsCustomCategory(true);
                        setForm((f) => ({ ...f, category: '' }));
                      } else {
                        setIsCustomCategory(false);
                        setForm((f) => ({ ...f, category: val }));
                      }
                    }}
                    className={`${INPUT_BASE} cursor-pointer`}
                  >
                    {categoryOptions.map((c) => (
                      <option key={c} value={c} className="bg-white text-[#141A21] dark:bg-[#141B22] dark:text-white">
                        {c}
                      </option>
                    ))}
                    <option
                      value={NEW_CATEGORY_OPTION}
                      className="bg-white font-semibold text-[#B8890D] dark:bg-[#141B22] dark:text-[#F5C242]"
                    >
                      + Kategori baru…
                    </option>
                  </select>
                </div>
              </div>
            </div>

            {/* Input Kategori Baru (Expandable Halus) */}
            <AnimatePresence initial={false}>
              {isCustomCategory && (
                <motion.div
                  key="custom-cat"
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.18, ease: EASE_OUT }}
                >
                  <input
                    id={customCategoryId}
                    type="text"
                    required
                    autoFocus
                    maxLength={60}
                    placeholder="Ketik nama kategori baru (mis. Minuman Dingin)…"
                    value={form.category}
                    onChange={(e) => {
                      clearFieldError('category');
                      setForm((f) => ({ ...f, category: e.target.value }));
                    }}
                    className={`${INPUT_BASE} ${
                      errors.category
                        ? 'border-red-400 focus:border-red-500 focus:ring-red-500/20 dark:border-red-500/60'
                        : ''
                    }`}
                  />
                </motion.div>
              )}
            </AnimatePresence>

            {/* Baris 2: Harga, Stok & Satuan */}
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-12">
              <div className="col-span-2 sm:col-span-5">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor={priceId} className={LABEL_BASE}>
                    Harga (Rp) <span className="text-red-500">*</span>
                  </label>
                  <span className="mb-1 font-mono text-[10px] font-semibold tabular-nums text-[#B8890D] dark:text-[#F5C242]">
                    {errors.price ? (
                      <span className="text-red-500">{errors.price}</span>
                    ) : (
                      pricePreview ?? ''
                    )}
                  </span>
                </div>
                <div className="relative">
                  <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center font-mono text-xs text-slate-400">
                    Rp
                  </span>
                  <input
                    id={priceId}
                    type="number"
                    inputMode="numeric"
                    min={0}
                    step={1}
                    required
                    placeholder="0"
                    value={form.price}
                    onKeyDown={(e) => {
                      if (e.key === '-' || e.key === '+' || e.key === 'e' || e.key === 'E') {
                        e.preventDefault();
                      }
                    }}
                    onChange={(e) => {
                      clearFieldError('price');
                      setForm((f) => ({ ...f, price: e.target.value }));
                    }}
                    className={`${INPUT_BASE} pl-8 font-mono tabular-nums ${
                      errors.price ? 'border-red-400 focus:border-red-500 focus:ring-red-500/20 dark:border-red-500/60' : ''
                    }`}
                  />
                </div>
              </div>

              <div className="col-span-1 sm:col-span-3">
                <label htmlFor={stockId} className={LABEL_BASE} title="Stok dikelola lewat menu Barang Masuk / Opname">
                  Stok
                </label>
                <div className="relative">
                  <input
                    id={stockId}
                    type="number"
                    readOnly
                    disabled
                    value={product ? String(product.stock) : '0'}
                    className="w-full cursor-not-allowed rounded-2xl border border-black/[0.06] bg-slate-100/80 py-2 pr-7 pl-3 font-mono text-sm tabular-nums text-slate-500 dark:border-white/[0.06] dark:bg-[#0F1419] dark:text-slate-400"
                  />
                  <Lock className="pointer-events-none absolute top-1/2 right-2.5 size-3.5 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
                </div>
              </div>

              <div className="col-span-1 sm:col-span-4">
                <label htmlFor={unitId} className={LABEL_BASE}>
                  Satuan
                </label>
                <input
                  id={unitId}
                  type="text"
                  list={unitListId}
                  maxLength={20}
                  placeholder="pcs, kg…"
                  value={form.unit}
                  onChange={(e) => setForm((f) => ({ ...f, unit: e.target.value }))}
                  className={INPUT_BASE}
                />
                <datalist id={unitListId}>
                  {UNIT_SUGGESTIONS.map((u) => (
                    <option key={u} value={u} />
                  ))}
                </datalist>
              </div>
            </div>

            {/* Baris 3: Label Kartu (Segmented Pill) */}
            <div>
              <span className={LABEL_BASE}>Label di Kartu</span>
              <div className="grid grid-cols-4 gap-1 rounded-full border border-black/[0.06] bg-[#F7F8FA] p-1 dark:border-white/[0.08] dark:bg-[#0F1419]">
                {BADGE_OPTIONS.map((opt) => {
                  const active = form.badge === opt.value;
                  return (
                    <button
                      key={opt.value || 'none'}
                      type="button"
                      onClick={() => setForm((f) => ({ ...f, badge: opt.value }))}
                      className={`relative cursor-pointer rounded-full py-1.5 text-center text-xs font-semibold transition ${
                        active
                          ? 'text-[#141A21]'
                          : 'text-slate-500 hover:text-[#141A21] dark:text-slate-400 dark:hover:text-white'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId={badgeLayoutId}
                          transition={SPRING_PILL}
                          className="absolute inset-0 rounded-full bg-[#F5C242]"
                        />
                      )}
                      <span className="relative z-10 whitespace-nowrap">{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Baris 4: Deskripsi */}
            <div>
              <div className="flex items-center justify-between gap-2">
                <label htmlFor={descId} className={LABEL_BASE}>
                  Deskripsi
                </label>
                <span className="mb-1 font-mono text-[10px] tabular-nums text-slate-400 dark:text-slate-500">
                  {form.description.length}/2000
                </span>
              </div>
              <textarea
                id={descId}
                rows={2}
                maxLength={2000}
                placeholder="Catatan singkat varian, isi bersih, atau keunggulan produk (opsional)…"
                value={form.description}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                className={`${INPUT_BASE} max-h-28 min-h-[62px] resize-y leading-snug`}
              />
            </div>

            {/* Baris 5: Toggle Ringkas Berdampingan */}
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <ToggleCard
                checked={form.is_active}
                onChange={(next) => setForm((f) => ({ ...f, is_active: next }))}
                title="Tampilkan di toko"
                hint={form.is_active ? 'Aktif di katalog' : 'Disembunyikan'}
                icon={form.is_active ? <Eye className="size-4" /> : <EyeOff className="size-4" />}
                disabled={saving}
              />
              <ToggleCard
                checked={form.is_new}
                onChange={(next) => setForm((f) => ({ ...f, is_new: next }))}
                title="Produk baru"
                hint={form.is_new ? 'Masuk etalase baru' : 'Tampilan reguler'}
                icon={<Sparkles className="size-4" />}
                disabled={saving}
              />
            </div>
          </div>

          {/* Banner Konfirmasi Tutup Saat Ada Perubahan */}
          <AnimatePresence initial={false}>
            {confirmClose && (
              <motion.div
                key="confirm-discard"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 6 }}
                transition={{ duration: 0.16, ease: EASE_OUT }}
                className="flex items-center justify-between gap-2 border-t border-amber-500/25 bg-amber-500/10 px-5 py-2.5 text-xs text-amber-800 dark:text-amber-300"
              >
                <span className="flex items-center gap-1.5 font-medium">
                  <AlertCircle className="size-3.5 shrink-0" />
                  Tutup tanpa menyimpan?
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setConfirmClose(false)}
                    className="cursor-pointer rounded-full px-2.5 py-1 text-[11px] font-semibold hover:bg-black/5 dark:hover:bg-white/10"
                  >
                    Lanjut Edit
                  </button>
                  <button
                    type="button"
                    onClick={onClose}
                    className="cursor-pointer rounded-full bg-red-500 px-3 py-1 text-[11px] font-bold text-white transition hover:bg-red-600"
                  >
                    Buang
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Footer */}
          <footer className="flex shrink-0 items-center justify-between gap-3 border-t border-black/[0.06] bg-[#F7F8FA]/80 px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] dark:border-white/[0.08] dark:bg-[#0F1419]/80">
            <p className="hidden text-[11px] text-slate-400 sm:block dark:text-slate-500">
              Stok awal/ubah via <span className="font-medium text-slate-600 dark:text-slate-300">Opname</span> ·{' '}
              <kbd className="rounded border border-black/[0.08] bg-white px-1 py-px font-mono text-[10px] dark:border-white/[0.08] dark:bg-[#1E2732]">
                Ctrl+S
              </kbd>
            </p>

            <div className="ml-auto flex items-center gap-2">
              <button
                type="button"
                onClick={handleRequestClose}
                disabled={saving}
                className="cursor-pointer rounded-full border border-black/[0.08] bg-white px-4 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 disabled:opacity-50 dark:border-white/[0.08] dark:bg-[#171F28] dark:text-slate-300 dark:hover:bg-[#1E2732]"
              >
                Batal
              </button>
              <motion.button
                type="submit"
                disabled={saving}
                aria-busy={saving}
                whileTap={{ scale: 0.97 }}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#F5C242] px-5 py-2 text-xs font-bold text-[#141A21] transition hover:-translate-y-0.5 hover:bg-[#E8B32E] disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0"
              >
                {saving ? <Loader2 className="size-3.5 animate-spin" /> : <Save className="size-3.5" />}
                <span>{submitLabel}</span>
              </motion.button>
            </div>
          </footer>
        </motion.form>
      </motion.div>

      <AnimatePresence>
        {zoomOpen && activePreview && (
          <ImageLightbox
            src={activePreview}
            alt={form.name.trim() || 'Pratinjau Produk'}
            onClose={() => setZoomOpen(false)}
          />
        )}
      </AnimatePresence>
    </MotionConfig>
  );
}