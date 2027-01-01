'use client';

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type FormEvent,
} from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import {
  AlertCircle,
  ArrowUpDown,
  Calendar,
  Check,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Copy,
  Eye,
  EyeOff,
  ImageIcon,
  ImagePlus,
  Images,
  Info,
  Link2,
  Loader2,
  Maximize2,
  Minus,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Sparkles,
  Square,
  Star,
  Trash2,
  X,
} from 'lucide-react';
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

type StatusFilter = 'all' | 'active' | 'hidden' | 'featured';
type SortOption = 'order_asc' | 'newest' | 'oldest' | 'title_asc';
type BusyState = { id: string; action: 'toggle' | 'featured' | 'order' | 'delete' } | null;
type DeleteTarget =
  | { mode: 'single'; item: GalleryItem }
  | { mode: 'bulk'; items: GalleryItem[] }
  | null;

const BUCKET = 'product-images';
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_FILE_SIZE_BYTES = 15 * 1024 * 1024;
const DEFAULT_CATEGORIES = ['Warung', 'Produk', 'Rak Barang', 'BBM', 'Area Depan'];

const EASE_OUT = [0.22, 1, 0.36, 1] as const;
const PILL_SPRING = { type: 'spring', stiffness: 460, damping: 36 } as const;

const FIELD_LABEL_CLASS =
  'mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-300';
const FIELD_INPUT_CLASS =
  'h-9 w-full rounded-xl border border-black/[0.08] bg-[#F7F8FA] px-3 text-xs text-[#141A21] outline-none transition-colors placeholder:text-slate-400 focus:border-[#F5C242] focus:bg-white focus:ring-2 focus:ring-[#F5C242]/20 disabled:opacity-60 dark:border-white/[0.08] dark:bg-[#171F28] dark:text-white dark:placeholder:text-slate-500 dark:focus:border-[#F5C242] dark:focus:bg-[#0F1419]';

const STATUS_OPTIONS: ReadonlyArray<{ value: StatusFilter; label: string }> = [
  { value: 'all', label: 'Semua Status' },
  { value: 'active', label: 'Tampil' },
  { value: 'featured', label: 'Unggulan' },
  { value: 'hidden', label: 'Tersembunyi' },
];

const SORT_OPTIONS: ReadonlyArray<{ value: SortOption; label: string }> = [
  { value: 'order_asc', label: 'Urutan Tampil' },
  { value: 'newest', label: 'Terbaru' },
  { value: 'oldest', label: 'Terlama' },
  { value: 'title_asc', label: 'Judul (A–Z)' },
];

function safeUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function toSafeInt(value: number | string | null | undefined, fallback = 0): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.trunc(parsed) : fallback;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  return `${(kb / 1024).toFixed(1).replace('.', ',')} MB`;
}

function formatShortDate(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  try {
    return new Intl.DateTimeFormat('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(d);
  } catch {
    return d.toISOString().slice(0, 10);
  }
}

function isValidImageUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

async function copyTextSafe(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fallback below
  }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}

function GallerySkeleton() {
  return (
    <div
      className="container-page space-y-5 py-5 pb-28 sm:py-6 lg:pb-10"
      aria-busy="true"
      aria-label="Memuat galeri warung"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <div className="h-3 w-28 animate-pulse rounded-full bg-slate-200 dark:bg-[#1E2732]" />
          <div className="h-7 w-48 animate-pulse rounded-lg bg-slate-200 dark:bg-[#1E2732]" />
        </div>
        <div className="flex items-center gap-2">
          <div className="h-9 w-20 animate-pulse rounded-full bg-slate-200 dark:bg-[#1E2732]" />
          <div className="size-9 animate-pulse rounded-full bg-slate-200 dark:bg-[#1E2732]" />
          <div className="h-9 w-32 animate-pulse rounded-full bg-slate-200 dark:bg-[#1E2732]" />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
        {[0, 1, 2, 3].map((idx) => (
          <div
            key={idx}
            className="space-y-2 rounded-2xl border border-black/[0.06] bg-white p-3.5 dark:border-white/[0.08] dark:bg-[#141B22]"
          >
            <div className="h-3 w-24 animate-pulse rounded bg-slate-200 dark:bg-[#1E2732]" />
            <div className="h-6 w-14 animate-pulse rounded bg-slate-200 dark:bg-[#1E2732]" />
            <div className="h-3 w-28 animate-pulse rounded bg-slate-200/70 dark:bg-[#171F28]" />
          </div>
        ))}
      </div>

      <div className="h-14 animate-pulse rounded-2xl border border-black/[0.06] bg-white dark:border-white/[0.08] dark:bg-[#141B22]" />

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
        {Array.from({ length: 10 }, (_, idx) => (
          <div
            key={idx}
            className="space-y-2 rounded-2xl border border-black/[0.06] bg-white p-2 dark:border-white/[0.08] dark:bg-[#141B22]"
          >
            <div className="aspect-[4/3] w-full animate-pulse rounded-xl bg-[#F7F8FA] dark:bg-[#171F28]" />
            <div className="h-3.5 w-3/4 animate-pulse rounded bg-slate-200 dark:bg-[#1E2732]" />
            <div className="h-3 w-1/2 animate-pulse rounded bg-slate-200/80 dark:bg-[#171F28]" />
            <div className="h-6 w-full animate-pulse rounded-lg bg-[#F7F8FA] dark:bg-[#171F28]" />
          </div>
        ))}
      </div>
    </div>
  );
}

interface GalleryCardProps {
  item: GalleryItem;
  selectMode: boolean;
  selected: boolean;
  busy: BusyState;
  bulkBusy: boolean;
  onToggleSelect: (id: string) => void;
  onOpenPreview: (id: string) => void;
  onEdit: (item: GalleryItem) => void;
  onToggleFeatured: (item: GalleryItem) => void;
  onToggleActive: (item: GalleryItem) => void;
  onRequestDelete: (item: GalleryItem) => void;
}

