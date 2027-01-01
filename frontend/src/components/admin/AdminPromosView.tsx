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
  Clock,
  Copy,
  CopyPlus,
  Download,
  Eye,
  EyeOff,
  ImageIcon,
  ImagePlus,
  Info,
  Link2,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Shuffle,
  Tag,
  Ticket,
  Trash2,
  X,
} from 'lucide-react';
import { useToast } from '@/components/providers/ToastProvider';
import { createClient } from '@/lib/supabase/client';
import { compressImage } from '@/lib/image';
import { apiFetch, errorMessage } from '@/lib/api';
import { formatDate, formatRupiah } from '@/lib/format';
import type { PromoCoupon } from '@/lib/types';

type PromoScope = 'all' | 'product' | 'coupon';
type StatusFilter = 'all' | 'active' | 'attention' | 'inactive';
type PeriodFilter = 'all' | 'harian' | 'mingguan' | 'bulanan';
type SortOption =
  | 'default'
  | 'most_used'
  | 'biggest_discount'
  | 'expiring_soon'
  | 'code_asc';
type FormMode = 'product' | 'coupon';
type PromoHealth = 'active' | 'expiring' | 'exhausted' | 'expired' | 'inactive';

type BusyState = { id: string; action: 'toggle' | 'delete' } | null;

const BUCKET = 'product-images';
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_FILE_SIZE_BYTES = 15 * 1024 * 1024;
const EXPIRING_SOON_MS = 3 * 24 * 60 * 60 * 1000;

const EASE_OUT = [0.22, 1, 0.36, 1] as const;
const PILL_SPRING = { type: 'spring', stiffness: 460, damping: 36 } as const;

const FIELD_LABEL_CLASS =
  'mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-300';
const FIELD_INPUT_CLASS =
  'h-9 w-full rounded-xl border border-black/[0.08] bg-[#F7F8FA] px-3 text-xs text-[#141A21] outline-none transition-colors placeholder:text-slate-400 focus:border-[#F5C242] focus:bg-white focus:ring-2 focus:ring-[#F5C242]/20 disabled:opacity-60 dark:border-white/[0.08] dark:bg-[#171F28] dark:text-white dark:placeholder:text-slate-500 dark:focus:border-[#F5C242] dark:focus:bg-[#0F1419]';

const SCOPE_TABS: ReadonlyArray<{ id: PromoScope; label: string }> = [
  { id: 'all', label: 'Semua' },
  { id: 'product', label: 'Promo Produk' },
  { id: 'coupon', label: 'Kupon & Voucher' },
];

const STATUS_TABS: ReadonlyArray<{ id: StatusFilter; label: string }> = [
  { id: 'all', label: 'Semua Status' },
  { id: 'active', label: 'Aktif' },
  { id: 'attention', label: 'Perlu Cek' },
  { id: 'inactive', label: 'Nonaktif' },
];

const PERIOD_OPTIONS: ReadonlyArray<{ value: PeriodFilter; label: string }> = [
  { value: 'all', label: 'Semua Periode' },
  { value: 'harian', label: 'Harian' },
  { value: 'mingguan', label: 'Mingguan' },
  { value: 'bulanan', label: 'Bulanan' },
];

const SORT_OPTIONS: ReadonlyArray<{ value: SortOption; label: string }> = [
  { value: 'default', label: 'Urutan Default' },
  { value: 'most_used', label: 'Paling Dipakai' },
  { value: 'biggest_discount', label: 'Potongan Terbesar' },
  { value: 'expiring_soon', label: 'Segera Berakhir' },
  { value: 'code_asc', label: 'Kode (A–Z)' },
];

const FIXED_PRESETS = [5000, 10000, 15000, 20000] as const;
const PERCENT_PRESETS = [5, 10, 15, 20] as const;
const EXPIRY_PRESETS = [
  { label: '+1H', days: 1 },
  { label: '+7H', days: 7 },
  { label: '+30H', days: 30 },
] as const;

function toSafeNumber(value: number | string | null | undefined): number {
  const num = Number(value);
  return Number.isFinite(num) ? num : 0;
}

function safeUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function generatePromoCode(prefix: 'PROMO' | 'HEMAT'): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 4; i += 1) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `${prefix}${suffix}`;
}

function buildDuplicateCode(rawCode: string): string {
  const clean = rawCode.trim().toUpperCase().replace(/\s+/g, '');
  const base = clean.replace(/-\d+$/, '');
  return `${base.slice(0, 18)}-2`;
}

function isProductPromo(promo: PromoCoupon): boolean {
  return typeof promo.image_url === 'string' && promo.image_url.trim().length > 0;
}

