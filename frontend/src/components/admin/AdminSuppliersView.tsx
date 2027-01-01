'use client';

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ComponentType,
  type FormEvent,
} from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Banknote,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Copy,
  ExternalLink,
  EyeOff,
  Loader2,
  MapPin,
  MessageCircle,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  StickyNote,
  Trash2,
  Trophy,
  Truck,
  User,
  X,
} from 'lucide-react';
import { ExportReportModal } from './ExportReportModal';
import { useToast } from '@/components/providers/ToastProvider';
import { apiFetch, errorMessage } from '@/lib/api';
import { formatRupiah } from '@/lib/format';

export interface Supplier {
  id: string;
  name: string;
  contact_person: string | null;
  phone: string | null;
  category: string;
  address: string | null;
  notes: string | null;
  is_active: boolean;
  purchase_count?: number;
  total_purchased?: number;
}

type StatusFilter = 'all' | 'active' | 'inactive';
type SortOption =
  | 'name_asc'
  | 'name_desc'
  | 'total_desc'
  | 'count_desc'
  | 'category_asc'
  | 'active_first';
type DensityMode = 'compact' | 'comfortable';
type BusyState = { id: string; action: 'toggle' | 'delete' } | null;
type DeleteTarget =
  | { mode: 'single'; supplier: Supplier }
  | { mode: 'bulk'; suppliers: Supplier[] }
  | null;

const DEFAULT_CATEGORIES = [
  'Sembako',
  'Makanan & Snack',
  'Minuman',
  'Kebutuhan Harian',
  'BBM Eceran',
  'Lainnya',
];

const EASE_OUT = [0.22, 1, 0.36, 1] as const;
const PILL_SPRING = { type: 'spring', stiffness: 460, damping: 36 } as const;
const PAGE_SIZE_OPTIONS = [15, 30, 60] as const;
const DENSITY_STORAGE_KEY = 'reefite-admin-suppliers-density';

const STATUS_OPTIONS: ReadonlyArray<{ value: StatusFilter; label: string }> = [
  { value: 'all', label: 'Semua Status' },
  { value: 'active', label: 'Aktif' },
  { value: 'inactive', label: 'Nonaktif' },
];

const SORT_OPTIONS: ReadonlyArray<{ value: SortOption; label: string }> = [
  { value: 'name_asc', label: 'Nama (A–Z)' },
  { value: 'name_desc', label: 'Nama (Z–A)' },
  { value: 'total_desc', label: 'Kulakan Tertinggi' },
  { value: 'count_desc', label: 'Paling Sering Kulakan' },
  { value: 'category_asc', label: 'Kategori (A–Z)' },
  { value: 'active_first', label: 'Aktif Duluan' },
];

const FIELD_LABEL_CLASS =
  'mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-300';
const FIELD_INPUT_CLASS =
  'h-9 w-full rounded-xl border border-black/[0.08] bg-[#F7F8FA] px-3 text-xs text-[#141A21] outline-none transition-colors placeholder:text-slate-400 focus:border-[#F5C242] focus:bg-white focus:ring-2 focus:ring-[#F5C242]/20 disabled:opacity-60 dark:border-white/[0.08] dark:bg-[#171F28] dark:text-white dark:placeholder:text-slate-500 dark:focus:border-[#F5C242] dark:focus:bg-[#0F1419]';

function toSafeNumber(value: unknown): number {
  const num = Number(value);
  return Number.isFinite(num) ? num : 0;
}

function getSupplierName(supplier: Supplier): string {
  return typeof supplier.name === 'string' && supplier.name.trim()
    ? supplier.name.trim()
    : 'Supplier Tanpa Nama';
}

function getSupplierCategory(supplier: Supplier): string {
  return typeof supplier.category === 'string' && supplier.category.trim()
    ? supplier.category.trim()
    : 'Lainnya';
}

function isValidPhone(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return true;
  if (!/^[0-9+\-\s()]{6,25}$/.test(trimmed)) return false;
  const digits = trimmed.replace(/\D/g, '');
  return digits.length >= 6 && digits.length <= 16;
}

function normalizeWaDigits(phone: string | null | undefined): string | null {
  if (!phone) return null;
  let digits = phone.replace(/\D/g, '');
  if (!digits) return null;
  if (digits.startsWith('0')) {
    digits = `62${digits.slice(1)}`;
  } else if (digits.startsWith('8')) {
    digits = `62${digits}`;
  }
  if (digits.length < 9 || digits.length > 16) return null;
  return digits;
}

function buildWaUrl(phone: string | null | undefined, supplierName?: string): string | null {
  const digits = normalizeWaDigits(phone);
  if (!digits) return null;
  const greeting = supplierName
    ? `Halo ${supplierName}, saya dari Reefite ingin menanyakan ketersediaan dan pemesanan barang.`
    : 'Halo, saya dari Reefite ingin menanyakan ketersediaan dan pemesanan barang.';
  return `https://wa.me/${digits}?text=${encodeURIComponent(greeting)}`;
}

function buildMapsUrl(address: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address.trim())}`;
}

function formatTimeOnly(ts: number | null): string {
  if (!ts) return '';
  try {
    return new Intl.DateTimeFormat('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(ts));
  } catch {
    return '';
  }
}

async function copyTextSafe(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fallback di bawah untuk konteks non-HTTPS / LAN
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

function SuppliersSkeleton() {
  return (
    <div
      className="container-page space-y-4 py-5 pb-28 sm:py-6 lg:pb-10"
      aria-busy="true"
      aria-label="Memuat data supplier"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <div className="h-3 w-32 animate-pulse rounded-full bg-slate-200 dark:bg-[#1E2732]" />
          <div className="h-7 w-52 animate-pulse rounded-lg bg-slate-200 dark:bg-[#1E2732]" />
        </div>
        <div className="flex items-center gap-2">
          <div className="h-9 w-24 animate-pulse rounded-full bg-slate-200 dark:bg-[#1E2732]" />
          <div className="size-9 animate-pulse rounded-full bg-slate-200 dark:bg-[#1E2732]" />
          <div className="h-9 w-36 animate-pulse rounded-full bg-slate-200 dark:bg-[#1E2732]" />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
        {[0, 1, 2, 3].map((idx) => (
          <div
            key={idx}
            className="flex items-center justify-between rounded-2xl border border-black/[0.06] bg-white px-3.5 py-3 dark:border-white/[0.08] dark:bg-[#141B22]"
          >
            <div className="space-y-1.5">
              <div className="h-2.5 w-16 animate-pulse rounded bg-slate-200 dark:bg-[#1E2732]" />
              <div className="h-6 w-14 animate-pulse rounded bg-slate-200 dark:bg-[#1E2732]" />
            </div>
            <div className="size-8 animate-pulse rounded-xl bg-slate-200 dark:bg-[#1E2732]" />
          </div>
        ))}
      </div>

      <div className="h-24 animate-pulse rounded-2xl border border-black/[0.06] bg-white dark:border-white/[0.08] dark:bg-[#141B22]" />

      <div className="overflow-hidden rounded-3xl border border-black/[0.06] bg-white dark:border-white/[0.08] dark:bg-[#141B22]">
        <div className="h-10 border-b border-black/[0.06] bg-[#F7F8FA] dark:border-white/[0.08] dark:bg-[#171F28]" />
        <div className="divide-y divide-black/[0.06] dark:divide-white/[0.08]">
          {Array.from({ length: 7 }, (_, idx) => (
            <div key={idx} className="flex items-center gap-3 px-4 py-3">
              <div className="size-4 animate-pulse rounded bg-slate-200 dark:bg-[#1E2732]" />
              <div className="flex-1 space-y-1.5">
                <div className="h-3.5 w-1/3 animate-pulse rounded bg-slate-200 dark:bg-[#1E2732]" />
                <div className="h-2.5 w-1/2 animate-pulse rounded bg-slate-200/70 dark:bg-[#171F28]" />
              </div>
              <div className="hidden h-5 w-24 animate-pulse rounded-full bg-slate-200 lg:block dark:bg-[#1E2732]" />
              <div className="h-5 w-24 animate-pulse rounded bg-slate-200/80 dark:bg-[#171F28]" />
              <div className="h-7 w-20 animate-pulse rounded-full bg-slate-200/80 dark:bg-[#171F28]" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

interface KpiCardProps {
  label: string;
  value: string;
  sublabel?: string;
  icon: ComponentType<{ className?: string }>;
  tone: 'accent' | 'success' | 'muted' | 'value';
  index: number;
  active?: boolean;
  onClick?: () => void;
}

const KPI_ICON_TONES: Record<KpiCardProps['tone'], string> = {
  accent: 'bg-[#F5C242]/15 text-[#B8890D] dark:bg-[#F5C242]/15 dark:text-[#F5C242]',
  success: 'bg-emerald-500/10 text-emerald-600 dark:bg-emerald-400/12 dark:text-emerald-300',
  muted: 'bg-slate-500/10 text-slate-600 dark:bg-slate-400/12 dark:text-slate-300',
  value: 'bg-[#F5C242]/15 text-[#B8890D] dark:bg-[#F5C242]/15 dark:text-[#F5C242]',
};

function KpiCard({
  label,
  value,
  sublabel,
  icon: Icon,
  tone,
  index,
  active = false,
  onClick,
}: KpiCardProps) {
  const isMoney = tone === 'value';
  return (
    <motion.button
      type="button"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      whileTap={{ scale: 0.98 }}
      transition={{ duration: 0.26, delay: 0.03 + index * 0.03, ease: EASE_OUT }}
      onClick={onClick}
      aria-pressed={onClick ? active : undefined}
      className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5 text-left transition-all duration-200 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C242]/60 sm:px-4 sm:py-3 ${
        active
          ? 'border-[#F5C242] bg-[#F5C242]/[0.06] ring-2 ring-[#F5C242]/20 dark:border-[#F5C242] dark:bg-[#F5C242]/[0.08]'
          : 'border-black/[0.06] bg-white dark:border-white/[0.08] dark:bg-[#141B22]'
      }`}
    >
      <div className="min-w-0">
        <p className="truncate text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400">
          {label}
        </p>
        <p
          title={value}
          className={`mt-0.5 truncate font-mono font-bold leading-tight tabular-nums ${
            isMoney ? 'text-base sm:text-lg lg:text-xl' : 'text-lg sm:text-xl'
          } ${
            tone === 'accent' || tone === 'value'
              ? 'text-[#B8890D] dark:text-[#F5C242]'
              : 'text-[#141A21] dark:text-white'
          }`}
        >
          {value}
        </p>
        {sublabel && (
          <p className="truncate font-mono text-[10px] tabular-nums text-slate-400 dark:text-slate-500">
            {sublabel}
          </p>
        )}
      </div>
      <span
        className={`grid size-8 shrink-0 place-items-center rounded-xl sm:size-9 ${KPI_ICON_TONES[tone]}`}
        aria-hidden="true"
      >
        <Icon className="size-4" />
      </span>
    </motion.button>
  );
}

function StatusBadge({ active }: { active: boolean }) {
  return active ? (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold leading-none text-emerald-700 dark:border-emerald-400/25 dark:bg-emerald-500/15 dark:text-emerald-300">
      <span className="size-1 rounded-full bg-emerald-500" aria-hidden="true" />
      <span>Aktif</span>
    </span>
  ) : (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-rose-500/25 bg-rose-500/10 px-2 py-0.5 text-[10px] font-bold leading-none text-rose-700 dark:border-rose-400/25 dark:bg-rose-500/15 dark:text-rose-300">
      <span className="size-1 rounded-full bg-rose-500" aria-hidden="true" />
      <span>Nonaktif</span>
    </span>
  );
}

