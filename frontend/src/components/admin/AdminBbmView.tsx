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
  Check,
  Eye,
  EyeOff,
  Fuel,
  Info,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { ProductFormModal } from './ProductFormModal';
import { useToast } from '@/components/providers/ToastProvider';
import { apiFetch, errorMessage } from '@/lib/api';
import { formatRupiah } from '@/lib/format';
import type { Product } from '@/lib/types';

type BusyState = {
  id: string;
  action: 'stock' | 'toggle' | 'delete';
  key?: string;
} | null;

type FuelBadgeMeta = {
  label: string;
  className: string;
};

const EASE_OUT = [0.22, 1, 0.36, 1] as const;
const LOW_FUEL_THRESHOLD = 5;
const GAUGE_MIN_REFERENCE = 40;
const QUICK_RESTOCK_OPTIONS = [5, 10, 20] as const;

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

function isBbmProduct(p: Product): boolean {
  const category = (typeof p.category === 'string' ? p.category : '').toLowerCase();
  const name = (typeof p.name === 'string' ? p.name : '').toLowerCase();
  return (
    category.includes('bbm') ||
    name.includes('pertalite') ||
    name.includes('pertamax')
  );
}

function getFuelBadgeMeta(name: string): FuelBadgeMeta {
  const lower = name.toLowerCase();
  if (lower.includes('pertamax turbo')) {
    return {
      label: 'RON 98',
      className:
        'border-rose-500/20 bg-rose-500/10 text-rose-700 dark:border-rose-400/20 dark:bg-rose-400/12 dark:text-rose-300',
    };
  }
  if (lower.includes('pertamax')) {
    return {
      label: 'RON 92',
      className:
        'border-sky-500/20 bg-sky-500/10 text-sky-700 dark:border-sky-400/20 dark:bg-sky-400/12 dark:text-sky-300',
    };
  }
  if (lower.includes('pertalite')) {
    return {
      label: 'RON 90',
      className:
        'border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:border-emerald-400/20 dark:bg-emerald-400/12 dark:text-emerald-300',
    };
  }
  if (
    lower.includes('solar') ||
    lower.includes('dexlite') ||
    lower.includes('pertamina dex')
  ) {
    return {
      label: 'Diesel',
      className:
        'border-slate-500/20 bg-slate-500/10 text-slate-700 dark:border-slate-400/20 dark:bg-slate-400/12 dark:text-slate-300',
    };
  }
  return {
    label: 'BBM',
    className:
      'border-[#F5C242]/30 bg-[#F5C242]/15 text-[#8C6608] dark:border-[#F5C242]/25 dark:bg-[#F5C242]/15 dark:text-[#F5C242]',
  };
}