function toDateTimeLocal(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function addDaysToInput(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  d.setHours(23, 59, 0, 0);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function getPromoHealth(promo: PromoCoupon, nowMs: number | null): PromoHealth {
  if (!promo.is_active) return 'inactive';
  const used = Math.max(0, toSafeNumber(promo.used_count));
  const limit = promo.usage_limit != null ? toSafeNumber(promo.usage_limit) : null;
  if (limit !== null && limit > 0 && used >= limit) return 'exhausted';
  if (promo.expires_at && nowMs !== null) {
    const exp = new Date(promo.expires_at).getTime();
    if (!Number.isNaN(exp)) {
      if (exp <= nowMs) return 'expired';
      if (exp - nowMs <= EXPIRING_SOON_MS) return 'expiring';
    }
  }
  return 'active';
}

function getHealthBadge(health: PromoHealth): { label: string; dotClass: string; textClass: string } {
  switch (health) {
    case 'inactive':
      return {
        label: 'Nonaktif',
        dotClass: 'bg-slate-400 dark:bg-slate-500',
        textClass: 'text-slate-500 dark:text-slate-400',
      };
    case 'expired':
      return {
        label: 'Kedaluwarsa',
        dotClass: 'bg-rose-500 dark:bg-rose-400',
        textClass: 'text-rose-600 dark:text-rose-400',
      };
    case 'exhausted':
      return {
        label: 'Kuota Habis',
        dotClass: 'bg-rose-500 dark:bg-rose-400',
        textClass: 'text-rose-600 dark:text-rose-400',
      };
    case 'expiring':
      return {
        label: 'Segera Habis',
        dotClass: 'bg-[#F5C242]',
        textClass: 'text-[#B8890D] dark:text-[#F5C242]',
      };
    default:
      return {
        label: 'Aktif',
        dotClass: 'bg-emerald-500 dark:bg-emerald-400',
        textClass: 'text-emerald-600 dark:text-emerald-400',
      };
  }
}

function getPeriodLabel(period?: string | null): string {
  if (period === 'mingguan') return 'Mingguan';
  if (period === 'bulanan') return 'Bulanan';
  return 'Harian';
}

function formatCompactRupiah(amount: number): string {
  const safe = Math.max(0, amount);
  if (safe >= 1_000_000) {
    const val = safe / 1_000_000;
    return `${Number.isInteger(val) ? val : val.toFixed(1).replace('.', ',')}jt`;
  }
  if (safe >= 1_000) {
    const val = safe / 1_000;
    return `${Number.isInteger(val) ? val : val.toFixed(1).replace('.', ',')}rb`;
  }
  return `Rp${Math.round(safe)}`;
}

function formatDiscountSummary(
  discountType: 'fixed' | 'percent',
  discountValue: number,
  maxDiscount?: number | null
): string {
  if (discountValue <= 0) return 'Info Promo';
  if (discountType === 'percent') {
    const cap = maxDiscount && maxDiscount > 0 ? ` (maks. ${formatRupiah(maxDiscount)})` : '';
    return `${discountValue}%${cap}`;
  }
  return formatRupiah(discountValue);
}

function formatShortDiscount(promo: PromoCoupon): string {
  const val = Math.max(0, toSafeNumber(promo.discount_value));
  if (val <= 0) return 'Promo';
  if (promo.discount_type === 'percent') return `${val}%`;
  return formatCompactRupiah(val);
}

function escapeCsvCell(value: string | number): string {
  const raw = String(value);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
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

function PromosSkeleton() {
  return (
    <div
      className="container-page space-y-5 py-5 pb-28 sm:py-6 lg:pb-10"
      aria-busy="true"
      aria-label="Memuat promo dan kupon"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <div className="h-3 w-28 animate-pulse rounded-full bg-slate-200 dark:bg-[#1E2732]" />
          <div className="h-7 w-52 animate-pulse rounded-lg bg-slate-200 dark:bg-[#1E2732]" />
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
            <div className="h-6 w-16 animate-pulse rounded bg-slate-200 dark:bg-[#1E2732]" />
            <div className="h-3 w-28 animate-pulse rounded bg-slate-200/70 dark:bg-[#171F28]" />
          </div>
        ))}
      </div>

      <div className="space-y-3">
        <div className="h-4 w-36 animate-pulse rounded bg-slate-200 dark:bg-[#1E2732]" />
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
          {[0, 1, 2, 3, 4].map((idx) => (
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

      <div className="space-y-3">
        <div className="h-4 w-40 animate-pulse rounded bg-slate-200 dark:bg-[#1E2732]" />
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((idx) => (
            <div
              key={idx}
              className="h-28 animate-pulse rounded-2xl border border-black/[0.06] bg-white dark:border-white/[0.08] dark:bg-[#141B22]"
            />
          ))}
        </div>
      </div>
    </div>
  );
}

interface PromoCardCommonProps {
  promo: PromoCoupon;
  nowMs: number | null;
  copiedId: string | null;
  busy: BusyState;
  onCopyCode: (promo: PromoCoupon) => void;
  onEdit: (promo: PromoCoupon) => void;
  onDuplicate: (promo: PromoCoupon) => void;
  onToggleActive: (promo: PromoCoupon) => void;
  onRequestDelete: (promo: PromoCoupon) => void;
}

function PromoProductCard({
  promo,
  nowMs,
  copiedId,
  busy,
  onCopyCode,
  onEdit,
  onDuplicate,
  onToggleActive,
  onRequestDelete,
}: PromoCardCommonProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const src = promo.image_url?.trim() || '';
  const showImage = src.length > 0 && failedSrc !== src;

  const health = getPromoHealth(promo, nowMs);
  const badge = getHealthBadge(health);
  const isCopied = copiedId === promo.id;
  const isCardBusy = busy?.id === promo.id;
  const isToggling = isCardBusy && busy?.action === 'toggle';
  const isDeleting = isCardBusy && busy?.action === 'delete';

  const used = Math.max(0, toSafeNumber(promo.used_count));
  const limit = promo.usage_limit != null && promo.usage_limit > 0 ? toSafeNumber(promo.usage_limit) : null;
  const minBuy = Math.max(0, toSafeNumber(promo.min_purchase));

  return (
    <motion.article
      layout="position"
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: EASE_OUT }}
      className={`group flex flex-col rounded-2xl border border-black/[0.06] bg-white p-2 transition-all duration-200 hover:-translate-y-0.5 hover:border-black/[0.14] dark:border-white/[0.08] dark:bg-[#141B22] dark:hover:border-white/[0.16] ${
        !promo.is_active || health === 'expired' || health === 'exhausted' ? 'opacity-70' : ''
      }`}
    >
      {/* Frame gambar produk kompak: object-contain agar gambar tidak terpotong */}
      <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl border border-black/[0.05] bg-[#F7F8FA] p-1.5 dark:border-white/[0.06] dark:bg-[#171F28]">
        {showImage ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={src}
            alt={promo.title}
            loading="lazy"
            decoding="async"
            onError={() => setFailedSrc(src)}
            className="size-full object-contain transition-transform duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="flex size-full flex-col items-center justify-center gap-1 text-slate-400 dark:text-slate-500">
            <ImageIcon className="size-5" />
            <span className="text-[10px] font-medium">Gambar gagal</span>
          </div>
        )}

        {/* Titik status tipis di sudut agar gambar produk tetap bersih */}
        <span
          title={badge.label}
          aria-label={`Status: ${badge.label}`}
          className="absolute left-1.5 top-1.5 inline-flex items-center gap-1 rounded-full border border-black/[0.06] bg-white/90 px-1.5 py-0.5 text-[9px] font-semibold text-[#141A21] backdrop-blur-xs dark:border-white/[0.1] dark:bg-[#0F1419]/85 dark:text-slate-100"
        >
          <span className={`size-1.5 rounded-full ${badge.dotClass}`} aria-hidden="true" />
          <span className="leading-none">{getPeriodLabel(promo.promo_type)}</span>
        </span>
      </div>

      {/* Info ringkas */}
      <div className="mt-2 flex flex-1 flex-col px-0.5">
        <h3
          title={promo.title}
          className="truncate font-display text-xs font-bold tracking-tight text-[#141A21] dark:text-white"
        >
          {promo.title}
        </h3>

        <div className="mt-1 flex items-center justify-between gap-1">
          <span className="truncate font-mono text-[11px] font-bold tabular-nums text-[#B8890D] dark:text-[#F5C242]">
            {formatShortDiscount(promo)}
          </span>
          <button
            type="button"
            onClick={() => onCopyCode(promo)}
            title={`Salin kode ${promo.code}`}
            aria-label={`Salin kode ${promo.code}`}
            className="inline-flex max-w-[62%] cursor-pointer items-center gap-1 rounded-md border border-black/[0.07] bg-[#F7F8FA] px-1.5 py-0.5 font-mono text-[9.5px] font-bold uppercase text-[#141A21] transition-colors hover:border-[#F5C242] hover:bg-[#F5C242]/15 dark:border-white/[0.08] dark:bg-[#171F28] dark:text-slate-200 dark:hover:border-[#F5C242]"
          >
            <span className="truncate">{promo.code}</span>
            {isCopied ? (
              <Check className="size-2.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <Copy className="size-2.5 shrink-0 text-slate-400 dark:text-slate-500" />
            )}
          </button>
        </div>

        <div className="mt-1 flex items-center justify-between gap-1 font-mono text-[9.5px] tabular-nums text-slate-500 dark:text-slate-400">
          <span className="truncate">
            {minBuy > 0 ? `Min ${formatCompactRupiah(minBuy)}` : 'Tanpa min.'}
          </span>
          <span className="shrink-0">
            {used}
            {limit !== null ? `/${limit}` : 'x'}
          </span>
        </div>

        {(health !== 'active' || promo.expires_at) && (
          <p className={`mt-0.5 truncate text-[9.5px] font-medium ${health !== 'active' ? badge.textClass : 'text-slate-400 dark:text-slate-500'}`}>
            {health !== 'active'
              ? badge.label
              : promo.expires_at
                ? `s/d ${formatDate(promo.expires_at)}`
                : ''}
          </p>
        )}
      </div>

      {/* Baris aksi ikon ultra-rapih */}
      <div className="mt-2 flex items-center justify-between gap-1 border-t border-black/[0.06] pt-1.5 dark:border-white/[0.08]">
        <button
          type="button"
          disabled={isCardBusy}
          onClick={() => onEdit(promo)}
          title="Edit promo"
          aria-label={`Edit ${promo.title}`}
          className="grid size-6 cursor-pointer place-items-center rounded-lg text-slate-500 transition-colors hover:bg-[#F7F8FA] hover:text-[#141A21] disabled:opacity-45 dark:text-slate-400 dark:hover:bg-[#1E2732] dark:hover:text-white"
        >
          <Pencil className="size-3" />
        </button>

        <button
          type="button"
          disabled={isCardBusy}
          onClick={() => onDuplicate(promo)}
          title="Duplikat promo"
          aria-label={`Duplikat ${promo.title}`}
          className="grid size-6 cursor-pointer place-items-center rounded-lg text-slate-500 transition-colors hover:bg-[#F7F8FA] hover:text-[#141A21] disabled:opacity-45 dark:text-slate-400 dark:hover:bg-[#1E2732] dark:hover:text-white"
        >
          <CopyPlus className="size-3" />
        </button>

        <button
          type="button"
          disabled={isCardBusy}
          onClick={() => onToggleActive(promo)}
          title={promo.is_active ? 'Nonaktifkan promo' : 'Aktifkan promo'}
          aria-label={promo.is_active ? `Nonaktifkan ${promo.title}` : `Aktifkan ${promo.title}`}
          className={`grid size-6 cursor-pointer place-items-center rounded-lg transition-colors disabled:opacity-45 ${
            promo.is_active
              ? 'text-slate-500 hover:bg-[#F7F8FA] hover:text-[#141A21] dark:text-slate-400 dark:hover:bg-[#1E2732] dark:hover:text-white'
              : 'bg-emerald-500/10 text-emerald-600 hover:bg-emerald-500/20 dark:bg-emerald-500/15 dark:text-emerald-400'
          }`}
        >
          {isToggling ? (
            <Loader2 className="size-3 animate-spin" />
          ) : promo.is_active ? (
            <EyeOff className="size-3" />
          ) : (
            <Eye className="size-3" />
          )}
        </button>

        <button
          type="button"
          disabled={isCardBusy}
          onClick={() => onRequestDelete(promo)}
          title="Hapus promo"
          aria-label={`Hapus ${promo.title}`}
          className="grid size-6 cursor-pointer place-items-center rounded-lg text-rose-500 transition-colors hover:bg-rose-500/10 disabled:opacity-45 dark:text-rose-400"
        >
          {isDeleting ? <Loader2 className="size-3 animate-spin" /> : <Trash2 className="size-3" />}
        </button>
      </div>
    </motion.article>
  );
}

