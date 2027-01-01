'use client';

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import {
  AlertCircle,
  ArrowUpDown,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  EyeOff,
  Fuel,
  History,
  Info,
  LayoutGrid,
  List,
  Loader2,
  Minus,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import { ProductFormModal } from './ProductFormModal';
import { useToast } from '@/components/providers/ToastProvider';
import { apiFetch, errorMessage } from '@/lib/api';
import { formatRupiah } from '@/lib/format';
import type { Product } from '@/lib/types';

type StatusFilter = 'all' | 'active' | 'restock' | 'inactive';
type SortOption =
  | 'default'
  | 'name_asc'
  | 'stock_asc'
  | 'stock_desc'
  | 'price_asc'
  | 'price_desc'
  | 'value_desc';
type ViewMode = 'list' | 'grid';

type InlineEditState = { id: string; field: 'stock' | 'price' } | null;
type BusyState = {
  id: string;
  action: 'stock' | 'price' | 'toggle' | 'delete' | 'undo';
  key?: string;
} | null;

type ChangeLogItem = {
  logId: string;
  productId: string;
  productName: string;
  unit: string;
  kind: 'stock' | 'price' | 'status';
  prevValue: number | boolean;
  nextValue: number | boolean;
  timeLabel: string;
  undone: boolean;
};

type FuelBadgeMeta = {
  shortCode: string;
  label: string;
  badgeClass: string;
  barClass: string;
};

const EASE_OUT = [0.22, 1, 0.36, 1] as const;
const PILL_SPRING = { type: 'spring', stiffness: 460, damping: 36 } as const;
const THRESHOLD_STORAGE_KEY = 'reefite_bbm_low_stock_threshold';
const DEFAULT_LOW_THRESHOLD = 5;
const THRESHOLD_PRESETS = [5, 10, 15, 20] as const;
const GAUGE_MIN_REFERENCE = 40;
const PAGE_SIZE_OPTIONS = [15, 30, 60] as const;
const MAX_LOGS = 12;

const STATUS_TABS: ReadonlyArray<{ id: StatusFilter; label: string }> = [
  { id: 'all', label: 'Semua' },
  { id: 'active', label: 'Aktif' },
  { id: 'restock', label: 'Restock' },
  { id: 'inactive', label: 'Nonaktif' },
];

const SORT_OPTIONS: ReadonlyArray<{ value: SortOption; label: string }> = [
  { value: 'default', label: 'Urutan Default' },
  { value: 'name_asc', label: 'Nama (A–Z)' },
  { value: 'stock_asc', label: 'Stok Terendah' },
  { value: 'stock_desc', label: 'Stok Tertinggi' },
  { value: 'price_asc', label: 'Harga Terendah' },
  { value: 'price_desc', label: 'Harga Tertinggi' },
  { value: 'value_desc', label: 'Nilai Stok Tertinggi' },
];

function toSafeNumber(value: number | string | null | undefined): number {
  const num = Number(value);
  return Number.isFinite(num) ? num : 0;
}

function getSafeName(product: Product): string {
  return typeof product.name === 'string' && product.name.trim()
    ? product.name.trim()
    : 'BBM Tanpa Nama';
}

function getSafeUnit(product: Product): string {
  return typeof product.unit === 'string' && product.unit.trim()
    ? product.unit.trim()
    : 'Liter';
}

function formatShortUnit(unit: string): string {
  const lower = unit.trim().toLowerCase();
  if (lower === 'liter' || lower === 'l' || lower === 'ltr') return 'L';
  return unit.trim().slice(0, 6) || 'L';
}

function isBbmProduct(p: Product): boolean {
  const category = (typeof p.category === 'string' ? p.category : '').toLowerCase();
  const name = (typeof p.name === 'string' ? p.name : '').toLowerCase();
  return (
    category.includes('bbm') ||
    name.includes('pertalite') ||
    name.includes('pertamax') ||
    name.includes('dexlite') ||
    name.includes('pertamina dex')
  );
}

function getFuelMeta(name: string): FuelBadgeMeta {
  const lower = name.toLowerCase();
  if (lower.includes('pertamax turbo')) {
    return {
      shortCode: '98',
      label: 'RON 98',
      badgeClass:
        'border-rose-500/20 bg-rose-500/10 text-rose-700 dark:border-rose-400/20 dark:bg-rose-400/12 dark:text-rose-300',
      barClass: 'bg-rose-500 dark:bg-rose-400',
    };
  }
  if (lower.includes('pertamax')) {
    return {
      shortCode: '92',
      label: 'RON 92',
      badgeClass:
        'border-sky-500/20 bg-sky-500/10 text-sky-700 dark:border-sky-400/20 dark:bg-sky-400/12 dark:text-sky-300',
      barClass: 'bg-sky-500 dark:bg-sky-400',
    };
  }
  if (lower.includes('pertalite')) {
    return {
      shortCode: '90',
      label: 'RON 90',
      badgeClass:
        'border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:border-emerald-400/20 dark:bg-emerald-400/12 dark:text-emerald-300',
      barClass: 'bg-emerald-500 dark:bg-emerald-400',
    };
  }
  if (
    lower.includes('solar') ||
    lower.includes('dexlite') ||
    lower.includes('pertamina dex')
  ) {
    return {
      shortCode: 'DSL',
      label: 'Diesel',
      badgeClass:
        'border-slate-500/20 bg-slate-500/10 text-slate-700 dark:border-slate-400/20 dark:bg-slate-400/12 dark:text-slate-300',
      barClass: 'bg-slate-500 dark:bg-slate-400',
    };
  }
  return {
    shortCode: 'BBM',
    label: 'BBM',
    badgeClass:
      'border-[#F5C242]/35 bg-[#F5C242]/15 text-[#8C6608] dark:border-[#F5C242]/30 dark:bg-[#F5C242]/15 dark:text-[#F5C242]',
    barClass: 'bg-[#F5C242]',
  };
}

function getStockStatus(product: Product, lowThreshold: number): 'inactive' | 'out' | 'low' | 'ok' {
  if (!product.is_active) return 'inactive';
  const stock = Math.max(0, toSafeNumber(product.stock));
  if (stock <= 0) return 'out';
  if (stock <= lowThreshold) return 'low';
  return 'ok';
}

function getStatusLabel(status: 'inactive' | 'out' | 'low' | 'ok'): string {
  if (status === 'inactive') return 'Nonaktif';
  if (status === 'out') return 'Habis';
  if (status === 'low') return 'Menipis';
  return 'Tersedia';
}

function matchesStatusFilter(
  product: Product,
  filter: StatusFilter,
  lowThreshold: number
): boolean {
  if (filter === 'all') return true;
  if (filter === 'active') return Boolean(product.is_active);
  if (filter === 'inactive') return !product.is_active;
  const st = getStockStatus(product, lowThreshold);
  return st === 'out' || st === 'low';
}

function escapeCsvCell(value: string | number): string {
  const raw = String(value);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

function formatNowTime(): string {
  try {
    return new Date().toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return '--:--';
  }
}

function makeLogId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function BbmSkeleton() {
  return (
    <div
      className="container-page space-y-4 py-5 pb-28 sm:py-6 lg:pb-10"
      aria-busy="true"
      aria-label="Memuat manajemen BBM"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <div className="h-3 w-24 animate-pulse rounded-full bg-slate-200 dark:bg-[#1E2732]" />
          <div className="h-7 w-48 animate-pulse rounded-lg bg-slate-200 dark:bg-[#1E2732]" />
        </div>
        <div className="flex items-center gap-2">
          <div className="h-9 w-20 animate-pulse rounded-full bg-slate-200 dark:bg-[#1E2732]" />
          <div className="size-9 animate-pulse rounded-full bg-slate-200 dark:bg-[#1E2732]" />
          <div className="h-9 w-28 animate-pulse rounded-full bg-slate-200 dark:bg-[#1E2732]" />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
        {[0, 1, 2, 3].map((idx) => (
          <div
            key={idx}
            className="space-y-2 rounded-2xl border border-black/[0.06] bg-white p-3.5 dark:border-white/[0.08] dark:bg-[#141B22]"
          >
            <div className="h-3 w-24 animate-pulse rounded bg-slate-200 dark:bg-[#1E2732]" />
            <div className="h-6 w-28 animate-pulse rounded bg-slate-200 dark:bg-[#1E2732]" />
            <div className="h-3 w-32 max-w-full animate-pulse rounded bg-slate-200/70 dark:bg-[#171F28]" />
          </div>
        ))}
      </div>

      <div className="overflow-hidden rounded-3xl border border-black/[0.06] bg-white dark:border-white/[0.08] dark:bg-[#141B22]">
        <div className="flex gap-2 border-b border-black/[0.06] p-3.5 dark:border-white/[0.08]">
          <div className="h-9 flex-1 animate-pulse rounded-2xl bg-[#F7F8FA] dark:bg-[#171F28]" />
          <div className="h-9 w-40 animate-pulse rounded-full bg-[#F7F8FA] dark:bg-[#171F28]" />
        </div>
        <div className="divide-y divide-black/[0.06] dark:divide-white/[0.08]">
          {[0, 1, 2, 3].map((idx) => (
            <div key={idx} className="flex items-center justify-between gap-4 px-4 py-3.5">
              <div className="flex items-center gap-3">
                <div className="size-4 animate-pulse rounded bg-slate-200 dark:bg-[#1E2732]" />
                <div className="h-5 w-10 animate-pulse rounded bg-slate-200 dark:bg-[#1E2732]" />
                <div className="h-4 w-32 animate-pulse rounded bg-slate-200 dark:bg-[#1E2732]" />
              </div>
              <div className="hidden h-4 w-24 animate-pulse rounded bg-slate-200 sm:block dark:bg-[#1E2732]" />
              <div className="h-7 w-36 animate-pulse rounded-full bg-[#F7F8FA] dark:bg-[#171F28]" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

interface FuelLedgerRowProps {
  fuel: Product;
  maxGauge: number;
  lowThreshold: number;
  selected: boolean;
  inlineEdit: InlineEditState;
  busy: BusyState;
  onToggleSelect: (id: string) => void;
  onOpenInlineEdit: (id: string, field: 'stock' | 'price') => void;
  onCloseInlineEdit: () => void;
  onUpdateStock: (p: Product, nextStock: number, busyKey: string) => Promise<boolean>;
  onUpdatePrice: (p: Product, nextPrice: number) => Promise<boolean>;
  onEditModal: (p: Product) => void;
  onToggleActive: (p: Product) => void;
  onRequestDelete: (p: Product) => void;
}

function FuelLedgerRow({
  fuel,
  maxGauge,
  lowThreshold,
  selected,
  inlineEdit,
  busy,
  onToggleSelect,
  onOpenInlineEdit,
  onCloseInlineEdit,
  onUpdateStock,
  onUpdatePrice,
  onEditModal,
  onToggleActive,
  onRequestDelete,
}: FuelLedgerRowProps) {
  const [draftValue, setDraftValue] = useState('');
  const [confirmingZero, setConfirmingZero] = useState(false);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const zeroTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stockInputId = useId();
  const priceInputId = useId();

  const name = getSafeName(fuel);
  const unit = getSafeUnit(fuel);
  const shortUnit = formatShortUnit(unit);
  const stock = Math.max(0, toSafeNumber(fuel.stock));
  const price = Math.max(0, toSafeNumber(fuel.price));
  const meta = getFuelMeta(name);
  const status = getStockStatus(fuel, lowThreshold);
  const fillRatio = maxGauge > 0 ? Math.min(1, stock / maxGauge) : 0;

  const isEditingStock = inlineEdit?.id === fuel.id && inlineEdit.field === 'stock';
  const isEditingPrice = inlineEdit?.id === fuel.id && inlineEdit.field === 'price';
  const isRowBusy = busy?.id === fuel.id;
  const isStockBusy = isRowBusy && busy?.action === 'stock';
  const isPriceBusy = isRowBusy && busy?.action === 'price';
  const isToggling = isRowBusy && busy?.action === 'toggle';
  const isDeleting = isRowBusy && busy?.action === 'delete';

  useEffect(() => {
    return () => {
      if (zeroTimerRef.current) clearTimeout(zeroTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (isEditingStock) {
      setDraftValue(String(Math.round(stock)));
      setConfirmingZero(false);
    } else if (isEditingPrice) {
      setDraftValue(String(Math.round(price)));
    }
  }, [isEditingStock, isEditingPrice, stock, price]);

  useEffect(() => {
    if (isEditingStock || isEditingPrice) {
      const id = requestAnimationFrame(() => {
        inputRef.current?.focus();
        inputRef.current?.select();
      });
      return () => cancelAnimationFrame(id);
    }
    return undefined;
  }, [isEditingStock, isEditingPrice]);

  const statusDot =
    status === 'inactive'
      ? 'bg-slate-400 dark:bg-slate-500'
      : status === 'out'
        ? 'bg-rose-500 dark:bg-rose-400'
        : status === 'low'
          ? 'bg-[#F5C242]'
          : 'bg-emerald-500 dark:bg-emerald-400';

  const statusText =
    status === 'inactive'
      ? 'text-slate-500 dark:text-slate-400'
      : status === 'out'
        ? 'text-rose-600 dark:text-rose-400'
        : status === 'low'
          ? 'text-[#B8890D] dark:text-[#F5C242]'
          : 'text-emerald-600 dark:text-emerald-400';

  const barColor =
    status === 'inactive'
      ? 'bg-slate-400/60 dark:bg-slate-500/60'
      : status === 'out'
        ? 'bg-rose-500 dark:bg-rose-400'
        : status === 'low'
          ? 'bg-[#F5C242]'
          : meta.barClass;

  const submitInlineStock = async (e: FormEvent) => {
    e.preventDefault();
    const raw = draftValue.trim();
    if (!raw) return;
    const parsed = Number(raw);
    if (!Number.isFinite(parsed) || parsed < 0) return;
    const target = Math.round(parsed);
    if (target === Math.round(stock)) {
      onCloseInlineEdit();
      return;
    }
    const ok = await onUpdateStock(fuel, target, 'custom');
    if (ok) onCloseInlineEdit();
  };

  const submitInlinePrice = async (e: FormEvent) => {
    e.preventDefault();
    const raw = draftValue.trim();
    if (!raw) return;
    const parsed = Number(raw);
    if (!Number.isFinite(parsed) || parsed < 0) return;
    const target = Math.round(parsed);
    if (target === Math.round(price)) {
      onCloseInlineEdit();
      return;
    }
    const ok = await onUpdatePrice(fuel, target);
    if (ok) onCloseInlineEdit();
  };

  const handleZeroClick = async () => {
    if (stock <= 0) return;
    if (!confirmingZero) {
      setConfirmingZero(true);
      if (zeroTimerRef.current) clearTimeout(zeroTimerRef.current);
      zeroTimerRef.current = setTimeout(() => setConfirmingZero(false), 3200);
      return;
    }
    if (zeroTimerRef.current) clearTimeout(zeroTimerRef.current);
    setConfirmingZero(false);
    const ok = await onUpdateStock(fuel, 0, 'zero');
    if (ok) onCloseInlineEdit();
  };

  return (
    <motion.li
      layout="position"
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: EASE_OUT }}
      className={`px-3.5 py-2.5 transition-colors sm:px-4 lg:grid lg:grid-cols-[20px_minmax(180px,1.5fr)_128px_minmax(130px,1fr)_auto_auto] lg:items-center lg:gap-3 ${
        selected
          ? 'bg-[#F5C242]/[0.07] dark:bg-[#F5C242]/[0.08]'
          : 'hover:bg-[#F7F8FA]/80 dark:hover:bg-[#171F28]/80'
      } ${fuel.is_active ? '' : 'opacity-70'}`}
    >
      {/* Mobile top row / Desktop Col 1+2 */}
      <div className="flex items-center gap-2.5 lg:contents">
        {/* Col 1: Checkbox */}
        <input
          type="checkbox"
          checked={selected}
          onChange={() => onToggleSelect(fuel.id)}
          aria-label={`Pilih ${name}`}
          className="size-4 shrink-0 cursor-pointer rounded border-black/[0.2] accent-[#F5C242] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C242]/60 dark:border-white/[0.25]"
        />

        {/* Col 2: Identity */}
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <span
            title={meta.label}
            className={`inline-flex h-6 min-w-[34px] shrink-0 items-center justify-center rounded-md border px-1.5 font-mono text-[10px] font-bold tracking-tight ${meta.badgeClass}`}
          >
            {meta.shortCode}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <p className="truncate font-display text-[13px] font-bold tracking-tight text-[#141A21] dark:text-white">
                {name}
              </p>
              <span
                className={`inline-flex shrink-0 items-center gap-1 text-[10px] font-semibold ${statusText}`}
              >
                <span className={`size-1.5 rounded-full ${statusDot}`} aria-hidden="true" />
                <span className="hidden sm:inline">{getStatusLabel(status)}</span>
              </span>
            </div>
            {fuel.description && (
              <p className="hidden truncate text-[11px] text-slate-500 sm:block dark:text-slate-400">
                {fuel.description}
              </p>
            )}
          </div>
        </div>

        {/* Col 3: Price Inline Edit */}
        <div className="shrink-0 lg:text-right">
          {isEditingPrice ? (
            <form onSubmit={submitInlinePrice} className="inline-flex items-center gap-1">
              <label htmlFor={priceInputId} className="sr-only">
                Ubah harga {name}
              </label>
              <input
                ref={inputRef}
                id={priceInputId}
                type="number"
                min={0}
                step={100}
                inputMode="numeric"
                value={draftValue}
                disabled={isRowBusy}
                onChange={(e) => setDraftValue(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') onCloseInlineEdit();
                }}
                className="h-7 w-24 rounded-lg border border-[#F5C242] bg-white px-2 font-mono text-xs font-bold tabular-nums text-[#141A21] outline-none focus:ring-2 focus:ring-[#F5C242]/25 dark:bg-[#0F1419] dark:text-white"
              />
              <button
                type="submit"
                disabled={isRowBusy || draftValue.trim() === ''}
                aria-label="Simpan harga"
                className="grid size-7 shrink-0 cursor-pointer place-items-center rounded-lg bg-[#F5C242] text-[#141A21] transition-colors hover:bg-[#E8B32E] disabled:opacity-50"
              >
                {isPriceBusy ? (
                  <Loader2 className="size-3 animate-spin" />
                ) : (
                  <Check className="size-3.5" />
                )}
              </button>
              <button
                type="button"
                onClick={onCloseInlineEdit}
                aria-label="Batal ubah harga"
                className="grid size-7 shrink-0 cursor-pointer place-items-center rounded-lg border border-black/[0.08] text-slate-500 hover:text-[#141A21] dark:border-white/[0.08] dark:text-slate-400 dark:hover:text-white"
              >
                <X className="size-3.5" />
              </button>
            </form>
          ) : (
            <button
              type="button"
              disabled={isRowBusy}
              onClick={() => onOpenInlineEdit(fuel.id, 'price')}
              title="Klik untuk ubah harga cepat"
              aria-label={`Ubah harga ${name}, saat ini ${formatRupiah(price)} per ${unit}`}
              className="group inline-flex cursor-pointer items-baseline gap-1 rounded-lg px-1.5 py-0.5 text-right transition-colors hover:bg-[#F5C242]/12 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C242]/60"
            >
              <span className="font-mono text-[13px] font-bold tabular-nums text-[#B8890D] dark:text-[#F5C242]">
                {formatRupiah(price)}
              </span>
              <span className="text-[10px] text-slate-500 dark:text-slate-400">
                /{shortUnit}
              </span>
              <Pencil className="hidden size-2.5 text-slate-400 opacity-0 transition-opacity group-hover:opacity-100 lg:inline" />
            </button>
          )}
        </div>
      </div>

      {/* Mobile bottom row / Desktop Col 4+5+6 */}
      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 pl-6 lg:contents lg:pl-0">
        {/* Col 4: Stock & Slim Bar */}
        <div className="flex min-w-[116px] items-center gap-2 lg:flex-col lg:items-stretch lg:gap-1">
          <div className="flex items-baseline justify-between gap-1.5">
            <motion.span
              key={`${fuel.id}-${stock}`}
              initial={{ opacity: 0.45, y: 2 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.18, ease: EASE_OUT }}
              className="font-mono text-xs font-bold tabular-nums text-[#141A21] dark:text-white"
            >
              {stock} {shortUnit}
            </motion.span>
            <span className="hidden font-mono text-[10px] tabular-nums text-slate-400 lg:inline dark:text-slate-500">
              {formatRupiah(price * stock)}
            </span>
          </div>
          <div
            className="h-1 w-16 overflow-hidden rounded-full bg-black/[0.06] lg:h-1.5 lg:w-full dark:bg-white/[0.08]"
            role="progressbar"
            aria-label={`Stok ${name}`}
            aria-valuemin={0}
            aria-valuemax={maxGauge}
            aria-valuenow={stock}
          >
            <motion.div
              initial={{ scaleX: 0 }}
              animate={{ scaleX: fillRatio }}
              transition={{ duration: 0.38, ease: EASE_OUT }}
              className={`h-full w-full origin-left rounded-full ${barColor}`}
            />
          </div>
        </div>

        {/* Col 5: Quick Stock Controls */}
        <div className="flex items-center gap-1">
          {isEditingStock ? (
            <form onSubmit={submitInlineStock} className="flex items-center gap-1">
              <label htmlFor={stockInputId} className="sr-only">
                Atur stok {name}
              </label>
              <input
                ref={inputRef}
                id={stockInputId}
                type="number"
                min={0}
                step={1}
                inputMode="numeric"
                value={draftValue}
                disabled={isRowBusy}
                onChange={(e) => setDraftValue(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') onCloseInlineEdit();
                }}
                className="h-7 w-16 rounded-full border border-[#F5C242] bg-white px-2.5 text-center font-mono text-xs font-bold tabular-nums text-[#141A21] outline-none focus:ring-2 focus:ring-[#F5C242]/25 dark:bg-[#0F1419] dark:text-white"
              />
              <button
                type="submit"
                disabled={isRowBusy || draftValue.trim() === ''}
                aria-label="Simpan stok"
                className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-full bg-[#F5C242] px-2.5 text-[11px] font-bold text-[#141A21] hover:bg-[#E8B32E] disabled:opacity-50"
              >
                {isStockBusy && busy?.key === 'custom' ? (
                  <Loader2 className="size-3 animate-spin" />
                ) : (
                  <Check className="size-3" />
                )}
                <span>Set</span>
              </button>
              {stock > 0 && (
                <button
                  type="button"
                  disabled={isRowBusy}
                  onClick={handleZeroClick}
                  className={`inline-flex h-7 cursor-pointer items-center rounded-full border px-2 font-mono text-[10px] font-bold tabular-nums transition-colors disabled:opacity-50 ${
                    confirmingZero
                      ? 'border-rose-600 bg-rose-600 text-white'
                      : 'border-rose-500/25 bg-rose-500/[0.08] text-rose-600 hover:bg-rose-500/15 dark:border-rose-400/25 dark:text-rose-400'
                  }`}
                >
                  {isStockBusy && busy?.key === 'zero' ? (
                    <Loader2 className="size-3 animate-spin" />
                  ) : confirmingZero ? (
                    'Yakin?'
                  ) : (
                    '0L'
                  )}
                </button>
              )}
              <button
                type="button"
                onClick={onCloseInlineEdit}
                aria-label="Batal atur stok"
                className="grid size-7 cursor-pointer place-items-center rounded-full border border-black/[0.08] text-slate-500 hover:text-[#141A21] dark:border-white/[0.08] dark:text-slate-400 dark:hover:text-white"
              >
                <X className="size-3" />
              </button>
            </form>
          ) : (
            <>
              <motion.button
                type="button"
                whileTap={isRowBusy || stock <= 0 ? undefined : { scale: 0.92 }}
                disabled={isRowBusy || stock <= 0}
                onClick={() => onUpdateStock(fuel, Math.max(0, stock - 1), 'sub-1')}
                title={`Kurangi 1 ${unit}`}
                aria-label={`Kurangi 1 ${unit} dari ${name}`}
                className="grid size-7 cursor-pointer place-items-center rounded-full border border-black/[0.08] bg-[#F7F8FA] text-slate-600 transition-colors hover:border-black/[0.2] hover:text-[#141A21] disabled:cursor-not-allowed disabled:opacity-40 dark:border-white/[0.08] dark:bg-[#171F28] dark:text-slate-300 dark:hover:text-white"
              >
                {isStockBusy && busy?.key === 'sub-1' ? (
                  <Loader2 className="size-3 animate-spin" />
                ) : (
                  <Minus className="size-3" />
                )}
              </motion.button>

              {([5, 10] as const).map((ltr) => {
                const key = `add-${ltr}`;
                const spinning = isStockBusy && busy?.key === key;
                return (
                  <motion.button
                    key={ltr}
                    type="button"
                    whileTap={isRowBusy ? undefined : { scale: 0.92 }}
                    disabled={isRowBusy}
                    onClick={() => onUpdateStock(fuel, stock + ltr, key)}
                    aria-label={`Tambah ${ltr} ${unit} ke ${name}`}
                    className="inline-flex h-7 min-w-[38px] cursor-pointer items-center justify-center rounded-full border border-black/[0.08] bg-[#F7F8FA] px-2 font-mono text-[11px] font-semibold tabular-nums text-[#141A21] transition-colors hover:border-[#F5C242] hover:bg-[#F5C242]/15 disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/[0.08] dark:bg-[#171F28] dark:text-slate-200 dark:hover:border-[#F5C242] dark:hover:bg-[#F5C242]/15 dark:hover:text-white"
                  >
                    {spinning ? <Loader2 className="size-3 animate-spin" /> : `+${ltr}`}
                  </motion.button>
                );
              })}

              <motion.button
                type="button"
                whileTap={isRowBusy ? undefined : { scale: 0.94 }}
                disabled={isRowBusy}
                onClick={() => onOpenInlineEdit(fuel.id, 'stock')}
                title="Atur stok manual atau kosongkan ke 0"
                aria-label={`Atur stok manual ${name}`}
                className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-full border border-black/[0.08] bg-white px-2.5 text-[11px] font-semibold text-slate-600 transition-colors hover:text-[#141A21] disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/[0.08] dark:bg-[#1E2732] dark:text-slate-300 dark:hover:text-white"
              >
                <SlidersHorizontal className="size-3" />
                <span className="hidden sm:inline">Atur</span>
              </motion.button>
            </>
          )}
        </div>

        {/* Col 6: Icon Actions */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={isRowBusy}
            onClick={() => onEditModal(fuel)}
            title="Edit lengkap produk"
            aria-label={`Edit lengkap ${name}`}
            className="grid size-7 cursor-pointer place-items-center rounded-full border border-black/[0.08] bg-white text-slate-600 transition-colors hover:bg-[#F7F8FA] hover:text-[#141A21] disabled:opacity-50 dark:border-white/[0.08] dark:bg-[#1E2732] dark:text-slate-300 dark:hover:text-white"
          >
            <Pencil className="size-3" />
          </button>

          <button
            type="button"
            disabled={isRowBusy}
            onClick={() => onToggleActive(fuel)}
            title={fuel.is_active ? 'Nonaktifkan layanan' : 'Aktifkan layanan'}
            aria-label={fuel.is_active ? `Nonaktifkan ${name}` : `Aktifkan ${name}`}
            className={`grid size-7 cursor-pointer place-items-center rounded-full border transition-colors disabled:opacity-50 ${
              fuel.is_active
                ? 'border-black/[0.08] bg-[#F7F8FA] text-slate-600 hover:text-[#141A21] dark:border-white/[0.08] dark:bg-[#171F28] dark:text-slate-300 dark:hover:text-white'
                : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:border-emerald-400/30 dark:bg-emerald-500/15 dark:text-emerald-300'
            }`}
          >
            {isToggling ? (
              <Loader2 className="size-3 animate-spin" />
            ) : fuel.is_active ? (
              <EyeOff className="size-3" />
            ) : (
              <Eye className="size-3" />
            )}
          </button>

          <button
            type="button"
            disabled={isRowBusy}
            onClick={() => onRequestDelete(fuel)}
            title="Hapus jenis BBM"
            aria-label={`Hapus ${name}`}
            className="grid size-7 cursor-pointer place-items-center rounded-full border border-rose-500/20 bg-rose-500/[0.07] text-rose-600 transition-colors hover:bg-rose-500/15 disabled:opacity-50 dark:border-rose-400/20 dark:bg-rose-500/10 dark:text-rose-400"
          >
            {isDeleting ? (
              <Loader2 className="size-3 animate-spin" />
            ) : (
              <Trash2 className="size-3" />
            )}
          </button>
        </div>
      </div>
    </motion.li>
  );
}

interface FuelMiniTileProps {
  fuel: Product;
  maxGauge: number;
  lowThreshold: number;
  selected: boolean;
  busy: BusyState;
  onToggleSelect: (id: string) => void;
  onUpdateStock: (p: Product, nextStock: number, busyKey: string) => Promise<boolean>;
  onEditModal: (p: Product) => void;
  onToggleActive: (p: Product) => void;
  onRequestDelete: (p: Product) => void;
}

function FuelMiniTile({
  fuel,
  maxGauge,
  lowThreshold,
  selected,
  busy,
  onToggleSelect,
  onUpdateStock,
  onEditModal,
  onToggleActive,
  onRequestDelete,
}: FuelMiniTileProps) {
  const name = getSafeName(fuel);
  const unit = getSafeUnit(fuel);
  const shortUnit = formatShortUnit(unit);
  const stock = Math.max(0, toSafeNumber(fuel.stock));
  const price = Math.max(0, toSafeNumber(fuel.price));
  const meta = getFuelMeta(name);
  const status = getStockStatus(fuel, lowThreshold);
  const fillRatio = maxGauge > 0 ? Math.min(1, stock / maxGauge) : 0;
  const isRowBusy = busy?.id === fuel.id;
  const isStockBusy = isRowBusy && busy?.action === 'stock';

  const barColor =
    status === 'inactive'
      ? 'bg-slate-400/60 dark:bg-slate-500/60'
      : status === 'out'
        ? 'bg-rose-500 dark:bg-rose-400'
        : status === 'low'
          ? 'bg-[#F5C242]'
          : meta.barClass;

  const statusDot =
    status === 'inactive'
      ? 'bg-slate-400 dark:bg-slate-500'
      : status === 'out'
        ? 'bg-rose-500 dark:bg-rose-400'
        : status === 'low'
          ? 'bg-[#F5C242]'
          : 'bg-emerald-500 dark:bg-emerald-400';

  return (
    <motion.li
      layout="position"
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: EASE_OUT }}
      className={`flex flex-col rounded-2xl border p-3 transition-all duration-200 hover:-translate-y-0.5 ${
        selected
          ? 'border-[#F5C242] bg-[#F5C242]/[0.06] dark:border-[#F5C242] dark:bg-[#F5C242]/[0.08]'
          : 'border-black/[0.06] bg-white hover:border-black/[0.14] dark:border-white/[0.08] dark:bg-[#141B22] dark:hover:border-white/[0.16]'
      } ${fuel.is_active ? '' : 'opacity-70'}`}
    >
      <div className="flex items-center justify-between gap-1.5">
        <div className="flex items-center gap-1.5">
          <input
            type="checkbox"
            checked={selected}
            onChange={() => onToggleSelect(fuel.id)}
            aria-label={`Pilih ${name}`}
            className="size-3.5 cursor-pointer rounded accent-[#F5C242]"
          />
          <span
            className={`inline-flex h-5 items-center rounded border px-1.5 font-mono text-[10px] font-bold ${meta.badgeClass}`}
          >
            {meta.shortCode}
          </span>
        </div>
        <span
          className={`size-2 rounded-full ${statusDot}`}
          title={getStatusLabel(status)}
          aria-label={getStatusLabel(status)}
        />
      </div>

      <h3 className="mt-2 truncate font-display text-[13px] font-bold tracking-tight text-[#141A21] dark:text-white">
        {name}
      </h3>

      <p className="mt-0.5 font-mono text-xs font-bold tabular-nums text-[#B8890D] dark:text-[#F5C242]">
        {formatRupiah(price)}
        <span className="font-sans text-[10px] font-normal text-slate-500 dark:text-slate-400">
          /{shortUnit}
        </span>
      </p>

      <div className="mt-2 space-y-1">
        <div className="flex items-baseline justify-between font-mono text-[11px] tabular-nums">
          <span className="font-bold text-[#141A21] dark:text-white">
            {stock} {shortUnit}
          </span>
          <span className="text-[10px] text-slate-400 dark:text-slate-500">
            {getStatusLabel(status)}
          </span>
        </div>
        <div className="h-1 w-full overflow-hidden rounded-full bg-black/[0.06] dark:bg-white/[0.08]">
          <motion.div
            initial={{ scaleX: 0 }}
            animate={{ scaleX: fillRatio }}
            transition={{ duration: 0.35, ease: EASE_OUT }}
            className={`h-full w-full origin-left rounded-full ${barColor}`}
          />
        </div>
      </div>

      <div className="mt-2.5 flex items-center justify-between gap-1 border-t border-black/[0.06] pt-2 dark:border-white/[0.08]">
        <motion.button
          type="button"
          whileTap={isRowBusy ? undefined : { scale: 0.94 }}
          disabled={isRowBusy}
          onClick={() => onUpdateStock(fuel, stock + 5, 'add-5')}
          className="inline-flex h-6 cursor-pointer items-center rounded-full border border-black/[0.08] bg-[#F7F8FA] px-2 font-mono text-[10px] font-bold tabular-nums text-[#141A21] hover:border-[#F5C242] hover:bg-[#F5C242]/15 disabled:opacity-50 dark:border-white/[0.08] dark:bg-[#171F28] dark:text-slate-200"
        >
          {isStockBusy ? <Loader2 className="size-2.5 animate-spin" /> : '+5'}
        </motion.button>

        <div className="flex items-center gap-0.5">
          <button
            type="button"
            disabled={isRowBusy}
            onClick={() => onEditModal(fuel)}
            aria-label={`Edit ${name}`}
            className="grid size-6 cursor-pointer place-items-center rounded-full text-slate-500 hover:bg-black/[0.05] hover:text-[#141A21] dark:text-slate-400 dark:hover:bg-white/[0.08] dark:hover:text-white"
          >
            <Pencil className="size-3" />
          </button>
          <button
            type="button"
            disabled={isRowBusy}
            onClick={() => onToggleActive(fuel)}
            aria-label={fuel.is_active ? `Nonaktifkan ${name}` : `Aktifkan ${name}`}
            className="grid size-6 cursor-pointer place-items-center rounded-full text-slate-500 hover:bg-black/[0.05] hover:text-[#141A21] dark:text-slate-400 dark:hover:bg-white/[0.08] dark:hover:text-white"
          >
            {fuel.is_active ? <EyeOff className="size-3" /> : <Eye className="size-3" />}
          </button>
          <button
            type="button"
            disabled={isRowBusy}
            onClick={() => onRequestDelete(fuel)}
            aria-label={`Hapus ${name}`}
            className="grid size-6 cursor-pointer place-items-center rounded-full text-rose-500 hover:bg-rose-500/10 dark:text-rose-400"
          >
            <Trash2 className="size-3" />
          </button>
        </div>
      </div>
    </motion.li>
  );
}

interface DeleteFuelModalProps {
  fuel: Product;
  deleting: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

function DeleteFuelModal({
  fuel,
  deleting,
  onCancel,
  onConfirm,
}: DeleteFuelModalProps) {
  const titleId = useId();
  const name = getSafeName(fuel);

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
              Hapus {name}?
            </h2>
            <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              Data ini akan dihapus dari{' '}
              <span className="font-mono text-[#141A21] dark:text-slate-200">/bbm-eceran</span>.
              Riwayat transaksi lama tetap tersimpan.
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

export function AdminBbmView() {
  const toast = useToast();
  const toastRef = useRef(toast);

  const [fuels, setFuels] = useState<Product[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Filters, sorting, pagination & view
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [sortBy, setSortBy] = useState<SortOption>('default');
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(15);

  // Threshold setting (real, persisted in localStorage)
  const [lowThreshold, setLowThreshold] = useState<number>(DEFAULT_LOW_THRESHOLD);
  const [showThresholdPanel, setShowThresholdPanel] = useState(false);
  const [thresholdDraft, setThresholdDraft] = useState(String(DEFAULT_LOW_THRESHOLD));

  // Selection & batch
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [batchBusy, setBatchBusy] = useState<string | null>(null);

  // Modals & inline editors
  const [editing, setEditing] = useState<Product | null>(null);
  const [creating, setCreating] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);
  const [inlineEdit, setInlineEdit] = useState<InlineEditState>(null);
  const [busy, setBusy] = useState<BusyState>(null);

  // Real session activity log + undo
  const [logs, setLogs] = useState<ChangeLogItem[]>([]);
  const [showLogs, setShowLogs] = useState(false);
  const [csvDone, setCsvDone] = useState(false);

  const searchId = useId();
  const sortId = useId();
  const thresholdInputId = useId();
  const pageSizeId = useId();

  const mountedRef = useRef(true);
  const requestIdRef = useRef(0);
  const csvTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    toastRef.current = toast;
  }, [toast]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (csvTimerRef.current) clearTimeout(csvTimerRef.current);
    };
  }, []);

  // Hydrate low-stock threshold safely on client (zero SSR mismatch)
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(THRESHOLD_STORAGE_KEY);
      if (saved) {
        const parsed = Number(saved);
        if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 500) {
          const clean = Math.round(parsed);
          setLowThreshold(clean);
          setThresholdDraft(String(clean));
        }
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const persistThreshold = useCallback((nextRaw: number) => {
    const clean = Math.min(500, Math.max(1, Math.round(nextRaw)));
    setLowThreshold(clean);
    setThresholdDraft(String(clean));
    setPage(1);
    try {
      window.localStorage.setItem(THRESHOLD_STORAGE_KEY, String(clean));
    } catch {
      // ignore storage errors
    }
  }, []);

  const appendLog = useCallback((entry: Omit<ChangeLogItem, 'logId' | 'timeLabel' | 'undone'>) => {
    setLogs((prev) =>
      [
        {
          ...entry,
          logId: makeLogId(),
          timeLabel: formatNowTime(),
          undone: false,
        },
        ...prev,
      ].slice(0, MAX_LOGS)
    );
  }, []);

  const fetchFuels = useCallback(async (isRefresh: boolean) => {
    const reqId = ++requestIdRef.current;
    if (isRefresh) setRefreshing(true);
    setError(null);

    try {
      const all = await apiFetch<Product[]>('/api/admin/products');
      if (!mountedRef.current || reqId !== requestIdRef.current) return;
      const list = Array.isArray(all) ? all.filter(isBbmProduct) : [];
      setFuels(list);
      const validIds = new Set(list.map((p) => p.id));
      setSelectedIds((prev) => {
        const next = new Set<string>();
        prev.forEach((id) => {
          if (validIds.has(id)) next.add(id);
        });
        return next;
      });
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
      await fetchFuels(false);
    })();
    return () => {
      active = false;
    };
  }, [fetchFuels]);

  const fuelIdSet = useMemo(() => new Set((fuels ?? []).map((f) => f.id)), [fuels]);

  // Live operational KPIs derived strictly from current DB state
  const stats = useMemo(() => {
    const list = fuels ?? [];
    let totalActiveValue = 0;
    let totalActiveLiters = 0;
    let inactiveLiters = 0;
    let activeCount = 0;
    let inactiveCount = 0;
    let outCount = 0;
    let lowCount = 0;
    let highestStock = 0;

    const activeSegments: Array<{
      id: string;
      name: string;
      stock: number;
      unit: string;
      barClass: string;
    }> = [];

    let allLiterUnits = true;

    for (const f of list) {
      const stock = Math.max(0, toSafeNumber(f.stock));
      const price = Math.max(0, toSafeNumber(f.price));
      const unit = getSafeUnit(f);
      const lowerUnit = unit.toLowerCase();
      if (lowerUnit !== 'liter' && lowerUnit !== 'l' && lowerUnit !== 'ltr') {
        allLiterUnits = false;
      }
      if (stock > highestStock) highestStock = stock;

      if (f.is_active) {
        activeCount += 1;
        totalActiveLiters += stock;
        totalActiveValue += stock * price;
        if (stock <= 0) outCount += 1;
        else if (stock <= lowThreshold) lowCount += 1;
        if (stock > 0) {
          activeSegments.push({
            id: f.id,
            name: getSafeName(f),
            stock,
            unit: formatShortUnit(unit),
            barClass: getFuelMeta(getSafeName(f)).barClass,
          });
        }
      } else {
        inactiveCount += 1;
        inactiveLiters += stock;
      }
    }

    activeSegments.sort((a, b) => b.stock - a.stock);
    const weightedAvgPrice =
      totalActiveLiters > 0 ? Math.round(totalActiveValue / totalActiveLiters) : 0;
    const maxGauge = Math.max(GAUGE_MIN_REFERENCE, Math.ceil(highestStock / 10) * 10);

    return {
      totalCount: list.length,
      activeCount,
      inactiveCount,
      outCount,
      lowCount,
      restockCount: outCount + lowCount,
      totalActiveValue,
      totalActiveLiters,
      inactiveLiters,
      weightedAvgPrice,
      unitSuffix: allLiterUnits ? 'L' : 'unit',
      activeSegments,
      maxGauge,
    };
  }, [fuels, lowThreshold]);

  const matchesSearch = useMemo(() => {
    const list = fuels ?? [];
    const q = query.trim().toLowerCase();
    if (!q) return list;
    return list.filter((p) => {
      const name = getSafeName(p).toLowerCase();
      const desc = (typeof p.description === 'string' ? p.description : '').toLowerCase();
      const label = getFuelMeta(name).label.toLowerCase();
      return name.includes(q) || desc.includes(q) || label.includes(q);
    });
  }, [fuels, query]);

  const statusCounts = useMemo<Record<StatusFilter, number>>(() => {
    const counts: Record<StatusFilter, number> = {
      all: 0,
      active: 0,
      restock: 0,
      inactive: 0,
    };
    for (const p of matchesSearch) {
      counts.all += 1;
      if (p.is_active) {
        counts.active += 1;
        if (Math.max(0, toSafeNumber(p.stock)) <= lowThreshold) counts.restock += 1;
      } else {
        counts.inactive += 1;
      }
    }
    return counts;
  }, [matchesSearch, lowThreshold]);

  const filtered = useMemo(() => {
    const list = matchesSearch.filter((p) =>
      matchesStatusFilter(p, statusFilter, lowThreshold)
    );
    if (sortBy === 'default') return list;

    return [...list].sort((a, b) => {
      if (sortBy === 'name_asc') return getSafeName(a).localeCompare(getSafeName(b), 'id');
      if (sortBy === 'stock_asc') return toSafeNumber(a.stock) - toSafeNumber(b.stock);
      if (sortBy === 'stock_desc') return toSafeNumber(b.stock) - toSafeNumber(a.stock);
      if (sortBy === 'price_asc') return toSafeNumber(a.price) - toSafeNumber(b.price);
      if (sortBy === 'price_desc') return toSafeNumber(b.price) - toSafeNumber(a.price);
      return (
        toSafeNumber(b.price) * toSafeNumber(b.stock) -
        toSafeNumber(a.price) * toSafeNumber(a.stock)
      );
    });
  }, [matchesSearch, statusFilter, sortBy, lowThreshold]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const startIndex = (safePage - 1) * pageSize;
  const paginated = useMemo(
    () => filtered.slice(startIndex, startIndex + pageSize),
    [filtered, startIndex, pageSize]
  );

  const allPageSelected =
    paginated.length > 0 && paginated.every((p) => selectedIds.has(p.id));
  const hasActiveFilter =
    query.trim().length > 0 || statusFilter !== 'all' || sortBy !== 'default';

  const upsert = useCallback((p: Product) => {
    setFuels((prev) => {
      const list = prev ?? [];
      if (!isBbmProduct(p)) {
        return list.filter((x) => x.id !== p.id);
      }
      return list.some((x) => x.id === p.id)
        ? list.map((x) => (x.id === p.id ? p : x))
        : [p, ...list];
    });
    if (!isBbmProduct(p)) {
      setSelectedIds((prev) => {
        if (!prev.has(p.id)) return prev;
        const next = new Set(prev);
        next.delete(p.id);
        return next;
      });
    }
    setEditing(null);
    setCreating(false);
  }, []);

  const updateStock = useCallback(
    async (p: Product, nextStockRaw: number, busyKey: string): Promise<boolean> => {
      const prevStock = Math.max(0, Math.round(toSafeNumber(p.stock)));
      const nextStock = Math.max(0, Math.round(nextStockRaw));
      setBusy({ id: p.id, action: 'stock', key: busyKey });
      try {
        const updated = await apiFetch<Product>(`/api/admin/products/${p.id}`, {
          method: 'PUT',
          body: JSON.stringify({ stock: nextStock }),
        });
        if (!mountedRef.current) return false;
        upsert(updated);
        appendLog({
          productId: p.id,
          productName: getSafeName(p),
          unit: formatShortUnit(getSafeUnit(p)),
          kind: 'stock',
          prevValue: prevStock,
          nextValue: nextStock,
        });
        toastRef.current.success(
          `Stok ${getSafeName(p)}: ${prevStock} → ${nextStock} ${formatShortUnit(getSafeUnit(p))}`
        );
        return true;
      } catch (e) {
        if (!mountedRef.current) return false;
        toastRef.current.error(errorMessage(e));
        return false;
      } finally {
        if (mountedRef.current) setBusy(null);
      }
    },
    [upsert, appendLog]
  );

  const updatePrice = useCallback(
    async (p: Product, nextPriceRaw: number): Promise<boolean> => {
      const prevPrice = Math.max(0, Math.round(toSafeNumber(p.price)));
      const nextPrice = Math.max(0, Math.round(nextPriceRaw));
      setBusy({ id: p.id, action: 'price' });
      try {
        const updated = await apiFetch<Product>(`/api/admin/products/${p.id}`, {
          method: 'PUT',
          body: JSON.stringify({ price: nextPrice }),
        });
        if (!mountedRef.current) return false;
        upsert(updated);
        appendLog({
          productId: p.id,
          productName: getSafeName(p),
          unit: formatShortUnit(getSafeUnit(p)),
          kind: 'price',
          prevValue: prevPrice,
          nextValue: nextPrice,
        });
        toastRef.current.success(
          `Harga ${getSafeName(p)}: ${formatRupiah(nextPrice)}/${formatShortUnit(getSafeUnit(p))}`
        );
        return true;
      } catch (e) {
        if (!mountedRef.current) return false;
        toastRef.current.error(errorMessage(e));
        return false;
      } finally {
        if (mountedRef.current) setBusy(null);
      }
    },
    [upsert, appendLog]
  );

  const toggleActive = useCallback(
    async (p: Product) => {
      const prevActive = Boolean(p.is_active);
      setBusy({ id: p.id, action: 'toggle' });
      try {
        const updated = await apiFetch<Product>(`/api/admin/products/${p.id}`, {
          method: 'PUT',
          body: JSON.stringify({ is_active: !prevActive }),
        });
        if (!mountedRef.current) return;
        upsert(updated);
        appendLog({
          productId: p.id,
          productName: getSafeName(p),
          unit: formatShortUnit(getSafeUnit(p)),
          kind: 'status',
          prevValue: prevActive,
          nextValue: Boolean(updated.is_active),
        });
        toastRef.current.success(
          updated.is_active ? 'Layanan BBM diaktifkan' : 'Layanan BBM dinonaktifkan'
        );
      } catch (e) {
        if (!mountedRef.current) return;
        toastRef.current.error(errorMessage(e));
      } finally {
        if (mountedRef.current) setBusy(null);
      }
    },
    [upsert, appendLog]
  );

  const confirmDelete = useCallback(async () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    setBusy({ id: target.id, action: 'delete' });
    try {
      await apiFetch(`/api/admin/products/${target.id}`, { method: 'DELETE' });
      if (!mountedRef.current) return;
      setFuels((prev) => prev?.filter((x) => x.id !== target.id) ?? prev);
      setSelectedIds((prev) => {
        if (!prev.has(target.id)) return prev;
        const next = new Set(prev);
        next.delete(target.id);
        return next;
      });
      setDeleteTarget(null);
      toastRef.current.success(`${getSafeName(target)} dihapus`);
    } catch (e) {
      if (!mountedRef.current) return;
      toastRef.current.error(errorMessage(e));
    } finally {
      if (mountedRef.current) setBusy(null);
    }
  }, [deleteTarget]);

  const handleUndoLog = useCallback(
    async (entry: ChangeLogItem) => {
      if (entry.undone || !fuelIdSet.has(entry.productId)) return;
      setBusy({ id: entry.productId, action: 'undo', key: entry.logId });
      try {
        const body =
          entry.kind === 'stock'
            ? { stock: Number(entry.prevValue) }
            : entry.kind === 'price'
              ? { price: Number(entry.prevValue) }
              : { is_active: Boolean(entry.prevValue) };

        const updated = await apiFetch<Product>(`/api/admin/products/${entry.productId}`, {
          method: 'PUT',
          body: JSON.stringify(body),
        });
        if (!mountedRef.current) return;
        upsert(updated);
        setLogs((prev) =>
          prev.map((item) => (item.logId === entry.logId ? { ...item, undone: true } : item))
        );
        toastRef.current.success(`Perubahan ${entry.productName} dikembalikan`);
      } catch (e) {
        if (!mountedRef.current) return;
        toastRef.current.error(errorMessage(e));
      } finally {
        if (mountedRef.current) setBusy(null);
      }
    },
    [fuelIdSet, upsert]
  );

  // Batch operations (real multi-PUT via Promise.allSettled)
  const runBatchAction = useCallback(
    async (action: { type: 'addStock'; delta: number } | { type: 'setActive'; active: boolean }) => {
      const list = fuels ?? [];
      const targets = list.filter((p) => selectedIds.has(p.id));
      if (targets.length === 0) return;

      const label =
        action.type === 'addStock'
          ? `add-${action.delta}`
          : action.active
            ? 'activate'
            : 'deactivate';
      setBatchBusy(label);

      try {
        const results = await Promise.allSettled(
          targets.map(async (p) => {
            const payload =
              action.type === 'addStock'
                ? { stock: Math.max(0, Math.round(toSafeNumber(p.stock) + action.delta)) }
                : { is_active: action.active };
            const updated = await apiFetch<Product>(`/api/admin/products/${p.id}`, {
              method: 'PUT',
              body: JSON.stringify(payload),
            });
            return { original: p, updated };
          })
        );
        if (!mountedRef.current) return;

        const succeededMap = new Map<string, Product>();
        const failedIds = new Set<string>();

        results.forEach((res, idx) => {
          const orig = targets[idx];
          if (res.status === 'fulfilled') {
            succeededMap.set(res.value.updated.id, res.value.updated);
            if (action.type === 'addStock') {
              appendLog({
                productId: orig.id,
                productName: getSafeName(orig),
                unit: formatShortUnit(getSafeUnit(orig)),
                kind: 'stock',
                prevValue: Math.max(0, Math.round(toSafeNumber(orig.stock))),
                nextValue: Math.max(0, Math.round(toSafeNumber(res.value.updated.stock))),
              });
            } else {
              appendLog({
                productId: orig.id,
                productName: getSafeName(orig),
                unit: formatShortUnit(getSafeUnit(orig)),
                kind: 'status',
                prevValue: Boolean(orig.is_active),
                nextValue: Boolean(res.value.updated.is_active),
              });
            }
          } else {
            failedIds.add(orig.id);
          }
        });

        if (succeededMap.size > 0) {
          setFuels((prev) =>
            (prev ?? []).map((p) => succeededMap.get(p.id) ?? p)
          );
        }
        setSelectedIds(failedIds);

        if (failedIds.size === 0) {
          toastRef.current.success(
            action.type === 'addStock'
              ? `${succeededMap.size} jenis BBM ditambah +${action.delta}L`
              : `${succeededMap.size} jenis BBM ${action.active ? 'diaktifkan' : 'dinonaktifkan'}`
          );
        } else {
          toastRef.current.error(
            `${succeededMap.size} berhasil, ${failedIds.size} gagal diperbarui`
          );
        }
      } finally {
        if (mountedRef.current) setBatchBusy(null);
      }
    },
    [fuels, selectedIds, appendLog]
  );

  const handleExportCsv = useCallback(() => {
    try {
      const headers = [
        'Nama BBM',
        'Kode/Oktan',
        'Satuan',
        'Harga Jual',
        'Stok',
        'Nilai Stok',
        'Status',
      ];
      const rows = filtered.map((p) => {
        const name = getSafeName(p);
        const unit = getSafeUnit(p);
        const price = Math.max(0, toSafeNumber(p.price));
        const stock = Math.max(0, toSafeNumber(p.stock));
        const status = getStatusLabel(getStockStatus(p, lowThreshold));
        return [
          escapeCsvCell(name),
          escapeCsvCell(getFuelMeta(name).label),
          escapeCsvCell(unit),
          escapeCsvCell(price),
          escapeCsvCell(stock),
          escapeCsvCell(price * stock),
          escapeCsvCell(status),
        ].join(',');
      });

      const csv = `\uFEFF${[headers.map(escapeCsvCell).join(','), ...rows].join('\r\n')}`;
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const now = new Date();
      const dateStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
      const link = document.createElement('a');
      link.href = url;
      link.download = `bbm-eceran-${dateStr}.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      setCsvDone(true);
      if (csvTimerRef.current) clearTimeout(csvTimerRef.current);
      csvTimerRef.current = setTimeout(() => setCsvDone(false), 2000);
      toastRef.current.success(`${filtered.length} baris BBM diekspor ke CSV`);
    } catch {
      toastRef.current.error('Gagal mengekspor file CSV');
    }
  }, [filtered, lowThreshold]);

  const handleToggleSelect = useCallback((id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const handleToggleSelectPage = useCallback(() => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allPageSelected) {
        paginated.forEach((p) => next.delete(p.id));
      } else {
        paginated.forEach((p) => next.add(p.id));
      }
      return next;
    });
  }, [allPageSelected, paginated]);

  const handleOpenInlineEdit = useCallback((id: string, field: 'stock' | 'price') => {
    setInlineEdit({ id, field });
  }, []);

  const handleCloseInlineEdit = useCallback(() => setInlineEdit(null), []);
  const handleCloseDelete = useCallback(() => setDeleteTarget(null), []);

  const handleResetFilters = useCallback(() => {
    setQuery('');
    setStatusFilter('all');
    setSortBy('default');
    setPage(1);
  }, []);

  const handleSubmitThreshold = (e: FormEvent) => {
    e.preventDefault();
    const parsed = Number(thresholdDraft.trim());
    if (!Number.isFinite(parsed) || parsed < 1) return;
    persistThreshold(parsed);
    setShowThresholdPanel(false);
    toastRef.current.success(`Batas stok menipis diubah ke ${Math.min(500, Math.round(parsed))}L`);
  };

  if (loading && fuels === null) {
    return <BbmSkeleton />;
  }

  const rangeStart = filtered.length === 0 ? 0 : startIndex + 1;
  const rangeEnd = Math.min(startIndex + pageSize, filtered.length);
  const contentViewKey =
    fuels === null && error
      ? 'load-error'
      : filtered.length === 0
        ? 'empty'
        : `${viewMode}-${statusFilter}-${sortBy}-${safePage}-${pageSize}`;

  return (
    <MotionConfig reducedMotion="user">
      <div className="container-page space-y-4 py-5 pb-28 sm:py-6 lg:pb-10">
        {/* Compact Header */}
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
                BBM Eceran
              </span>
            </div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-[#141A21] dark:text-white">
              Manajemen BBM
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {logs.length > 0 && (
              <motion.button
                type="button"
                whileTap={{ scale: 0.96 }}
                onClick={() => setShowLogs((v) => !v)}
                aria-expanded={showLogs}
                className={`inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition-colors ${
                  showLogs
                    ? 'border-[#F5C242] bg-[#F5C242]/15 text-[#141A21] dark:border-[#F5C242] dark:text-[#F5C242]'
                    : 'border-black/[0.08] bg-white text-slate-600 hover:text-[#141A21] dark:border-white/[0.08] dark:bg-[#141B22] dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                <History className="size-3.5" />
                <span>Riwayat</span>
                <span className="rounded-full bg-black/[0.06] px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums leading-none dark:bg-white/[0.1]">
                  {logs.length}
                </span>
              </motion.button>
            )}

            <motion.button
              type="button"
              whileTap={filtered.length === 0 ? undefined : { scale: 0.96 }}
              disabled={filtered.length === 0}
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
              onClick={() => fetchFuels(true)}
              title="Muat ulang data BBM"
              aria-label="Muat ulang data BBM"
              className="grid size-9 cursor-pointer place-items-center rounded-full border border-black/[0.08] bg-white text-slate-600 transition-colors hover:bg-[#F7F8FA] hover:text-[#141A21] disabled:opacity-50 dark:border-white/[0.08] dark:bg-[#141B22] dark:text-slate-300 dark:hover:bg-[#1E2732] dark:hover:text-white"
            >
              <RefreshCw className={`size-4 ${refreshing ? 'animate-spin' : ''}`} />
            </motion.button>

            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              onClick={() => setCreating(true)}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full bg-[#F5C242] px-4 text-xs font-bold text-[#141A21] transition-colors hover:bg-[#E8B32E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C242]/60"
            >
              <Plus className="size-3.5" />
              <span>Tambah BBM</span>
            </motion.button>
          </div>
        </motion.header>

        {/* Error Banner */}
        <AnimatePresence>
          {error && (
            <motion.div
              key="bbm-error"
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2, ease: EASE_OUT }}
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
                  onClick={() => fetchFuels(true)}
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

        {/* Real Operational KPI Strip (compact, interactive, typography-led) */}
        {fuels !== null && (
          <section
            aria-label="Ringkasan operasional BBM"
            className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4"
          >
            {/* KPI 1: Live Active Inventory Value (click sorts value_desc) */}
            <div
              className={`rounded-2xl border transition-all duration-200 hover:-translate-y-0.5 ${
                sortBy === 'value_desc'
                  ? 'border-[#F5C242] bg-[#F5C242]/[0.05] dark:border-[#F5C242] dark:bg-[#F5C242]/[0.08]'
                  : 'border-black/[0.06] bg-white dark:border-white/[0.08] dark:bg-[#141B22]'
              }`}
            >
              <button
                type="button"
                onClick={() => {
                  setSortBy((prev) => (prev === 'value_desc' ? 'default' : 'value_desc'));
                  setPage(1);
                }}
                aria-pressed={sortBy === 'value_desc'}
                className="flex h-full w-full cursor-pointer flex-col justify-between p-3.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C242]/60"
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">
                    Nilai Stok Aktif
                  </span>
                  <span
                    className={`text-[10px] font-semibold ${
                      sortBy === 'value_desc'
                        ? 'text-[#B8890D] dark:text-[#F5C242]'
                        : 'text-slate-400 dark:text-slate-500'
                    }`}
                  >
                    {sortBy === 'value_desc' ? 'Diurutkan' : 'Urutkan'}
                  </span>
                </div>
                <motion.p
                  key={`val-${stats.totalActiveValue}`}
                  initial={{ opacity: 0.45, y: 2 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2, ease: EASE_OUT }}
                  className="mt-1 truncate font-mono text-lg font-bold tabular-nums text-[#141A21] sm:text-xl dark:text-white"
                >
                  {formatRupiah(stats.totalActiveValue)}
                </motion.p>
                <p className="mt-1 truncate font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                  {stats.weightedAvgPrice > 0
                    ? `Rata² ${formatRupiah(stats.weightedAvgPrice)}/${stats.unitSuffix === 'L' ? 'L' : 'unit'}`
                    : 'Belum ada stok aktif'}
                </p>
              </button>
            </div>

            {/* KPI 2: Active Volume + Real Composition Bar (click filters active) */}
            <div
              className={`rounded-2xl border transition-all duration-200 hover:-translate-y-0.5 ${
                statusFilter === 'active'
                  ? 'border-[#F5C242] bg-[#F5C242]/[0.05] dark:border-[#F5C242] dark:bg-[#F5C242]/[0.08]'
                  : 'border-black/[0.06] bg-white dark:border-white/[0.08] dark:bg-[#141B22]'
              }`}
            >
              <button
                type="button"
                onClick={() => {
                  setStatusFilter((prev) => (prev === 'active' ? 'all' : 'active'));
                  setPage(1);
                }}
                aria-pressed={statusFilter === 'active'}
                className="flex h-full w-full cursor-pointer flex-col justify-between p-3.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C242]/60"
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">
                    Volume Aktif
                  </span>
                  {stats.inactiveLiters > 0 && (
                    <span className="font-mono text-[10px] tabular-nums text-slate-400 dark:text-slate-500">
                      +{stats.inactiveLiters} off
                    </span>
                  )}
                </div>
                <motion.p
                  key={`vol-${stats.totalActiveLiters}`}
                  initial={{ opacity: 0.45, y: 2 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2, ease: EASE_OUT }}
                  className="mt-1 font-mono text-lg font-bold tabular-nums text-[#141A21] sm:text-xl dark:text-white"
                >
                  {stats.totalActiveLiters}{' '}
                  <span className="font-sans text-xs font-medium text-slate-500 dark:text-slate-400">
                    {stats.unitSuffix}
                  </span>
                </motion.p>
                <div
                  className="mt-2 flex h-1.5 w-full overflow-hidden rounded-full bg-black/[0.06] dark:bg-white/[0.08]"
                  aria-label="Komposisi stok BBM aktif"
                >
                  {stats.totalActiveLiters > 0 &&
                    stats.activeSegments.map((seg) => {
                      const pct = (seg.stock / stats.totalActiveLiters) * 100;
                      return (
                        <div
                          key={seg.id}
                          style={{ width: `${pct}%` }}
                          title={`${seg.name}: ${seg.stock} ${seg.unit} (${Math.round(pct)}%)`}
                          className={`h-full transition-all duration-300 first:rounded-l-full last:rounded-r-full ${seg.barClass}`}
                        />
                      );
                    })}
                </div>
              </button>
            </div>

            {/* KPI 3: Restock Alert with live configurable threshold */}
            <div
              className={`flex flex-col justify-between rounded-2xl border p-3.5 transition-all duration-200 hover:-translate-y-0.5 ${
                statusFilter === 'restock'
                  ? 'border-[#F5C242] bg-[#F5C242]/[0.05] dark:border-[#F5C242] dark:bg-[#F5C242]/[0.08]'
                  : 'border-black/[0.06] bg-white dark:border-white/[0.08] dark:bg-[#141B22]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setStatusFilter((prev) => (prev === 'restock' ? 'all' : 'restock'));
                    setPage(1);
                  }}
                  aria-pressed={statusFilter === 'restock'}
                  className="cursor-pointer text-left text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500 hover:text-[#141A21] dark:text-slate-400 dark:hover:text-white"
                >
                  Perlu Restock
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setThresholdDraft(String(lowThreshold));
                    setShowThresholdPanel((v) => !v);
                  }}
                  aria-expanded={showThresholdPanel}
                  title="Ubah batas stok menipis"
                  className={`inline-flex cursor-pointer items-center gap-1 rounded-full border px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums transition-colors ${
                    showThresholdPanel
                      ? 'border-[#F5C242] bg-[#F5C242] text-[#141A21]'
                      : 'border-black/[0.08] bg-[#F7F8FA] text-slate-600 hover:text-[#141A21] dark:border-white/[0.08] dark:bg-[#1E2732] dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  <SlidersHorizontal className="size-2.5" />
                  <span>≤{lowThreshold}L</span>
                </button>
              </div>
              <button
                type="button"
                onClick={() => {
                  setStatusFilter((prev) => (prev === 'restock' ? 'all' : 'restock'));
                  setPage(1);
                }}
                aria-pressed={statusFilter === 'restock'}
                className="mt-1 flex cursor-pointer flex-col text-left focus-visible:outline-none"
              >
                <motion.p
                  key={`rs-${stats.restockCount}`}
                  initial={{ opacity: 0.45, y: 2 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2, ease: EASE_OUT }}
                  className={`font-mono text-lg font-bold tabular-nums sm:text-xl ${
                    stats.outCount > 0
                      ? 'text-rose-600 dark:text-rose-400'
                      : stats.lowCount > 0
                        ? 'text-[#B8890D] dark:text-[#F5C242]'
                        : 'text-emerald-600 dark:text-emerald-400'
                  }`}
                >
                  {stats.restockCount}{' '}
                  <span className="font-sans text-xs font-medium text-slate-500 dark:text-slate-400">
                    jenis
                  </span>
                </motion.p>
                <p className="mt-1 truncate font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                  {stats.restockCount === 0
                    ? 'Semua stok aman'
                    : `${stats.outCount} habis · ${stats.lowCount} menipis`}
                </p>
              </button>
            </div>

            {/* KPI 4: Service Availability */}
            <div
              className={`rounded-2xl border transition-all duration-200 hover:-translate-y-0.5 ${
                statusFilter === 'inactive'
                  ? 'border-[#F5C242] bg-[#F5C242]/[0.05] dark:border-[#F5C242] dark:bg-[#F5C242]/[0.08]'
                  : 'border-black/[0.06] bg-white dark:border-white/[0.08] dark:bg-[#141B22]'
              }`}
            >
              <button
                type="button"
                onClick={() => {
                  if (stats.inactiveCount > 0) {
                    setStatusFilter((prev) => (prev === 'inactive' ? 'all' : 'inactive'));
                  } else {
                    setStatusFilter('all');
                  }
                  setPage(1);
                }}
                aria-pressed={statusFilter === 'inactive'}
                className="flex h-full w-full cursor-pointer flex-col justify-between p-3.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C242]/60"
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">
                    Status Layanan
                  </span>
                  <span
                    className={`size-2 rounded-full ${
                      stats.totalCount === 0
                        ? 'bg-slate-300 dark:bg-slate-600'
                        : stats.inactiveCount === 0
                          ? 'bg-emerald-500 dark:bg-emerald-400'
                          : 'bg-[#F5C242]'
                    }`}
                    aria-hidden="true"
                  />
                </div>
                <motion.p
                  key={`svc-${stats.activeCount}-${stats.totalCount}`}
                  initial={{ opacity: 0.45, y: 2 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2, ease: EASE_OUT }}
                  className="mt-1 font-mono text-lg font-bold tabular-nums text-[#141A21] sm:text-xl dark:text-white"
                >
                  {stats.activeCount}
                  <span className="text-slate-400 dark:text-slate-500">/{stats.totalCount}</span>{' '}
                  <span className="font-sans text-xs font-medium text-slate-500 dark:text-slate-400">
                    aktif
                  </span>
                </motion.p>
                <p className="mt-1 truncate text-[11px] text-slate-500 dark:text-slate-400">
                  {stats.inactiveCount > 0
                    ? `${stats.inactiveCount} nonaktif · klik filter`
                    : stats.totalCount === 0
                      ? 'Belum ada layanan'
                      : 'Semua tayang di /bbm-eceran'}
                </p>
              </button>
            </div>
          </section>
        )}

        {/* Collapsible Real Threshold Control Bar */}
        <AnimatePresence>
          {showThresholdPanel && (
            <motion.form
              key="threshold-panel"
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18, ease: EASE_OUT }}
              onSubmit={handleSubmitThreshold}
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#F5C242]/35 bg-[#F5C242]/[0.07] px-4 py-2.5 dark:border-[#F5C242]/30 dark:bg-[#171F28]"
            >
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#141A21] dark:text-white">
                <span className="font-semibold">Batas stok menipis:</span>
                {THRESHOLD_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      persistThreshold(preset);
                      setShowThresholdPanel(false);
                      toastRef.current.success(`Batas stok menipis diatur ke ${preset}L`);
                    }}
                    className={`cursor-pointer rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-bold tabular-nums transition-colors ${
                      lowThreshold === preset
                        ? 'border-[#141A21] bg-[#141A21] text-white dark:border-white dark:bg-white dark:text-[#141A21]'
                        : 'border-black/[0.1] bg-white text-slate-600 hover:text-[#141A21] dark:border-white/[0.1] dark:bg-[#1E2732] dark:text-slate-300'
                    }`}
                  >
                    ≤{preset}L
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1.5">
                <label htmlFor={thresholdInputId} className="sr-only">
                  Batas stok menipis kustom
                </label>
                <input
                  id={thresholdInputId}
                  type="number"
                  min={1}
                  max={500}
                  step={1}
                  inputMode="numeric"
                  value={thresholdDraft}
                  onChange={(e) => setThresholdDraft(e.target.value)}
                  className="h-7 w-16 rounded-full border border-black/[0.1] bg-white px-2.5 text-center font-mono text-xs font-bold tabular-nums text-[#141A21] outline-none focus:border-[#F5C242] dark:border-white/[0.1] dark:bg-[#0F1419] dark:text-white"
                />
                <button
                  type="submit"
                  className="h-7 cursor-pointer rounded-full bg-[#F5C242] px-3 text-[11px] font-bold text-[#141A21] hover:bg-[#E8B32E]"
                >
                  Simpan
                </button>
                <button
                  type="button"
                  onClick={() => setShowThresholdPanel(false)}
                  aria-label="Tutup pengaturan batas stok"
                  className="grid size-7 cursor-pointer place-items-center rounded-full text-slate-500 hover:bg-black/[0.06] dark:text-slate-400 dark:hover:bg-white/[0.08]"
                >
                  <X className="size-3.5" />
                </button>
              </div>
            </motion.form>
          )}
        </AnimatePresence>

        {/* Collapsible Real Session Activity Log with Undo */}
        <AnimatePresence>
          {showLogs && logs.length > 0 && (
            <motion.section
              key="activity-log"
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2, ease: EASE_OUT }}
              aria-label="Riwayat perubahan sesi"
              className="overflow-hidden rounded-2xl border border-black/[0.06] bg-white dark:border-white/[0.08] dark:bg-[#141B22]"
            >
              <div className="flex items-center justify-between border-b border-black/[0.06] px-4 py-2 dark:border-white/[0.08]">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">
                  <History className="size-3 text-[#B8890D] dark:text-[#F5C242]" />
                  <span>Riwayat Sesi ({logs.length})</span>
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setLogs([]);
                      setShowLogs(false);
                    }}
                    className="cursor-pointer text-[11px] font-semibold text-slate-500 hover:text-[#141A21] dark:text-slate-400 dark:hover:text-white"
                  >
                    Bersihkan
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowLogs(false)}
                    aria-label="Tutup riwayat sesi"
                    className="grid size-6 cursor-pointer place-items-center rounded-full text-slate-500 hover:bg-black/[0.06] dark:text-slate-400 dark:hover:bg-white/[0.08]"
                  >
                    <X className="size-3.5" />
                  </button>
                </div>
              </div>
              <ul className="max-h-48 divide-y divide-black/[0.05] overflow-y-auto dark:divide-white/[0.06]">
                {logs.map((entry) => {
                  const exists = fuelIdSet.has(entry.productId);
                  const isUndoing = busy?.action === 'undo' && busy.key === entry.logId;
                  const changeText =
                    entry.kind === 'stock'
                      ? `${entry.prevValue}${entry.unit} → ${entry.nextValue}${entry.unit}`
                      : entry.kind === 'price'
                        ? `${formatRupiah(Number(entry.prevValue))} → ${formatRupiah(Number(entry.nextValue))}`
                        : `${entry.prevValue ? 'Aktif' : 'Nonaktif'} → ${entry.nextValue ? 'Aktif' : 'Nonaktif'}`;

                  return (
                    <li
                      key={entry.logId}
                      className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 text-xs"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="font-mono text-[10px] tabular-nums text-slate-400 dark:text-slate-500">
                          {entry.timeLabel}
                        </span>
                        <span className="truncate font-semibold text-[#141A21] dark:text-white">
                          {entry.productName}
                        </span>
                        <span className="font-mono text-[11px] tabular-nums text-slate-600 dark:text-slate-300">
                          {changeText}
                        </span>
                      </div>

                      {entry.undone ? (
                        <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                          Dikembalikan
                        </span>
                      ) : !exists ? (
                        <span className="text-[10px] text-slate-400 dark:text-slate-500">
                          Terhapus
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={busy !== null}
                          onClick={() => handleUndoLog(entry)}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-black/[0.08] bg-[#F7F8FA] px-2.5 py-0.5 text-[10px] font-semibold text-[#141A21] hover:border-[#F5C242] hover:bg-[#F5C242]/15 disabled:opacity-50 dark:border-white/[0.08] dark:bg-[#1E2732] dark:text-slate-200"
                        >
                          {isUndoing ? (
                            <Loader2 className="size-2.5 animate-spin" />
                          ) : (
                            <Undo2 className="size-2.5" />
                          )}
                          <span>Urungkan</span>
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            </motion.section>
          )}
        </AnimatePresence>

        {/* Main Compact Ledger Panel */}
        <motion.section
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.32, delay: 0.08, ease: EASE_OUT }}
          aria-label="Daftar produk BBM eceran"
          className="overflow-hidden rounded-3xl border border-black/[0.06] bg-white dark:border-white/[0.08] dark:bg-[#141B22]"
        >
          {/* Compact Toolbar */}
          <div className="flex flex-col gap-2.5 border-b border-black/[0.06] p-3.5 sm:p-4 dark:border-white/[0.08]">
            <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
              {/* Search + Sort */}
              <div className="flex flex-1 flex-col gap-2 sm:flex-row">
                <div className="relative flex-1 sm:max-w-xs">
                  <label htmlFor={searchId} className="sr-only">
                    Cari jenis BBM atau kode oktan
                  </label>
                  <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
                  <input
                    id={searchId}
                    type="text"
                    value={query}
                    onChange={(e) => {
                      setQuery(e.target.value);
                      setPage(1);
                    }}
                    placeholder="Cari nama BBM atau RON…"
                    className="h-9 w-full rounded-2xl border border-black/[0.06] bg-[#F7F8FA] pl-9 pr-8 text-xs text-[#141A21] outline-none transition-colors placeholder:text-slate-400 focus:border-[#F5C242] focus:ring-2 focus:ring-[#F5C242]/20 dark:border-white/[0.08] dark:bg-[#171F28] dark:text-white dark:placeholder:text-slate-500"
                  />
                  {query.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setQuery('');
                        setPage(1);
                      }}
                      aria-label="Hapus pencarian"
                      className="absolute right-2 top-1/2 grid size-5 -translate-y-1/2 cursor-pointer place-items-center rounded-full text-slate-400 hover:bg-black/[0.06] hover:text-[#141A21] dark:text-slate-500 dark:hover:bg-white/[0.08] dark:hover:text-white"
                    >
                      <X className="size-3" />
                    </button>
                  )}
                </div>

                <div className="relative sm:w-44">
                  <label htmlFor={sortId} className="sr-only">
                    Urutkan produk BBM
                  </label>
                  <ArrowUpDown className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
                  <select
                    id={sortId}
                    value={sortBy}
                    onChange={(e) => {
                      setSortBy(e.target.value as SortOption);
                      setPage(1);
                    }}
                    className="h-9 w-full cursor-pointer rounded-2xl border border-black/[0.06] bg-[#F7F8FA] pl-8 pr-2.5 text-xs font-medium text-[#141A21] outline-none [color-scheme:light] focus:border-[#F5C242] dark:border-white/[0.08] dark:bg-[#171F28] dark:text-white dark:[color-scheme:dark]"
                  >
                    {SORT_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Status Tabs + View Mode */}
              <div className="flex flex-wrap items-center gap-2">
                <div className="-mx-0.5 max-w-full overflow-x-auto px-0.5">
                  <div className="inline-flex min-w-max items-center gap-0.5 rounded-full border border-black/[0.06] bg-[#F7F8FA] p-0.5 dark:border-white/[0.08] dark:bg-[#0F1419]">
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
                          className={`relative inline-flex cursor-pointer items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                            active
                              ? 'text-[#141A21]'
                              : 'text-slate-600 hover:text-[#141A21] dark:text-slate-400 dark:hover:text-white'
                          }`}
                        >
                          {active && (
                            <motion.span
                              layoutId="bbm-status-pill"
                              transition={PILL_SPRING}
                              className="absolute inset-0 rounded-full bg-[#F5C242]"
                            />
                          )}
                          <span className="relative z-10">{tab.label}</span>
                          <span
                            className={`relative z-10 font-mono text-[10px] font-bold tabular-nums ${
                              active
                                ? 'text-[#141A21]/75'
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

                <div
                  className="inline-flex h-8 shrink-0 items-center gap-0.5 rounded-full border border-black/[0.06] bg-[#F7F8FA] p-0.5 dark:border-white/[0.08] dark:bg-[#0F1419]"
                  role="group"
                  aria-label="Mode tampilan daftar BBM"
                >
                  {(
                    [
                      { id: 'list', icon: List, label: 'Tampilan Baris Ringkas' },
                      { id: 'grid', icon: LayoutGrid, label: 'Tampilan Grid Mini' },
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
                        className={`relative grid size-7 cursor-pointer place-items-center rounded-full transition-colors ${
                          active
                            ? 'text-[#141A21] dark:text-white'
                            : 'text-slate-500 hover:text-[#141A21] dark:text-slate-400 dark:hover:text-white'
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="bbm-view-pill"
                            transition={PILL_SPRING}
                            className="absolute inset-0 rounded-full border border-black/[0.06] bg-white dark:border-white/[0.1] dark:bg-[#1E2732]"
                          />
                        )}
                        <ModeIcon className="relative z-10 size-3.5" />
                      </button>
                    );
                  })}
                </div>

                {hasActiveFilter && (
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-full border border-black/[0.08] bg-[#F7F8FA] px-2.5 text-[11px] font-semibold text-slate-600 hover:text-[#141A21] dark:border-white/[0.08] dark:bg-[#171F28] dark:text-slate-300 dark:hover:text-white"
                  >
                    <RotateCcw className="size-3" />
                    <span>Reset</span>
                  </button>
                )}
              </div>
            </div>

            {/* Batch Action Bar (appears only when items selected) */}
            <AnimatePresence>
              {selectedIds.size > 0 && (
                <motion.div
                  key="batch-bar"
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.16, ease: EASE_OUT }}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#F5C242]/40 bg-[#F5C242]/[0.1] px-3 py-2 dark:border-[#F5C242]/30 dark:bg-[#F5C242]/[0.1]"
                >
                  <span className="font-mono text-xs font-bold tabular-nums text-[#141A21] dark:text-white">
                    {selectedIds.size} dipilih
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {([5, 10] as const).map((delta) => (
                      <button
                        key={delta}
                        type="button"
                        disabled={batchBusy !== null}
                        onClick={() => runBatchAction({ type: 'addStock', delta })}
                        className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-full bg-[#F5C242] px-2.5 font-mono text-[11px] font-bold tabular-nums text-[#141A21] hover:bg-[#E8B32E] disabled:opacity-50"
                      >
                        {batchBusy === `add-${delta}` && (
                          <Loader2 className="size-3 animate-spin" />
                        )}
                        <span>+{delta}L</span>
                      </button>
                    ))}
                    <button
                      type="button"
                      disabled={batchBusy !== null}
                      onClick={() => runBatchAction({ type: 'setActive', active: true })}
                      className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-full border border-black/[0.1] bg-white px-2.5 text-[11px] font-semibold text-[#141A21] hover:bg-[#F7F8FA] disabled:opacity-50 dark:border-white/[0.12] dark:bg-[#1E2732] dark:text-white"
                    >
                      {batchBusy === 'activate' && <Loader2 className="size-3 animate-spin" />}
                      <span>Aktifkan</span>
                    </button>
                    <button
                      type="button"
                      disabled={batchBusy !== null}
                      onClick={() => runBatchAction({ type: 'setActive', active: false })}
                      className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-full border border-black/[0.1] bg-white px-2.5 text-[11px] font-semibold text-[#141A21] hover:bg-[#F7F8FA] disabled:opacity-50 dark:border-white/[0.12] dark:bg-[#1E2732] dark:text-white"
                    >
                      {batchBusy === 'deactivate' && <Loader2 className="size-3 animate-spin" />}
                      <span>Nonaktifkan</span>
                    </button>
                    <button
                      type="button"
                      disabled={batchBusy !== null}
                      onClick={() => setSelectedIds(new Set())}
                      aria-label="Batalkan pilihan"
                      className="grid size-7 cursor-pointer place-items-center rounded-full text-[#141A21]/70 hover:bg-black/[0.08] dark:text-white/80 dark:hover:bg-white/[0.1]"
                    >
                      <X className="size-3.5" />
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* List / Grid Content */}
          <AnimatePresence mode="wait">
            {fuels === null && error ? (
              <motion.div
                key={contentViewKey}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.2, ease: EASE_OUT }}
                className="flex flex-col items-center justify-center px-6 py-12 text-center"
              >
                <AlertCircle className="size-8 text-rose-500 dark:text-rose-400" />
                <p className="mt-3 font-display text-sm font-bold text-[#141A21] dark:text-white">
                  Data BBM belum bisa dimuat
                </p>
                <button
                  type="button"
                  onClick={() => fetchFuels(true)}
                  className="mt-4 inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full bg-[#F5C242] px-4 text-xs font-bold text-[#141A21] hover:bg-[#E8B32E]"
                >
                  <RefreshCw className="size-3.5" />
                  <span>Coba lagi</span>
                </button>
              </motion.div>
            ) : filtered.length === 0 ? (
              <motion.div
                key={contentViewKey}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.2, ease: EASE_OUT }}
                className="flex flex-col items-center justify-center px-6 py-12 text-center"
              >
                <span className="grid size-10 place-items-center rounded-2xl bg-[#F5C242]/15 text-[#B8890D] dark:text-[#F5C242]">
                  <Fuel className="size-5" />
                </span>
                <p className="mt-3 font-display text-sm font-bold tracking-tight text-[#141A21] dark:text-white">
                  {stats.totalCount === 0
                    ? 'Belum ada produk BBM'
                    : 'Tidak ada BBM yang cocok'}
                </p>
                <p className="mt-1 max-w-sm text-xs text-slate-500 dark:text-slate-400">
                  {stats.totalCount === 0
                    ? 'Tambahkan Pertalite, Pertamax, atau BBM lain dengan satuan Liter.'
                    : 'Coba ubah kata kunci pencarian atau reset filter aktif.'}
                </p>
                <div className="mt-4 flex items-center gap-2">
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
                  {stats.totalCount === 0 && (
                    <button
                      type="button"
                      onClick={() => setCreating(true)}
                      className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full bg-[#F5C242] px-3.5 text-xs font-bold text-[#141A21] hover:bg-[#E8B32E]"
                    >
                      <Plus className="size-3" />
                      <span>Tambah BBM</span>
                    </button>
                  )}
                </div>
              </motion.div>
            ) : viewMode === 'list' ? (
              <motion.div
                key={contentViewKey}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.18, ease: EASE_OUT }}
              >
                {/* Column Header (Desktop) */}
                <div className="hidden border-b border-black/[0.06] bg-[#F7F8FA] px-4 py-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-500 lg:grid lg:grid-cols-[20px_minmax(180px,1.5fr)_128px_minmax(130px,1fr)_auto_auto] lg:items-center lg:gap-3 dark:border-white/[0.08] dark:bg-[#171F28] dark:text-slate-400">
                  <input
                    type="checkbox"
                    checked={allPageSelected}
                    onChange={handleToggleSelectPage}
                    aria-label="Pilih semua BBM di halaman ini"
                    className="size-4 cursor-pointer rounded accent-[#F5C242]"
                  />
                  <span>Produk</span>
                  <span className="text-right">Harga</span>
                  <span>Stok & Nilai</span>
                  <span>Restock Cepat</span>
                  <span className="text-right">Aksi</span>
                </div>

                {/* Compact Ledger Rows */}
                <ul className="divide-y divide-black/[0.06] dark:divide-white/[0.08]">
                  {paginated.map((fuel) => (
                    <FuelLedgerRow
                      key={fuel.id}
                      fuel={fuel}
                      maxGauge={stats.maxGauge}
                      lowThreshold={lowThreshold}
                      selected={selectedIds.has(fuel.id)}
                      inlineEdit={inlineEdit}
                      busy={busy}
                      onToggleSelect={handleToggleSelect}
                      onOpenInlineEdit={handleOpenInlineEdit}
                      onCloseInlineEdit={handleCloseInlineEdit}
                      onUpdateStock={updateStock}
                      onUpdatePrice={updatePrice}
                      onEditModal={setEditing}
                      onToggleActive={toggleActive}
                      onRequestDelete={setDeleteTarget}
                    />
                  ))}
                </ul>
              </motion.div>
            ) : (
              <motion.div
                key={contentViewKey}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.18, ease: EASE_OUT }}
                className="p-3 sm:p-4"
              >
                <div className="mb-2.5 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                  <label className="inline-flex cursor-pointer items-center gap-2 font-medium">
                    <input
                      type="checkbox"
                      checked={allPageSelected}
                      onChange={handleToggleSelectPage}
                      className="size-3.5 cursor-pointer rounded accent-[#F5C242]"
                    />
                    <span>Pilih semua ({paginated.length})</span>
                  </label>
                  <span className="font-mono tabular-nums">
                    {rangeStart}–{rangeEnd} / {filtered.length}
                  </span>
                </div>

                <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
                  {paginated.map((fuel) => (
                    <FuelMiniTile
                      key={fuel.id}
                      fuel={fuel}
                      maxGauge={stats.maxGauge}
                      lowThreshold={lowThreshold}
                      selected={selectedIds.has(fuel.id)}
                      busy={busy}
                      onToggleSelect={handleToggleSelect}
                      onUpdateStock={updateStock}
                      onEditModal={setEditing}
                      onToggleActive={toggleActive}
                      onRequestDelete={setDeleteTarget}
                    />
                  ))}
                </ul>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Pagination (only when items exceed 15) */}
          {filtered.length > PAGE_SIZE_OPTIONS[0] && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-black/[0.06] bg-[#F7F8FA]/60 px-4 py-2.5 dark:border-white/[0.08] dark:bg-[#171F28]/60">
              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <label htmlFor={pageSizeId}>Tampil:</label>
                <select
                  id={pageSizeId}
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value));
                    setPage(1);
                  }}
                  className="h-7 cursor-pointer rounded-full border border-black/[0.08] bg-white px-2 font-mono text-[11px] font-semibold tabular-nums text-[#141A21] outline-none [color-scheme:light] focus:border-[#F5C242] dark:border-white/[0.08] dark:bg-[#1E2732] dark:text-white dark:[color-scheme:dark]"
                >
                  {PAGE_SIZE_OPTIONS.map((size) => (
                    <option key={size} value={size}>
                      {size}
                    </option>
                  ))}
                </select>
                <span className="font-mono text-[11px] tabular-nums">
                  {rangeStart}–{rangeEnd} dari {filtered.length}
                </span>
              </div>

              {totalPages > 1 && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    aria-label="Halaman sebelumnya"
                    className="grid size-7 cursor-pointer place-items-center rounded-full border border-black/[0.08] bg-white text-[#141A21] disabled:opacity-40 dark:border-white/[0.08] dark:bg-[#1E2732] dark:text-white"
                  >
                    <ChevronLeft className="size-3.5" />
                  </button>
                  <span className="min-w-[54px] text-center font-mono text-xs font-semibold tabular-nums text-slate-600 dark:text-slate-300">
                    {safePage} / {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    aria-label="Halaman berikutnya"
                    className="grid size-7 cursor-pointer place-items-center rounded-full border border-black/[0.08] bg-white text-[#141A21] disabled:opacity-40 dark:border-white/[0.08] dark:bg-[#1E2732] dark:text-white"
                  >
                    <ChevronRight className="size-3.5" />
                  </button>
                </div>
              )}
            </div>
          )}
        </motion.section>

        {/* Quiet 1-line footnote */}
        <p className="flex items-center gap-1.5 px-1 text-[11px] text-slate-500 dark:text-slate-400">
          <Info className="size-3 shrink-0 text-[#B8890D] dark:text-[#F5C242]" aria-hidden="true" />
          <span>
            Klik harga untuk edit cepat. Kategori{' '}
            <strong className="font-semibold text-[#141A21] dark:text-slate-200">BBM Eceran</strong>{' '}
            satuan <strong className="font-semibold text-[#141A21] dark:text-slate-200">Liter</strong>{' '}
            otomatis tampil di <span className="font-mono">/bbm-eceran</span>.
          </span>
        </p>

        {/* Modal Form BBM */}
        {(creating || editing) && (
          <ProductFormModal
            key={editing?.id ?? 'new-bbm'}
            product={editing}
            categories={['BBM Eceran']}
            onClose={() => {
              setEditing(null);
              setCreating(false);
            }}
            onSaved={upsert}
          />
        )}

        {/* Modal Konfirmasi Hapus */}
        <AnimatePresence>
          {deleteTarget && (
            <DeleteFuelModal
              key={deleteTarget.id}
              fuel={deleteTarget}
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