function GalleryCard({
  item,
  selectMode,
  selected,
  busy,
  bulkBusy,
  onToggleSelect,
  onOpenPreview,
  onEdit,
  onToggleFeatured,
  onToggleActive,
  onRequestDelete,
}: GalleryCardProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const src = item.image_url?.trim() || '';
  const showImage = src.length > 0 && failedSrc !== src;

  const isCardBusy = bulkBusy || busy?.id === item.id;
  const isTogglingFeatured = busy?.id === item.id && busy.action === 'featured';
  const isTogglingActive = busy?.id === item.id && busy.action === 'toggle';
  const isDeleting = busy?.id === item.id && busy.action === 'delete';

  return (
    <motion.li
      layout="position"
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: EASE_OUT }}
      className={`group flex flex-col rounded-2xl border bg-white p-2 transition-all duration-200 hover:-translate-y-0.5 dark:bg-[#141B22] ${
        selected
          ? 'border-[#F5C242] ring-2 ring-[#F5C242]/30'
          : 'border-black/[0.06] hover:border-black/[0.14] dark:border-white/[0.08] dark:hover:border-white/[0.16]'
      } ${!item.is_active && !selected ? 'opacity-70' : ''}`}
    >
      {/* Thumbnail object-contain agar gambar tidak terpotong */}
      <button
        type="button"
        onClick={() => (selectMode ? onToggleSelect(item.id) : onOpenPreview(item.id))}
        aria-label={
          selectMode
            ? `${selected ? 'Batalkan pilihan' : 'Pilih'} ${item.title}`
            : `Lihat pratinjau ${item.title}`
        }
        aria-pressed={selectMode ? selected : undefined}
        className="relative aspect-[4/3] w-full cursor-pointer overflow-hidden rounded-xl border border-black/[0.05] bg-[#F7F8FA] p-1.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C242]/70 dark:border-white/[0.06] dark:bg-[#171F28]"
      >
        {showImage ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={src}
            alt={item.title}
            loading="lazy"
            decoding="async"
            onError={() => setFailedSrc(src)}
            className="size-full object-contain transition-transform duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="flex size-full flex-col items-center justify-center gap-1 text-slate-400 dark:text-slate-500">
            <ImageIcon className="size-5" />
            <span className="text-[10px] font-medium">Gagal dimuat</span>
          </div>
        )}

        {/* Top-left: Checkbox saat mode pilih atau Badge Kategori */}
        <span className="absolute left-1.5 top-1.5 inline-flex items-center gap-1">
          {selectMode ? (
            <span
              aria-hidden="true"
              className={`grid size-5 place-items-center rounded-md border transition-colors ${
                selected
                  ? 'border-[#F5C242] bg-[#F5C242] text-[#141A21]'
                  : 'border-black/[0.18] bg-white/90 text-transparent dark:border-white/[0.24] dark:bg-[#0F1419]/90'
              }`}
            >
              <Check className="size-3 stroke-[3]" />
            </span>
          ) : (
            <span className="max-w-[96px] truncate rounded-full border border-black/[0.06] bg-white/90 px-1.5 py-0.5 text-[9px] font-semibold leading-none text-[#141A21] backdrop-blur-xs dark:border-white/[0.1] dark:bg-[#0F1419]/85 dark:text-slate-100">
              {item.category}
            </span>
          )}
        </span>

        {/* Top-right: Ikon Bintang bila Unggulan */}
        {item.is_featured && (
          <span
            title="Foto Unggulan"
            className="absolute right-1.5 top-1.5 grid size-5 place-items-center rounded-full bg-[#F5C242] text-[#141A21]"
          >
            <Star className="size-2.5 fill-[#141A21]" />
          </span>
        )}

        {/* Bottom-left: Badge Tersembunyi hanya bila nonaktif */}
        {!item.is_active && (
          <span className="absolute bottom-1.5 left-1.5 inline-flex items-center gap-1 rounded-full bg-[#0F1419]/80 px-1.5 py-0.5 text-[8.5px] font-semibold leading-none text-rose-300 backdrop-blur-xs">
            <span className="size-1 rounded-full bg-rose-400" aria-hidden="true" />
            <span>Off</span>
          </span>
        )}

        {/* Bottom-right: Urutan tampil */}
        <span
          title={`Urutan tampil: ${toSafeInt(item.sort_order)}`}
          className="absolute bottom-1.5 right-1.5 rounded-md border border-black/[0.06] bg-white/90 px-1 py-0.5 font-mono text-[8.5px] font-bold leading-none tabular-nums text-slate-600 backdrop-blur-xs dark:border-white/[0.1] dark:bg-[#0F1419]/85 dark:text-slate-300"
        >
          #{toSafeInt(item.sort_order)}
        </span>

        {/* Hover preview cue */}
        {!selectMode && showImage && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 grid place-items-center bg-[#0F1419]/0 opacity-0 transition-all duration-200 group-hover:bg-[#0F1419]/25 group-hover:opacity-100"
          >
            <span className="grid size-7 place-items-center rounded-full bg-white/95 text-[#141A21] dark:bg-[#141B22]/95 dark:text-white">
              <Maximize2 className="size-3.5" />
            </span>
          </span>
        )}
      </button>

      {/* Info ringkas (tinggi konsisten untuk 5 kolom) */}
      <div className="mt-2 min-w-0 flex-1 px-0.5">
        <h3
          title={item.title}
          className="truncate font-display text-xs font-bold tracking-tight text-[#141A21] dark:text-white"
        >
          {item.title}
        </h3>
        <p
          title={item.description ?? undefined}
          className={`mt-0.5 truncate text-[10.5px] ${
            item.description
              ? 'text-slate-500 dark:text-slate-400'
              : 'italic text-slate-400 dark:text-slate-500'
          }`}
        >
          {item.description || 'Tanpa keterangan'}
        </p>
      </div>

      {/* Baris aksi ikon ultra-rapih */}
      <div
        className={`mt-2 flex items-center justify-between gap-1 border-t border-black/[0.06] pt-1.5 transition-opacity dark:border-white/[0.08] ${
          selectMode ? 'pointer-events-none opacity-35' : ''
        }`}
      >
        <button
          type="button"
          disabled={isCardBusy || selectMode}
          onClick={() => onEdit(item)}
          title="Edit foto"
          aria-label={`Edit ${item.title}`}
          className="grid size-6 cursor-pointer place-items-center rounded-lg text-slate-500 transition-colors hover:bg-[#F7F8FA] hover:text-[#141A21] disabled:opacity-45 dark:text-slate-400 dark:hover:bg-[#1E2732] dark:hover:text-white"
        >
          <Pencil className="size-3" />
        </button>

        <button
          type="button"
          disabled={isCardBusy || selectMode}
          onClick={() => onToggleFeatured(item)}
          title={item.is_featured ? 'Lepas status unggulan' : 'Tandai sebagai unggulan'}
          aria-label={item.is_featured ? `Lepas unggulan ${item.title}` : `Unggulkan ${item.title}`}
          className={`grid size-6 cursor-pointer place-items-center rounded-lg transition-colors disabled:opacity-45 ${
            item.is_featured
              ? 'bg-[#F5C242]/15 text-[#B8890D] hover:bg-[#F5C242]/25 dark:bg-[#F5C242]/15 dark:text-[#F5C242]'
              : 'text-slate-500 hover:bg-[#F7F8FA] hover:text-[#B8890D] dark:text-slate-400 dark:hover:bg-[#1E2732] dark:hover:text-[#F5C242]'
          }`}
        >
          {isTogglingFeatured ? (
            <Loader2 className="size-3 animate-spin" />
          ) : (
            <Star className={`size-3 ${item.is_featured ? 'fill-current' : ''}`} />
          )}
        </button>

        <button
          type="button"
          disabled={isCardBusy || selectMode}
          onClick={() => onToggleActive(item)}
          title={item.is_active ? 'Sembunyikan dari publik' : 'Tampilkan ke publik'}
          aria-label={item.is_active ? `Sembunyikan ${item.title}` : `Tampilkan ${item.title}`}
          className={`grid size-6 cursor-pointer place-items-center rounded-lg transition-colors disabled:opacity-45 ${
            item.is_active
              ? 'text-slate-500 hover:bg-[#F7F8FA] hover:text-[#141A21] dark:text-slate-400 dark:hover:bg-[#1E2732] dark:hover:text-white'
              : 'bg-emerald-500/10 text-emerald-600 hover:bg-emerald-500/20 dark:bg-emerald-500/15 dark:text-emerald-400'
          }`}
        >
          {isTogglingActive ? (
            <Loader2 className="size-3 animate-spin" />
          ) : item.is_active ? (
            <EyeOff className="size-3" />
          ) : (
            <Eye className="size-3" />
          )}
        </button>

        <button
          type="button"
          disabled={isCardBusy || selectMode}
          onClick={() => onRequestDelete(item)}
          title="Hapus foto"
          aria-label={`Hapus ${item.title}`}
          className="grid size-6 cursor-pointer place-items-center rounded-lg text-rose-500 transition-colors hover:bg-rose-500/10 disabled:opacity-45 dark:text-rose-400"
        >
          {isDeleting ? <Loader2 className="size-3 animate-spin" /> : <Trash2 className="size-3" />}
        </button>
      </div>
    </motion.li>
  );
}

interface GalleryFormModalProps {
  initialItem: GalleryItem | null;
  categories: string[];
  defaultCategory: string;
  suggestedSortOrder: number;
  onClose: () => void;
  onSaved: (message: string) => void;
}