function VoucherCouponCard({
  promo,
  nowMs,
  copiedId,
  busy,
  onCopyCode,
  onEdit,
  onDuplicate,
  onToggleActive,
  onRequestDelete,
}: PromoCardCommonProps) {
  const health = getPromoHealth(promo, nowMs);
  const badge = getHealthBadge(health);
  const isCopied = copiedId === promo.id;
  const isCardBusy = busy?.id === promo.id;
  const isToggling = isCardBusy && busy?.action === 'toggle';
  const isDeleting = isCardBusy && busy?.action === 'delete';

  const used = Math.max(0, toSafeNumber(promo.used_count));
  const limit = promo.usage_limit != null && promo.usage_limit > 0 ? toSafeNumber(promo.usage_limit) : null;
  const quotaPct = limit !== null ? Math.min(1, used / limit) : 0;
  const minBuy = Math.max(0, toSafeNumber(promo.min_purchase));
  const discountVal = Math.max(0, toSafeNumber(promo.discount_value));

  return (
    <motion.article
      layout="position"
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: EASE_OUT }}
      className={`flex overflow-hidden rounded-2xl border border-black/[0.06] bg-white transition-all duration-200 hover:-translate-y-0.5 hover:border-black/[0.14] dark:border-white/[0.08] dark:bg-[#141B22] dark:hover:border-white/[0.16] ${
        !promo.is_active || health === 'expired' || health === 'exhausted' ? 'opacity-70' : ''
      }`}
    >
      {/* Stub Potongan Kiri */}
      <div className="flex w-[86px] shrink-0 flex-col items-center justify-center border-r border-dashed border-black/[0.12] bg-[#F7F8FA] px-2 py-3 text-center sm:w-24 dark:border-white/[0.14] dark:bg-[#171F28]">
        <Ticket className="mb-1 size-4 text-[#B8890D] dark:text-[#F5C242]" aria-hidden="true" />
        <span className="font-mono text-sm font-bold leading-tight tabular-nums text-[#141A21] dark:text-white">
          {discountVal > 0 ? formatShortDiscount(promo) : 'INFO'}
        </span>
        <span className="mt-0.5 text-[9.5px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          {promo.discount_type === 'percent' && discountVal > 0 ? 'Diskon' : discountVal > 0 ? 'Potongan' : 'Voucher'}
        </span>
        <span className="mt-1.5 rounded-full bg-black/[0.05] px-1.5 py-0.5 text-[9px] font-semibold text-slate-600 dark:bg-white/[0.08] dark:text-slate-300">
          {getPeriodLabel(promo.promo_type)}
        </span>
      </div>

      {/* Isi Utama Voucher */}
      <div className="flex min-w-0 flex-1 flex-col justify-between p-3">
        <div>
          <div className="flex items-start justify-between gap-2">
            <button
              type="button"
              onClick={() => onCopyCode(promo)}
              title={`Salin kode ${promo.code}`}
              className="inline-flex max-w-full cursor-pointer items-center gap-1.5 rounded-lg bg-[#F5C242]/20 px-2 py-0.5 font-mono text-[11px] font-bold uppercase text-[#141A21] transition-colors hover:bg-[#F5C242]/35 dark:bg-[#F5C242]/15 dark:text-[#F5C242] dark:hover:bg-[#F5C242]/25"
            >
              <Tag className="size-3 shrink-0" />
              <span className="truncate">{promo.code}</span>
              {isCopied ? (
                <Check className="size-3 shrink-0 text-emerald-700 dark:text-emerald-400" />
              ) : (
                <Copy className="size-3 shrink-0 opacity-65" />
              )}
            </button>

            <span className={`inline-flex shrink-0 items-center gap-1 text-[10px] font-semibold ${badge.textClass}`}>
              <span className={`size-1.5 rounded-full ${badge.dotClass}`} aria-hidden="true" />
              <span>{badge.label}</span>
            </span>
          </div>

          <h3 className="mt-1.5 truncate font-display text-[13px] font-bold tracking-tight text-[#141A21] dark:text-white">
            {promo.title}
          </h3>

          {promo.description && (
            <p className="mt-0.5 line-clamp-1 text-[11px] text-slate-500 dark:text-slate-400">
              {promo.description}
            </p>
          )}

          <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono text-[10.5px] tabular-nums text-slate-500 dark:text-slate-400">
            {promo.discount_type === 'percent' && promo.max_discount ? (
              <span>Maks. {formatCompactRupiah(toSafeNumber(promo.max_discount))}</span>
            ) : null}
            <span>{minBuy > 0 ? `Min. ${formatRupiah(minBuy)}` : 'Tanpa min. belanja'}</span>
            {promo.expires_at && (
              <span className="inline-flex items-center gap-1">
                <Calendar className="size-2.5" />
                {formatDate(promo.expires_at)}
              </span>
            )}
          </div>

          {limit !== null && (
            <div className="mt-2 space-y-1">
              <div className="flex items-center justify-between font-mono text-[10px] tabular-nums text-slate-500 dark:text-slate-400">
                <span>Kuota terpakai</span>
                <span className="font-bold text-[#141A21] dark:text-white">
                  {used}/{limit}
                </span>
              </div>
              <div className="h-1 w-full overflow-hidden rounded-full bg-black/[0.06] dark:bg-white/[0.08]">
                <motion.div
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: quotaPct }}
                  transition={{ duration: 0.35, ease: EASE_OUT }}
                  className={`h-full w-full origin-left rounded-full ${
                    quotaPct >= 1 ? 'bg-rose-500 dark:bg-rose-400' : 'bg-[#F5C242]'
                  }`}
                />
              </div>
            </div>
          )}
        </div>

        {/* Footer Aksi */}
        <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-black/[0.06] pt-2 dark:border-white/[0.08]">
          {limit === null ? (
            <span className="font-mono text-[10px] tabular-nums text-slate-400 dark:text-slate-500">
              Terpakai {used}x
            </span>
          ) : (
            <span className="text-[10px] text-slate-400 dark:text-slate-500">
              Sisa {Math.max(0, limit - used)}
            </span>
          )}

          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={isCardBusy}
              onClick={() => onEdit(promo)}
              aria-label={`Edit ${promo.code}`}
              className="inline-flex h-6 cursor-pointer items-center gap-1 rounded-full border border-black/[0.08] bg-[#F7F8FA] px-2 text-[10px] font-semibold text-[#141A21] transition-colors hover:bg-black/[0.05] disabled:opacity-45 dark:border-white/[0.08] dark:bg-[#1E2732] dark:text-slate-200 dark:hover:bg-[#263140]"
            >
              <Pencil className="size-2.5" />
              <span>Edit</span>
            </button>
            <button
              type="button"
              disabled={isCardBusy}
              onClick={() => onDuplicate(promo)}
              title="Duplikat kupon"
              aria-label={`Duplikat ${promo.code}`}
              className="grid size-6 cursor-pointer place-items-center rounded-full border border-black/[0.08] bg-[#F7F8FA] text-slate-600 transition-colors hover:text-[#141A21] disabled:opacity-45 dark:border-white/[0.08] dark:bg-[#1E2732] dark:text-slate-300 dark:hover:text-white"
            >
              <CopyPlus className="size-2.5" />
            </button>
            <button
              type="button"
              disabled={isCardBusy}
              onClick={() => onToggleActive(promo)}
              title={promo.is_active ? 'Nonaktifkan kupon' : 'Aktifkan kupon'}
              aria-label={promo.is_active ? `Nonaktifkan ${promo.code}` : `Aktifkan ${promo.code}`}
              className={`grid size-6 cursor-pointer place-items-center rounded-full border transition-colors disabled:opacity-45 ${
                promo.is_active
                  ? 'border-black/[0.08] bg-[#F7F8FA] text-slate-600 hover:text-[#141A21] dark:border-white/[0.08] dark:bg-[#1E2732] dark:text-slate-300 dark:hover:text-white'
                  : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:border-emerald-400/30 dark:text-emerald-400'
              }`}
            >
              {isToggling ? (
                <Loader2 className="size-2.5 animate-spin" />
              ) : promo.is_active ? (
                <EyeOff className="size-2.5" />
              ) : (
                <Eye className="size-2.5" />
              )}
            </button>
            <button
              type="button"
              disabled={isCardBusy}
              onClick={() => onRequestDelete(promo)}
              title="Hapus kupon"
              aria-label={`Hapus ${promo.code}`}
              className="grid size-6 cursor-pointer place-items-center rounded-full border border-rose-500/20 bg-rose-500/[0.07] text-rose-600 transition-colors hover:bg-rose-500/15 disabled:opacity-45 dark:border-rose-400/20 dark:bg-rose-500/10 dark:text-rose-400"
            >
              {isDeleting ? <Loader2 className="size-2.5 animate-spin" /> : <Trash2 className="size-2.5" />}
            </button>
          </div>
        </div>
      </div>
    </motion.article>
  );
}

interface PromoFormModalProps {
  initialPromo: PromoCoupon | null;
  isDuplicate: boolean;
  defaultMode: FormMode;
  onClose: () => void;
  onSaved: (message: string) => void;
}