function SortIcon({ active, direction }: { active: boolean; direction: 'asc' | 'desc' }) {
  if (!active) return <ArrowUpDown className="size-3 text-slate-400 dark:text-slate-500" />;
  return direction === 'asc' ? (
    <ArrowUp className="size-3 text-[#B8890D] dark:text-[#F5C242]" />
  ) : (
    <ArrowDown className="size-3 text-[#B8890D] dark:text-[#F5C242]" />
  );
}

interface SupplierRowProps {
  supplier: Supplier;
  index: number;
  selected: boolean;
  density: DensityMode;
  busy: BusyState;
  bulkBusy: boolean;
  copiedKey: string | null;
  onToggleSelect: (id: string) => void;
  onOpenDetail: (id: string) => void;
  onCopyPhone: (supplier: Supplier) => void;
  onEdit: (supplier: Supplier) => void;
  onToggleActive: (supplier: Supplier) => void;
  onRequestDelete: (supplier: Supplier) => void;
}

function SupplierTableRow({
  supplier,
  index,
  selected,
  density,
  busy,
  bulkBusy,
  copiedKey,
  onToggleSelect,
  onOpenDetail,
  onCopyPhone,
  onEdit,
  onToggleActive,
  onRequestDelete,
}: SupplierRowProps) {
  const name = getSupplierName(supplier);
  const category = getSupplierCategory(supplier);
  const count = toSafeNumber(supplier.purchase_count);
  const total = toSafeNumber(supplier.total_purchased);
  const waUrl = buildWaUrl(supplier.phone, name);
  const isRowBusy = bulkBusy || busy?.id === supplier.id;
  const isToggling = busy?.id === supplier.id && busy.action === 'toggle';
  const isDeleting = busy?.id === supplier.id && busy.action === 'delete';
  const phoneCopied = copiedKey === `${supplier.id}:phone`;
  const padY = density === 'compact' ? 'py-2' : 'py-3';
  const metaLine = supplier.address?.trim() || supplier.notes?.trim() || '';

  return (
    <motion.tr
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.16, delay: Math.min(index * 0.015, 0.12), ease: EASE_OUT }}
      onClick={() => onOpenDetail(supplier.id)}
      className={`group cursor-pointer transition-colors ${
        selected
          ? 'bg-[#F5C242]/[0.08] hover:bg-[#F5C242]/[0.12] dark:bg-[#F5C242]/[0.1] dark:hover:bg-[#F5C242]/[0.14]'
          : 'hover:bg-[#F7F8FA]/90 dark:hover:bg-[#171F28]/90'
      } ${!supplier.is_active && !selected ? 'opacity-65 hover:opacity-95' : ''}`}
    >
      {/* Checkbox */}
      <td
        onClick={(e) => e.stopPropagation()}
        className={`w-10 border-l-2 pl-4 pr-2 align-middle ${padY} ${
          supplier.is_active ? 'border-l-transparent' : 'border-l-rose-500/70'
        }`}
      >
        <input
          type="checkbox"
          checked={selected}
          onChange={() => onToggleSelect(supplier.id)}
          aria-label={`Pilih supplier ${name}`}
          className="size-3.5 cursor-pointer align-middle accent-[#F5C242]"
        />
      </td>

      {/* Supplier + Alamat/Catatan singkat */}
      <td className={`max-w-[290px] px-3 align-middle ${padY}`}>
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onOpenDetail(supplier.id);
              }}
              className="truncate text-left font-display text-xs font-bold tracking-tight text-[#141A21] transition-colors group-hover:text-[#B8890D] focus-visible:outline-none focus-visible:underline sm:text-[13px] dark:text-white dark:group-hover:text-[#F5C242]"
            >
              {name}
            </button>
            {!supplier.is_active && (
              <span className="inline-flex shrink-0 rounded-full bg-rose-500/12 px-1.5 py-0.5 text-[9px] font-bold leading-none text-rose-600 xl:hidden dark:bg-rose-500/15 dark:text-rose-300">
                Off
              </span>
            )}
          </div>
          <div className="mt-0.5 flex items-center gap-1.5">
            <span className="inline-flex shrink-0 items-center rounded-full border border-black/[0.06] bg-[#F7F8FA] px-1.5 py-0.5 text-[9.5px] font-medium leading-none text-slate-600 lg:hidden dark:border-white/[0.08] dark:bg-[#1E2732] dark:text-slate-300">
              {category}
            </span>
            {metaLine ? (
              <p
                title={metaLine}
                className="truncate text-[11px] text-slate-500 dark:text-slate-400"
              >
                {metaLine}
              </p>
            ) : (
              <p className="hidden text-[11px] italic text-slate-400 lg:block dark:text-slate-500">
                Tanpa alamat/catatan
              </p>
            )}
          </div>
        </div>
      </td>

      {/* Kategori (lg+) */}
      <td className={`hidden w-36 px-3 align-middle lg:table-cell ${padY}`}>
        <span className="inline-flex max-w-full items-center gap-1 rounded-full border border-black/[0.06] bg-[#F7F8FA] px-2 py-0.5 text-[10.5px] font-medium text-slate-600 dark:border-white/[0.08] dark:bg-[#1E2732] dark:text-slate-300">
          <Truck className="size-2.5 shrink-0 text-[#B8890D] dark:text-[#F5C242]" />
          <span className="truncate">{category}</span>
        </span>
      </td>

      {/* Kontak & WA */}
      <td className={`min-w-[180px] px-3 align-middle ${padY}`}>
        <div className="min-w-0 space-y-0.5">
          {supplier.contact_person ? (
            <p className="flex items-center gap-1 truncate text-[11px] font-medium text-[#141A21] dark:text-slate-200">
              <User className="size-2.5 shrink-0 text-slate-400 dark:text-slate-500" />
              <span className="truncate">{supplier.contact_person}</span>
            </p>
          ) : null}
          {supplier.phone ? (
            <div
              onClick={(e) => e.stopPropagation()}
              className="flex items-center gap-1"
            >
              <span className="font-mono text-[11px] tabular-nums text-slate-600 dark:text-slate-300">
                {supplier.phone}
              </span>
              <button
                type="button"
                onClick={() => onCopyPhone(supplier)}
                title="Salin nomor"
                aria-label={`Salin nomor ${name}`}
                className="grid size-5 shrink-0 cursor-pointer place-items-center rounded-md text-slate-400 transition-colors hover:bg-black/[0.06] hover:text-[#141A21] dark:text-slate-500 dark:hover:bg-white/[0.08] dark:hover:text-white"
              >
                {phoneCopied ? (
                  <Check className="size-2.5 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <Copy className="size-2.5" />
                )}
              </button>
              {waUrl && (
                <a
                  href={waUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={`Chat WhatsApp ${name}`}
                  aria-label={`Chat WhatsApp ${name}`}
                  className="grid size-5 shrink-0 place-items-center rounded-md bg-emerald-500/10 text-emerald-600 transition-colors hover:bg-emerald-500/20 dark:bg-emerald-500/15 dark:text-emerald-400"
                >
                  <MessageCircle className="size-2.5" />
                </a>
              )}
            </div>
          ) : !supplier.contact_person ? (
            <span className="text-[11px] text-slate-400 dark:text-slate-500">—</span>
          ) : null}
        </div>
      </td>

      {/* Total Kulakan */}
      <td className={`w-36 whitespace-nowrap px-3 text-right align-middle ${padY}`}>
        <div className="font-mono text-xs font-bold tabular-nums text-[#B8890D] dark:text-[#F5C242]">
          {formatRupiah(total)}
        </div>
        <div className="font-mono text-[10px] tabular-nums text-slate-400 dark:text-slate-500">
          {count} nota
        </div>
      </td>

      {/* Status (xl+) */}
      <td className={`hidden w-24 px-3 align-middle xl:table-cell ${padY}`}>
        <StatusBadge active={supplier.is_active} />
      </td>

      {/* Aksi */}
      <td
        onClick={(e) => e.stopPropagation()}
        className={`w-28 whitespace-nowrap pl-2 pr-4 text-right align-middle ${padY}`}
      >
        <div className="inline-flex items-center justify-end gap-1">
          <button
            type="button"
            disabled={isRowBusy}
            onClick={() => onEdit(supplier)}
            title="Edit supplier"
            aria-label={`Edit ${name}`}
            className="grid size-7 cursor-pointer place-items-center rounded-lg text-slate-500 transition-colors hover:bg-black/[0.06] hover:text-[#141A21] disabled:opacity-45 dark:text-slate-400 dark:hover:bg-white/[0.08] dark:hover:text-white"
          >
            <Pencil className="size-3.5" />
          </button>

          <button
            type="button"
            disabled={isRowBusy}
            onClick={() => onToggleActive(supplier)}
            title={supplier.is_active ? 'Nonaktifkan supplier' : 'Aktifkan supplier'}
            aria-label={supplier.is_active ? `Nonaktifkan ${name}` : `Aktifkan ${name}`}
            className={`grid size-7 cursor-pointer place-items-center rounded-lg transition-colors disabled:opacity-45 ${
              supplier.is_active
                ? 'text-slate-500 hover:bg-black/[0.06] hover:text-[#141A21] dark:text-slate-400 dark:hover:bg-white/[0.08] dark:hover:text-white'
                : 'bg-emerald-500/10 text-emerald-600 hover:bg-emerald-500/20 dark:bg-emerald-500/15 dark:text-emerald-400'
            }`}
          >
            {isToggling ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : supplier.is_active ? (
              <EyeOff className="size-3.5" />
            ) : (
              <CheckCircle2 className="size-3.5" />
            )}
          </button>

          <button
            type="button"
            disabled={isRowBusy}
            onClick={() => onRequestDelete(supplier)}
            title="Hapus supplier"
            aria-label={`Hapus ${name}`}
            className="grid size-7 cursor-pointer place-items-center rounded-lg text-rose-500 transition-colors hover:bg-rose-500/10 disabled:opacity-45 dark:text-rose-400"
          >
            {isDeleting ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <Trash2 className="size-3.5" />
            )}
          </button>
        </div>
      </td>
    </motion.tr>
  );
}

