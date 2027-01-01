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
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ArrowUpFromLine,
  Banknote,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Clock,
  Copy,
  Eye,
  Files,
  FileText,
  HelpCircle,
  Home,
  Layers,
  Loader2,
  Minus,
  Package,
  PackageMinus,
  Pencil,
  PieChart,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  StickyNote,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import { ExportReportModal } from './ExportReportModal';
import { useToast } from '@/components/providers/ToastProvider';
import { apiFetch, errorMessage } from '@/lib/api';
import { formatRupiah } from '@/lib/format';
import type { Product } from '@/lib/types';

interface StockOutRecord {
  id: string;
  product_id: string;
  product_name: string;
  unit: string;
  quantity: number;
  reason: string;
  out_date: string;
  notes: string | null;
}

interface SavedDraft {
  productId: string;
  quantity: string;
  reason: string;
  outDate: string;
  notes: string;
  savedAt: number;
}

interface ProductMeta {
  costPrice: number | null;
  sellPrice: number | null;
  unitValue: number | null;
  basis: 'HPP' | 'Harga jual' | null;
  sku: string | null;
  category: string | null;
}

interface ReasonMeta {
  icon: ComponentType<{ className?: string }>;
  badgeClass: string;
  barClass: string;
  activeCardClass: string;
  hint: string;
  templates: readonly string[];
}

interface ReasonSummaryRow {
  reason: string;
  recordCount: number;
  skuCount: number;
  totalUnits: number;
  unitSharePct: number;
  recordSharePct: number;
  estValue: number;
}

interface TopProductRow {
  productId: string;
  productName: string;
  unit: string;
  recordCount: number;
  totalUnits: number;
  topReason: string;
  estValue: number;
}

type ViewMode = 'records' | 'summary';
type DatePreset = 'all' | 'today' | '7d' | '30d' | 'month' | 'custom';
type RecordSort = 'date_desc' | 'date_asc' | 'qty_desc' | 'qty_asc' | 'value_desc' | 'product_asc';
type DensityMode = 'compact' | 'comfortable';
type DeleteTarget =
  | { mode: 'single'; record: StockOutRecord }
  | { mode: 'bulk'; records: StockOutRecord[] }
  | null;
type FormOpenState = {
  open: boolean;
  mode: 'create' | 'edit' | 'duplicate';
  source: StockOutRecord | null;
};

const REASONS = [
  'Rusak / Bocor',
  'Kedaluwarsa',
  'Dipakai Sendiri',
  'Retur ke Supplier',
  'Hilang / Selisih',
] as const;

const EASE_OUT = [0.22, 1, 0.36, 1] as const;
const PILL_SPRING = { type: 'spring', stiffness: 460, damping: 36 } as const;
const PAGE_SIZE_OPTIONS = [15, 30, 60] as const;
const DENSITY_STORAGE_KEY = 'reefite-admin-stock-out-density';
const DRAFT_STORAGE_KEY = 'reefite-admin-stock-out-draft-v1';

const DATE_PRESETS: ReadonlyArray<{ value: DatePreset; label: string }> = [
  { value: 'all', label: 'Semua' },
  { value: 'today', label: 'Hari Ini' },
  { value: '7d', label: '7 Hari' },
  { value: '30d', label: '30 Hari' },
  { value: 'month', label: 'Bulan Ini' },
  { value: 'custom', label: 'Kustom' },
];

const SORT_OPTIONS: ReadonlyArray<{ value: RecordSort; label: string }> = [
  { value: 'date_desc', label: 'Terbaru' },
  { value: 'date_asc', label: 'Terlama' },
  { value: 'qty_desc', label: 'Qty Terbanyak' },
  { value: 'qty_asc', label: 'Qty Tersedikit' },
  { value: 'value_desc', label: 'Est. Nilai Tertinggi' },
  { value: 'product_asc', label: 'Produk (A–Z)' },
];

const REASON_META: Record<string, ReasonMeta> = {
  'Rusak / Bocor': {
    icon: AlertTriangle,
    badgeClass:
      'border-rose-500/20 bg-rose-500/10 text-rose-700 dark:border-rose-400/25 dark:bg-rose-500/15 dark:text-rose-300',
    barClass: 'bg-rose-500 dark:bg-rose-400',
    activeCardClass:
      'border-rose-500/50 bg-rose-500/[0.08] text-rose-700 dark:border-rose-400/50 dark:bg-rose-500/15 dark:text-rose-200',
    hint: 'Kemasan robek, pecah, atau bocor',
    templates: [
      'Kemasan bocor saat ditata di rak',
      'Penyok / pecah saat bongkar muat',
    ],
  },
  Kedaluwarsa: {
    icon: Clock,
    badgeClass:
      'border-amber-500/25 bg-amber-500/12 text-amber-800 dark:border-amber-400/25 dark:bg-amber-400/15 dark:text-amber-300',
    barClass: 'bg-amber-500 dark:bg-amber-400',
    activeCardClass:
      'border-amber-500/50 bg-amber-500/[0.1] text-amber-900 dark:border-amber-400/50 dark:bg-amber-400/15 dark:text-amber-200',
    hint: 'Melewati tanggal baik digunakan',
    templates: [
      'Melewati tanggal kedaluwarsa di etalase',
      'Ditarik dari rak saat pengecekan rutin',
    ],
  },
  'Dipakai Sendiri': {
    icon: Home,
    badgeClass:
      'border-sky-500/20 bg-sky-500/10 text-sky-700 dark:border-sky-400/25 dark:bg-sky-500/15 dark:text-sky-300',
    barClass: 'bg-sky-500 dark:bg-sky-400',
    activeCardClass:
      'border-sky-500/50 bg-sky-500/[0.08] text-sky-800 dark:border-sky-400/50 dark:bg-sky-500/15 dark:text-sky-200',
    hint: 'Pemakaian internal / operasional warung',
    templates: [
      'Kebutuhan operasional warung harian',
      'Konsumsi keluarga / internal toko',
    ],
  },
  'Retur ke Supplier': {
    icon: Undo2,
    badgeClass:
      'border-violet-500/20 bg-violet-500/10 text-violet-700 dark:border-violet-400/25 dark:bg-violet-500/15 dark:text-violet-300',
    barClass: 'bg-violet-500 dark:bg-violet-400',
    activeCardClass:
      'border-violet-500/50 bg-violet-500/[0.08] text-violet-800 dark:border-violet-400/50 dark:bg-violet-500/15 dark:text-violet-200',
    hint: 'Dikembalikan ke agen / sales',
    templates: [
      'Barang cacat dikembalikan ke sales',
      'Tukar barang mendekati tanggal kedaluwarsa',
    ],
  },
  'Hilang / Selisih': {
    icon: HelpCircle,
    badgeClass:
      'border-slate-500/20 bg-slate-500/10 text-slate-700 dark:border-slate-400/25 dark:bg-slate-400/15 dark:text-slate-300',
    barClass: 'bg-slate-500 dark:bg-slate-400',
    activeCardClass:
      'border-slate-500/50 bg-slate-500/[0.1] text-[#141A21] dark:border-slate-400/50 dark:bg-slate-400/20 dark:text-white',
    hint: 'Selisih stok opname atau hilang',
    templates: [
      'Selisih hasil cek stok opname',
      'Barang tidak ditemukan di gudang / rak',
    ],
  },
};

const DEFAULT_REASON_META: ReasonMeta = {
  icon: AlertTriangle,
  badgeClass:
    'border-slate-500/20 bg-slate-500/10 text-slate-700 dark:border-slate-400/25 dark:bg-slate-400/15 dark:text-slate-300',
  barClass: 'bg-[#F5C242]',
  activeCardClass:
    'border-[#F5C242] bg-[#F5C242]/15 text-[#141A21] dark:border-[#F5C242] dark:text-white',
  hint: 'Alasan pengeluaran kustom',
  templates: [],
};

const FIELD_LABEL_CLASS =
  'mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-300';
const FIELD_INPUT_CLASS =
  'h-9 w-full rounded-xl border border-black/[0.08] bg-[#F7F8FA] px-3 text-xs text-[#141A21] outline-none transition-colors placeholder:text-slate-400 focus:border-[#F5C242] focus:bg-white focus:ring-2 focus:ring-[#F5C242]/20 disabled:opacity-60 dark:border-white/[0.08] dark:bg-[#171F28] dark:text-white dark:placeholder:text-slate-500 dark:focus:border-[#F5C242] dark:focus:bg-[#0F1419]';

function getReasonMeta(reason: string): ReasonMeta {
  return REASON_META[reason] ?? DEFAULT_REASON_META;
}

