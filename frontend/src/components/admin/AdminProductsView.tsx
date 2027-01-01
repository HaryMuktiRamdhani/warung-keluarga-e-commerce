'use client';

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ComponentType,
} from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import {
  AlertCircle,
  AlertTriangle,
  ArrowUpDown,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  ImageOff,
  LayoutGrid,
  List,
  Loader2,
  Package,
  PackageX,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Tag,
  Trash2,
  X,
  ZoomIn,
} from 'lucide-react';
import { ProductFormModal } from './ProductFormModal';
import { ExportReportModal } from './ExportReportModal';
import { useToast } from '@/components/providers/ToastProvider';
import { apiFetch, errorMessage } from '@/lib/api';
import { formatRupiah } from '@/lib/format';
import { LOW_STOCK_THRESHOLD } from '@/lib/constants';
import type { Product } from '@/lib/types';

type StatusFilter = 'all' | 'active' | 'low' | 'out' | 'inactive';
type SortOption =
  | 'default'
  | 'name_asc'
  | 'name_desc'
  | 'price_asc'
  | 'price_desc'
  | 'stock_asc'
  | 'stock_desc';
type ViewMode = 'grid' | 'table';
type BusyState = { id: string; action: 'toggle' | 'delete' } | null;

const EASE_OUT = [0.22, 1, 0.36, 1] as const;
const PILL_SPRING = { type: 'spring', stiffness: 460, damping: 36 } as const;
const PAGE_SIZE_OPTIONS = [20, 40, 60] as const;

const DEFAULT_CATEGORIES = [
  'Makanan',
  'Minuman',
  'Sembako',
  'Kebutuhan Harian',
  'Lauk Pauk',
];

const STATUS_TABS: ReadonlyArray<{ id: StatusFilter; label: string }> = [
  { id: 'all', label: 'Semua' },
  { id: 'active', label: 'Aktif' },
  { id: 'low', label: 'Menipis' },
  { id: 'out', label: 'Habis' },
  { id: 'inactive', label: 'Nonaktif' },
];

const SORT_OPTIONS: ReadonlyArray<{ value: SortOption; label: string }> = [
  { value: 'default', label: 'Urutan Default' },
  { value: 'name_asc', label: 'Nama (A–Z)' },
  { value: 'name_desc', label: 'Nama (Z–A)' },
  { value: 'price_asc', label: 'Harga Terendah' },
  { value: 'price_desc', label: 'Harga Tertinggi' },
  { value: 'stock_asc', label: 'Stok Terendah' },
  { value: 'stock_desc', label: 'Stok Tertinggi' },
];

function toSafeNumber(value: number | string | null | undefined): number {
  const num = Number(value);
  return Number.isFinite(num) ? num : 0;
}

function getSafeName(product: Product): string {
  return typeof product.name === 'string' && product.name.trim()
    ? product.name.trim()
    : 'Produk Tanpa Nama';
}

function getSafeCategory(product: Product): string {
  return typeof product.category === 'string' && product.category.trim()
    ? product.category.trim()
    : 'Lainnya';
}

function getSafeUnit(product: Product): string {
  return typeof product.unit === 'string' && product.unit.trim()
    ? product.unit.trim()
    : 'pcs';
}

function getSafeImageUrl(url: string | null | undefined): string | null {
  const trimmed = typeof url === 'string' ? url.trim() : '';
  if (!trimmed) return null;
  if (/^(https?:\/\/|\/|blob:)/i.test(trimmed)) return trimmed;
  return null;
}

function isBbmProduct(p: Product): boolean {
  const category = (typeof p.category === 'string' ? p.category : '').toLowerCase();
  const name = (typeof p.name === 'string' ? p.name : '').toLowerCase();
  return (
    category.includes('bbm') ||
    name.includes('pertalite') ||
    name.includes('pertamax')
  );
}

function getProductStockState(product: Product): 'inactive' | 'out' | 'low' | 'ok' {
  if (!product.is_active) return 'inactive';
  const stock = toSafeNumber(product.stock);
  if (stock <= 0) return 'out';
  if (stock < LOW_STOCK_THRESHOLD) return 'low';
  return 'ok';
}

function getExportStatusLabel(product: Product): string {
  const state = getProductStockState(product);
  if (state === 'inactive') return 'Nonaktif';
  if (state === 'out') return 'Habis';
  if (state === 'low') return 'Menipis';
  return 'Aman';
}

function getStatusTabLabel(status: StatusFilter): string {
  const found = STATUS_TABS.find((tab) => tab.id === status);
  return found ? found.label : 'Semua';
}

function matchesStatusFilter(product: Product, filter: StatusFilter): boolean {
  if (filter === 'all') return true;
  if (filter === 'active') return Boolean(product.is_active);
  if (filter === 'inactive') return !product.is_active;
  const stock = toSafeNumber(product.stock);
  if (filter === 'out') return Boolean(product.is_active) && stock <= 0;
  return Boolean(product.is_active) && stock > 0 && stock < LOW_STOCK_THRESHOLD;
}

interface ProductImageProps {
  src: string | null | undefined;
  alt: string;
  className?: string;
  iconClassName?: string;
  eager?: boolean;
}

function ProductImage({
  src,
  alt,
  className = 'size-full object-contain',
  iconClassName = 'size-8',
  eager = false,
}: ProductImageProps) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const safeUrl = getSafeImageUrl(src);

  if (!safeUrl || failedUrl === safeUrl) {
    return (
      <div
        className="grid size-full place-items-center text-slate-300 dark:text-slate-600"
        aria-hidden="true"
      >
        <ImageOff className={iconClassName} />
      </div>
    );
  }

  return (
    /* eslint-disable-next-line @next/next/no-img-element */
    <img
      src={safeUrl}
      alt={alt}
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailedUrl(safeUrl)}
      className={className}
    />
  );
}