function SupplierMobileRow({
  supplier,
  index,
  selected,
  density,
  busy,
  bulkBusy,
  copiedKey,
  onToggleSelect,
  onOpenDetail,
  onCopyPhone,
  onEdit,
  onToggleActive,
  onRequestDelete,
}: SupplierRowProps) {
  const name = getSupplierName(supplier);
  const category = getSupplierCategory(supplier);
  const count = toSafeNumber(supplier.purchase_count);
  const total = toSafeNumber(supplier.total_purchased);
  const waUrl = buildWaUrl(supplier.phone, name);
  const isRowBusy = bulkBusy || busy?.id === supplier.id;
  const isToggling = busy?.id === supplier.id && busy.action === 'toggle';
  const isDeleting = busy?.id === supplier.id && busy.action === 'delete';
  const phoneCopied = copiedKey === `${supplier.id}:phone`;

  return (
    <motion.div
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.16, delay: Math.min(index * 0.015, 0.12), ease: EASE_OUT }}
      onClick={() => onOpenDetail(supplier.id)}
      className={`cursor-pointer border-l-2 px-3.5 transition-colors ${
        density === 'compact' ? 'py-2.5' : 'py-3.5'
      } ${supplier.is_active ? 'border-l-transparent' : 'border-l-rose-500/70'} ${
        selected
          ? 'bg-[#F5C242]/[0.08] dark:bg-[#F5C242]/[0.1]'
          : 'hover:bg-[#F7F8FA]/80 dark:hover:bg-[#171F28]/80'
      } ${!supplier.is_active && !selected ? 'opacity-70' : ''}`}
    >
      <div className="flex items-start gap-2.5">
        <div onClick={(e) => e.stopPropagation()} className="pt-0.5">
          <input
            type="checkbox"
            checked={selected}
            onChange={() => onToggleSelect(supplier.id)}
            aria-label={`Pilih supplier ${name}`}
            className="size-3.5 cursor-pointer accent-[#F5C242]"
          />
        </div>

        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-start justify-between gap-2">
            <span className="truncate font-display text-xs font-bold tracking-tight text-[#141A21] dark:text-white">
              {name}
            </span>
            <StatusBadge active={supplier.is_active} />
          </div>

          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10.5px] text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1 font-medium text-slate-600 dark:text-slate-300">
              <Truck className="size-2.5 text-[#B8890D] dark:text-[#F5C242]" />
              {category}
            </span>
            {supplier.contact_person && (
              <span className="inline-flex items-center gap-1">
                <User className="size-2.5" />
                {supplier.contact_person}
              </span>
            )}
          </div>

          {supplier.phone && (
            <div onClick={(e) => e.stopPropagation()} className="flex items-center gap-1.5">
              <Phone className="size-2.5 text-slate-400 dark:text-slate-500" />
              <span className="font-mono text-[11px] tabular-nums text-slate-600 dark:text-slate-300">
                {supplier.phone}
              </span>
              <button
                type="button"
                onClick={() => onCopyPhone(supplier)}
                aria-label={`Salin nomor ${name}`}
                className="grid size-5 place-items-center rounded text-slate-400 dark:text-slate-500"
              >
                {phoneCopied ? (
                  <Check className="size-3 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <Copy className="size-2.5" />
                )}
              </button>
              {waUrl && (
                <a
                  href={waUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`Chat WhatsApp ${name}`}
                  className="inline-flex items-center gap-1 rounded-full bg-emerald-500/12 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300"
                >
                  <MessageCircle className="size-2.5" />
                  <span>WA</span>
                </a>
              )}
            </div>
          )}

          <div
            onClick={(e) => e.stopPropagation()}
            className="flex items-center justify-between gap-2 pt-1"
          >
            <div className="min-w-0">
              <span className="font-mono text-xs font-bold tabular-nums text-[#B8890D] dark:text-[#F5C242]">
                {formatRupiah(total)}
              </span>
              <span className="ml-1.5 font-mono text-[10px] tabular-nums text-slate-400 dark:text-slate-500">
                ({count} nota)
              </span>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={isRowBusy}
                onClick={() => onEdit(supplier)}
                aria-label={`Edit ${name}`}
                className="grid size-7 place-items-center rounded-lg border border-black/[0.06] bg-white text-slate-600 disabled:opacity-45 dark:border-white/[0.08] dark:bg-[#1E2732] dark:text-slate-300"
              >
                <Pencil className="size-3" />
              </button>
              <button
                type="button"
                disabled={isRowBusy}
                onClick={() => onToggleActive(supplier)}
                aria-label={supplier.is_active ? `Nonaktifkan ${name}` : `Aktifkan ${name}`}
                className={`grid size-7 place-items-center rounded-lg border disabled:opacity-45 ${
                  supplier.is_active
                    ? 'border-black/[0.06] bg-white text-slate-600 dark:border-white/[0.08] dark:bg-[#1E2732] dark:text-slate-300'
                    : 'border-emerald-500/25 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                }`}
              >
                {isToggling ? (
                  <Loader2 className="size-3 animate-spin" />
                ) : supplier.is_active ? (
                  <EyeOff className="size-3" />
                ) : (
                  <CheckCircle2 className="size-3" />
                )}
              </button>
              <button
                type="button"
                disabled={isRowBusy}
                onClick={() => onRequestDelete(supplier)}
                aria-label={`Hapus ${name}`}
                className="grid size-7 place-items-center rounded-lg border border-rose-500/20 bg-rose-500/[0.07] text-rose-500 disabled:opacity-45 dark:border-rose-400/20 dark:text-rose-400"
              >
                {isDeleting ? (
                  <Loader2 className="size-3 animate-spin" />
                ) : (
                  <Trash2 className="size-3" />
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </motion.div>
  );
}

interface SupplierFormModalProps {
  initialSupplier: Supplier | null;
  categories: string[];
  defaultCategory: string;
  onClose: () => void;
  onSaved: (message: string) => void;
}