function GalleryFormModal({
  initialItem,
  categories,
  defaultCategory,
  suggestedSortOrder,
  onClose,
  onSaved,
}: GalleryFormModalProps) {
  const toast = useToast();
  const fileRef = useRef<HTMLInputElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const mountedRef = useRef(true);

  const isEditing = Boolean(initialItem);

  const [title, setTitle] = useState(initialItem?.title ?? '');
  const [category, setCategory] = useState(initialItem?.category || defaultCategory);
  const [description, setDescription] = useState(initialItem?.description ?? '');
  const [sortOrder, setSortOrder] = useState(
    initialItem ? String(toSafeInt(initialItem.sort_order)) : String(suggestedSortOrder)
  );
  const [isFeatured, setIsFeatured] = useState(Boolean(initialItem?.is_featured));
  const [startActive, setStartActive] = useState(true);

  const [imageUrl, setImageUrl] = useState(initialItem?.image_url ?? '');
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [localPreview, setLocalPreview] = useState<string | null>(null);
  const [showUrlInput, setShowUrlInput] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [previewFailed, setPreviewFailed] = useState<string | null>(null);

  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const modalTitleId = useId();
  const titleId = useId();
  const catId = useId();
  const orderId = useId();
  const descId = useId();
  const urlId = useId();
  const featuredId = useId();
  const activeId = useId();

  useEffect(() => {
    mountedRef.current = true;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) onClose();
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      mountedRef.current = false;
      window.removeEventListener('keydown', onKeyDown);
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = null;
      }
    };
  }, [saving, onClose]);

  const activePreview = localPreview || imageUrl.trim() || null;
  const showPreviewImage = activePreview !== null && previewFailed !== activePreview;

  const revokeObjectUrl = () => {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
  };

  const assignFile = (file: File | undefined) => {
    if (!file) return;
    if (!ALLOWED_TYPES.includes(file.type)) {
      toast.error('Format foto harus JPG, PNG, atau WebP');
      return;
    }
    if (file.size > MAX_FILE_SIZE_BYTES) {
      toast.error('Ukuran file maksimal 15 MB');
      return;
    }
    revokeObjectUrl();
    const url = URL.createObjectURL(file);
    objectUrlRef.current = url;
    setImageFile(file);
    setLocalPreview(url);
    setPreviewFailed(null);
    setFormError(null);
  };

  const handlePickFile = (e: ChangeEvent<HTMLInputElement>) => {
    assignFile(e.target.files?.[0]);
    e.target.value = '';
  };

  const handleDrop = (e: DragEvent<HTMLButtonElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (saving) return;
    assignFile(e.dataTransfer.files?.[0]);
  };

  const handleClearImage = () => {
    revokeObjectUrl();
    setImageFile(null);
    setLocalPreview(null);
    setImageUrl('');
    setPreviewFailed(null);
    if (fileRef.current) fileRef.current.value = '';
  };

  const adjustSortOrder = (delta: number) => {
    setSortOrder(String(toSafeInt(sortOrder, 0) + delta));
  };

  const uploadFile = async (file: File): Promise<string> => {
    const supabase = createClient();
    const blob = await compressImage(file);
    const ext = blob.type === 'image/webp' ? 'webp' : blob.type === 'image/png' ? 'png' : 'jpg';
    const path = `gallery/${safeUuid()}.${ext}`;
    const { error } = await supabase.storage.from(BUCKET).upload(path, blob, {
      contentType: blob.type,
      cacheControl: '31536000',
    });
    if (error) throw new Error(`Gagal upload foto: ${error.message}`);
    return supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const cleanTitle = title.trim();
    const trimmedUrl = imageUrl.trim();

    if (!imageFile && !trimmedUrl) {
      setFormError('Pilih foto dari perangkat atau masukkan URL gambar.');
      return;
    }
    if (!imageFile && trimmedUrl && !isValidImageUrl(trimmedUrl)) {
      setFormError('URL gambar tidak valid. Awali dengan https:// atau http://');
      return;
    }
    if (!cleanTitle) {
      setFormError('Judul foto wajib diisi.');
      return;
    }

    const parsedOrder = sortOrder.trim() === '' ? 0 : Number(sortOrder);
    if (!Number.isFinite(parsedOrder) || !Number.isInteger(parsedOrder)) {
      setFormError('Urutan tampil harus berupa bilangan bulat.');
      return;
    }

    setSaving(true);
    try {
      let finalUrl = trimmedUrl;
      if (imageFile) {
        finalUrl = await uploadFile(imageFile);
      }

      const payload = {
        title: cleanTitle,
        category: category.trim() || 'Warung',
        description: description.trim() || null,
        image_url: finalUrl,
        is_featured: isFeatured,
        sort_order: parsedOrder,
      };

      if (isEditing && initialItem) {
        await apiFetch(`/api/admin/gallery/${initialItem.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        if (!mountedRef.current) return;
        onSaved('Foto galeri diperbarui');
      } else {
        await apiFetch('/api/admin/gallery', {
          method: 'POST',
          body: JSON.stringify({ ...payload, is_active: startActive }),
        });
        if (!mountedRef.current) return;
        onSaved('Foto baru ditambahkan ke galeri');
      }
    } catch (err) {
      if (!mountedRef.current) return;
      const msg = errorMessage(err);
      setFormError(msg);
      toast.error(msg);
    } finally {
      if (mountedRef.current) setSaving(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.18, ease: EASE_OUT }}
      onClick={() => {
        if (!saving) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby={modalTitleId}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F1419]/75 p-3 backdrop-blur-[2px] sm:p-4"
    >
      <motion.form
        initial={{ opacity: 0, scale: 0.97, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.97, y: 8 }}
        transition={{ duration: 0.22, ease: EASE_OUT }}
        onClick={(e) => e.stopPropagation()}
        onSubmit={handleSubmit}
        noValidate
        className="flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-black/[0.08] bg-white dark:border-white/[0.1] dark:bg-[#141B22]"
      >
        {/* Header Kompak */}
        <div className="flex items-center justify-between gap-2 border-b border-black/[0.06] px-4 py-3 sm:px-5 dark:border-white/[0.08]">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-[#F5C242]/20 text-[#B8890D] dark:bg-[#F5C242]/15 dark:text-[#F5C242]">
              <Images className="size-4" />
            </span>
            <div className="min-w-0">
              <h2
                id={modalTitleId}
                className="truncate font-display text-sm font-bold tracking-tight text-[#141A21] sm:text-base dark:text-white"
              >
                {isEditing && initialItem ? `Edit: ${initialItem.title}` : 'Upload Foto Baru'}
              </h2>
            </div>
          </div>

          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            aria-label="Tutup form"
            className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-full border border-black/[0.08] text-slate-500 transition-colors hover:bg-[#F7F8FA] hover:text-[#141A21] disabled:opacity-50 dark:border-white/[0.08] dark:text-slate-400 dark:hover:bg-[#1E2732] dark:hover:text-white"
          >
            <X className="size-4" />
          </button>
        </div>

        {/* Body Kompak Scrollable */}
        <div className="flex-1 space-y-3.5 overflow-y-auto px-4 py-3.5 sm:px-5 sm:py-4">
          <AnimatePresence>
            {formError && (
              <motion.div
                key="gallery-form-error"
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                role="alert"
                className="flex items-center gap-2 rounded-xl border border-rose-500/25 bg-rose-500/[0.08] px-3 py-2 text-xs text-rose-700 dark:border-rose-400/25 dark:bg-rose-500/12 dark:text-rose-300"
              >
                <AlertCircle className="size-3.5 shrink-0" />
                <span>{formError}</span>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Upload Foto Ringkas (Side-by-side preview + kontrol) */}
          <div className="flex flex-col gap-3 rounded-2xl border border-black/[0.06] bg-[#F7F8FA]/80 p-3 sm:flex-row sm:items-center dark:border-white/[0.08] dark:bg-[#0F1419]/60">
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
              className={`group relative flex h-32 w-full shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-xl border border-dashed bg-white p-1.5 transition-colors sm:h-28 sm:w-40 dark:bg-[#141B22] ${
                isDragging
                  ? 'border-[#F5C242] bg-[#F5C242]/10'
                  : 'border-black/[0.15] hover:border-[#F5C242] dark:border-white/[0.16] dark:hover:border-[#F5C242]'
              }`}
            >
              {showPreviewImage && activePreview ? (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={activePreview}
                    alt="Preview foto galeri"
                    onError={() => setPreviewFailed(activePreview)}
                    className="size-full object-contain"
                  />
                  <span className="absolute inset-x-1.5 bottom-1.5 rounded-lg bg-[#0F1419]/75 py-0.5 text-center text-[10px] font-semibold text-white opacity-0 transition-opacity group-hover:opacity-100">
                    Ganti Foto
                  </span>
                </>
              ) : (
                <div className="flex flex-col items-center gap-1 px-2 text-center">
                  <ImagePlus className="size-5 text-[#B8890D] dark:text-[#F5C242]" />
                  <span className="text-[11px] font-semibold text-[#141A21] dark:text-white">
                    Pilih / Tarik
                  </span>
                  <span className="text-[9.5px] text-slate-500 dark:text-slate-400">
                    JPG, PNG, WebP
                  </span>
                </div>
              )}
            </button>
            <input
              ref={fileRef}
              type="file"
              accept={ALLOWED_TYPES.join(',')}
              className="hidden"
              onChange={handlePickFile}
            />

            <div className="min-w-0 flex-1 space-y-2">
              <div>
                <p className="text-xs font-semibold text-[#141A21] dark:text-white">
                  Foto Dokumentasi *
                </p>
                <p className="mt-0.5 text-[11px] leading-snug text-slate-500 dark:text-slate-400">
                  Otomatis dikompres sebelum unggah (maks. 15 MB). Ditampilkan utuh dengan{' '}
                  <span className="font-mono">object-contain</span>.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => fileRef.current?.click()}
                  className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-full border border-black/[0.08] bg-white px-2.5 text-[11px] font-semibold text-[#141A21] transition-colors hover:border-[#F5C242] dark:border-white/[0.08] dark:bg-[#1E2732] dark:text-white"
                >
                  <ImagePlus className="size-3" />
                  <span>{activePreview ? 'Ganti' : 'Unggah'}</span>
                </button>

                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setShowUrlInput((v) => !v)}
                  className={`inline-flex h-7 cursor-pointer items-center gap-1 rounded-full border px-2.5 text-[11px] font-semibold transition-colors ${
                    showUrlInput
                      ? 'border-[#F5C242] bg-[#F5C242]/15 text-[#141A21] dark:text-[#F5C242]'
                      : 'border-black/[0.08] bg-white text-slate-600 hover:text-[#141A21] dark:border-white/[0.08] dark:bg-[#1E2732] dark:text-slate-300'
                  }`}
                >
                  <Link2 className="size-3" />
                  <span>URL</span>
                </button>

                {activePreview && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleClearImage}
                    className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-full border border-rose-500/20 bg-rose-500/[0.07] px-2.5 text-[11px] font-semibold text-rose-600 hover:bg-rose-500/15 dark:border-rose-400/20 dark:text-rose-400"
                  >
                    <Trash2 className="size-3" />
                    <span>Hapus</span>
                  </button>
                )}
              </div>

              {showUrlInput && (
                <div>
                  <label htmlFor={urlId} className="sr-only">
                    Link gambar galeri
                  </label>
                  <input
                    id={urlId}
                    type="url"
                    disabled={saving}
                    value={imageUrl}
                    onChange={(e) => {
                      if (localPreview) {
                        revokeObjectUrl();
                        setImageFile(null);
                        setLocalPreview(null);
                      }
                      setPreviewFailed(null);
                      setFormError(null);
                      setImageUrl(e.target.value);
                    }}
                    placeholder="https://… (kosongkan jika unggah file)"
                    className="h-8 w-full rounded-lg border border-black/[0.08] bg-white px-2.5 text-[11px] text-[#141A21] outline-none placeholder:text-slate-400 focus:border-[#F5C242] dark:border-white/[0.08] dark:bg-[#141B22] dark:text-white dark:placeholder:text-slate-500"
                  />
                </div>
              )}

              {imageFile && (
                <p className="truncate font-mono text-[10px] tabular-nums text-slate-500 dark:text-slate-400">
                  {imageFile.name} · {formatBytes(imageFile.size)}
                </p>
              )}
            </div>
          </div>

          {/* Grid Input Ringkas */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label htmlFor={titleId} className={FIELD_LABEL_CLASS}>
                Judul Foto *
              </label>
              <input
                id={titleId}
                required
                disabled={saving}
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  setFormError(null);
                }}
                placeholder="Contoh: Tampak Depan Warung Reefite"
                className={FIELD_INPUT_CLASS}
              />
            </div>

            <div>
              <label htmlFor={catId} className={FIELD_LABEL_CLASS}>
                Kategori *
              </label>
              <select
                id={catId}
                disabled={saving}
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className={`${FIELD_INPUT_CLASS} cursor-pointer [color-scheme:light] dark:[color-scheme:dark]`}
              >
                {categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor={orderId} className={FIELD_LABEL_CLASS}>
                Urutan Tampil (kecil = duluan)
              </label>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => adjustSortOrder(-1)}
                  aria-label="Kurangi urutan tampil"
                  className="grid size-9 shrink-0 cursor-pointer place-items-center rounded-xl border border-black/[0.08] bg-[#F7F8FA] text-slate-600 transition-colors hover:border-[#F5C242] hover:text-[#141A21] disabled:opacity-50 dark:border-white/[0.08] dark:bg-[#171F28] dark:text-slate-300 dark:hover:text-white"
                >
                  <Minus className="size-3.5" />
                </button>
                <input
                  id={orderId}
                  type="number"
                  step={1}
                  inputMode="numeric"
                  disabled={saving}
                  value={sortOrder}
                  onChange={(e) => setSortOrder(e.target.value)}
                  className={`${FIELD_INPUT_CLASS} text-center font-mono font-bold tabular-nums`}
                />
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => adjustSortOrder(1)}
                  aria-label="Tambah urutan tampil"
                  className="grid size-9 shrink-0 cursor-pointer place-items-center rounded-xl border border-black/[0.08] bg-[#F7F8FA] text-slate-600 transition-colors hover:border-[#F5C242] hover:text-[#141A21] disabled:opacity-50 dark:border-white/[0.08] dark:bg-[#171F28] dark:text-slate-300 dark:hover:text-white"
                >
                  <Plus className="size-3.5" />
                </button>
              </div>
            </div>

            <div className="sm:col-span-2">
              <label htmlFor={descId} className={FIELD_LABEL_CLASS}>
                Keterangan Singkat (Opsional)
              </label>
              <textarea
                id={descId}
                rows={2}
                disabled={saving}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Deskripsi suasana atau detail foto yang tampil di galeri publik…"
                className="w-full resize-none rounded-xl border border-black/[0.08] bg-[#F7F8FA] px-3 py-2 text-xs text-[#141A21] outline-none transition-colors placeholder:text-slate-400 focus:border-[#F5C242] focus:bg-white focus:ring-2 focus:ring-[#F5C242]/20 disabled:opacity-60 dark:border-white/[0.08] dark:bg-[#171F28] dark:text-white dark:placeholder:text-slate-500 dark:focus:border-[#F5C242] dark:focus:bg-[#0F1419]"
              />
            </div>

            {/* Toggle Status Ringkas */}
            <div className={`grid gap-2 sm:col-span-2 ${!isEditing ? 'sm:grid-cols-2' : ''}`}>
              <label
                htmlFor={featuredId}
                className={`flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2.5 transition-colors ${
                  isFeatured
                    ? 'border-[#F5C242]/60 bg-[#F5C242]/10 dark:border-[#F5C242]/45 dark:bg-[#F5C242]/10'
                    : 'border-black/[0.07] bg-[#F7F8FA] dark:border-white/[0.08] dark:bg-[#171F28]'
                }`}
              >
                <input
                  id={featuredId}
                  type="checkbox"
                  checked={isFeatured}
                  onChange={(e) => setIsFeatured(e.target.checked)}
                  className="size-3.5 shrink-0 cursor-pointer accent-[#F5C242]"
                />
                <div className="min-w-0">
                  <p className="flex items-center gap-1 text-xs font-semibold text-[#141A21] dark:text-white">
                    <Sparkles className="size-3 text-[#B8890D] dark:text-[#F5C242]" />
                    <span>Foto Unggulan</span>
                  </p>
                  <p className="truncate text-[10px] text-slate-500 dark:text-slate-400">
                    Kartu spotlight lebih besar di publik
                  </p>
                </div>
              </label>

              {!isEditing && (
                <label
                  htmlFor={activeId}
                  className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-black/[0.07] bg-[#F7F8FA] px-3 py-2.5 dark:border-white/[0.08] dark:bg-[#171F28]"
                >
                  <input
                    id={activeId}
                    type="checkbox"
                    checked={startActive}
                    onChange={(e) => setStartActive(e.target.checked)}
                    className="size-3.5 shrink-0 cursor-pointer accent-[#F5C242]"
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#141A21] dark:text-white">
                      Langsung tampil
                    </p>
                    <p className="truncate text-[10px] text-slate-500 dark:text-slate-400">
                      Bisa disembunyikan kapan saja
                    </p>
                  </div>
                </label>
              )}
            </div>
          </div>
        </div>

        {/* Footer Sticky Kompak */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-black/[0.06] bg-[#F7F8FA]/80 px-4 py-3 sm:px-5 dark:border-white/[0.08] dark:bg-[#0F1419]/80">
          <p className="min-w-0 truncate text-[11px] text-slate-500 dark:text-slate-400">
            <span className="font-semibold text-[#141A21] dark:text-slate-200">{category}</span>
            <span className="font-mono tabular-nums"> · #{toSafeInt(sortOrder, 0)}</span>
            {isFeatured && (
              <span className="font-semibold text-[#B8890D] dark:text-[#F5C242]">
                {' '}
                · Unggulan
              </span>
            )}
          </p>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              className="h-9 cursor-pointer rounded-full border border-black/[0.08] bg-white px-4 text-xs font-semibold text-[#141A21] transition-colors hover:bg-[#F7F8FA] disabled:opacity-50 dark:border-white/[0.08] dark:bg-[#1E2732] dark:text-white dark:hover:bg-[#263140]"
            >
              Batal
            </button>
            <motion.button
              type="submit"
              whileTap={saving ? undefined : { scale: 0.97 }}
              disabled={saving}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full bg-[#F5C242] px-5 text-xs font-bold text-[#141A21] transition-colors hover:bg-[#E8B32E] disabled:opacity-60"
            >
              {saving && <Loader2 className="size-3.5 animate-spin" />}
              <span>
                {saving
                  ? 'Menyimpan…'
                  : isEditing
                    ? 'Simpan Perubahan'
                    : 'Simpan ke Galeri'}
              </span>
            </motion.button>
          </div>
        </div>
      </motion.form>
    </motion.div>
  );
}

interface GalleryLightboxProps {
  item: GalleryItem;
  currentIndex: number;
  totalCount: number;
  copiedUrl: boolean;
  busy: BusyState;
  keyboardEnabled: boolean;
  onClose: () => void;
  onPrev: () => void;
  onNext: () => void;
  onCopyUrl: (item: GalleryItem) => void;
  onNudgeOrder: (item: GalleryItem, delta: number) => void;
  onEdit: (item: GalleryItem) => void;
  onToggleFeatured: (item: GalleryItem) => void;
  onToggleActive: (item: GalleryItem) => void;
  onRequestDelete: (item: GalleryItem) => void;
}

function GalleryLightbox({
  item,
  currentIndex,
  totalCount,
  copiedUrl,
  busy,
  keyboardEnabled,
  onClose,
  onPrev,
  onNext,
  onCopyUrl,
  onNudgeOrder,
  onEdit,
  onToggleFeatured,
  onToggleActive,
  onRequestDelete,
}: GalleryLightboxProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const titleId = useId();
  const src = item.image_url?.trim() || '';
  const showImage = src.length > 0 && failedSrc !== src;
  const hasNav = currentIndex >= 0 && totalCount > 1;
  const isBusy = busy?.id === item.id;

  useEffect(() => {
    if (!keyboardEnabled) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowLeft' && hasNav) onPrev();
      else if (e.key === 'ArrowRight' && hasNav) onNext();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [keyboardEnabled, hasNav, onClose, onPrev, onNext]);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.18, ease: EASE_OUT }}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#0F1419]/82 p-3 backdrop-blur-[3px] sm:p-5"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 8 }}
        transition={{ duration: 0.22, ease: EASE_OUT }}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90dvh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border border-black/[0.08] bg-white lg:grid lg:grid-cols-12 dark:border-white/[0.1] dark:bg-[#141B22]"
      >
        {/* Area Gambar Besar object-contain */}
        <div className="relative flex min-h-[240px] flex-1 items-center justify-center bg-[#F7F8FA] p-4 sm:min-h-[340px] lg:col-span-8 lg:min-h-[440px] dark:bg-[#0F1419]">
          <AnimatePresence mode="wait">
            <motion.div
              key={item.id}
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.98 }}
              transition={{ duration: 0.18, ease: EASE_OUT }}
              className="flex size-full items-center justify-center"
            >
              {showImage ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={src}
                  alt={item.title}
                  onError={() => setFailedSrc(src)}
                  className="max-h-[55dvh] w-auto max-w-full rounded-xl object-contain lg:max-h-[76dvh]"
                />
              ) : (
                <div className="flex flex-col items-center gap-2 text-slate-400 dark:text-slate-500">
                  <ImageIcon className="size-10" />
                  <span className="text-xs font-medium">Gambar tidak dapat dimuat</span>
                </div>
              )}
            </motion.div>
          </AnimatePresence>

          {hasNav && (
            <>
              <button
                type="button"
                onClick={onPrev}
                aria-label="Foto sebelumnya"
                className="absolute left-3 top-1/2 grid size-9 -translate-y-1/2 cursor-pointer place-items-center rounded-full border border-black/[0.08] bg-white/90 text-[#141A21] transition-colors hover:bg-white dark:border-white/[0.12] dark:bg-[#141B22]/90 dark:text-white dark:hover:bg-[#1E2732]"
              >
                <ChevronLeft className="size-4" />
              </button>
              <button
                type="button"
                onClick={onNext}
                aria-label="Foto berikutnya"
                className="absolute right-3 top-1/2 grid size-9 -translate-y-1/2 cursor-pointer place-items-center rounded-full border border-black/[0.08] bg-white/90 text-[#141A21] transition-colors hover:bg-white dark:border-white/[0.12] dark:bg-[#141B22]/90 dark:text-white dark:hover:bg-[#1E2732]"
              >
                <ChevronRight className="size-4" />
              </button>
              <span className="absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full border border-black/[0.06] bg-white/90 px-2.5 py-0.5 font-mono text-[10.5px] font-bold tabular-nums text-[#141A21] dark:border-white/[0.1] dark:bg-[#141B22]/90 dark:text-slate-200">
                {currentIndex + 1} / {totalCount}
              </span>
            </>
          )}
        </div>

        {/* Panel Detail & Aksi Cepat */}
        <div className="flex flex-col justify-between border-t border-black/[0.06] p-4 sm:p-5 lg:col-span-4 lg:border-l lg:border-t-0 dark:border-white/[0.08]">
          <div className="space-y-3 overflow-y-auto">
            <div className="flex items-start justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="rounded-full bg-black/[0.05] px-2.5 py-0.5 text-[10.5px] font-semibold text-[#141A21] dark:bg-white/[0.08] dark:text-slate-200">
                  {item.category}
                </span>
                {item.is_featured && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#F5C242] px-2 py-0.5 text-[10px] font-bold text-[#141A21]">
                    <Star className="size-2.5 fill-[#141A21]" /> Unggulan
                  </span>
                )}
                {!item.is_active && (
                  <span className="rounded-full bg-rose-500/12 px-2 py-0.5 text-[10px] font-semibold text-rose-600 dark:text-rose-400">
                    Tersembunyi
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Tutup pratinjau"
                className="grid size-7 shrink-0 cursor-pointer place-items-center rounded-full border border-black/[0.08] text-slate-500 hover:bg-[#F7F8FA] hover:text-[#141A21] dark:border-white/[0.08] dark:text-slate-400 dark:hover:bg-[#1E2732] dark:hover:text-white"
              >
                <X className="size-3.5" />
              </button>
            </div>

            <div>
              <h2
                id={titleId}
                className="font-display text-base font-bold leading-snug tracking-tight text-[#141A21] dark:text-white"
              >
                {item.title}
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                {item.description || 'Belum ada keterangan untuk foto ini.'}
              </p>
            </div>

            {/* Metadata & Atur Urutan Cepat */}
            <div className="space-y-2 rounded-2xl border border-black/[0.06] bg-[#F7F8FA] p-3 dark:border-white/[0.08] dark:bg-[#171F28]">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-slate-500 dark:text-slate-400">Urutan tampil</span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => onNudgeOrder(item, -1)}
                    aria-label="Majukan urutan foto"
                    className="grid size-6 cursor-pointer place-items-center rounded-lg border border-black/[0.08] bg-white text-[#141A21] hover:border-[#F5C242] disabled:opacity-45 dark:border-white/[0.08] dark:bg-[#1E2732] dark:text-white"
                  >
                    <Minus className="size-3" />
                  </button>
                  <span className="min-w-8 text-center font-mono text-xs font-bold tabular-nums text-[#141A21] dark:text-white">
                    {busy?.id === item.id && busy.action === 'order' ? (
                      <Loader2 className="mx-auto size-3 animate-spin" />
                    ) : (
                      `#${toSafeInt(item.sort_order)}`
                    )}
                  </span>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => onNudgeOrder(item, 1)}
                    aria-label="Mundurkan urutan foto"
                    className="grid size-6 cursor-pointer place-items-center rounded-lg border border-black/[0.08] bg-white text-[#141A21] hover:border-[#F5C242] disabled:opacity-45 dark:border-white/[0.08] dark:bg-[#1E2732] dark:text-white"
                  >
                    <Plus className="size-3" />
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between border-t border-black/[0.06] pt-2 text-[11px] dark:border-white/[0.08]">
                <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400">
                  <Calendar className="size-3" /> Diunggah
                </span>
                <span className="font-mono font-semibold tabular-nums text-[#141A21] dark:text-slate-200">
                  {formatShortDate(item.created_at)}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onCopyUrl(item)}
              className="inline-flex h-8 w-full cursor-pointer items-center justify-center gap-1.5 rounded-full border border-black/[0.08] bg-white px-3 text-xs font-semibold text-[#141A21] transition-colors hover:border-[#F5C242] dark:border-white/[0.08] dark:bg-[#1E2732] dark:text-white"
            >
              {copiedUrl ? (
                <Check className="size-3.5 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <Copy className="size-3.5 text-slate-500 dark:text-slate-400" />
              )}
              <span>{copiedUrl ? 'URL Gambar Disalin' : 'Salin URL Gambar'}</span>
            </button>
          </div>

          {/* Aksi Utama Bawah */}
          <div className="mt-4 space-y-2 border-t border-black/[0.06] pt-3 dark:border-white/[0.08]">
            <button
              type="button"
              disabled={isBusy}
              onClick={() => onEdit(item)}
              className="inline-flex h-9 w-full cursor-pointer items-center justify-center gap-1.5 rounded-full bg-[#F5C242] px-4 text-xs font-bold text-[#141A21] transition-colors hover:bg-[#E8B32E] disabled:opacity-55"
            >
              <Pencil className="size-3.5" />
              <span>Edit Detail Foto</span>
            </button>

            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                disabled={isBusy}
                onClick={() => onToggleFeatured(item)}
                className="inline-flex h-8 cursor-pointer items-center justify-center gap-1 rounded-full border border-black/[0.08] bg-[#F7F8FA] text-[11px] font-semibold text-[#141A21] hover:border-[#F5C242] disabled:opacity-45 dark:border-white/[0.08] dark:bg-[#1E2732] dark:text-slate-200"
              >
                <Star
                  className={`size-3 ${
                    item.is_featured ? 'fill-[#F5C242] text-[#B8890D] dark:text-[#F5C242]' : ''
                  }`}
                />
                <span>{item.is_featured ? 'Lepas' : 'Sorot'}</span>
              </button>

              <button
                type="button"
                disabled={isBusy}
                onClick={() => onToggleActive(item)}
                className="inline-flex h-8 cursor-pointer items-center justify-center gap-1 rounded-full border border-black/[0.08] bg-[#F7F8FA] text-[11px] font-semibold text-[#141A21] disabled:opacity-45 dark:border-white/[0.08] dark:bg-[#1E2732] dark:text-slate-200"
              >
                {item.is_active ? <EyeOff className="size-3" /> : <Eye className="size-3" />}
                <span>{item.is_active ? 'Tutup' : 'Tampil'}</span>
              </button>

              <button
                type="button"
                disabled={isBusy}
                onClick={() => onRequestDelete(item)}
                className="inline-flex h-8 cursor-pointer items-center justify-center gap-1 rounded-full border border-rose-500/20 bg-rose-500/[0.07] text-[11px] font-semibold text-rose-600 hover:bg-rose-500/15 disabled:opacity-45 dark:border-rose-400/20 dark:bg-rose-500/10 dark:text-rose-400"
              >
                <Trash2 className="size-3" />
                <span>Hapus</span>
              </button>
            </div>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}