function toSafeNumber(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function getLocalDateString(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function shiftLocalDays(deltaDays: number): string {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + deltaDays);
  return getLocalDateString(d);
}

function getMonthStartString(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
}

function normalizeYmd(value: string | null | undefined): string {
  return (value ?? '').slice(0, 10);
}

function formatDateIndo(ymd: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(ymd);
  if (!match) return ymd || '-';
  const dt = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  try {
    return new Intl.DateTimeFormat('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(dt);
  } catch {
    return ymd;
  }
}

function formatRelativeDateHint(ymd: string): string | null {
  const clean = normalizeYmd(ymd);
  if (clean === getLocalDateString()) return 'Hari ini';
  if (clean === shiftLocalDays(-1)) return 'Kemarin';
  return null;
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

function getProductMeta(product: Product | undefined): ProductMeta {
  if (!product) {
    return { costPrice: null, sellPrice: null, unitValue: null, basis: null, sku: null, category: null };
  }
  const ext = product as Product & {
    buy_price?: unknown;
    cost_price?: unknown;
    price?: unknown;
    sell_price?: unknown;
    sku?: unknown;
    barcode?: unknown;
    category?: unknown;
    categories?: { name?: unknown } | null;
  };
  const costNum = Number(ext.buy_price ?? ext.cost_price);
  const costPrice = Number.isFinite(costNum) && costNum > 0 ? costNum : null;
  const sellNum = Number(ext.price ?? ext.sell_price);
  const sellPrice = Number.isFinite(sellNum) && sellNum > 0 ? sellNum : null;
  const unitValue = costPrice ?? sellPrice;
  const basis = costPrice !== null ? 'HPP' : sellPrice !== null ? 'Harga jual' : null;
  const rawSku =
    typeof ext.sku === 'string'
      ? ext.sku
      : typeof ext.barcode === 'string'
        ? ext.barcode
        : null;
  const rawCat =
    typeof ext.category === 'string'
      ? ext.category
      : typeof ext.categories?.name === 'string'
        ? ext.categories.name
        : null;

  return {
    costPrice,
    sellPrice,
    unitValue,
    basis,
    sku: rawSku?.trim() || null,
    category: rawCat?.trim() || null,
  };
}

async function copyTextSafe(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fallback non-HTTPS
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

function readSavedDraftFromStorage(): SavedDraft | null {
  try {
    const raw = window.localStorage.getItem(DRAFT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedDraft>;
    if (!parsed || typeof parsed !== 'object') return null;
    if (!parsed.productId && !parsed.notes) return null;
    return {
      productId: typeof parsed.productId === 'string' ? parsed.productId : '',
      quantity: typeof parsed.quantity === 'string' ? parsed.quantity : '1',
      reason: typeof parsed.reason === 'string' && parsed.reason ? parsed.reason : REASONS[0],
      outDate:
        typeof parsed.outDate === 'string' && parsed.outDate
          ? normalizeYmd(parsed.outDate)
          : getLocalDateString(),
      notes: typeof parsed.notes === 'string' ? parsed.notes : '',
      savedAt: toSafeNumber(parsed.savedAt),
    };
  } catch {
    return null;
  }
}

function buildRecordSummaryText(rec: StockOutRecord, meta: ProductMeta): string {
  const qty = Math.max(0, toSafeNumber(rec.quantity));
  const lines = [
    'Catatan Barang Keluar Reefite',
    `Tanggal: ${formatDateIndo(rec.out_date)}`,
    `Produk: ${rec.product_name}`,
    `Jumlah Keluar: -${qty} ${rec.unit}`,
    `Alasan: ${rec.reason}`,
  ];
  if (meta.unitValue !== null) {
    lines.push(
      `Estimasi Nilai (${meta.basis}): ${formatRupiah(qty * meta.unitValue)}`
    );
  }
  if (rec.notes?.trim()) {
    lines.push(`Keterangan: ${rec.notes.trim()}`);
  }
  return lines.join('\n');
}

function StockOutSkeleton() {
  return (
    <div
      className="container-page space-y-4 py-5 pb-28 sm:py-6 lg:pb-10"
      aria-busy="true"
      aria-label="Memuat data barang keluar"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <div className="h-3 w-36 animate-pulse rounded-full bg-slate-200 dark:bg-[#1E2732]" />
          <div className="h-7 w-64 animate-pulse rounded-lg bg-slate-200 dark:bg-[#1E2732]" />
        </div>
        <div className="flex items-center gap-2">
          <div className="h-9 w-24 animate-pulse rounded-full bg-slate-200 dark:bg-[#1E2732]" />
          <div className="size-9 animate-pulse rounded-full bg-slate-200 dark:bg-[#1E2732]" />
          <div className="h-9 w-40 animate-pulse rounded-full bg-slate-200 dark:bg-[#1E2732]" />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className="flex items-center justify-between rounded-2xl border border-black/[0.06] bg-white px-4 py-3 dark:border-white/[0.08] dark:bg-[#141B22]"
          >
            <div className="space-y-1.5">
              <div className="h-2.5 w-16 animate-pulse rounded bg-slate-200 dark:bg-[#1E2732]" />
              <div className="h-6 w-20 animate-pulse rounded bg-slate-200 dark:bg-[#1E2732]" />
            </div>
            <div className="size-9 animate-pulse rounded-xl bg-slate-200 dark:bg-[#1E2732]" />
          </div>
        ))}
      </div>

      <div className="h-24 animate-pulse rounded-2xl border border-black/[0.06] bg-white dark:border-white/[0.08] dark:bg-[#141B22]" />

      <div className="overflow-hidden rounded-3xl border border-black/[0.06] bg-white dark:border-white/[0.08] dark:bg-[#141B22]">
        <div className="h-10 border-b border-black/[0.06] bg-[#F7F8FA] dark:border-white/[0.08] dark:bg-[#171F28]" />
        <div className="divide-y divide-black/[0.06] dark:divide-white/[0.08]">
          {Array.from({ length: 7 }, (_, i) => (
            <div key={i} className="flex items-center gap-3 px-4 py-3">
              <div className="size-4 animate-pulse rounded bg-slate-200 dark:bg-[#1E2732]" />
              <div className="flex-1 space-y-1.5">
                <div className="h-3.5 w-1/3 animate-pulse rounded bg-slate-200 dark:bg-[#1E2732]" />
                <div className="h-2.5 w-1/2 animate-pulse rounded bg-slate-200/70 dark:bg-[#171F28]" />
              </div>
              <div className="hidden h-5 w-24 animate-pulse rounded-full bg-slate-200 md:block dark:bg-[#1E2732]" />
              <div className="h-5 w-20 animate-pulse rounded bg-slate-200 dark:bg-[#171F28]" />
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
  tone: 'accent' | 'danger' | 'neutral' | 'info';
  index: number;
  onClick?: () => void;
}

const KPI_ICON_TONES: Record<KpiCardProps['tone'], string> = {
  accent: 'bg-[#F5C242]/15 text-[#B8890D] dark:text-[#F5C242]',
  danger: 'bg-rose-500/10 text-rose-600 dark:bg-rose-500/15 dark:text-rose-400',
  neutral: 'bg-slate-500/10 text-slate-600 dark:bg-slate-400/12 dark:text-slate-300',
  info: 'bg-amber-500/12 text-amber-700 dark:bg-amber-400/15 dark:text-amber-300',
};

function KpiCard({ label, value, sublabel, icon: Icon, tone, index, onClick }: KpiCardProps) {
  const Tag = onClick ? motion.button : motion.div;
  return (
    <Tag
      type={onClick ? 'button' : undefined}
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      whileTap={onClick ? { scale: 0.98 } : undefined}
      transition={{ duration: 0.24, delay: 0.03 + index * 0.03, ease: EASE_OUT }}
      onClick={onClick}
      className={`flex w-full items-center justify-between gap-2 rounded-2xl border border-black/[0.06] bg-white px-3.5 py-2.5 text-left transition-all duration-200 dark:border-white/[0.08] dark:bg-[#141B22] sm:px-4 sm:py-3 ${
        onClick
          ? 'cursor-pointer hover:-translate-y-0.5 hover:border-[#F5C242]/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C242]/60'
          : ''
      }`}
    >
      <div className="min-w-0">
        <p className="truncate text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400">
          {label}
        </p>
        <p
          title={value}
          className={`mt-0.5 truncate font-mono text-base font-bold leading-tight tabular-nums sm:text-lg xl:text-xl ${
            tone === 'accent'
              ? 'text-[#B8890D] dark:text-[#F5C242]'
              : tone === 'danger'
                ? 'text-rose-600 dark:text-rose-400'
                : 'text-[#141A21] dark:text-white'
          }`}
        >
          {value}
        </p>
        {sublabel && (
          <p className="truncate text-[10px] text-slate-400 dark:text-slate-500">{sublabel}</p>
        )}
      </div>
      <span
        aria-hidden="true"
        className={`grid size-8 shrink-0 place-items-center rounded-xl sm:size-9 ${KPI_ICON_TONES[tone]}`}
      >
        <Icon className="size-4" />
      </span>
    </Tag>
  );
}

function ReasonBadge({ reason, compact = false }: { reason: string; compact?: boolean }) {
  const meta = getReasonMeta(reason);
  const Icon = meta.icon;
  return (
    <span
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full border font-semibold ${
        compact ? 'px-2 py-0.5 text-[10.5px]' : 'px-2.5 py-0.5 text-[11px]'
      } ${meta.badgeClass}`}
    >
      <Icon className="size-3 shrink-0" />
      <span>{reason}</span>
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

interface StockOutFormModalProps {
  formState: FormOpenState;
  products: Product[];
  productById: Map<string, Product>;
  onClose: () => void;
  onSaved: (message: string) => void;
}

function StockOutFormModal({
  formState,
  products,
  productById,
  onClose,
  onSaved,
}: StockOutFormModalProps) {
  const toast = useToast();
  const mountedRef = useRef(true);

  const isEdit = formState.mode === 'edit' && Boolean(formState.source);
  const isDuplicate = formState.mode === 'duplicate' && Boolean(formState.source);
  const editing = isEdit ? formState.source : null;

  const [productId, setProductId] = useState(() => {
    if (formState.source?.product_id) return formState.source.product_id;
    return products.find((p) => p.stock > 0)?.id ?? products[0]?.id ?? '';
  });
  const [quantity, setQuantity] = useState(() => {
    if (isEdit && formState.source) {
      return String(Math.max(1, Math.floor(toSafeNumber(formState.source.quantity) || 1)));
    }
    return '1';
  });
  const [reason, setReason] = useState<string>(
    () => formState.source?.reason || REASONS[0]
  );
  const [outDate, setOutDate] = useState(() => {
    if (isEdit && formState.source?.out_date) return normalizeYmd(formState.source.out_date);
    return getLocalDateString();
  });
  const [notes, setNotes] = useState(() => formState.source?.notes ?? '');

  const [pickerQuery, setPickerQuery] = useState('');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [dirty, setDirty] = useState(isDuplicate);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [availableDraft, setAvailableDraft] = useState<SavedDraft | null>(null);

  const titleId = useId();
  const pickerId = useId();
  const productSelectId = useId();
  const qtyId = useId();
  const dateId = useId();
  const notesId = useId();

  useEffect(() => {
    mountedRef.current = true;
    if (!isEdit && !isDuplicate) {
      setAvailableDraft(readSavedDraftFromStorage());
    }
    return () => {
      mountedRef.current = false;
    };
  }, [isEdit, isDuplicate]);

  useEffect(() => {
    if (isEdit || saving || !dirty) return;
    if (!productId && !notes.trim()) return;
    const timer = setTimeout(() => {
      try {
        const draft: SavedDraft = {
          productId,
          quantity,
          reason,
          outDate,
          notes,
          savedAt: Date.now(),
        };
        window.localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft));
      } catch {
        // abaikan error kuota storage
      }
    }, 450);
    return () => clearTimeout(timer);
  }, [isEdit, saving, dirty, productId, quantity, reason, outDate, notes]);

  const requestClose = useCallback(() => {
    if (saving) return;
    if (dirty && !confirmDiscard) {
      setConfirmDiscard(true);
      return;
    }
    onClose();
  }, [saving, dirty, confirmDiscard, onClose]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (pickerOpen) {
        setPickerOpen(false);
        return;
      }
      requestClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pickerOpen, requestClose]);

  const clearDraftStorage = useCallback(() => {
    try {
      window.localStorage.removeItem(DRAFT_STORAGE_KEY);
    } catch {
      // abaikan
    }
    setAvailableDraft(null);
  }, []);

  const restoreDraft = useCallback(() => {
    if (!availableDraft) return;
    if (availableDraft.productId) setProductId(availableDraft.productId);
    setQuantity(availableDraft.quantity || '1');
    setReason(availableDraft.reason || REASONS[0]);
    setOutDate(availableDraft.outDate || getLocalDateString());
    setNotes(availableDraft.notes);
    setAvailableDraft(null);
    setDirty(true);
    toast.success('Draft barang keluar dipulihkan');
  }, [availableDraft, toast]);

  const selectedProduct = productById.get(productId);
  const selectedMeta = useMemo(() => getProductMeta(selectedProduct), [selectedProduct]);
  const isArchivedProduct = Boolean(
    editing && productId === editing.product_id && !selectedProduct
  );

  const editBonus =
    editing && editing.product_id === productId
      ? Math.max(0, Math.floor(toSafeNumber(editing.quantity)))
      : 0;

  const maxAllowed = selectedProduct
    ? Math.max(0, Math.floor(toSafeNumber(selectedProduct.stock))) + editBonus
    : isArchivedProduct
      ? editBonus
      : 0;

  const activeUnit =
    selectedProduct?.unit ||
    (isArchivedProduct || isDuplicate ? formState.source?.unit : null) ||
    'unit';

  const rawQtyNum = quantity.trim() === '' ? Number.NaN : Number(quantity);
  const qtyValidNumber = Number.isFinite(rawQtyNum) && Number.isInteger(rawQtyNum);
  const qtyNum = qtyValidNumber ? rawQtyNum : 0;
  const exceedsStock = maxAllowed >= 0 && qtyValidNumber && qtyNum > maxAllowed;
  const projectedStock = selectedProduct ? Math.max(0, maxAllowed - Math.max(0, qtyNum)) : null;
  const estValue =
    selectedMeta.unitValue !== null && qtyNum > 0 ? qtyNum * selectedMeta.unitValue : null;

  const reasonChoices = useMemo(() => {
    const list: string[] = [...REASONS];
    if (reason && !list.includes(reason)) list.push(reason);
    if (editing?.reason && !list.includes(editing.reason)) list.push(editing.reason);
    return list;
  }, [reason, editing?.reason]);

  const activeReasonMeta = getReasonMeta(reason);

  const filteredPickerProducts = useMemo(() => {
    const q = pickerQuery.trim().toLowerCase();
    const list = !q
      ? products
      : products.filter((p) => {
          const meta = getProductMeta(p);
          return (
            p.name.toLowerCase().includes(q) ||
            (meta.sku ?? '').toLowerCase().includes(q) ||
            (meta.category ?? '').toLowerCase().includes(q)
          );
        });
    return list.slice(0, 30);
  }, [products, pickerQuery]);

  const quickPresets = useMemo(() => {
    if (maxAllowed <= 0) return [];
    const base = [1, 2, 5, 10].filter((n) => n < maxAllowed);
    return base;
  }, [maxAllowed]);

  const pickProduct = useCallback((p: Product) => {
    setProductId(p.id);
    setPickerQuery('');
    setPickerOpen(false);
    setDirty(true);
    setConfirmDiscard(false);
    setFormError(null);
  }, []);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!productId) {
      setFormError('Produk wajib dipilih.');
      return;
    }
    if (!outDate) {
      setFormError('Tanggal keluar wajib diisi.');
      return;
    }
    if (!Number.isFinite(rawQtyNum) || !Number.isInteger(rawQtyNum) || rawQtyNum < 1) {
      setFormError('Jumlah keluar harus bilangan bulat minimal 1.');
      return;
    }
    if (maxAllowed <= 0) {
      setFormError('Stok produk ini sedang habis (0). Tidak dapat mencatat barang keluar.');
      return;
    }
    if (rawQtyNum > maxAllowed) {
      setFormError(
        `Jumlah melebihi stok tersedia (maksimal ${maxAllowed} ${activeUnit}).`
      );
      return;
    }

    setSaving(true);
    try {
      const payload = {
        product_id: productId,
        quantity: rawQtyNum,
        reason: reason.trim() || REASONS[0],
        out_date: outDate,
        notes: notes.trim() || null,
      };

      if (editing) {
        await apiFetch(`/api/admin/stock-out/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        if (!mountedRef.current) return;
        onSaved('Catatan barang keluar diperbarui & stok disesuaikan');
      } else {
        await apiFetch('/api/admin/stock-out', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        if (!mountedRef.current) return;
        clearDraftStorage();
        onSaved('Barang keluar dicatat & stok otomatis berkurang');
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

  const titleLabel = isEdit
    ? `Edit Keluar: ${editing?.product_name ?? ''}`
    : isDuplicate
      ? 'Duplikat Catatan Barang Keluar'
      : 'Catat Barang Keluar Baru';

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.18, ease: EASE_OUT }}
      onClick={requestClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F1419]/80 p-2.5 backdrop-blur-[2px] sm:p-4"
    >
      <motion.form
        initial={{ opacity: 0, scale: 0.97, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.97, y: 8 }}
        transition={{ duration: 0.2, ease: EASE_OUT }}
        onClick={(e) => {
          e.stopPropagation();
          if (pickerOpen) setPickerOpen(false);
        }}
        onSubmit={handleSubmit}
        noValidate
        className="flex max-h-[92dvh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border border-black/[0.08] bg-white dark:border-white/[0.1] dark:bg-[#141B22]"
      >
        {/* Header Sticky */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-black/[0.06] px-4 py-3 sm:px-5 dark:border-white/[0.08]">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-rose-500/12 text-rose-600 dark:bg-rose-500/15 dark:text-rose-400">
              <ArrowUpFromLine className="size-4" />
            </span>
            <div className="min-w-0">
              <h2
                id={titleId}
                className="truncate font-display text-sm font-bold tracking-tight text-[#141A21] sm:text-base dark:text-white"
              >
                {titleLabel}
              </h2>
              <p className="truncate text-[10.5px] text-slate-500 dark:text-slate-400">
                {isEdit
                  ? 'Perubahan jumlah otomatis menyesuaikan sisa stok produk'
                  : 'Stok produk otomatis berkurang saat catatan disimpan'}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={saving}
            onClick={requestClose}
            aria-label="Tutup form barang keluar"
            className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-full border border-black/[0.08] text-slate-500 transition-colors hover:bg-[#F7F8FA] hover:text-[#141A21] disabled:opacity-50 dark:border-white/[0.08] dark:text-slate-400 dark:hover:bg-[#1E2732] dark:hover:text-white"
          >
            <X className="size-4" />
          </button>
        </div>

        {/* Confirm Discard Strip */}
        <AnimatePresence>
          {confirmDiscard && (
            <motion.div
              key="discard-out-bar"
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-amber-500/25 bg-amber-500/10 px-4 py-2 text-xs text-amber-800 sm:px-5 dark:border-amber-400/25 dark:bg-amber-400/12 dark:text-amber-300"
            >
              <span className="font-medium">
                Perubahan belum disimpan. Tutup form ini sekarang?
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setConfirmDiscard(false)}
                  className="cursor-pointer rounded-full border border-amber-500/30 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#141A21] dark:bg-[#1E2732] dark:text-white"
                >
                  Lanjut Edit
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="cursor-pointer rounded-full bg-rose-600 px-3 py-1 text-[11px] font-bold text-white hover:bg-rose-700"
                >
                  Tutup
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Restore Draft Strip */}
        <AnimatePresence>
          {availableDraft && !isEdit && !isDuplicate && (
            <motion.div
              key="draft-out-bar"
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#F5C242]/35 bg-[#F5C242]/[0.1] px-4 py-2 text-xs text-[#141A21] sm:px-5 dark:border-[#F5C242]/30 dark:text-slate-100"
            >
              <span>
                Draft lokal ditemukan
                {availableDraft.savedAt ? ` (${formatTimeOnly(availableDraft.savedAt)})` : ''}.
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={clearDraftStorage}
                  className="cursor-pointer rounded-full border border-black/[0.08] bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600 dark:border-white/[0.1] dark:bg-[#1E2732] dark:text-slate-300"
                >
                  Buang
                </button>
                <button
                  type="button"
                  onClick={restoreDraft}
                  className="cursor-pointer rounded-full bg-[#F5C242] px-3 py-1 text-[11px] font-bold text-[#141A21] hover:bg-[#E8B32E]"
                >
                  Pulihkan Draft
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Body 2-Kolom Independent Scroll */}
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain lg:grid lg:grid-cols-12 lg:overflow-hidden">
          {/* Kolom Kiri: Produk, Jumlah & Dampak Stok */}
          <div className="space-y-3.5 border-b border-black/[0.06] bg-[#F7F8FA]/60 p-4 sm:p-5 lg:col-span-5 lg:min-h-0 lg:overflow-y-auto lg:overscroll-contain lg:border-b-0 lg:border-r dark:border-white/[0.08] dark:bg-[#0F1419]/60">
            <AnimatePresence>
              {formError && (
                <motion.div
                  key="stock-out-form-error"
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-rose-500/25 bg-rose-500/[0.08] px-3 py-2 text-xs text-rose-700 dark:border-rose-400/25 dark:bg-rose-500/12 dark:text-rose-300"
                >
                  <AlertCircle className="mt-0.5 size-3.5 shrink-0" />
                  <span>{formError}</span>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Quick-Pick Product Search */}
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <span className="size-1.5 rounded-full bg-[#F5C242]" aria-hidden="true" />
                <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-600 dark:text-slate-300">
                  Produk &amp; Jumlah
                </span>
              </div>

              <div className="relative" onClick={(e) => e.stopPropagation()}>
                <label htmlFor={pickerId} className="sr-only">
                  Cari cepat produk
                </label>
                <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
                <input
                  id={pickerId}
                  type="text"
                  disabled={saving || products.length === 0}
                  value={pickerQuery}
                  onFocus={() => setPickerOpen(true)}
                  onChange={(e) => {
                    setPickerQuery(e.target.value);
                    setPickerOpen(true);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && filteredPickerProducts.length > 0) {
                      e.preventDefault();
                      pickProduct(filteredPickerProducts[0]);
                    }
                  }}
                  placeholder={
                    products.length === 0
                      ? 'Daftar produk belum tersedia…'
                      : 'Cari cepat nama / SKU produk…'
                  }
                  className="h-9 w-full rounded-full border border-black/[0.08] bg-white pl-8 pr-8 text-xs text-[#141A21] outline-none placeholder:text-slate-400 focus:border-[#F5C242] focus:ring-2 focus:ring-[#F5C242]/20 dark:border-white/[0.08] dark:bg-[#141B22] dark:text-white dark:placeholder:text-slate-500"
                />
                {pickerQuery && (
                  <button
                    type="button"
                    onClick={() => setPickerQuery('')}
                    aria-label="Hapus pencarian produk"
                    className="absolute right-2.5 top-1/2 grid size-5 -translate-y-1/2 cursor-pointer place-items-center rounded-full text-slate-400 hover:text-[#141A21] dark:hover:text-white"
                  >
                    <X className="size-3" />
                  </button>
                )}

                <AnimatePresence>
                  {pickerOpen && products.length > 0 && (
                    <motion.div
                      key="out-picker-dropdown"
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: 4 }}
                      transition={{ duration: 0.14 }}
                      className="absolute left-0 right-0 top-full z-20 mt-1.5 max-h-52 overflow-y-auto overscroll-contain rounded-2xl border border-black/[0.08] bg-white p-1.5 shadow-lg shadow-black/[0.08] dark:border-white/[0.1] dark:bg-[#171F28] dark:shadow-black/40"
                    >
                      {filteredPickerProducts.length === 0 ? (
                        <p className="px-3 py-4 text-center text-xs text-slate-500 dark:text-slate-400">
                          Produk &ldquo;{pickerQuery}&rdquo; tidak ditemukan
                        </p>
                      ) : (
                        filteredPickerProducts.map((p) => {
                          const isCurrent = p.id === productId;
                          const avail =
                            Math.max(0, Math.floor(toSafeNumber(p.stock))) +
                            (editing?.product_id === p.id
                              ? Math.max(0, Math.floor(toSafeNumber(editing.quantity)))
                              : 0);
                          return (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => pickProduct(p)}
                              className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs transition-colors hover:bg-[#F7F8FA] dark:hover:bg-[#1E2732] ${
                                isCurrent ? 'bg-[#F5C242]/12 dark:bg-[#F5C242]/10' : ''
                              }`}
                            >
                              <div className="min-w-0">
                                <p className="truncate font-semibold text-[#141A21] dark:text-white">
                                  {p.name}
                                </p>
                                <p className="font-mono text-[10px] tabular-nums text-slate-500 dark:text-slate-400">
                                  Sisa: {avail} {p.unit}
                                </p>
                              </div>
                              <span
                                className={`shrink-0 rounded-full px-2 py-0.5 font-mono text-[10px] font-bold ${
                                  avail <= 0
                                    ? 'bg-rose-500/12 text-rose-600 dark:text-rose-400'
                                    : isCurrent
                                      ? 'bg-[#F5C242] text-[#141A21]'
                                      : 'bg-slate-500/10 text-slate-600 dark:text-slate-300'
                                }`}
                              >
                                {avail <= 0 ? 'Habis' : isCurrent ? 'Dipilih' : 'Pilih'}
                              </span>
                            </button>
                          );
                        })
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              <div>
                <label htmlFor={productSelectId} className={FIELD_LABEL_CLASS}>
                  Pilih Produk *
                </label>
                <select
                  id={productSelectId}
                  required
                  disabled={saving}
                  value={productId}
                  onChange={(e) => {
                    setProductId(e.target.value);
                    setDirty(true);
                    setFormError(null);
                  }}
                  className={`${FIELD_INPUT_CLASS} cursor-pointer bg-white [color-scheme:light] dark:bg-[#141B22] dark:[color-scheme:dark]`}
                >
                  <option value="">-- Pilih Produk --</option>
                  {isArchivedProduct && editing && (
                    <option value={editing.product_id}>
                      {editing.product_name} (arsip · maks {editBonus} {editing.unit})
                    </option>
                  )}
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} (Sisa: {p.stock} {p.unit})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Quantity Stepper + Preset */}
            <div>
              <div className="mb-1 flex items-center justify-between gap-2">
                <label htmlFor={qtyId} className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  Jumlah Keluar * ({activeUnit})
                </label>
                <span className="font-mono text-[10.5px] font-semibold tabular-nums text-slate-500 dark:text-slate-400">
                  Maks: {maxAllowed}
                </span>
              </div>

              <div className="flex items-center">
                <button
                  type="button"
                  disabled={saving || qtyNum <= 1}
                  onClick={() => {
                    setDirty(true);
                    setFormError(null);
                    setQuantity(String(Math.max(1, qtyNum - 1)));
                  }}
                  aria-label="Kurangi jumlah keluar"
                  className="grid h-10 w-10 shrink-0 cursor-pointer place-items-center rounded-l-xl border border-r-0 border-black/[0.08] bg-white text-slate-600 hover:bg-[#F7F8FA] disabled:opacity-40 dark:border-white/[0.08] dark:bg-[#141B22] dark:text-slate-300"
                >
                  <Minus className="size-3.5" />
                </button>
                <input
                  id={qtyId}
                  type="number"
                  min={1}
                  max={maxAllowed || undefined}
                  step={1}
                  required
                  disabled={saving}
                  value={quantity}
                  onChange={(e) => {
                    setDirty(true);
                    setFormError(null);
                    setQuantity(e.target.value);
                  }}
                  className={`h-10 min-w-0 flex-1 border-y bg-white px-3 text-center font-mono text-sm font-bold tabular-nums text-[#141A21] outline-none dark:bg-[#141B22] dark:text-white ${
                    exceedsStock
                      ? 'border-rose-500 focus:border-rose-500 dark:border-rose-400'
                      : 'border-black/[0.08] focus:border-[#F5C242] dark:border-white/[0.08]'
                  }`}
                />
                <button
                  type="button"
                  disabled={saving || (maxAllowed > 0 && qtyNum >= maxAllowed)}
                  onClick={() => {
                    setDirty(true);
                    setFormError(null);
                    const next = Math.max(1, qtyNum + 1);
                    setQuantity(String(maxAllowed > 0 ? Math.min(maxAllowed, next) : next));
                  }}
                  aria-label="Tambah jumlah keluar"
                  className="grid h-10 w-10 shrink-0 cursor-pointer place-items-center rounded-r-xl border border-l-0 border-black/[0.08] bg-white text-slate-600 hover:bg-[#F7F8FA] disabled:opacity-40 dark:border-white/[0.08] dark:bg-[#141B22] dark:text-slate-300"
                >
                  <Plus className="size-3.5" />
                </button>
              </div>

              {maxAllowed > 0 && (
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  {quickPresets.map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => {
                        setQuantity(String(n));
                        setDirty(true);
                        setFormError(null);
                      }}
                      className={`h-6 cursor-pointer rounded-full border px-2.5 font-mono text-[10.5px] font-semibold tabular-nums transition-colors ${
                        qtyNum === n
                          ? 'border-[#F5C242] bg-[#F5C242] text-[#141A21]'
                          : 'border-black/[0.08] bg-white text-slate-600 hover:border-[#F5C242] dark:border-white/[0.08] dark:bg-[#171F28] dark:text-slate-300'
                      }`}
                    >
                      {n}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => {
                      setQuantity(String(maxAllowed));
                      setDirty(true);
                      setFormError(null);
                    }}
                    className={`h-6 cursor-pointer rounded-full border px-2.5 font-mono text-[10.5px] font-semibold tabular-nums transition-colors ${
                      qtyNum === maxAllowed
                        ? 'border-rose-500 bg-rose-600 text-white'
                        : 'border-rose-500/25 bg-rose-500/[0.08] text-rose-700 hover:bg-rose-500/15 dark:border-rose-400/25 dark:text-rose-300'
                    }`}
                  >
                    Maks ({maxAllowed})
                  </button>
                </div>
              )}

              {exceedsStock && (
                <p className="mt-1.5 text-[10.5px] font-semibold text-rose-600 dark:text-rose-400">
                  Jumlah melebihi stok tersedia ({maxAllowed} {activeUnit}).
                </p>
              )}
              {productId && maxAllowed <= 0 && (
                <p className="mt-1.5 text-[10.5px] font-semibold text-rose-600 dark:text-rose-400">
                  Stok produk ini 0. Tambah stok dulu di halaman Barang Masuk.
                </p>
              )}
            </div>

            {/* Live Stock Projection Card */}
            <div className="space-y-2 rounded-2xl border border-black/[0.06] bg-white p-3.5 dark:border-white/[0.08] dark:bg-[#141B22]">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-slate-500 dark:text-slate-400">Stok tersedia</span>
                <span className="font-mono font-bold tabular-nums text-[#141A21] dark:text-white">
                  {maxAllowed} {activeUnit}
                </span>
              </div>
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-slate-500 dark:text-slate-400">Pengurangan</span>
                <span className="font-mono font-bold tabular-nums text-rose-600 dark:text-rose-400">
                  -{Math.max(0, qtyNum)} {activeUnit}
                </span>
              </div>
              <div className="flex items-center justify-between border-t border-black/[0.06] pt-2 dark:border-white/[0.08]">
                <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                  Estimasi Sisa Stok
                </span>
                <span
                  className={`font-mono text-base font-bold tabular-nums ${
                    projectedStock === null
                      ? 'text-slate-400'
                      : exceedsStock || projectedStock === 0
                        ? 'text-rose-600 dark:text-rose-400'
                        : projectedStock <= 5
                          ? 'text-amber-700 dark:text-amber-300'
                          : 'text-[#141A21] dark:text-white'
                  }`}
                >
                  {projectedStock === null ? '—' : `${projectedStock} ${activeUnit}`}
                </span>
              </div>

              {estValue !== null && (
                <div className="flex items-center justify-between border-t border-black/[0.06] pt-2 text-[11px] dark:border-white/[0.08]">
                  <span className="text-slate-500 dark:text-slate-400">
                    Est. Nilai ({selectedMeta.basis})
                  </span>
                  <span className="font-mono font-bold tabular-nums text-[#B8890D] dark:text-[#F5C242]">
                    {formatRupiah(estValue)}
                  </span>
                </div>
              )}

              {projectedStock !== null && maxAllowed > 0 && (
                <div className="h-1.5 overflow-hidden rounded-full bg-black/[0.06] dark:bg-white/[0.08]">
                  <div
                    className={`h-full rounded-full transition-all duration-200 ${
                      exceedsStock || projectedStock === 0
                        ? 'bg-rose-500'
                        : projectedStock <= 5
                          ? 'bg-amber-500'
                          : 'bg-[#F5C242]'
                    }`}
                    style={{
                      width: `${Math.min(100, Math.max(0, (projectedStock / maxAllowed) * 100))}%`,
                    }}
                  />
                </div>
              )}
            </div>
          </div>

          {/* Kolom Kanan: Kategori Alasan, Tanggal & Catatan */}
          <div className="space-y-4 p-4 sm:p-5 lg:col-span-7 lg:min-h-0 lg:overflow-y-auto lg:overscroll-contain">
            {/* Reason Selector Grid */}
            <div>
              <div className="mb-2 flex items-center gap-2">
                <span className="size-1.5 rounded-full bg-[#F5C242]" aria-hidden="true" />
                <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-600 dark:text-slate-300">
                  Kategori Alasan *
                </span>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {reasonChoices.map((choice) => {
                  const meta = getReasonMeta(choice);
                  const Icon = meta.icon;
                  const active = reason === choice;
                  return (
                    <button
                      key={choice}
                      type="button"
                      disabled={saving}
                      onClick={() => {
                        setReason(choice);
                        setDirty(true);
                      }}
                      className={`flex cursor-pointer items-start gap-2.5 rounded-2xl border p-3 text-left transition-all ${
                        active
                          ? meta.activeCardClass
                          : 'border-black/[0.06] bg-[#F7F8FA]/70 text-[#141A21] hover:border-black/[0.14] dark:border-white/[0.08] dark:bg-[#171F28]/70 dark:text-slate-200 dark:hover:border-white/[0.16]'
                      }`}
                    >
                      <span
                        className={`mt-0.5 grid size-7 shrink-0 place-items-center rounded-xl border ${meta.badgeClass}`}
                      >
                        <Icon className="size-3.5" />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold leading-tight">{choice}</p>
                        <p className="mt-0.5 text-[10.5px] opacity-75">{meta.hint}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Tanggal */}
            <div>
              <div className="mb-1 flex items-center justify-between gap-2">
                <label
                  htmlFor={dateId}
                  className="text-[11px] font-semibold text-slate-600 dark:text-slate-300"
                >
                  Tanggal Keluar *
                </label>
                <div className="flex items-center gap-1.5 text-[10px] font-semibold">
                  <button
                    type="button"
                    onClick={() => {
                      setOutDate(getLocalDateString());
                      setDirty(true);
                    }}
                    className="cursor-pointer text-[#B8890D] hover:underline dark:text-[#F5C242]"
                  >
                    Hari ini
                  </button>
                  <span className="text-slate-300 dark:text-slate-600">·</span>
                  <button
                    type="button"
                    onClick={() => {
                      setOutDate(shiftLocalDays(-1));
                      setDirty(true);
                    }}
                    className="cursor-pointer text-slate-500 hover:underline dark:text-slate-400"
                  >
                    Kemarin
                  </button>
                </div>
              </div>
              <input
                id={dateId}
                type="date"
                required
                disabled={saving}
                value={outDate}
                onChange={(e) => {
                  setOutDate(e.target.value);
                  setDirty(true);
                }}
                className={`${FIELD_INPUT_CLASS} font-mono [color-scheme:light] dark:[color-scheme:dark]`}
              />
            </div>

            {/* Keterangan & Quick Templates */}
            <div>
              <label htmlFor={notesId} className={FIELD_LABEL_CLASS}>
                Keterangan Detail (Opsional)
              </label>
              <textarea
                id={notesId}
                rows={3}
                disabled={saving}
                value={notes}
                onChange={(e) => {
                  setNotes(e.target.value);
                  setDirty(true);
                }}
                placeholder="Contoh: Kemasan minyak goreng bocor saat ditata di rak"
                className="w-full resize-none rounded-xl border border-black/[0.08] bg-[#F7F8FA] px-3 py-2 text-xs text-[#141A21] outline-none transition-colors placeholder:text-slate-400 focus:border-[#F5C242] focus:bg-white focus:ring-2 focus:ring-[#F5C242]/20 disabled:opacity-60 dark:border-white/[0.08] dark:bg-[#171F28] dark:text-white dark:placeholder:text-slate-500 dark:focus:bg-[#0F1419]"
              />
              {activeReasonMeta.templates.length > 0 && (
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <span className="text-[10px] font-medium text-slate-400 dark:text-slate-500">
                    Template cepat:
                  </span>
                  {activeReasonMeta.templates.map((tpl) => (
                    <button
                      key={tpl}
                      type="button"
                      onClick={() => {
                        setNotes(tpl);
                        setDirty(true);
                      }}
                      className="cursor-pointer rounded-full border border-black/[0.08] bg-white px-2.5 py-0.5 text-[10.5px] text-slate-600 transition-colors hover:border-[#F5C242] hover:text-[#141A21] dark:border-white/[0.08] dark:bg-[#171F28] dark:text-slate-300 dark:hover:text-white"
                    >
                      + {tpl}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Footer Sticky */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-black/[0.06] bg-[#F7F8FA]/85 px-4 py-3 sm:px-5 dark:border-white/[0.08] dark:bg-[#0F1419]/85">
          <div className="flex items-center gap-3">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-slate-500 dark:text-slate-400">
                Pengurangan Stok
              </p>
              <p className="font-mono text-sm font-bold tabular-nums text-rose-600 sm:text-base dark:text-rose-400">
                -{Math.max(0, qtyNum)} {activeUnit}
                {estValue !== null && (
                  <span className="ml-2 text-xs font-semibold text-[#B8890D] dark:text-[#F5C242]">
                    ({formatRupiah(estValue)})
                  </span>
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={requestClose}
              className="h-9 cursor-pointer rounded-full border border-black/[0.08] bg-white px-4 text-xs font-semibold text-[#141A21] transition-colors hover:bg-[#F7F8FA] disabled:opacity-50 dark:border-white/[0.08] dark:bg-[#1E2732] dark:text-white dark:hover:bg-[#263140]"
            >
              Batal
            </button>
            <motion.button
              type="submit"
              whileTap={saving ? undefined : { scale: 0.97 }}
              disabled={saving || (!isArchivedProduct && products.length === 0) || maxAllowed <= 0}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full bg-[#F5C242] px-5 text-xs font-bold text-[#141A21] transition-colors hover:bg-[#E8B32E] disabled:opacity-50"
            >
              {saving && <Loader2 className="size-3.5 animate-spin" />}
              <span>
                {saving
                  ? 'Menyimpan…'
                  : isEdit
                    ? 'Simpan Perubahan'
                    : 'Simpan & Kurangi Stok'}
              </span>
            </motion.button>
          </div>
        </div>
      </motion.form>
    </motion.div>
  );
}

interface StockOutDetailDrawerProps {
  record: StockOutRecord;
  product: Product | undefined;
  relatedHistory: StockOutRecord[];
  currentIndex: number;
  totalCount: number;
  busy: boolean;
  copiedKey: string | null;
  keyboardEnabled: boolean;
  onClose: () => void;
  onSelectRecord: (id: string) => void;
  onPrev: () => void;
  onNext: () => void;
  onCopyText: (key: string, text: string, label: string) => void;
  onEdit: (rec: StockOutRecord) => void;
  onDuplicate: (rec: StockOutRecord) => void;
  onRequestDelete: (rec: StockOutRecord) => void;
}

function StockOutDetailDrawer({
  record,
  product,
  relatedHistory,
  currentIndex,
  totalCount,
  busy,
  copiedKey,
  keyboardEnabled,
  onClose,
  onSelectRecord,
  onPrev,
  onNext,
  onCopyText,
  onEdit,
  onDuplicate,
  onRequestDelete,
}: StockOutDetailDrawerProps) {
  const titleId = useId();
  const meta = getProductMeta(product);
  const qty = Math.max(0, toSafeNumber(record.quantity));
  const estValue = meta.unitValue !== null ? qty * meta.unitValue : null;
  const hasNav = currentIndex >= 0 && totalCount > 1;
  const totalProductOut =
    qty + relatedHistory.reduce((sum, r) => sum + Math.max(0, toSafeNumber(r.quantity)), 0);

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
      className="fixed inset-0 z-40 flex justify-end bg-[#0F1419]/70 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
    >
      <motion.aside
        initial={{ x: '100%' }}
        animate={{ x: 0 }}
        exit={{ x: '100%' }}
        transition={{ duration: 0.24, ease: EASE_OUT }}
        onClick={(e) => e.stopPropagation()}
        className="flex h-dvh w-full max-w-lg flex-col overflow-hidden border-l border-black/[0.08] bg-white dark:border-white/[0.1] dark:bg-[#141B22]"
      >
        {/* Header Sticky */}
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-black/[0.06] px-5 py-4 dark:border-white/[0.08]">
          <div className="min-w-0 space-y-1.5">
            <ReasonBadge reason={record.reason} />
            <h2
              id={titleId}
              className="truncate font-display text-lg font-bold tracking-tight text-[#141A21] dark:text-white"
            >
              {record.product_name}
            </h2>
            <p className="inline-flex items-center gap-1.5 font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
              <Calendar className="size-3" />
              <span>{formatDateIndo(record.out_date)}</span>
              {formatRelativeDateHint(record.out_date) && (
                <span>({formatRelativeDateHint(record.out_date)})</span>
              )}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup detail catatan"
            className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-full border border-black/[0.08] text-slate-500 hover:bg-[#F7F8FA] hover:text-[#141A21] dark:border-white/[0.08] dark:text-slate-400 dark:hover:bg-[#1E2732] dark:hover:text-white"
          >
            <X className="size-4" />
          </button>
        </div>

        {/* Body Scroll Mandiri */}
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-5 py-4">
          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-2xl border border-black/[0.06] bg-[#F7F8FA] p-3 dark:border-white/[0.08] dark:bg-[#171F28]">
              <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-slate-500 dark:text-slate-400">
                Keluar
              </p>
              <p className="mt-0.5 font-mono text-sm font-bold tabular-nums text-rose-600 sm:text-base dark:text-rose-400">
                -{qty} {record.unit}
              </p>
            </div>
            <div className="rounded-2xl border border-black/[0.06] bg-[#F7F8FA] p-3 dark:border-white/[0.08] dark:bg-[#171F28]">
              <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-slate-500 dark:text-slate-400">
                Stok Kini
              </p>
              <p className="mt-0.5 font-mono text-sm font-bold tabular-nums text-[#141A21] sm:text-base dark:text-white">
                {product ? `${product.stock} ${product.unit}` : 'Arsip'}
              </p>
            </div>
            <div className="rounded-2xl border border-black/[0.06] bg-[#F7F8FA] p-3 dark:border-white/[0.08] dark:bg-[#171F28]">
              <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-slate-500 dark:text-slate-400">
                {meta.basis ? `Est. ${meta.basis}` : 'Est. Nilai'}
              </p>
              <p className="mt-0.5 truncate font-mono text-sm font-bold tabular-nums text-[#B8890D] sm:text-base dark:text-[#F5C242]">
                {estValue !== null ? formatRupiah(estValue) : '—'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                onCopyText(
                  `sum-${record.id}`,
                  buildRecordSummaryText(record, meta),
                  'Ringkasan catatan disalin'
                )
              }
              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border border-black/[0.08] bg-white px-3 text-xs font-semibold text-[#141A21] hover:border-[#F5C242] dark:border-white/[0.08] dark:bg-[#1E2732] dark:text-white"
            >
              {copiedKey === `sum-${record.id}` ? (
                <Check className="size-3.5 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <Copy className="size-3.5" />
              )}
              <span>{copiedKey === `sum-${record.id}` ? 'Tersalin' : 'Salin Ringkasan'}</span>
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => onDuplicate(record)}
              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border border-black/[0.08] bg-white px-3 text-xs font-semibold text-[#141A21] hover:border-[#F5C242] disabled:opacity-45 dark:border-white/[0.08] dark:bg-[#1E2732] dark:text-white"
            >
              <Files className="size-3.5 text-[#B8890D] dark:text-[#F5C242]" />
              <span>Duplikat Catatan</span>
            </button>
          </div>

          <div className="flex items-start gap-2.5 rounded-2xl border border-black/[0.06] bg-[#F7F8FA]/80 p-3.5 text-xs dark:border-white/[0.08] dark:bg-[#171F28]/80">
            <StickyNote className="mt-0.5 size-3.5 shrink-0 text-slate-400 dark:text-slate-500" />
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-slate-400 dark:text-slate-500">
                Keterangan
              </p>
              <p className="mt-0.5 leading-relaxed text-[#141A21] wrap-break-word dark:text-slate-200">
                {record.notes?.trim() || 'Tidak ada keterangan tambahan.'}
              </p>
            </div>
          </div>

          {/* Riwayat Keluar Produk Sama */}
          {relatedHistory.length > 0 && (
            <div className="overflow-hidden rounded-2xl border border-black/[0.06] dark:border-white/[0.08]">
              <div className="flex items-center justify-between border-b border-black/[0.06] bg-[#F7F8FA] px-3.5 py-2 dark:border-white/[0.08] dark:bg-[#171F28]">
                <span className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400">
                  Riwayat Produk Ini ({relatedHistory.length} lainnya)
                </span>
                <span className="font-mono text-[10.5px] font-bold tabular-nums text-rose-600 dark:text-rose-400">
                  Total -{totalProductOut} {record.unit}
                </span>
              </div>
              <div className="divide-y divide-black/[0.06] dark:divide-white/[0.08]">
                {relatedHistory.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectRecord(item.id)}
                    className="flex w-full cursor-pointer items-center justify-between gap-2 px-3.5 py-2.5 text-left transition-colors hover:bg-[#F7F8FA] dark:hover:bg-[#171F28]"
                  >
                    <div className="min-w-0">
                      <p className="font-mono text-[11px] font-semibold tabular-nums text-[#141A21] dark:text-slate-200">
                        {formatDateIndo(item.out_date)}
                      </p>
                      <p className="truncate text-[10.5px] text-slate-500 dark:text-slate-400">
                        {item.reason}
                        {item.notes ? ` · ${item.notes}` : ''}
                      </p>
                    </div>
                    <span className="shrink-0 font-mono text-xs font-bold tabular-nums text-rose-600 dark:text-rose-400">
                      -{toSafeNumber(item.quantity)} {item.unit}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {hasNav && (
            <div className="flex items-center justify-end gap-1.5 pt-1">
              <button
                type="button"
                onClick={onPrev}
                aria-label="Catatan sebelumnya"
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
                aria-label="Catatan berikutnya"
                className="grid size-7 cursor-pointer place-items-center rounded-full border border-black/[0.08] bg-white text-[#141A21] hover:border-[#F5C242] dark:border-white/[0.08] dark:bg-[#1E2732] dark:text-white"
              >
                <ChevronRight className="size-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Footer Sticky */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-black/[0.06] bg-[#F7F8FA]/85 px-5 py-3 dark:border-white/[0.08] dark:bg-[#0F1419]/85">
          <button
            type="button"
            disabled={busy}
            onClick={() => onRequestDelete(record)}
            className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-full border border-rose-500/20 bg-rose-500/[0.07] px-3 text-xs font-semibold text-rose-600 hover:bg-rose-500/15 disabled:opacity-45 dark:border-rose-400/20 dark:text-rose-400"
          >
            <Trash2 className="size-3.5" />
            <span>Hapus &amp; Kembalikan</span>
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => onEdit(record)}
            className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full bg-[#F5C242] px-4 text-xs font-bold text-[#141A21] hover:bg-[#E8B32E] disabled:opacity-45"
          >
            <Pencil className="size-3.5" />
            <span>Edit Catatan</span>
          </button>
        </div>
      </motion.aside>
    </motion.div>
  );
}

interface DeleteStockOutModalProps {
  target: Exclude<DeleteTarget, null>;
  productById: Map<string, Product>;
  deleting: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

function DeleteStockOutModal({
  target,
  productById,
  deleting,
  onCancel,
  onConfirm,
}: DeleteStockOutModalProps) {
  const titleId = useId();
  const isBulk = target.mode === 'bulk';
  const recordsList = useMemo(
    () => (target.mode === 'bulk' ? target.records : [target.record]),
    [target]
  );

  const restoreImpacts = useMemo(() => {
    const agg = new Map<
      string,
      { id: string; name: string; unit: string; current: number; restore: number; hasCatalog: boolean }
    >();
    for (const r of recordsList) {
      const prod = productById.get(r.product_id);
      const qty = Math.max(0, toSafeNumber(r.quantity));
      const existing = agg.get(r.product_id);
      if (existing) {
        existing.restore += qty;
      } else {
        agg.set(r.product_id, {
          id: r.product_id,
          name: r.product_name || prod?.name || 'Produk',
          unit: r.unit || prod?.unit || 'pcs',
          current: prod ? Math.max(0, toSafeNumber(prod.stock)) : 0,
          restore: qty,
          hasCatalog: Boolean(prod),
        });
      }
    }
    return Array.from(agg.values());
  }, [recordsList, productById]);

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
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F1419]/80 p-4 backdrop-blur-[2px]"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 8 }}
        transition={{ duration: 0.2, ease: EASE_OUT }}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[88dvh] w-full max-w-md flex-col overflow-hidden rounded-3xl border border-black/[0.08] bg-white p-5 dark:border-white/[0.1] dark:bg-[#141B22]"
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
              {isBulk
                ? `Hapus ${recordsList.length} catatan barang keluar?`
                : `Hapus catatan “${recordsList[0]?.product_name ?? ''}”?`}
            </h2>
            <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              Stok produk dari catatan yang dihapus akan dikembalikan secara otomatis.
            </p>
          </div>
        </div>

        {restoreImpacts.length > 0 && (
          <div className="mt-3 overflow-hidden rounded-2xl border border-black/[0.06] dark:border-white/[0.08]">
            <div className="border-b border-black/[0.06] bg-[#F7F8FA] px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.1em] text-slate-500 dark:border-white/[0.08] dark:bg-[#171F28] dark:text-slate-400">
              Dampak Pengembalian Stok ({restoreImpacts.length} produk)
            </div>
            <div className="max-h-52 divide-y divide-black/[0.06] overflow-y-auto overscroll-contain dark:divide-white/[0.08]">
              {restoreImpacts.map((s) => (
                <div
                  key={s.id}
                  className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
                >
                  <span className="truncate font-medium text-[#141A21] dark:text-slate-200">
                    {s.name}
                  </span>
                  <span className="shrink-0 font-mono text-[11px] font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                    +{s.restore} {s.unit}
                    {s.hasCatalog && (
                      <span className="ml-1 text-[10px] opacity-80">
                        ({s.current}→{s.current + s.restore})
                      </span>
                    )}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="mt-5 flex items-center justify-end gap-2">
          <button
            type="button"
            disabled={deleting}
            onClick={onCancel}
            className="h-9 cursor-pointer rounded-full border border-black/[0.08] bg-white px-4 text-xs font-semibold text-[#141A21] hover:bg-[#F7F8FA] disabled:opacity-50 dark:border-white/[0.08] dark:bg-[#1E2732] dark:text-white"
          >
            Batal
          </button>
          <motion.button
            type="button"
            whileTap={deleting ? undefined : { scale: 0.97 }}
            disabled={deleting}
            onClick={onConfirm}
            className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full bg-rose-600 px-4 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-60"
          >
            {deleting && <Loader2 className="size-3.5 animate-spin" />}
            <span>{deleting ? 'Menghapus…' : 'Hapus & Kembalikan Stok'}</span>
          </motion.button>
        </div>
      </motion.div>
    </motion.div>
  );
}

export function AdminStockOutView() {
  const toast = useToast();
  const toastRef = useRef(toast);
  const mountedRef = useRef(true);
  const requestIdRef = useRef(0);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const [records, setRecords] = useState<StockOutRecord[] | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [partialWarning, setPartialWarning] = useState<string | null>(null);
  const [lastUpdatedTs, setLastUpdatedTs] = useState<number | null>(null);

  // View & Filters
  const [viewMode, setViewMode] = useState<ViewMode>('records');
  const [query, setQuery] = useState('');
  const [reasonFilter, setReasonFilter] = useState('ALL');
  const [datePreset, setDatePreset] = useState<DatePreset>('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [sortBy, setSortBy] = useState<RecordSort>('date_desc');
  const [density, setDensity] = useState<DensityMode>('compact');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(PAGE_SIZE_OPTIONS[0]);

  // Interactive UI State
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [formState, setFormState] = useState<FormOpenState>({
    open: false,
    mode: 'create',
    source: null,
  });
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const searchId = useId();
  const reasonFilterId = useId();
  const sortSelectId = useId();
  const dateFromId = useId();
  const dateToId = useId();
  const pageSizeId = useId();

  useEffect(() => {
    toastRef.current = toast;
  }, [toast]);

  const anyModalOpen = formState.open || detailId !== null || deleteTarget !== null;

  useEffect(() => {
    mountedRef.current = true;
    try {
      const saved = window.localStorage.getItem(DENSITY_STORAGE_KEY);
      if (saved === 'compact' || saved === 'comfortable') setDensity(saved);
    } catch {
      // abaikan
    }
    return () => {
      mountedRef.current = false;
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!anyModalOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [anyModalOpen]);

  useEffect(() => {
    const onShortcut = (e: KeyboardEvent) => {
      if (anyModalOpen || e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) {
        return;
      }
      if (e.key === '/') {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key.toLowerCase() === 'n') {
        e.preventDefault();
        setFormState({ open: true, mode: 'create', source: null });
      }
    };
    window.addEventListener('keydown', onShortcut);
    return () => window.removeEventListener('keydown', onShortcut);
  }, [anyModalOpen]);

  const loadAll = useCallback(async (isRefresh: boolean) => {
    const reqId = ++requestIdRef.current;
    if (isRefresh) setRefreshing(true);
    setError(null);
    setPartialWarning(null);

    const [outRes, prodRes] = await Promise.allSettled([
      apiFetch<StockOutRecord[]>('/api/admin/stock-out'),
      apiFetch<Product[]>('/api/admin/products'),
    ]);

    if (!mountedRef.current || reqId !== requestIdRef.current) return;

    if (outRes.status === 'fulfilled') {
      setRecords(Array.isArray(outRes.value) ? outRes.value : []);
      setLastUpdatedTs(Date.now());
    } else {
      const msg = errorMessage(outRes.reason);
      setError(msg);
      toastRef.current.error(msg);
    }

    if (prodRes.status === 'fulfilled') {
      setProducts(Array.isArray(prodRes.value) ? prodRes.value : []);
    } else if (outRes.status === 'fulfilled') {
      setPartialWarning(
        'Daftar produk gagal dimuat. Pilihan produk & estimasi nilai sementara belum lengkap.'
      );
    }

    setLoading(false);
    setRefreshing(false);
  }, []);

  useEffect(() => {
    void loadAll(false);
  }, [loadAll]);

  const recordList = useMemo(() => records ?? [], [records]);

  const productById = useMemo(() => {
    const map = new Map<string, Product>();
    for (const p of products) map.set(p.id, p);
    return map;
  }, [products]);

  const getRecordEstValue = useCallback(
    (rec: StockOutRecord) => {
      const meta = getProductMeta(productById.get(rec.product_id));
      if (meta.unitValue === null) return null;
      return Math.max(0, toSafeNumber(rec.quantity)) * meta.unitValue;
    },
    [productById]
  );

  const availableReasons = useMemo(() => {
    const counts = new Map<string, number>();
    for (const r of REASONS) counts.set(r, 0);
    for (const rec of recordList) {
      counts.set(rec.reason, (counts.get(rec.reason) ?? 0) + 1);
    }
    return Array.from(counts.entries()).map(([name, count]) => ({ name, count }));
  }, [recordList]);

  const dateRangeInverted = Boolean(dateFrom && dateTo && dateFrom > dateTo);

  const dateAndQueryFiltered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return recordList.filter((r) => {
      const d = normalizeYmd(r.out_date);
      if (dateFrom && d < dateFrom) return false;
      if (dateTo && d > dateTo) return false;
      if (!q) return true;
      return (
        (r.product_name ?? '').toLowerCase().includes(q) ||
        (r.reason ?? '').toLowerCase().includes(q) ||
        (r.notes ?? '').toLowerCase().includes(q)
      );
    });
  }, [recordList, query, dateFrom, dateTo]);

  const filteredRecords = useMemo(() => {
    const matched =
      reasonFilter === 'ALL'
        ? dateAndQueryFiltered
        : dateAndQueryFiltered.filter((r) => r.reason === reasonFilter);

    return [...matched].sort((a, b) => {
      if (sortBy === 'date_asc') {
        const diff = normalizeYmd(a.out_date).localeCompare(normalizeYmd(b.out_date));
        return diff !== 0 ? diff : a.product_name.localeCompare(b.product_name, 'id');
      }
      if (sortBy === 'qty_desc') {
        return toSafeNumber(b.quantity) - toSafeNumber(a.quantity);
      }
      if (sortBy === 'qty_asc') {
        return toSafeNumber(a.quantity) - toSafeNumber(b.quantity);
      }
      if (sortBy === 'value_desc') {
        return (getRecordEstValue(b) ?? -1) - (getRecordEstValue(a) ?? -1);
      }
      if (sortBy === 'product_asc') {
        return (a.product_name ?? '').localeCompare(b.product_name ?? '', 'id');
      }
      const diff = normalizeYmd(b.out_date).localeCompare(normalizeYmd(a.out_date));
      return diff !== 0 ? diff : (b.id ?? '').localeCompare(a.id ?? '');
    });
  }, [dateAndQueryFiltered, reasonFilter, sortBy, getRecordEstValue]);

  const stats = useMemo(() => {
    let totalUnits = 0;
    let totalEstValue = 0;
    let hasCost = false;
    let hasSell = false;
    let valuedCount = 0;
    const skuSet = new Set<string>();
    const byReasonUnits = new Map<string, number>();

    for (const r of filteredRecords) {
      const qty = Math.max(0, toSafeNumber(r.quantity));
      totalUnits += qty;
      skuSet.add(r.product_id);
      byReasonUnits.set(r.reason, (byReasonUnits.get(r.reason) ?? 0) + qty);

      const meta = getProductMeta(productById.get(r.product_id));
      if (meta.unitValue !== null) {
        totalEstValue += qty * meta.unitValue;
        valuedCount += 1;
        if (meta.basis === 'HPP') hasCost = true;
        else if (meta.basis === 'Harga jual') hasSell = true;
      }
    }

    let topReason = '';
    let topReasonUnits = 0;
    for (const [name, u] of byReasonUnits.entries()) {
      if (u > topReasonUnits) {
        topReasonUnits = u;
        topReason = name;
      }
    }

    const valueBasisLabel =
      valuedCount === 0
        ? 'Belum ada data harga'
        : hasCost && hasSell
          ? 'Campuran HPP & harga jual'
          : hasCost
            ? 'Basis HPP katalog'
            : 'Basis harga jual';

    return {
      recordCount: filteredRecords.length,
      skuCount: skuSet.size,
      totalUnits,
      totalEstValue,
      valuedCount,
      valueBasisLabel,
      topReason: topReasonUnits > 0 ? topReason : null,
      topReasonUnits,
    };
  }, [filteredRecords, productById]);

  const reasonSummaryRows = useMemo<ReasonSummaryRow[]>(() => {
    const map = new Map<
      string,
      { recordCount: number; skuSet: Set<string>; totalUnits: number; estValue: number }
    >();
    let grandUnits = 0;
    const grandRecords = filteredRecords.length;

    for (const r of filteredRecords) {
      const qty = Math.max(0, toSafeNumber(r.quantity));
      grandUnits += qty;
      const val = getRecordEstValue(r) ?? 0;
      const existing = map.get(r.reason);
      if (existing) {
        existing.recordCount += 1;
        existing.skuSet.add(r.product_id);
        existing.totalUnits += qty;
        existing.estValue += val;
      } else {
        map.set(r.reason, {
          recordCount: 1,
          skuSet: new Set([r.product_id]),
          totalUnits: qty,
          estValue: val,
        });
      }
    }

    return Array.from(map.entries())
      .map(([reason, d]) => ({
        reason,
        recordCount: d.recordCount,
        skuCount: d.skuSet.size,
        totalUnits: d.totalUnits,
        unitSharePct: grandUnits > 0 ? (d.totalUnits / grandUnits) * 100 : 0,
        recordSharePct: grandRecords > 0 ? (d.recordCount / grandRecords) * 100 : 0,
        estValue: d.estValue,
      }))
      .sort((a, b) => b.totalUnits - a.totalUnits);
  }, [filteredRecords, getRecordEstValue]);

  const topProductRows = useMemo<TopProductRow[]>(() => {
    const map = new Map<
      string,
      {
        productName: string;
        unit: string;
        recordCount: number;
        totalUnits: number;
        estValue: number;
        reasonCounts: Map<string, number>;
      }
    >();

    for (const r of filteredRecords) {
      const qty = Math.max(0, toSafeNumber(r.quantity));
      const val = getRecordEstValue(r) ?? 0;
      const existing = map.get(r.product_id);
      if (existing) {
        existing.recordCount += 1;
        existing.totalUnits += qty;
        existing.estValue += val;
        existing.reasonCounts.set(r.reason, (existing.reasonCounts.get(r.reason) ?? 0) + qty);
      } else {
        const rc = new Map<string, number>();
        rc.set(r.reason, qty);
        map.set(r.product_id, {
          productName: r.product_name || productById.get(r.product_id)?.name || 'Produk',
          unit: r.unit || productById.get(r.product_id)?.unit || 'pcs',
          recordCount: 1,
          totalUnits: qty,
          estValue: val,
          reasonCounts: rc,
        });
      }
    }

    return Array.from(map.entries())
      .map(([productId, d]) => {
        let topReason = '-';
        let max = 0;
        for (const [rs, c] of d.reasonCounts.entries()) {
          if (c > max) {
            max = c;
            topReason = rs;
          }
        }
        return {
          productId,
          productName: d.productName,
          unit: d.unit,
          recordCount: d.recordCount,
          totalUnits: d.totalUnits,
          topReason,
          estValue: d.estValue,
        };
      })
      .sort((a, b) => b.totalUnits - a.totalUnits)
      .slice(0, 20);
  }, [filteredRecords, getRecordEstValue, productById]);

  const totalPages = Math.max(1, Math.ceil(filteredRecords.length / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const startIndex = (safePage - 1) * pageSize;
  const paginatedRecords = useMemo(
    () => filteredRecords.slice(startIndex, startIndex + pageSize),
    [filteredRecords, startIndex, pageSize]
  );

  const activeSelectedIds = useMemo(() => {
    if (selectedIds.length === 0 || recordList.length === 0) return [];
    const valid = new Set(recordList.map((r) => r.id));
    return selectedIds.filter((id) => valid.has(id));
  }, [selectedIds, recordList]);
  const selectedSet = useMemo(() => new Set(activeSelectedIds), [activeSelectedIds]);
  const allPageSelected =
    paginatedRecords.length > 0 && paginatedRecords.every((r) => selectedSet.has(r.id));
  const allFilteredSelected =
    filteredRecords.length > 0 && filteredRecords.every((r) => selectedSet.has(r.id));

  const detailIndex = useMemo(() => {
    if (!detailId) return -1;
    return filteredRecords.findIndex((r) => r.id === detailId);
  }, [filteredRecords, detailId]);

  const detailRecord = useMemo(() => {
    if (!detailId) return null;
    if (detailIndex >= 0) return filteredRecords[detailIndex] ?? null;
    return recordList.find((r) => r.id === detailId) ?? null;
  }, [detailId, detailIndex, filteredRecords, recordList]);

  const detailRelatedHistory = useMemo(() => {
    if (!detailRecord) return [];
    return recordList
      .filter((r) => r.product_id === detailRecord.product_id && r.id !== detailRecord.id)
      .sort((a, b) => normalizeYmd(b.out_date).localeCompare(normalizeYmd(a.out_date)))
      .slice(0, 5);
  }, [detailRecord, recordList]);

  const exportSourceRecords = useMemo(
    () =>
      activeSelectedIds.length > 0
        ? recordList.filter((r) => selectedSet.has(r.id))
        : filteredRecords,
    [activeSelectedIds.length, recordList, selectedSet, filteredRecords]
  );

  const exportRows = useMemo(
    () =>
      exportSourceRecords.map((r) => {
        const val = getRecordEstValue(r);
        return {
          date: normalizeYmd(r.out_date),
          product: r.product_name,
          qty: `${toSafeNumber(r.quantity)} ${r.unit}`,
          reason: r.reason,
          est_value: val !== null ? formatRupiah(val) : '-',
          notes: r.notes || '-',
        };
      }),
    [exportSourceRecords, getRecordEstValue]
  );

  const exportUnitsTotal = useMemo(
    () => exportSourceRecords.reduce((sum, r) => sum + Math.max(0, toSafeNumber(r.quantity)), 0),
    [exportSourceRecords]
  );

  const exportEstValueTotal = useMemo(
    () => exportSourceRecords.reduce((sum, r) => sum + (getRecordEstValue(r) ?? 0), 0),
    [exportSourceRecords, getRecordEstValue]
  );

  const hasActiveFilter =
    query.trim().length > 0 ||
    reasonFilter !== 'ALL' ||
    datePreset !== 'all' ||
    Boolean(dateFrom) ||
    Boolean(dateTo) ||
    sortBy !== 'date_desc';

  const handleSelectDatePreset = useCallback((preset: DatePreset) => {
    setDatePreset(preset);
    setPage(1);
    if (preset === 'all') {
      setDateFrom('');
      setDateTo('');
    } else if (preset === 'today') {
      const today = getLocalDateString();
      setDateFrom(today);
      setDateTo(today);
    } else if (preset === '7d') {
      setDateFrom(shiftLocalDays(-6));
      setDateTo(getLocalDateString());
    } else if (preset === '30d') {
      setDateFrom(shiftLocalDays(-29));
      setDateTo(getLocalDateString());
    } else if (preset === 'month') {
      setDateFrom(getMonthStartString());
      setDateTo(getLocalDateString());
    }
  }, []);

  const handleResetFilters = useCallback(() => {
    setQuery('');
    setReasonFilter('ALL');
    setDatePreset('all');
    setDateFrom('');
    setDateTo('');
    setSortBy('date_desc');
    setPage(1);
  }, []);

  const handleToggleDensity = useCallback(() => {
    setDensity((prev) => {
      const next: DensityMode = prev === 'compact' ? 'comfortable' : 'compact';
      try {
        window.localStorage.setItem(DENSITY_STORAGE_KEY, next);
      } catch {
        // abaikan
      }
      return next;
    });
  }, []);

  const handleToggleSelect = useCallback((id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }, []);

  const handleToggleSelectPage = useCallback(() => {
    const pageIds = paginatedRecords.map((r) => r.id);
    if (pageIds.length === 0) return;
    if (allPageSelected) {
      const pageSet = new Set(pageIds);
      setSelectedIds((prev) => prev.filter((id) => !pageSet.has(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...pageIds])));
    }
  }, [paginatedRecords, allPageSelected]);

  const handleToggleSortCol = useCallback((col: 'date' | 'product' | 'qty' | 'value') => {
    setSortBy((prev) => {
      if (col === 'date') return prev === 'date_desc' ? 'date_asc' : 'date_desc';
      if (col === 'qty') return prev === 'qty_desc' ? 'qty_asc' : 'qty_desc';
      if (col === 'value') return prev === 'value_desc' ? 'date_desc' : 'value_desc';
      return prev === 'product_asc' ? 'date_desc' : 'product_asc';
    });
    setPage(1);
  }, []);

  const handleCopyText = useCallback(async (key: string, text: string, label: string) => {
    const ok = await copyTextSafe(text);
    if (!ok) {
      toastRef.current.error('Gagal menyalin ke clipboard');
      return;
    }
    setCopiedKey(key);
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    copyTimerRef.current = setTimeout(() => setCopiedKey(null), 1800);
    toastRef.current.success(label);
  }, []);

  const handleOpenCreate = useCallback(() => {
    setFormState({ open: true, mode: 'create', source: null });
  }, []);

  const handleOpenEdit = useCallback((rec: StockOutRecord) => {
    setFormState({ open: true, mode: 'edit', source: rec });
  }, []);

  const handleOpenDuplicate = useCallback((rec: StockOutRecord) => {
    setDetailId(null);
    setFormState({ open: true, mode: 'duplicate', source: rec });
  }, []);

  const handleFormSaved = useCallback(
    async (msg: string) => {
      setFormState({ open: false, mode: 'create', source: null });
      toastRef.current.success(msg);
      await loadAll(true);
    },
    [loadAll]
  );

  const handleConfirmDelete = useCallback(async () => {
    if (!deleteTarget) return;

    if (deleteTarget.mode === 'single') {
      const target = deleteTarget.record;
      setBusyId(target.id);
      try {
        await apiFetch(`/api/admin/stock-out/${target.id}`, { method: 'DELETE' });
        if (!mountedRef.current) return;
        setDeleteTarget(null);
        if (detailId === target.id) setDetailId(null);
        setSelectedIds((prev) => prev.filter((id) => id !== target.id));
        toastRef.current.success('Catatan dihapus & stok dikembalikan');
        await loadAll(true);
      } catch (e) {
        if (!mountedRef.current) return;
        toastRef.current.error(errorMessage(e));
      } finally {
        if (mountedRef.current) setBusyId(null);
      }
      return;
    }

    const targets = deleteTarget.records;
    setBulkBusy(true);
    try {
      const results = await Promise.allSettled(
        targets.map((rec) =>
          apiFetch(`/api/admin/stock-out/${rec.id}`, { method: 'DELETE' })
        )
      );
      if (!mountedRef.current) return;

      const removed = new Set<string>();
      const failedIds: string[] = [];
      results.forEach((res, idx) => {
        if (res.status === 'fulfilled') removed.add(targets[idx].id);
        else failedIds.push(targets[idx].id);
      });

      setDeleteTarget(null);
      if (detailId && removed.has(detailId)) setDetailId(null);

      if (removed.size > 0) {
        toastRef.current.success(`${removed.size} catatan dihapus & stok dikembalikan`);
      }
      if (failedIds.length > 0) {
        toastRef.current.error(`${failedIds.length} catatan gagal dihapus`);
        setSelectedIds(failedIds);
      } else {
        setSelectedIds([]);
      }
      await loadAll(true);
    } finally {
      if (mountedRef.current) setBulkBusy(false);
    }
  }, [deleteTarget, detailId, loadAll]);

  const handlePrevDetail = useCallback(() => {
    if (filteredRecords.length <= 1 || detailIndex < 0) return;
    const prevIdx = (detailIndex - 1 + filteredRecords.length) % filteredRecords.length;
    setDetailId(filteredRecords[prevIdx].id);
  }, [filteredRecords, detailIndex]);

  const handleNextDetail = useCallback(() => {
    if (filteredRecords.length <= 1 || detailIndex < 0) return;
    const nextIdx = (detailIndex + 1) % filteredRecords.length;
    setDetailId(filteredRecords[nextIdx].id);
  }, [filteredRecords, detailIndex]);

  if (loading && records === null) {
    return <StockOutSkeleton />;
  }

  const rangeStart = filteredRecords.length === 0 ? 0 : startIndex + 1;
  const rangeEnd = Math.min(startIndex + pageSize, filteredRecords.length);
  const lastUpdatedLabel = formatTimeOnly(lastUpdatedTs);
  const padY = density === 'compact' ? 'py-2' : 'py-3';
  const exportSubtitle =
    activeSelectedIds.length > 0
      ? `${activeSelectedIds.length} catatan terpilih`
      : `Kategori: ${reasonFilter === 'ALL' ? 'Semua Alasan' : reasonFilter} | Periode: ${dateFrom || 'Awal'} s/d ${dateTo || 'Hari Ini'}`;

  const contentViewKey =
    records === null && error
      ? 'error'
      : filteredRecords.length === 0
        ? `empty-${viewMode}-${reasonFilter}-${datePreset}`
        : viewMode === 'summary'
          ? `summary-${reasonFilter}-${datePreset}`
          : `records-${safePage}-${pageSize}-${sortBy}`;

  return (
    <MotionConfig reducedMotion="user">
      <div className="container-page space-y-3.5 py-5 pb-28 sm:py-6 lg:pb-10">
        {/* Header Kompak */}
        <motion.header
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, ease: EASE_OUT }}
          className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between"
        >
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="size-1.5 rounded-full bg-[#F5C242]" aria-hidden="true" />
              <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#B8890D] dark:text-[#F5C242]">
                Logistik &amp; Koreksi Stok
              </span>
              {lastUpdatedLabel && (
                <span className="font-mono text-[10.5px] tabular-nums text-slate-400 dark:text-slate-500">
                  · Diperbarui {lastUpdatedLabel}
                </span>
              )}
            </div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-[#141A21] dark:text-white">
              Barang Keluar (Non-Penjualan)
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <ExportReportModal
              title="Laporan Barang Keluar Non-Penjualan"
              subtitle={exportSubtitle}
              fileName="laporan_barang_keluar"
              columns={[
                { header: 'Tanggal', key: 'date' },
                { header: 'Nama Produk', key: 'product' },
                { header: 'Jumlah Keluar', key: 'qty' },
                { header: 'Alasan Keluar', key: 'reason' },
                { header: 'Est. Nilai', key: 'est_value' },
                { header: 'Keterangan', key: 'notes' },
              ]}
              rows={exportRows}
              summaryLines={[
                { label: 'Total Catatan', value: `${exportSourceRecords.length} catatan` },
                { label: 'Total Unit Keluar', value: `${exportUnitsTotal} unit` },
                ...(exportEstValueTotal > 0
                  ? [
                      {
                        label: 'Estimasi Nilai Keluar',
                        value: formatRupiah(exportEstValueTotal),
                      },
                    ]
                  : []),
              ]}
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
              onClick={() => void loadAll(true)}
              title="Muat ulang data barang keluar"
              aria-label="Muat ulang data barang keluar"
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
              <span>Catat Barang Keluar</span>
            </motion.button>
          </div>
        </motion.header>

        {/* Banner Error / Partial Warning */}
        <AnimatePresence>
          {error && (
            <motion.div
              key="stock-out-error"
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              role="alert"
              className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-rose-500/20 bg-rose-500/[0.08] px-4 py-2.5 text-xs text-rose-700 dark:border-rose-400/20 dark:bg-rose-500/10 dark:text-rose-300"
            >
              <span className="flex items-center gap-2">
                <AlertCircle className="size-4 shrink-0" />
                <span>{error}</span>
              </span>
              <button
                type="button"
                onClick={() => void loadAll(true)}
                className="cursor-pointer rounded-full border border-rose-500/30 bg-white px-3 py-1 text-xs font-semibold text-rose-700 dark:bg-[#1E2732] dark:text-rose-300"
              >
                Coba lagi
              </button>
            </motion.div>
          )}
          {!error && partialWarning && (
            <motion.div
              key="stock-out-partial"
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-500/25 bg-amber-500/10 px-4 py-2 text-xs text-amber-800 dark:border-amber-400/25 dark:bg-amber-400/12 dark:text-amber-300"
            >
              <span className="flex items-center gap-2">
                <AlertTriangle className="size-3.5 shrink-0" />
                <span>{partialWarning}</span>
              </span>
              <button
                type="button"
                onClick={() => void loadAll(true)}
                className="cursor-pointer font-semibold underline hover:no-underline"
              >
                Muat ulang
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* 4 KPI Ringkas */}
        {records !== null && (
          <section
            aria-label="Ringkasan barang keluar non-penjualan"
            className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4"
          >
            <KpiCard
              index={0}
              label="Total Catatan"
              value={String(stats.recordCount)}
              sublabel={`${stats.skuCount} produk terdampak`}
              icon={FileText}
              tone="neutral"
              onClick={() => {
                setViewMode('records');
                setPage(1);
              }}
            />
            <KpiCard
              index={1}
              label="Total Unit Keluar"
              value={`-${stats.totalUnits}`}
              sublabel="Klik untuk rekap alasan"
              icon={PackageMinus}
              tone="danger"
              onClick={() => {
                setViewMode('summary');
                setPage(1);
              }}
            />
            <KpiCard
              index={2}
              label="Est. Nilai Keluar"
              value={stats.valuedCount > 0 ? formatRupiah(stats.totalEstValue) : '—'}
              sublabel={stats.valueBasisLabel}
              icon={Banknote}
              tone="accent"
              onClick={() => {
                if (stats.valuedCount > 0) {
                  setViewMode('records');
                  setSortBy((prev) => (prev === 'value_desc' ? 'date_desc' : 'value_desc'));
                  setPage(1);
                }
              }}
            />
            <KpiCard
              index={3}
              label="Alasan Terbanyak"
              value={stats.topReason ?? '—'}
              sublabel={
                stats.topReason
                  ? `-${stats.topReasonUnits} unit · klik filter`
                  : 'Belum ada data'
              }
              icon={Layers}
              tone="info"
              onClick={() => {
                if (!stats.topReason) return;
                setReasonFilter((prev) =>
                  prev === stats.topReason ? 'ALL' : stats.topReason!
                );
                setViewMode('records');
                setPage(1);
              }}
            />
          </section>
        )}

        {/* Toolbar Filter Ringkas */}
        <section
          aria-label="Filter dan pencarian barang keluar"
          className="space-y-2.5 rounded-2xl border border-black/[0.06] bg-white p-3 dark:border-white/[0.08] dark:bg-[#141B22]"
        >
          <div className="flex flex-col gap-2 xl:flex-row xl:items-center">
            {/* Switcher Mode */}
            <div className="inline-flex w-fit shrink-0 items-center gap-0.5 rounded-full border border-black/[0.06] bg-[#F7F8FA] p-0.5 dark:border-white/[0.08] dark:bg-[#0F1419]">
              {[
                { value: 'records' as const, label: 'Riwayat Keluar', icon: FileText },
                { value: 'summary' as const, label: 'Rekap Alasan', icon: PieChart },
              ].map((tab) => {
                const active = viewMode === tab.value;
                const Icon = tab.icon;
                return (
                  <button
                    key={tab.value}
                    type="button"
                    onClick={() => {
                      setViewMode(tab.value);
                      setPage(1);
                    }}
                    className={`relative inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-semibold transition-colors ${
                      active
                        ? 'text-[#141A21]'
                        : 'text-slate-600 hover:text-[#141A21] dark:text-slate-400 dark:hover:text-white'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="stock-out-view-pill"
                        transition={PILL_SPRING}
                        className="absolute inset-0 rounded-full bg-[#F5C242]"
                      />
                    )}
                    <Icon className="relative z-10 size-3" />
                    <span className="relative z-10 whitespace-nowrap">{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Search */}
            <div className="relative flex-1">
              <label htmlFor={searchId} className="sr-only">
                Cari nama produk, alasan, atau keterangan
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
                placeholder="Cari nama produk, alasan, atau keterangan… (/)"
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
                  className="absolute right-2 top-1/2 grid size-5 -translate-y-1/2 cursor-pointer place-items-center rounded-full text-slate-400 hover:text-[#141A21] dark:hover:text-white"
                >
                  <X className="size-3" />
                </button>
              )}
            </div>

            {/* Filter Alasan & Sort */}
            <div className="flex flex-wrap items-center gap-2">
              <label htmlFor={reasonFilterId} className="sr-only">
                Filter alasan barang keluar
              </label>
              <select
                id={reasonFilterId}
                value={reasonFilter}
                onChange={(e) => {
                  setReasonFilter(e.target.value);
                  setPage(1);
                }}
                className="h-9 max-w-[195px] cursor-pointer rounded-full border border-black/[0.06] bg-[#F7F8FA] px-3 text-xs font-medium text-[#141A21] outline-none [color-scheme:light] focus:border-[#F5C242] dark:border-white/[0.08] dark:bg-[#171F28] dark:text-white dark:[color-scheme:dark]"
              >
                <option value="ALL">Semua Alasan ({recordList.length})</option>
                {availableReasons.map((r) => (
                  <option key={r.name} value={r.name}>
                    {r.name} ({r.count})
                  </option>
                ))}
              </select>

              <div className="relative">
                <label htmlFor={sortSelectId} className="sr-only">
                  Urutkan catatan
                </label>
                <ArrowUpDown className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
                <select
                  id={sortSelectId}
                  value={sortBy}
                  onChange={(e) => {
                    setSortBy(e.target.value as RecordSort);
                    setPage(1);
                  }}
                  className="h-9 cursor-pointer rounded-full border border-black/[0.06] bg-[#F7F8FA] pl-8 pr-3 text-xs font-medium text-[#141A21] outline-none [color-scheme:light] focus:border-[#F5C242] dark:border-white/[0.08] dark:bg-[#171F28] dark:text-white dark:[color-scheme:dark]"
                >
                  {SORT_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </div>

              <AnimatePresence>
                {hasActiveFilter && (
                  <motion.button
                    key="reset-stock-out-filter"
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

          {/* Preset Tanggal & Rentang Kustom */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="max-w-full overflow-x-auto">
              <div className="inline-flex min-w-max items-center gap-0.5 rounded-full border border-black/[0.06] bg-[#F7F8FA] p-0.5 dark:border-white/[0.08] dark:bg-[#0F1419]">
                {DATE_PRESETS.map((preset) => {
                  const active = datePreset === preset.value;
                  return (
                    <button
                      key={preset.value}
                      type="button"
                      onClick={() => handleSelectDatePreset(preset.value)}
                      className={`relative cursor-pointer rounded-full px-3 py-1 text-[11px] font-semibold transition-colors ${
                        active
                          ? 'text-[#141A21]'
                          : 'text-slate-600 hover:text-[#141A21] dark:text-slate-400 dark:hover:text-white'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="stock-out-preset-pill"
                          transition={PILL_SPRING}
                          className="absolute inset-0 rounded-full bg-[#F5C242]"
                        />
                      )}
                      <span className="relative z-10 whitespace-nowrap">{preset.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {(datePreset === 'custom' || dateFrom || dateTo) && (
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <label htmlFor={dateFromId} className="sr-only">
                  Dari tanggal
                </label>
                <input
                  id={dateFromId}
                  type="date"
                  value={dateFrom}
                  onChange={(e) => {
                    setDatePreset('custom');
                    setDateFrom(e.target.value);
                    setPage(1);
                  }}
                  className="h-8 rounded-full border border-black/[0.06] bg-[#F7F8FA] px-2.5 font-mono text-[11px] text-[#141A21] outline-none [color-scheme:light] focus:border-[#F5C242] dark:border-white/[0.08] dark:bg-[#171F28] dark:text-white dark:[color-scheme:dark]"
                />
                <span className="text-[11px] text-slate-400 dark:text-slate-500">s/d</span>
                <label htmlFor={dateToId} className="sr-only">
                  Sampai tanggal
                </label>
                <input
                  id={dateToId}
                  type="date"
                  value={dateTo}
                  onChange={(e) => {
                    setDatePreset('custom');
                    setDateTo(e.target.value);
                    setPage(1);
                  }}
                  className="h-8 rounded-full border border-black/[0.06] bg-[#F7F8FA] px-2.5 font-mono text-[11px] text-[#141A21] outline-none [color-scheme:light] focus:border-[#F5C242] dark:border-white/[0.08] dark:bg-[#171F28] dark:text-white dark:[color-scheme:dark]"
                />
                {dateRangeInverted && (
                  <button
                    type="button"
                    onClick={() => {
                      const tmp = dateFrom;
                      setDateFrom(dateTo);
                      setDateTo(tmp);
                      setPage(1);
                    }}
                    className="cursor-pointer rounded-full bg-amber-500/15 px-2.5 py-1 text-[10.5px] font-bold text-amber-800 hover:bg-amber-500/25 dark:text-amber-300"
                  >
                    Tanggal terbalik · Tukar
                  </button>
                )}
              </div>
            )}
          </div>
        </section>

        {/* Bulk Action Bar */}
        <AnimatePresence>
          {viewMode === 'records' && activeSelectedIds.length > 0 && (
            <motion.div
              key="stock-out-bulk-bar"
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.16, ease: EASE_OUT }}
              className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#F5C242]/45 bg-[#F5C242]/[0.09] px-3.5 py-2 dark:border-[#F5C242]/35 dark:bg-[#F5C242]/[0.1]"
            >
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-mono font-bold tabular-nums text-[#141A21] dark:text-white">
                  {activeSelectedIds.length} catatan dipilih
                </span>
                {!allFilteredSelected && filteredRecords.length > paginatedRecords.length && (
                  <button
                    type="button"
                    onClick={() => setSelectedIds(filteredRecords.map((r) => r.id))}
                    className="cursor-pointer text-[11px] font-semibold text-[#8F6907] underline hover:no-underline dark:text-[#F5C242]"
                  >
                    Pilih semua {filteredRecords.length} catatan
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
              <button
                type="button"
                disabled={bulkBusy}
                onClick={() => {
                  const targets = recordList.filter((r) => selectedSet.has(r.id));
                  if (targets.length > 0) setDeleteTarget({ mode: 'bulk', records: targets });
                }}
                className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-full bg-rose-600 px-3 text-[11px] font-bold text-white hover:bg-rose-700 disabled:opacity-45"
              >
                <Trash2 className="size-3" />
                <span>Hapus Terpilih</span>
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Panel Data Utama dengan Scroll Independen */}
        <section
          aria-label={
            viewMode === 'records'
              ? 'Tabel riwayat barang keluar'
              : 'Rekap barang keluar per alasan dan produk'
          }
          className="overflow-hidden rounded-3xl border border-black/[0.06] bg-white dark:border-white/[0.08] dark:bg-[#141B22]"
        >
          {/* Sub-header Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-black/[0.06] px-4 py-2.5 dark:border-white/[0.08]">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {records === null && error ? (
                <span>Gagal memuat data</span>
              ) : filteredRecords.length > 0 ? (
                viewMode === 'records' ? (
                  <>
                    <span className="font-mono font-semibold tabular-nums text-[#141A21] dark:text-white">
                      {rangeStart}–{rangeEnd}
                    </span>{' '}
                    dari{' '}
                    <span className="font-mono font-semibold tabular-nums text-[#141A21] dark:text-white">
                      {filteredRecords.length}
                    </span>{' '}
                    catatan
                  </>
                ) : (
                  <>
                    Rekap{' '}
                    <span className="font-mono font-semibold tabular-nums text-[#141A21] dark:text-white">
                      {reasonSummaryRows.length}
                    </span>{' '}
                    alasan ·{' '}
                    <span className="font-mono font-semibold tabular-nums text-[#141A21] dark:text-white">
                      {stats.skuCount}
                    </span>{' '}
                    produk
                  </>
                )
              ) : (
                <span>0 data ditampilkan</span>
              )}
            </p>
            <p className="hidden text-[11px] text-slate-400 lg:block dark:text-slate-500">
              Scroll mandiri di dalam tabel · Tekan <kbd className="font-mono font-semibold">N</kbd>{' '}
              untuk catat baru
            </p>
          </div>

          <AnimatePresence mode="wait">
            {records === null && error ? (
              <motion.div
                key={contentViewKey}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                className="flex flex-col items-center justify-center px-6 py-12 text-center"
              >
                <AlertCircle className="size-8 text-rose-500 dark:text-rose-400" />
                <p className="mt-3 font-display text-sm font-bold text-[#141A21] dark:text-white">
                  Data barang keluar belum dapat dimuat
                </p>
                <button
                  type="button"
                  onClick={() => void loadAll(true)}
                  className="mt-4 inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full bg-[#F5C242] px-4 text-xs font-bold text-[#141A21] hover:bg-[#E8B32E]"
                >
                  <RefreshCw className="size-3.5" />
                  <span>Coba lagi</span>
                </button>
              </motion.div>
            ) : filteredRecords.length === 0 ? (
              <motion.div
                key={contentViewKey}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                className="flex flex-col items-center justify-center px-6 py-12 text-center"
              >
                <span className="grid size-11 place-items-center rounded-2xl bg-[#F5C242]/15 text-[#B8890D] dark:text-[#F5C242]">
                  <Package className="size-5" />
                </span>
                <p className="mt-3 font-display text-sm font-bold tracking-tight text-[#141A21] dark:text-white">
                  {recordList.length === 0
                    ? 'Belum ada catatan barang keluar'
                    : 'Tidak ada catatan yang sesuai filter'}
                </p>
                <p className="mt-1 max-w-sm text-xs text-slate-500 dark:text-slate-400">
                  {recordList.length === 0
                    ? 'Catat barang rusak, kedaluwarsa, dipakai sendiri, atau retur agar stok fisik tetap akurat.'
                    : 'Coba ubah kategori alasan, rentang tanggal, atau kata kunci pencarian.'}
                </p>
                <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                  {hasActiveFilter && (
                    <button
                      type="button"
                      onClick={handleResetFilters}
                      className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border border-black/[0.08] bg-[#F7F8FA] px-3.5 text-xs font-semibold text-[#141A21] dark:border-white/[0.08] dark:bg-[#1E2732] dark:text-white"
                    >
                      <RotateCcw className="size-3" />
                      <span>Reset Filter</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleOpenCreate}
                    className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full bg-[#F5C242] px-3.5 text-xs font-bold text-[#141A21] hover:bg-[#E8B32E]"
                  >
                    <Plus className="size-3" />
                    <span>Catat Barang Keluar</span>
                  </button>
                </div>
              </motion.div>
            ) : viewMode === 'records' ? (
              <motion.div
                key={contentViewKey}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.16, ease: EASE_OUT }}
              >
                {/* Desktop Compact Table (Independent Scroll + Sticky Header) */}
                <div className="hidden max-h-[58dvh] overflow-auto overscroll-contain md:block xl:max-h-[62dvh]">
                  <table className="w-full border-collapse text-left">
                    <thead className="sticky top-0 z-10 bg-[#F7F8FA] shadow-[inset_0_-1px_0_rgba(0,0,0,0.06)] dark:bg-[#171F28] dark:shadow-[inset_0_-1px_0_rgba(255,255,255,0.08)]">
                      <tr className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400">
                        <th className="w-10 py-2.5 pl-4 pr-1.5">
                          <input
                            type="checkbox"
                            checked={allPageSelected}
                            onChange={handleToggleSelectPage}
                            aria-label="Pilih semua catatan di halaman ini"
                            className="size-3.5 cursor-pointer align-middle accent-[#F5C242]"
                          />
                        </th>
                        <th
                          aria-sort={
                            sortBy === 'date_asc'
                              ? 'ascending'
                              : sortBy === 'date_desc'
                                ? 'descending'
                                : 'none'
                          }
                          className="w-32 px-3 py-2.5"
                        >
                          <button
                            type="button"
                            onClick={() => handleToggleSortCol('date')}
                            className="inline-flex cursor-pointer items-center gap-1 uppercase hover:text-[#141A21] dark:hover:text-white"
                          >
                            <span>Tanggal</span>
                            <SortIcon
                              active={sortBy === 'date_asc' || sortBy === 'date_desc'}
                              direction={sortBy === 'date_asc' ? 'asc' : 'desc'}
                            />
                          </button>
                        </th>
                        <th
                          aria-sort={sortBy === 'product_asc' ? 'ascending' : 'none'}
                          className="min-w-[200px] px-3 py-2.5"
                        >
                          <button
                            type="button"
                            onClick={() => handleToggleSortCol('product')}
                            className="inline-flex cursor-pointer items-center gap-1 uppercase hover:text-[#141A21] dark:hover:text-white"
                          >
                            <span>Produk</span>
                            <SortIcon active={sortBy === 'product_asc'} direction="asc" />
                          </button>
                        </th>
                        <th className="w-44 px-3 py-2.5">Alasan</th>
                        <th
                          aria-sort={
                            sortBy === 'qty_asc'
                              ? 'ascending'
                              : sortBy === 'qty_desc'
                                ? 'descending'
                                : 'none'
                          }
                          className="w-28 px-3 py-2.5 text-right"
                        >
                          <button
                            type="button"
                            onClick={() => handleToggleSortCol('qty')}
                            className="inline-flex cursor-pointer items-center gap-1 uppercase hover:text-[#141A21] dark:hover:text-white"
                          >
                            <span>Jumlah</span>
                            <SortIcon
                              active={sortBy === 'qty_asc' || sortBy === 'qty_desc'}
                              direction={sortBy === 'qty_asc' ? 'asc' : 'desc'}
                            />
                          </button>
                        </th>
                        <th
                          aria-sort={sortBy === 'value_desc' ? 'descending' : 'none'}
                          className="hidden w-32 px-3 py-2.5 text-right lg:table-cell"
                        >
                          <button
                            type="button"
                            onClick={() => handleToggleSortCol('value')}
                            className="inline-flex cursor-pointer items-center gap-1 uppercase hover:text-[#141A21] dark:hover:text-white"
                          >
                            <span>Est. Nilai</span>
                            <SortIcon active={sortBy === 'value_desc'} direction="desc" />
                          </button>
                        </th>
                        <th className="hidden min-w-[160px] px-3 py-2.5 xl:table-cell">
                          Keterangan
                        </th>
                        <th className="w-36 py-2.5 pl-2 pr-4 text-right">Aksi</th>
                      </tr>
                    </thead>

                    <tbody className="divide-y divide-black/[0.06] dark:divide-white/[0.08]">
                      {paginatedRecords.map((rec) => {
                        const selected = selectedSet.has(rec.id);
                        const isBusy = bulkBusy || busyId === rec.id;
                        const estVal = getRecordEstValue(rec);
                        const prod = productById.get(rec.product_id);

                        return (
                          <tr
                            key={rec.id}
                            onClick={() => setDetailId(rec.id)}
                            className={`group cursor-pointer transition-colors ${
                              selected
                                ? 'bg-[#F5C242]/[0.08] hover:bg-[#F5C242]/[0.12] dark:bg-[#F5C242]/[0.1]'
                                : 'hover:bg-[#F7F8FA]/90 dark:hover:bg-[#171F28]/90'
                            }`}
                          >
                            <td
                              onClick={(e) => e.stopPropagation()}
                              className={`w-10 pl-4 pr-1.5 align-middle ${padY}`}
                            >
                              <input
                                type="checkbox"
                                checked={selected}
                                onChange={() => handleToggleSelect(rec.id)}
                                aria-label={`Pilih catatan ${rec.product_name}`}
                                className="size-3.5 cursor-pointer align-middle accent-[#F5C242]"
                              />
                            </td>
                            <td className={`whitespace-nowrap px-3 align-middle ${padY}`}>
                              <p className="font-mono text-[11px] font-medium tabular-nums text-[#141A21] dark:text-slate-200">
                                {formatDateIndo(rec.out_date)}
                              </p>
                              {formatRelativeDateHint(rec.out_date) && (
                                <p className="text-[10px] text-slate-400 dark:text-slate-500">
                                  {formatRelativeDateHint(rec.out_date)}
                                </p>
                              )}
                            </td>
                            <td className={`max-w-[260px] px-3 align-middle ${padY}`}>
                              <p className="truncate font-display text-xs font-bold tracking-tight text-[#141A21] transition-colors group-hover:text-[#B8890D] dark:text-white dark:group-hover:text-[#F5C242]">
                                {rec.product_name}
                              </p>
                              <p className="truncate font-mono text-[10px] tabular-nums text-slate-400 dark:text-slate-500">
                                {prod ? `Sisa stok: ${prod.stock} ${prod.unit}` : 'Produk arsip'}
                                {rec.notes && <span className="xl:hidden"> · {rec.notes}</span>}
                              </p>
                            </td>
                            <td className={`whitespace-nowrap px-3 align-middle ${padY}`}>
                              <ReasonBadge reason={rec.reason} compact />
                            </td>
                            <td className={`whitespace-nowrap px-3 text-right align-middle ${padY}`}>
                              <span className="font-mono text-xs font-bold tabular-nums text-rose-600 dark:text-rose-400">
                                -{toSafeNumber(rec.quantity)} {rec.unit}
                              </span>
                            </td>
                            <td className={`hidden whitespace-nowrap px-3 text-right align-middle lg:table-cell ${padY}`}>
                              <span className="font-mono text-xs font-semibold tabular-nums text-[#B8890D] dark:text-[#F5C242]">
                                {estVal !== null ? formatRupiah(estVal) : '—'}
                              </span>
                            </td>
                            <td className={`hidden max-w-[220px] truncate px-3 align-middle text-[11px] text-slate-500 xl:table-cell dark:text-slate-400 ${padY}`}>
                              {rec.notes?.trim() || '—'}
                            </td>
                            <td
                              onClick={(e) => e.stopPropagation()}
                              className={`whitespace-nowrap pl-2 pr-4 text-right align-middle ${padY}`}
                            >
                              <div className="inline-flex items-center justify-end gap-0.5">
                                <button
                                  type="button"
                                  onClick={() => setDetailId(rec.id)}
                                  title="Lihat detail"
                                  aria-label={`Detail ${rec.product_name}`}
                                  className="grid size-7 cursor-pointer place-items-center rounded-lg text-slate-500 hover:bg-black/[0.06] hover:text-[#141A21] dark:text-slate-400 dark:hover:bg-white/[0.08] dark:hover:text-white"
                                >
                                  <Eye className="size-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleOpenDuplicate(rec)}
                                  title="Duplikat catatan"
                                  aria-label={`Duplikat ${rec.product_name}`}
                                  className="grid size-7 cursor-pointer place-items-center rounded-lg text-slate-500 hover:bg-black/[0.06] hover:text-[#B8890D] disabled:opacity-45 dark:text-slate-400 dark:hover:bg-white/[0.08] dark:hover:text-[#F5C242]"
                                >
                                  <Files className="size-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleOpenEdit(rec)}
                                  title="Edit catatan"
                                  aria-label={`Edit ${rec.product_name}`}
                                  className="grid size-7 cursor-pointer place-items-center rounded-lg text-slate-500 hover:bg-black/[0.06] hover:text-[#141A21] disabled:opacity-45 dark:text-slate-400 dark:hover:bg-white/[0.08] dark:hover:text-white"
                                >
                                  <Pencil className="size-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => setDeleteTarget({ mode: 'single', record: rec })}
                                  title="Hapus & kembalikan stok"
                                  aria-label={`Hapus ${rec.product_name}`}
                                  className="grid size-7 cursor-pointer place-items-center rounded-lg text-rose-500 hover:bg-rose-500/10 disabled:opacity-45 dark:text-rose-400"
                                >
                                  {busyId === rec.id ? (
                                    <Loader2 className="size-3.5 animate-spin" />
                                  ) : (
                                    <Trash2 className="size-3.5" />
                                  )}
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Mobile Compact List (Independent Scroll) */}
                <div className="max-h-[62dvh] divide-y divide-black/[0.06] overflow-y-auto overscroll-contain md:hidden dark:divide-white/[0.08]">
                  <div className="sticky top-0 z-10 flex items-center justify-between bg-[#F7F8FA] px-3.5 py-2 text-[11px] text-slate-500 shadow-[inset_0_-1px_0_rgba(0,0,0,0.06)] dark:bg-[#171F28] dark:text-slate-400 dark:shadow-[inset_0_-1px_0_rgba(255,255,255,0.08)]">
                    <label className="inline-flex cursor-pointer items-center gap-2 font-medium">
                      <input
                        type="checkbox"
                        checked={allPageSelected}
                        onChange={handleToggleSelectPage}
                        className="size-3.5 accent-[#F5C242]"
                      />
                      <span>Pilih halaman ini</span>
                    </label>
                    <span className="font-mono tabular-nums">{paginatedRecords.length} catatan</span>
                  </div>

                  {paginatedRecords.map((rec) => {
                    const selected = selectedSet.has(rec.id);
                    const isBusy = bulkBusy || busyId === rec.id;
                    const estVal = getRecordEstValue(rec);

                    return (
                      <div
                        key={rec.id}
                        onClick={() => setDetailId(rec.id)}
                        className={`cursor-pointer px-3.5 ${
                          density === 'compact' ? 'py-2.5' : 'py-3.5'
                        } ${selected ? 'bg-[#F5C242]/[0.08] dark:bg-[#F5C242]/[0.1]' : ''}`}
                      >
                        <div className="flex items-start gap-2.5">
                          <div onClick={(e) => e.stopPropagation()} className="pt-0.5">
                            <input
                              type="checkbox"
                              checked={selected}
                              onChange={() => handleToggleSelect(rec.id)}
                              aria-label={`Pilih catatan ${rec.product_name}`}
                              className="size-3.5 cursor-pointer accent-[#F5C242]"
                            />
                          </div>
                          <div className="min-w-0 flex-1 space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
                              <ReasonBadge reason={rec.reason} compact />
                              <span className="font-mono text-[10.5px] tabular-nums text-slate-500 dark:text-slate-400">
                                {formatDateIndo(rec.out_date)}
                              </span>
                            </div>
                            <p className="truncate font-display text-xs font-bold tracking-tight text-[#141A21] dark:text-white">
                              {rec.product_name}
                            </p>
                            {rec.notes && (
                              <p className="line-clamp-1 text-[11px] text-slate-500 dark:text-slate-400">
                                {rec.notes}
                              </p>
                            )}
                            <div
                              onClick={(e) => e.stopPropagation()}
                              className="flex items-center justify-between gap-2"
                            >
                              <div>
                                <span className="font-mono text-xs font-bold tabular-nums text-rose-600 dark:text-rose-400">
                                  -{toSafeNumber(rec.quantity)} {rec.unit}
                                </span>
                                {estVal !== null && (
                                  <span className="ml-1.5 font-mono text-[10.5px] font-semibold tabular-nums text-[#B8890D] dark:text-[#F5C242]">
                                    ({formatRupiah(estVal)})
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleOpenEdit(rec)}
                                  aria-label={`Edit ${rec.product_name}`}
                                  className="grid size-7 place-items-center rounded-lg border border-black/[0.06] bg-white text-slate-600 disabled:opacity-45 dark:border-white/[0.08] dark:bg-[#1E2732] dark:text-slate-300"
                                >
                                  <Pencil className="size-3" />
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => setDeleteTarget({ mode: 'single', record: rec })}
                                  aria-label={`Hapus ${rec.product_name}`}
                                  className="grid size-7 place-items-center rounded-lg border border-rose-500/20 bg-rose-500/[0.07] text-rose-500 disabled:opacity-45 dark:text-rose-400"
                                >
                                  <Trash2 className="size-3" />
                                </button>
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </motion.div>
            ) : (
              /* MODE 2: REKAP ALASAN & PRODUK TERATAS */
              <motion.div
                key={contentViewKey}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.16, ease: EASE_OUT }}
                className="max-h-[60dvh] space-y-5 overflow-y-auto overscroll-contain p-4 sm:p-5"
              >
                {/* Breakdown Alasan */}
                <div className="space-y-2.5">
                  <div className="flex items-center gap-2">
                    <span className="size-1.5 rounded-full bg-[#F5C242]" aria-hidden="true" />
                    <h2 className="text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-600 dark:text-slate-300">
                      Distribusi Berdasarkan Alasan
                    </h2>
                  </div>

                  <div className="divide-y divide-black/[0.06] overflow-hidden rounded-2xl border border-black/[0.06] dark:divide-white/[0.08] dark:border-white/[0.08]">
                    {reasonSummaryRows.map((row) => {
                      const meta = getReasonMeta(row.reason);
                      return (
                        <button
                          key={row.reason}
                          type="button"
                          onClick={() => {
                            setReasonFilter(row.reason);
                            setViewMode('records');
                            setPage(1);
                          }}
                          className="block w-full cursor-pointer bg-white px-4 py-3 text-left transition-colors hover:bg-[#F7F8FA] dark:bg-[#141B22] dark:hover:bg-[#171F28]"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <ReasonBadge reason={row.reason} compact />
                              <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                                {row.recordCount} catatan · {row.skuCount} produk
                              </span>
                            </div>
                            <div className="flex items-center gap-3 text-right">
                              <span className="font-mono text-xs font-bold tabular-nums text-rose-600 dark:text-rose-400">
                                -{row.totalUnits} unit ({row.unitSharePct.toFixed(0)}%)
                              </span>
                              {stats.valuedCount > 0 && (
                                <span className="min-w-[84px] font-mono text-xs font-semibold tabular-nums text-[#B8890D] dark:text-[#F5C242]">
                                  {row.estValue > 0 ? formatRupiah(row.estValue) : '—'}
                                </span>
                              )}
                            </div>
                          </div>
                          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-black/[0.05] dark:bg-white/[0.08]">
                            <div
                              className={`h-full rounded-full ${meta.barClass}`}
                              style={{ width: `${Math.min(100, Math.max(2, row.unitSharePct))}%` }}
                            />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Top Produk Keluar */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="size-1.5 rounded-full bg-[#F5C242]" aria-hidden="true" />
                      <h2 className="text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-600 dark:text-slate-300">
                        Produk Paling Sering Keluar (Top {topProductRows.length})
                      </h2>
                    </div>
                    <span className="text-[10.5px] text-slate-400 dark:text-slate-500">
                      Klik produk untuk melihat riwayatnya
                    </span>
                  </div>

                  <div className="overflow-x-auto rounded-2xl border border-black/[0.06] dark:border-white/[0.08]">
                    <table className="w-full min-w-[540px] border-collapse text-left">
                      <thead className="bg-[#F7F8FA] text-[10.5px] font-semibold uppercase tracking-[0.12em] text-slate-500 shadow-[inset_0_-1px_0_rgba(0,0,0,0.06)] dark:bg-[#171F28] dark:text-slate-400 dark:shadow-[inset_0_-1px_0_rgba(255,255,255,0.08)]">
                        <tr>
                          <th className="w-10 py-2 pl-4 pr-2">#</th>
                          <th className="px-3 py-2">Produk</th>
                          <th className="w-40 px-3 py-2">Alasan Dominan</th>
                          <th className="w-24 px-3 py-2 text-right">Frekuensi</th>
                          <th className="w-28 px-3 py-2 text-right">Total Keluar</th>
                          {stats.valuedCount > 0 && (
                            <th className="w-32 py-2 pl-3 pr-4 text-right">Est. Nilai</th>
                          )}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-black/[0.06] dark:divide-white/[0.08]">
                        {topProductRows.map((p, idx) => (
                          <tr
                            key={p.productId}
                            onClick={() => {
                              setQuery(p.productName);
                              setViewMode('records');
                              setPage(1);
                            }}
                            className="cursor-pointer transition-colors hover:bg-[#F7F8FA]/90 dark:hover:bg-[#171F28]/90"
                          >
                            <td className="py-2 pl-4 pr-2 font-mono text-[11px] font-semibold tabular-nums text-slate-400 dark:text-slate-500">
                              {String(idx + 1).padStart(2, '0')}
                            </td>
                            <td className="max-w-[240px] truncate px-3 py-2 font-display text-xs font-bold tracking-tight text-[#141A21] dark:text-white">
                              {p.productName}
                            </td>
                            <td className="px-3 py-2">
                              <ReasonBadge reason={p.topReason} compact />
                            </td>
                            <td className="whitespace-nowrap px-3 py-2 text-right font-mono text-[11px] tabular-nums text-slate-600 dark:text-slate-300">
                              {p.recordCount}x
                            </td>
                            <td className="whitespace-nowrap px-3 py-2 text-right font-mono text-xs font-bold tabular-nums text-rose-600 dark:text-rose-400">
                              -{p.totalUnits} {p.unit}
                            </td>
                            {stats.valuedCount > 0 && (
                              <td className="whitespace-nowrap py-2 pl-3 pr-4 text-right font-mono text-xs font-semibold tabular-nums text-[#B8890D] dark:text-[#F5C242]">
                                {p.estValue > 0 ? formatRupiah(p.estValue) : '—'}
                              </td>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Pagination Footer */}
          {viewMode === 'records' && filteredRecords.length > PAGE_SIZE_OPTIONS[0] && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.25 }}
              transition={{ duration: 0.2, ease: EASE_OUT }}
              className="flex flex-wrap items-center justify-between gap-2 border-t border-black/[0.06] bg-[#F7F8FA]/65 px-4 py-2.5 dark:border-white/[0.08] dark:bg-[#171F28]/65"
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

        {/* Slide-Over Detail Drawer */}
        <AnimatePresence>
          {detailRecord && (
            <StockOutDetailDrawer
              record={detailRecord}
              product={productById.get(detailRecord.product_id)}
              relatedHistory={detailRelatedHistory}
              currentIndex={detailIndex}
              totalCount={filteredRecords.length}
              busy={bulkBusy || busyId === detailRecord.id}
              copiedKey={copiedKey}
              keyboardEnabled={!formState.open && !deleteTarget}
              onClose={() => setDetailId(null)}
              onSelectRecord={(id) => setDetailId(id)}
              onPrev={handlePrevDetail}
              onNext={handleNextDetail}
              onCopyText={(k, t, l) => void handleCopyText(k, t, l)}
              onEdit={handleOpenEdit}
              onDuplicate={handleOpenDuplicate}
              onRequestDelete={(rec) => setDeleteTarget({ mode: 'single', record: rec })}
            />
          )}
        </AnimatePresence>

        {/* Modal Form 2-Kolom Barang Keluar */}
        <AnimatePresence>
          {formState.open && (
            <StockOutFormModal
              key={`${formState.mode}-${formState.source?.id ?? 'new'}`}
              formState={formState}
              products={products}
              productById={productById}
              onClose={() => setFormState({ open: false, mode: 'create', source: null })}
              onSaved={(msg) => void handleFormSaved(msg)}
            />
          )}
        </AnimatePresence>

        {/* Modal Konfirmasi Hapus + Dampak Pengembalian Stok */}
        <AnimatePresence>
          {deleteTarget && (
            <DeleteStockOutModal
              key={
                deleteTarget.mode === 'single'
                  ? `del-${deleteTarget.record.id}`
                  : `del-bulk-${deleteTarget.records.length}`
              }
              target={deleteTarget}
              productById={productById}
              deleting={
                bulkBusy ||
                (deleteTarget.mode === 'single' && busyId === deleteTarget.record.id)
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