function SupplierFormModal({
  initialSupplier,
  categories,
  defaultCategory,
  onClose,
  onSaved,
}: SupplierFormModalProps) {
  const toast = useToast();
  const mountedRef = useRef(true);
  const isEditing = Boolean(initialSupplier);
  const hasExistingExtra = Boolean(
    initialSupplier?.address?.trim() || initialSupplier?.notes?.trim()
  );

  const [name, setName] = useState(initialSupplier?.name ?? '');
  const [category, setCategory] = useState(
    initialSupplier?.category?.trim() || defaultCategory
  );
  const [contactPerson, setContactPerson] = useState(initialSupplier?.contact_person ?? '');
  const [phone, setPhone] = useState(initialSupplier?.phone ?? '');
  const [address, setAddress] = useState(initialSupplier?.address ?? '');
  const [notes, setNotes] = useState(initialSupplier?.notes ?? '');
  const [isActive, setIsActive] = useState(initialSupplier ? initialSupplier.is_active : true);
  const [showExtra, setShowExtra] = useState(hasExistingExtra);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const modalTitleId = useId();
  const nameId = useId();
  const catId = useId();
  const contactId = useId();
  const phoneId = useId();
  const addressId = useId();
  const notesId = useId();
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
    };
  }, [saving, onClose]);

  const normalizedPhonePreview = normalizeWaDigits(phone);
  const extraFilled = Boolean(address.trim() || notes.trim());

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const cleanName = name.trim();
    const cleanPhone = phone.trim();

    if (cleanName.length < 2) {
      setFormError('Nama supplier minimal 2 karakter.');
      return;
    }
    if (cleanPhone && !isValidPhone(cleanPhone)) {
      setFormError('Format nomor telepon / WhatsApp tidak valid (6–16 digit angka).');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name: cleanName,
        contact_person: contactPerson.trim() || null,
        phone: cleanPhone || null,
        category: category.trim() || 'Sembako',
        address: address.trim() || null,
        notes: notes.trim() || null,
        is_active: isActive,
      };

      if (isEditing && initialSupplier) {
        await apiFetch(`/api/admin/suppliers/${initialSupplier.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        if (!mountedRef.current) return;
        onSaved('Data supplier diperbarui');
      } else {
        await apiFetch('/api/admin/suppliers', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        if (!mountedRef.current) return;
        onSaved('Supplier baru ditambahkan');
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F1419]/78 p-3 backdrop-blur-[2px] sm:p-4"
    >
      <motion.form
        initial={{ opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 8 }}
        transition={{ duration: 0.2, ease: EASE_OUT }}
        onClick={(e) => e.stopPropagation()}
        onSubmit={handleSubmit}
        noValidate
        className="flex max-h-[90dvh] w-full max-w-xl flex-col overflow-hidden rounded-3xl border border-black/[0.08] bg-white dark:border-white/[0.1] dark:bg-[#141B22]"
      >
        {/* Header Kompak */}
        <div className="flex items-center justify-between gap-2 border-b border-black/[0.06] px-4 py-3 sm:px-5 dark:border-white/[0.08]">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-[#F5C242]/20 text-[#B8890D] dark:bg-[#F5C242]/15 dark:text-[#F5C242]">
              <Truck className="size-4" />
            </span>
            <h2
              id={modalTitleId}
              className="truncate font-display text-sm font-bold tracking-tight text-[#141A21] sm:text-base dark:text-white"
            >
              {isEditing && initialSupplier
                ? `Edit: ${getSupplierName(initialSupplier)}`
                : 'Tambah Supplier Baru'}
            </h2>
          </div>

          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            aria-label="Tutup form supplier"
            className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-full border border-black/[0.08] text-slate-500 transition-colors hover:bg-[#F7F8FA] hover:text-[#141A21] disabled:opacity-50 dark:border-white/[0.08] dark:text-slate-400 dark:hover:bg-[#1E2732] dark:hover:text-white"
          >
            <X className="size-4" />
          </button>
        </div>

        {/* Body Minimalis & Terorganisir */}
        <div className="flex-1 space-y-3.5 overflow-y-auto px-4 py-4 sm:px-5">
          <AnimatePresence>
            {formError && (
              <motion.div
                key="supplier-form-error"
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

          {/* 4 Field Inti */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label htmlFor={nameId} className={FIELD_LABEL_CLASS}>
                Nama Supplier / Toko Grosir *
              </label>
              <input
                id={nameId}
                required
                disabled={saving}
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setFormError(null);
                }}
                placeholder="Contoh: Agen Sembako Sumber Rejeki"
                className={FIELD_INPUT_CLASS}
              />
            </div>

            <div>
              <label htmlFor={catId} className={FIELD_LABEL_CLASS}>
                Kategori Pasokan *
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
              <label htmlFor={contactId} className={FIELD_LABEL_CLASS}>
                Nama Kontak / Sales
              </label>
              <input
                id={contactId}
                disabled={saving}
                value={contactPerson}
                onChange={(e) => setContactPerson(e.target.value)}
                placeholder="Contoh: Pak Hendra"
                className={FIELD_INPUT_CLASS}
              />
            </div>

            <div className="sm:col-span-2">
              <div className="mb-1 flex items-center justify-between gap-2">
                <label
                  htmlFor={phoneId}
                  className="text-[11px] font-semibold text-slate-600 dark:text-slate-300"
                >
                  Nomor Telepon / WhatsApp
                </label>
                {normalizedPhonePreview && isValidPhone(phone) && (
                  <span className="font-mono text-[10px] font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                    WA: +{normalizedPhonePreview}
                  </span>
                )}
              </div>
              <input
                id={phoneId}
                type="tel"
                inputMode="tel"
                disabled={saving}
                value={phone}
                onChange={(e) => {
                  setPhone(e.target.value);
                  setFormError(null);
                }}
                placeholder="0812xxxxxxxx"
                className={`${FIELD_INPUT_CLASS} font-mono tabular-nums`}
              />
            </div>
          </div>

          {/* Bagian Opsional Lipat: Alamat & Catatan */}
          <div className="overflow-hidden rounded-2xl border border-black/[0.06] bg-[#F7F8FA]/70 dark:border-white/[0.08] dark:bg-[#0F1419]/60">
            <button
              type="button"
              disabled={saving}
              onClick={() => setShowExtra((v) => !v)}
              aria-expanded={showExtra}
              className="flex w-full cursor-pointer items-center justify-between gap-2 px-3.5 py-2.5 text-left text-xs font-semibold text-[#141A21] transition-colors hover:bg-black/[0.02] dark:text-slate-200 dark:hover:bg-white/[0.03]"
            >
              <span className="flex items-center gap-2">
                <span>Alamat &amp; Catatan (Opsional)</span>
                {extraFilled && (
                  <span className="rounded-full bg-[#F5C242]/20 px-1.5 py-0.5 text-[9.5px] font-bold leading-none text-[#8F6907] dark:text-[#F5C242]">
                    Terisi
                  </span>
                )}
              </span>
              <ChevronDown
                className={`size-4 text-slate-400 transition-transform duration-200 dark:text-slate-500 ${
                  showExtra ? 'rotate-180' : ''
                }`}
              />
            </button>

            <AnimatePresence initial={false}>
              {showExtra && (
                <motion.div
                  key="extra-fields"
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.16, ease: EASE_OUT }}
                  className="space-y-3 border-t border-black/[0.06] px-3.5 py-3 dark:border-white/[0.08]"
                >
                  <div>
                    <label htmlFor={addressId} className={FIELD_LABEL_CLASS}>
                      Alamat Agen / Gudang
                    </label>
                    <input
                      id={addressId}
                      disabled={saving}
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="Jl. Raya / Pasar grosir / patokan lokasi…"
                      className={FIELD_INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label htmlFor={notesId} className={FIELD_LABEL_CLASS}>
                      Catatan (Jadwal Kirim / Syarat Pembayaran)
                    </label>
                    <textarea
                      id={notesId}
                      rows={2}
                      disabled={saving}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Contoh: Kirim Selasa & Jumat, bayar tunai saat barang datang"
                      className="w-full resize-none rounded-xl border border-black/[0.08] bg-white px-3 py-2 text-xs text-[#141A21] outline-none transition-colors placeholder:text-slate-400 focus:border-[#F5C242] focus:ring-2 focus:ring-[#F5C242]/20 disabled:opacity-60 dark:border-white/[0.08] dark:bg-[#141B22] dark:text-white dark:placeholder:text-slate-500"
                    />
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Toggle Status Aktif */}
          <label
            htmlFor={activeId}
            className={`flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2.5 transition-colors ${
              isActive
                ? 'border-emerald-500/30 bg-emerald-500/[0.06] dark:border-emerald-400/25 dark:bg-emerald-500/10'
                : 'border-black/[0.07] bg-[#F7F8FA] dark:border-white/[0.08] dark:bg-[#171F28]'
            }`}
          >
            <input
              id={activeId}
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="size-3.5 shrink-0 cursor-pointer accent-[#F5C242]"
            />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#141A21] dark:text-white">
                Supplier aktif
              </p>
              <p className="truncate text-[10.5px] text-slate-500 dark:text-slate-400">
                Tampil di daftar pilihan saat mencatat kulakan baru
              </p>
            </div>
          </label>
        </div>

        {/* Footer Sticky */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-black/[0.06] bg-[#F7F8FA]/80 px-4 py-3 sm:px-5 dark:border-white/[0.08] dark:bg-[#0F1419]/80">
          <p className="min-w-0 truncate text-[11px] text-slate-500 dark:text-slate-400">
            <span className="font-semibold text-[#141A21] dark:text-slate-200">{category}</span>
            <span> · {isActive ? 'Aktif' : 'Nonaktif'}</span>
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
                    : 'Simpan Supplier'}
              </span>
            </motion.button>
          </div>
        </div>
      </motion.form>
    </motion.div>
  );
}

interface SupplierDetailModalProps {
  supplier: Supplier;
  currentIndex: number;
  totalCount: number;
  busy: boolean;
  copiedKey: string | null;
  keyboardEnabled: boolean;
  onClose: () => void;
  onPrev: () => void;
  onNext: () => void;
  onCopyPhone: (supplier: Supplier) => void;
  onCopyAddress: (supplier: Supplier) => void;
  onEdit: (supplier: Supplier) => void;
  onToggleActive: (supplier: Supplier) => void;
  onRequestDelete: (supplier: Supplier) => void;
}

function SupplierDetailModal({
  supplier,
  currentIndex,
  totalCount,
  busy,
  copiedKey,
  keyboardEnabled,
  onClose,
  onPrev,
  onNext,
  onCopyPhone,
  onCopyAddress,
  onEdit,
  onToggleActive,
  onRequestDelete,
}: SupplierDetailModalProps) {
  const titleId = useId();
  const name = getSupplierName(supplier);
  const category = getSupplierCategory(supplier);
  const count = toSafeNumber(supplier.purchase_count);
  const total = toSafeNumber(supplier.total_purchased);
  const waUrl = buildWaUrl(supplier.phone, name);
  const hasNav = currentIndex >= 0 && totalCount > 1;
  const phoneCopied = copiedKey === `${supplier.id}:phone`;
  const addressCopied = copiedKey === `${supplier.id}:address`;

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
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#0F1419]/75 p-3 backdrop-blur-[2px] sm:p-4"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 8 }}
        transition={{ duration: 0.2, ease: EASE_OUT }}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-3xl border border-black/[0.08] bg-white dark:border-white/[0.1] dark:bg-[#141B22]"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-black/[0.06] px-5 py-4 dark:border-white/[0.08]">
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 rounded-full border border-black/[0.06] bg-[#F7F8FA] px-2.5 py-0.5 text-[10.5px] font-semibold text-slate-600 dark:border-white/[0.08] dark:bg-[#1E2732] dark:text-slate-300">
                <Truck className="size-3 text-[#B8890D] dark:text-[#F5C242]" />
                {category}
              </span>
              <StatusBadge active={supplier.is_active} />
            </div>
            <h2
              id={titleId}
              className="font-display text-lg font-bold leading-snug tracking-tight text-[#141A21] wrap-break-word dark:text-white"
            >
              {name}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup detail supplier"
            className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-full border border-black/[0.08] text-slate-500 transition-colors hover:bg-[#F7F8FA] hover:text-[#141A21] dark:border-white/[0.08] dark:text-slate-400 dark:hover:bg-[#1E2732] dark:hover:text-white"
          >
            <X className="size-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-3.5 overflow-y-auto px-5 py-4">
          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-2xl border border-black/[0.06] bg-[#F7F8FA] p-3 dark:border-white/[0.08] dark:bg-[#171F28]">
              <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400">
                Total Kulakan
              </p>
              <p className="mt-0.5 font-mono text-base font-bold tabular-nums text-[#B8890D] dark:text-[#F5C242]">
                {formatRupiah(total)}
              </p>
            </div>
            <div className="rounded-2xl border border-black/[0.06] bg-[#F7F8FA] p-3 dark:border-white/[0.08] dark:bg-[#171F28]">
              <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400">
                Frekuensi
              </p>
              <p className="mt-0.5 font-mono text-base font-bold tabular-nums text-[#141A21] dark:text-white">
                {count} nota
              </p>
            </div>
          </div>

          <div className="space-y-2.5 rounded-2xl border border-black/[0.06] bg-[#F7F8FA]/70 p-3.5 text-xs dark:border-white/[0.08] dark:bg-[#171F28]/70">
            <div className="flex items-start gap-2.5">
              <User className="mt-0.5 size-3.5 shrink-0 text-slate-400 dark:text-slate-500" />
              <div className="min-w-0 flex-1">
                <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-slate-400 dark:text-slate-500">
                  Kontak / Sales
                </p>
                <p className="font-medium text-[#141A21] dark:text-slate-200">
                  {supplier.contact_person || 'Belum dicatat'}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-2.5 border-t border-black/[0.06] pt-2.5 dark:border-white/[0.08]">
              <Phone className="mt-0.5 size-3.5 shrink-0 text-slate-400 dark:text-slate-500" />
              <div className="min-w-0 flex-1">
                <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-slate-400 dark:text-slate-500">
                  Telepon / WhatsApp
                </p>
                {supplier.phone ? (
                  <div className="mt-0.5 flex flex-wrap items-center gap-2">
                    <span className="font-mono font-semibold tabular-nums text-[#141A21] dark:text-white">
                      {supplier.phone}
                    </span>
                    <button
                      type="button"
                      onClick={() => onCopyPhone(supplier)}
                      className="inline-flex h-6 cursor-pointer items-center gap-1 rounded-full border border-black/[0.08] bg-white px-2 text-[10.5px] font-semibold text-[#141A21] hover:border-[#F5C242] dark:border-white/[0.08] dark:bg-[#1E2732] dark:text-white"
                    >
                      {phoneCopied ? (
                        <Check className="size-3 text-emerald-600 dark:text-emerald-400" />
                      ) : (
                        <Copy className="size-2.5" />
                      )}
                      <span>{phoneCopied ? 'Disalin' : 'Salin'}</span>
                    </button>
                    {waUrl && (
                      <a
                        href={waUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex h-6 items-center gap-1 rounded-full bg-emerald-600 px-2.5 text-[10.5px] font-semibold text-white hover:bg-emerald-700"
                      >
                        <MessageCircle className="size-3" />
                        <span>Chat WA</span>
                      </a>
                    )}
                  </div>
                ) : (
                  <p className="italic text-slate-400 dark:text-slate-500">Belum dicatat</p>
                )}
              </div>
            </div>

            <div className="flex items-start gap-2.5 border-t border-black/[0.06] pt-2.5 dark:border-white/[0.08]">
              <MapPin className="mt-0.5 size-3.5 shrink-0 text-slate-400 dark:text-slate-500" />
              <div className="min-w-0 flex-1">
                <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-slate-400 dark:text-slate-500">
                  Alamat
                </p>
                {supplier.address ? (
                  <div className="space-y-1.5">
                    <p className="leading-relaxed text-[#141A21] wrap-break-word dark:text-slate-200">
                      {supplier.address}
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onCopyAddress(supplier)}
                        className="inline-flex h-6 cursor-pointer items-center gap-1 rounded-full border border-black/[0.08] bg-white px-2 text-[10.5px] font-semibold text-[#141A21] hover:border-[#F5C242] dark:border-white/[0.08] dark:bg-[#1E2732] dark:text-white"
                      >
                        {addressCopied ? (
                          <Check className="size-3 text-emerald-600 dark:text-emerald-400" />
                        ) : (
                          <Copy className="size-2.5" />
                        )}
                        <span>{addressCopied ? 'Disalin' : 'Salin Alamat'}</span>
                      </button>
                      <a
                        href={buildMapsUrl(supplier.address)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex h-6 items-center gap-1 rounded-full border border-black/[0.08] bg-white px-2 text-[10.5px] font-semibold text-[#141A21] hover:border-[#F5C242] dark:border-white/[0.08] dark:bg-[#1E2732] dark:text-white"
                      >
                        <ExternalLink className="size-2.5" />
                        <span>Buka Maps</span>
                      </a>
                    </div>
                  </div>
                ) : (
                  <p className="italic text-slate-400 dark:text-slate-500">Belum dicatat</p>
                )}
              </div>
            </div>

            <div className="flex items-start gap-2.5 border-t border-black/[0.06] pt-2.5 dark:border-white/[0.08]">
              <StickyNote className="mt-0.5 size-3.5 shrink-0 text-slate-400 dark:text-slate-500" />
              <div className="min-w-0 flex-1">
                <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-slate-400 dark:text-slate-500">
                  Catatan
                </p>
                <p
                  className={`leading-relaxed wrap-break-word ${
                    supplier.notes
                      ? 'text-[#141A21] dark:text-slate-200'
                      : 'italic text-slate-400 dark:text-slate-500'
                  }`}
                >
                  {supplier.notes || 'Tidak ada catatan jadwal kirim atau syarat pembayaran.'}
                </p>
              </div>
            </div>
          </div>

          {hasNav && (
            <div className="flex items-center justify-end gap-1.5">
              <button
                type="button"
                onClick={onPrev}
                aria-label="Supplier sebelumnya"
                className="grid size-7 cursor-pointer place-items-center rounded-full border border-black/[0.08] bg-white text-[#141A21] hover:border-[#F5C242] dark:border-white/[0.08] dark:bg-[#1E2732] dark:text-white"
              >
                <ChevronLeft className="size-3.5" />
              </button>
              <span className="min-w-12 text-center font-mono text-[11px] font-semibold tabular-nums text-slate-500 dark:text-slate-400">
                {currentIndex + 1}/{totalCount}
              </span>
              <button
                type="button"
                onClick={onNext}
                aria-label="Supplier berikutnya"
                className="grid size-7 cursor-pointer place-items-center rounded-full border border-black/[0.08] bg-white text-[#141A21] hover:border-[#F5C242] dark:border-white/[0.08] dark:bg-[#1E2732] dark:text-white"
              >
                <ChevronRight className="size-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-black/[0.06] bg-[#F7F8FA]/80 px-5 py-3 dark:border-white/[0.08] dark:bg-[#0F1419]/80">
          <button
            type="button"
            disabled={busy}
            onClick={() => onRequestDelete(supplier)}
            className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-full border border-rose-500/20 bg-rose-500/[0.07] px-3 text-xs font-semibold text-rose-600 hover:bg-rose-500/15 disabled:opacity-45 dark:border-rose-400/20 dark:text-rose-400"
          >
            <Trash2 className="size-3.5" />
            <span>Hapus</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => onToggleActive(supplier)}
              className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-full border border-black/[0.08] bg-white px-3 text-xs font-semibold text-[#141A21] hover:border-[#F5C242] disabled:opacity-45 dark:border-white/[0.08] dark:bg-[#1E2732] dark:text-white"
            >
              {supplier.is_active ? (
                <EyeOff className="size-3.5" />
              ) : (
                <CheckCircle2 className="size-3.5 text-emerald-600 dark:text-emerald-400" />
              )}
              <span>{supplier.is_active ? 'Nonaktifkan' : 'Aktifkan'}</span>
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => onEdit(supplier)}
              className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-full bg-[#F5C242] px-4 text-xs font-bold text-[#141A21] hover:bg-[#E8B32E] disabled:opacity-45"
            >
              <Pencil className="size-3.5" />
              <span>Edit Data</span>
            </button>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}

interface DeleteSupplierModalProps {
  target: Exclude<DeleteTarget, null>;
  deleting: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

function DeleteSupplierModal({
  target,
  deleting,
  onCancel,
  onConfirm,
}: DeleteSupplierModalProps) {
  const titleId = useId();
  const isBulk = target.mode === 'bulk';
  const totalNotas = isBulk
    ? target.suppliers.reduce((sum, s) => sum + toSafeNumber(s.purchase_count), 0)
    : toSafeNumber(target.supplier.purchase_count);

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
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F1419]/78 p-4 backdrop-blur-[2px]"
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
          <div className="min-w-0 space-y-1.5">
            <h2
              id={titleId}
              className="font-display text-base font-bold tracking-tight text-[#141A21] dark:text-white"
            >
              {isBulk
                ? `Hapus ${target.suppliers.length} supplier?`
                : 'Hapus permanen supplier?'}
            </h2>
            <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              {isBulk ? (
                <>
                  Sebanyak{' '}
                  <strong className="font-mono font-bold text-[#141A21] dark:text-slate-200">
                    {target.suppliers.length}
                  </strong>{' '}
                  supplier terpilih akan dihapus dari daftar.
                </>
              ) : (
                <>
                  Supplier{' '}
                  <strong className="font-semibold text-[#141A21] dark:text-slate-200">
                    &ldquo;{getSupplierName(target.supplier)}&rdquo;
                  </strong>{' '}
                  akan dihapus permanen dari daftar.
                </>
              )}
            </p>
            {totalNotas > 0 && (
              <p className="rounded-xl border border-amber-500/25 bg-amber-500/10 px-2.5 py-1.5 text-[11px] font-medium text-amber-800 dark:border-amber-400/25 dark:bg-amber-400/12 dark:text-amber-300">
                Tercatat memiliki{' '}
                <span className="font-mono font-bold tabular-nums">{totalNotas}</span> riwayat
                nota kulakan. Pertimbangkan untuk menonaktifkan saja bila masih ingin disimpan.
              </p>
            )}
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

export function AdminSuppliersView() {
  const toast = useToast();
  const toastRef = useRef(toast);
  const mountedRef = useRef(true);
  const requestIdRef = useRef(0);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const [items, setItems] = useState<Supplier[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdatedTs, setLastUpdatedTs] = useState<number | null>(null);

  // Filters, sorting, pagination & density
  const [query, setQuery] = useState('');
  const [catFilter, setCatFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [sortBy, setSortBy] = useState<SortOption>('name_asc');
  const [density, setDensity] = useState<DensityMode>('compact');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(PAGE_SIZE_OPTIONS[0]);

  // Selection & modals
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [formState, setFormState] = useState<{ open: boolean; supplier: Supplier | null }>({
    open: false,
    supplier: null,
  });
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget>(null);
  const [busy, setBusy] = useState<BusyState>(null);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const searchId = useId();
  const statusId = useId();
  const sortId = useId();
  const pageSizeId = useId();

  useEffect(() => {
    toastRef.current = toast;
  }, [toast]);

  useEffect(() => {
    mountedRef.current = true;
    try {
      const saved = window.localStorage.getItem(DENSITY_STORAGE_KEY);
      if (saved === 'compact' || saved === 'comfortable') {
        setDensity(saved);
      }
    } catch {
      // abaikan bila storage tidak tersedia
    }

    const onKeyShortcut = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) {
        return;
      }
      e.preventDefault();
      searchInputRef.current?.focus();
    };
    window.addEventListener('keydown', onKeyShortcut);

    return () => {
      mountedRef.current = false;
      window.removeEventListener('keydown', onKeyShortcut);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  const anyModalOpen = detailId !== null || formState.open || deleteTarget !== null;

  useEffect(() => {
    if (!anyModalOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [anyModalOpen]);

  const loadSuppliers = useCallback(async (isRefresh: boolean) => {
    const reqId = ++requestIdRef.current;
    if (isRefresh) setRefreshing(true);
    setError(null);

    try {
      const data = await apiFetch<Supplier[]>('/api/admin/suppliers');
      if (!mountedRef.current || reqId !== requestIdRef.current) return;
      setItems(Array.isArray(data) ? data : []);
      setLastUpdatedTs(Date.now());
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
    void loadSuppliers(false);
  }, [loadSuppliers]);

  const list = useMemo(() => items ?? [], [items]);

  const categories = useMemo(() => {
    const seen = new Set(DEFAULT_CATEGORIES.map((c) => c.toLowerCase()));
    const merged = [...DEFAULT_CATEGORIES];
    for (const s of list) {
      const cat = s.category?.trim();
      if (cat && !seen.has(cat.toLowerCase())) {
        seen.add(cat.toLowerCase());
        merged.push(cat);
      }
    }
    return merged;
  }, [list]);

  const stats = useMemo(() => {
    let activeCount = 0;
    let inactiveCount = 0;
    let totalPurchased = 0;
    let totalNotas = 0;
    let topSupplier: Supplier | null = null;
    let topAmount = 0;

    for (const s of list) {
      if (s.is_active) activeCount += 1;
      else inactiveCount += 1;
      const amount = toSafeNumber(s.total_purchased);
      totalPurchased += amount;
      totalNotas += toSafeNumber(s.purchase_count);
      if (amount > topAmount) {
        topAmount = amount;
        topSupplier = s;
      }
    }

    return {
      total: list.length,
      activeCount,
      inactiveCount,
      totalPurchased,
      totalNotas,
      topSupplier: topAmount > 0 ? topSupplier : null,
    };
  }, [list]);

  const countByCategory = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of list) {
      const key = getSupplierCategory(s).toLowerCase();
      map.set(key, (map.get(key) ?? 0) + 1);
    }
    return map;
  }, [list]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const qDigits = q.replace(/\D/g, '');
    const targetCat = catFilter.toLowerCase();

    const matched = list.filter((s) => {
      if (catFilter !== 'ALL' && getSupplierCategory(s).toLowerCase() !== targetCat) {
        return false;
      }
      if (statusFilter === 'active' && !s.is_active) return false;
      if (statusFilter === 'inactive' && s.is_active) return false;

      if (!q) return true;
      const nameMatch = getSupplierName(s).toLowerCase().includes(q);
      const contactMatch = (s.contact_person ?? '').toLowerCase().includes(q);
      const catMatch = getSupplierCategory(s).toLowerCase().includes(q);
      const addrMatch = (s.address ?? '').toLowerCase().includes(q);
      const notesMatch = (s.notes ?? '').toLowerCase().includes(q);
      const rawPhone = (s.phone ?? '').toLowerCase();
      const phoneDigits = rawPhone.replace(/\D/g, '');
      const normalizedPhone = normalizeWaDigits(s.phone) ?? '';
      const phoneMatch =
        rawPhone.includes(q) ||
        (qDigits.length >= 3 &&
          (phoneDigits.includes(qDigits) ||
            normalizedPhone.includes(qDigits) ||
            (qDigits.startsWith('0') &&
              normalizedPhone.includes(`62${qDigits.slice(1)}`))));

      return nameMatch || contactMatch || catMatch || addrMatch || notesMatch || phoneMatch;
    });

    return [...matched].sort((a, b) => {
      if (sortBy === 'name_desc') {
        return getSupplierName(b).localeCompare(getSupplierName(a), 'id');
      }
      if (sortBy === 'total_desc') {
        const diff = toSafeNumber(b.total_purchased) - toSafeNumber(a.total_purchased);
        if (diff !== 0) return diff;
        return getSupplierName(a).localeCompare(getSupplierName(b), 'id');
      }
      if (sortBy === 'count_desc') {
        const diff = toSafeNumber(b.purchase_count) - toSafeNumber(a.purchase_count);
        if (diff !== 0) return diff;
        return toSafeNumber(b.total_purchased) - toSafeNumber(a.total_purchased);
      }
      if (sortBy === 'category_asc') {
        const catDiff = getSupplierCategory(a).localeCompare(getSupplierCategory(b), 'id');
        if (catDiff !== 0) return catDiff;
        return getSupplierName(a).localeCompare(getSupplierName(b), 'id');
      }
      if (sortBy === 'active_first') {
        if (a.is_active !== b.is_active) return a.is_active ? -1 : 1;
        return getSupplierName(a).localeCompare(getSupplierName(b), 'id');
      }
      return getSupplierName(a).localeCompare(getSupplierName(b), 'id');
    });
  }, [list, query, catFilter, statusFilter, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const startIndex = (safePage - 1) * pageSize;
  const paginatedSuppliers = useMemo(
    () => filtered.slice(startIndex, startIndex + pageSize),
    [filtered, startIndex, pageSize]
  );

  const activeSelectedIds = useMemo(() => {
    if (selectedIds.length === 0 || list.length === 0) return [];
    const valid = new Set(list.map((s) => s.id));
    return selectedIds.filter((id) => valid.has(id));
  }, [list, selectedIds]);

  const selectedSet = useMemo(() => new Set(activeSelectedIds), [activeSelectedIds]);
  const allPageSelected =
    paginatedSuppliers.length > 0 && paginatedSuppliers.every((s) => selectedSet.has(s.id));
  const allFilteredSelected =
    filtered.length > 0 && filtered.every((s) => selectedSet.has(s.id));

  const detailIndex = useMemo(() => {
    if (!detailId) return -1;
    return filtered.findIndex((s) => s.id === detailId);
  }, [filtered, detailId]);

  const detailSupplier = useMemo(() => {
    if (!detailId) return null;
    if (detailIndex >= 0) return filtered[detailIndex] ?? null;
    return list.find((s) => s.id === detailId) ?? null;
  }, [detailId, detailIndex, filtered, list]);

  const exportRows = useMemo(() => {
    const source =
      activeSelectedIds.length > 0 ? list.filter((s) => selectedSet.has(s.id)) : filtered;
    return source.map((s) => ({
      name: getSupplierName(s),
      category: getSupplierCategory(s),
      contact: s.contact_person || '-',
      phone: s.phone || '-',
      address: s.address || '-',
      status: s.is_active ? 'Aktif' : 'Nonaktif',
      total: `${toSafeNumber(s.purchase_count)} nota (${formatRupiah(
        toSafeNumber(s.total_purchased)
      )})`,
    }));
  }, [activeSelectedIds.length, list, selectedSet, filtered]);

  const hasActiveFilter =
    query.trim().length > 0 ||
    catFilter !== 'ALL' ||
    statusFilter !== 'all' ||
    sortBy !== 'name_asc';

  const handleToggleDensity = useCallback(() => {
    setDensity((prev) => {
      const next: DensityMode = prev === 'compact' ? 'comfortable' : 'compact';
      try {
        window.localStorage.setItem(DENSITY_STORAGE_KEY, next);
      } catch {
        // abaikan bila storage tidak tersedia
      }
      return next;
    });
  }, []);

  const handleToggleSelect = useCallback((id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((itemId) => itemId !== id) : [...prev, id]
    );
  }, []);

  const handleToggleSelectPage = useCallback(() => {
    const pageIds = paginatedSuppliers.map((s) => s.id);
    if (pageIds.length === 0) return;
    if (allPageSelected) {
      const pageSet = new Set(pageIds);
      setSelectedIds((prev) => prev.filter((id) => !pageSet.has(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...pageIds])));
    }
  }, [paginatedSuppliers, allPageSelected]);

  const handleSelectAllFiltered = useCallback(() => {
    setSelectedIds(filtered.map((s) => s.id));
  }, [filtered]);

  const handleToggleSortColumn = useCallback((col: 'name' | 'category' | 'total') => {
    setSortBy((prev) => {
      if (col === 'name') return prev === 'name_asc' ? 'name_desc' : 'name_asc';
      if (col === 'category') return prev === 'category_asc' ? 'name_asc' : 'category_asc';
      return prev === 'total_desc' ? 'count_desc' : 'total_desc';
    });
    setPage(1);
  }, []);

  const handleResetFilters = useCallback(() => {
    setQuery('');
    setCatFilter('ALL');
    setStatusFilter('all');
    setSortBy('name_asc');
    setPage(1);
  }, []);

  const handleOpenCreate = useCallback(() => {
    setFormState({ open: true, supplier: null });
  }, []);

  const handleOpenEdit = useCallback((supplier: Supplier) => {
    setFormState({ open: true, supplier });
  }, []);

  const handleCloseForm = useCallback(() => {
    setFormState((prev) => ({ ...prev, open: false }));
  }, []);

  const handleFormSaved = useCallback(
    async (msg: string) => {
      setFormState((prev) => ({ ...prev, open: false }));
      toastRef.current.success(msg);
      await loadSuppliers(true);
    },
    [loadSuppliers]
  );

  const handleCopyField = useCallback(
    async (supplier: Supplier, field: 'phone' | 'address') => {
      const value = field === 'phone' ? supplier.phone?.trim() : supplier.address?.trim();
      if (!value) return;
      const ok = await copyTextSafe(value);
      if (!ok) {
        toastRef.current.error(`Gagal menyalin ${field === 'phone' ? 'nomor' : 'alamat'}`);
        return;
      }
      const key = `${supplier.id}:${field}`;
      setCopiedKey(key);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopiedKey(null), 1800);
      toastRef.current.success(field === 'phone' ? 'Nomor telepon disalin' : 'Alamat disalin');
    },
    []
  );

  const handleToggleActive = useCallback(
    async (supplier: Supplier) => {
      setBusy({ id: supplier.id, action: 'toggle' });
      try {
        await apiFetch(`/api/admin/suppliers/${supplier.id}`, {
          method: 'PUT',
          body: JSON.stringify({ is_active: !supplier.is_active }),
        });
        if (!mountedRef.current) return;
        toastRef.current.success(
          supplier.is_active ? 'Supplier dinonaktifkan' : 'Supplier diaktifkan'
        );
        await loadSuppliers(true);
      } catch (e) {
        if (!mountedRef.current) return;
        toastRef.current.error(errorMessage(e));
      } finally {
        if (mountedRef.current) setBusy(null);
      }
    },
    [loadSuppliers]
  );

  const handleBulkToggleActive = useCallback(
    async (nextActive: boolean) => {
      if (activeSelectedIds.length === 0) return;
      const targets = list.filter((s) => selectedSet.has(s.id) && s.is_active !== nextActive);
      if (targets.length === 0) {
        toastRef.current.success(
          nextActive
            ? 'Semua supplier terpilih sudah aktif'
            : 'Semua supplier terpilih sudah nonaktif'
        );
        return;
      }

      setBulkBusy(true);
      try {
        const results = await Promise.allSettled(
          targets.map((target) =>
            apiFetch(`/api/admin/suppliers/${target.id}`, {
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
              ? `${okCount} supplier diaktifkan`
              : `${okCount} supplier dinonaktifkan`
          );
        }
        if (failedIds.length > 0) {
          toastRef.current.error(`${failedIds.length} supplier gagal diperbarui`);
          setSelectedIds(failedIds);
        } else {
          setSelectedIds([]);
        }
        await loadSuppliers(true);
      } finally {
        if (mountedRef.current) setBulkBusy(false);
      }
    },
    [activeSelectedIds.length, list, selectedSet, loadSuppliers]
  );

  const handleRequestBulkDelete = useCallback(() => {
    const targets = list.filter((s) => selectedSet.has(s.id));
    if (targets.length > 0) setDeleteTarget({ mode: 'bulk', suppliers: targets });
  }, [list, selectedSet]);

  const handleConfirmDelete = useCallback(async () => {
    if (!deleteTarget) return;

    if (deleteTarget.mode === 'single') {
      const target = deleteTarget.supplier;
      setBusy({ id: target.id, action: 'delete' });
      try {
        await apiFetch(`/api/admin/suppliers/${target.id}`, { method: 'DELETE' });
        if (!mountedRef.current) return;
        setDeleteTarget(null);
        if (detailId === target.id) setDetailId(null);
        setSelectedIds((prev) => prev.filter((id) => id !== target.id));
        toastRef.current.success('Supplier dihapus');
        await loadSuppliers(true);
      } catch (e) {
        if (!mountedRef.current) return;
        toastRef.current.error(errorMessage(e));
      } finally {
        if (mountedRef.current) setBusy(null);
      }
      return;
    }

    const targets = deleteTarget.suppliers;
    setBulkBusy(true);
    try {
      const results = await Promise.allSettled(
        targets.map((target) =>
          apiFetch(`/api/admin/suppliers/${target.id}`, { method: 'DELETE' })
        )
      );
      if (!mountedRef.current) return;

      const removedIds = new Set<string>();
      const failedIds: string[] = [];
      results.forEach((res, idx) => {
        if (res.status === 'fulfilled') removedIds.add(targets[idx].id);
        else failedIds.push(targets[idx].id);
      });

      setDeleteTarget(null);
      if (detailId && removedIds.has(detailId)) setDetailId(null);

      if (removedIds.size > 0) {
        toastRef.current.success(`${removedIds.size} supplier dihapus`);
      }
      if (failedIds.length > 0) {
        toastRef.current.error(`${failedIds.length} supplier gagal dihapus`);
        setSelectedIds(failedIds);
      } else {
        setSelectedIds([]);
      }
      await loadSuppliers(true);
    } finally {
      if (mountedRef.current) setBulkBusy(false);
    }
  }, [deleteTarget, detailId, loadSuppliers]);

  const handlePrevDetail = useCallback(() => {
    if (filtered.length <= 1 || detailIndex < 0) return;
    const prevIdx = (detailIndex - 1 + filtered.length) % filtered.length;
    setDetailId(filtered[prevIdx].id);
  }, [filtered, detailIndex]);

  const handleNextDetail = useCallback(() => {
    if (filtered.length <= 1 || detailIndex < 0) return;
    const nextIdx = (detailIndex + 1) % filtered.length;
    setDetailId(filtered[nextIdx].id);
  }, [filtered, detailIndex]);

  if (loading && items === null) {
    return <SuppliersSkeleton />;
  }

  const rangeStart = filtered.length === 0 ? 0 : startIndex + 1;
  const rangeEnd = Math.min(startIndex + pageSize, filtered.length);
  const lastUpdatedLabel = formatTimeOnly(lastUpdatedTs);
  const exportSubtitle =
    activeSelectedIds.length > 0
      ? `${activeSelectedIds.length} supplier terpilih`
      : `Kategori: ${catFilter === 'ALL' ? 'Semua' : catFilter} · Status: ${
          statusFilter === 'all' ? 'Semua' : statusFilter === 'active' ? 'Aktif' : 'Nonaktif'
        }`;

  const contentViewKey =
    items === null && error
      ? 'load-error'
      : filtered.length === 0
        ? `empty-${catFilter}-${statusFilter}`
        : `rows-${catFilter}-${statusFilter}-${sortBy}-${safePage}-${pageSize}`;

  return (
    <MotionConfig reducedMotion="user">
      <div className="container-page space-y-4 py-5 pb-28 sm:py-6 lg:pb-10">
        {/* Header Kompak */}
        <motion.header
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, ease: EASE_OUT }}
          className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between"
        >
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="size-1.5 rounded-full bg-[#F5C242]" aria-hidden="true" />
              <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#B8890D] dark:text-[#F5C242]">
                Manajemen Pasokan
              </span>
              {lastUpdatedLabel && (
                <span className="font-mono text-[10.5px] tabular-nums text-slate-400 dark:text-slate-500">
                  · Diperbarui {lastUpdatedLabel}
                </span>
              )}
            </div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-[#141A21] dark:text-white">
              Data Supplier &amp; Agen
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <ExportReportModal
              title="Laporan Data Supplier Warung"
              subtitle={exportSubtitle}
              fileName="laporan_supplier"
              columns={[
                { header: 'Nama Supplier', key: 'name' },
                { header: 'Kategori', key: 'category' },
                { header: 'Kontak / Sales', key: 'contact' },
                { header: 'No. HP / WA', key: 'phone' },
                { header: 'Alamat', key: 'address' },
                { header: 'Status', key: 'status' },
                { header: 'Total Kulakan', key: 'total' },
              ]}
              rows={exportRows}
            />

            <button
              type="button"
              onClick={handleToggleDensity}
              title="Ubah kepadatan baris tabel"
              className="inline-flex h-9 cursor-pointer items-center rounded-full border border-black/[0.08] bg-white px-3 text-xs font-semibold text-slate-600 transition-colors hover:text-[#141A21] dark:border-white/[0.08] dark:bg-[#141B22] dark:text-slate-300 dark:hover:text-white"
            >
              {density === 'compact' ? 'Ringkas' : 'Normal'}
            </button>

            <motion.button
              type="button"
              whileTap={refreshing ? undefined : { scale: 0.94 }}
              disabled={refreshing}
              onClick={() => void loadSuppliers(true)}
              title="Muat ulang data supplier"
              aria-label="Muat ulang data supplier"
              className="grid size-9 cursor-pointer place-items-center rounded-full border border-black/[0.08] bg-white text-slate-600 transition-colors hover:bg-[#F7F8FA] hover:text-[#141A21] disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/[0.08] dark:bg-[#141B22] dark:text-slate-300 dark:hover:bg-[#1E2732] dark:hover:text-white"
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
              <span>Tambah Supplier</span>
            </motion.button>
          </div>
        </motion.header>

        {/* Error Banner */}
        <AnimatePresence>
          {error && (
            <motion.div
              key="supplier-error"
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              role="alert"
              className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-rose-500/20 bg-rose-500/[0.08] px-4 py-2.5 text-xs text-rose-700 sm:text-sm dark:border-rose-400/20 dark:bg-rose-500/10 dark:text-rose-300"
            >
              <span className="flex items-center gap-2">
                <AlertCircle className="size-4 shrink-0" />
                <span>{error}</span>
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void loadSuppliers(true)}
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

        {/* 4 KPI Slim Interaktif */}
        {items !== null && (
          <section
            aria-label="Ringkasan data supplier"
            className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4"
          >
            <KpiCard
              index={0}
              label="Total Supplier"
              value={String(stats.total)}
              icon={Truck}
              tone="accent"
              active={statusFilter === 'all' && catFilter === 'ALL'}
              onClick={() => {
                setStatusFilter('all');
                setCatFilter('ALL');
                setPage(1);
              }}
            />
            <KpiCard
              index={1}
              label="Aktif"
              value={String(stats.activeCount)}
              icon={CheckCircle2}
              tone="success"
              active={statusFilter === 'active'}
              onClick={() => {
                setStatusFilter((prev) => (prev === 'active' ? 'all' : 'active'));
                setPage(1);
              }}
            />
            <KpiCard
              index={2}
              label="Nonaktif"
              value={String(stats.inactiveCount)}
              icon={EyeOff}
              tone="muted"
              active={statusFilter === 'inactive'}
              onClick={() => {
                setStatusFilter((prev) => (prev === 'inactive' ? 'all' : 'inactive'));
                setPage(1);
              }}
            />
            <KpiCard
              index={3}
              label="Total Kulakan"
              value={formatRupiah(stats.totalPurchased)}
              sublabel={`${stats.totalNotas} nota tercatat`}
              icon={Banknote}
              tone="value"
              onClick={() => {
                setSortBy((prev) => (prev === 'total_desc' ? 'name_asc' : 'total_desc'));
                setPage(1);
              }}
            />
          </section>
        )}

        {/* Insight Pemasok Terbesar */}
        {stats.topSupplier && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#F5C242]/35 bg-[#F5C242]/[0.08] px-3.5 py-2 text-xs text-[#141A21] dark:border-[#F5C242]/25 dark:bg-[#F5C242]/[0.08] dark:text-slate-100">
            <div className="flex min-w-0 items-center gap-2">
              <Trophy className="size-3.5 shrink-0 text-[#B8890D] dark:text-[#F5C242]" />
              <span className="truncate">
                Kulakan terbesar:{' '}
                <strong className="font-bold">{getSupplierName(stats.topSupplier)}</strong> ·{' '}
                <span className="font-mono font-bold tabular-nums text-[#B8890D] dark:text-[#F5C242]">
                  {formatRupiah(toSafeNumber(stats.topSupplier.total_purchased))}
                </span>{' '}
                <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  ({toSafeNumber(stats.topSupplier.purchase_count)} nota)
                </span>
              </span>
            </div>
            <button
              type="button"
              onClick={() => setDetailId(stats.topSupplier?.id ?? null)}
              className="shrink-0 cursor-pointer rounded-full border border-[#F5C242]/50 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#141A21] transition-colors hover:bg-[#F5C242] dark:border-[#F5C242]/40 dark:bg-[#141B22] dark:text-[#F5C242] dark:hover:bg-[#F5C242] dark:hover:text-[#141A21]"
            >
              Lihat Detail
            </button>
          </div>
        )}

        {/* Toolbar Filter Ringkas */}
        <section
          aria-label="Pencarian dan filter supplier"
          className="space-y-2.5 rounded-2xl border border-black/[0.06] bg-white p-3 dark:border-white/[0.08] dark:bg-[#141B22]"
        >
          <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
            <div className="relative flex-1">
              <label htmlFor={searchId} className="sr-only">
                Cari nama supplier, kontak, nomor HP, atau alamat
              </label>
              <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
              <input
                ref={searchInputRef}
                id={searchId}
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPage(1);
                }}
                placeholder="Cari nama, sales, no. HP, alamat, atau catatan… (tekan /)"
                className="h-9 w-full rounded-full border border-black/[0.06] bg-[#F7F8FA] pl-8 pr-8 text-xs text-[#141A21] outline-none placeholder:text-slate-400 focus:border-[#F5C242] focus:ring-2 focus:ring-[#F5C242]/20 dark:border-white/[0.08] dark:bg-[#171F28] dark:text-white dark:placeholder:text-slate-500"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    setPage(1);
                  }}
                  aria-label="Hapus pencarian"
                  className="absolute right-2 top-1/2 grid size-5 -translate-y-1/2 cursor-pointer place-items-center rounded-full text-slate-400 hover:text-[#141A21] dark:text-slate-500 dark:hover:text-white"
                >
                  <X className="size-3" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <label htmlFor={statusId} className="sr-only">
                Filter status supplier
              </label>
              <select
                id={statusId}
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value as StatusFilter);
                  setPage(1);
                }}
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
                  Urutkan supplier
                </label>
                <ArrowUpDown className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
                <select
                  id={sortId}
                  value={sortBy}
                  onChange={(e) => {
                    setSortBy(e.target.value as SortOption);
                    setPage(1);
                  }}
                  className="h-9 cursor-pointer rounded-full border border-black/[0.06] bg-[#F7F8FA] pl-8 pr-3 text-xs font-medium text-[#141A21] outline-none [color-scheme:light] focus:border-[#F5C242] dark:border-white/[0.08] dark:bg-[#171F28] dark:text-white dark:[color-scheme:dark]"
                >
                  {SORT_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <AnimatePresence>
                {hasActiveFilter && (
                  <motion.button
                    key="reset-filter"
                    type="button"
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.9 }}
                    whileTap={{ scale: 0.96 }}
                    transition={{ duration: 0.14 }}
                    onClick={handleResetFilters}
                    className="inline-flex h-9 cursor-pointer items-center gap-1 rounded-full border border-black/[0.08] bg-white px-3 text-xs font-semibold text-slate-600 hover:text-[#141A21] dark:border-white/[0.08] dark:bg-[#1E2732] dark:text-slate-300 dark:hover:text-white"
                  >
                    <RotateCcw className="size-3" />
                    <span>Reset</span>
                  </motion.button>
                )}
              </AnimatePresence>
            </div>
          </div>

          {/* Pill Kategori dengan layoutId spring */}
          <div className="-mx-0.5 max-w-full overflow-x-auto px-0.5">
            <div className="inline-flex min-w-max items-center gap-0.5 rounded-full border border-black/[0.06] bg-[#F7F8FA] p-0.5 dark:border-white/[0.08] dark:bg-[#0F1419]">
              {['ALL', ...categories].map((cat) => {
                const active = catFilter === cat;
                const label = cat === 'ALL' ? 'Semua' : cat;
                const count =
                  cat === 'ALL' ? list.length : countByCategory.get(cat.toLowerCase()) ?? 0;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => {
                      setCatFilter(cat);
                      setPage(1);
                    }}
                    className={`relative inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C242]/60 ${
                      active
                        ? 'text-[#141A21]'
                        : 'text-slate-600 hover:text-[#141A21] dark:text-slate-400 dark:hover:text-white'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="suppliers-cat-pill"
                        transition={PILL_SPRING}
                        className="absolute inset-0 rounded-full bg-[#F5C242]"
                      />
                    )}
                    <span className="relative z-10 whitespace-nowrap">{label}</span>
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
        </section>

        {/* Bar Aksi Massal */}
        <AnimatePresence>
          {activeSelectedIds.length > 0 && (
            <motion.div
              key="bulk-supplier-bar"
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18, ease: EASE_OUT }}
              className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#F5C242]/45 bg-[#F5C242]/[0.09] px-3.5 py-2 dark:border-[#F5C242]/35 dark:bg-[#F5C242]/[0.1]"
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs font-bold tabular-nums text-[#141A21] dark:text-white">
                  {activeSelectedIds.length} dipilih
                </span>
                {!allFilteredSelected && filtered.length > paginatedSuppliers.length && (
                  <button
                    type="button"
                    onClick={handleSelectAllFiltered}
                    className="cursor-pointer text-[11px] font-semibold text-[#8F6907] underline hover:no-underline dark:text-[#F5C242]"
                  >
                    Pilih semua {filtered.length} hasil
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSelectedIds([])}
                  className="cursor-pointer text-[11px] font-medium text-slate-600 hover:text-[#141A21] dark:text-slate-300 dark:hover:text-white"
                >
                  Batal pilih
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  disabled={bulkBusy}
                  onClick={() => void handleBulkToggleActive(true)}
                  className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-full border border-black/[0.08] bg-white px-2.5 text-[11px] font-semibold text-[#141A21] disabled:opacity-45 dark:border-white/[0.1] dark:bg-[#141B22] dark:text-white"
                >
                  {bulkBusy ? (
                    <Loader2 className="size-3 animate-spin" />
                  ) : (
                    <CheckCircle2 className="size-3 text-emerald-600 dark:text-emerald-400" />
                  )}
                  <span>Aktifkan</span>
                </button>
                <button
                  type="button"
                  disabled={bulkBusy}
                  onClick={() => void handleBulkToggleActive(false)}
                  className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-full border border-black/[0.08] bg-white px-2.5 text-[11px] font-semibold text-[#141A21] disabled:opacity-45 dark:border-white/[0.1] dark:bg-[#141B22] dark:text-white"
                >
                  <EyeOff className="size-3" />
                  <span>Nonaktifkan</span>
                </button>
                <button
                  type="button"
                  disabled={bulkBusy}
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

        {/* Panel Daftar Rapat (Tabel Desktop + List Mobile) */}
        <section
          aria-label="Daftar supplier"
          className="overflow-hidden rounded-3xl border border-black/[0.06] bg-white dark:border-white/[0.08] dark:bg-[#141B22]"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-black/[0.06] px-4 py-2.5 dark:border-white/[0.08]">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {items === null && error ? (
                <span>Gagal mengambil data</span>
              ) : filtered.length > 0 ? (
                <>
                  <span className="font-mono font-semibold tabular-nums text-[#141A21] dark:text-white">
                    {rangeStart}–{rangeEnd}
                  </span>{' '}
                  dari{' '}
                  <span className="font-mono font-semibold tabular-nums text-[#141A21] dark:text-white">
                    {filtered.length}
                  </span>{' '}
                  supplier
                </>
              ) : (
                <span>0 supplier ditampilkan</span>
              )}
            </p>
            <p className="hidden text-[11px] text-slate-400 lg:block dark:text-slate-500">
              Klik baris untuk detail lengkap, Maps, dan navigasi panah
            </p>
          </div>

          <AnimatePresence mode="wait">
            {items === null && error ? (
              <motion.div
                key={contentViewKey}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                className="flex flex-col items-center justify-center px-6 py-12 text-center"
              >
                <AlertCircle className="size-8 text-rose-500 dark:text-rose-400" />
                <p className="mt-3 font-display text-sm font-bold text-[#141A21] dark:text-white">
                  Data supplier belum bisa dimuat
                </p>
                <button
                  type="button"
                  onClick={() => void loadSuppliers(true)}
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
                className="flex flex-col items-center justify-center px-6 py-12 text-center"
              >
                <span className="grid size-11 place-items-center rounded-2xl bg-[#F5C242]/15 text-[#B8890D] dark:text-[#F5C242]">
                  <Truck className="size-5" />
                </span>
                <p className="mt-3 font-display text-sm font-bold tracking-tight text-[#141A21] dark:text-white">
                  {stats.total === 0
                    ? 'Belum ada data supplier'
                    : 'Tidak ada supplier yang cocok'}
                </p>
                <p className="mt-1 max-w-sm text-xs text-slate-500 dark:text-slate-400">
                  {stats.total === 0
                    ? 'Tambahkan agen grosir, distributor sembako, atau pemasok BBM untuk memudahkan kulakan.'
                    : 'Coba ubah kategori, kata kunci pencarian, atau reset filter.'}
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
                    <span>Tambah Supplier</span>
                  </button>
                </div>
              </motion.div>
            ) : (
              <motion.div
                key={contentViewKey}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.16, ease: EASE_OUT }}
              >
                {/* Tabel Rapat Desktop (md+) */}
                <div className="hidden overflow-x-auto md:block">
                  <table className="w-full border-collapse text-left">
                    <thead>
                      <tr className="border-b border-black/[0.06] bg-[#F7F8FA] text-[10.5px] font-semibold uppercase tracking-[0.12em] text-slate-500 dark:border-white/[0.08] dark:bg-[#171F28] dark:text-slate-400">
                        <th className="w-10 py-2.5 pl-4 pr-2">
                          <input
                            type="checkbox"
                            checked={allPageSelected}
                            onChange={handleToggleSelectPage}
                            aria-label="Pilih semua supplier di halaman ini"
                            className="size-3.5 cursor-pointer align-middle accent-[#F5C242]"
                          />
                        </th>
                        <th
                          aria-sort={
                            sortBy === 'name_asc'
                              ? 'ascending'
                              : sortBy === 'name_desc'
                                ? 'descending'
                                : 'none'
                          }
                          className="px-3 py-2.5"
                        >
                          <button
                            type="button"
                            onClick={() => handleToggleSortColumn('name')}
                            className="inline-flex cursor-pointer items-center gap-1 uppercase hover:text-[#141A21] dark:hover:text-white"
                          >
                            <span>Supplier</span>
                            <SortIcon
                              active={sortBy === 'name_asc' || sortBy === 'name_desc'}
                              direction={sortBy === 'name_desc' ? 'desc' : 'asc'}
                            />
                          </button>
                        </th>
                        <th
                          aria-sort={sortBy === 'category_asc' ? 'ascending' : 'none'}
                          className="hidden w-36 px-3 py-2.5 lg:table-cell"
                        >
                          <button
                            type="button"
                            onClick={() => handleToggleSortColumn('category')}
                            className="inline-flex cursor-pointer items-center gap-1 uppercase hover:text-[#141A21] dark:hover:text-white"
                          >
                            <span>Kategori</span>
                            <SortIcon active={sortBy === 'category_asc'} direction="asc" />
                          </button>
                        </th>
                        <th className="min-w-[180px] px-3 py-2.5">Kontak &amp; WA</th>
                        <th
                          aria-sort={
                            sortBy === 'total_desc' || sortBy === 'count_desc'
                              ? 'descending'
                              : 'none'
                          }
                          className="w-36 px-3 py-2.5 text-right"
                        >
                          <button
                            type="button"
                            onClick={() => handleToggleSortColumn('total')}
                            className="inline-flex cursor-pointer items-center gap-1 uppercase hover:text-[#141A21] dark:hover:text-white"
                          >
                            <span>Kulakan</span>
                            <SortIcon
                              active={sortBy === 'total_desc' || sortBy === 'count_desc'}
                              direction="desc"
                            />
                          </button>
                        </th>
                        <th className="hidden w-24 px-3 py-2.5 xl:table-cell">Status</th>
                        <th className="w-28 py-2.5 pl-2 pr-4 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-black/[0.06] dark:divide-white/[0.08]">
                      {paginatedSuppliers.map((supplier, idx) => (
                        <SupplierTableRow
                          key={supplier.id}
                          supplier={supplier}
                          index={idx}
                          selected={selectedSet.has(supplier.id)}
                          density={density}
                          busy={busy}
                          bulkBusy={bulkBusy}
                          copiedKey={copiedKey}
                          onToggleSelect={handleToggleSelect}
                          onOpenDetail={setDetailId}
                          onCopyPhone={(s) => void handleCopyField(s, 'phone')}
                          onEdit={handleOpenEdit}
                          onToggleActive={(s) => void handleToggleActive(s)}
                          onRequestDelete={(s) =>
                            setDeleteTarget({ mode: 'single', supplier: s })
                          }
                        />
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* List Rapat Mobile (< md) */}
                <div className="divide-y divide-black/[0.06] md:hidden dark:divide-white/[0.08]">
                  <div className="flex items-center justify-between bg-[#F7F8FA] px-3.5 py-2 text-[11px] text-slate-500 dark:bg-[#171F28] dark:text-slate-400">
                    <label className="inline-flex cursor-pointer items-center gap-2 font-medium">
                      <input
                        type="checkbox"
                        checked={allPageSelected}
                        onChange={handleToggleSelectPage}
                        className="size-3.5 accent-[#F5C242]"
                      />
                      <span>Pilih halaman ini</span>
                    </label>
                    <span className="font-mono tabular-nums">
                      {paginatedSuppliers.length} baris
                    </span>
                  </div>
                  {paginatedSuppliers.map((supplier, idx) => (
                    <SupplierMobileRow
                      key={supplier.id}
                      supplier={supplier}
                      index={idx}
                      selected={selectedSet.has(supplier.id)}
                      density={density}
                      busy={busy}
                      bulkBusy={bulkBusy}
                      copiedKey={copiedKey}
                      onToggleSelect={handleToggleSelect}
                      onOpenDetail={setDetailId}
                      onCopyPhone={(s) => void handleCopyField(s, 'phone')}
                      onEdit={handleOpenEdit}
                      onToggleActive={(s) => void handleToggleActive(s)}
                      onRequestDelete={(s) =>
                        setDeleteTarget({ mode: 'single', supplier: s })
                      }
                    />
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Pagination */}
          {filtered.length > PAGE_SIZE_OPTIONS[0] && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.25 }}
              transition={{ duration: 0.22, ease: EASE_OUT }}
              className="flex flex-wrap items-center justify-between gap-2.5 border-t border-black/[0.06] bg-[#F7F8FA]/60 px-4 py-2.5 dark:border-white/[0.08] dark:bg-[#171F28]/60"
            >
              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <label htmlFor={pageSizeId}>Per halaman:</label>
                <select
                  id={pageSizeId}
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value));
                    setPage(1);
                  }}
                  className="h-7 cursor-pointer rounded-full border border-black/[0.08] bg-white px-2.5 font-mono text-xs font-semibold tabular-nums text-[#141A21] outline-none [color-scheme:light] focus:border-[#F5C242] dark:border-white/[0.08] dark:bg-[#1E2732] dark:text-white dark:[color-scheme:dark]"
                >
                  {PAGE_SIZE_OPTIONS.map((size) => (
                    <option key={size} value={size}>
                      {size}
                    </option>
                  ))}
                </select>
              </div>

              {totalPages > 1 && (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => setPage(1)}
                    aria-label="Halaman pertama"
                    className="grid size-7 cursor-pointer place-items-center rounded-full border border-black/[0.08] bg-white text-[#141A21] hover:border-[#F5C242] disabled:cursor-not-allowed disabled:opacity-35 dark:border-white/[0.08] dark:bg-[#1E2732] dark:text-white"
                  >
                    <ChevronsLeft className="size-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    aria-label="Halaman sebelumnya"
                    className="grid size-7 cursor-pointer place-items-center rounded-full border border-black/[0.08] bg-white text-[#141A21] hover:border-[#F5C242] disabled:cursor-not-allowed disabled:opacity-35 dark:border-white/[0.08] dark:bg-[#1E2732] dark:text-white"
                  >
                    <ChevronLeft className="size-3.5" />
                  </button>
                  <span className="min-w-14 text-center font-mono text-xs font-semibold tabular-nums text-slate-600 dark:text-slate-300">
                    {safePage} / {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    aria-label="Halaman berikutnya"
                    className="grid size-7 cursor-pointer place-items-center rounded-full border border-black/[0.08] bg-white text-[#141A21] hover:border-[#F5C242] disabled:cursor-not-allowed disabled:opacity-35 dark:border-white/[0.08] dark:bg-[#1E2732] dark:text-white"
                  >
                    <ChevronRight className="size-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() => setPage(totalPages)}
                    aria-label="Halaman terakhir"
                    className="grid size-7 cursor-pointer place-items-center rounded-full border border-black/[0.08] bg-white text-[#141A21] hover:border-[#F5C242] disabled:cursor-not-allowed disabled:opacity-35 dark:border-white/[0.08] dark:bg-[#1E2732] dark:text-white"
                  >
                    <ChevronsRight className="size-3.5" />
                  </button>
                </div>
              )}
            </motion.div>
          )}
        </section>

        {/* Modal Detail Supplier */}
        <AnimatePresence>
          {detailSupplier && (
            <SupplierDetailModal
              supplier={detailSupplier}
              currentIndex={detailIndex}
              totalCount={filtered.length}
              busy={bulkBusy || busy?.id === detailSupplier.id}
              copiedKey={copiedKey}
              keyboardEnabled={!formState.open && !deleteTarget}
              onClose={() => setDetailId(null)}
              onPrev={handlePrevDetail}
              onNext={handleNextDetail}
              onCopyPhone={(s) => void handleCopyField(s, 'phone')}
              onCopyAddress={(s) => void handleCopyField(s, 'address')}
              onEdit={handleOpenEdit}
              onToggleActive={(s) => void handleToggleActive(s)}
              onRequestDelete={(s) => setDeleteTarget({ mode: 'single', supplier: s })}
            />
          )}
        </AnimatePresence>

        {/* Modal Form Tambah / Edit Supplier */}
        <AnimatePresence>
          {formState.open && (
            <SupplierFormModal
              key={formState.supplier ? formState.supplier.id : 'new-supplier'}
              initialSupplier={formState.supplier}
              categories={categories}
              defaultCategory={
                catFilter !== 'ALL' ? catFilter : categories[0] || DEFAULT_CATEGORIES[0]
              }
              onClose={handleCloseForm}
              onSaved={handleFormSaved}
            />
          )}
        </AnimatePresence>

        {/* Modal Konfirmasi Hapus */}
        <AnimatePresence>
          {deleteTarget && (
            <DeleteSupplierModal
              key={
                deleteTarget.mode === 'single'
                  ? `del-${deleteTarget.supplier.id}`
                  : `del-bulk-${deleteTarget.suppliers.length}`
              }
              target={deleteTarget}
              deleting={
                bulkBusy ||
                (deleteTarget.mode === 'single' &&
                  busy?.id === deleteTarget.supplier.id &&
                  busy.action === 'delete')
              }
              onCancel={() => setDeleteTarget(null)}
              onConfirm={() => void handleConfirmDelete()}
            />
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}