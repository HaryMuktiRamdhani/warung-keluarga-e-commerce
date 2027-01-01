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
  Calendar,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Clock,
  Copy,
  Download,
  Flame,
  Inbox,
  Loader2,
  MessageSquareText,
  Pencil,
  RefreshCw,
  RotateCcw,
  Search,
  Tag,
  Trash2,
  Undo2,
  X,
  XCircle,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { useAuth } from '@/components/providers/AuthProvider';
import { useToast } from '@/components/providers/ToastProvider';
import {
  APPROVE_CHIPS,
  REJECT_CHIPS,
  type ProductRequest,
  type RequestStatus,
} from '@/lib/requestsAndReviews';

type FilterStatus = 'all' | RequestStatus;
type SortOption =
  | 'newest'
  | 'oldest'
  | 'pending_first'
  | 'name_asc'
  | 'name_desc'
  | 'category_asc'
  | 'demand_desc';
type DensityMode = 'compact' | 'comfortable';

type DecisionState =
  | { mode: 'single'; request: ProductRequest; decision: 'approved' | 'rejected'; isEdit: boolean }
  | { mode: 'bulk'; requests: ProductRequest[]; decision: 'approved' | 'rejected' }
  | null;

type DeleteTarget =
  | { mode: 'single'; request: ProductRequest }
  | { mode: 'bulk'; requests: ProductRequest[] }
  | null;

const EASE_OUT = [0.22, 1, 0.36, 1] as const;
const PILL_SPRING = { type: 'spring', stiffness: 460, damping: 36 } as const;
const PAGE_SIZE_OPTIONS = [15, 30, 60] as const;
const MIN_NOTE_LENGTH = 10;
const DENSITY_STORAGE_KEY = 'reefite-admin-requests-density';
const STATUS_RANK: Record<RequestStatus, number> = { pending: 0, approved: 1, rejected: 2 };

const STATUS_TABS: ReadonlyArray<{ id: FilterStatus; label: string }> = [
  { id: 'all', label: 'Semua' },
  { id: 'pending', label: 'Menunggu' },
  { id: 'approved', label: 'Diterima' },
  { id: 'rejected', label: 'Ditolak' },
];

const SORT_OPTIONS: ReadonlyArray<{ value: SortOption; label: string }> = [
  { value: 'newest', label: 'Terbaru' },
  { value: 'pending_first', label: 'Menunggu Duluan' },
  { value: 'demand_desc', label: 'Paling Banyak Diminta' },
  { value: 'oldest', label: 'Terlama' },
  { value: 'name_asc', label: 'Nama Barang (A–Z)' },
  { value: 'name_desc', label: 'Nama Barang (Z–A)' },
  { value: 'category_asc', label: 'Kategori (A–Z)' },
];

function getProductName(req: ProductRequest): string {
  return typeof req.product_name === 'string' && req.product_name.trim()
    ? req.product_name.trim()
    : 'Produk Tanpa Nama';
}

function getCategoryName(req: ProductRequest): string | null {
  return typeof req.category === 'string' && req.category.trim() ? req.category.trim() : null;
}