function ProductsSkeleton() {
  return (
    <div
      className="container-page space-y-5 py-6 pb-28 sm:space-y-6 sm:py-8 lg:pb-12"
      aria-busy="true"
      aria-label="Memuat katalog produk warung"
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2.5">
          <div className="h-3.5 w-36 animate-pulse rounded-full bg-slate-200 dark:bg-[#1E2732]" />
          <div className="h-8 w-64 animate-pulse rounded-xl bg-slate-200 dark:bg-[#1E2732]" />
          <div className="h-4 w-80 max-w-full animate-pulse rounded-lg bg-slate-200/80 dark:bg-[#171F28]" />
        </div>
        <div className="flex gap-2">
          <div className="size-10 animate-pulse rounded-full bg-slate-200 dark:bg-[#1E2732]" />
          <div className="h-10 w-28 animate-pulse rounded-full bg-slate-200 dark:bg-[#1E2732]" />
          <div className="h-10 w-36 animate-pulse rounded-full bg-slate-200 dark:bg-[#1E2732]" />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {[0, 1, 2, 3].map((idx) => (
          <div
            key={idx}
            className="rounded-2xl border border-black/[0.06] bg-white p-4 dark:border-white/[0.08] dark:bg-[#141B22]"
          >
            <div className="flex items-start justify-between gap-2.5">
              <div className="space-y-2">
                <div className="h-3 w-20 animate-pulse rounded bg-slate-200 dark:bg-[#1E2732]" />
                <div className="h-7 w-16 animate-pulse rounded-lg bg-slate-200 dark:bg-[#1E2732]" />
                <div className="h-3 w-24 animate-pulse rounded bg-slate-200/70 dark:bg-[#171F28]" />
              </div>
              <div className="size-9 animate-pulse rounded-xl bg-slate-200 dark:bg-[#1E2732]" />
            </div>
          </div>
        ))}
      </div>

      <div className="space-y-4 rounded-3xl border border-black/[0.06] bg-white p-4 sm:p-5 dark:border-white/[0.08] dark:bg-[#141B22]">
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
          <div className="h-10 animate-pulse rounded-2xl bg-[#F7F8FA] lg:col-span-6 dark:bg-[#171F28]" />
          <div className="h-10 animate-pulse rounded-2xl bg-[#F7F8FA] lg:col-span-4 dark:bg-[#171F28]" />
          <div className="h-10 animate-pulse rounded-full bg-[#F7F8FA] lg:col-span-2 dark:bg-[#171F28]" />
        </div>
        <div className="flex gap-2 overflow-hidden border-t border-black/[0.06] pt-3 dark:border-white/[0.08]">
          {[0, 1, 2, 3, 4].map((idx) => (
            <div
              key={idx}
              className="h-8 w-24 shrink-0 animate-pulse rounded-full bg-[#F7F8FA] dark:bg-[#171F28]"
            />
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
        {Array.from({ length: 10 }).map((_, idx) => (
          <div
            key={idx}
            className="overflow-hidden rounded-2xl border border-black/[0.06] bg-white dark:border-white/[0.08] dark:bg-[#141B22]"
          >
            <div className="aspect-[5/4] w-full animate-pulse bg-[#F7F8FA] dark:bg-[#171F28]" />
            <div className="space-y-2.5 p-3">
              <div className="h-3.5 w-4/5 animate-pulse rounded bg-slate-200 dark:bg-[#1E2732]" />
              <div className="h-3 w-1/2 animate-pulse rounded bg-slate-200/70 dark:bg-[#171F28]" />
              <div className="h-11 animate-pulse rounded-xl bg-[#F7F8FA] dark:bg-[#171F28]" />
              <div className="flex gap-1.5 pt-1">
                <div className="h-8 flex-1 animate-pulse rounded-full bg-slate-200 dark:bg-[#1E2732]" />
                <div className="size-8 animate-pulse rounded-full bg-slate-200 dark:bg-[#1E2732]" />
                <div className="size-8 animate-pulse rounded-full bg-slate-200 dark:bg-[#1E2732]" />
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

interface KpiCardProps {
  label: string;
  value: number;
  helper: string;
  icon: ComponentType<{ className?: string }>;
  tone: 'accent' | 'warning' | 'danger' | 'neutral';
  index: number;
  active: boolean;
  onClick: () => void;
}

const KPI_ICON_TONES: Record<KpiCardProps['tone'], string> = {
  accent: 'bg-[#F5C242]/15 text-[#B8890D] dark:bg-[#F5C242]/15 dark:text-[#F5C242]',
  warning: 'bg-amber-500/12 text-amber-700 dark:bg-amber-400/12 dark:text-amber-300',
  danger: 'bg-rose-500/10 text-rose-600 dark:bg-rose-400/12 dark:text-rose-300',
  neutral: 'bg-[#F7F8FA] text-slate-600 dark:bg-[#1E2732] dark:text-slate-300',
};

function KpiCard({
  label,
  value,
  helper,
  icon: Icon,
  tone,
  index,
  active,
  onClick,
}: KpiCardProps) {
  return (
    <motion.button
      type="button"
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      whileTap={{ scale: 0.98 }}
      transition={{ duration: 0.36, delay: 0.04 + index * 0.04, ease: EASE_OUT }}
      onClick={onClick}
      aria-pressed={active}
      className={`w-full cursor-pointer rounded-2xl border p-4 text-left transition-all duration-200 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C242]/60 ${
        active
          ? 'border-[#F5C242] bg-[#F5C242]/[0.06] ring-2 ring-[#F5C242]/25 dark:border-[#F5C242] dark:bg-[#F5C242]/[0.08]'
          : 'border-black/[0.06] bg-white dark:border-white/[0.08] dark:bg-[#141B22]'
      }`}
    >
      <div className="flex items-start justify-between gap-2.5">
        <div className="min-w-0 space-y-1">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400">
            {label}
          </p>
          <motion.p
            key={`${label}-${value}`}
            initial={{ opacity: 0.45, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.22, ease: EASE_OUT }}
            className={`font-mono text-xl font-bold tabular-nums sm:text-2xl ${
              tone === 'accent'
                ? 'text-[#B8890D] dark:text-[#F5C242]'
                : 'text-[#141A21] dark:text-white'
            }`}
          >
            {value}
          </motion.p>
          <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">{helper}</p>
        </div>
        <span
          className={`grid size-9 shrink-0 place-items-center rounded-xl sm:size-10 ${KPI_ICON_TONES[tone]}`}
          aria-hidden="true"
        >
          <Icon className="size-4 sm:size-[18px]" />
        </span>
      </div>
    </motion.button>
  );
}

function StockBadge({ product, compact = false }: { product: Product; compact?: boolean }) {
  const stock = toSafeNumber(product.stock);
  const state = getProductStockState(product);

  const badgeClass =
    state === 'inactive'
      ? 'border-black/[0.08] bg-slate-200/70 text-slate-600 dark:border-white/[0.08] dark:bg-[#1E2732] dark:text-slate-400'
      : state === 'out'
        ? 'border-rose-500/25 bg-rose-500/10 text-rose-700 dark:border-rose-400/25 dark:bg-rose-500/15 dark:text-rose-300'
        : state === 'low'
          ? 'border-amber-500/25 bg-amber-500/12 text-amber-700 dark:border-amber-400/25 dark:bg-amber-400/12 dark:text-amber-300'
          : 'border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:border-emerald-400/25 dark:bg-emerald-500/15 dark:text-emerald-300';

  const label =
    state === 'inactive'
      ? 'Nonaktif'
      : stock <= 0
        ? 'Habis'
        : `Stok ${stock}`;

  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 rounded-full border font-mono font-semibold tabular-nums ${
        compact ? 'px-2 py-0.5 text-[10px]' : 'px-2.5 py-0.5 text-[11px]'
      } ${badgeClass}`}
    >
      <Package className={compact ? 'size-2.5' : 'size-3'} />
      <span>{label}</span>
    </span>
  );
}

interface ProductActionProps {
  product: Product;
  busy: BusyState;
  onEdit: (p: Product) => void;
  onToggleActive: (p: Product) => void;
  onRequestDelete: (p: Product) => void;
  onPreview: (p: Product) => void;
}

interface ProductCardProps extends ProductActionProps {
  index: number;
}

function ProductGridCard({
  product,
  index,
  busy,
  onEdit,
  onToggleActive,
  onRequestDelete,
  onPreview,
}: ProductCardProps) {
  const name = getSafeName(product);
  const category = getSafeCategory(product);
  const unit = getSafeUnit(product);
  const price = toSafeNumber(product.price);
  const hasImage = Boolean(getSafeImageUrl(product.image_url));
  const isBusy = busy?.id === product.id;
  const isToggling = isBusy && busy?.action === 'toggle';
  const isDeleting = isBusy && busy?.action === 'delete';

  return (
    <motion.li
      layout="position"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.24, delay: Math.min(index * 0.02, 0.16), ease: EASE_OUT }}
      className={`flex h-full flex-col overflow-hidden rounded-2xl border border-black/[0.06] bg-white transition-all duration-200 hover:-translate-y-0.5 hover:border-black/[0.12] dark:border-white/[0.08] dark:bg-[#141B22] dark:hover:border-white/[0.16] ${
        product.is_active ? '' : 'opacity-75'
      }`}
    >
      {/* Compact Image Frame */}
      <div className="relative aspect-[5/4] w-full overflow-hidden border-b border-black/[0.06] bg-[#F7F8FA] p-2.5 dark:border-white/[0.08] dark:bg-[#171F28]">
        {hasImage ? (
          <button
            type="button"
            onClick={() => onPreview(product)}
            aria-label={`Lihat detail dan perbesar gambar ${name}`}
            className="group relative flex size-full cursor-pointer items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C242]/60"
          >
            <ProductImage
              src={product.image_url}
              alt={name}
              className="size-full object-contain transition-transform duration-300 group-hover:scale-105"
            />
            <span className="pointer-events-none absolute right-1 bottom-1 inline-flex items-center gap-1 rounded-full bg-[#141A21]/75 px-2 py-0.5 text-[10px] font-medium text-white opacity-0 transition-opacity duration-200 group-hover:opacity-100">
              <ZoomIn className="size-2.5" />
              <span>Detail</span>
            </span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onPreview(product)}
            aria-label={`Lihat detail ${name}`}
            className="flex size-full cursor-pointer items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C242]/60"
          >
            <ProductImage src={null} alt={name} />
          </button>
        )}

        {/* Top Badges */}
        <div className="pointer-events-none absolute inset-x-2 top-2 flex items-start justify-between gap-1">
          <span className="inline-flex max-w-[76%] items-center gap-1 truncate rounded-full border border-black/[0.06] bg-white/95 px-2 py-0.5 text-[10px] font-semibold text-[#141A21] dark:border-white/[0.1] dark:bg-[#0F1419]/90 dark:text-slate-200">
            <Tag className="size-2.5 shrink-0 text-[#B8890D] dark:text-[#F5C242]" />
            <span className="truncate">{category}</span>
          </span>

          {!product.is_active && (
            <span className="shrink-0 rounded-full bg-rose-600 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-white">
              Off
            </span>
          )}
        </div>
      </div>

      {/* Body */}
      <div className="flex flex-1 flex-col p-3">
        <button
          type="button"
          onClick={() => onPreview(product)}
          className="cursor-pointer text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C242]/60"
        >
          <h3 className="line-clamp-2 min-h-[2.45em] font-display text-[13px] font-bold leading-snug tracking-tight text-[#141A21] transition-colors hover:text-[#B8890D] dark:text-white dark:hover:text-[#F5C242]">
            {name}
          </h3>
        </button>

        {product.description ? (
          <p className="mt-0.5 line-clamp-1 text-[11px] text-slate-500 dark:text-slate-400">
            {product.description}
          </p>
        ) : (
          <div className="mt-0.5 h-[16.5px]" aria-hidden="true" />
        )}

        {/* Price & Stock */}
        <div className="mt-2.5 space-y-1.5 rounded-xl border border-black/[0.05] bg-[#F7F8FA] px-2.5 py-2 dark:border-white/[0.06] dark:bg-[#171F28]">
          <div className="flex items-baseline justify-between gap-1">
            <p className="truncate font-mono text-[13px] font-bold tabular-nums text-[#B8890D] dark:text-[#F5C242]">
              {formatRupiah(price)}
            </p>
            <span className="shrink-0 text-[10px] font-medium text-slate-500 dark:text-slate-400">
              /{unit}
            </span>
          </div>
          <div className="flex items-center justify-between gap-1">
            <StockBadge product={product} compact />
          </div>
        </div>

        {/* Actions */}
        <div className="mt-auto flex items-center gap-1.5 pt-3">
          <motion.button
            type="button"
            whileTap={{ scale: 0.96 }}
            onClick={() => onEdit(product)}
            disabled={isBusy}
            className="inline-flex h-8 flex-1 cursor-pointer items-center justify-center gap-1 rounded-full border border-black/[0.08] bg-white px-2.5 text-[11px] font-semibold text-[#141A21] transition-colors hover:bg-[#F7F8FA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C242]/60 disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/[0.08] dark:bg-[#1E2732] dark:text-white dark:hover:bg-[#263140]"
          >
            <Pencil className="size-3" />
            <span>Edit</span>
          </motion.button>

          <motion.button
            type="button"
            whileTap={{ scale: 0.94 }}
            onClick={() => onToggleActive(product)}
            disabled={isBusy}
            title={product.is_active ? 'Nonaktifkan produk' : 'Aktifkan produk'}
            aria-label={
              product.is_active ? `Nonaktifkan ${name}` : `Aktifkan ${name}`
            }
            className={`grid size-8 shrink-0 cursor-pointer place-items-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C242]/60 disabled:cursor-not-allowed disabled:opacity-50 ${
              product.is_active
                ? 'border-black/[0.08] bg-[#F7F8FA] text-slate-600 hover:bg-[#ECEFF3] hover:text-[#141A21] dark:border-white/[0.08] dark:bg-[#171F28] dark:text-slate-300 dark:hover:bg-[#1E2732] dark:hover:text-white'
                : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/18 dark:border-emerald-400/30 dark:bg-emerald-500/15 dark:text-emerald-300'
            }`}
          >
            {isToggling ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : product.is_active ? (
              <EyeOff className="size-3.5" />
            ) : (
              <CheckCircle2 className="size-3.5" />
            )}
          </motion.button>

          <motion.button
            type="button"
            whileTap={{ scale: 0.94 }}
            onClick={() => onRequestDelete(product)}
            disabled={isBusy}
            title="Hapus produk"
            aria-label={`Hapus ${name}`}
            className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-full border border-rose-500/20 bg-rose-500/[0.07] text-rose-600 transition-colors hover:bg-rose-500/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/40 disabled:cursor-not-allowed disabled:opacity-50 dark:border-rose-400/20 dark:bg-rose-500/10 dark:text-rose-400 dark:hover:bg-rose-500/20"
          >
            {isDeleting ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <Trash2 className="size-3.5" />
            )}
          </motion.button>
        </div>
      </div>
    </motion.li>
  );
}

function ProductTableRow({
  product,
  index,
  busy,
  onEdit,
  onToggleActive,
  onRequestDelete,
  onPreview,
}: ProductCardProps) {
  const name = getSafeName(product);
  const category = getSafeCategory(product);
  const unit = getSafeUnit(product);
  const price = toSafeNumber(product.price);
  const isBusy = busy?.id === product.id;
  const isToggling = isBusy && busy?.action === 'toggle';
  const isDeleting = isBusy && busy?.action === 'delete';

  return (
    <motion.tr
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, delay: Math.min(index * 0.018, 0.16), ease: EASE_OUT }}
      className={`transition-colors hover:bg-[#F7F8FA]/80 dark:hover:bg-[#171F28]/80 ${
        product.is_active ? '' : 'opacity-70'
      }`}
    >
      <td className="px-4 py-3 sm:px-5">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => onPreview(product)}
            aria-label={`Lihat detail ${name}`}
            className="size-11 shrink-0 cursor-pointer overflow-hidden rounded-xl border border-black/[0.06] bg-[#F7F8FA] p-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C242]/60 dark:border-white/[0.08] dark:bg-[#171F28]"
          >
            <ProductImage
              src={product.image_url}
              alt={name}
              iconClassName="size-4"
            />
          </button>
          <div className="min-w-0">
            <button
              type="button"
              onClick={() => onPreview(product)}
              className="cursor-pointer truncate font-display text-sm font-bold tracking-tight text-[#141A21] transition-colors hover:text-[#B8890D] dark:text-white dark:hover:text-[#F5C242]"
            >
              {name}
            </button>
            {product.description && (
              <p className="max-w-[260px] truncate text-xs text-slate-500 dark:text-slate-400">
                {product.description}
              </p>
            )}
          </div>
        </div>
      </td>

      <td className="whitespace-nowrap px-4 py-3">
        <span className="inline-flex items-center gap-1 rounded-full border border-black/[0.06] bg-[#F7F8FA] px-2.5 py-0.5 text-[11px] font-medium text-slate-600 dark:border-white/[0.08] dark:bg-[#1E2732] dark:text-slate-300">
          <Tag className="size-3 text-[#B8890D] dark:text-[#F5C242]" />
          <span>{category}</span>
        </span>
      </td>

      <td className="whitespace-nowrap px-4 py-3 text-right">
        <span className="font-mono text-sm font-bold tabular-nums text-[#B8890D] dark:text-[#F5C242]">
          {formatRupiah(price)}
        </span>
        <span className="ml-1 text-xs text-slate-500 dark:text-slate-400">/ {unit}</span>
      </td>

      <td className="whitespace-nowrap px-4 py-3">
        <StockBadge product={product} />
      </td>

      <td className="whitespace-nowrap px-4 py-3 sm:px-5">
        <div className="flex items-center justify-end gap-1.5">
          <motion.button
            type="button"
            whileTap={{ scale: 0.94 }}
            onClick={() => onPreview(product)}
            title="Lihat detail"
            aria-label={`Lihat detail ${name}`}
            className="grid size-8 cursor-pointer place-items-center rounded-full border border-black/[0.08] bg-white text-slate-600 transition-colors hover:bg-[#F7F8FA] hover:text-[#141A21] dark:border-white/[0.08] dark:bg-[#1E2732] dark:text-slate-300 dark:hover:text-white"
          >
            <Eye className="size-3.5" />
          </motion.button>

          <motion.button
            type="button"
            whileTap={{ scale: 0.96 }}
            onClick={() => onEdit(product)}
            disabled={isBusy}
            className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-full border border-black/[0.08] bg-white px-3 text-xs font-semibold text-[#141A21] transition-colors hover:bg-[#F7F8FA] disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/[0.08] dark:bg-[#1E2732] dark:text-white dark:hover:bg-[#263140]"
          >
            <Pencil className="size-3" />
            <span>Edit</span>
          </motion.button>

          <motion.button
            type="button"
            whileTap={{ scale: 0.94 }}
            onClick={() => onToggleActive(product)}
            disabled={isBusy}
            title={product.is_active ? 'Nonaktifkan produk' : 'Aktifkan produk'}
            aria-label={
              product.is_active ? `Nonaktifkan ${name}` : `Aktifkan ${name}`
            }
            className={`grid size-8 cursor-pointer place-items-center rounded-full border transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
              product.is_active
                ? 'border-black/[0.08] bg-[#F7F8FA] text-slate-600 hover:text-[#141A21] dark:border-white/[0.08] dark:bg-[#171F28] dark:text-slate-300 dark:hover:text-white'
                : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:border-emerald-400/30 dark:bg-emerald-500/15 dark:text-emerald-300'
            }`}
          >
            {isToggling ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : product.is_active ? (
              <EyeOff className="size-3.5" />
            ) : (
              <CheckCircle2 className="size-3.5" />
            )}
          </motion.button>

          <motion.button
            type="button"
            whileTap={{ scale: 0.94 }}
            onClick={() => onRequestDelete(product)}
            disabled={isBusy}
            title="Hapus produk"
            aria-label={`Hapus ${name}`}
            className="grid size-8 cursor-pointer place-items-center rounded-full border border-rose-500/20 bg-rose-500/[0.07] text-rose-600 transition-colors hover:bg-rose-500/15 disabled:cursor-not-allowed disabled:opacity-50 dark:border-rose-400/20 dark:bg-rose-500/10 dark:text-rose-400"
          >
            {isDeleting ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <Trash2 className="size-3.5" />
            )}
          </motion.button>
        </div>
      </td>
    </motion.tr>
  );
}

interface ProductPreviewModalProps {
  product: Product;
  onClose: () => void;
  onEdit: (product: Product) => void;
}

function ProductPreviewModal({ product, onClose, onEdit }: ProductPreviewModalProps) {
  const titleId = useId();
  const name = getSafeName(product);
  const category = getSafeCategory(product);
  const unit = getSafeUnit(product);
  const price = toSafeNumber(product.price);

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [onClose]);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2, ease: EASE_OUT }}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F1419]/75 p-4 backdrop-blur-[2px]"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 10 }}
        transition={{ duration: 0.24, ease: EASE_OUT }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg overflow-hidden rounded-3xl border border-black/[0.08] bg-white dark:border-white/[0.1] dark:bg-[#141B22]"
      >
        <div className="flex items-start justify-between gap-3 border-b border-black/[0.06] px-5 py-4 dark:border-white/[0.08]">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full border border-black/[0.06] bg-[#F7F8FA] px-2.5 py-0.5 text-[11px] font-semibold text-slate-600 dark:border-white/[0.08] dark:bg-[#1E2732] dark:text-slate-300">
                <Tag className="size-3 text-[#B8890D] dark:text-[#F5C242]" />
                <span>{category}</span>
              </span>
              <StockBadge product={product} />
            </div>
            <h2
              id={titleId}
              className="font-display text-lg font-bold tracking-tight text-[#141A21] dark:text-white"
            >
              {name}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup pratinjau produk"
            className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-full border border-black/[0.06] bg-[#F7F8FA] text-slate-600 transition-colors hover:text-[#141A21] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C242]/60 dark:border-white/[0.08] dark:bg-[#1E2732] dark:text-slate-300 dark:hover:text-white"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="space-y-4 p-4 sm:p-5">
          <div className="flex aspect-[4/3] max-h-[52vh] w-full items-center justify-center overflow-hidden rounded-2xl border border-black/[0.06] bg-[#F7F8FA] p-4 dark:border-white/[0.08] dark:bg-[#0F1419]">
            <ProductImage
              src={product.image_url}
              alt={name}
              eager
              className="max-h-full max-w-full rounded-xl object-contain"
              iconClassName="size-12"
            />
          </div>

          <div className="space-y-2 rounded-2xl border border-black/[0.06] bg-[#F7F8FA] p-3.5 dark:border-white/[0.08] dark:bg-[#171F28]">
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-xs text-slate-500 dark:text-slate-400">Harga Jual</span>
              <p className="font-mono text-lg font-bold tabular-nums text-[#B8890D] dark:text-[#F5C242]">
                {formatRupiah(price)}
                <span className="ml-1 font-sans text-xs font-normal text-slate-500 dark:text-slate-400">
                  / {unit}
                </span>
              </p>
            </div>
            {product.description && (
              <p className="border-t border-black/[0.06] pt-2 text-xs leading-relaxed text-slate-600 dark:border-white/[0.08] dark:text-slate-300">
                {product.description}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-black/[0.06] bg-[#F7F8FA]/60 px-5 py-3 dark:border-white/[0.08] dark:bg-[#171F28]/70">
          <button
            type="button"
            onClick={onClose}
            className="h-9 cursor-pointer rounded-full border border-black/[0.08] bg-white px-4 text-xs font-semibold text-[#141A21] transition-colors hover:bg-[#F7F8FA] dark:border-white/[0.08] dark:bg-[#1E2732] dark:text-white dark:hover:bg-[#263140]"
          >
            Tutup
          </button>
          <motion.button
            type="button"
            whileTap={{ scale: 0.97 }}
            onClick={() => {
              onClose();
              onEdit(product);
            }}
            className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full bg-[#F5C242] px-4 text-xs font-bold text-[#141A21] transition-colors hover:bg-[#E8B32E]"
          >
            <Pencil className="size-3.5" />
            <span>Edit Produk</span>
          </motion.button>
        </div>
      </motion.div>
    </motion.div>
  );
}

interface DeleteConfirmModalProps {
  product: Product;
  deleting: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

function DeleteConfirmModal({
  product,
  deleting,
  onCancel,
  onConfirm,
}: DeleteConfirmModalProps) {
  const titleId = useId();
  const name = getSafeName(product);

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !deleting) onCancel();
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [deleting, onCancel]);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2, ease: EASE_OUT }}
      onClick={() => {
        if (!deleting) onCancel();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F1419]/75 p-4 backdrop-blur-[2px]"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 10 }}
        transition={{ duration: 0.22, ease: EASE_OUT }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md overflow-hidden rounded-3xl border border-black/[0.08] bg-white p-5 sm:p-6 dark:border-white/[0.1] dark:bg-[#141B22]"
      >
        <div className="flex items-start gap-3.5">
          <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-rose-500/10 text-rose-600 dark:bg-rose-500/15 dark:text-rose-400">
            <Trash2 className="size-5" />
          </span>
          <div className="space-y-1">
            <h2
              id={titleId}
              className="font-display text-base font-bold tracking-tight text-[#141A21] dark:text-white"
            >
              Hapus produk ini?
            </h2>
            <p className="text-xs leading-relaxed text-slate-500 sm:text-sm dark:text-slate-400">
              Riwayat pesanan lama tetap tersimpan, tetapi produk ini akan dihapus permanen
              dari katalog.
            </p>
          </div>
        </div>

        <div className="mt-4 flex items-center gap-3 rounded-2xl border border-black/[0.06] bg-[#F7F8FA] p-3 dark:border-white/[0.08] dark:bg-[#171F28]">
          <div className="size-12 shrink-0 overflow-hidden rounded-xl border border-black/[0.06] bg-white p-1 dark:border-white/[0.08] dark:bg-[#0F1419]">
            <ProductImage src={product.image_url} alt={name} iconClassName="size-5" />
          </div>
          <div className="min-w-0">
            <p className="truncate font-display text-sm font-bold text-[#141A21] dark:text-white">
              {name}
            </p>
            <p className="mt-0.5 font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
              {formatRupiah(toSafeNumber(product.price))} / {getSafeUnit(product)} · Stok{' '}
              {toSafeNumber(product.stock)}
            </p>
          </div>
        </div>

        <div className="mt-5 flex items-center justify-end gap-2">
          <button
            type="button"
            disabled={deleting}
            onClick={onCancel}
            className="h-9 cursor-pointer rounded-full border border-black/[0.08] bg-white px-4 text-xs font-semibold text-[#141A21] transition-colors hover:bg-[#F7F8FA] disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/[0.08] dark:bg-[#1E2732] dark:text-white dark:hover:bg-[#263140]"
          >
            Batal
          </button>
          <motion.button
            type="button"
            whileTap={{ scale: 0.97 }}
            disabled={deleting}
            onClick={onConfirm}
            className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full bg-rose-600 px-4 text-xs font-bold text-white transition-colors hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {deleting ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <Trash2 className="size-3.5" />
            )}
            <span>{deleting ? 'Menghapus…' : 'Hapus Permanen'}</span>
          </motion.button>
        </div>
      </motion.div>
    </motion.div>
  );
}

export function AdminProductsView() {
  const toast = useToast();
  const toastRef = useRef(toast);

  const [products, setProducts] = useState<Product[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [query, setQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [sortBy, setSortBy] = useState<SortOption>('default');
  const [viewMode, setViewMode] = useState<ViewMode>('grid');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(20);

  const [editing, setEditing] = useState<Product | null>(null);
  const [creating, setCreating] = useState(false);
  const [previewProduct, setPreviewProduct] = useState<Product | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);
  const [busy, setBusy] = useState<BusyState>(null);

  const searchId = useId();
  const sortId = useId();
  const pageSizeId = useId();

  const mountedRef = useRef(true);
  const requestIdRef = useRef(0);

  useEffect(() => {
    toastRef.current = toast;
  }, [toast]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const fetchProducts = useCallback(async (isRefresh: boolean) => {
    const reqId = ++requestIdRef.current;
    if (isRefresh) {
      setRefreshing(true);
    }
    setError(null);

    try {
      const all = await apiFetch<Product[]>('/api/admin/products');
      if (!mountedRef.current || reqId !== requestIdRef.current) return;
      const list = Array.isArray(all) ? all.filter((p) => !isBbmProduct(p)) : [];
      setProducts(list);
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
      await fetchProducts(false);
    })();
    return () => {
      active = false;
    };
  }, [fetchProducts]);

  const modalCategories = useMemo(
    () =>
      Array.from(
        new Set([
          ...DEFAULT_CATEGORIES,
          ...(products ?? []).map((p) => getSafeCategory(p)),
        ])
      ).sort((a, b) => a.localeCompare(b, 'id')),
    [products]
  );

  const filterCategories = useMemo(
    () =>
      Array.from(
        new Set((products ?? []).map((p) => getSafeCategory(p)))
      ).sort((a, b) => a.localeCompare(b, 'id')),
    [products]
  );

  const summary = useMemo(() => {
    const list = products ?? [];
    let low = 0;
    let out = 0;
    let inactive = 0;

    for (const p of list) {
      if (!p.is_active) {
        inactive += 1;
        continue;
      }
      const stock = toSafeNumber(p.stock);
      if (stock <= 0) out += 1;
      else if (stock < LOW_STOCK_THRESHOLD) low += 1;
    }

    return { total: list.length, low, out, inactive };
  }, [products]);

  const matchesSearch = useMemo(() => {
    const list = products ?? [];
    const q = query.trim().toLowerCase();
    if (!q) return list;

    return list.filter((p) => {
      const name = getSafeName(p).toLowerCase();
      const category = getSafeCategory(p).toLowerCase();
      const desc = (typeof p.description === 'string' ? p.description : '').toLowerCase();
      return name.includes(q) || category.includes(q) || desc.includes(q);
    });
  }, [products, query]);

  const statusCounts = useMemo<Record<StatusFilter, number>>(() => {
    const counts: Record<StatusFilter, number> = {
      all: 0,
      active: 0,
      low: 0,
      out: 0,
      inactive: 0,
    };
    const catKey = selectedCategory.toLowerCase();
    for (const p of matchesSearch) {
      if (
        selectedCategory !== 'ALL' &&
        getSafeCategory(p).toLowerCase() !== catKey
      ) {
        continue;
      }
      counts.all += 1;
      if (p.is_active) {
        counts.active += 1;
        const stock = toSafeNumber(p.stock);
        if (stock <= 0) counts.out += 1;
        else if (stock < LOW_STOCK_THRESHOLD) counts.low += 1;
      } else {
        counts.inactive += 1;
      }
    }
    return counts;
  }, [matchesSearch, selectedCategory]);

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { ALL: 0 };
    for (const p of matchesSearch) {
      if (!matchesStatusFilter(p, statusFilter)) continue;
      counts.ALL += 1;
      const key = getSafeCategory(p).toLowerCase();
      counts[key] = (counts[key] ?? 0) + 1;
    }
    return counts;
  }, [matchesSearch, statusFilter]);

  const filtered = useMemo(() => {
    const catKey = selectedCategory.toLowerCase();
    const list = matchesSearch.filter((p) => {
      if (!matchesStatusFilter(p, statusFilter)) return false;
      if (
        selectedCategory !== 'ALL' &&
        getSafeCategory(p).toLowerCase() !== catKey
      ) {
        return false;
      }
      return true;
    });

    if (sortBy === 'default') return list;

    return [...list].sort((a, b) => {
      if (sortBy === 'name_asc') return getSafeName(a).localeCompare(getSafeName(b), 'id');
      if (sortBy === 'name_desc') return getSafeName(b).localeCompare(getSafeName(a), 'id');
      if (sortBy === 'price_asc') return toSafeNumber(a.price) - toSafeNumber(b.price);
      if (sortBy === 'price_desc') return toSafeNumber(b.price) - toSafeNumber(a.price);
      if (sortBy === 'stock_asc') return toSafeNumber(a.stock) - toSafeNumber(b.stock);
      return toSafeNumber(b.stock) - toSafeNumber(a.stock);
    });
  }, [matchesSearch, selectedCategory, statusFilter, sortBy]);

  const exportRows = useMemo(
    () =>
      filtered.map((p) => ({
        name: getSafeName(p),
        category: getSafeCategory(p),
        unit: getSafeUnit(p),
        price: formatRupiah(toSafeNumber(p.price)),
        stock: `${toSafeNumber(p.stock)} ${getSafeUnit(p)}`,
        status: getExportStatusLabel(p),
      })),
    [filtered]
  );

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const startIndex = (safePage - 1) * pageSize;
  const paginatedProducts = useMemo(
    () => filtered.slice(startIndex, startIndex + pageSize),
    [filtered, startIndex, pageSize]
  );

  const hasActiveFilter =
    query.trim().length > 0 ||
    selectedCategory !== 'ALL' ||
    statusFilter !== 'all' ||
    sortBy !== 'default';

  const upsert = useCallback((p: Product) => {
    if (isBbmProduct(p)) return;
    setProducts((prev) => {
      const list = prev ?? [];
      return list.some((x) => x.id === p.id)
        ? list.map((x) => (x.id === p.id ? p : x))
        : [p, ...list];
    });
    setEditing(null);
    setCreating(false);
  }, []);

  const toggleActive = useCallback(
    async (p: Product) => {
      setBusy({ id: p.id, action: 'toggle' });
      try {
        const updated = await apiFetch<Product>(`/api/admin/products/${p.id}`, {
          method: 'PUT',
          body: JSON.stringify({ is_active: !p.is_active }),
        });
        if (!mountedRef.current) return;
        upsert(updated);
        toastRef.current.success(
          updated.is_active ? 'Produk diaktifkan' : 'Produk dinonaktifkan'
        );
      } catch (e) {
        if (!mountedRef.current) return;
        toastRef.current.error(errorMessage(e));
      } finally {
        if (!mountedRef.current) return;
        setBusy(null);
      }
    },
    [upsert]
  );

  const confirmDelete = useCallback(async () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    setBusy({ id: target.id, action: 'delete' });
    try {
      await apiFetch(`/api/admin/products/${target.id}`, { method: 'DELETE' });
      if (!mountedRef.current) return;
      setProducts((prev) => prev?.filter((x) => x.id !== target.id) ?? prev);
      setDeleteTarget(null);
      setPreviewProduct((prev) => (prev?.id === target.id ? null : prev));
      toastRef.current.success('Produk dihapus');
    } catch (e) {
      if (!mountedRef.current) return;
      toastRef.current.error(errorMessage(e));
    } finally {
      if (!mountedRef.current) return;
      setBusy(null);
    }
  }, [deleteTarget]);

  const handleToggleKpiStatus = useCallback((next: StatusFilter) => {
    setStatusFilter((prev) => (prev === next ? 'all' : next));
    setPage(1);
  }, []);

  const handleResetFilters = useCallback(() => {
    setQuery('');
    setSelectedCategory('ALL');
    setStatusFilter('all');
    setSortBy('default');
    setPage(1);
  }, []);

  const handleClosePreview = useCallback(() => setPreviewProduct(null), []);
  const handleCloseDelete = useCallback(() => setDeleteTarget(null), []);

  if (loading && products === null) {
    return <ProductsSkeleton />;
  }

  const rangeStart = filtered.length === 0 ? 0 : startIndex + 1;
  const rangeEnd = Math.min(startIndex + pageSize, filtered.length);
  const contentViewKey =
    products === null && error
      ? 'load-error'
      : filtered.length === 0
        ? 'empty'
        : `${viewMode}-${selectedCategory}-${statusFilter}-${sortBy}-${safePage}-${pageSize}`;

  return (
    <MotionConfig reducedMotion="user">
      <div className="container-page space-y-5 py-6 pb-28 sm:space-y-6 sm:py-8 lg:pb-12">
        {/* Header */}
        <motion.header
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.38, ease: EASE_OUT }}
          className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between"
        >
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2">
              <span className="size-1.5 rounded-full bg-[#F5C242]" aria-hidden="true" />
              <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#B8890D] dark:text-[#F5C242]">
                Katalog & Inventori
              </span>
            </div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-[#141A21] sm:text-3xl dark:text-white">
              Manajemen Produk Warung
            </h1>
            <p className="max-w-xl text-sm text-slate-500 dark:text-slate-400">
              Kelola foto, harga, stok, status tayang, dan kategori barang dagangan warung.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <motion.button
              type="button"
              whileTap={{ scale: 0.95 }}
              disabled={refreshing}
              onClick={() => fetchProducts(true)}
              title="Muat ulang katalog"
              aria-label="Muat ulang katalog produk"
              className="grid size-10 cursor-pointer place-items-center rounded-full border border-black/[0.08] bg-white text-slate-600 transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#F7F8FA] hover:text-[#141A21] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C242]/60 disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/[0.08] dark:bg-[#141B22] dark:text-slate-300 dark:hover:bg-[#1E2732] dark:hover:text-white"
            >
              <RefreshCw className={`size-4 ${refreshing ? 'animate-spin' : ''}`} />
            </motion.button>

            <ExportReportModal
              title="Laporan Katalog & Sisa Stok Produk"
              subtitle={`Kategori: ${selectedCategory === 'ALL' ? 'Semua Kategori' : selectedCategory} · Status: ${getStatusTabLabel(statusFilter)}`}
              fileName="laporan_produk_warung"
              columns={[
                { header: 'Nama Produk', key: 'name' },
                { header: 'Kategori', key: 'category' },
                { header: 'Satuan', key: 'unit' },
                { header: 'Harga Jual', key: 'price' },
                { header: 'Sisa Stok', key: 'stock' },
                { header: 'Status', key: 'status' },
              ]}
              rows={exportRows}
            />

            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              onClick={() => setCreating(true)}
              className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-full bg-[#F5C242] px-4 text-xs font-bold text-[#141A21] transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#E8B32E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C242]/60"
            >
              <Plus className="size-4" />
              <span>Tambah Produk</span>
            </motion.button>
          </div>
        </motion.header>

        {/* Error Banner */}
        <AnimatePresence>
          {error && (
            <motion.div
              key="error-banner"
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.22, ease: EASE_OUT }}
              role="alert"
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-500/20 bg-rose-500/[0.08] px-4 py-3 text-sm text-rose-700 dark:border-rose-400/20 dark:bg-rose-500/10 dark:text-rose-300"
            >
              <div className="flex items-center gap-2.5">
                <AlertCircle className="size-4 shrink-0" />
                <span>{error}</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => fetchProducts(true)}
                  className="cursor-pointer rounded-full border border-rose-500/30 bg-white px-3 py-1 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-50 dark:border-rose-400/30 dark:bg-[#1E2732] dark:text-rose-300 dark:hover:bg-rose-500/20"
                >
                  Coba lagi
                </button>
                <button
                  type="button"
                  onClick={() => setError(null)}
                  aria-label="Tutup pesan error"
                  className="grid size-7 cursor-pointer place-items-center rounded-full text-rose-700 transition-colors hover:bg-rose-500/15 dark:text-rose-300"
                >
                  <X className="size-3.5" />
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* KPI Cards */}
        {products !== null && (
          <section
            aria-label="Ringkasan katalog produk"
            className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4"
          >
            <KpiCard
              index={0}
              label="Total Produk"
              value={summary.total}
              helper={
                statusFilter === 'all' ? 'Menampilkan semua status' : 'Klik untuk semua'
              }
              icon={Package}
              tone="accent"
              active={statusFilter === 'all'}
              onClick={() => {
                setStatusFilter('all');
                setPage(1);
              }}
            />
            <KpiCard
              index={1}
              label="Stok Menipis"
              value={summary.low}
              helper={`Aktif · < ${LOW_STOCK_THRESHOLD} unit`}
              icon={AlertTriangle}
              tone="warning"
              active={statusFilter === 'low'}
              onClick={() => handleToggleKpiStatus('low')}
            />
            <KpiCard
              index={2}
              label="Stok Habis"
              value={summary.out}
              helper="Aktif · perlu restock"
              icon={PackageX}
              tone="danger"
              active={statusFilter === 'out'}
              onClick={() => handleToggleKpiStatus('out')}
            />
            <KpiCard
              index={3}
              label="Nonaktif"
              value={summary.inactive}
              helper="Disembunyikan dari toko"
              icon={EyeOff}
              tone="neutral"
              active={statusFilter === 'inactive'}
              onClick={() => handleToggleKpiStatus('inactive')}
            />
          </section>
        )}

        {/* Filter Panel */}
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.38, delay: 0.16, ease: EASE_OUT }}
          aria-label="Pencarian dan filter produk"
          className="space-y-3.5 rounded-3xl border border-black/[0.06] bg-white p-4 sm:p-5 dark:border-white/[0.08] dark:bg-[#141B22]"
        >
          {/* Row 1: Search, Sort, View Toggle */}
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
            <div className="lg:col-span-6">
              <label htmlFor={searchId} className="sr-only">
                Cari nama produk, deskripsi, atau kategori
              </label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
                <input
                  id={searchId}
                  type="text"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Cari nama produk, kategori, atau deskripsi…"
                  className="h-10 w-full rounded-2xl border border-black/[0.06] bg-[#F7F8FA] pl-10 pr-9 text-xs text-[#141A21] outline-none transition-colors placeholder:text-slate-400 focus:border-[#F5C242] focus:ring-2 focus:ring-[#F5C242]/20 sm:text-sm dark:border-white/[0.08] dark:bg-[#171F28] dark:text-white dark:placeholder:text-slate-500 dark:focus:border-[#F5C242] dark:focus:ring-[#F5C242]/20"
                />
                <AnimatePresence>
                  {query.length > 0 && (
                    <motion.button
                      key="clear-search"
                      type="button"
                      initial={{ opacity: 0, scale: 0.75 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.75 }}
                      transition={{ duration: 0.14 }}
                      onClick={() => {
                        setQuery('');
                        setPage(1);
                      }}
                      aria-label="Hapus pencarian"
                      className="absolute right-2.5 top-1/2 grid size-6 -translate-y-1/2 cursor-pointer place-items-center rounded-full text-slate-400 transition-colors hover:bg-black/[0.06] hover:text-[#141A21] dark:text-slate-500 dark:hover:bg-white/[0.08] dark:hover:text-white"
                    >
                      <X className="size-3.5" />
                    </motion.button>
                  )}
                </AnimatePresence>
              </div>
            </div>

            <div className="flex items-center gap-2.5 lg:col-span-6">
              <div className="relative flex-1">
                <label htmlFor={sortId} className="sr-only">
                  Urutkan produk
                </label>
                <ArrowUpDown className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
                <select
                  id={sortId}
                  value={sortBy}
                  onChange={(e) => {
                    setSortBy(e.target.value as SortOption);
                    setPage(1);
                  }}
                  className="h-10 w-full cursor-pointer rounded-2xl border border-black/[0.06] bg-[#F7F8FA] pl-10 pr-3 text-xs font-medium text-[#141A21] outline-none transition-colors [color-scheme:light] focus:border-[#F5C242] focus:ring-2 focus:ring-[#F5C242]/20 sm:text-sm dark:border-white/[0.08] dark:bg-[#171F28] dark:text-white dark:[color-scheme:dark] dark:focus:border-[#F5C242] dark:focus:ring-[#F5C242]/20"
                >
                  {SORT_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* Grid / Table View Switcher */}
              <div
                className="inline-flex h-10 shrink-0 items-center gap-1 rounded-full border border-black/[0.06] bg-[#F7F8FA] p-1 dark:border-white/[0.08] dark:bg-[#0F1419]"
                role="group"
                aria-label="Mode tampilan katalog"
              >
                {(
                  [
                    { id: 'grid', icon: LayoutGrid, label: 'Tampilan Grid' },
                    { id: 'table', icon: List, label: 'Tampilan Tabel' },
                  ] as const
                ).map((mode) => {
                  const active = viewMode === mode.id;
                  const ModeIcon = mode.icon;
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => setViewMode(mode.id)}
                      aria-pressed={active}
                      aria-label={mode.label}
                      title={mode.label}
                      className={`relative grid size-8 cursor-pointer place-items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C242]/60 ${
                        active
                          ? 'text-[#141A21] dark:text-white'
                          : 'text-slate-500 hover:text-[#141A21] dark:text-slate-400 dark:hover:text-white'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="products-view-mode"
                          transition={PILL_SPRING}
                          className="absolute inset-0 rounded-full border border-black/[0.06] bg-white dark:border-white/[0.1] dark:bg-[#1E2732]"
                        />
                      )}
                      <ModeIcon className="relative z-10 size-4" />
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Row 2: Status Filter Pills & Reset */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-black/[0.06] pt-3 dark:border-white/[0.08]">
            <div className="-mx-1 max-w-full overflow-x-auto px-1 pb-0.5">
              <div className="inline-flex min-w-max items-center gap-1 rounded-full border border-black/[0.06] bg-[#F7F8FA] p-1 dark:border-white/[0.08] dark:bg-[#0F1419]">
                {STATUS_TABS.map((tab) => {
                  const active = statusFilter === tab.id;
                  const count = statusCounts[tab.id];
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        setStatusFilter(tab.id);
                        setPage(1);
                      }}
                      className={`relative inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C242]/60 ${
                        active
                          ? 'text-[#141A21]'
                          : 'text-slate-600 hover:text-[#141A21] dark:text-slate-400 dark:hover:text-white'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="products-status-pill"
                          transition={PILL_SPRING}
                          className="absolute inset-0 rounded-full bg-[#F5C242]"
                        />
                      )}
                      <span className="relative z-10">{tab.label}</span>
                      <span
                        className={`relative z-10 rounded-full px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums leading-none ${
                          active
                            ? 'bg-[#141A21]/12 text-[#141A21]'
                            : 'bg-black/[0.06] text-slate-600 dark:bg-white/[0.08] dark:text-slate-300'
                        }`}
                      >
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <AnimatePresence>
              {hasActiveFilter && (
                <motion.button
                  key="reset-filter"
                  type="button"
                  initial={{ opacity: 0, scale: 0.92 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.92 }}
                  whileTap={{ scale: 0.96 }}
                  transition={{ duration: 0.16, ease: EASE_OUT }}
                  onClick={handleResetFilters}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-black/[0.08] bg-[#F7F8FA] px-3 py-1.5 text-xs font-semibold text-slate-600 transition-colors hover:text-[#141A21] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C242]/60 dark:border-white/[0.08] dark:bg-[#171F28] dark:text-slate-300 dark:hover:text-white"
                >
                  <RotateCcw className="size-3.5" />
                  <span>Reset</span>
                </motion.button>
              )}
            </AnimatePresence>
          </div>

          {/* Row 3: Category Filter Pills */}
          {filterCategories.length > 0 && (
            <div className="-mx-1 overflow-x-auto border-t border-black/[0.06] px-1 pt-3 pb-0.5 dark:border-white/[0.08]">
              <div className="inline-flex min-w-max items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCategory('ALL');
                    setPage(1);
                  }}
                  className={`relative inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C242]/60 ${
                    selectedCategory === 'ALL'
                      ? 'border-[#141A21] text-white dark:border-white dark:text-[#141A21]'
                      : 'border-black/[0.06] bg-[#F7F8FA] text-slate-600 hover:border-black/[0.14] hover:text-[#141A21] dark:border-white/[0.08] dark:bg-[#171F28] dark:text-slate-300 dark:hover:border-white/[0.18] dark:hover:text-white'
                  }`}
                >
                  {selectedCategory === 'ALL' && (
                    <motion.span
                      layoutId="products-category-pill"
                      transition={PILL_SPRING}
                      className="absolute inset-0 rounded-full bg-[#141A21] dark:bg-white"
                    />
                  )}
                  <span className="relative z-10">Semua Kategori</span>
                  <span
                    className={`relative z-10 font-mono text-[10px] font-bold tabular-nums ${
                      selectedCategory === 'ALL'
                        ? 'text-white/80 dark:text-[#141A21]/70'
                        : 'text-slate-400 dark:text-slate-500'
                    }`}
                  >
                    {categoryCounts.ALL ?? 0}
                  </span>
                </button>

                {filterCategories.map((cat) => {
                  const active = selectedCategory.toLowerCase() === cat.toLowerCase();
                  const count = categoryCounts[cat.toLowerCase()] ?? 0;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => {
                        setSelectedCategory(cat);
                        setPage(1);
                      }}
                      className={`relative inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C242]/60 ${
                        active
                          ? 'border-[#141A21] text-white dark:border-white dark:text-[#141A21]'
                          : 'border-black/[0.06] bg-[#F7F8FA] text-slate-600 hover:border-black/[0.14] hover:text-[#141A21] dark:border-white/[0.08] dark:bg-[#171F28] dark:text-slate-300 dark:hover:border-white/[0.18] dark:hover:text-white'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="products-category-pill"
                          transition={PILL_SPRING}
                          className="absolute inset-0 rounded-full bg-[#141A21] dark:bg-white"
                        />
                      )}
                      <span className="relative z-10 whitespace-nowrap">{cat}</span>
                      <span
                        className={`relative z-10 font-mono text-[10px] font-bold tabular-nums ${
                          active
                            ? 'text-white/80 dark:text-[#141A21]/70'
                            : 'text-slate-400 dark:text-slate-500'
                        }`}
                      >
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </motion.section>

        {/* Catalog Meta Bar */}
        {products !== null && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-slate-500 dark:text-slate-400">
            <p>
              {filtered.length > 0 ? (
                <>
                  Menampilkan{' '}
                  <span className="font-mono font-semibold tabular-nums text-[#141A21] dark:text-white">
                    {rangeStart}–{rangeEnd}
                  </span>{' '}
                  dari{' '}
                  <span className="font-mono font-semibold tabular-nums text-[#141A21] dark:text-white">
                    {filtered.length}
                  </span>{' '}
                  produk
                </>
              ) : (
                <span>0 produk ditampilkan</span>
              )}
            </p>
            <p className="font-medium">
              {selectedCategory === 'ALL' ? 'Semua Kategori' : selectedCategory} ·{' '}
              {getStatusTabLabel(statusFilter)}
            </p>
          </div>
        )}

        {/* Catalog Content */}
        <AnimatePresence mode="wait">
          {products === null && error ? (
            <motion.div
              key={contentViewKey}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.22, ease: EASE_OUT }}
              className="flex flex-col items-center justify-center rounded-3xl border border-black/[0.06] bg-white px-6 py-16 text-center dark:border-white/[0.08] dark:bg-[#141B22]"
            >
              <span className="grid size-12 place-items-center rounded-2xl bg-rose-500/10 text-rose-600 dark:bg-rose-500/15 dark:text-rose-400">
                <AlertCircle className="size-6" />
              </span>
              <p className="mt-4 font-display text-base font-bold tracking-tight text-[#141A21] dark:text-white">
                Katalog produk belum bisa dimuat
              </p>
              <p className="mt-1 max-w-sm text-xs text-slate-500 sm:text-sm dark:text-slate-400">
                Periksa koneksi atau coba muat ulang beberapa saat lagi.
              </p>
              <motion.button
                type="button"
                whileTap={{ scale: 0.97 }}
                onClick={() => fetchProducts(true)}
                className="mt-5 inline-flex cursor-pointer items-center gap-2 rounded-full bg-[#F5C242] px-4 py-2 text-xs font-bold text-[#141A21] transition-colors hover:bg-[#E8B32E]"
              >
                <RefreshCw className="size-3.5" />
                <span>Coba lagi</span>
              </motion.button>
            </motion.div>
          ) : filtered.length === 0 ? (
            <motion.div
              key={contentViewKey}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.22, ease: EASE_OUT }}
              className="flex flex-col items-center justify-center rounded-3xl border border-black/[0.06] bg-white px-6 py-16 text-center dark:border-white/[0.08] dark:bg-[#141B22]"
            >
              <span className="grid size-12 place-items-center rounded-2xl bg-[#F7F8FA] text-slate-400 dark:bg-[#171F28] dark:text-slate-500">
                <Package className="size-6" />
              </span>
              <p className="mt-4 font-display text-base font-bold tracking-tight text-[#141A21] dark:text-white">
                {summary.total === 0
                  ? 'Belum ada produk di katalog'
                  : 'Produk tidak ditemukan'}
              </p>
              <p className="mt-1 max-w-sm text-xs text-slate-500 sm:text-sm dark:text-slate-400">
                {summary.total === 0
                  ? 'Tambahkan barang dagangan pertama agar mulai tampil di halaman toko.'
                  : 'Coba ubah kata kunci pencarian, status stok, atau pilihan kategori.'}
              </p>
              <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
                {hasActiveFilter && (
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.97 }}
                    onClick={handleResetFilters}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-black/[0.08] bg-[#F7F8FA] px-4 py-2 text-xs font-semibold text-[#141A21] transition-colors hover:bg-[#ECEFF3] dark:border-white/[0.08] dark:bg-[#1E2732] dark:text-white dark:hover:bg-[#263140]"
                  >
                    <RotateCcw className="size-3.5" />
                    <span>Reset filter</span>
                  </motion.button>
                )}
                {summary.total === 0 && (
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.97 }}
                    onClick={() => setCreating(true)}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#F5C242] px-4 py-2 text-xs font-bold text-[#141A21] transition-colors hover:bg-[#E8B32E]"
                  >
                    <Plus className="size-3.5" />
                    <span>Tambah Produk</span>
                  </motion.button>
                )}
              </div>
            </motion.div>
          ) : viewMode === 'grid' ? (
            <motion.ul
              key={contentViewKey}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2, ease: EASE_OUT }}
              className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5"
            >
              {paginatedProducts.map((p, idx) => (
                <ProductGridCard
                  key={p.id}
                  product={p}
                  index={idx}
                  busy={busy}
                  onEdit={setEditing}
                  onToggleActive={toggleActive}
                  onRequestDelete={setDeleteTarget}
                  onPreview={setPreviewProduct}
                />
              ))}
            </motion.ul>
          ) : (
            <motion.div
              key={contentViewKey}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2, ease: EASE_OUT }}
              className="overflow-hidden rounded-3xl border border-black/[0.06] bg-white dark:border-white/[0.08] dark:bg-[#141B22]"
            >
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-black/[0.06] bg-[#F7F8FA] text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500 dark:border-white/[0.08] dark:bg-[#171F28] dark:text-slate-400">
                    <tr>
                      <th scope="col" className="px-4 py-3 sm:px-5">
                        Produk
                      </th>
                      <th scope="col" className="px-4 py-3">
                        Kategori
                      </th>
                      <th scope="col" className="px-4 py-3 text-right">
                        Harga Jual
                      </th>
                      <th scope="col" className="px-4 py-3">
                        Stok & Status
                      </th>
                      <th scope="col" className="px-4 py-3 text-right sm:px-5">
                        Aksi
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/[0.06] dark:divide-white/[0.08]">
                    {paginatedProducts.map((p, idx) => (
                      <ProductTableRow
                        key={p.id}
                        product={p}
                        index={idx}
                        busy={busy}
                        onEdit={setEditing}
                        onToggleActive={toggleActive}
                        onRequestDelete={setDeleteTarget}
                        onPreview={setPreviewProduct}
                      />
                    ))}
                  </tbody>
                </table>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Pagination (only when filtered items exceed smallest page size) */}
        {filtered.length > PAGE_SIZE_OPTIONS[0] && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.28, ease: EASE_OUT }}
            className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-black/[0.06] bg-white px-4 py-3 sm:px-5 dark:border-white/[0.08] dark:bg-[#141B22]"
          >
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <label htmlFor={pageSizeId}>Produk per halaman:</label>
              <select
                id={pageSizeId}
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setPage(1);
                }}
                className="h-8 cursor-pointer rounded-full border border-black/[0.08] bg-[#F7F8FA] px-2.5 font-mono text-xs font-semibold tabular-nums text-[#141A21] outline-none [color-scheme:light] focus:border-[#F5C242] dark:border-white/[0.08] dark:bg-[#1E2732] dark:text-white dark:[color-scheme:dark]"
              >
                {PAGE_SIZE_OPTIONS.map((size) => (
                  <option key={size} value={size}>
                    {size}
                  </option>
                ))}
              </select>
            </div>

            {totalPages > 1 && (
              <div className="flex items-center gap-2">
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.96 }}
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="group inline-flex h-8 cursor-pointer items-center gap-1 rounded-full border border-black/[0.08] bg-[#F7F8FA] px-3 text-xs font-semibold text-[#141A21] transition-colors hover:bg-[#ECEFF3] disabled:cursor-not-allowed disabled:opacity-40 dark:border-white/[0.08] dark:bg-[#1E2732] dark:text-white dark:hover:bg-[#263140]"
                >
                  <ChevronLeft className="size-3.5 transition-transform group-hover:-translate-x-0.5" />
                  <span className="hidden sm:inline">Sebelumnya</span>
                </motion.button>

                <span className="min-w-[68px] text-center font-mono text-xs font-semibold tabular-nums text-slate-600 dark:text-slate-300">
                  {safePage} / {totalPages}
                </span>

                <motion.button
                  type="button"
                  whileTap={{ scale: 0.96 }}
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="group inline-flex h-8 cursor-pointer items-center gap-1 rounded-full border border-black/[0.08] bg-[#F7F8FA] px-3 text-xs font-semibold text-[#141A21] transition-colors hover:bg-[#ECEFF3] disabled:cursor-not-allowed disabled:opacity-40 dark:border-white/[0.08] dark:bg-[#1E2732] dark:text-white dark:hover:bg-[#263140]"
                >
                  <span className="hidden sm:inline">Berikutnya</span>
                  <ChevronRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
                </motion.button>
              </div>
            )}
          </motion.div>
        )}

        {/* Modal Form Produk */}
        {(creating || editing) && (
          <ProductFormModal
            key={editing?.id ?? 'new'}
            product={editing}
            categories={modalCategories}
            onClose={() => {
              setEditing(null);
              setCreating(false);
            }}
            onSaved={upsert}
          />
        )}

        {/* Modal Pratinjau Detail & Gambar Produk */}
        <AnimatePresence>
          {previewProduct && (
            <ProductPreviewModal
              key={previewProduct.id}
              product={previewProduct}
              onClose={handleClosePreview}
              onEdit={setEditing}
            />
          )}
        </AnimatePresence>

        {/* Modal Konfirmasi Hapus Produk */}
        <AnimatePresence>
          {deleteTarget && (
            <DeleteConfirmModal
              key={deleteTarget.id}
              product={deleteTarget}
              deleting={busy?.id === deleteTarget.id && busy.action === 'delete'}
              onCancel={handleCloseDelete}
              onConfirm={confirmDelete}
            />
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}