function PromoFormModal({
  initialPromo,
  isDuplicate,
  defaultMode,
  onClose,
  onSaved,
}: PromoFormModalProps) {
  const toast = useToast();
  const fileRef = useRef<HTMLInputElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const mountedRef = useRef(true);

  const isEditing = Boolean(initialPromo && !isDuplicate);
  const initialHasImage = initialPromo ? isProductPromo(initialPromo) : defaultMode === 'product';

  const [mode, setMode] = useState<FormMode>(initialHasImage ? 'product' : 'coupon');
  const [code, setCode] = useState(
    initialPromo ? (isDuplicate ? buildDuplicateCode(initialPromo.code) : initialPromo.code) : ''
  );
  const [title, setTitle] = useState(initialPromo?.title ?? '');
  const [description, setDescription] = useState(initialPromo?.description ?? '');
  const [imageUrl, setImageUrl] = useState(initialPromo?.image_url ?? '');
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [localPreview, setLocalPreview] = useState<string | null>(null);
  const [showUrlInput, setShowUrlInput] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [previewFailed, setPreviewFailed] = useState<string | null>(null);

  const [promoType, setPromoType] = useState<'harian' | 'mingguan' | 'bulanan'>(
    initialPromo?.promo_type || 'harian'
  );
  const [discountType, setDiscountType] = useState<'fixed' | 'percent'>(
    initialPromo?.discount_type || 'fixed'
  );
  const [discountValue, setDiscountValue] = useState(
    initialPromo ? String(toSafeNumber(initialPromo.discount_value)) : '5000'
  );
  const [maxDiscount, setMaxDiscount] = useState(
    initialPromo?.max_discount ? String(toSafeNumber(initialPromo.max_discount)) : ''
  );
  const [minPurchase, setMinPurchase] = useState(
    initialPromo ? String(toSafeNumber(initialPromo.min_purchase)) : '30000'
  );
  const [usageLimit, setUsageLimit] = useState(
    initialPromo?.usage_limit ? String(toSafeNumber(initialPromo.usage_limit)) : ''
  );
  const [expiresAt, setExpiresAt] = useState(toDateTimeLocal(initialPromo?.expires_at));
  const [startActive, setStartActive] = useState(initialPromo ? Boolean(initialPromo.is_active) : true);

  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const modalTitleId = useId();
  const codeId = useId();
  const titleId = useId();
  const descId = useId();
  const urlId = useId();
  const discountValId = useId();
  const maxDiscountId = useId();
  const minBuyId = useId();
  const periodId = useId();
  const limitId = useId();
  const expiryId = useId();
  const activeCheckId = useId();

  useEffect(() => {
    mountedRef.current = true;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) onClose();
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      mountedRef.current = false;
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = null;
      }
    };
  }, [saving, onClose]);

  const activePreview = localPreview || imageUrl.trim() || null;
  const showPreviewImage = activePreview !== null && previewFailed !== activePreview;
  const hadExistingImage = Boolean(initialPromo?.image_url?.trim());

  const revokeObjectUrl = () => {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
  };

  const assignFile = (file: File | undefined) => {
    if (!file) return;
    if (!ALLOWED_TYPES.includes(file.type)) {
      toast.error('Format gambar harus JPG, PNG, atau WebP');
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

  const uploadBannerFile = async (file: File): Promise<string> => {
    const supabase = createClient();
    const blob = await compressImage(file);
    const ext = blob.type === 'image/webp' ? 'webp' : blob.type === 'image/png' ? 'png' : 'jpg';
    const path = `promos/${safeUuid()}.${ext}`;
    const { error } = await supabase.storage.from(BUCKET).upload(path, blob, {
      contentType: blob.type,
      cacheControl: '31536000',
    });
    if (error) throw new Error(`Gagal upload gambar: ${error.message}`);
    return supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const cleanCode = code.trim().toUpperCase().replace(/\s+/g, '');
    const cleanTitle = title.trim();

    if (!cleanCode) {
      setFormError('Kode promo wajib diisi.');
      return;
    }
    if (!cleanTitle) {
      setFormError('Judul promo wajib diisi.');
      return;
    }

    const numericDiscount = discountValue.trim() === '' ? 0 : Number(discountValue);
    if (!Number.isFinite(numericDiscount) || numericDiscount < 0) {
      setFormError('Nilai potongan harus berupa angka valid (≥ 0).');
      return;
    }
    if (discountType === 'percent' && numericDiscount > 100) {
      setFormError('Diskon persentase maksimal 100%.');
      return;
    }

    let numericMaxDiscount: number | null = null;
    if (discountType === 'percent' && maxDiscount.trim() !== '') {
      const parsedMax = Number(maxDiscount);
      if (!Number.isFinite(parsedMax) || parsedMax < 1) {
        setFormError('Maksimal potongan harus lebih dari Rp0.');
        return;
      }
      numericMaxDiscount = Math.round(parsedMax);
    }

    const numericMinPurchase = minPurchase.trim() === '' ? 0 : Number(minPurchase);
    if (!Number.isFinite(numericMinPurchase) || numericMinPurchase < 0) {
      setFormError('Minimal belanja harus berupa angka valid (≥ 0).');
      return;
    }

    let numericUsageLimit: number | null = null;
    if (usageLimit.trim() !== '') {
      const parsedLimit = Number(usageLimit);
      if (!Number.isFinite(parsedLimit) || !Number.isInteger(parsedLimit) || parsedLimit < 1) {
        setFormError('Kuota pemakaian harus bilangan bulat minimal 1.');
        return;
      }
      numericUsageLimit = parsedLimit;
    }

    let isoExpiry: string | null = null;
    if (expiresAt.trim() !== '') {
      const parsedDate = new Date(expiresAt);
      if (Number.isNaN(parsedDate.getTime())) {
        setFormError('Format tanggal kedaluwarsa tidak valid.');
        return;
      }
      isoExpiry = parsedDate.toISOString();
    }

    setSaving(true);
    try {
      let finalImageUrl: string | null = null;
      if (mode === 'product') {
        if (imageFile) {
          finalImageUrl = await uploadBannerFile(imageFile);
        } else {
          finalImageUrl = imageUrl.trim() || null;
        }
      }

      const payload = {
        code: cleanCode,
        title: cleanTitle,
        description: description.trim() || null,
        image_url: finalImageUrl,
        promo_type: promoType,
        discount_type: discountType,
        discount_value: numericDiscount,
        max_discount: numericMaxDiscount,
        min_purchase: Math.round(numericMinPurchase),
        usage_limit: numericUsageLimit,
        expires_at: isoExpiry,
      };

      if (isEditing && initialPromo) {
        await apiFetch(`/api/admin/promos/${initialPromo.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        if (!mountedRef.current) return;
        onSaved('Promo berhasil diperbarui');
      } else {
        await apiFetch('/api/admin/promos', {
          method: 'POST',
          body: JSON.stringify({ ...payload, is_active: startActive }),
        });
        if (!mountedRef.current) return;
        onSaved(
          isDuplicate
            ? `Duplikat promo ${cleanCode} dibuat`
            : mode === 'product' && finalImageUrl
              ? 'Promo produk baru diterbitkan'
              : 'Kupon baru diterbitkan'
        );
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

  const liveDiscountText = formatDiscountSummary(
    discountType,
    Math.max(0, toSafeNumber(discountValue)),
    maxDiscount.trim() ? toSafeNumber(maxDiscount) : null
  );
  const liveMinBuy = Math.max(0, toSafeNumber(minPurchase));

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
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-black/[0.06] px-4 py-3 sm:px-5 dark:border-white/[0.08]">
          <div className="flex items-center gap-2.5">
            <span className="grid size-8 place-items-center rounded-xl bg-[#F5C242]/20 text-[#B8890D] dark:bg-[#F5C242]/15 dark:text-[#F5C242]">
              {mode === 'product' ? <ImagePlus className="size-4" /> : <Ticket className="size-4" />}
            </span>
            <div>
              <h2
                id={modalTitleId}
                className="font-display text-sm font-bold tracking-tight text-[#141A21] sm:text-base dark:text-white"
              >
                {isEditing
                  ? `Edit ${mode === 'product' ? 'Promo Produk' : 'Kupon'}`
                  : isDuplicate
                    ? 'Duplikat Promo / Kupon'
                    : 'Buat Promo Baru'}
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Switch Mode Promo Produk vs Kupon */}
            <div
              className="inline-flex items-center gap-0.5 rounded-full border border-black/[0.06] bg-[#F7F8FA] p-0.5 dark:border-white/[0.08] dark:bg-[#0F1419]"
              role="group"
              aria-label="Jenis tampilan promo"
            >
              {(
                [
                  { id: 'product', label: 'Promo Produk' },
                  { id: 'coupon', label: 'Kupon' },
                ] as const
              ).map((item) => {
                const active = mode === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    disabled={saving}
                    onClick={() => setMode(item.id)}
                    className={`relative cursor-pointer rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                      active
                        ? 'text-[#141A21]'
                        : 'text-slate-500 hover:text-[#141A21] dark:text-slate-400 dark:hover:text-white'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="promo-form-mode-pill"
                        transition={PILL_SPRING}
                        className="absolute inset-0 rounded-full bg-[#F5C242]"
                      />
                    )}
                    <span className="relative z-10">{item.label}</span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              aria-label="Tutup form"
              className="grid size-8 cursor-pointer place-items-center rounded-full border border-black/[0.08] text-slate-500 transition-colors hover:bg-[#F7F8FA] hover:text-[#141A21] disabled:opacity-50 dark:border-white/[0.08] dark:text-slate-400 dark:hover:bg-[#1E2732] dark:hover:text-white"
            >
              <X className="size-4" />
            </button>
          </div>
        </div>

        {/* Body Scrollable Kompak */}
        <div className="flex-1 space-y-3.5 overflow-y-auto px-4 py-3.5 sm:px-5 sm:py-4">
          <AnimatePresence>
            {formError && (
              <motion.div
                key="form-error"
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

          {/* Upload Gambar Ringkas (hanya muncul pada mode Promo Produk) */}
          <AnimatePresence initial={false}>
            {mode === 'product' ? (
              <motion.div
                key="image-section"
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.18, ease: EASE_OUT }}
                className="flex flex-col gap-3 rounded-2xl border border-black/[0.06] bg-[#F7F8FA]/80 p-3 sm:flex-row sm:items-center dark:border-white/[0.08] dark:bg-[#0F1419]/60"
              >
                {/* Kotak Preview / Dropzone object-contain agar gambar selalu jelas */}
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
                  className={`group relative flex h-28 w-full shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-xl border border-dashed bg-white p-1.5 transition-colors sm:w-36 dark:bg-[#141B22] ${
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
                        alt="Preview gambar promo"
                        onError={() => setPreviewFailed(activePreview)}
                        className="size-full object-contain"
                      />
                      <span className="absolute inset-x-1.5 bottom-1.5 rounded-lg bg-[#0F1419]/75 py-0.5 text-center text-[10px] font-semibold text-white opacity-0 transition-opacity group-hover:opacity-100">
                        Ganti Gambar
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

                {/* Info & kontrol ringkas gambar */}
                <div className="min-w-0 flex-1 space-y-2">
                  <div>
                    <p className="text-xs font-semibold text-[#141A21] dark:text-white">
                      Gambar Produk / Banner
                    </p>
                    <p className="mt-0.5 text-[11px] leading-snug text-slate-500 dark:text-slate-400">
                      Tampil di seksi <strong className="font-semibold text-[#141A21] dark:text-slate-200">Promo Produk (Grid 5)</strong>. Pakai <span className="font-mono">object-contain</span> agar foto tidak terpotong.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => fileRef.current?.click()}
                      className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-full border border-black/[0.08] bg-white px-2.5 text-[11px] font-semibold text-[#141A21] hover:border-[#F5C242] dark:border-white/[0.08] dark:bg-[#1E2732] dark:text-white"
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
                        Link gambar promo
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
                          setImageUrl(e.target.value);
                        }}
                        placeholder="https://… (kosongkan jika unggah file)"
                        className="h-8 w-full rounded-lg border border-black/[0.08] bg-white px-2.5 text-[11px] text-[#141A21] outline-none placeholder:text-slate-400 focus:border-[#F5C242] dark:border-white/[0.08] dark:bg-[#141B22] dark:text-white dark:placeholder:text-slate-500"
                      />
                    </div>
                  )}

                  {imageFile && (
                    <p className="truncate font-mono text-[10px] text-slate-500 dark:text-slate-400">
                      File: {imageFile.name}
                    </p>
                  )}
                </div>
              </motion.div>
            ) : isEditing && hadExistingImage ? (
              <motion.p
                key="coupon-warning"
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                className="flex items-center gap-1.5 rounded-xl border border-[#F5C242]/35 bg-[#F5C242]/10 px-3 py-2 text-[11px] text-[#141A21] dark:border-[#F5C242]/30 dark:text-[#F5C242]"
              >
                <Info className="size-3.5 shrink-0" />
                <span>Menyimpan sebagai Kupon akan melepas gambar dan memindahkannya ke seksi Kupon &amp; Voucher.</span>
              </motion.p>
            ) : null}
          </AnimatePresence>

          {/* Grid Input Utama (Ringkas & Seimbang) */}
          <div className="grid gap-3 sm:grid-cols-2">
            {/* Kode Promo + Tombol Acak */}
            <div>
              <label htmlFor={codeId} className={FIELD_LABEL_CLASS}>
                Kode Promo / Kupon *
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  id={codeId}
                  required
                  disabled={saving}
                  value={code}
                  onChange={(e) => {
                    setCode(e.target.value.toUpperCase().replace(/\s+/g, ''));
                    setFormError(null);
                  }}
                  placeholder="Contoh: HEMAT10"
                  className={`${FIELD_INPUT_CLASS} font-mono font-bold uppercase tracking-wide`}
                />
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => {
                    setCode(generatePromoCode(mode === 'product' ? 'PROMO' : 'HEMAT'));
                    setFormError(null);
                  }}
                  title="Buat kode acak"
                  aria-label="Buat kode promo acak"
                  className="grid h-9 w-9 shrink-0 cursor-pointer place-items-center rounded-xl border border-black/[0.08] bg-[#F7F8FA] text-slate-600 transition-colors hover:border-[#F5C242] hover:text-[#141A21] disabled:opacity-50 dark:border-white/[0.08] dark:bg-[#171F28] dark:text-slate-300 dark:hover:text-white"
                >
                  <Shuffle className="size-3.5" />
                </button>
              </div>
            </div>

            {/* Judul Promo */}
            <div>
              <label htmlFor={titleId} className={FIELD_LABEL_CLASS}>
                Judul Promo *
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
                placeholder="Contoh: Diskon Akhir Pekan"
                className={FIELD_INPUT_CLASS}
              />
            </div>

            {/* Jenis Potongan Pill */}
            <div>
              <span className={FIELD_LABEL_CLASS}>Jenis Potongan</span>
              <div className="grid h-9 grid-cols-2 gap-1 rounded-xl border border-black/[0.08] bg-[#F7F8FA] p-0.5 dark:border-white/[0.08] dark:bg-[#171F28]">
                {(
                  [
                    { id: 'fixed', label: 'Nominal (Rp)' },
                    { id: 'percent', label: 'Persen (%)' },
                  ] as const
                ).map((opt) => {
                  const active = discountType === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={saving}
                      onClick={() => {
                        setDiscountType(opt.id);
                        if (opt.id === 'percent' && toSafeNumber(discountValue) > 100) {
                          setDiscountValue('10');
                        }
                        if (opt.id === 'fixed' && toSafeNumber(discountValue) <= 100) {
                          setDiscountValue('5000');
                        }
                      }}
                      className={`relative cursor-pointer rounded-lg text-[11px] font-semibold transition-colors ${
                        active
                          ? 'text-[#141A21]'
                          : 'text-slate-500 hover:text-[#141A21] dark:text-slate-400 dark:hover:text-white'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="promo-discount-type-pill"
                          transition={PILL_SPRING}
                          className="absolute inset-0 rounded-lg bg-[#F5C242]"
                        />
                      )}
                      <span className="relative z-10">{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Nilai Potongan + Chip Preset Cepat */}
            <div>
              <div className="mb-1 flex items-center justify-between gap-2">
                <label
                  htmlFor={discountValId}
                  className="text-[11px] font-semibold text-slate-600 dark:text-slate-300"
                >
                  {discountType === 'fixed' ? 'Nominal (Rp)' : 'Diskon (%)'}
                </label>
                <div className="flex items-center gap-1">
                  {(discountType === 'fixed' ? FIXED_PRESETS : PERCENT_PRESETS).map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      disabled={saving}
                      onClick={() => setDiscountValue(String(preset))}
                      className={`cursor-pointer rounded px-1.5 py-0.5 font-mono text-[9.5px] font-bold tabular-nums transition-colors ${
                        discountValue === String(preset)
                          ? 'bg-[#141A21] text-white dark:bg-[#F5C242] dark:text-[#141A21]'
                          : 'bg-black/[0.05] text-slate-600 hover:bg-black/[0.1] dark:bg-white/[0.08] dark:text-slate-300 dark:hover:bg-white/[0.14]'
                      }`}
                    >
                      {discountType === 'fixed' ? formatCompactRupiah(preset) : `${preset}%`}
                    </button>
                  ))}
                </div>
              </div>
              <input
                id={discountValId}
                type="number"
                min={0}
                max={discountType === 'percent' ? 100 : undefined}
                inputMode="numeric"
                disabled={saving}
                value={discountValue}
                onChange={(e) => setDiscountValue(e.target.value)}
                placeholder="0"
                className={`${FIELD_INPUT_CLASS} font-mono font-bold tabular-nums`}
              />
            </div>

            {/* Maksimal Potongan (muncul hanya jika Persen) */}
            {discountType === 'percent' && (
              <div>
                <label htmlFor={maxDiscountId} className={FIELD_LABEL_CLASS}>
                  Maks. Potongan (Rp)
                </label>
                <input
                  id={maxDiscountId}
                  type="number"
                  min={1}
                  inputMode="numeric"
                  disabled={saving}
                  value={maxDiscount}
                  onChange={(e) => setMaxDiscount(e.target.value)}
                  placeholder="Contoh: 15000 (opsional)"
                  className={`${FIELD_INPUT_CLASS} font-mono tabular-nums`}
                />
              </div>
            )}

            {/* Minimal Belanja */}
            <div>
              <label htmlFor={minBuyId} className={FIELD_LABEL_CLASS}>
                Minimal Belanja (Rp)
              </label>
              <input
                id={minBuyId}
                type="number"
                min={0}
                inputMode="numeric"
                disabled={saving}
                value={minPurchase}
                onChange={(e) => setMinPurchase(e.target.value)}
                placeholder="0 = tanpa minimal"
                className={`${FIELD_INPUT_CLASS} font-mono tabular-nums`}
              />
            </div>

            {/* Kategori Tampilan */}
            <div>
              <label htmlFor={periodId} className={FIELD_LABEL_CLASS}>
                Kategori Periode
              </label>
              <select
                id={periodId}
                disabled={saving}
                value={promoType}
                onChange={(e) => setPromoType(e.target.value as 'harian' | 'mingguan' | 'bulanan')}
                className={`${FIELD_INPUT_CLASS} cursor-pointer [color-scheme:light] dark:[color-scheme:dark]`}
              >
                <option value="harian">Promo Hari Ini</option>
                <option value="mingguan">Promo Mingguan</option>
                <option value="bulanan">Promo Bulanan</option>
              </select>
            </div>

            {/* Kuota Pemakaian */}
            <div>
              <label htmlFor={limitId} className={FIELD_LABEL_CLASS}>
                Kuota Pakai (Opsional)
              </label>
              <input
                id={limitId}
                type="number"
                min={1}
                step={1}
                inputMode="numeric"
                disabled={saving}
                value={usageLimit}
                onChange={(e) => setUsageLimit(e.target.value)}
                placeholder="Kosong = tanpa batas"
                className={`${FIELD_INPUT_CLASS} font-mono tabular-nums`}
              />
            </div>

            {/* Masa Berlaku + Quick Chips */}
            <div className={discountType === 'percent' ? 'sm:col-span-2' : ''}>
              <div className="mb-1 flex items-center justify-between gap-2">
                <label
                  htmlFor={expiryId}
                  className="text-[11px] font-semibold text-slate-600 dark:text-slate-300"
                >
                  Berlaku Sampai (Opsional)
                </label>
                <div className="flex items-center gap-1">
                  {EXPIRY_PRESETS.map((p) => (
                    <button
                      key={p.label}
                      type="button"
                      disabled={saving}
                      onClick={() => setExpiresAt(addDaysToInput(p.days))}
                      className="cursor-pointer rounded bg-black/[0.05] px-1.5 py-0.5 font-mono text-[9.5px] font-bold text-slate-600 hover:bg-black/[0.1] dark:bg-white/[0.08] dark:text-slate-300 dark:hover:bg-white/[0.14]"
                    >
                      {p.label}
                    </button>
                  ))}
                  {expiresAt && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => setExpiresAt('')}
                      className="cursor-pointer rounded bg-rose-500/10 px-1.5 py-0.5 text-[9.5px] font-bold text-rose-600 hover:bg-rose-500/20 dark:text-rose-400"
                    >
                      Reset
                    </button>
                  )}
                </div>
              </div>
              <input
                id={expiryId}
                type="datetime-local"
                disabled={saving}
                value={expiresAt}
                onChange={(e) => setExpiresAt(e.target.value)}
                className={`${FIELD_INPUT_CLASS} font-mono [color-scheme:light] dark:[color-scheme:dark]`}
              />
            </div>

            {/* Deskripsi Ringkas */}
            <div className="sm:col-span-2">
              <label htmlFor={descId} className={FIELD_LABEL_CLASS}>
                Keterangan / Syarat Singkat (Opsional)
              </label>
              <input
                id={descId}
                disabled={saving}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Mis. Berlaku untuk semua belanja sembako via web…"
                className={FIELD_INPUT_CLASS}
              />
            </div>
          </div>

          {/* Toggle Langsung Aktif (mode buat baru / duplikat) */}
          {!isEditing && (
            <label
              htmlFor={activeCheckId}
              className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300"
            >
              <input
                id={activeCheckId}
                type="checkbox"
                checked={startActive}
                onChange={(e) => setStartActive(e.target.checked)}
                className="size-3.5 cursor-pointer rounded accent-[#F5C242]"
              />
              <span>Langsung aktifkan setelah disimpan</span>
            </label>
          )}
        </div>

        {/* Footer Sticky Kompak dengan Ringkasan Live */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-black/[0.06] bg-[#F7F8FA]/80 px-4 py-3 sm:px-5 dark:border-white/[0.08] dark:bg-[#0F1419]/80">
          <p className="min-w-0 truncate text-[11px] text-slate-500 dark:text-slate-400">
            <span className="font-mono font-bold text-[#B8890D] dark:text-[#F5C242]">
              {liveDiscountText}
            </span>
            <span>
              {' '}
              · {liveMinBuy > 0 ? `min. ${formatRupiah(liveMinBuy)}` : 'tanpa min.'}
            </span>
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
                    : 'Terbitkan Promo'}
              </span>
            </motion.button>
          </div>
        </div>
      </motion.form>
    </motion.div>
  );
}

interface DeletePromoModalProps {
  promo: PromoCoupon;
  deleting: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

function DeletePromoModal({
  promo,
  deleting,
  onCancel,
  onConfirm,
}: DeletePromoModalProps) {
  const titleId = useId();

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
              Hapus {promo.code}?
            </h2>
            <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              Promo <strong className="font-semibold text-[#141A21] dark:text-slate-200">{promo.title}</strong> akan dihapus permanen dan tidak lagi bisa dipakai pelanggan.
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

export function AdminPromosView() {
  const toast = useToast();
  const toastRef = useRef(toast);
  const mountedRef = useRef(true);
  const requestIdRef = useRef(0);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const csvTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [promos, setPromos] = useState<PromoCoupon[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number | null>(null);

  // Filters & sorting
  const [scope, setScope] = useState<PromoScope>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [periodFilter, setPeriodFilter] = useState<PeriodFilter>('all');
  const [sortBy, setSortBy] = useState<SortOption>('default');
  const [query, setQuery] = useState('');

  // Modal & action state
  const [formState, setFormState] = useState<{
    open: boolean;
    promo: PromoCoupon | null;
    isDuplicate: boolean;
    defaultMode: FormMode;
  }>({ open: false, promo: null, isDuplicate: false, defaultMode: 'product' });
  const [deleteTarget, setDeleteTarget] = useState<PromoCoupon | null>(null);
  const [busy, setBusy] = useState<BusyState>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [csvDone, setCsvDone] = useState(false);

  const searchId = useId();
  const periodId = useId();
  const sortId = useId();

  useEffect(() => {
    toastRef.current = toast;
  }, [toast]);

  useEffect(() => {
    mountedRef.current = true;
    const raf = requestAnimationFrame(() => setNowMs(Date.now()));
    const interval = setInterval(() => setNowMs(Date.now()), 60_000);
    return () => {
      mountedRef.current = false;
      cancelAnimationFrame(raf);
      clearInterval(interval);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      if (csvTimerRef.current) clearTimeout(csvTimerRef.current);
    };
  }, []);

  const fetchPromos = useCallback(async (isRefresh: boolean) => {
    const reqId = ++requestIdRef.current;
    if (isRefresh) setRefreshing(true);
    setError(null);

    try {
      const data = await apiFetch<PromoCoupon[]>('/api/admin/promos');
      if (!mountedRef.current || reqId !== requestIdRef.current) return;
      setPromos(Array.isArray(data) ? data : []);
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
      await fetchPromos(false);
    })();
    return () => {
      active = false;
    };
  }, [fetchPromos]);

  const stats = useMemo(() => {
    const list = promos ?? [];
    let productCount = 0;
    let couponCount = 0;
    let activeCount = 0;
    let attentionCount = 0;
    let totalUsed = 0;
    let inactiveCount = 0;

    for (const p of list) {
      if (isProductPromo(p)) productCount += 1;
      else couponCount += 1;

      totalUsed += Math.max(0, toSafeNumber(p.used_count));
      const health = getPromoHealth(p, nowMs);
      if (health === 'active') activeCount += 1;
      else if (health === 'inactive') inactiveCount += 1;
      else attentionCount += 1;
    }

    return {
      total: list.length,
      productCount,
      couponCount,
      activeCount,
      inactiveCount,
      attentionCount,
      totalUsed,
    };
  }, [promos, nowMs]);

  const filtered = useMemo(() => {
    const list = promos ?? [];
    const q = query.trim().toLowerCase();

    const matched = list.filter((p) => {
      if (periodFilter !== 'all' && (p.promo_type || 'harian') !== periodFilter) return false;

      if (statusFilter !== 'all') {
        const health = getPromoHealth(p, nowMs);
        if (statusFilter === 'active' && health !== 'active' && health !== 'expiring') return false;
        if (statusFilter === 'inactive' && health !== 'inactive') return false;
        if (
          statusFilter === 'attention' &&
          health !== 'expiring' &&
          health !== 'expired' &&
          health !== 'exhausted' &&
          health !== 'inactive'
        ) {
          return false;
        }
      }

      if (q) {
        const hay = `${p.code} ${p.title} ${p.description ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }

      return true;
    });

    if (sortBy === 'default') return matched;

    return [...matched].sort((a, b) => {
      if (sortBy === 'code_asc') return a.code.localeCompare(b.code, 'id');
      if (sortBy === 'most_used') {
        return toSafeNumber(b.used_count) - toSafeNumber(a.used_count);
      }
      if (sortBy === 'biggest_discount') {
        const score = (p: PromoCoupon) =>
          p.discount_type === 'percent'
            ? toSafeNumber(p.max_discount) || toSafeNumber(p.discount_value) * 1000
            : toSafeNumber(p.discount_value);
        return score(b) - score(a);
      }
      const timeA = a.expires_at ? new Date(a.expires_at).getTime() : Number.MAX_SAFE_INTEGER;
      const timeB = b.expires_at ? new Date(b.expires_at).getTime() : Number.MAX_SAFE_INTEGER;
      return timeA - timeB;
    });
  }, [promos, query, periodFilter, statusFilter, sortBy, nowMs]);

  const productPromos = useMemo(() => filtered.filter(isProductPromo), [filtered]);
  const couponPromos = useMemo(() => filtered.filter((p) => !isProductPromo(p)), [filtered]);

  const visibleCount =
    scope === 'product'
      ? productPromos.length
      : scope === 'coupon'
        ? couponPromos.length
        : productPromos.length + couponPromos.length;

  const hasActiveFilter =
    query.trim().length > 0 ||
    scope !== 'all' ||
    statusFilter !== 'all' ||
    periodFilter !== 'all' ||
    sortBy !== 'default';

  const handleCopyCode = useCallback(async (promo: PromoCoupon) => {
    const ok = await copyTextSafe(promo.code);
    if (!ok) {
      toastRef.current.error('Gagal menyalin kode promo');
      return;
    }
    setCopiedId(promo.id);
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    copyTimerRef.current = setTimeout(() => setCopiedId(null), 1800);
    toastRef.current.success(`Kode ${promo.code} disalin`);
  }, []);

  const handleOpenCreate = useCallback((defaultMode: FormMode) => {
    setFormState({ open: true, promo: null, isDuplicate: false, defaultMode });
  }, []);

  const handleOpenEdit = useCallback((promo: PromoCoupon) => {
    setFormState({
      open: true,
      promo,
      isDuplicate: false,
      defaultMode: isProductPromo(promo) ? 'product' : 'coupon',
    });
  }, []);

  const handleOpenDuplicate = useCallback((promo: PromoCoupon) => {
    setFormState({
      open: true,
      promo,
      isDuplicate: true,
      defaultMode: isProductPromo(promo) ? 'product' : 'coupon',
    });
  }, []);

  const handleCloseForm = useCallback(() => {
    setFormState((prev) => ({ ...prev, open: false }));
  }, []);

  const handleFormSaved = useCallback(
    async (msg: string) => {
      setFormState((prev) => ({ ...prev, open: false }));
      toastRef.current.success(msg);
      await fetchPromos(true);
    },
    [fetchPromos]
  );

  const handleToggleActive = useCallback(
    async (promo: PromoCoupon) => {
      setBusy({ id: promo.id, action: 'toggle' });
      try {
        await apiFetch(`/api/admin/promos/${promo.id}`, {
          method: 'PUT',
          body: JSON.stringify({ is_active: !promo.is_active }),
        });
        if (!mountedRef.current) return;
        toastRef.current.success(
          promo.is_active ? `${promo.code} dinonaktifkan` : `${promo.code} diaktifkan`
        );
        await fetchPromos(true);
      } catch (e) {
        if (!mountedRef.current) return;
        toastRef.current.error(errorMessage(e));
      } finally {
        if (mountedRef.current) setBusy(null);
      }
    },
    [fetchPromos]
  );

  const handleConfirmDelete = useCallback(async () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    setBusy({ id: target.id, action: 'delete' });
    try {
      await apiFetch(`/api/admin/promos/${target.id}`, { method: 'DELETE' });
      if (!mountedRef.current) return;
      setDeleteTarget(null);
      toastRef.current.success(`Promo ${target.code} dihapus`);
      await fetchPromos(true);
    } catch (e) {
      if (!mountedRef.current) return;
      toastRef.current.error(errorMessage(e));
    } finally {
      if (mountedRef.current) setBusy(null);
    }
  }, [deleteTarget, fetchPromos]);

  const handleExportCsv = useCallback(() => {
    const itemsToExport =
      scope === 'product'
        ? productPromos
        : scope === 'coupon'
          ? couponPromos
          : filtered;

    try {
      const headers = [
        'Kode',
        'Tipe',
        'Judul',
        'Periode',
        'Jenis Diskon',
        'Nilai Diskon',
        'Maks Potongan',
        'Min Belanja',
        'Terpakai',
        'Kuota',
        'Berlaku Sampai',
        'Status',
      ];
      const rows = itemsToExport.map((p) => {
        const health = getHealthBadge(getPromoHealth(p, nowMs)).label;
        return [
          escapeCsvCell(p.code),
          escapeCsvCell(isProductPromo(p) ? 'Promo Produk' : 'Kupon/Voucher'),
          escapeCsvCell(p.title),
          escapeCsvCell(getPeriodLabel(p.promo_type)),
          escapeCsvCell(p.discount_type === 'percent' ? 'Persen' : 'Nominal'),
          escapeCsvCell(toSafeNumber(p.discount_value)),
          escapeCsvCell(p.max_discount ? toSafeNumber(p.max_discount) : ''),
          escapeCsvCell(toSafeNumber(p.min_purchase)),
          escapeCsvCell(toSafeNumber(p.used_count)),
          escapeCsvCell(p.usage_limit ?? 'Tanpa batas'),
          escapeCsvCell(p.expires_at ? formatDate(p.expires_at) : ''),
          escapeCsvCell(health),
        ].join(',');
      });

      const csv = `\uFEFF${[headers.map(escapeCsvCell).join(','), ...rows].join('\r\n')}`;
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const now = new Date();
      const dateStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
      const link = document.createElement('a');
      link.href = url;
      link.download = `promo-kupon-${dateStr}.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      setCsvDone(true);
      if (csvTimerRef.current) clearTimeout(csvTimerRef.current);
      csvTimerRef.current = setTimeout(() => setCsvDone(false), 2000);
      toastRef.current.success(`${itemsToExport.length} data diekspor ke CSV`);
    } catch {
      toastRef.current.error('Gagal mengekspor CSV');
    }
  }, [scope, productPromos, couponPromos, filtered, nowMs]);

  const handleResetFilters = useCallback(() => {
    setScope('all');
    setStatusFilter('all');
    setPeriodFilter('all');
    setSortBy('default');
    setQuery('');
  }, []);

  if (loading && promos === null) {
    return <PromosSkeleton />;
  }

  const contentKey =
    promos === null && error
      ? 'load-error'
      : visibleCount === 0
        ? `empty-${scope}`
        : `${scope}-${statusFilter}-${periodFilter}-${sortBy}`;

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
                Promosi &amp; Diskon
              </span>
            </div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-[#141A21] dark:text-white">
              Promo &amp; Kupon
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <motion.button
              type="button"
              whileTap={visibleCount === 0 ? undefined : { scale: 0.96 }}
              disabled={visibleCount === 0}
              onClick={handleExportCsv}
              title="Ekspor data tampil ke CSV"
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border border-black/[0.08] bg-white px-3 text-xs font-semibold text-slate-700 transition-colors hover:bg-[#F7F8FA] hover:text-[#141A21] disabled:cursor-not-allowed disabled:opacity-45 dark:border-white/[0.08] dark:bg-[#141B22] dark:text-slate-300 dark:hover:bg-[#1E2732] dark:hover:text-white"
            >
              {csvDone ? (
                <Check className="size-3.5 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <Download className="size-3.5" />
              )}
              <span>{csvDone ? 'Tersimpan' : 'CSV'}</span>
            </motion.button>

            <motion.button
              type="button"
              whileTap={refreshing ? undefined : { scale: 0.94 }}
              disabled={refreshing}
              onClick={() => fetchPromos(true)}
              title="Muat ulang promo"
              aria-label="Muat ulang promo"
              className="grid size-9 cursor-pointer place-items-center rounded-full border border-black/[0.08] bg-white text-slate-600 transition-colors hover:bg-[#F7F8FA] hover:text-[#141A21] disabled:opacity-50 dark:border-white/[0.08] dark:bg-[#141B22] dark:text-slate-300 dark:hover:bg-[#1E2732] dark:hover:text-white"
            >
              <RefreshCw className={`size-4 ${refreshing ? 'animate-spin' : ''}`} />
            </motion.button>

            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              onClick={() => handleOpenCreate(scope === 'coupon' ? 'coupon' : 'product')}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full bg-[#F5C242] px-4 text-xs font-bold text-[#141A21] transition-colors hover:bg-[#E8B32E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C242]/60"
            >
              <Plus className="size-3.5" />
              <span>Buat Promo</span>
            </motion.button>
          </div>
        </motion.header>

        {/* Error Banner */}
        <AnimatePresence>
          {error && (
            <motion.div
              key="promos-error"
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
                  onClick={() => fetchPromos(true)}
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

        {/* 4 Kartu KPI Interaktif Nyata */}
        {promos !== null && (
          <section
            aria-label="Ringkasan promo dan kupon"
            className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4"
          >
            <button
              type="button"
              onClick={handleResetFilters}
              className={`flex cursor-pointer flex-col justify-between rounded-2xl border p-3.5 text-left transition-all duration-200 hover:-translate-y-0.5 ${
                scope === 'all' && statusFilter === 'all'
                  ? 'border-[#F5C242] bg-[#F5C242]/[0.05] dark:border-[#F5C242] dark:bg-[#F5C242]/[0.08]'
                  : 'border-black/[0.06] bg-white dark:border-white/[0.08] dark:bg-[#141B22]'
              }`}
            >
              <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">
                Total Promo
              </span>
              <p className="mt-1 font-mono text-xl font-bold tabular-nums text-[#141A21] dark:text-white">
                {stats.total}
              </p>
              <span className="mt-1 font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                {stats.totalUsed}x dipakai pelanggan
              </span>
            </button>

            <button
              type="button"
              onClick={() => setScope((prev) => (prev === 'product' ? 'all' : 'product'))}
              aria-pressed={scope === 'product'}
              className={`flex cursor-pointer flex-col justify-between rounded-2xl border p-3.5 text-left transition-all duration-200 hover:-translate-y-0.5 ${
                scope === 'product'
                  ? 'border-[#F5C242] bg-[#F5C242]/[0.05] dark:border-[#F5C242] dark:bg-[#F5C242]/[0.08]'
                  : 'border-black/[0.06] bg-white dark:border-white/[0.08] dark:bg-[#141B22]'
              }`}
            >
              <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">
                Promo Produk
              </span>
              <p className="mt-1 font-mono text-xl font-bold tabular-nums text-[#141A21] dark:text-white">
                {stats.productCount}
              </p>
              <span className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                Bergambar · Grid 5
              </span>
            </button>

            <button
              type="button"
              onClick={() => setScope((prev) => (prev === 'coupon' ? 'all' : 'coupon'))}
              aria-pressed={scope === 'coupon'}
              className={`flex cursor-pointer flex-col justify-between rounded-2xl border p-3.5 text-left transition-all duration-200 hover:-translate-y-0.5 ${
                scope === 'coupon'
                  ? 'border-[#F5C242] bg-[#F5C242]/[0.05] dark:border-[#F5C242] dark:bg-[#F5C242]/[0.08]'
                  : 'border-black/[0.06] bg-white dark:border-white/[0.08] dark:bg-[#141B22]'
              }`}
            >
              <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">
                Kupon &amp; Voucher
              </span>
              <p className="mt-1 font-mono text-xl font-bold tabular-nums text-[#141A21] dark:text-white">
                {stats.couponCount}
              </p>
              <span className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                Kode diskon belanja
              </span>
            </button>

            <button
              type="button"
              onClick={() =>
                setStatusFilter((prev) => (prev === 'attention' ? 'all' : 'attention'))
              }
              aria-pressed={statusFilter === 'attention'}
              className={`flex cursor-pointer flex-col justify-between rounded-2xl border p-3.5 text-left transition-all duration-200 hover:-translate-y-0.5 ${
                statusFilter === 'attention'
                  ? 'border-[#F5C242] bg-[#F5C242]/[0.05] dark:border-[#F5C242] dark:bg-[#F5C242]/[0.08]'
                  : 'border-black/[0.06] bg-white dark:border-white/[0.08] dark:bg-[#141B22]'
              }`}
            >
              <div className="flex w-full items-center justify-between gap-2">
                <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">
                  Perlu Cek
                </span>
                <Clock
                  className={`size-3.5 ${
                    stats.attentionCount > 0
                      ? 'text-[#B8890D] dark:text-[#F5C242]'
                      : 'text-emerald-500 dark:text-emerald-400'
                  }`}
                />
              </div>
              <p
                className={`mt-1 font-mono text-xl font-bold tabular-nums ${
                  stats.attentionCount > 0
                    ? 'text-[#B8890D] dark:text-[#F5C242]'
                    : 'text-emerald-600 dark:text-emerald-400'
                }`}
              >
                {stats.attentionCount + stats.inactiveCount}
              </p>
              <span className="mt-1 truncate font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                {stats.attentionCount + stats.inactiveCount === 0
                  ? 'Semua aktif & aman'
                  : `${stats.attentionCount} batas · ${stats.inactiveCount} off`}
              </span>
            </button>
          </section>
        )}

        {/* Toolbar Filter Ringkas */}
        <section
          aria-label="Filter dan pencarian promo"
          className="rounded-2xl border border-black/[0.06] bg-white p-3 dark:border-white/[0.08] dark:bg-[#141B22]"
        >
          <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
            {/* Kiri: Scope Pill */}
            <div className="-mx-0.5 max-w-full overflow-x-auto px-0.5">
              <div className="inline-flex min-w-max items-center gap-0.5 rounded-full border border-black/[0.06] bg-[#F7F8FA] p-0.5 dark:border-white/[0.08] dark:bg-[#0F1419]">
                {SCOPE_TABS.map((tab) => {
                  const active = scope === tab.id;
                  const count =
                    tab.id === 'product'
                      ? productPromos.length
                      : tab.id === 'coupon'
                        ? couponPromos.length
                        : productPromos.length + couponPromos.length;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setScope(tab.id)}
                      className={`relative inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-semibold transition-colors ${
                        active
                          ? 'text-[#141A21]'
                          : 'text-slate-600 hover:text-[#141A21] dark:text-slate-400 dark:hover:text-white'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="promo-scope-pill"
                          transition={PILL_SPRING}
                          className="absolute inset-0 rounded-full bg-[#F5C242]"
                        />
                      )}
                      <span className="relative z-10">{tab.label}</span>
                      <span
                        className={`relative z-10 font-mono text-[10px] font-bold tabular-nums ${
                          active ? 'text-[#141A21]/75' : 'text-slate-400 dark:text-slate-500'
                        }`}
                      >
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Kanan: Search, Periode, Status, Sort */}
            <div className="flex flex-1 flex-wrap items-center gap-2 lg:justify-end">
              <div className="relative min-w-[180px] flex-1 sm:max-w-[220px]">
                <label htmlFor={searchId} className="sr-only">
                  Cari kode atau judul promo
                </label>
                <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
                <input
                  id={searchId}
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Cari kode atau judul…"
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

              <label htmlFor={periodId} className="sr-only">
                Filter periode promo
              </label>
              <select
                id={periodId}
                value={periodFilter}
                onChange={(e) => setPeriodFilter(e.target.value as PeriodFilter)}
                className="h-9 cursor-pointer rounded-full border border-black/[0.06] bg-[#F7F8FA] px-3 text-xs font-medium text-[#141A21] outline-none [color-scheme:light] focus:border-[#F5C242] dark:border-white/[0.08] dark:bg-[#171F28] dark:text-white dark:[color-scheme:dark]"
              >
                {PERIOD_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter status promo"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
                className="h-9 cursor-pointer rounded-full border border-black/[0.06] bg-[#F7F8FA] px-3 text-xs font-medium text-[#141A21] outline-none [color-scheme:light] focus:border-[#F5C242] dark:border-white/[0.08] dark:bg-[#171F28] dark:text-white dark:[color-scheme:dark]"
              >
                {STATUS_TABS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>

              <div className="relative">
                <label htmlFor={sortId} className="sr-only">
                  Urutkan promo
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
        </section>

        {/* Konten Terpisah: Promo Produk (Grid 5) & Kupon / Voucher */}
        <AnimatePresence mode="wait">
          {promos === null && error ? (
            <motion.div
              key={contentKey}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              className="flex flex-col items-center justify-center rounded-3xl border border-black/[0.06] bg-white px-6 py-14 text-center dark:border-white/[0.08] dark:bg-[#141B22]"
            >
              <AlertCircle className="size-8 text-rose-500 dark:text-rose-400" />
              <p className="mt-3 font-display text-sm font-bold text-[#141A21] dark:text-white">
                Data promo belum bisa dimuat
              </p>
              <button
                type="button"
                onClick={() => fetchPromos(true)}
                className="mt-4 inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full bg-[#F5C242] px-4 text-xs font-bold text-[#141A21] hover:bg-[#E8B32E]"
              >
                <RefreshCw className="size-3.5" />
                <span>Coba lagi</span>
              </button>
            </motion.div>
          ) : visibleCount === 0 ? (
            <motion.div
              key={contentKey}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              className="flex flex-col items-center justify-center rounded-3xl border border-black/[0.06] bg-white px-6 py-14 text-center dark:border-white/[0.08] dark:bg-[#141B22]"
            >
              <span className="grid size-11 place-items-center rounded-2xl bg-[#F5C242]/15 text-[#B8890D] dark:text-[#F5C242]">
                {scope === 'product' ? <ImagePlus className="size-5" /> : <Ticket className="size-5" />}
              </span>
              <p className="mt-3 font-display text-sm font-bold tracking-tight text-[#141A21] dark:text-white">
                {stats.total === 0
                  ? 'Belum ada promo atau kupon'
                  : 'Tidak ada data yang cocok'}
              </p>
              <p className="mt-1 max-w-sm text-xs text-slate-500 dark:text-slate-400">
                {stats.total === 0
                  ? 'Buat Promo Produk bergambar atau Kupon diskon untuk mulai menarik pelanggan.'
                  : 'Coba ubah filter pencarian atau reset pilihan aktif.'}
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
                  onClick={() => handleOpenCreate(scope === 'coupon' ? 'coupon' : 'product')}
                  className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full bg-[#F5C242] px-3.5 text-xs font-bold text-[#141A21] hover:bg-[#E8B32E]"
                >
                  <Plus className="size-3" />
                  <span>{scope === 'coupon' ? 'Buat Kupon' : 'Buat Promo'}</span>
                </button>
              </div>
            </motion.div>
          ) : (
            <motion.div
              key={contentKey}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2, ease: EASE_OUT }}
              className="space-y-6"
            >
              {/* SEKSI 1: PROMO PRODUK (Grid 5 Kolom Kompak) */}
              {(scope === 'all' || scope === 'product') && (
                <section aria-label="Daftar promo produk bergambar" className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="size-1.5 rounded-full bg-[#F5C242]" aria-hidden="true" />
                      <h2 className="font-display text-sm font-bold tracking-tight text-[#141A21] dark:text-white">
                        Promo Produk
                      </h2>
                      <span className="rounded-full bg-black/[0.05] px-2 py-0.5 font-mono text-[10px] font-bold tabular-nums text-slate-600 dark:bg-white/[0.08] dark:text-slate-300">
                        {productPromos.length}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleOpenCreate('product')}
                      className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-semibold text-[#B8890D] hover:underline dark:text-[#F5C242]"
                    >
                      <Plus className="size-3" />
                      <span>Tambah Promo Produk</span>
                    </button>
                  </div>

                  {productPromos.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-black/[0.1] bg-white/60 px-4 py-6 text-center text-xs text-slate-500 dark:border-white/[0.1] dark:bg-[#141B22]/60 dark:text-slate-400">
                      Belum ada promo produk bergambar pada filter ini.
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                      {productPromos.map((promo) => (
                        <PromoProductCard
                          key={promo.id}
                          promo={promo}
                          nowMs={nowMs}
                          copiedId={copiedId}
                          busy={busy}
                          onCopyCode={handleCopyCode}
                          onEdit={handleOpenEdit}
                          onDuplicate={handleOpenDuplicate}
                          onToggleActive={handleToggleActive}
                          onRequestDelete={setDeleteTarget}
                        />
                      ))}
                    </div>
                  )}
                </section>
              )}

              {/* Pembatas halus antar seksi saat menampilkan Semua */}
              {scope === 'all' && (
                <div className="border-t border-black/[0.06] dark:border-white/[0.08]" />
              )}

              {/* SEKSI 2: KUPON & VOUCHER (Tanpa Gambar) */}
              {(scope === 'all' || scope === 'coupon') && (
                <section aria-label="Daftar kupon dan voucher" className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="size-1.5 rounded-full bg-[#F5C242]" aria-hidden="true" />
                      <h2 className="font-display text-sm font-bold tracking-tight text-[#141A21] dark:text-white">
                        Kupon &amp; Voucher
                      </h2>
                      <span className="rounded-full bg-black/[0.05] px-2 py-0.5 font-mono text-[10px] font-bold tabular-nums text-slate-600 dark:bg-white/[0.08] dark:text-slate-300">
                        {couponPromos.length}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleOpenCreate('coupon')}
                      className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-semibold text-[#B8890D] hover:underline dark:text-[#F5C242]"
                    >
                      <Plus className="size-3" />
                      <span>Tambah Kupon</span>
                    </button>
                  </div>

                  {couponPromos.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-black/[0.1] bg-white/60 px-4 py-6 text-center text-xs text-slate-500 dark:border-white/[0.1] dark:bg-[#141B22]/60 dark:text-slate-400">
                      Belum ada kupon atau voucher tanpa gambar pada filter ini.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
                      {couponPromos.map((promo) => (
                        <VoucherCouponCard
                          key={promo.id}
                          promo={promo}
                          nowMs={nowMs}
                          copiedId={copiedId}
                          busy={busy}
                          onCopyCode={handleCopyCode}
                          onEdit={handleOpenEdit}
                          onDuplicate={handleOpenDuplicate}
                          onToggleActive={handleToggleActive}
                          onRequestDelete={setDeleteTarget}
                        />
                      ))}
                    </div>
                  )}
                </section>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Catatan singkat */}
        <p className="flex items-center gap-1.5 px-1 text-[11px] text-slate-500 dark:text-slate-400">
          <Info className="size-3 shrink-0 text-[#B8890D] dark:text-[#F5C242]" aria-hidden="true" />
          <span>
            Promo dengan gambar otomatis masuk seksi <strong className="font-semibold text-[#141A21] dark:text-slate-200">Promo Produk</strong>; tanpa gambar masuk seksi <strong className="font-semibold text-[#141A21] dark:text-slate-200">Kupon &amp; Voucher</strong>. Klik kode untuk menyalin cepat.
          </span>
        </p>

        {/* Modal Form Promo / Kupon */}
        <AnimatePresence>
          {formState.open && (
            <PromoFormModal
              key={
                formState.promo
                  ? `${formState.promo.id}-${formState.isDuplicate ? 'dup' : 'edit'}`
                  : `new-${formState.defaultMode}`
              }
              initialPromo={formState.promo}
              isDuplicate={formState.isDuplicate}
              defaultMode={formState.defaultMode}
              onClose={handleCloseForm}
              onSaved={handleFormSaved}
            />
          )}
        </AnimatePresence>

        {/* Modal Konfirmasi Hapus */}
        <AnimatePresence>
          {deleteTarget && (
            <DeletePromoModal
              key={deleteTarget.id}
              promo={deleteTarget}
              deleting={busy?.id === deleteTarget.id && busy.action === 'delete'}
              onCancel={() => setDeleteTarget(null)}
              onConfirm={handleConfirmDelete}
            />
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}