function normalizeProductName(value: string | null | undefined): string {
  if (typeof value !== 'string') return '';
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

function getTimestamp(value: string | null | undefined): number {
  if (typeof value !== 'string' || !value.trim()) return 0;
  const ts = Date.parse(value);
  return Number.isFinite(ts) ? ts : 0;
}

function formatCompactDate(value: string | null | undefined): string {
  const ts = getTimestamp(value);
  if (ts === 0) return '—';
  try {
    return new Intl.DateTimeFormat('id-ID', {
      day: 'numeric',
      month: 'short',
      year: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(ts));
  } catch {
    return '—';
  }
}

function formatFullDateTime(value: string | null | undefined): string {
  const ts = getTimestamp(value);
  if (ts === 0) return '—';
  try {
    return new Intl.DateTimeFormat('id-ID', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(ts));
  } catch {
    return '—';
  }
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

function formatRelativeTime(value: string | null | undefined, nowTs: number): string {
  if (nowTs <= 0) return '';
  const ts = getTimestamp(value);
  if (ts === 0) return '';
  const diffSec = Math.floor((nowTs - ts) / 1000);
  if (diffSec < 60) return 'Baru saja';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m lalu`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour}j lalu`;
  const diffDay = Math.floor(diffHour / 24);
  if (diffDay < 30) return `${diffDay}h lalu`;
  const diffMonth = Math.floor(diffDay / 30);
  if (diffMonth < 12) return `${diffMonth}bln lalu`;
  return `${Math.floor(diffMonth / 12)}thn lalu`;
}

function formatErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message.trim()) return err.message;
  if (typeof err === 'object' && err !== null && 'message' in err) {
    const msg = (err as { message?: unknown }).message;
    if (typeof msg === 'string' && msg.trim()) return msg;
  }
  return fallback;
}

function getStatusLabel(status: RequestStatus): string {
  if (status === 'pending') return 'Menunggu';
  if (status === 'approved') return 'Diterima';
  return 'Ditolak';
}

function getStatusTabLabel(status: FilterStatus): string {
  const found = STATUS_TABS.find((tab) => tab.id === status);
  return found ? found.label : 'Semua';
}

async function copyTextSafe(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fallback ke textarea di bawah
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

function csvCell(value: unknown, preventFormula = true): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const safe = preventFormula && /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

function exportRequestsToCsv(rows: ProductRequest[], duplicateMap: Map<string, number>): void {
  const headers = [
    'ID',
    'Nama Barang',
    'Kategori',
    'Status',
    'Catatan Pelanggan',
    'Catatan Admin',
    'Jumlah Permintaan Serupa',
    'Tanggal Request',
    'Tanggal Keputusan',
  ];

  const lines = rows.map((req) => {
    const norm = normalizeProductName(req.product_name);
    const dupCount = norm ? duplicateMap.get(norm) ?? 1 : 1;
    return [
      csvCell(req.id),
      csvCell(getProductName(req)),
      csvCell(getCategoryName(req) ?? ''),
      csvCell(getStatusLabel(req.status)),
      csvCell(req.notes ?? ''),
      csvCell(req.admin_note ?? ''),
      csvCell(dupCount, false),
      csvCell(formatFullDateTime(req.created_at)),
      csvCell(req.reviewed_at ? formatFullDateTime(req.reviewed_at) : ''),
    ].join(',');
  });

  const csvContent = `\uFEFF${headers.map((h) => csvCell(h, false)).join(',')}\r\n${lines.join('\r\n')}`;
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const now = new Date();
  const stamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `request-barang-reefite-${stamp}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function RequestsSkeleton() {
  return (
    <div
      className="container-page space-y-4 py-5 pb-28 sm:py-6 lg:pb-10"
      aria-busy="true"
      aria-label="Memuat daftar request barang"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <div className="h-3 w-32 animate-pulse rounded-full bg-slate-200 dark:bg-[#1E2732]" />
          <div className="h-7 w-48 animate-pulse rounded-lg bg-slate-200 dark:bg-[#1E2732]" />
        </div>
        <div className="flex items-center gap-2">
          <div className="h-9 w-24 animate-pulse rounded-full bg-slate-200 dark:bg-[#1E2732]" />
          <div className="h-9 w-20 animate-pulse rounded-full bg-slate-200 dark:bg-[#1E2732]" />
          <div className="h-9 w-9 animate-pulse rounded-full bg-slate-200 dark:bg-[#1E2732]" />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
        {[0, 1, 2, 3].map((idx) => (
          <div
            key={idx}
            className="flex items-center justify-between rounded-2xl border border-black/[0.06] bg-white p-3.5 dark:border-white/[0.08] dark:bg-[#141B22]"
          >
            <div className="space-y-1.5">
              <div className="h-2.5 w-16 animate-pulse rounded bg-slate-200 dark:bg-[#1E2732]" />
              <div className="h-6 w-12 animate-pulse rounded bg-slate-200 dark:bg-[#1E2732]" />
            </div>
            <div className="size-8 animate-pulse rounded-xl bg-slate-200 dark:bg-[#1E2732]" />
          </div>
        ))}
      </div>

      <div className="h-24 animate-pulse rounded-2xl border border-black/[0.06] bg-white dark:border-white/[0.08] dark:bg-[#141B22]" />

      <div className="overflow-hidden rounded-3xl border border-black/[0.06] bg-white dark:border-white/[0.08] dark:bg-[#141B22]">
        <div className="h-10 border-b border-black/[0.06] bg-[#F7F8FA] dark:border-white/[0.08] dark:bg-[#171F28]" />
        <div className="divide-y divide-black/[0.06] dark:divide-white/[0.08]">
          {Array.from({ length: 8 }, (_, idx) => (
            <div key={idx} className="flex items-center gap-3 px-4 py-3">
              <div className="size-4 animate-pulse rounded bg-slate-200 dark:bg-[#1E2732]" />
              <div className="flex-1 space-y-1.5">
                <div className="h-3.5 w-1/3 animate-pulse rounded bg-slate-200 dark:bg-[#1E2732]" />
                <div className="h-2.5 w-1/2 animate-pulse rounded bg-slate-200/70 dark:bg-[#171F28]" />
              </div>
              <div className="hidden h-5 w-20 animate-pulse rounded-full bg-slate-200 sm:block dark:bg-[#1E2732]" />
              <div className="h-6 w-24 animate-pulse rounded-full bg-slate-200/80 dark:bg-[#171F28]" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

interface KpiCardProps {
  label: string;
  value: number;
  icon: ComponentType<{ className?: string }>;
  tone: 'accent' | 'warning' | 'success' | 'danger';
  index: number;
  active: boolean;
  onClick: () => void;
}

const KPI_ICON_TONES: Record<KpiCardProps['tone'], string> = {
  accent: 'bg-[#F5C242]/15 text-[#B8890D] dark:bg-[#F5C242]/15 dark:text-[#F5C242]',
  warning: 'bg-amber-500/12 text-amber-700 dark:bg-amber-400/12 dark:text-amber-300',
  success: 'bg-emerald-500/10 text-emerald-600 dark:bg-emerald-400/12 dark:text-emerald-300',
  danger: 'bg-rose-500/10 text-rose-600 dark:bg-rose-400/12 dark:text-rose-300',
};

function KpiCard({ label, value, icon: Icon, tone, index, active, onClick }: KpiCardProps) {
  return (
    <motion.button
      type="button"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      whileTap={{ scale: 0.98 }}
      transition={{ duration: 0.28, delay: 0.03 + index * 0.03, ease: EASE_OUT }}
      onClick={onClick}
      aria-pressed={active}
      className={`flex w-full cursor-pointer items-center justify-between gap-2.5 rounded-2xl border px-3.5 py-2.5 text-left transition-all duration-200 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C242]/60 sm:px-4 sm:py-3 ${
        active
          ? 'border-[#F5C242] bg-[#F5C242]/[0.06] ring-2 ring-[#F5C242]/20 dark:border-[#F5C242] dark:bg-[#F5C242]/[0.08]'
          : 'border-black/[0.06] bg-white dark:border-white/[0.08] dark:bg-[#141B22]'
      }`}
    >
      <div className="min-w-0">
        <p className="truncate text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400">
          {label}
        </p>
        <motion.p
          key={`${label}-${value}`}
          initial={{ opacity: 0.5, y: 3 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2, ease: EASE_OUT }}
          className={`mt-0.5 font-mono text-lg font-bold leading-tight tabular-nums sm:text-xl ${
            tone === 'accent'
              ? 'text-[#B8890D] dark:text-[#F5C242]'
              : 'text-[#141A21] dark:text-white'
          }`}
        >
          {value}
        </motion.p>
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

function StatusBadge({ status, compact = false }: { status: RequestStatus; compact?: boolean }) {
  const sizeClass = compact ? 'px-2 py-0.5 text-[10px]' : 'px-2.5 py-0.5 text-[11px]';
  const iconClass = compact ? 'size-2.5' : 'size-3';

  if (status === 'pending') {
    return (
      <span
        className={`inline-flex shrink-0 items-center gap-1 rounded-full border border-amber-500/25 bg-amber-500/12 font-bold leading-none text-amber-700 dark:border-amber-400/25 dark:bg-amber-400/12 dark:text-amber-300 ${sizeClass}`}
      >
        <Clock className={iconClass} />
        <span>Menunggu</span>
      </span>
    );
  }
  if (status === 'approved') {
    return (
      <span
        className={`inline-flex shrink-0 items-center gap-1 rounded-full border border-emerald-500/25 bg-emerald-500/10 font-bold leading-none text-emerald-700 dark:border-emerald-400/25 dark:bg-emerald-500/15 dark:text-emerald-300 ${sizeClass}`}
      >
        <CheckCircle2 className={iconClass} />
        <span>Diterima</span>
      </span>
    );
  }
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 rounded-full border border-rose-500/25 bg-rose-500/10 font-bold leading-none text-rose-700 dark:border-rose-400/25 dark:bg-rose-500/15 dark:text-rose-300 ${sizeClass}`}
    >
      <XCircle className={iconClass} />
      <span>Ditolak</span>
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

interface RequestRowProps {
  req: ProductRequest;
  index: number;
  selected: boolean;
  density: DensityMode;
  duplicateCount: number;
  nowTs: number;
  busyId: string | null;
  onToggleSelect: (id: string) => void;
  onOpenDetail: (id: string) => void;
  onDecide: (req: ProductRequest, nextStatus: 'approved' | 'rejected', isEdit: boolean) => void;
  onRequestDelete: (req: ProductRequest) => void;
}

function RequestTableRow({
  req,
  index,
  selected,
  density,
  duplicateCount,
  nowTs,
  busyId,
  onToggleSelect,
  onOpenDetail,
  onDecide,
  onRequestDelete,
}: RequestRowProps) {
  const isPending = req.status === 'pending';
  const productName = getProductName(req);
  const category = getCategoryName(req);
  const notes = typeof req.notes === 'string' && req.notes.trim() ? req.notes.trim() : null;
  const adminNote =
    typeof req.admin_note === 'string' && req.admin_note.trim() ? req.admin_note.trim() : null;
  const rel = formatRelativeTime(req.created_at, nowTs);
  const isBusy = busyId === req.id;
  const padY = density === 'compact' ? 'py-2' : 'py-3';

  return (
    <motion.tr
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18, delay: Math.min(index * 0.015, 0.12), ease: EASE_OUT }}
      onClick={() => onOpenDetail(req.id)}
      className={`group cursor-pointer transition-colors ${
        selected
          ? 'bg-[#F5C242]/[0.08] hover:bg-[#F5C242]/[0.12] dark:bg-[#F5C242]/[0.1] dark:hover:bg-[#F5C242]/[0.14]'
          : 'hover:bg-[#F7F8FA]/90 dark:hover:bg-[#171F28]/90'
      }`}
    >
      {/* Checkbox + indikator pending */}
      <td
        onClick={(e) => e.stopPropagation()}
        className={`w-10 border-l-2 pl-4 pr-2 align-middle ${padY} ${
          isPending ? 'border-l-[#F5C242]' : 'border-l-transparent'
        }`}
      >
        <input
          type="checkbox"
          checked={selected}
          onChange={() => onToggleSelect(req.id)}
          aria-label={`Pilih request ${productName}`}
          className="size-3.5 cursor-pointer align-middle accent-[#F5C242]"
        />
      </td>

      {/* Barang & catatan pelanggan */}
      <td className={`max-w-[340px] px-3 align-middle ${padY}`}>
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onOpenDetail(req.id);
              }}
              className="truncate text-left font-display text-xs font-bold tracking-tight text-[#141A21] transition-colors group-hover:text-[#B8890D] focus-visible:outline-none focus-visible:underline sm:text-[13px] dark:text-white dark:group-hover:text-[#F5C242]"
            >
              {productName}
            </button>
            {duplicateCount > 1 && (
              <span
                title={`Diminta ${duplicateCount} kali`}
                className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-[#F5C242]/20 px-1.5 py-0.5 font-mono text-[9.5px] font-bold leading-none tabular-nums text-[#8F6907] dark:bg-[#F5C242]/18 dark:text-[#F5C242]"
              >
                <Flame className="size-2.5" />
                {duplicateCount}x
              </span>
            )}
            {category && (
              <span className="inline-flex shrink-0 items-center rounded-full border border-black/[0.06] bg-[#F7F8FA] px-1.5 py-0.5 text-[9.5px] font-medium leading-none text-slate-600 lg:hidden dark:border-white/[0.08] dark:bg-[#1E2732] dark:text-slate-300">
                {category}
              </span>
            )}
          </div>
          {notes && (
            <p
              title={notes}
              className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400"
            >
              {notes}
            </p>
          )}
        </div>
      </td>

      {/* Kategori (desktop lg+) */}
      <td className={`hidden w-32 px-3 align-middle lg:table-cell ${padY}`}>
        {category ? (
          <span className="inline-flex max-w-full items-center gap-1 rounded-full border border-black/[0.06] bg-[#F7F8FA] px-2 py-0.5 text-[10.5px] font-medium text-slate-600 dark:border-white/[0.08] dark:bg-[#1E2732] dark:text-slate-300">
            <Tag className="size-2.5 shrink-0 text-[#B8890D] dark:text-[#F5C242]" />
            <span className="truncate">{category}</span>
          </span>
        ) : (
          <span className="text-[11px] text-slate-400 dark:text-slate-500">—</span>
        )}
      </td>

      {/* Status & catatan admin singkat */}
      <td className={`max-w-[230px] px-3 align-middle ${padY}`}>
        <div className="flex flex-col items-start gap-1">
          <StatusBadge status={req.status} compact />
          {adminNote && (
            <p
              title={adminNote}
              className="w-full truncate text-[10.5px] text-slate-500 dark:text-slate-400"
            >
              {adminNote}
            </p>
          )}
        </div>
      </td>

      {/* Waktu */}
      <td className={`w-36 whitespace-nowrap px-3 align-middle ${padY}`}>
        <div className="font-mono text-[11px] tabular-nums text-[#141A21] dark:text-slate-200">
          {formatCompactDate(req.created_at)}
        </div>
        {rel && (
          <div className="font-mono text-[10px] tabular-nums text-slate-400 dark:text-slate-500">
            {rel}
          </div>
        )}
      </td>

      {/* Aksi */}
      <td
        onClick={(e) => e.stopPropagation()}
        className={`w-40 whitespace-nowrap pl-2 pr-4 text-right align-middle ${padY}`}
      >
        <div className="inline-flex items-center justify-end gap-1">
          {isPending ? (
            <>
              <motion.button
                type="button"
                whileTap={{ scale: 0.95 }}
                disabled={isBusy}
                onClick={() => onDecide(req, 'approved', false)}
                title="Terima request"
                aria-label={`Terima ${productName}`}
                className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-full bg-[#F5C242] px-2.5 text-[11px] font-bold text-[#141A21] transition-colors hover:bg-[#E8B32E] disabled:opacity-45"
              >
                <Check className="size-3 stroke-[2.5]" />
                <span>Terima</span>
              </motion.button>
              <motion.button
                type="button"
                whileTap={{ scale: 0.95 }}
                disabled={isBusy}
                onClick={() => onDecide(req, 'rejected', false)}
                title="Tolak request"
                aria-label={`Tolak ${productName}`}
                className="grid size-7 cursor-pointer place-items-center rounded-full border border-rose-500/25 bg-rose-500/[0.08] text-rose-600 transition-colors hover:bg-rose-600 hover:text-white disabled:opacity-45 dark:border-rose-400/25 dark:bg-rose-500/12 dark:text-rose-300 dark:hover:bg-rose-600 dark:hover:text-white"
              >
                <X className="size-3.5" />
              </motion.button>
            </>
          ) : (
            <button
              type="button"
              disabled={isBusy}
              onClick={() =>
                onDecide(req, req.status === 'rejected' ? 'rejected' : 'approved', true)
              }
              title="Ubah keputusan atau alasan"
              aria-label={`Ubah keputusan ${productName}`}
              className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-full border border-black/[0.08] bg-white px-2.5 text-[10.5px] font-semibold text-slate-600 transition-colors hover:border-[#F5C242] hover:text-[#141A21] disabled:opacity-45 dark:border-white/[0.08] dark:bg-[#1E2732] dark:text-slate-300 dark:hover:border-[#F5C242] dark:hover:text-white"
            >
              <Pencil className="size-3" />
              <span>Ubah</span>
            </button>
          )}
          <button
            type="button"
            disabled={isBusy}
            onClick={() => onRequestDelete(req)}
            title="Hapus request"
            aria-label={`Hapus ${productName}`}
            className="grid size-7 cursor-pointer place-items-center rounded-full text-slate-400 transition-colors hover:bg-rose-500/10 hover:text-rose-600 disabled:opacity-45 dark:text-slate-500 dark:hover:bg-rose-500/15 dark:hover:text-rose-400"
          >
            {isBusy ? (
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

function RequestMobileRow({
  req,
  index,
  selected,
  density,
  duplicateCount,
  nowTs,
  busyId,
  onToggleSelect,
  onOpenDetail,
  onDecide,
  onRequestDelete,
}: RequestRowProps) {
  const isPending = req.status === 'pending';
  const productName = getProductName(req);
  const category = getCategoryName(req);
  const notes = typeof req.notes === 'string' && req.notes.trim() ? req.notes.trim() : null;
  const adminNote =
    typeof req.admin_note === 'string' && req.admin_note.trim() ? req.admin_note.trim() : null;
  const rel = formatRelativeTime(req.created_at, nowTs);
  const isBusy = busyId === req.id;

  return (
    <motion.div
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18, delay: Math.min(index * 0.015, 0.12), ease: EASE_OUT }}
      onClick={() => onOpenDetail(req.id)}
      className={`cursor-pointer border-l-2 px-3.5 transition-colors ${
        density === 'compact' ? 'py-2.5' : 'py-3.5'
      } ${
        isPending ? 'border-l-[#F5C242]' : 'border-l-transparent'
      } ${
        selected
          ? 'bg-[#F5C242]/[0.08] dark:bg-[#F5C242]/[0.1]'
          : 'hover:bg-[#F7F8FA]/80 dark:hover:bg-[#171F28]/80'
      }`}
    >
      <div className="flex items-start gap-2.5">
        <div
          onClick={(e) => e.stopPropagation()}
          className="pt-0.5"
        >
          <input
            type="checkbox"
            checked={selected}
            onChange={() => onToggleSelect(req.id)}
            aria-label={`Pilih request ${productName}`}
            className="size-3.5 cursor-pointer accent-[#F5C242]"
          />
        </div>

        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-start justify-between gap-2">
            <div className="flex min-w-0 flex-wrap items-center gap-1.5">
              <span className="truncate font-display text-xs font-bold tracking-tight text-[#141A21] dark:text-white">
                {productName}
              </span>
              {duplicateCount > 1 && (
                <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-[#F5C242]/20 px-1.5 py-0.5 font-mono text-[9.5px] font-bold leading-none tabular-nums text-[#8F6907] dark:text-[#F5C242]">
                  <Flame className="size-2.5" />
                  {duplicateCount}x
                </span>
              )}
            </div>
            <StatusBadge status={req.status} compact />
          </div>

          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10.5px] text-slate-500 dark:text-slate-400">
            {category && (
              <span className="inline-flex items-center gap-1 font-medium text-slate-600 dark:text-slate-300">
                <Tag className="size-2.5 text-[#B8890D] dark:text-[#F5C242]" />
                {category}
              </span>
            )}
            <span className="font-mono tabular-nums">
              {formatCompactDate(req.created_at)}
              {rel ? ` · ${rel}` : ''}
            </span>
          </div>

          {notes && (
            <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">{notes}</p>
          )}
          {adminNote && (
            <p className="truncate text-[10.5px] text-slate-600 dark:text-slate-300">
              <span className="font-semibold">Admin:</span> {adminNote}
            </p>
          )}

          <div
            onClick={(e) => e.stopPropagation()}
            className="flex items-center justify-end gap-1.5 pt-1"
          >
            {isPending ? (
              <>
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.95 }}
                  disabled={isBusy}
                  onClick={() => onDecide(req, 'approved', false)}
                  className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-full bg-[#F5C242] px-3 text-[11px] font-bold text-[#141A21] hover:bg-[#E8B32E] disabled:opacity-45"
                >
                  <Check className="size-3 stroke-[2.5]" />
                  <span>Terima</span>
                </motion.button>
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.95 }}
                  disabled={isBusy}
                  onClick={() => onDecide(req, 'rejected', false)}
                  className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-full border border-rose-500/25 bg-rose-500/[0.08] px-2.5 text-[11px] font-semibold text-rose-600 hover:bg-rose-600 hover:text-white disabled:opacity-45 dark:border-rose-400/25 dark:text-rose-300"
                >
                  <X className="size-3" />
                  <span>Tolak</span>
                </motion.button>
              </>
            ) : (
              <button
                type="button"
                disabled={isBusy}
                onClick={() =>
                  onDecide(req, req.status === 'rejected' ? 'rejected' : 'approved', true)
                }
                className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-full border border-black/[0.08] bg-white px-2.5 text-[10.5px] font-semibold text-slate-600 dark:border-white/[0.08] dark:bg-[#1E2732] dark:text-slate-300"
              >
                <Pencil className="size-3" />
                <span>Ubah</span>
              </button>
            )}
            <button
              type="button"
              disabled={isBusy}
              onClick={() => onRequestDelete(req)}
              aria-label={`Hapus ${productName}`}
              className="grid size-7 cursor-pointer place-items-center rounded-full text-rose-500 hover:bg-rose-500/10 disabled:opacity-45 dark:text-rose-400"
            >
              {isBusy ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Trash2 className="size-3.5" />
              )}
            </button>
          </div>
        </div>
      </div>
    </motion.div>
  );
}