interface DeleteGalleryModalProps {
  target: Exclude<DeleteTarget, null>;
  deleting: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

function DeleteGalleryModal({
  target,
  deleting,
  onCancel,
  onConfirm,
}: DeleteGalleryModalProps) {
  const titleId = useId();
  const isBulk = target.mode === 'bulk';

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !deleting) onCancel();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [deleting, onCancel]);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.18, ease: EASE_OUT }}
      onClick={() => {
        if (!deleting) onCancel();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F1419]/75 p-4 backdrop-blur-[2px]"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 8 }}
        transition={{ duration: 0.2, ease: EASE_OUT }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm rounded-3xl border border-black/[0.08] bg-white p-5 dark:border-white/[0.1] dark:bg-[#141B22]"
      >
        <div className="flex items-start gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-2xl bg-rose-500/10 text-rose-600 dark:bg-rose-500/15 dark:text-rose-400">
            <Trash2 className="size-4" />
          </span>
          <div className="min-w-0 space-y-1">
            <h2
              id={titleId}
              className="font-display text-base font-bold tracking-tight text-[#141A21] dark:text-white"
            >
              {isBulk ? `Hapus ${target.items.length} foto?` : 'Hapus foto ini?'}
            </h2>
            <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              {isBulk ? (
                <>
                  Sebanyak{' '}
                  <strong className="font-mono font-bold text-[#141A21] dark:text-slate-200">
                    {target.items.length}
                  </strong>{' '}
                  foto terpilih akan dihapus permanen dari galeri publik.
                </>
              ) : (
                <>
                  Foto{' '}
                  <strong className="font-semibold text-[#141A21] dark:text-slate-200">
                    &ldquo;{target.item.title}&rdquo;
                  </strong>{' '}
                  akan dihapus permanen dari galeri publik.
                </>
              )}
            </p>
          </div>
        </div>

        <div className="mt-5 flex items-center justify-end gap-2">
          <button
            type="button"
            disabled={deleting}
            onClick={onCancel}
            className="h-9 cursor-pointer rounded-full border border-black/[0.08] bg-white px-4 text-xs font-semibold text-[#141A21] transition-colors hover:bg-[#F7F8FA] disabled:opacity-50 dark:border-white/[0.08] dark:bg-[#1E2732] dark:text-white dark:hover:bg-[#263140]"
          >
            Batal
          </button>
          <motion.button
            type="button"
            whileTap={deleting ? undefined : { scale: 0.97 }}
            disabled={deleting}
            onClick={onConfirm}
            className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full bg-rose-600 px-4 text-xs font-bold text-white transition-colors hover:bg-rose-700 disabled:opacity-60"
          >
            {deleting && <Loader2 className="size-3.5 animate-spin" />}
            <span>{deleting ? 'Menghapus…' : 'Hapus'}</span>
          </motion.button>
        </div>
      </motion.div>
    </motion.div>
  );
}

export function AdminGalleryView() {
  const toast = useToast();
  const toastRef = useRef(toast);
  const mountedRef = useRef(true);
  const requestIdRef = useRef(0);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [items, setItems] = useState<GalleryItem[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Filters & sorting
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [sortBy, setSortBy] = useState<SortOption>('order_asc');
  const [query, setQuery] = useState('');

  // Selection & bulk actions
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkBusy, setBulkBusy] = useState(false);

  // Modal & preview states
  const [formState, setFormState] = useState<{ open: boolean; item: GalleryItem | null }>({
    open: false,
    item: null,
  });
  const [lightboxId, setLightboxId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget>(null);
  const [busy, setBusy] = useState<BusyState>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const searchId = useId();
  const statusId = useId();
  const sortId = useId();

  useEffect(() => {
    toastRef.current = toast;
  }, [toast]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  const anyModalOpen = formState.open || lightboxId !== null || deleteTarget !== null;

  useEffect(() => {
    if (!anyModalOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [anyModalOpen]);

  const fetchGallery = useCallback(async (isRefresh: boolean) => {
    const reqId = ++requestIdRef.current;
    if (isRefresh) setRefreshing(true);
    setError(null);

    try {
      const data = await apiFetch<GalleryItem[]>('/api/admin/gallery');
      if (!mountedRef.current || reqId !== requestIdRef.current) return;
      setItems(Array.isArray(data) ? data : []);
    } catch (e) {
      if (!mountedRef.current || reqId !== requestIdRef.current) return;
      const msg = errorMessage(e);
      setError(msg);
      toastRef.current.error(msg);
    } finally {
      if (!mountedRef.current || reqId !== requestIdRef.current) return;
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      if (!active) return;
      await fetchGallery(false);
    })();
    return () => {
      active = false;
    };
  }, [fetchGallery]);

  const categories = useMemo(() => {
    const seen = new Set(DEFAULT_CATEGORIES.map((c) => c.toLowerCase()));
    const merged = [...DEFAULT_CATEGORIES];
    for (const item of items ?? []) {
      const cat = item.category?.trim();
      if (cat && !seen.has(cat.toLowerCase())) {
        seen.add(cat.toLowerCase());
        merged.push(cat);
      }
    }
    return merged;
  }, [items]);

  const stats = useMemo(() => {
    const list = items ?? [];
    let activeCount = 0;
    let hiddenCount = 0;
    let featuredCount = 0;

    for (const item of list) {
      if (item.is_active) activeCount += 1;
      else hiddenCount += 1;
      if (item.is_featured) featuredCount += 1;
    }

    return { total: list.length, activeCount, hiddenCount, featuredCount };
  }, [items]);

  const countByCat = useCallback(
    (cat: string) => {
      const list = items ?? [];
      if (cat === 'ALL') return list.length;
      const target = cat.toLowerCase();
      return list.filter((i) => (i.category ?? '').toLowerCase() === target).length;
    },
    [items]
  );

  const filtered = useMemo(() => {
    const list = items ?? [];
    const q = query.trim().toLowerCase();
    const targetCat = selectedCategory.toLowerCase();

    const matched = list.filter((item) => {
      if (selectedCategory !== 'ALL' && (item.category ?? '').toLowerCase() !== targetCat) {
        return false;
      }
      if (statusFilter === 'active' && !item.is_active) return false;
      if (statusFilter === 'hidden' && item.is_active) return false;
      if (statusFilter === 'featured' && !item.is_featured) return false;

      if (q) {
        const hay = `${item.title} ${item.category ?? ''} ${item.description ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...matched].sort((a, b) => {
      if (sortBy === 'title_asc') return a.title.localeCompare(b.title, 'id');
      if (sortBy === 'newest') {
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      }
      if (sortBy === 'oldest') {
        return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
      }
      const orderDiff = toSafeInt(a.sort_order) - toSafeInt(b.sort_order);
      if (orderDiff !== 0) return orderDiff;
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    });
  }, [items, selectedCategory, statusFilter, sortBy, query]);

  const activeSelectedIds = useMemo(() => {
    if (!items || selectedIds.length === 0) return [];
    const valid = new Set(items.map((i) => i.id));
    return selectedIds.filter((id) => valid.has(id));
  }, [items, selectedIds]);

  const selectedSet = useMemo(() => new Set(activeSelectedIds), [activeSelectedIds]);

  const suggestedSortOrder = useMemo(() => {
    const list = items ?? [];
    if (list.length === 0) return 0;
    return Math.max(...list.map((i) => toSafeInt(i.sort_order))) + 1;
  }, [items]);

  const hasActiveFilter =
    query.trim().length > 0 ||
    selectedCategory !== 'ALL' ||
    statusFilter !== 'all' ||
    sortBy !== 'order_asc';

  const lightboxIndex = useMemo(() => {
    if (!lightboxId) return -1;
    return filtered.findIndex((i) => i.id === lightboxId);
  }, [filtered, lightboxId]);

  const lightboxItem = useMemo(() => {
    if (!lightboxId) return null;
    if (lightboxIndex >= 0) return filtered[lightboxIndex] ?? null;
    return (items ?? []).find((i) => i.id === lightboxId) ?? null;
  }, [lightboxId, lightboxIndex, filtered, items]);

  const handleResetFilters = useCallback(() => {
    setSelectedCategory('ALL');
    setStatusFilter('all');
    setSortBy('order_asc');
    setQuery('');
  }, []);

  const handleToggleSelectMode = useCallback(() => {
    setSelectMode((prev) => {
      if (prev) setSelectedIds([]);
      return !prev;
    });
  }, []);

  const handleToggleSelect = useCallback((id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((itemId) => itemId !== id) : [...prev, id]
    );
  }, []);

  const handleSelectAllFiltered = useCallback(() => {
    const visibleIds = filtered.map((i) => i.id);
    const allSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedSet.has(id));
    if (allSelected) {
      const visibleSet = new Set(visibleIds);
      setSelectedIds((prev) => prev.filter((id) => !visibleSet.has(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
    }
  }, [filtered, selectedSet]);

  const handleOpenCreate = useCallback(() => {
    setFormState({ open: true, item: null });
  }, []);

  const handleOpenEdit = useCallback((item: GalleryItem) => {
    setFormState({ open: true, item });
  }, []);

  const handleCloseForm = useCallback(() => {
    setFormState((prev) => ({ ...prev, open: false }));
  }, []);

  const handleFormSaved = useCallback(
    async (msg: string) => {
      setFormState((prev) => ({ ...prev, open: false }));
      toastRef.current.success(msg);
      await fetchGallery(true);
    },
    [fetchGallery]
  );

  const handleCopyUrl = useCallback(async (item: GalleryItem) => {
    const url = item.image_url?.trim();
    if (!url) {
      toastRef.current.error('URL gambar kosong');
      return;
    }
    const ok = await copyTextSafe(url);
    if (!ok) {
      toastRef.current.error('Gagal menyalin URL gambar');
      return;
    }
    setCopiedId(item.id);
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    copyTimerRef.current = setTimeout(() => setCopiedId(null), 1800);
    toastRef.current.success('URL gambar disalin');
  }, []);

  const handleToggleFeatured = useCallback(
    async (item: GalleryItem) => {
      setBusy({ id: item.id, action: 'featured' });
      try {
        await apiFetch(`/api/admin/gallery/${item.id}`, {
          method: 'PUT',
          body: JSON.stringify({ is_featured: !item.is_featured }),
        });
        if (!mountedRef.current) return;
        toastRef.current.success(
          !item.is_featured ? 'Ditandai sebagai Foto Unggulan' : 'Status unggulan dilepas'
        );
        await fetchGallery(true);
      } catch (e) {
        if (!mountedRef.current) return;
        toastRef.current.error(errorMessage(e));
      } finally {
        if (mountedRef.current) setBusy(null);
      }
    },
    [fetchGallery]
  );

  const handleToggleActive = useCallback(
    async (item: GalleryItem) => {
      setBusy({ id: item.id, action: 'toggle' });
      try {
        await apiFetch(`/api/admin/gallery/${item.id}`, {
          method: 'PUT',
          body: JSON.stringify({ is_active: !item.is_active }),
        });
        if (!mountedRef.current) return;
        toastRef.current.success(
          item.is_active ? 'Foto disembunyikan dari publik' : 'Foto ditampilkan ke publik'
        );
        await fetchGallery(true);
      } catch (e) {
        if (!mountedRef.current) return;
        toastRef.current.error(errorMessage(e));
      } finally {
        if (mountedRef.current) setBusy(null);
      }
    },
    [fetchGallery]
  );

  const handleNudgeOrder = useCallback(
    async (item: GalleryItem, delta: number) => {
      const nextOrder = toSafeInt(item.sort_order) + delta;
      setBusy({ id: item.id, action: 'order' });
      try {
        await apiFetch(`/api/admin/gallery/${item.id}`, {
          method: 'PUT',
          body: JSON.stringify({ sort_order: nextOrder }),
        });
        if (!mountedRef.current) return;
        toastRef.current.success(`Urutan diubah ke #${nextOrder}`);
        await fetchGallery(true);
      } catch (e) {
        if (!mountedRef.current) return;
        toastRef.current.error(errorMessage(e));
      } finally {
        if (mountedRef.current) setBusy(null);
      }
    },
    [fetchGallery]
  );

  const handleBulkToggleActive = useCallback(
    async (nextActive: boolean) => {
      if (!items || activeSelectedIds.length === 0) return;
      const targets = items.filter(
        (i) => selectedSet.has(i.id) && i.is_active !== nextActive
      );
      if (targets.length === 0) {
        toastRef.current.success(
          nextActive ? 'Semua foto terpilih sudah tampil' : 'Semua foto terpilih sudah tersembunyi'
        );
        return;
      }

      setBulkBusy(true);
      try {
        const results = await Promise.allSettled(
          targets.map((target) =>
            apiFetch(`/api/admin/gallery/${target.id}`, {
              method: 'PUT',
              body: JSON.stringify({ is_active: nextActive }),
            })
          )
        );
        if (!mountedRef.current) return;

        const failedIds: string[] = [];
        let okCount = 0;
        results.forEach((res, idx) => {
          if (res.status === 'fulfilled') okCount += 1;
          else failedIds.push(targets[idx].id);
        });

        if (okCount > 0) {
          toastRef.current.success(
            nextActive
              ? `${okCount} foto ditampilkan ke publik`
              : `${okCount} foto disembunyikan`
          );
        }
        if (failedIds.length > 0) {
          toastRef.current.error(`${failedIds.length} foto gagal diperbarui`);
          setSelectedIds(failedIds);
        } else {
          setSelectedIds([]);
          setSelectMode(false);
        }
        await fetchGallery(true);
      } finally {
        if (mountedRef.current) setBulkBusy(false);
      }
    },
    [items, activeSelectedIds.length, selectedSet, fetchGallery]
  );

  const handleRequestBulkDelete = useCallback(() => {
    if (!items || activeSelectedIds.length === 0) return;
    const targets = items.filter((i) => selectedSet.has(i.id));
    if (targets.length > 0) setDeleteTarget({ mode: 'bulk', items: targets });
  }, [items, activeSelectedIds.length, selectedSet]);

  const handleConfirmDelete = useCallback(async () => {
    if (!deleteTarget) return;

    if (deleteTarget.mode === 'single') {
      const target = deleteTarget.item;
      setBusy({ id: target.id, action: 'delete' });
      try {
        await apiFetch(`/api/admin/gallery/${target.id}`, { method: 'DELETE' });
        if (!mountedRef.current) return;
        setDeleteTarget(null);
        if (lightboxId === target.id) setLightboxId(null);
        setSelectedIds((prev) => prev.filter((id) => id !== target.id));
        toastRef.current.success('Foto dihapus dari galeri');
        await fetchGallery(true);
      } catch (e) {
        if (!mountedRef.current) return;
        toastRef.current.error(errorMessage(e));
      } finally {
        if (mountedRef.current) setBusy(null);
      }
      return;
    }

    const targets = deleteTarget.items;
    setBulkBusy(true);
    try {
      const results = await Promise.allSettled(
        targets.map((target) =>
          apiFetch(`/api/admin/gallery/${target.id}`, { method: 'DELETE' })
        )
      );
      if (!mountedRef.current) return;

      const failedIds: string[] = [];
      const removedIds = new Set<string>();
      results.forEach((res, idx) => {
        if (res.status === 'fulfilled') removedIds.add(targets[idx].id);
        else failedIds.push(targets[idx].id);
      });

      setDeleteTarget(null);
      if (lightboxId && removedIds.has(lightboxId)) setLightboxId(null);

      if (removedIds.size > 0) {
        toastRef.current.success(`${removedIds.size} foto dihapus dari galeri`);
      }
      if (failedIds.length > 0) {
        toastRef.current.error(`${failedIds.length} foto gagal dihapus`);
        setSelectedIds(failedIds);
      } else {
        setSelectedIds([]);
        setSelectMode(false);
      }
      await fetchGallery(true);
    } finally {
      if (mountedRef.current) setBulkBusy(false);
    }
  }, [deleteTarget, lightboxId, fetchGallery]);

  const handlePrevLightbox = useCallback(() => {
    if (filtered.length <= 1 || lightboxIndex < 0) return;
    const prevIdx = (lightboxIndex - 1 + filtered.length) % filtered.length;
    setLightboxId(filtered[prevIdx].id);
  }, [filtered, lightboxIndex]);

  const handleNextLightbox = useCallback(() => {
    if (filtered.length <= 1 || lightboxIndex < 0) return;
    const nextIdx = (lightboxIndex + 1) % filtered.length;
    setLightboxId(filtered[nextIdx].id);
  }, [filtered, lightboxIndex]);

  if (loading && items === null) {
    return <GallerySkeleton />;
  }

  const allFilteredSelected =
    filtered.length > 0 && filtered.every((item) => selectedSet.has(item.id));

  const contentKey =
    items === null && error
      ? 'load-error'
      : filtered.length === 0
        ? `empty-${selectedCategory}-${statusFilter}`
        : `grid-${selectedCategory}-${statusFilter}-${sortBy}`;

  return (
    <MotionConfig reducedMotion="user">
      <div className="container-page space-y-5 py-5 pb-28 sm:py-6 lg:pb-10">
        {/* Header Kompak */}
        <motion.header
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, ease: EASE_OUT }}
          className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between"
        >
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2">
              <span className="size-1.5 rounded-full bg-[#F5C242]" aria-hidden="true" />
              <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#B8890D] dark:text-[#F5C242]">
                Dokumentasi Toko
              </span>
            </div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-[#141A21] dark:text-white">
              Galeri Warung
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {stats.total > 0 && (
              <motion.button
                type="button"
                whileTap={{ scale: 0.96 }}
                onClick={handleToggleSelectMode}
                aria-pressed={selectMode}
                className={`inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition-colors ${
                  selectMode
                    ? 'border-[#F5C242] bg-[#F5C242]/15 text-[#141A21] dark:text-[#F5C242]'
                    : 'border-black/[0.08] bg-white text-slate-700 hover:bg-[#F7F8FA] hover:text-[#141A21] dark:border-white/[0.08] dark:bg-[#141B22] dark:text-slate-300 dark:hover:bg-[#1E2732] dark:hover:text-white'
                }`}
              >
                {selectMode ? <CheckSquare className="size-3.5" /> : <Square className="size-3.5" />}
                <span>{selectMode ? 'Selesai' : 'Pilih'}</span>
              </motion.button>
            )}

            <motion.button
              type="button"
              whileTap={refreshing ? undefined : { scale: 0.94 }}
              disabled={refreshing}
              onClick={() => fetchGallery(true)}
              title="Muat ulang galeri"
              aria-label="Muat ulang galeri"
              className="grid size-9 cursor-pointer place-items-center rounded-full border border-black/[0.08] bg-white text-slate-600 transition-colors hover:bg-[#F7F8FA] hover:text-[#141A21] disabled:opacity-50 dark:border-white/[0.08] dark:bg-[#141B22] dark:text-slate-300 dark:hover:bg-[#1E2732] dark:hover:text-white"
            >
              <RefreshCw className={`size-4 ${refreshing ? 'animate-spin' : ''}`} />
            </motion.button>

            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              onClick={handleOpenCreate}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full bg-[#F5C242] px-4 text-xs font-bold text-[#141A21] transition-colors hover:bg-[#E8B32E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C242]/60"
            >
              <Plus className="size-3.5" />
              <span>Upload Foto</span>
            </motion.button>
          </div>
        </motion.header>

        {/* Error Banner */}
        <AnimatePresence>
          {error && (
            <motion.div
              key="gallery-error"
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              role="alert"
              className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-rose-500/20 bg-rose-500/[0.08] px-4 py-2.5 text-xs text-rose-700 sm:text-sm dark:border-rose-400/20 dark:bg-rose-500/10 dark:text-rose-300"
            >
              <span className="flex items-center gap-2">
                <AlertCircle className="size-4 shrink-0" />
                <span>{error}</span>
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => fetchGallery(true)}
                  className="cursor-pointer rounded-full border border-rose-500/30 bg-white px-3 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-50 dark:border-rose-400/30 dark:bg-[#1E2732] dark:text-rose-300"
                >
                  Coba lagi
                </button>
                <button
                  type="button"
                  onClick={() => setError(null)}
                  aria-label="Tutup pesan error"
                  className="grid size-6 cursor-pointer place-items-center rounded-full text-rose-700 hover:bg-rose-500/15 dark:text-rose-300"
                >
                  <X className="size-3.5" />
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* 4 Kartu KPI Interaktif */}
        {items !== null && (
          <section
            aria-label="Ringkasan galeri warung"
            className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4"
          >
            <button
              type="button"
              onClick={handleResetFilters}
              className={`flex cursor-pointer flex-col justify-between rounded-2xl border p-3.5 text-left transition-all duration-200 hover:-translate-y-0.5 ${
                selectedCategory === 'ALL' && statusFilter === 'all'
                  ? 'border-[#F5C242] bg-[#F5C242]/[0.05] dark:border-[#F5C242] dark:bg-[#F5C242]/[0.08]'
                  : 'border-black/[0.06] bg-white dark:border-white/[0.08] dark:bg-[#141B22]'
              }`}
            >
              <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">
                Total Foto
              </span>
              <p className="mt-1 font-mono text-xl font-bold tabular-nums text-[#141A21] dark:text-white">
                {stats.total}
              </p>
              <span className="mt-1 font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                {categories.length} kategori · Grid 5
              </span>
            </button>

            <button
              type="button"
              onClick={() =>
                setStatusFilter((prev) => (prev === 'active' ? 'all' : 'active'))
              }
              aria-pressed={statusFilter === 'active'}
              className={`flex cursor-pointer flex-col justify-between rounded-2xl border p-3.5 text-left transition-all duration-200 hover:-translate-y-0.5 ${
                statusFilter === 'active'
                  ? 'border-[#F5C242] bg-[#F5C242]/[0.05] dark:border-[#F5C242] dark:bg-[#F5C242]/[0.08]'
                  : 'border-black/[0.06] bg-white dark:border-white/[0.08] dark:bg-[#141B22]'
              }`}
            >
              <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">
                Tampil Publik
              </span>
              <p className="mt-1 font-mono text-xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                {stats.activeCount}
              </p>
              <span className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                Aktif di halaman Galeri
              </span>
            </button>

            <button
              type="button"
              onClick={() =>
                setStatusFilter((prev) => (prev === 'featured' ? 'all' : 'featured'))
              }
              aria-pressed={statusFilter === 'featured'}
              className={`flex cursor-pointer flex-col justify-between rounded-2xl border p-3.5 text-left transition-all duration-200 hover:-translate-y-0.5 ${
                statusFilter === 'featured'
                  ? 'border-[#F5C242] bg-[#F5C242]/[0.05] dark:border-[#F5C242] dark:bg-[#F5C242]/[0.08]'
                  : 'border-black/[0.06] bg-white dark:border-white/[0.08] dark:bg-[#141B22]'
              }`}
            >
              <div className="flex w-full items-center justify-between gap-2">
                <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">
                  Unggulan
                </span>
                <Star className="size-3.5 fill-[#F5C242] text-[#B8890D] dark:text-[#F5C242]" />
              </div>
              <p className="mt-1 font-mono text-xl font-bold tabular-nums text-[#B8890D] dark:text-[#F5C242]">
                {stats.featuredCount}
              </p>
              <span className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                Spotlight ukuran besar
              </span>
            </button>

            <button
              type="button"
              onClick={() =>
                setStatusFilter((prev) => (prev === 'hidden' ? 'all' : 'hidden'))
              }
              aria-pressed={statusFilter === 'hidden'}
              className={`flex cursor-pointer flex-col justify-between rounded-2xl border p-3.5 text-left transition-all duration-200 hover:-translate-y-0.5 ${
                statusFilter === 'hidden'
                  ? 'border-[#F5C242] bg-[#F5C242]/[0.05] dark:border-[#F5C242] dark:bg-[#F5C242]/[0.08]'
                  : 'border-black/[0.06] bg-white dark:border-white/[0.08] dark:bg-[#141B22]'
              }`}
            >
              <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">
                Disembunyikan
              </span>
              <p className="mt-1 font-mono text-xl font-bold tabular-nums text-[#141A21] dark:text-white">
                {stats.hiddenCount}
              </p>
              <span className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                {stats.hiddenCount === 0 ? 'Tidak ada arsip' : 'Hanya terlihat di admin'}
              </span>
            </button>
          </section>
        )}

        {/* Toolbar Filter Kategori, Cari, Status & Sort */}
        <section
          aria-label="Filter dan pencarian galeri"
          className="space-y-2.5 rounded-2xl border border-black/[0.06] bg-white p-3 dark:border-white/[0.08] dark:bg-[#141B22]"
        >
          <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
            {/* Search */}
            <div className="relative flex-1 lg:max-w-xs">
              <label htmlFor={searchId} className="sr-only">
                Cari judul atau keterangan foto
              </label>
              <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
              <input
                id={searchId}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Cari judul, kategori, atau keterangan…"
                className="h-9 w-full rounded-full border border-black/[0.06] bg-[#F7F8FA] pl-8.5 pr-7 text-xs text-[#141A21] outline-none placeholder:text-slate-400 focus:border-[#F5C242] focus:ring-2 focus:ring-[#F5C242]/20 dark:border-white/[0.08] dark:bg-[#171F28] dark:text-white dark:placeholder:text-slate-500"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Hapus pencarian"
                  className="absolute right-2 top-1/2 grid size-5 -translate-y-1/2 cursor-pointer place-items-center rounded-full text-slate-400 hover:text-[#141A21] dark:text-slate-500 dark:hover:text-white"
                >
                  <X className="size-3" />
                </button>
              )}
            </div>

            {/* Status, Sort & Reset */}
            <div className="flex flex-wrap items-center gap-2">
              <label htmlFor={statusId} className="sr-only">
                Filter status foto
              </label>
              <select
                id={statusId}
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
                className="h-9 cursor-pointer rounded-full border border-black/[0.06] bg-[#F7F8FA] px-3 text-xs font-medium text-[#141A21] outline-none [color-scheme:light] focus:border-[#F5C242] dark:border-white/[0.08] dark:bg-[#171F28] dark:text-white dark:[color-scheme:dark]"
              >
                {STATUS_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>

              <div className="relative">
                <label htmlFor={sortId} className="sr-only">
                  Urutkan foto
                </label>
                <ArrowUpDown className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
                <select
                  id={sortId}
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortOption)}
                  className="h-9 cursor-pointer rounded-full border border-black/[0.06] bg-[#F7F8FA] pl-8 pr-3 text-xs font-medium text-[#141A21] outline-none [color-scheme:light] focus:border-[#F5C242] dark:border-white/[0.08] dark:bg-[#171F28] dark:text-white dark:[color-scheme:dark]"
                >
                  {SORT_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              {hasActiveFilter && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="inline-flex h-9 cursor-pointer items-center gap-1 rounded-full border border-black/[0.08] bg-white px-3 text-xs font-semibold text-slate-600 hover:text-[#141A21] dark:border-white/[0.08] dark:bg-[#1E2732] dark:text-slate-300 dark:hover:text-white"
                >
                  <RotateCcw className="size-3" />
                  <span>Reset</span>
                </button>
              )}
            </div>
          </div>

          {/* Pill Kategori dengan layoutId spring */}
          <div className="-mx-0.5 max-w-full overflow-x-auto px-0.5">
            <div className="inline-flex min-w-max items-center gap-0.5 rounded-full border border-black/[0.06] bg-[#F7F8FA] p-0.5 dark:border-white/[0.08] dark:bg-[#0F1419]">
              {['ALL', ...categories].map((cat) => {
                const active = selectedCategory === cat;
                const label = cat === 'ALL' ? 'Semua' : cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={`relative inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-semibold transition-colors ${
                      active
                        ? 'text-[#141A21]'
                        : 'text-slate-600 hover:text-[#141A21] dark:text-slate-400 dark:hover:text-white'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="gallery-cat-pill"
                        transition={PILL_SPRING}
                        className="absolute inset-0 rounded-full bg-[#F5C242]"
                      />
                    )}
                    <span className="relative z-10">{label}</span>
                    <span
                      className={`relative z-10 font-mono text-[10px] font-bold tabular-nums ${
                        active ? 'text-[#141A21]/75' : 'text-slate-400 dark:text-slate-500'
                      }`}
                    >
                      {countByCat(cat)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Bar Aksi Massal (muncul saat mode Pilih aktif) */}
        <AnimatePresence>
          {selectMode && (
            <motion.div
              key="bulk-bar"
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18, ease: EASE_OUT }}
              className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#F5C242]/45 bg-[#F5C242]/[0.08] px-3.5 py-2.5 dark:border-[#F5C242]/35 dark:bg-[#F5C242]/[0.1]"
            >
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={bulkBusy || filtered.length === 0}
                  onClick={handleSelectAllFiltered}
                  className="inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-full border border-black/[0.08] bg-white px-2.5 text-[11px] font-semibold text-[#141A21] disabled:opacity-45 dark:border-white/[0.1] dark:bg-[#141B22] dark:text-white"
                >
                  {allFilteredSelected ? (
                    <CheckSquare className="size-3 text-[#B8890D] dark:text-[#F5C242]" />
                  ) : (
                    <Square className="size-3 text-slate-400" />
                  )}
                  <span>{allFilteredSelected ? 'Batal semua' : 'Pilih tampil'}</span>
                </button>
                <span className="font-mono text-xs font-bold tabular-nums text-[#141A21] dark:text-white">
                  {activeSelectedIds.length} dipilih
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  disabled={bulkBusy || activeSelectedIds.length === 0}
                  onClick={() => handleBulkToggleActive(true)}
                  className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-full border border-black/[0.08] bg-white px-2.5 text-[11px] font-semibold text-[#141A21] disabled:opacity-45 dark:border-white/[0.1] dark:bg-[#141B22] dark:text-white"
                >
                  {bulkBusy ? <Loader2 className="size-3 animate-spin" /> : <Eye className="size-3" />}
                  <span>Tampilkan</span>
                </button>
                <button
                  type="button"
                  disabled={bulkBusy || activeSelectedIds.length === 0}
                  onClick={() => handleBulkToggleActive(false)}
                  className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-full border border-black/[0.08] bg-white px-2.5 text-[11px] font-semibold text-[#141A21] disabled:opacity-45 dark:border-white/[0.1] dark:bg-[#141B22] dark:text-white"
                >
                  <EyeOff className="size-3" />
                  <span>Sembunyikan</span>
                </button>
                <button
                  type="button"
                  disabled={bulkBusy || activeSelectedIds.length === 0}
                  onClick={handleRequestBulkDelete}
                  className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-full bg-rose-600 px-3 text-[11px] font-bold text-white hover:bg-rose-700 disabled:opacity-45"
                >
                  <Trash2 className="size-3" />
                  <span>Hapus</span>
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Konten Grid 5 Kolom */}
        <AnimatePresence mode="wait">
          {items === null && error ? (
            <motion.div
              key={contentKey}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              className="flex flex-col items-center justify-center rounded-3xl border border-black/[0.06] bg-white px-6 py-14 text-center dark:border-white/[0.08] dark:bg-[#141B22]"
            >
              <AlertCircle className="size-8 text-rose-500 dark:text-rose-400" />
              <p className="mt-3 font-display text-sm font-bold text-[#141A21] dark:text-white">
                Data galeri belum bisa dimuat
              </p>
              <button
                type="button"
                onClick={() => fetchGallery(true)}
                className="mt-4 inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full bg-[#F5C242] px-4 text-xs font-bold text-[#141A21] hover:bg-[#E8B32E]"
              >
                <RefreshCw className="size-3.5" />
                <span>Coba lagi</span>
              </button>
            </motion.div>
          ) : filtered.length === 0 ? (
            <motion.div
              key={contentKey}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              className="flex flex-col items-center justify-center rounded-3xl border border-black/[0.06] bg-white px-6 py-14 text-center dark:border-white/[0.08] dark:bg-[#141B22]"
            >
              <span className="grid size-11 place-items-center rounded-2xl bg-[#F5C242]/15 text-[#B8890D] dark:text-[#F5C242]">
                <ImagePlus className="size-5" />
              </span>
              <p className="mt-3 font-display text-sm font-bold tracking-tight text-[#141A21] dark:text-white">
                {stats.total === 0
                  ? 'Belum ada foto di galeri'
                  : 'Tidak ada foto yang cocok'}
              </p>
              <p className="mt-1 max-w-sm text-xs text-slate-500 dark:text-slate-400">
                {stats.total === 0
                  ? 'Unggah foto suasana warung, produk, rak barang, atau area BBM agar tampil di galeri publik.'
                  : 'Coba ubah kategori, kata kunci, atau reset filter aktif.'}
              </p>
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                {hasActiveFilter && (
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border border-black/[0.08] bg-[#F7F8FA] px-3.5 text-xs font-semibold text-[#141A21] dark:border-white/[0.08] dark:bg-[#1E2732] dark:text-white"
                  >
                    <RotateCcw className="size-3" />
                    <span>Reset filter</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleOpenCreate}
                  className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full bg-[#F5C242] px-3.5 text-xs font-bold text-[#141A21] hover:bg-[#E8B32E]"
                >
                  <Plus className="size-3" />
                  <span>Upload Foto</span>
                </button>
              </div>
            </motion.div>
          ) : (
            <motion.ul
              key={contentKey}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2, ease: EASE_OUT }}
              aria-label="Daftar foto galeri"
              className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5"
            >
              {filtered.map((item) => (
                <GalleryCard
                  key={item.id}
                  item={item}
                  selectMode={selectMode}
                  selected={selectedSet.has(item.id)}
                  busy={busy}
                  bulkBusy={bulkBusy}
                  onToggleSelect={handleToggleSelect}
                  onOpenPreview={setLightboxId}
                  onEdit={handleOpenEdit}
                  onToggleFeatured={handleToggleFeatured}
                  onToggleActive={handleToggleActive}
                  onRequestDelete={(target) => setDeleteTarget({ mode: 'single', item: target })}
                />
              ))}
            </motion.ul>
          )}
        </AnimatePresence>

        {/* Catatan Singkat */}
        <p className="flex items-center gap-1.5 px-1 text-[11px] text-slate-500 dark:text-slate-400">
          <Info className="size-3 shrink-0 text-[#B8890D] dark:text-[#F5C242]" aria-hidden="true" />
          <span>
            Klik foto untuk pratinjau penuh, salin URL, dan geser urutan tampil (<span className="font-mono">#</span> kecil tampil lebih awal). Gunakan <strong className="font-semibold text-[#141A21] dark:text-slate-200">Pilih</strong> untuk ubah banyak foto sekaligus.
          </span>
        </p>

        {/* Lightbox Pratinjau Foto */}
        <AnimatePresence>
          {lightboxItem && (
            <GalleryLightbox
              item={lightboxItem}
              currentIndex={lightboxIndex}
              totalCount={filtered.length}
              copiedUrl={copiedId === lightboxItem.id}
              busy={busy}
              keyboardEnabled={!formState.open && !deleteTarget}
              onClose={() => setLightboxId(null)}
              onPrev={handlePrevLightbox}
              onNext={handleNextLightbox}
              onCopyUrl={handleCopyUrl}
              onNudgeOrder={handleNudgeOrder}
              onEdit={handleOpenEdit}
              onToggleFeatured={handleToggleFeatured}
              onToggleActive={handleToggleActive}
              onRequestDelete={(target) => setDeleteTarget({ mode: 'single', item: target })}
            />
          )}
        </AnimatePresence>

        {/* Modal Form Upload / Edit */}
        <AnimatePresence>
          {formState.open && (
            <GalleryFormModal
              key={formState.item ? formState.item.id : 'new-gallery'}
              initialItem={formState.item}
              categories={categories}
              defaultCategory={
                selectedCategory !== 'ALL' ? selectedCategory : categories[0] || 'Warung'
              }
              suggestedSortOrder={suggestedSortOrder}
              onClose={handleCloseForm}
              onSaved={handleFormSaved}
            />
          )}
        </AnimatePresence>

        {/* Modal Konfirmasi Hapus */}
        <AnimatePresence>
          {deleteTarget && (
            <DeleteGalleryModal
              key={
                deleteTarget.mode === 'single'
                  ? `del-${deleteTarget.item.id}`
                  : `del-bulk-${deleteTarget.items.length}`
              }
              target={deleteTarget}
              deleting={
                bulkBusy ||
                (deleteTarget.mode === 'single' &&
                  busy?.id === deleteTarget.item.id &&
                  busy.action === 'delete')
              }
              onCancel={() => setDeleteTarget(null)}
              onConfirm={handleConfirmDelete}
            />
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}