function BbmSkeleton() {
  return (
    <div
      className="container-page space-y-5 py-6 pb-24 sm:py-7 lg:pb-10"
      aria-busy="true"
      aria-label="Memuat data BBM eceran"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <div className="h-3 w-24 animate-pulse rounded-full bg-slate-200 dark:bg-[#1E2732]" />
          <div className="h-7 w-44 animate-pulse rounded-lg bg-slate-200 dark:bg-[#1E2732]" />
          <div className="h-3.5 w-64 max-w-full animate-pulse rounded bg-slate-200/70 dark:bg-[#171F28]" />
        </div>
        <div className="flex items-center gap-2">
          <div className="size-9 animate-pulse rounded-full bg-slate-200 dark:bg-[#1E2732]" />
          <div className="h-9 w-32 animate-pulse rounded-full bg-slate-200 dark:bg-[#1E2732]" />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
        {[0, 1].map((idx) => (
          <div
            key={idx}
            className="space-y-4 rounded-2xl border border-black/[0.06] bg-white p-4 dark:border-white/[0.08] dark:bg-[#141B22]"
          >
            <div className="flex items-center justify-between">
              <div className="h-5 w-16 animate-pulse rounded-full bg-slate-200 dark:bg-[#1E2732]" />
              <div className="h-4 w-16 animate-pulse rounded-full bg-slate-200/80 dark:bg-[#1E2732]" />
            </div>
            <div className="flex items-baseline justify-between gap-4">
              <div className="h-5 w-28 animate-pulse rounded bg-slate-200 dark:bg-[#1E2732]" />
              <div className="h-6 w-24 animate-pulse rounded bg-slate-200 dark:bg-[#1E2732]" />
            </div>
            <div className="space-y-1.5">
              <div className="h-3 w-full animate-pulse rounded bg-slate-200/60 dark:bg-[#171F28]" />
              <div className="h-1.5 w-full animate-pulse rounded-full bg-[#F7F8FA] dark:bg-[#171F28]" />
            </div>
            <div className="flex gap-1.5">
              <div className="h-7 w-12 animate-pulse rounded-full bg-[#F7F8FA] dark:bg-[#171F28]" />
              <div className="h-7 w-12 animate-pulse rounded-full bg-[#F7F8FA] dark:bg-[#171F28]" />
              <div className="h-7 w-12 animate-pulse rounded-full bg-[#F7F8FA] dark:bg-[#171F28]" />
            </div>
            <div className="flex items-center justify-between border-t border-black/[0.06] pt-3 dark:border-white/[0.08]">
              <div className="h-8 w-20 animate-pulse rounded-full bg-slate-200 dark:bg-[#1E2732]" />
              <div className="flex gap-1.5">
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

interface FuelCardProps {
  fuel: Product;
  maxGauge: number;
  index: number;
  busy: BusyState;
  onUpdateStock: (product: Product, nextStock: number, busyKey: string) => Promise<boolean>;
  onEdit: (product: Product) => void;
  onToggleActive: (product: Product) => void;
  onRequestDelete: (product: Product) => void;
}

function FuelCard({
  fuel,
  maxGauge,
  index,
  busy,
  onUpdateStock,
  onEdit,
  onToggleActive,
  onRequestDelete,
}: FuelCardProps) {
  const [editingStock, setEditingStock] = useState(false);
  const [customStock, setCustomStock] = useState('');
  const [confirmingZero, setConfirmingZero] = useState(false);

  const customInputId = useId();
  const customInputRef = useRef<HTMLInputElement | null>(null);
  const zeroTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const name = getSafeName(fuel);
  const unit = getSafeUnit(fuel);
  const stock = Math.max(0, toSafeNumber(fuel.stock));
  const price = toSafeNumber(fuel.price);
  const badge = getFuelBadgeMeta(name);
  const isActive = Boolean(fuel.is_active);
  const isOut = stock <= 0;
  const isLow = stock > 0 && stock <= LOW_FUEL_THRESHOLD;
  const fillRatio = maxGauge > 0 ? Math.min(1, stock / maxGauge) : 0;

  const isCardBusy = busy?.id === fuel.id;
  const isToggling = isCardBusy && busy?.action === 'toggle';
  const isDeleting = isCardBusy && busy?.action === 'delete';
  const isStockBusy = isCardBusy && busy?.action === 'stock';

  useEffect(() => {
    return () => {
      if (zeroTimerRef.current) clearTimeout(zeroTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (editingStock) {
      customInputRef.current?.focus();
      customInputRef.current?.select();
    }
  }, [editingStock]);

  const statusDotClass = !isActive
    ? 'bg-slate-400 dark:bg-slate-500'
    : isOut
      ? 'bg-rose-500 dark:bg-rose-400'
      : isLow
        ? 'bg-[#F5C242]'
        : 'bg-emerald-500 dark:bg-emerald-400';

  const statusTextClass = !isActive
    ? 'text-slate-500 dark:text-slate-400'
    : isOut
      ? 'text-rose-600 dark:text-rose-400'
      : isLow
        ? 'text-[#B8890D] dark:text-[#F5C242]'
        : 'text-emerald-600 dark:text-emerald-400';

  const statusLabel = !isActive
    ? 'Nonaktif'
    : isOut
      ? 'Habis'
      : isLow
        ? 'Menipis'
        : 'Tersedia';

  const barFillClass = !isActive
    ? 'bg-slate-400/70 dark:bg-slate-500/70'
    : isOut
      ? 'bg-rose-500 dark:bg-rose-400'
      : isLow
        ? 'bg-[#F5C242]'
        : 'bg-emerald-500 dark:bg-emerald-400';

  const handleOpenCustom = () => {
    setConfirmingZero(false);
    setCustomStock(String(Math.round(stock)));
    setEditingStock(true);
  };

  const handleCloseCustom = () => {
    setEditingStock(false);
    setCustomStock('');
  };

  const handleSubmitCustom = async (e: FormEvent) => {
    e.preventDefault();
    const raw = customStock.trim();
    if (!raw) return;
    const parsed = Number(raw);
    if (!Number.isFinite(parsed) || parsed < 0) return;

    const target = Math.round(parsed);
    if (target === Math.round(stock)) {
      handleCloseCustom();
      return;
    }
    const ok = await onUpdateStock(fuel, target, 'custom');
    if (ok) handleCloseCustom();
  };

  const handleZeroClick = async () => {
    if (stock <= 0) return;
    if (!confirmingZero) {
      setConfirmingZero(true);
      if (zeroTimerRef.current) clearTimeout(zeroTimerRef.current);
      zeroTimerRef.current = setTimeout(() => setConfirmingZero(false), 3500);
      return;
    }
    if (zeroTimerRef.current) clearTimeout(zeroTimerRef.current);
    setConfirmingZero(false);
    await onUpdateStock(fuel, 0, 'zero');
  };

  return (
    <motion.article
      layout="position"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, delay: Math.min(index * 0.04, 0.16), ease: EASE_OUT }}
      className={`flex h-full flex-col rounded-2xl border border-black/[0.06] bg-white p-4 transition-all duration-200 hover:-translate-y-0.5 hover:border-black/[0.12] dark:border-white/[0.08] dark:bg-[#141B22] dark:hover:border-white/[0.16] ${
        isActive ? '' : 'opacity-75'
      }`}
    >
      {/* Top Row: Octane Badge + Status */}
      <div className="flex items-center justify-between gap-2">
        <span
          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10px] font-bold tracking-wide ${badge.className}`}
        >
          <Fuel className="size-2.5" aria-hidden="true" />
          <span>{badge.label}</span>
        </span>

        <span className={`inline-flex items-center gap-1.5 text-[11px] font-semibold ${statusTextClass}`}>
          <span className={`size-1.5 rounded-full ${statusDotClass}`} aria-hidden="true" />
          <span>{statusLabel}</span>
        </span>
      </div>

      {/* Identity + Price (Inline for compact height) */}
      <div className="mt-3 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="truncate font-display text-base font-bold tracking-tight text-[#141A21] dark:text-white">
            {name}
          </h2>
          {fuel.description ? (
            <p className="mt-0.5 line-clamp-1 text-xs text-slate-500 dark:text-slate-400">
              {fuel.description}
            </p>
          ) : (
            <p className="mt-0.5 text-xs text-slate-400 dark:text-slate-500">
              Satuan {unit}
            </p>
          )}
        </div>

        <div className="shrink-0 text-right">
          <p className="font-mono text-lg font-bold leading-tight tabular-nums text-[#B8890D] dark:text-[#F5C242]">
            {formatRupiah(price)}
          </p>
          <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
            per {unit}
          </p>
        </div>
      </div>

      {/* Slim Fuel Gauge */}
      <div className="mt-3.5 space-y-1.5">
        <div className="flex items-baseline justify-between gap-2 text-xs">
          <span className="text-slate-500 dark:text-slate-400">Stok tersedia</span>
          <motion.span
            key={`${fuel.id}-${stock}`}
            initial={{ opacity: 0.4, y: 2 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2, ease: EASE_OUT }}
            className="font-mono font-bold tabular-nums text-[#141A21] dark:text-white"
          >
            {stock}{' '}
            <span className="font-sans text-[11px] font-normal text-slate-500 dark:text-slate-400">
              {unit}
            </span>
          </motion.span>
        </div>

        <div
          className="h-1.5 w-full overflow-hidden rounded-full bg-black/[0.06] dark:bg-white/[0.08]"
          role="progressbar"
          aria-label={`Stok ${name}`}
          aria-valuemin={0}
          aria-valuemax={maxGauge}
          aria-valuenow={stock}
        >
          <motion.div
            initial={{ scaleX: 0 }}
            animate={{ scaleX: fillRatio }}
            transition={{ duration: 0.45, ease: EASE_OUT }}
            className={`h-full w-full origin-left rounded-full ${barFillClass}`}
          />
        </div>
      </div>

      {/* Restock Controls (single compact row) */}
      <div className="mt-3.5 min-h-[30px]">
        <AnimatePresence mode="wait" initial={false}>
          {editingStock ? (
            <motion.form
              key="custom-form"
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16, ease: EASE_OUT }}
              onSubmit={handleSubmitCustom}
              className="flex items-center gap-1.5"
            >
              <label htmlFor={customInputId} className="sr-only">
                Atur stok {name} dalam {unit}
              </label>
              <input
                ref={customInputRef}
                id={customInputId}
                type="number"
                min={0}
                step={1}
                inputMode="numeric"
                value={customStock}
                onChange={(e) => setCustomStock(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') handleCloseCustom();
                }}
                placeholder={`Stok (${unit})`}
                disabled={isCardBusy}
                className="h-7 min-w-0 flex-1 rounded-full border border-[#F5C242]/60 bg-[#F7F8FA] px-3 font-mono text-xs font-semibold tabular-nums text-[#141A21] outline-none focus:ring-2 focus:ring-[#F5C242]/25 dark:border-[#F5C242]/50 dark:bg-[#171F28] dark:text-white"
              />
              <motion.button
                type="submit"
                whileTap={{ scale: 0.95 }}
                disabled={isCardBusy || customStock.trim() === ''}
                aria-label={`Simpan stok ${name}`}
                className="inline-flex h-7 shrink-0 cursor-pointer items-center gap-1 rounded-full bg-[#F5C242] px-3 text-[11px] font-bold text-[#141A21] transition-colors hover:bg-[#E8B32E] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isStockBusy && busy?.key === 'custom' ? (
                  <Loader2 className="size-3 animate-spin" />
                ) : (
                  <Check className="size-3" />
                )}
                <span>Set</span>
              </motion.button>
              <button
                type="button"
                disabled={isCardBusy}
                onClick={handleCloseCustom}
                aria-label="Batal ubah stok manual"
                className="grid size-7 shrink-0 cursor-pointer place-items-center rounded-full border border-black/[0.08] text-slate-500 transition-colors hover:bg-[#F7F8FA] hover:text-[#141A21] dark:border-white/[0.08] dark:text-slate-400 dark:hover:bg-[#1E2732] dark:hover:text-white"
              >
                <X className="size-3.5" />
              </button>
            </motion.form>
          ) : (
            <motion.div
              key="quick-chips"
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16, ease: EASE_OUT }}
              className="flex flex-wrap items-center gap-1.5"
            >
              {QUICK_RESTOCK_OPTIONS.map((ltr) => {
                const key = `add-${ltr}`;
                const spinning = isStockBusy && busy?.key === key;
                return (
                  <motion.button
                    key={ltr}
                    type="button"
                    whileTap={{ scale: 0.94 }}
                    disabled={isCardBusy}
                    onClick={() => onUpdateStock(fuel, stock + ltr, key)}
                    aria-label={`Tambah ${ltr} ${unit} ke ${name}`}
                    className="inline-flex h-7 min-w-[46px] cursor-pointer items-center justify-center rounded-full border border-black/[0.08] bg-[#F7F8FA] px-2.5 font-mono text-[11px] font-semibold tabular-nums text-[#141A21] transition-colors hover:border-[#F5C242] hover:bg-[#F5C242]/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C242]/60 disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/[0.08] dark:bg-[#171F28] dark:text-slate-200 dark:hover:border-[#F5C242] dark:hover:bg-[#F5C242]/15 dark:hover:text-white"
                  >
                    {spinning ? <Loader2 className="size-3 animate-spin" /> : `+${ltr}L`}
                  </motion.button>
                );
              })}

              <motion.button
                type="button"
                whileTap={{ scale: 0.94 }}
                disabled={isCardBusy}
                onClick={handleOpenCustom}
                title="Set jumlah stok manual"
                aria-label={`Atur stok manual ${name}`}
                className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-full border border-black/[0.08] bg-white px-2.5 text-[11px] font-semibold text-slate-600 transition-colors hover:text-[#141A21] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C242]/60 disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/[0.08] dark:bg-[#1E2732] dark:text-slate-300 dark:hover:text-white"
              >
                <SlidersHorizontal className="size-3" />
                <span>Atur</span>
              </motion.button>

              {stock > 0 && (
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.94 }}
                  disabled={isCardBusy}
                  onClick={handleZeroClick}
                  title={confirmingZero ? 'Klik sekali lagi untuk mengosongkan stok' : 'Set stok menjadi 0'}
                  aria-label={confirmingZero ? `Konfirmasi kosongkan stok ${name}` : `Set stok ${name} habis`}
                  className={`ml-auto inline-flex h-7 cursor-pointer items-center justify-center rounded-full border px-2.5 font-mono text-[11px] font-semibold tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/40 disabled:cursor-not-allowed disabled:opacity-50 ${
                    confirmingZero
                      ? 'border-rose-600 bg-rose-600 text-white'
                      : 'border-rose-500/20 bg-rose-500/[0.07] text-rose-600 hover:bg-rose-500/15 dark:border-rose-400/25 dark:bg-rose-500/10 dark:text-rose-400 dark:hover:bg-rose-500/20'
                  }`}
                >
                  {isStockBusy && busy?.key === 'zero' ? (
                    <Loader2 className="size-3 animate-spin" />
                  ) : confirmingZero ? (
                    'Yakin 0L?'
                  ) : (
                    '0L'
                  )}
                </motion.button>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Footer Actions */}
      <div className="mt-auto flex items-center justify-between gap-2 border-t border-black/[0.06] pt-3 mt-3.5 dark:border-white/[0.08]">
        <motion.button
          type="button"
          whileTap={{ scale: 0.96 }}
          disabled={isCardBusy}
          onClick={() => onEdit(fuel)}
          className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border border-black/[0.08] bg-white px-3.5 text-xs font-semibold text-[#141A21] transition-colors hover:bg-[#F7F8FA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C242]/60 disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/[0.08] dark:bg-[#1E2732] dark:text-white dark:hover:bg-[#263140]"
        >
          <Pencil className="size-3" />
          <span>Edit</span>
        </motion.button>

        <div className="flex items-center gap-1.5">
          <motion.button
            type="button"
            whileTap={{ scale: 0.94 }}
            disabled={isCardBusy}
            onClick={() => onToggleActive(fuel)}
            title={isActive ? 'Nonaktifkan layanan BBM' : 'Aktifkan layanan BBM'}
            aria-label={isActive ? `Nonaktifkan ${name}` : `Aktifkan ${name}`}
            className={`grid size-8 cursor-pointer place-items-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C242]/60 disabled:cursor-not-allowed disabled:opacity-50 ${
              isActive
                ? 'border-black/[0.08] bg-[#F7F8FA] text-slate-600 hover:bg-[#ECEFF3] hover:text-[#141A21] dark:border-white/[0.08] dark:bg-[#171F28] dark:text-slate-300 dark:hover:bg-[#1E2732] dark:hover:text-white'
                : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/20 dark:border-emerald-400/30 dark:bg-emerald-500/15 dark:text-emerald-300'
            }`}
          >
            {isToggling ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : isActive ? (
              <EyeOff className="size-3.5" />
            ) : (
              <Eye className="size-3.5" />
            )}
          </motion.button>

          <motion.button
            type="button"
            whileTap={{ scale: 0.94 }}
            disabled={isCardBusy}
            onClick={() => onRequestDelete(fuel)}
            title="Hapus jenis BBM"
            aria-label={`Hapus ${name}`}
            className="grid size-8 cursor-pointer place-items-center rounded-full border border-rose-500/20 bg-rose-500/[0.07] text-rose-600 transition-colors hover:bg-rose-500/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/40 disabled:cursor-not-allowed disabled:opacity-50 dark:border-rose-400/20 dark:bg-rose-500/10 dark:text-rose-400 dark:hover:bg-rose-500/20"
          >
            {isDeleting ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <Trash2 className="size-3.5" />
            )}
          </motion.button>
        </div>
      </div>
    </motion.article>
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
              Data jenis BBM ini akan dihapus dari halaman{' '}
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

  const [editing, setEditing] = useState<Product | null>(null);
  const [creating, setCreating] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);
  const [busy, setBusy] = useState<BusyState>(null);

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

  const fetchFuels = useCallback(async (isRefresh: boolean) => {
    const reqId = ++requestIdRef.current;
    if (isRefresh) setRefreshing(true);
    setError(null);

    try {
      const all = await apiFetch<Product[]>('/api/admin/products');
      if (!mountedRef.current || reqId !== requestIdRef.current) return;
      const list = Array.isArray(all) ? all.filter(isBbmProduct) : [];
      setFuels(list);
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

  const stats = useMemo(() => {
    const list = fuels ?? [];
    let totalLiters = 0;
    let outCount = 0;
    let highestStock = 0;

    for (const f of list) {
      const s = Math.max(0, toSafeNumber(f.stock));
      if (f.is_active) totalLiters += s;
      if (f.is_active && s <= 0) outCount += 1;
      if (s > highestStock) highestStock = s;
    }

    const maxGauge = Math.max(GAUGE_MIN_REFERENCE, Math.ceil(highestStock / 10) * 10);
    return { count: list.length, totalLiters, outCount, maxGauge };
  }, [fuels]);

  const upsert = useCallback((p: Product) => {
    setFuels((prev) => {
      const list = prev ?? [];
      return list.some((x) => x.id === p.id)
        ? list.map((x) => (x.id === p.id ? p : x))
        : [p, ...list];
    });
    setEditing(null);
    setCreating(false);
  }, []);

  const updateStock = useCallback(
    async (p: Product, nextStockRaw: number, busyKey: string): Promise<boolean> => {
      const nextStock = Math.max(0, Math.round(nextStockRaw));
      setBusy({ id: p.id, action: 'stock', key: busyKey });
      try {
        const updated = await apiFetch<Product>(`/api/admin/products/${p.id}`, {
          method: 'PUT',
          body: JSON.stringify({ stock: nextStock }),
        });
        if (!mountedRef.current) return false;
        upsert(updated);
        toastRef.current.success(
          `Stok ${getSafeName(p)} diperbarui ke ${nextStock} ${getSafeUnit(p)}`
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
    [upsert]
  );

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
          updated.is_active ? 'Layanan BBM diaktifkan' : 'Layanan BBM dinonaktifkan'
        );
      } catch (e) {
        if (!mountedRef.current) return;
        toastRef.current.error(errorMessage(e));
      } finally {
        if (mountedRef.current) setBusy(null);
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
      setFuels((prev) => prev?.filter((x) => x.id !== target.id) ?? prev);
      setDeleteTarget(null);
      toastRef.current.success('Data BBM dihapus');
    } catch (e) {
      if (!mountedRef.current) return;
      toastRef.current.error(errorMessage(e));
    } finally {
      if (mountedRef.current) setBusy(null);
    }
  }, [deleteTarget]);

  const handleCloseDelete = useCallback(() => setDeleteTarget(null), []);

  if (loading && fuels === null) {
    return <BbmSkeleton />;
  }

  const list = fuels ?? [];
  const gridColsClass =
    list.length >= 3
      ? 'grid-cols-1 md:grid-cols-2 xl:grid-cols-3'
      : 'grid-cols-1 md:grid-cols-2';

  return (
    <MotionConfig reducedMotion="user">
      <div className="container-page space-y-5 py-6 pb-24 sm:py-7 lg:pb-10">
        {/* Compact Header + Inline Stats */}
        <motion.header
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.32, ease: EASE_OUT }}
          className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between"
        >
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2">
              <span className="size-1.5 rounded-full bg-[#F5C242]" aria-hidden="true" />
              <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#B8890D] dark:text-[#F5C242]">
                BBM Eceran
              </span>
            </div>

            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <h1 className="font-display text-2xl font-bold tracking-tight text-[#141A21] dark:text-white">
                Manajemen BBM
              </h1>

              {fuels !== null && stats.count > 0 && (
                <div className="inline-flex items-center gap-2 font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                  <span>{stats.count} jenis</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-semibold text-[#141A21] dark:text-slate-200">
                    {stats.totalLiters} L aktif
                  </span>
                  {stats.outCount > 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-semibold text-rose-600 dark:text-rose-400">
                        {stats.outCount} habis
                      </span>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <motion.button
              type="button"
              whileTap={{ scale: 0.95 }}
              disabled={refreshing}
              onClick={() => fetchFuels(true)}
              title="Muat ulang data BBM"
              aria-label="Muat ulang data BBM"
              className="grid size-9 cursor-pointer place-items-center rounded-full border border-black/[0.08] bg-white text-slate-600 transition-colors hover:bg-[#F7F8FA] hover:text-[#141A21] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C242]/60 disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/[0.08] dark:bg-[#141B22] dark:text-slate-300 dark:hover:bg-[#1E2732] dark:hover:text-white"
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

        {/* Main Content */}
        <AnimatePresence mode="wait">
          {fuels === null && error ? (
            <motion.div
              key="error-empty"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.2, ease: EASE_OUT }}
              className="flex flex-col items-center justify-center rounded-3xl border border-black/[0.06] bg-white px-6 py-12 text-center dark:border-white/[0.08] dark:bg-[#141B22]"
            >
              <AlertCircle className="size-8 text-rose-500 dark:text-rose-400" />
              <p className="mt-3 font-display text-sm font-bold text-[#141A21] dark:text-white">
                Data BBM belum bisa dimuat
              </p>
              <motion.button
                type="button"
                whileTap={{ scale: 0.97 }}
                onClick={() => fetchFuels(true)}
                className="mt-4 inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full bg-[#F5C242] px-4 text-xs font-bold text-[#141A21] hover:bg-[#E8B32E]"
              >
                <RefreshCw className="size-3.5" />
                <span>Coba lagi</span>
              </motion.button>
            </motion.div>
          ) : list.length === 0 ? (
            <motion.div
              key="empty"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.2, ease: EASE_OUT }}
              className="flex flex-col items-center justify-center rounded-3xl border border-black/[0.06] bg-white px-6 py-12 text-center dark:border-white/[0.08] dark:bg-[#141B22]"
            >
              <span className="grid size-11 place-items-center rounded-2xl bg-[#F5C242]/15 text-[#B8890D] dark:text-[#F5C242]">
                <Fuel className="size-5" />
              </span>
              <p className="mt-3 font-display text-sm font-bold tracking-tight text-[#141A21] dark:text-white">
                Belum ada data BBM eceran
              </p>
              <p className="mt-1 max-w-sm text-xs text-slate-500 dark:text-slate-400">
                Tambahkan Pertalite atau Pertamax dengan satuan Liter untuk mulai tampil di{' '}
                <span className="font-mono text-[#141A21] dark:text-slate-200">/bbm-eceran</span>.
              </p>
              <motion.button
                type="button"
                whileTap={{ scale: 0.97 }}
                onClick={() => setCreating(true)}
                className="mt-4 inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full bg-[#F5C242] px-4 text-xs font-bold text-[#141A21] hover:bg-[#E8B32E]"
              >
                <Plus className="size-3.5" />
                <span>Tambah BBM</span>
              </motion.button>
            </motion.div>
          ) : (
            <motion.div
              key="fuel-grid"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2, ease: EASE_OUT }}
              className={`grid gap-3.5 ${gridColsClass}`}
            >
              {list.map((fuel, idx) => (
                <FuelCard
                  key={fuel.id}
                  fuel={fuel}
                  maxGauge={stats.maxGauge}
                  index={idx}
                  busy={busy}
                  onUpdateStock={updateStock}
                  onEdit={setEditing}
                  onToggleActive={toggleActive}
                  onRequestDelete={setDeleteTarget}
                />
              ))}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Quiet 1-line footnote */}
        <p className="flex items-center gap-1.5 px-1 text-[11px] text-slate-500 dark:text-slate-400">
          <Info className="size-3 shrink-0 text-[#B8890D] dark:text-[#F5C242]" aria-hidden="true" />
          <span>
            Kategori <strong className="font-semibold text-[#141A21] dark:text-slate-200">BBM Eceran</strong>{' '}
            dengan satuan <strong className="font-semibold text-[#141A21] dark:text-slate-200">Liter</strong>{' '}
            otomatis tampil di <span className="font-mono">/bbm-eceran</span> dan tidak tercampur di katalog barang.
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