interface DetailModalProps {
  request: ProductRequest;
  currentIndex: number;
  totalCount: number;
  duplicateCount: number;
  copied: boolean;
  busy: boolean;
  keyboardEnabled: boolean;
  onClose: () => void;
  onPrev: () => void;
  onNext: () => void;
  onCopyName: (req: ProductRequest) => void;
  onDecide: (req: ProductRequest, nextStatus: 'approved' | 'rejected', isEdit: boolean) => void;
  onReopen: (req: ProductRequest) => void;
  onRequestDelete: (req: ProductRequest) => void;
}

function DetailModal({
  request,
  currentIndex,
  totalCount,
  duplicateCount,
  copied,
  busy,
  keyboardEnabled,
  onClose,
  onPrev,
  onNext,
  onCopyName,
  onDecide,
  onReopen,
  onRequestDelete,
}: DetailModalProps) {
  const titleId = useId();
  const productName = getProductName(request);
  const category = getCategoryName(request);
  const notes = typeof request.notes === 'string' && request.notes.trim() ? request.notes.trim() : null;
  const adminNote =
    typeof request.admin_note === 'string' && request.admin_note.trim()
      ? request.admin_note.trim()
      : null;
  const hasNav = currentIndex >= 0 && totalCount > 1;
  const isPending = request.status === 'pending';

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
        transition={{ duration: 0.22, ease: EASE_OUT }}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-3xl border border-black/[0.08] bg-white dark:border-white/[0.1] dark:bg-[#141B22]"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-black/[0.06] px-5 py-4 dark:border-white/[0.08]">
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <StatusBadge status={request.status} compact />
              {category && (
                <span className="inline-flex items-center gap-1 rounded-full border border-black/[0.06] bg-[#F7F8FA] px-2 py-0.5 text-[10px] font-medium text-slate-600 dark:border-white/[0.08] dark:bg-[#1E2732] dark:text-slate-300">
                  <Tag className="size-2.5 text-[#B8890D] dark:text-[#F5C242]" />
                  {category}
                </span>
              )}
              {duplicateCount > 1 && (
                <span className="inline-flex items-center gap-0.5 rounded-full bg-[#F5C242]/20 px-2 py-0.5 font-mono text-[10px] font-bold tabular-nums text-[#8F6907] dark:text-[#F5C242]">
                  <Flame className="size-2.5" />
                  Diminta {duplicateCount}x
                </span>
              )}
            </div>
            <h2
              id={titleId}
              className="font-display text-lg font-bold leading-snug tracking-tight text-[#141A21] wrap-break-word dark:text-white"
            >
              {productName}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup detail request"
            className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-full border border-black/[0.08] text-slate-500 transition-colors hover:bg-[#F7F8FA] hover:text-[#141A21] dark:border-white/[0.08] dark:text-slate-400 dark:hover:bg-[#1E2732] dark:hover:text-white"
          >
            <X className="size-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-3.5 overflow-y-auto px-5 py-4">
          <div className="grid grid-cols-1 gap-2 rounded-2xl border border-black/[0.06] bg-[#F7F8FA] p-3 text-xs sm:grid-cols-2 dark:border-white/[0.08] dark:bg-[#171F28]">
            <div className="space-y-0.5">
              <p className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400">
                <Calendar className="size-3" /> Tanggal Masuk
              </p>
              <p className="font-mono font-semibold tabular-nums text-[#141A21] dark:text-white">
                {formatFullDateTime(request.created_at)}
              </p>
            </div>
            <div className="space-y-0.5">
              <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400">
                Tanggal Keputusan
              </p>
              <p className="font-mono font-semibold tabular-nums text-[#141A21] dark:text-white">
                {request.reviewed_at ? formatFullDateTime(request.reviewed_at) : 'Belum diputuskan'}
              </p>
            </div>
          </div>

          <div className="space-y-1.5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400">
              Catatan Pelanggan
            </p>
            <div className="rounded-2xl border border-black/[0.06] bg-[#F7F8FA] px-3.5 py-2.5 text-xs leading-relaxed text-[#141A21] wrap-break-word dark:border-white/[0.08] dark:bg-[#171F28] dark:text-slate-200">
              {notes || (
                <span className="italic text-slate-400 dark:text-slate-500">
                  Tidak ada catatan tambahan dari pelanggan.
                </span>
              )}
            </div>
          </div>

          {adminNote && (
            <div
              className={`flex items-start gap-2.5 rounded-2xl border p-3.5 text-xs leading-relaxed ${
                request.status === 'approved'
                  ? 'border-emerald-500/25 bg-emerald-500/[0.08] text-emerald-900 dark:border-emerald-400/25 dark:bg-emerald-500/12 dark:text-emerald-200'
                  : 'border-rose-500/25 bg-rose-500/[0.08] text-rose-900 dark:border-rose-400/25 dark:bg-rose-500/12 dark:text-rose-200'
              }`}
            >
              <MessageSquareText className="mt-0.5 size-4 shrink-0" />
              <div className="min-w-0 flex-1 wrap-break-word">
                <p className="font-bold">Catatan Keputusan Admin</p>
                <p className="mt-0.5">{adminNote}</p>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => onCopyName(request)}
              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border border-black/[0.08] bg-white px-3 text-xs font-semibold text-[#141A21] transition-colors hover:border-[#F5C242] dark:border-white/[0.08] dark:bg-[#1E2732] dark:text-white"
            >
              {copied ? (
                <Check className="size-3.5 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <Copy className="size-3.5 text-slate-500 dark:text-slate-400" />
              )}
              <span>{copied ? 'Nama Barang Disalin' : 'Salin Nama Barang'}</span>
            </button>

            {hasNav && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={onPrev}
                  aria-label="Request sebelumnya"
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
                  aria-label="Request berikutnya"
                  className="grid size-7 cursor-pointer place-items-center rounded-full border border-black/[0.08] bg-white text-[#141A21] hover:border-[#F5C242] dark:border-white/[0.08] dark:bg-[#1E2732] dark:text-white"
                >
                  <ChevronRight className="size-3.5" />
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-black/[0.06] bg-[#F7F8FA]/80 px-5 py-3 dark:border-white/[0.08] dark:bg-[#0F1419]/80">
          <button
            type="button"
            disabled={busy}
            onClick={() => onRequestDelete(request)}
            className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-full border border-rose-500/20 bg-rose-500/[0.07] px-3 text-xs font-semibold text-rose-600 transition-colors hover:bg-rose-500/15 disabled:opacity-45 dark:border-rose-400/20 dark:text-rose-400"
          >
            <Trash2 className="size-3.5" />
            <span>Hapus</span>
          </button>

          <div className="flex flex-wrap items-center gap-2">
            {isPending ? (
              <>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onDecide(request, 'rejected', false)}
                  className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-full border border-rose-500/30 bg-white px-3.5 text-xs font-semibold text-rose-600 hover:bg-rose-600 hover:text-white disabled:opacity-45 dark:border-rose-400/30 dark:bg-[#1E2732] dark:text-rose-300 dark:hover:bg-rose-600 dark:hover:text-white"
                >
                  <XCircle className="size-3.5" />
                  <span>Tolak</span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onDecide(request, 'approved', false)}
                  className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-full bg-[#F5C242] px-4 text-xs font-bold text-[#141A21] hover:bg-[#E8B32E] disabled:opacity-45"
                >
                  <CheckCircle2 className="size-3.5" />
                  <span>Terima</span>
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onReopen(request)}
                  className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-full border border-black/[0.08] bg-white px-3 text-xs font-semibold text-[#141A21] hover:border-[#F5C242] disabled:opacity-45 dark:border-white/[0.08] dark:bg-[#1E2732] dark:text-white"
                >
                  {busy ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <Undo2 className="size-3.5" />
                  )}
                  <span>Kembalikan</span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    onDecide(
                      request,
                      request.status === 'rejected' ? 'rejected' : 'approved',
                      true
                    )
                  }
                  className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-full bg-[#F5C242] px-4 text-xs font-bold text-[#141A21] hover:bg-[#E8B32E] disabled:opacity-45"
                >
                  <Pencil className="size-3.5" />
                  <span>Ubah Keputusan</span>
                </button>
              </>
            )}
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}

interface DecisionModalProps {
  state: Exclude<DecisionState, null>;
  adminNote: string;
  submitting: boolean;
  onChangeDecision: (next: 'approved' | 'rejected') => void;
  onChangeNote: (val: string) => void;
  onClose: () => void;
  onSubmit: (e: FormEvent) => void;
}

function DecisionModal({
  state,
  adminNote,
  submitting,
  onChangeDecision,
  onChangeNote,
  onClose,
  onSubmit,
}: DecisionModalProps) {
  const titleId = useId();
  const noteId = useId();
  const isApprove = state.decision === 'approved';
  const chips = isApprove ? APPROVE_CHIPS : REJECT_CHIPS;
  const trimmedLen = adminNote.trim().length;
  const noteValid = trimmedLen >= MIN_NOTE_LENGTH;
  const isBulk = state.mode === 'bulk';
  const heading = isBulk
    ? `${state.requests.length} Request Terpilih`
    : getProductName(state.request);
  const customerNote =
    !isBulk && typeof state.request.notes === 'string' && state.request.notes.trim()
      ? state.request.notes.trim()
      : null;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [submitting, onClose]);

  const handleToggleChip = (chip: string) => {
    if (adminNote.trim() === chip.trim()) {
      onChangeNote('');
    } else {
      onChangeNote(chip);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.18, ease: EASE_OUT }}
      onClick={() => {
        if (!submitting) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F1419]/78 p-4 backdrop-blur-[2px]"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 8 }}
        transition={{ duration: 0.2, ease: EASE_OUT }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md overflow-hidden rounded-3xl border border-black/[0.08] bg-white p-5 sm:p-6 dark:border-white/[0.1] dark:bg-[#141B22]"
      >
        <div className="flex items-start justify-between gap-3 border-b border-black/[0.06] pb-3.5 dark:border-white/[0.08]">
          <div className="min-w-0 space-y-1">
            <div className="inline-flex items-center gap-2">
              <span
                className={`size-1.5 rounded-full ${isApprove ? 'bg-[#F5C242]' : 'bg-rose-500'}`}
                aria-hidden="true"
              />
              <span
                className={`text-[11px] font-semibold uppercase tracking-[0.16em] ${
                  isApprove
                    ? 'text-[#B8890D] dark:text-[#F5C242]'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {state.mode === 'single' && state.isEdit
                  ? 'Ubah Keputusan'
                  : isBulk
                    ? isApprove
                      ? 'Terima Massal'
                      : 'Tolak Massal'
                    : isApprove
                      ? 'Konfirmasi Terima'
                      : 'Konfirmasi Tolak'}
              </span>
            </div>
            <h2
              id={titleId}
              className="font-display text-base font-bold tracking-tight text-[#141A21] wrap-break-word dark:text-white"
            >
              {heading}
            </h2>
          </div>

          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Tutup modal keputusan"
            className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-full border border-black/[0.06] bg-[#F7F8FA] text-slate-600 transition-colors hover:text-[#141A21] disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/[0.08] dark:bg-[#1E2732] dark:text-slate-300 dark:hover:text-white"
          >
            <X className="size-4" />
          </button>
        </div>

        <form onSubmit={onSubmit} className="mt-4 space-y-3.5">
          {/* Switcher Terima / Tolak langsung di dalam modal */}
          <div className="grid grid-cols-2 gap-1.5 rounded-full border border-black/[0.06] bg-[#F7F8FA] p-1 dark:border-white/[0.08] dark:bg-[#0F1419]">
            <button
              type="button"
              disabled={submitting}
              onClick={() => onChangeDecision('approved')}
              className={`inline-flex h-8 cursor-pointer items-center justify-center gap-1.5 rounded-full text-xs font-bold transition-colors ${
                isApprove
                  ? 'bg-[#F5C242] text-[#141A21]'
                  : 'text-slate-600 hover:text-[#141A21] dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              <CheckCircle2 className="size-3.5" />
              <span>Terima</span>
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => onChangeDecision('rejected')}
              className={`inline-flex h-8 cursor-pointer items-center justify-center gap-1.5 rounded-full text-xs font-bold transition-colors ${
                !isApprove
                  ? 'bg-rose-600 text-white'
                  : 'text-slate-600 hover:text-[#141A21] dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              <XCircle className="size-3.5" />
              <span>Tolak</span>
            </button>
          </div>

          {customerNote && (
            <p className="rounded-xl border border-black/[0.06] bg-[#F7F8FA] px-3 py-2 text-[11px] leading-relaxed text-slate-600 wrap-break-word dark:border-white/[0.08] dark:bg-[#171F28] dark:text-slate-300">
              <span className="font-semibold text-[#141A21] dark:text-white">
                Catatan pelanggan:{' '}
              </span>
              {customerNote}
            </p>
          )}

          <div>
            <p className="mb-1.5 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400">
              Alasan Cepat
            </p>
            <div className="flex flex-wrap gap-1.5">
              {chips.map((chip) => {
                const selected = adminNote.trim() === chip.trim();
                return (
                  <motion.button
                    key={chip}
                    type="button"
                    whileTap={{ scale: 0.96 }}
                    onClick={() => handleToggleChip(chip)}
                    className={`cursor-pointer rounded-full border px-2.5 py-1 text-left text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C242]/60 ${
                      selected
                        ? isApprove
                          ? 'border-[#F5C242] bg-[#F5C242] font-semibold text-[#141A21]'
                          : 'border-rose-500 bg-rose-600 font-semibold text-white'
                        : 'border-black/[0.06] bg-[#F7F8FA] text-slate-600 hover:border-black/[0.14] hover:text-[#141A21] dark:border-white/[0.08] dark:bg-[#171F28] dark:text-slate-300 dark:hover:border-white/[0.18] dark:hover:text-white'
                    }`}
                  >
                    {chip}
                  </motion.button>
                );
              })}
            </div>
          </div>

          <div>
            <label
              htmlFor={noteId}
              className="mb-1.5 block text-xs font-semibold text-[#141A21] dark:text-white"
            >
              Alasan Keputusan *{' '}
              <span className="font-normal text-slate-500 dark:text-slate-400">
                (min. {MIN_NOTE_LENGTH} karakter)
              </span>
            </label>
            <textarea
              id={noteId}
              rows={3}
              disabled={submitting}
              value={adminNote}
              onChange={(e) => onChangeNote(e.target.value)}
              placeholder={`Jelaskan alasan kenapa request ini ${isApprove ? 'diterima' : 'ditolak'}…`}
              className="w-full resize-none rounded-2xl border border-black/[0.08] bg-[#F7F8FA] px-3.5 py-2.5 text-xs text-[#141A21] outline-none transition-colors placeholder:text-slate-400 focus:border-[#F5C242] focus:ring-2 focus:ring-[#F5C242]/20 disabled:opacity-60 sm:text-sm dark:border-white/[0.08] dark:bg-[#171F28] dark:text-white dark:placeholder:text-slate-500 dark:focus:border-[#F5C242]"
            />
            <div className="mt-1 flex items-center justify-between text-[11px]">
              <span
                className={`font-medium ${
                  noteValid
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-amber-600 dark:text-amber-400'
                }`}
              >
                {noteValid ? 'Alasan siap dikirim' : 'Lengkapi alasan terlebih dahulu'}
              </span>
              <span className="font-mono font-semibold tabular-nums text-slate-500 dark:text-slate-400">
                {trimmedLen}/{MIN_NOTE_LENGTH}
              </span>
            </div>
          </div>

          <div className="flex flex-col-reverse gap-2 border-t border-black/[0.06] pt-3.5 sm:flex-row sm:justify-end dark:border-white/[0.08]">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="h-9 cursor-pointer rounded-full border border-black/[0.08] bg-white px-4 text-xs font-semibold text-[#141A21] transition-colors hover:bg-[#F7F8FA] disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/[0.08] dark:bg-[#1E2732] dark:text-white dark:hover:bg-[#263140]"
            >
              Batal
            </button>
            <motion.button
              type="submit"
              whileTap={submitting || !noteValid ? undefined : { scale: 0.97 }}
              disabled={submitting || !noteValid}
              className={`inline-flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-full px-5 text-xs font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
                isApprove
                  ? 'bg-[#F5C242] text-[#141A21] hover:bg-[#E8B32E]'
                  : 'bg-rose-600 text-white hover:bg-rose-700'
              }`}
            >
              {submitting ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : isApprove ? (
                <CheckCircle2 className="size-3.5" />
              ) : (
                <XCircle className="size-3.5" />
              )}
              <span>
                {submitting
                  ? 'Menyimpan…'
                  : isBulk
                    ? `Simpan (${state.requests.length})`
                    : `Konfirmasi ${isApprove ? 'Terima' : 'Tolak'}`}
              </span>
            </motion.button>
          </div>
        </form>
      </motion.div>
    </motion.div>
  );
}

interface DeleteModalProps {
  target: Exclude<DeleteTarget, null>;
  deleting: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

function DeleteConfirmModal({ target, deleting, onCancel, onConfirm }: DeleteModalProps) {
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
          <div className="min-w-0 space-y-1">
            <h2
              id={titleId}
              className="font-display text-base font-bold tracking-tight text-[#141A21] dark:text-white"
            >
              {isBulk ? `Hapus ${target.requests.length} request?` : 'Hapus request ini?'}
            </h2>
            <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              {isBulk ? (
                <>
                  Sebanyak{' '}
                  <strong className="font-mono font-bold text-[#141A21] dark:text-slate-200">
                    {target.requests.length}
                  </strong>{' '}
                  request terpilih akan dihapus permanen.
                </>
              ) : (
                <>
                  Request{' '}
                  <strong className="font-semibold text-[#141A21] dark:text-slate-200">
                    &ldquo;{getProductName(target.request)}&rdquo;
                  </strong>{' '}
                  akan dihapus permanen.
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

export function AdminProductRequestsView() {
  const { user } = useAuth();
  const toast = useToast();
  const toastRef = useRef(toast);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const mountedRef = useRef(true);
  const requestIdRef = useRef(0);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const realtimeDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // null = belum pernah berhasil dimuat (membedakan error awal vs data benar-benar kosong)
  const [requests, setRequests] = useState<ProductRequest[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [realtimeLive, setRealtimeLive] = useState(false);
  const [nowTs, setNowTs] = useState(0);
  const [lastUpdatedTs, setLastUpdatedTs] = useState<number | null>(null);

  // Filters, sorting, pagination & density
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<FilterStatus>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [sortBy, setSortBy] = useState<SortOption>('newest');
  const [density, setDensity] = useState<DensityMode>('compact');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(PAGE_SIZE_OPTIONS[0]);

  // Selection & modals
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [decisionState, setDecisionState] = useState<DecisionState>(null);
  const [adminNote, setAdminNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget>(null);
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const searchId = useId();
  const categoryId = useId();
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
      // abaikan jika storage tidak tersedia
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
      if (realtimeDebounceRef.current) clearTimeout(realtimeDebounceRef.current);
    };
  }, []);

  const anyModalOpen = detailId !== null || decisionState !== null || deleteTarget !== null;

  useEffect(() => {
    if (!anyModalOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [anyModalOpen]);

  const loadRequests = useCallback(
    async (isRefresh: boolean, options?: { silent?: boolean }) => {
      const reqId = ++requestIdRef.current;
      const silent = Boolean(options?.silent);
      if (isRefresh && !silent) setRefreshing(true);
      if (!silent) setError(null);

      try {
        const supabase = createClient();
        const { data, error: fetchError } = await supabase
          .from('product_requests')
          .select('*')
          .order('created_at', { ascending: false });

        if (fetchError) throw fetchError;
        if (!mountedRef.current || reqId !== requestIdRef.current) return;
        const ts = Date.now();
        setRequests(Array.isArray(data) ? (data as ProductRequest[]) : []);
        setNowTs(ts);
        setLastUpdatedTs(ts);
        setError(null);
      } catch (e) {
        if (!mountedRef.current || reqId !== requestIdRef.current) return;
        if (!silent) {
          const msg = formatErrorMessage(e, 'Gagal memuat daftar request');
          setError(msg);
          toastRef.current.error(msg);
        }
      } finally {
        if (!mountedRef.current || reqId !== requestIdRef.current) return;
        setLoading(false);
        setRefreshing(false);
      }
    },
    []
  );

  useEffect(() => {
    void loadRequests(false);
  }, [loadRequests]);

  // Realtime listener opsional dengan degradasi aman
  useEffect(() => {
    let supabase: ReturnType<typeof createClient> | null = null;
    let channel: ReturnType<ReturnType<typeof createClient>['channel']> | null = null;

    try {
      supabase = createClient();
      channel = supabase
        .channel('admin-product-requests-live')
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'product_requests' },
          () => {
            if (!mountedRef.current) return;
            if (realtimeDebounceRef.current) clearTimeout(realtimeDebounceRef.current);
            realtimeDebounceRef.current = setTimeout(() => {
              if (!mountedRef.current) return;
              void loadRequests(true, { silent: true });
            }, 400);
          }
        )
        .subscribe((status) => {
          if (!mountedRef.current) return;
          setRealtimeLive(status === 'SUBSCRIBED');
        });
    } catch {
      setRealtimeLive(false);
    }

    return () => {
      if (realtimeDebounceRef.current) clearTimeout(realtimeDebounceRef.current);
      if (supabase && channel) {
        try {
          void supabase.removeChannel(channel);
        } catch {
          // abaikan saat unmount
        }
      }
    };
  }, [loadRequests]);

  const list = useMemo(() => requests ?? [], [requests]);

  const summary = useMemo(() => {
    let pending = 0;
    let approved = 0;
    let rejected = 0;
    for (const r of list) {
      if (r.status === 'pending') pending += 1;
      else if (r.status === 'approved') approved += 1;
      else if (r.status === 'rejected') rejected += 1;
    }
    return { total: list.length, pending, approved, rejected };
  }, [list]);

  const categories = useMemo(() => {
    const seen = new Set<string>();
    const result: string[] = [];
    for (const r of list) {
      const cat = getCategoryName(r);
      if (cat && !seen.has(cat.toLowerCase())) {
        seen.add(cat.toLowerCase());
        result.push(cat);
      }
    }
    return result.sort((a, b) => a.localeCompare(b, 'id'));
  }, [list]);

  const { duplicateMap, topDuplicate } = useMemo(() => {
    const counts = new Map<string, number>();
    const labels = new Map<string, string>();
    for (const r of list) {
      const norm = normalizeProductName(r.product_name);
      if (!norm) continue;
      counts.set(norm, (counts.get(norm) ?? 0) + 1);
      if (!labels.has(norm)) labels.set(norm, getProductName(r));
    }

    let bestKey = '';
    let bestCount = 0;
    counts.forEach((count, key) => {
      if (count > bestCount) {
        bestCount = count;
        bestKey = key;
      }
    });

    return {
      duplicateMap: counts,
      topDuplicate:
        bestCount >= 2 ? { label: labels.get(bestKey) ?? bestKey, count: bestCount } : null,
    };
  }, [list]);

  const matchesSearchAndCategory = useMemo(() => {
    const q = query.trim().toLowerCase();
    const targetCat = categoryFilter.toLowerCase();
    return list.filter((r) => {
      if (categoryFilter !== 'ALL' && (getCategoryName(r) ?? '').toLowerCase() !== targetCat) {
        return false;
      }
      if (!q) return true;
      const hay = `${r.product_name ?? ''} ${r.category ?? ''} ${r.notes ?? ''} ${
        r.admin_note ?? ''
      }`.toLowerCase();
      return hay.includes(q);
    });
  }, [list, query, categoryFilter]);

  const statusCounts = useMemo<Record<FilterStatus, number>>(() => {
    const counts: Record<FilterStatus, number> = {
      all: 0,
      pending: 0,
      approved: 0,
      rejected: 0,
    };
    for (const r of matchesSearchAndCategory) {
      counts.all += 1;
      if (r.status === 'pending' || r.status === 'approved' || r.status === 'rejected') {
        counts[r.status] += 1;
      }
    }
    return counts;
  }, [matchesSearchAndCategory]);

  const filtered = useMemo(() => {
    const items =
      filter === 'all'
        ? [...matchesSearchAndCategory]
        : matchesSearchAndCategory.filter((r) => r.status === filter);

    items.sort((a, b) => {
      if (sortBy === 'newest') {
        return getTimestamp(b.created_at) - getTimestamp(a.created_at);
      }
      if (sortBy === 'oldest') {
        return getTimestamp(a.created_at) - getTimestamp(b.created_at);
      }
      if (sortBy === 'pending_first') {
        const rankDiff = (STATUS_RANK[a.status] ?? 9) - (STATUS_RANK[b.status] ?? 9);
        if (rankDiff !== 0) return rankDiff;
        return getTimestamp(b.created_at) - getTimestamp(a.created_at);
      }
      if (sortBy === 'demand_desc') {
        const aCount = duplicateMap.get(normalizeProductName(a.product_name)) ?? 1;
        const bCount = duplicateMap.get(normalizeProductName(b.product_name)) ?? 1;
        if (bCount !== aCount) return bCount - aCount;
        return getTimestamp(b.created_at) - getTimestamp(a.created_at);
      }
      if (sortBy === 'category_asc') {
        const catDiff = (getCategoryName(a) ?? 'zzz').localeCompare(
          getCategoryName(b) ?? 'zzz',
          'id'
        );
        if (catDiff !== 0) return catDiff;
        return getProductName(a).localeCompare(getProductName(b), 'id');
      }
      if (sortBy === 'name_desc') {
        const nameDiff = getProductName(b).localeCompare(getProductName(a), 'id');
        if (nameDiff !== 0) return nameDiff;
        return getTimestamp(b.created_at) - getTimestamp(a.created_at);
      }
      const nameDiff = getProductName(a).localeCompare(getProductName(b), 'id');
      if (nameDiff !== 0) return nameDiff;
      return getTimestamp(b.created_at) - getTimestamp(a.created_at);
    });

    return items;
  }, [matchesSearchAndCategory, filter, sortBy, duplicateMap]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const startIndex = (safePage - 1) * pageSize;
  const paginatedRequests = useMemo(
    () => filtered.slice(startIndex, startIndex + pageSize),
    [filtered, startIndex, pageSize]
  );

  const activeSelectedIds = useMemo(() => {
    if (selectedIds.length === 0 || list.length === 0) return [];
    const valid = new Set(list.map((r) => r.id));
    return selectedIds.filter((id) => valid.has(id));
  }, [list, selectedIds]);

  const selectedSet = useMemo(() => new Set(activeSelectedIds), [activeSelectedIds]);
  const allPageSelected =
    paginatedRequests.length > 0 && paginatedRequests.every((r) => selectedSet.has(r.id));
  const allFilteredSelected =
    filtered.length > 0 && filtered.every((r) => selectedSet.has(r.id));

  const detailIndex = useMemo(() => {
    if (!detailId) return -1;
    return filtered.findIndex((r) => r.id === detailId);
  }, [filtered, detailId]);

  const detailItem = useMemo(() => {
    if (!detailId) return null;
    if (detailIndex >= 0) return filtered[detailIndex] ?? null;
    return list.find((r) => r.id === detailId) ?? null;
  }, [detailId, detailIndex, filtered, list]);

  const hasActiveFilter =
    query.trim().length > 0 ||
    filter !== 'all' ||
    categoryFilter !== 'ALL' ||
    sortBy !== 'newest';

  const handleToggleDensity = useCallback(() => {
    setDensity((prev) => {
      const next: DensityMode = prev === 'compact' ? 'comfortable' : 'compact';
      try {
        window.localStorage.setItem(DENSITY_STORAGE_KEY, next);
      } catch {
        // abaikan jika storage penuh/nonaktif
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
    const pageIds = paginatedRequests.map((r) => r.id);
    if (pageIds.length === 0) return;
    if (allPageSelected) {
      const pageSet = new Set(pageIds);
      setSelectedIds((prev) => prev.filter((id) => !pageSet.has(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...pageIds])));
    }
  }, [paginatedRequests, allPageSelected]);

  const handleSelectAllFiltered = useCallback(() => {
    setSelectedIds(filtered.map((r) => r.id));
  }, [filtered]);

  const handleToggleSortColumn = useCallback((column: 'name' | 'category' | 'date') => {
    setSortBy((prev) => {
      if (column === 'name') return prev === 'name_asc' ? 'name_desc' : 'name_asc';
      if (column === 'category') return prev === 'category_asc' ? 'newest' : 'category_asc';
      return prev === 'newest' ? 'oldest' : 'newest';
    });
    setPage(1);
  }, []);

  const handleToggleKpi = useCallback((next: FilterStatus) => {
    setFilter((prev) => (prev === next ? 'all' : next));
    setPage(1);
  }, []);

  const handleResetFilters = useCallback(() => {
    setQuery('');
    setFilter('all');
    setCategoryFilter('ALL');
    setSortBy('newest');
    setPage(1);
  }, []);

  const openDecisionModal = useCallback(
    (req: ProductRequest, nextStatus: 'approved' | 'rejected', isEdit: boolean) => {
      setDecisionState({ mode: 'single', request: req, decision: nextStatus, isEdit });
      setAdminNote(isEdit ? (req.admin_note ?? '') : '');
    },
    []
  );

  const openBulkDecisionModal = useCallback(
    (nextStatus: 'approved' | 'rejected') => {
      const targets = list.filter((r) => selectedSet.has(r.id));
      if (targets.length === 0) return;
      setDecisionState({ mode: 'bulk', requests: targets, decision: nextStatus });
      setAdminNote('');
    },
    [list, selectedSet]
  );

  const handleChangeModalDecision = useCallback((next: 'approved' | 'rejected') => {
    setDecisionState((prev) => (prev ? { ...prev, decision: next } : null));
    setAdminNote((prevNote) => {
      const trimmed = prevNote.trim();
      const oppositeChips = next === 'approved' ? REJECT_CHIPS : APPROVE_CHIPS;
      return oppositeChips.some((chip) => chip.trim() === trimmed) ? '' : prevNote;
    });
  }, []);

  const closeDecisionModal = useCallback(() => {
    setDecisionState(null);
    setAdminNote('');
  }, []);

  const handleConfirmDecision = useCallback(
    async (e: FormEvent) => {
      e.preventDefault();
      if (!decisionState) return;
      if (!user) {
        toastRef.current.error('Sesi admin tidak ditemukan. Silakan login ulang.');
        return;
      }

      const cleanNote = adminNote.trim();
      if (cleanNote.length < MIN_NOTE_LENGTH) {
        toastRef.current.error(`Alasan keputusan wajib minimal ${MIN_NOTE_LENGTH} karakter`);
        return;
      }

      const reviewedAt = new Date().toISOString();
      const payload = {
        status: decisionState.decision,
        admin_note: cleanNote,
        reviewed_by: user.id,
        reviewed_at: reviewedAt,
      };

      setSubmitting(true);
      try {
        const supabase = createClient();

        if (decisionState.mode === 'single') {
          const targetId = decisionState.request.id;
          const { data: updated, error: updateError } = await supabase
            .from('product_requests')
            .update(payload)
            .eq('id', targetId)
            .select('id')
            .maybeSingle();

          if (updateError) throw updateError;
          if (!updated) {
            throw new Error('Request tidak ditemukan atau izin perubahan ditolak.');
          }
          if (!mountedRef.current) return;

          setRequests((prev) =>
            (prev ?? []).map((item) => (item.id === targetId ? { ...item, ...payload } : item))
          );

          toastRef.current.success(
            decisionState.decision === 'approved'
              ? decisionState.isEdit
                ? 'Keputusan diperbarui menjadi Diterima'
                : 'Request diterima & alasan dikirim'
              : decisionState.isEdit
                ? 'Keputusan diperbarui menjadi Ditolak'
                : 'Request ditolak & alasan dikirim'
          );
          closeDecisionModal();
          return;
        }

        // Mode bulk
        const targets = decisionState.requests;
        const results = await Promise.allSettled(
          targets.map(async (target) => {
            const { data: updated, error: updateError } = await supabase
              .from('product_requests')
              .update(payload)
              .eq('id', target.id)
              .select('id')
              .maybeSingle();
            if (updateError) throw updateError;
            if (!updated) throw new Error('Izin ditolak atau data tidak ada');
            return target.id;
          })
        );
        if (!mountedRef.current) return;

        const okIds = new Set<string>();
        const failedIds: string[] = [];
        results.forEach((res, idx) => {
          if (res.status === 'fulfilled') okIds.add(res.value);
          else failedIds.push(targets[idx].id);
        });

        if (okIds.size > 0) {
          setRequests((prev) =>
            (prev ?? []).map((item) => (okIds.has(item.id) ? { ...item, ...payload } : item))
          );
          toastRef.current.success(
            decisionState.decision === 'approved'
              ? `${okIds.size} request diterima`
              : `${okIds.size} request ditolak`
          );
        }
        if (failedIds.length > 0) {
          toastRef.current.error(`${failedIds.length} request gagal diperbarui`);
          setSelectedIds(failedIds);
        } else {
          setSelectedIds([]);
        }
        closeDecisionModal();
      } catch (err) {
        if (!mountedRef.current) return;
        toastRef.current.error(formatErrorMessage(err, 'Gagal menyimpan keputusan'));
      } finally {
        if (mountedRef.current) setSubmitting(false);
      }
    },
    [decisionState, user, adminNote, closeDecisionModal]
  );

  const handleReopenToPending = useCallback(
    async (req: ProductRequest) => {
      if (!user) {
        toastRef.current.error('Sesi admin tidak ditemukan. Silakan login ulang.');
        return;
      }
      setBusyId(req.id);
      try {
        const supabase = createClient();
        const resetPayload = {
          status: 'pending' as RequestStatus,
          admin_note: null,
          reviewed_by: null,
          reviewed_at: null,
        };
        const { data: updated, error: updateError } = await supabase
          .from('product_requests')
          .update(resetPayload)
          .eq('id', req.id)
          .select('id')
          .maybeSingle();

        if (updateError) throw updateError;
        if (!updated) throw new Error('Request tidak ditemukan atau izin perubahan ditolak.');
        if (!mountedRef.current) return;

        setRequests((prev) =>
          (prev ?? []).map((item) => (item.id === req.id ? { ...item, ...resetPayload } : item))
        );
        toastRef.current.success('Request dikembalikan ke status Menunggu');
      } catch (err) {
        if (!mountedRef.current) return;
        toastRef.current.error(formatErrorMessage(err, 'Gagal mengembalikan status'));
      } finally {
        if (mountedRef.current) setBusyId(null);
      }
    },
    [user]
  );

  const handleRequestBulkDelete = useCallback(() => {
    const targets = list.filter((r) => selectedSet.has(r.id));
    if (targets.length > 0) setDeleteTarget({ mode: 'bulk', requests: targets });
  }, [list, selectedSet]);

  const handleConfirmDelete = useCallback(async () => {
    if (!deleteTarget) return;

    if (deleteTarget.mode === 'single') {
      const target = deleteTarget.request;
      setBusyId(target.id);
      try {
        const supabase = createClient();
        const { data: deleted, error: deleteError } = await supabase
          .from('product_requests')
          .delete()
          .eq('id', target.id)
          .select('id')
          .maybeSingle();

        if (deleteError) throw deleteError;
        if (!deleted) throw new Error('Request tidak ditemukan atau izin hapus ditolak.');
        if (!mountedRef.current) return;

        setRequests((prev) => (prev ?? []).filter((r) => r.id !== target.id));
        setSelectedIds((prev) => prev.filter((id) => id !== target.id));
        if (detailId === target.id) setDetailId(null);
        setDeleteTarget(null);
        toastRef.current.success('Request dihapus');
      } catch (err) {
        if (!mountedRef.current) return;
        toastRef.current.error(formatErrorMessage(err, 'Gagal menghapus request'));
      } finally {
        if (mountedRef.current) setBusyId(null);
      }
      return;
    }

    const targets = deleteTarget.requests;
    setBulkDeleting(true);
    try {
      const supabase = createClient();
      const results = await Promise.allSettled(
        targets.map(async (target) => {
          const { data: deleted, error: deleteError } = await supabase
            .from('product_requests')
            .delete()
            .eq('id', target.id)
            .select('id')
            .maybeSingle();
          if (deleteError) throw deleteError;
          if (!deleted) throw new Error('Izin hapus ditolak');
          return target.id;
        })
      );
      if (!mountedRef.current) return;

      const removedIds = new Set<string>();
      const failedIds: string[] = [];
      results.forEach((res, idx) => {
        if (res.status === 'fulfilled') removedIds.add(res.value);
        else failedIds.push(targets[idx].id);
      });

      setDeleteTarget(null);
      if (detailId && removedIds.has(detailId)) setDetailId(null);

      if (removedIds.size > 0) {
        setRequests((prev) => (prev ?? []).filter((r) => !removedIds.has(r.id)));
        toastRef.current.success(`${removedIds.size} request dihapus`);
      }
      if (failedIds.length > 0) {
        toastRef.current.error(`${failedIds.length} request gagal dihapus`);
        setSelectedIds(failedIds);
      } else {
        setSelectedIds([]);
      }
    } finally {
      if (mountedRef.current) setBulkDeleting(false);
    }
  }, [deleteTarget, detailId]);

  const handleCopyName = useCallback(async (req: ProductRequest) => {
    const ok = await copyTextSafe(getProductName(req));
    if (!ok) {
      toastRef.current.error('Gagal menyalin nama barang');
      return;
    }
    setCopiedId(req.id);
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    copyTimerRef.current = setTimeout(() => setCopiedId(null), 1800);
    toastRef.current.success('Nama barang disalin');
  }, []);

  const handleExportCsv = useCallback(() => {
    const rowsToExport =
      activeSelectedIds.length > 0
        ? list.filter((r) => selectedSet.has(r.id))
        : filtered;

    if (rowsToExport.length === 0) {
      toastRef.current.error('Tidak ada data untuk diekspor');
      return;
    }
    try {
      exportRequestsToCsv(rowsToExport, duplicateMap);
      toastRef.current.success(`${rowsToExport.length} request diekspor ke CSV`);
    } catch (err) {
      toastRef.current.error(formatErrorMessage(err, 'Gagal mengekspor CSV'));
    }
  }, [activeSelectedIds.length, list, selectedSet, filtered, duplicateMap]);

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

  if (loading && requests === null) {
    return <RequestsSkeleton />;
  }

  const rangeStart = filtered.length === 0 ? 0 : startIndex + 1;
  const rangeEnd = Math.min(startIndex + pageSize, filtered.length);
  const lastUpdatedLabel = formatTimeOnly(lastUpdatedTs);
  const exportCount = activeSelectedIds.length > 0 ? activeSelectedIds.length : filtered.length;
  const contentViewKey =
    requests === null && error
      ? 'load-error'
      : filtered.length === 0
        ? `empty-${filter}-${categoryFilter}`
        : `rows-${filter}-${categoryFilter}-${sortBy}-${safePage}-${pageSize}`;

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
                Permintaan Pelanggan
              </span>
              {realtimeLive && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                  <span className="size-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
                  Live
                </span>
              )}
              {lastUpdatedLabel && (
                <span className="font-mono text-[10.5px] tabular-nums text-slate-400 dark:text-slate-500">
                  · Diperbarui {lastUpdatedLabel}
                </span>
              )}
            </div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-[#141A21] dark:text-white">
              Request Barang
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <motion.button
              type="button"
              whileTap={exportCount === 0 ? undefined : { scale: 0.96 }}
              disabled={exportCount === 0}
              onClick={handleExportCsv}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border border-black/[0.08] bg-white px-3 text-xs font-semibold text-[#141A21] transition-colors hover:bg-[#F7F8FA] disabled:cursor-not-allowed disabled:opacity-45 dark:border-white/[0.08] dark:bg-[#141B22] dark:text-white dark:hover:bg-[#1E2732]"
            >
              <Download className="size-3.5 text-[#B8890D] dark:text-[#F5C242]" />
              <span>
                {activeSelectedIds.length > 0
                  ? `Export (${activeSelectedIds.length})`
                  : 'Export CSV'}
              </span>
            </motion.button>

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
              onClick={() => void loadRequests(true)}
              title="Muat ulang daftar request"
              aria-label="Muat ulang daftar request barang"
              className="grid size-9 cursor-pointer place-items-center rounded-full border border-black/[0.08] bg-white text-slate-600 transition-colors hover:bg-[#F7F8FA] hover:text-[#141A21] disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/[0.08] dark:bg-[#141B22] dark:text-slate-300 dark:hover:bg-[#1E2732] dark:hover:text-white"
            >
              <RefreshCw className={`size-4 ${refreshing ? 'animate-spin' : ''}`} />
            </motion.button>
          </div>
        </motion.header>

        {/* Error Banner */}
        <AnimatePresence>
          {error && (
            <motion.div
              key="error-banner"
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              role="alert"
              className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-rose-500/20 bg-rose-500/[0.08] px-4 py-2.5 text-xs text-rose-700 sm:text-sm dark:border-rose-400/20 dark:bg-rose-500/10 dark:text-rose-300"
            >
              <div className="flex items-center gap-2">
                <AlertCircle className="size-4 shrink-0" />
                <span>{error}</span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void loadRequests(true)}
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

        {/* KPI Slim */}
        {requests !== null && (
          <section
            aria-label="Ringkasan status request barang"
            className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4"
          >
            <KpiCard
              index={0}
              label="Total"
              value={summary.total}
              icon={Inbox}
              tone="accent"
              active={filter === 'all'}
              onClick={() => {
                setFilter('all');
                setPage(1);
              }}
            />
            <KpiCard
              index={1}
              label="Menunggu"
              value={summary.pending}
              icon={Clock}
              tone="warning"
              active={filter === 'pending'}
              onClick={() => handleToggleKpi('pending')}
            />
            <KpiCard
              index={2}
              label="Diterima"
              value={summary.approved}
              icon={CheckCircle2}
              tone="success"
              active={filter === 'approved'}
              onClick={() => handleToggleKpi('approved')}
            />
            <KpiCard
              index={3}
              label="Ditolak"
              value={summary.rejected}
              icon={XCircle}
              tone="danger"
              active={filter === 'rejected'}
              onClick={() => handleToggleKpi('rejected')}
            />
          </section>
        )}

        {/* Insight Barang Paling Banyak Diminta */}
        {topDuplicate && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#F5C242]/35 bg-[#F5C242]/[0.08] px-3.5 py-2 text-xs text-[#141A21] dark:border-[#F5C242]/25 dark:bg-[#F5C242]/[0.08] dark:text-slate-100">
            <div className="flex min-w-0 items-center gap-2">
              <Flame className="size-3.5 shrink-0 text-[#B8890D] dark:text-[#F5C242]" />
              <span className="truncate">
                Paling sering diminta:{' '}
                <strong className="font-bold">{topDuplicate.label}</strong> (
                <span className="font-mono font-bold tabular-nums">{topDuplicate.count}x</span>)
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                setSortBy((prev) => (prev === 'demand_desc' ? 'newest' : 'demand_desc'));
                setPage(1);
              }}
              className="shrink-0 cursor-pointer rounded-full border border-[#F5C242]/50 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#141A21] transition-colors hover:bg-[#F5C242] dark:border-[#F5C242]/40 dark:bg-[#141B22] dark:text-[#F5C242] dark:hover:bg-[#F5C242] dark:hover:text-[#141A21]"
            >
              {sortBy === 'demand_desc' ? 'Kembali Terbaru' : 'Urutkan Terbanyak'}
            </button>
          </div>
        )}

        {/* Toolbar Filter Ringkas */}
        <section
          aria-label="Pencarian dan filter request"
          className="space-y-2.5 rounded-2xl border border-black/[0.06] bg-white p-3 dark:border-white/[0.08] dark:bg-[#141B22]"
        >
          <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
            <div className="relative flex-1">
              <label htmlFor={searchId} className="sr-only">
                Cari nama barang, kategori, atau catatan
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
                placeholder="Cari barang, kategori, atau catatan… (tekan /)"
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
              {categories.length > 0 && (
                <div className="relative">
                  <label htmlFor={categoryId} className="sr-only">
                    Filter kategori
                  </label>
                  <Tag className="pointer-events-none absolute left-2.5 top-1/2 size-3 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
                  <select
                    id={categoryId}
                    value={categoryFilter}
                    onChange={(e) => {
                      setCategoryFilter(e.target.value);
                      setPage(1);
                    }}
                    className="h-9 cursor-pointer rounded-full border border-black/[0.06] bg-[#F7F8FA] pl-7 pr-3 text-xs font-medium text-[#141A21] outline-none [color-scheme:light] focus:border-[#F5C242] dark:border-white/[0.08] dark:bg-[#171F28] dark:text-white dark:[color-scheme:dark]"
                  >
                    <option value="ALL">Semua Kategori</option>
                    {categories.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="relative">
                <label htmlFor={sortId} className="sr-only">
                  Urutkan daftar request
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

          {/* Pill Status dengan layoutId spring */}
          <div className="-mx-0.5 max-w-full overflow-x-auto px-0.5">
            <div className="inline-flex min-w-max items-center gap-0.5 rounded-full border border-black/[0.06] bg-[#F7F8FA] p-0.5 dark:border-white/[0.08] dark:bg-[#0F1419]">
              {STATUS_TABS.map((tab) => {
                const active = filter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setFilter(tab.id);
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
                        layoutId="requests-status-pill"
                        transition={PILL_SPRING}
                        className="absolute inset-0 rounded-full bg-[#F5C242]"
                      />
                    )}
                    <span className="relative z-10 whitespace-nowrap">{tab.label}</span>
                    <span
                      className={`relative z-10 rounded-full px-1.5 py-0.5 font-mono text-[10px] font-bold leading-none tabular-nums ${
                        active
                          ? 'bg-[#141A21]/12 text-[#141A21]'
                          : 'bg-black/[0.06] text-slate-600 dark:bg-white/[0.08] dark:text-slate-300'
                      }`}
                    >
                      {statusCounts[tab.id]}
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
              key="bulk-action-bar"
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
                {!allFilteredSelected && filtered.length > paginatedRequests.length && (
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
                  disabled={submitting || bulkDeleting}
                  onClick={() => openBulkDecisionModal('approved')}
                  className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-full bg-[#F5C242] px-3 text-[11px] font-bold text-[#141A21] hover:bg-[#E8B32E] disabled:opacity-45"
                >
                  <CheckCircle2 className="size-3" />
                  <span>Terima</span>
                </button>
                <button
                  type="button"
                  disabled={submitting || bulkDeleting}
                  onClick={() => openBulkDecisionModal('rejected')}
                  className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-full border border-rose-500/30 bg-white px-2.5 text-[11px] font-semibold text-rose-600 hover:bg-rose-600 hover:text-white disabled:opacity-45 dark:border-rose-400/30 dark:bg-[#141B22] dark:text-rose-300"
                >
                  <XCircle className="size-3" />
                  <span>Tolak</span>
                </button>
                <button
                  type="button"
                  disabled={submitting || bulkDeleting}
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
          aria-label="Daftar request barang"
          className="overflow-hidden rounded-3xl border border-black/[0.06] bg-white dark:border-white/[0.08] dark:bg-[#141B22]"
        >
          {/* Meta Header */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-black/[0.06] px-4 py-2.5 dark:border-white/[0.08]">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {requests === null && error ? (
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
                  request
                  {filter !== 'all' ? ` · ${getStatusTabLabel(filter)}` : ''}
                </>
              ) : (
                <span>0 request ditampilkan</span>
              )}
            </p>
            <p className="hidden text-[11px] text-slate-400 lg:block dark:text-slate-500">
              Klik baris untuk detail lengkap &amp; navigasi panah
            </p>
          </div>

          <AnimatePresence mode="wait">
            {requests === null && error ? (
              <motion.div
                key={contentViewKey}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                className="flex flex-col items-center justify-center px-6 py-12 text-center"
              >
                <AlertCircle className="size-8 text-rose-500 dark:text-rose-400" />
                <p className="mt-3 font-display text-sm font-bold text-[#141A21] dark:text-white">
                  Data request barang belum bisa dimuat
                </p>
                <p className="mt-1 max-w-sm text-xs text-slate-500 dark:text-slate-400">
                  Periksa koneksi atau izin akses Supabase lalu coba muat ulang.
                </p>
                <button
                  type="button"
                  onClick={() => void loadRequests(true)}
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
                <span className="grid size-11 place-items-center rounded-2xl bg-[#F7F8FA] text-slate-400 dark:bg-[#171F28] dark:text-slate-500">
                  <Inbox className="size-5" />
                </span>
                <p className="mt-3 font-display text-sm font-bold tracking-tight text-[#141A21] dark:text-white">
                  {summary.total === 0
                    ? 'Belum ada request barang'
                    : 'Tidak ada request yang cocok'}
                </p>
                <p className="mt-1 max-w-sm text-xs text-slate-500 dark:text-slate-400">
                  {summary.total === 0
                    ? 'Permintaan barang baru dari pelanggan akan otomatis muncul di sini.'
                    : 'Coba ubah kata kunci, kategori, atau reset filter status.'}
                </p>
                {hasActiveFilter && (
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className="mt-4 inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border border-black/[0.08] bg-[#F7F8FA] px-3.5 text-xs font-semibold text-[#141A21] dark:border-white/[0.08] dark:bg-[#1E2732] dark:text-white"
                  >
                    <RotateCcw className="size-3" />
                    <span>Reset filter</span>
                  </button>
                )}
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
                            aria-label="Pilih semua request di halaman ini"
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
                            <span>Barang &amp; Catatan</span>
                            <SortIcon
                              active={sortBy === 'name_asc' || sortBy === 'name_desc'}
                              direction={sortBy === 'name_desc' ? 'desc' : 'asc'}
                            />
                          </button>
                        </th>
                        <th
                          aria-sort={sortBy === 'category_asc' ? 'ascending' : 'none'}
                          className="hidden w-32 px-3 py-2.5 lg:table-cell"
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
                        <th className="px-3 py-2.5">Status &amp; Alasan</th>
                        <th
                          aria-sort={
                            sortBy === 'newest'
                              ? 'descending'
                              : sortBy === 'oldest'
                                ? 'ascending'
                                : 'none'
                          }
                          className="w-36 px-3 py-2.5"
                        >
                          <button
                            type="button"
                            onClick={() => handleToggleSortColumn('date')}
                            className="inline-flex cursor-pointer items-center gap-1 uppercase hover:text-[#141A21] dark:hover:text-white"
                          >
                            <span>Waktu</span>
                            <SortIcon
                              active={sortBy === 'newest' || sortBy === 'oldest'}
                              direction={sortBy === 'oldest' ? 'asc' : 'desc'}
                            />
                          </button>
                        </th>
                        <th className="w-40 py-2.5 pl-2 pr-4 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-black/[0.06] dark:divide-white/[0.08]">
                      {paginatedRequests.map((req, idx) => (
                        <RequestTableRow
                          key={req.id}
                          req={req}
                          index={idx}
                          selected={selectedSet.has(req.id)}
                          density={density}
                          duplicateCount={
                            duplicateMap.get(normalizeProductName(req.product_name)) ?? 1
                          }
                          nowTs={nowTs}
                          busyId={busyId}
                          onToggleSelect={handleToggleSelect}
                          onOpenDetail={setDetailId}
                          onDecide={openDecisionModal}
                          onRequestDelete={(target) =>
                            setDeleteTarget({ mode: 'single', request: target })
                          }
                        />
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Baris List Rapat Mobile (< md) */}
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
                    <span className="font-mono tabular-nums">{paginatedRequests.length} baris</span>
                  </div>
                  {paginatedRequests.map((req, idx) => (
                    <RequestMobileRow
                      key={req.id}
                      req={req}
                      index={idx}
                      selected={selectedSet.has(req.id)}
                      density={density}
                      duplicateCount={
                        duplicateMap.get(normalizeProductName(req.product_name)) ?? 1
                      }
                      nowTs={nowTs}
                      busyId={busyId}
                      onToggleSelect={handleToggleSelect}
                      onOpenDetail={setDetailId}
                      onDecide={openDecisionModal}
                      onRequestDelete={(target) =>
                        setDeleteTarget({ mode: 'single', request: target })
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
              transition={{ duration: 0.24, ease: EASE_OUT }}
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

        {/* Modal Detail Request */}
        <AnimatePresence>
          {detailItem && (
            <DetailModal
              request={detailItem}
              currentIndex={detailIndex}
              totalCount={filtered.length}
              duplicateCount={
                duplicateMap.get(normalizeProductName(detailItem.product_name)) ?? 1
              }
              copied={copiedId === detailItem.id}
              busy={busyId === detailItem.id}
              keyboardEnabled={!decisionState && !deleteTarget}
              onClose={() => setDetailId(null)}
              onPrev={handlePrevDetail}
              onNext={handleNextDetail}
              onCopyName={handleCopyName}
              onDecide={openDecisionModal}
              onReopen={(req) => void handleReopenToPending(req)}
              onRequestDelete={(target) => setDeleteTarget({ mode: 'single', request: target })}
            />
          )}
        </AnimatePresence>

        {/* Modal Konfirmasi / Ubah Keputusan */}
        <AnimatePresence>
          {decisionState && (
            <DecisionModal
              key={
                decisionState.mode === 'single'
                  ? `single-${decisionState.request.id}-${decisionState.isEdit}`
                  : `bulk-${decisionState.requests.length}`
              }
              state={decisionState}
              adminNote={adminNote}
              submitting={submitting}
              onChangeDecision={handleChangeModalDecision}
              onChangeNote={setAdminNote}
              onClose={closeDecisionModal}
              onSubmit={handleConfirmDecision}
            />
          )}
        </AnimatePresence>

        {/* Modal Konfirmasi Hapus */}
        <AnimatePresence>
          {deleteTarget && (
            <DeleteConfirmModal
              key={
                deleteTarget.mode === 'single'
                  ? `del-${deleteTarget.request.id}`
                  : `del-bulk-${deleteTarget.requests.length}`
              }
              target={deleteTarget}
              deleting={
                bulkDeleting ||
                (deleteTarget.mode === 'single' && busyId === deleteTarget.request.id)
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