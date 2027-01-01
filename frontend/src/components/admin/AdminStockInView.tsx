'use client';

import {
  Fragment,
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
  ArrowDownToLine,
  ArrowUp,
  ArrowUpDown,
  Banknote,
  Calculator,
  Calendar,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  ClipboardList,
  Copy,
  Eye,
  Files,
  FileText,
  Layers,
  Loader2,
  MessageCircle,
  Minus,
  Package,
  PackagePlus,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  StickyNote,
  Trash2,
  TrendingDown,
  TrendingUp,
  Truck,
  X,
} from 'lucide-react';
import { ExportReportModal } from './ExportReportModal';
import { useToast } from '@/components/providers/ToastProvider';
import { apiFetch, errorMessage } from '@/lib/api';
import { formatRupiah } from '@/lib/format';
import type { Product } from '@/lib/types';
import type { Supplier } from './AdminSuppliersView';

interface StockInItemRow {
  id?: string;
  product_id: string;
  product_name?: string;
  unit?: string;
  quantity: number;
  buy_price: number;
  subtotal?: number;
}

interface StockInRecord {
  id: string;
  invoice_number: string;
  supplier_id: string | null;
  purchase_date: string;
  total_amount: number;
  notes: string | null;
  suppliers?: { name: string; phone: string | null } | null;
  stock_in_items: StockInItemRow[];
}

interface DraftRow {
  uid: string;
  product_id: string;
  quantity: string;
  buy_price: string;
  fallback_name?: string;
  fallback_unit?: string;
}

interface SavedDraft {
  invoiceNumber: string;
  supplierId: string;
  purchaseDate: string;
  notes: string;
  rows: Array<{
    product_id: string;
    quantity: string;
    buy_price: string;
  }>;
  savedAt: number;
}

interface LastPriceInfo {
  price: number;
  date: string;
  invoiceNumber: string;
}

interface ProductMeta {
  sellPrice: number | null;
  costPrice: number | null;
  sku: string | null;
  category: string | null;
}

interface FlatAuditItem {
  key: string;
  record: StockInRecord;
  item: StockInItemRow;
  supplierName: string;
  productName: string;
  unit: string;
  quantity: number;
  buyPrice: number;
  subtotal: number;
}

type ViewMode = 'invoices' | 'items';
type DatePreset = 'all' | 'today' | '7d' | '30d' | 'month' | 'custom';
type InvoiceSort =
  | 'date_desc'
  | 'date_asc'
  | 'total_desc'
  | 'total_asc'
  | 'items_desc'
  | 'invoice_asc';
type ItemSort =
  | 'date_desc'
  | 'date_asc'
  | 'product_asc'
  | 'qty_desc'
  | 'price_desc'
  | 'subtotal_desc';
type DensityMode = 'compact' | 'comfortable';
type DeleteTarget =
  | { mode: 'single'; record: StockInRecord }
  | { mode: 'bulk'; records: StockInRecord[] }
  | null;
type FormOpenState = {
  open: boolean;
  mode: 'create' | 'edit' | 'duplicate';
  source: StockInRecord | null;
};

const EASE_OUT = [0.22, 1, 0.36, 1] as const;
const PILL_SPRING = { type: 'spring', stiffness: 460, damping: 36 } as const;
const PAGE_SIZE_OPTIONS = [15, 30, 60] as const;
const DENSITY_STORAGE_KEY = 'reefite-admin-stock-in-density';
const DRAFT_STORAGE_KEY = 'reefite-admin-stock-in-draft-v1';

const DATE_PRESETS: ReadonlyArray<{ value: DatePreset; label: string }> = [
  { value: 'all', label: 'Semua' },
  { value: 'today', label: 'Hari Ini' },
  { value: '7d', label: '7 Hari' },
  { value: '30d', label: '30 Hari' },
  { value: 'month', label: 'Bulan Ini' },
  { value: 'custom', label: 'Kustom' },
];

const INVOICE_SORT_OPTIONS: ReadonlyArray<{ value: InvoiceSort; label: string }> = [
  { value: 'date_desc', label: 'Terbaru' },
  { value: 'date_asc', label: 'Terlama' },
  { value: 'total_desc', label: 'Modal Tertinggi' },
  { value: 'total_asc', label: 'Modal Terendah' },
  { value: 'items_desc', label: 'Unit Terbanyak' },
  { value: 'invoice_asc', label: 'No. Nota (A–Z)' },
];

const ITEM_SORT_OPTIONS: ReadonlyArray<{ value: ItemSort; label: string }> = [
  { value: 'date_desc', label: 'Terbaru' },
  { value: 'date_asc', label: 'Terlama' },
  { value: 'product_asc', label: 'Produk (A–Z)' },
  { value: 'qty_desc', label: 'Qty Terbanyak' },
  { value: 'price_desc', label: 'Harga Beli Tertinggi' },
  { value: 'subtotal_desc', label: 'Subtotal Tertinggi' },
];

const FIELD_LABEL_CLASS =
  'mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-300';
const FIELD_INPUT_CLASS =
  'h-9 w-full rounded-xl border border-black/[0.08] bg-[#F7F8FA] px-3 text-xs text-[#141A21] outline-none transition-colors placeholder:text-slate-400 focus:border-[#F5C242] focus:bg-white focus:ring-2 focus:ring-[#F5C242]/20 disabled:opacity-60 dark:border-white/[0.08] dark:bg-[#171F28] dark:text-white dark:placeholder:text-slate-500 dark:focus:border-[#F5C242] dark:focus:bg-[#0F1419]';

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
  const clean = ymd.slice(0, 10);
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

function getRecordItems(rec: StockInRecord): StockInItemRow[] {
  return Array.isArray(rec.stock_in_items) ? rec.stock_in_items : [];
}

function getRecordUnitTotal(rec: StockInRecord): number {
  return getRecordItems(rec).reduce((sum, it) => sum + Math.max(0, toSafeNumber(it.quantity)), 0);
}

function getRecordItemsSum(rec: StockInRecord): number {
  return getRecordItems(rec).reduce((sum, it) => {
    const fallback =
      Math.max(0, toSafeNumber(it.quantity)) * Math.max(0, toSafeNumber(it.buy_price));
    const sub = it.subtotal !== undefined && it.subtotal !== null ? toSafeNumber(it.subtotal) : fallback;
    return sum + sub;
  }, 0);
}

function generateInvoiceNumber(records: StockInRecord[], dateStr: string): string {
  const compactDate = (dateStr || getLocalDateString()).slice(2, 10).replace(/-/g, '');
  const prefix = `MSK-${compactDate}-`;
  let maxSeq = 0;
  for (const r of records) {
    const inv = (r.invoice_number ?? '').trim().toUpperCase();
    if (!inv.startsWith(prefix)) continue;
    const suffix = inv.slice(prefix.length);
    if (/^\d+$/.test(suffix)) {
      const seq = Number(suffix);
      if (Number.isFinite(seq) && seq > maxSeq) maxSeq = seq;
    }
  }
  return `${prefix}${String(maxSeq + 1).padStart(3, '0')}`;
}

function getProductMeta(product: Product | undefined): ProductMeta {
  if (!product) return { sellPrice: null, costPrice: null, sku: null, category: null };
  const ext = product as Product & {
    price?: unknown;
    sell_price?: unknown;
    buy_price?: unknown;
    cost_price?: unknown;
    sku?: unknown;
    barcode?: unknown;
    category?: unknown;
    categories?: { name?: unknown } | null;
  };
  const rawSell = ext.price ?? ext.sell_price;
  const sellNum = Number(rawSell);
  const rawCost = ext.buy_price ?? ext.cost_price;
  const costNum = Number(rawCost);
  const rawSku = typeof ext.sku === 'string' ? ext.sku : typeof ext.barcode === 'string' ? ext.barcode : null;
  const rawCat =
    typeof ext.category === 'string'
      ? ext.category
      : typeof ext.categories?.name === 'string'
        ? ext.categories.name
        : null;

  return {
    sellPrice: Number.isFinite(sellNum) && sellNum > 0 ? sellNum : null,
    costPrice: Number.isFinite(costNum) && costNum > 0 ? costNum : null,
    sku: rawSku?.trim() || null,
    category: rawCat?.trim() || null,
  };
}

function normalizeWaDigits(phone: string | null | undefined): string | null {
  if (!phone) return null;
  let digits = phone.replace(/\D/g, '');
  if (!digits) return null;
  if (digits.startsWith('0')) digits = `62${digits.slice(1)}`;
  else if (digits.startsWith('8')) digits = `62${digits}`;
  if (digits.length < 9 || digits.length > 16) return null;
  return digits;
}

function buildWaUrl(phone: string | null | undefined, message: string): string | null {
  const digits = normalizeWaDigits(phone);
  if (!digits) return null;
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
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

function buildSavedDraftFromStorage(): SavedDraft | null {
  try {
    const raw = window.localStorage.getItem(DRAFT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedDraft>;
    if (!parsed || !Array.isArray(parsed.rows) || parsed.rows.length === 0) return null;
    const rows = parsed.rows
      .filter((r) => r && typeof r === 'object')
      .map((r) => ({
        product_id: typeof r.product_id === 'string' ? r.product_id : '',
        quantity: typeof r.quantity === 'string' ? r.quantity : '1',
        buy_price: typeof r.buy_price === 'string' ? r.buy_price : '0',
      }));
    if (rows.length === 0) return null;
    return {
      invoiceNumber: typeof parsed.invoiceNumber === 'string' ? parsed.invoiceNumber : '',
      supplierId: typeof parsed.supplierId === 'string' ? parsed.supplierId : '',
      purchaseDate:
        typeof parsed.purchaseDate === 'string' && parsed.purchaseDate
          ? parsed.purchaseDate
          : getLocalDateString(),
      notes: typeof parsed.notes === 'string' ? parsed.notes : '',
      rows,
      savedAt: toSafeNumber(parsed.savedAt),
    };
  } catch {
    return null;
  }
}

function buildInvoiceSummaryText(
  rec: StockInRecord,
  supplierName: string,
  productById: Map<string, Product>
): string {
  const items = getRecordItems(rec);
  const lines = [
    'Nota Barang Masuk Reefite',
    `No. Nota: ${rec.invoice_number}`,
    `Tanggal: ${formatDateIndo(rec.purchase_date)}`,
    `Supplier: ${supplierName}`,
    '--------------------',
  ];
  for (const it of items) {
    const name = it.product_name || productById.get(it.product_id)?.name || 'Produk';
    const unit = it.unit || productById.get(it.product_id)?.unit || 'pcs';
    const qty = toSafeNumber(it.quantity);
    const price = toSafeNumber(it.buy_price);
    const sub = it.subtotal !== undefined && it.subtotal !== null ? toSafeNumber(it.subtotal) : qty * price;
    lines.push(`• ${name}: +${qty} ${unit} @ ${formatRupiah(price)} = ${formatRupiah(sub)}`);
  }
  lines.push('--------------------');
  lines.push(
    `Total Modal: ${formatRupiah(toSafeNumber(rec.total_amount))} (${items.length} SKU, ${getRecordUnitTotal(rec)} unit)`
  );
  if (rec.notes?.trim()) {
    lines.push(`Catatan: ${rec.notes.trim()}`);
  }
  return lines.join('\n');
}

function StockInSkeleton() {
  return (
    <div
      className="container-page space-y-4 py-5 pb-28 sm:py-6 lg:pb-10"
      aria-busy="true"
      aria-label="Memuat data barang masuk"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <div className="h-3 w-36 animate-pulse rounded-full bg-slate-200 dark:bg-[#1E2732]" />
          <div className="h-7 w-60 animate-pulse rounded-lg bg-slate-200 dark:bg-[#1E2732]" />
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
              <div className="hidden h-5 w-24 animate-pulse rounded bg-slate-200 md:block dark:bg-[#1E2732]" />
              <div className="h-5 w-24 animate-pulse rounded bg-slate-200 dark:bg-[#171F28]" />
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
  tone: 'accent' | 'neutral' | 'success' | 'info';
  index: number;
  onClick?: () => void;
}

const KPI_ICON_TONES: Record<KpiCardProps['tone'], string> = {
  accent: 'bg-[#F5C242]/15 text-[#B8890D] dark:text-[#F5C242]',
  neutral: 'bg-slate-500/10 text-slate-600 dark:bg-slate-400/12 dark:text-slate-300',
  success: 'bg-emerald-500/10 text-emerald-600 dark:bg-emerald-400/12 dark:text-emerald-300',
  info: 'bg-sky-500/10 text-sky-600 dark:bg-sky-400/12 dark:text-sky-300',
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
        aria-hidden="true"
        className={`grid size-8 shrink-0 place-items-center rounded-xl sm:size-9 ${KPI_ICON_TONES[tone]}`}
      >
        <Icon className="size-4" />
      </span>
    </Tag>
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

interface StockInFormModalProps {
  formState: FormOpenState;
  records: StockInRecord[];
  products: Product[];
  suppliers: Supplier[];
  lastBuyPriceMap: Map<string, LastPriceInfo>;
  productById: Map<string, Product>;
  onClose: () => void;
  onSaved: (message: string) => void;
}

function StockInFormModal({
  formState,
  records,
  products,
  suppliers,
  lastBuyPriceMap,
  productById,
  onClose,
  onSaved,
}: StockInFormModalProps) {
  const toast = useToast();
  const mountedRef = useRef(true);
  const rowUidRef = useRef(1);
  const pickerInputRef = useRef<HTMLInputElement | null>(null);
  const itemsScrollRef = useRef<HTMLDivElement | null>(null);
  const highlightTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const nextUid = useCallback(() => {
    const id = `r-${rowUidRef.current}`;
    rowUidRef.current += 1;
    return id;
  }, []);

  const isEdit = formState.mode === 'edit' && Boolean(formState.source);
  const isDuplicate = formState.mode === 'duplicate' && Boolean(formState.source);
  const editingId = isEdit && formState.source ? formState.source.id : null;

  const originalQtyByProduct = useMemo(() => {
    const map = new Map<string, number>();
    if (!isEdit || !formState.source) return map;
    for (const it of getRecordItems(formState.source)) {
      map.set(it.product_id, (map.get(it.product_id) ?? 0) + Math.max(0, toSafeNumber(it.quantity)));
    }
    return map;
  }, [isEdit, formState.source]);

  const previousBuyPriceExcludingCurrent = useMemo(() => {
    const map = new Map<string, LastPriceInfo>();
    const sorted = [...records]
      .filter((r) => r.id !== editingId)
      .sort((a, b) => (b.purchase_date ?? '').localeCompare(a.purchase_date ?? ''));
    for (const r of sorted) {
      for (const it of getRecordItems(r)) {
        const price = toSafeNumber(it.buy_price);
        if (it.product_id && price > 0 && !map.has(it.product_id)) {
          map.set(it.product_id, {
            price,
            date: r.purchase_date,
            invoiceNumber: r.invoice_number,
          });
        }
      }
    }
    return map;
  }, [records, editingId]);

  const [invoiceNumber, setInvoiceNumber] = useState(() => {
    if (isEdit && formState.source) return formState.source.invoice_number;
    return generateInvoiceNumber(records, getLocalDateString());
  });
  const [supplierId, setSupplierId] = useState(() => formState.source?.supplier_id ?? '');
  const [purchaseDate, setPurchaseDate] = useState(() => {
    if (isEdit && formState.source?.purchase_date) return formState.source.purchase_date.slice(0, 10);
    return getLocalDateString();
  });
  const [notes, setNotes] = useState(() => {
    if (isEdit && formState.source?.notes) return formState.source.notes;
    if (isDuplicate && formState.source?.notes) return formState.source.notes;
    return '';
  });
  const [rows, setRows] = useState<DraftRow[]>(() => {
    if (formState.source) {
      const items = getRecordItems(formState.source);
      if (items.length > 0) {
        return items.map((it) => ({
          uid: `init-${rowUidRef.current++}`,
          product_id: it.product_id,
          quantity: String(Math.max(1, Math.floor(toSafeNumber(it.quantity) || 1))),
          buy_price: String(Math.max(0, toSafeNumber(it.buy_price))),
          fallback_name: it.product_name,
          fallback_unit: it.unit,
        }));
      }
    }
    return [{ uid: `init-${rowUidRef.current++}`, product_id: '', quantity: '1', buy_price: '0' }];
  });

  const [pickerQuery, setPickerQuery] = useState('');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [highlightedUid, setHighlightedUid] = useState<string | null>(null);
  const [calcRowUid, setCalcRowUid] = useState<string | null>(null);
  const [calcTotalInput, setCalcTotalInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [dirty, setDirty] = useState(isDuplicate);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [availableDraft, setAvailableDraft] = useState<SavedDraft | null>(null);

  const modalTitleId = useId();
  const invoiceId = useId();
  const supplierIdInput = useId();
  const dateId = useId();
  const notesId = useId();
  const pickerId = useId();

  useEffect(() => {
    mountedRef.current = true;
    if (!isEdit && !isDuplicate) {
      setAvailableDraft(buildSavedDraftFromStorage());
    }
    return () => {
      mountedRef.current = false;
      if (highlightTimerRef.current) clearTimeout(highlightTimerRef.current);
    };
  }, [isEdit, isDuplicate]);

  // Auto-save draft lokal untuk mode input baru
  useEffect(() => {
    if (isEdit || saving || !dirty) return;
    const hasMeaningfulData =
      notes.trim().length > 0 ||
      supplierId.length > 0 ||
      rows.some((r) => r.product_id || toSafeNumber(r.buy_price) > 0);
    if (!hasMeaningfulData) return;

    const timer = setTimeout(() => {
      try {
        const draft: SavedDraft = {
          invoiceNumber,
          supplierId,
          purchaseDate,
          notes,
          rows: rows.map((r) => ({
            product_id: r.product_id,
            quantity: r.quantity,
            buy_price: r.buy_price,
          })),
          savedAt: Date.now(),
        };
        window.localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft));
      } catch {
        // abaikan quota error
      }
    }, 450);

    return () => clearTimeout(timer);
  }, [isEdit, saving, dirty, invoiceNumber, supplierId, purchaseDate, notes, rows]);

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
      if (calcRowUid) {
        setCalcRowUid(null);
        return;
      }
      requestClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pickerOpen, calcRowUid, requestClose]);

  const flashRow = useCallback((uid: string) => {
    setHighlightedUid(uid);
    if (highlightTimerRef.current) clearTimeout(highlightTimerRef.current);
    highlightTimerRef.current = setTimeout(() => setHighlightedUid(null), 1400);
  }, []);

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
    setInvoiceNumber(
      availableDraft.invoiceNumber || generateInvoiceNumber(records, availableDraft.purchaseDate)
    );
    setSupplierId(availableDraft.supplierId);
    setPurchaseDate(availableDraft.purchaseDate || getLocalDateString());
    setNotes(availableDraft.notes);
    setRows(
      availableDraft.rows.map((r) => ({
        uid: nextUid(),
        product_id: r.product_id,
        quantity: r.quantity || '1',
        buy_price: r.buy_price || '0',
      }))
    );
    setAvailableDraft(null);
    setDirty(true);
    toast.success('Draft kulakan dipulihkan');
  }, [availableDraft, records, nextUid, toast]);

  const duplicateInvoiceMatch = useMemo(() => {
    const clean = invoiceNumber.trim().toLowerCase();
    if (!clean) return false;
    return records.some(
      (r) => r.id !== editingId && (r.invoice_number ?? '').trim().toLowerCase() === clean
    );
  }, [invoiceNumber, records, editingId]);

  const productCountInRows = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of rows) {
      if (r.product_id) map.set(r.product_id, (map.get(r.product_id) ?? 0) + 1);
    }
    return map;
  }, [rows]);

  const duplicateProductCount = useMemo(() => {
    let dup = 0;
    for (const c of productCountInRows.values()) {
      if (c > 1) dup += 1;
    }
    return dup;
  }, [productCountInRows]);

  const filteredPickerProducts = useMemo(() => {
    const q = pickerQuery.trim().toLowerCase();
    const list = !q
      ? products.slice(0, 24)
      : products
          .filter((p) => {
            const meta = getProductMeta(p);
            return (
              p.name.toLowerCase().includes(q) ||
              (meta.sku ?? '').toLowerCase().includes(q) ||
              (meta.category ?? '').toLowerCase().includes(q)
            );
          })
          .slice(0, 30);
    return list;
  }, [products, pickerQuery]);

  const selectedSupplier = useMemo(
    () => suppliers.find((s) => s.id === supplierId) ?? null,
    [suppliers, supplierId]
  );

  const summary = useMemo(() => {
    let validSkus = 0;
    let totalUnits = 0;
    let grandTotal = 0;
    let zeroPriceCount = 0;
    let lossMarginCount = 0;

    for (const r of rows) {
      const qty = Math.max(0, Math.floor(toSafeNumber(r.quantity)));
      const price = Math.max(0, toSafeNumber(r.buy_price));
      if (r.product_id) validSkus += 1;
      totalUnits += qty;
      grandTotal += qty * price;
      if (r.product_id && price === 0) zeroPriceCount += 1;
      if (r.product_id && price > 0) {
        const meta = getProductMeta(productById.get(r.product_id));
        if (meta.sellPrice && price >= meta.sellPrice) lossMarginCount += 1;
      }
    }

    return { validSkus, totalUnits, grandTotal, zeroPriceCount, lossMarginCount };
  }, [rows, productById]);

  const quickPickProduct = useCallback(
    (product: Product) => {
      setFormError(null);
      setDirty(true);
      setConfirmDiscard(false);

      const existing = rows.find((r) => r.product_id === product.id);
      if (existing) {
        const nextQty = Math.max(1, Math.floor(toSafeNumber(existing.quantity)) + 1);
        setRows((prev) =>
          prev.map((r) => (r.uid === existing.uid ? { ...r, quantity: String(nextQty) } : r))
        );
        flashRow(existing.uid);
        toast.success(`${product.name} ditambah (+1 → ${nextQty} ${product.unit})`);
        setPickerQuery('');
        setPickerOpen(false);
        return;
      }

      const lastPrice =
        previousBuyPriceExcludingCurrent.get(product.id)?.price ??
        lastBuyPriceMap.get(product.id)?.price ??
        getProductMeta(product).costPrice ??
        0;

      const emptySingle = rows.length === 1 && !rows[0].product_id;
      const newUid = emptySingle ? rows[0].uid : nextUid();
      const newRow: DraftRow = {
        uid: newUid,
        product_id: product.id,
        quantity: '1',
        buy_price: String(Math.max(0, lastPrice)),
      };

      setRows((prev) => (emptySingle ? [newRow] : [...prev, newRow]));
      flashRow(newUid);
      setPickerQuery('');
      setPickerOpen(false);

      requestAnimationFrame(() => {
        if (itemsScrollRef.current) {
          itemsScrollRef.current.scrollTo({
            top: itemsScrollRef.current.scrollHeight,
            behavior: 'smooth',
          });
        }
      });
    },
    [rows, previousBuyPriceExcludingCurrent, lastBuyPriceMap, nextUid, flashRow, toast]
  );

  const addEmptyRow = useCallback(() => {
    const uid = nextUid();
    setDirty(true);
    setConfirmDiscard(false);
    setRows((prev) => [...prev, { uid, product_id: '', quantity: '1', buy_price: '0' }]);
    flashRow(uid);
    requestAnimationFrame(() => {
      itemsScrollRef.current?.scrollTo({
        top: itemsScrollRef.current.scrollHeight,
        behavior: 'smooth',
      });
    });
  }, [nextUid, flashRow]);

  const removeRow = useCallback((uid: string) => {
    setDirty(true);
    setRows((prev) => (prev.length <= 1 ? prev : prev.filter((r) => r.uid !== uid)));
    setCalcRowUid((cur) => (cur === uid ? null : cur));
  }, []);

  const updateRowProduct = useCallback(
    (uid: string, nextProductId: string) => {
      setDirty(true);
      setFormError(null);
      setRows((prev) =>
        prev.map((r) => {
          if (r.uid !== uid) return r;
          const prevPriceEmpty = !r.buy_price || toSafeNumber(r.buy_price) === 0;
          const suggested =
            prevPriceEmpty && nextProductId
              ? previousBuyPriceExcludingCurrent.get(nextProductId)?.price ??
                getProductMeta(productById.get(nextProductId)).costPrice ??
                0
              : null;
          return {
            ...r,
            product_id: nextProductId,
            buy_price: suggested !== null && suggested > 0 ? String(suggested) : r.buy_price,
            fallback_name: undefined,
            fallback_unit: undefined,
          };
        })
      );
    },
    [previousBuyPriceExcludingCurrent, productById]
  );

  const mergeDuplicateProduct = useCallback(
    (productId: string) => {
      setDirty(true);
      setRows((prev) => {
        const matches = prev.filter((r) => r.product_id === productId);
        if (matches.length <= 1) return prev;
        const totalQty = matches.reduce(
          (sum, r) => sum + Math.max(0, Math.floor(toSafeNumber(r.quantity))),
          0
        );
        const keepUid = matches[0].uid;
        const nonZeroPrice =
          matches.find((r) => toSafeNumber(r.buy_price) > 0)?.buy_price ?? matches[0].buy_price;
        return prev
          .filter((r) => r.product_id !== productId || r.uid === keepUid)
          .map((r) =>
            r.uid === keepUid
              ? { ...r, quantity: String(Math.max(1, totalQty)), buy_price: nonZeroPrice }
              : r
          );
      });
      toast.success('Baris produk ganda digabungkan');
    },
    [toast]
  );

  const applyDivisorCalc = useCallback(
    (row: DraftRow) => {
      const total = toSafeNumber(calcTotalInput);
      const qty = Math.floor(toSafeNumber(row.quantity));
      if (qty < 1) {
        toast.error('Isi jumlah masuk minimal 1 sebelum membagi total harga.');
        return;
      }
      if (total < 0) {
        toast.error('Total harga tidak boleh negatif.');
        return;
      }
      const unitPrice = Math.round(total / qty);
      setDirty(true);
      setRows((prev) =>
        prev.map((r) => (r.uid === row.uid ? { ...r, buy_price: String(unitPrice) } : r))
      );
      setCalcRowUid(null);
      setCalcTotalInput('');
      flashRow(row.uid);
      toast.success(`Harga satuan dihitung: ${formatRupiah(unitPrice)}`);
    },
    [calcTotalInput, flashRow, toast]
  );

  const handleRegenerateInvoice = useCallback(() => {
    const next = generateInvoiceNumber(records, purchaseDate || getLocalDateString());
    setInvoiceNumber(next);
    setDirty(true);
    setFormError(null);
  }, [records, purchaseDate]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const cleanInv = invoiceNumber.trim();
    if (!cleanInv) {
      setFormError('Nomor nota / faktur wajib diisi.');
      return;
    }
    if (duplicateInvoiceMatch) {
      setFormError(`Nomor nota "${cleanInv}" sudah digunakan. Klik ikon putar untuk nomor baru.`);
      return;
    }
    if (!purchaseDate) {
      setFormError('Tanggal masuk wajib diisi.');
      return;
    }
    if (rows.length === 0 || rows.some((r) => !r.product_id)) {
      setFormError('Semua baris produk wajib dipilih.');
      return;
    }
    for (let i = 0; i < rows.length; i += 1) {
      const rawQty = Number(rows[i].quantity);
      if (!Number.isFinite(rawQty) || rawQty < 1 || !Number.isInteger(rawQty)) {
        setFormError(`Baris #${String(i + 1).padStart(2, '0')}: jumlah harus bilangan bulat minimal 1.`);
        return;
      }
      const rawPrice = Number(rows[i].buy_price === '' ? '0' : rows[i].buy_price);
      if (!Number.isFinite(rawPrice) || rawPrice < 0) {
        setFormError(`Baris #${String(i + 1).padStart(2, '0')}: harga beli tidak boleh negatif.`);
        return;
      }
    }
    if (duplicateProductCount > 0) {
      setFormError('Ada produk ganda dalam satu nota. Klik tombol "Gabungkan" pada baris terkait.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        invoice_number: cleanInv,
        supplier_id: supplierId || null,
        purchase_date: purchaseDate,
        notes: notes.trim() || null,
        items: rows.map((r) => ({
          product_id: r.product_id,
          quantity: Math.floor(Number(r.quantity)),
          buy_price: Number(r.buy_price || 0),
        })),
      };

      if (editingId) {
        await apiFetch(`/api/admin/stock-in/${editingId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        if (!mountedRef.current) return;
        onSaved('Nota barang masuk diperbarui & stok disesuaikan');
      } else {
        await apiFetch('/api/admin/stock-in', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        if (!mountedRef.current) return;
        clearDraftStorage();
        onSaved('Barang masuk disimpan & stok produk bertambah');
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
    ? `Edit Nota: ${formState.source?.invoice_number ?? invoiceNumber}`
    : isDuplicate
      ? 'Duplikat Kulakan Baru'
      : 'Input Barang Masuk Baru';

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.18, ease: EASE_OUT }}
      onClick={requestClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby={modalTitleId}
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
        className="flex max-h-[92dvh] w-full max-w-5xl flex-col overflow-hidden rounded-3xl border border-black/[0.08] bg-white dark:border-white/[0.1] dark:bg-[#141B22]"
      >
        {/* Header Modal Sticky */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-black/[0.06] px-4 py-3 sm:px-5 dark:border-white/[0.08]">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-[#F5C242]/20 text-[#B8890D] dark:bg-[#F5C242]/15 dark:text-[#F5C242]">
              <ArrowDownToLine className="size-4" />
            </span>
            <div className="min-w-0">
              <h2
                id={modalTitleId}
                className="truncate font-display text-sm font-bold tracking-tight text-[#141A21] sm:text-base dark:text-white"
              >
                {titleLabel}
              </h2>
              <p className="truncate text-[10.5px] text-slate-500 dark:text-slate-400">
                {isEdit
                  ? 'Perubahan kuantitas akan menyesuaikan stok produk otomatis'
                  : 'Stok produk otomatis bertambah saat nota disimpan'}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={saving}
            onClick={requestClose}
            aria-label="Tutup form barang masuk"
            className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-full border border-black/[0.08] text-slate-500 transition-colors hover:bg-[#F7F8FA] hover:text-[#141A21] disabled:opacity-50 dark:border-white/[0.08] dark:text-slate-400 dark:hover:bg-[#1E2732] dark:hover:text-white"
          >
            <X className="size-4" />
          </button>
        </div>

        {/* Confirm Discard Strip */}
        <AnimatePresence>
          {confirmDiscard && (
            <motion.div
              key="discard-bar"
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
              key="draft-restore-bar"
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#F5C242]/35 bg-[#F5C242]/[0.1] px-4 py-2 text-xs text-[#141A21] sm:px-5 dark:border-[#F5C242]/30 dark:text-slate-100"
            >
              <span>
                Draft lokal ditemukan ({availableDraft.rows.length} baris
                {availableDraft.savedAt ? ` · ${formatTimeOnly(availableDraft.savedAt)}` : ''}).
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

        {/* Body 2-Kolom dengan Independent Scroll (Desktop) */}
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain lg:grid lg:grid-cols-12 lg:overflow-hidden">
          {/* Panel Kiri: Info Nota & Ringkasan */}
          <div className="space-y-3 border-b border-black/[0.06] bg-[#F7F8FA]/60 p-4 sm:p-5 lg:col-span-4 lg:min-h-0 lg:overflow-y-auto lg:overscroll-contain lg:border-b-0 lg:border-r dark:border-white/[0.08] dark:bg-[#0F1419]/60">
            <AnimatePresence>
              {formError && (
                <motion.div
                  key="stock-in-form-error"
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

            <div className="space-y-2.5">
              <div>
                <div className="mb-1 flex items-center justify-between gap-2">
                  <label
                    htmlFor={invoiceId}
                    className="text-[11px] font-semibold text-slate-600 dark:text-slate-300"
                  >
                    Nomor Nota / Faktur *
                  </label>
                  {!isEdit && (
                    <button
                      type="button"
                      onClick={handleRegenerateInvoice}
                      title="Buat nomor nota sekuensial baru"
                      className="inline-flex cursor-pointer items-center gap-1 text-[10px] font-semibold text-[#B8890D] hover:underline dark:text-[#F5C242]"
                    >
                      <RefreshCw className="size-2.5" />
                      <span>Nomor baru</span>
                    </button>
                  )}
                </div>
                <input
                  id={invoiceId}
                  required
                  disabled={saving}
                  value={invoiceNumber}
                  onChange={(e) => {
                    setInvoiceNumber(e.target.value);
                    setDirty(true);
                    setFormError(null);
                  }}
                  placeholder="MSK-270101-001"
                  className={`${FIELD_INPUT_CLASS} bg-white font-mono font-semibold dark:bg-[#141B22] ${
                    duplicateInvoiceMatch
                      ? 'border-rose-500 focus:border-rose-500 dark:border-rose-400'
                      : ''
                  }`}
                />
                {duplicateInvoiceMatch && (
                  <p className="mt-1 text-[10.5px] font-medium text-rose-600 dark:text-rose-400">
                    Nomor nota ini sudah tercatat pada data sebelumnya.
                  </p>
                )}
              </div>

              <div>
                <label htmlFor={supplierIdInput} className={FIELD_LABEL_CLASS}>
                  Supplier / Agen
                </label>
                <select
                  id={supplierIdInput}
                  disabled={saving}
                  value={supplierId}
                  onChange={(e) => {
                    setSupplierId(e.target.value);
                    setDirty(true);
                  }}
                  className={`${FIELD_INPUT_CLASS} cursor-pointer bg-white [color-scheme:light] dark:bg-[#141B22] dark:[color-scheme:dark]`}
                >
                  <option value="">-- Belanja Pasar / Tunai Umum --</option>
                  {suppliers
                    .filter((s) => s.is_active || s.id === supplierId)
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.category}){!s.is_active ? ' — Nonaktif' : ''}
                      </option>
                    ))}
                </select>
                {selectedSupplier?.phone && (
                  <p className="mt-1 flex items-center gap-1 font-mono text-[10px] tabular-nums text-slate-500 dark:text-slate-400">
                    <Truck className="size-2.5 text-[#B8890D] dark:text-[#F5C242]" />
                    <span>{selectedSupplier.contact_person ? `${selectedSupplier.contact_person} · ` : ''}{selectedSupplier.phone}</span>
                  </p>
                )}
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between gap-2">
                  <label
                    htmlFor={dateId}
                    className="text-[11px] font-semibold text-slate-600 dark:text-slate-300"
                  >
                    Tanggal Masuk *
                  </label>
                  <div className="flex items-center gap-1.5 text-[10px] font-semibold">
                    <button
                      type="button"
                      onClick={() => {
                        setPurchaseDate(getLocalDateString());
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
                        setPurchaseDate(shiftLocalDays(-1));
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
                  value={purchaseDate}
                  onChange={(e) => {
                    setPurchaseDate(e.target.value);
                    setDirty(true);
                  }}
                  className={`${FIELD_INPUT_CLASS} bg-white font-mono [color-scheme:light] dark:bg-[#141B22] dark:[color-scheme:dark]`}
                />
              </div>

              <div>
                <label htmlFor={notesId} className={FIELD_LABEL_CLASS}>
                  Catatan Kulakan (Opsional)
                </label>
                <textarea
                  id={notesId}
                  rows={2}
                  disabled={saving}
                  value={notes}
                  onChange={(e) => {
                    setNotes(e.target.value);
                    setDirty(true);
                  }}
                  placeholder="Lunas tunai, barang diterima lengkap, dll."
                  className="w-full resize-none rounded-xl border border-black/[0.08] bg-white px-3 py-2 text-xs text-[#141A21] outline-none transition-colors placeholder:text-slate-400 focus:border-[#F5C242] focus:ring-2 focus:ring-[#F5C242]/20 disabled:opacity-60 dark:border-white/[0.08] dark:bg-[#141B22] dark:text-white dark:placeholder:text-slate-500"
                />
              </div>
            </div>

            {/* Ringkasan Live Modal */}
            <div className="space-y-2 rounded-2xl border border-[#F5C242]/35 bg-[#F5C242]/[0.08] p-3.5 dark:border-[#F5C242]/25 dark:bg-[#F5C242]/[0.08]">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-slate-600 dark:text-slate-300">Jumlah SKU dipilih</span>
                <span className="font-mono font-bold tabular-nums text-[#141A21] dark:text-white">
                  {summary.validSkus} / {rows.length}
                </span>
              </div>
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-slate-600 dark:text-slate-300">Total unit masuk</span>
                <span className="font-mono font-bold tabular-nums text-[#141A21] dark:text-white">
                  +{summary.totalUnits} unit
                </span>
              </div>
              <div className="flex items-center justify-between border-t border-[#F5C242]/25 pt-2">
                <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                  Total Modal Belanja
                </span>
                <span className="font-mono text-lg font-bold tabular-nums text-[#B8890D] dark:text-[#F5C242]">
                  {formatRupiah(summary.grandTotal)}
                </span>
              </div>

              {(duplicateProductCount > 0 || summary.zeroPriceCount > 0 || summary.lossMarginCount > 0) && (
                <div className="space-y-1 border-t border-[#F5C242]/20 pt-2 text-[10.5px]">
                  {duplicateProductCount > 0 && (
                    <p className="flex items-center gap-1.5 font-semibold text-rose-600 dark:text-rose-400">
                      <AlertTriangle className="size-3 shrink-0" />
                      <span>{duplicateProductCount} produk tercatat ganda. Gabungkan dulu.</span>
                    </p>
                  )}
                  {summary.lossMarginCount > 0 && (
                    <p className="flex items-center gap-1.5 font-medium text-amber-800 dark:text-amber-300">
                      <AlertTriangle className="size-3 shrink-0" />
                      <span>{summary.lossMarginCount} item harga beli ≥ harga jual.</span>
                    </p>
                  )}
                  {summary.zeroPriceCount > 0 && (
                    <p className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                      <AlertCircle className="size-3 shrink-0" />
                      <span>{summary.zeroPriceCount} item harga beli masih Rp 0.</span>
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Panel Kanan: Quick-Add & Daftar Baris Produk Independent Scroll */}
          <div className="flex flex-col p-4 sm:p-5 lg:col-span-8 lg:min-h-0">
            {/* Bar Quick-Add Sticky */}
            <div className="shrink-0 space-y-2 pb-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="size-1.5 rounded-full bg-[#F5C242]" aria-hidden="true" />
                  <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-600 dark:text-slate-300">
                    Rincian Barang ({rows.length} baris)
                  </span>
                </div>
                <button
                  type="button"
                  disabled={saving}
                  onClick={addEmptyRow}
                  className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-full border border-black/[0.08] bg-white px-2.5 text-[11px] font-semibold text-[#141A21] transition-colors hover:border-[#F5C242] disabled:opacity-50 dark:border-white/[0.08] dark:bg-[#1E2732] dark:text-white"
                >
                  <Plus className="size-3" />
                  <span>Baris Kosong</span>
                </button>
              </div>

              {/* Combobox Quick-Add */}
              <div className="relative" onClick={(e) => e.stopPropagation()}>
                <label htmlFor={pickerId} className="sr-only">
                  Cari cepat produk untuk ditambahkan ke nota
                </label>
                <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
                <input
                  ref={pickerInputRef}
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
                      quickPickProduct(filteredPickerProducts[0]);
                    }
                  }}
                  placeholder={
                    products.length === 0
                      ? 'Daftar produk belum tersedia…'
                      : 'Tambah cepat: ketik nama produk lalu klik / Enter…'
                  }
                  className="h-9 w-full rounded-full border border-black/[0.08] bg-[#F7F8FA] pl-8 pr-8 text-xs text-[#141A21] outline-none placeholder:text-slate-400 focus:border-[#F5C242] focus:bg-white focus:ring-2 focus:ring-[#F5C242]/20 dark:border-white/[0.08] dark:bg-[#171F28] dark:text-white dark:placeholder:text-slate-500 dark:focus:bg-[#0F1419]"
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
                      key="picker-dropdown"
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: 4 }}
                      transition={{ duration: 0.14 }}
                      className="absolute left-0 right-0 top-full z-20 mt-1.5 max-h-56 overflow-y-auto overscroll-contain rounded-2xl border border-black/[0.08] bg-white p-1.5 shadow-lg shadow-black/[0.08] dark:border-white/[0.1] dark:bg-[#171F28] dark:shadow-black/40"
                    >
                      {filteredPickerProducts.length === 0 ? (
                        <p className="px-3 py-4 text-center text-xs text-slate-500 dark:text-slate-400">
                          Tidak ada produk cocok dengan &ldquo;{pickerQuery}&rdquo;
                        </p>
                      ) : (
                        filteredPickerProducts.map((p) => {
                          const alreadyAdded = rows.some((r) => r.product_id === p.id);
                          const last = previousBuyPriceExcludingCurrent.get(p.id);
                          return (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => quickPickProduct(p)}
                              className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs transition-colors hover:bg-[#F7F8FA] dark:hover:bg-[#1E2732]"
                            >
                              <div className="min-w-0">
                                <p className="truncate font-semibold text-[#141A21] dark:text-white">
                                  {p.name}
                                </p>
                                <p className="font-mono text-[10px] tabular-nums text-slate-500 dark:text-slate-400">
                                  Stok: {p.stock} {p.unit}
                                  {last ? ` · Beli terakhir ${formatRupiah(last.price)}` : ''}
                                </p>
                              </div>
                              <span
                                className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                  alreadyAdded
                                    ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                                    : 'bg-[#F5C242]/20 text-[#8F6907] dark:text-[#F5C242]'
                                }`}
                              >
                                {alreadyAdded ? '+1 Qty' : '+ Pilih'}
                              </span>
                            </button>
                          );
                        })
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>

            {/* Daftar Baris Produk yang Scroll Independen */}
            <div
              ref={itemsScrollRef}
              className="space-y-2 lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:overscroll-contain lg:pr-1"
            >
              {rows.map((row, idx) => {
                const product = productById.get(row.product_id);
                const meta = getProductMeta(product);
                const qtyNum = Math.floor(toSafeNumber(row.quantity));
                const priceNum = Math.max(0, toSafeNumber(row.buy_price));
                const subtotal = Math.max(0, qtyNum) * priceNum;
                const isDup =
                  Boolean(row.product_id) && (productCountInRows.get(row.product_id) ?? 0) > 1;
                const prevPrice = row.product_id
                  ? previousBuyPriceExcludingCurrent.get(row.product_id) ?? null
                  : null;
                const priceDiff =
                  prevPrice && prevPrice.price > 0 && priceNum > 0
                    ? priceNum - prevPrice.price
                    : null;
                const marginPct =
                  meta.sellPrice && meta.sellPrice > 0 && priceNum > 0
                    ? ((meta.sellPrice - priceNum) / meta.sellPrice) * 100
                    : null;
                const prevQtyInThisEdit = originalQtyByProduct.get(row.product_id) ?? 0;
                const projectedStock = product
                  ? Math.max(0, product.stock - prevQtyInThisEdit) + Math.max(0, qtyNum)
                  : null;
                const missingProductInCatalog =
                  Boolean(row.product_id) && !product && Boolean(row.fallback_name);
                const showCalc = calcRowUid === row.uid;

                return (
                  <div
                    key={row.uid}
                    className={`rounded-2xl border p-3 transition-colors ${
                      isDup
                        ? 'border-rose-500/40 bg-rose-500/[0.04] dark:border-rose-400/35'
                        : highlightedUid === row.uid
                          ? 'border-[#F5C242] bg-[#F5C242]/[0.08]'
                          : 'border-black/[0.06] bg-[#F7F8FA]/70 dark:border-white/[0.08] dark:bg-[#171F28]/70'
                    }`}
                  >
                    <div className="grid items-end gap-2 sm:grid-cols-12">
                      {/* Produk */}
                      <div className="sm:col-span-5">
                        <div className="mb-1 flex items-center justify-between gap-1">
                          <span className="font-mono text-[10px] font-bold tabular-nums text-[#B8890D] dark:text-[#F5C242]">
                            #{String(idx + 1).padStart(2, '0')}
                          </span>
                          {projectedStock !== null && product && (
                            <span className="font-mono text-[10px] tabular-nums text-slate-500 dark:text-slate-400">
                              Stok {product.stock} →{' '}
                              <strong className="text-emerald-600 dark:text-emerald-400">
                                {projectedStock} {product.unit}
                              </strong>
                            </span>
                          )}
                        </div>
                        <select
                          required
                          disabled={saving}
                          aria-label={`Produk baris ${idx + 1}`}
                          value={row.product_id}
                          onChange={(e) => updateRowProduct(row.uid, e.target.value)}
                          className={`${FIELD_INPUT_CLASS} cursor-pointer bg-white [color-scheme:light] dark:bg-[#141B22] dark:[color-scheme:dark]`}
                        >
                          <option value="">-- Pilih Produk --</option>
                          {missingProductInCatalog && (
                            <option value={row.product_id}>
                              {row.fallback_name} (arsip)
                            </option>
                          )}
                          {products.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name} (Stok: {p.stock} {p.unit})
                            </option>
                          ))}
                        </select>
                      </div>

                      {/* Qty dengan stepper */}
                      <div className="sm:col-span-3">
                        <label className="mb-1 block text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                          Jumlah ({product?.unit ?? row.fallback_unit ?? 'unit'})
                        </label>
                        <div className="flex items-center">
                          <button
                            type="button"
                            disabled={saving || qtyNum <= 1}
                            onClick={() => {
                              setDirty(true);
                              setRows((prev) =>
                                prev.map((r) =>
                                  r.uid === row.uid
                                    ? { ...r, quantity: String(Math.max(1, qtyNum - 1)) }
                                    : r
                                )
                              );
                            }}
                            aria-label={`Kurangi jumlah baris ${idx + 1}`}
                            className="grid h-9 w-8 shrink-0 cursor-pointer place-items-center rounded-l-xl border border-r-0 border-black/[0.08] bg-white text-slate-600 hover:bg-[#F7F8FA] disabled:opacity-40 dark:border-white/[0.08] dark:bg-[#141B22] dark:text-slate-300"
                          >
                            <Minus className="size-3" />
                          </button>
                          <input
                            type="number"
                            min={1}
                            step={1}
                            required
                            disabled={saving}
                            aria-label={`Jumlah baris ${idx + 1}`}
                            value={row.quantity}
                            onChange={(e) => {
                              setDirty(true);
                              setFormError(null);
                              setRows((prev) =>
                                prev.map((r) =>
                                  r.uid === row.uid ? { ...r, quantity: e.target.value } : r
                                )
                              );
                            }}
                            className="h-9 min-w-0 flex-1 border-y border-black/[0.08] bg-white px-2 text-center font-mono text-xs font-bold tabular-nums text-[#141A21] outline-none focus:border-[#F5C242] dark:border-white/[0.08] dark:bg-[#141B22] dark:text-white"
                          />
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => {
                              setDirty(true);
                              setRows((prev) =>
                                prev.map((r) =>
                                  r.uid === row.uid
                                    ? { ...r, quantity: String(Math.max(1, qtyNum) + 1) }
                                    : r
                                )
                              );
                            }}
                            aria-label={`Tambah jumlah baris ${idx + 1}`}
                            className="grid h-9 w-8 shrink-0 cursor-pointer place-items-center rounded-r-xl border border-l-0 border-black/[0.08] bg-white text-slate-600 hover:bg-[#F7F8FA] disabled:opacity-40 dark:border-white/[0.08] dark:bg-[#141B22] dark:text-slate-300"
                          >
                            <Plus className="size-3" />
                          </button>
                        </div>
                      </div>

                      {/* Harga Beli + tombol ÷ Total */}
                      <div className="sm:col-span-3">
                        <div className="mb-1 flex items-center justify-between gap-1">
                          <label className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                            Harga Beli (Rp)
                          </label>
                          <button
                            type="button"
                            onClick={() => {
                              if (showCalc) {
                                setCalcRowUid(null);
                              } else {
                                setCalcRowUid(row.uid);
                                setCalcTotalInput(subtotal > 0 ? String(subtotal) : '');
                              }
                            }}
                            title="Hitung harga satuan dari total harga dus/paket"
                            className={`inline-flex cursor-pointer items-center gap-0.5 rounded px-1 text-[10px] font-semibold transition-colors ${
                              showCalc
                                ? 'bg-[#F5C242] text-[#141A21]'
                                : 'text-[#B8890D] hover:bg-[#F5C242]/15 dark:text-[#F5C242]'
                            }`}
                          >
                            <Calculator className="size-2.5" />
                            <span>÷ Total</span>
                          </button>
                        </div>
                        <input
                          type="number"
                          min={0}
                          step="any"
                          disabled={saving}
                          aria-label={`Harga beli baris ${idx + 1}`}
                          value={row.buy_price}
                          onChange={(e) => {
                            setDirty(true);
                            setFormError(null);
                            setRows((prev) =>
                              prev.map((r) =>
                                r.uid === row.uid ? { ...r, buy_price: e.target.value } : r
                              )
                            );
                          }}
                          className={`${FIELD_INPUT_CLASS} bg-white text-right font-mono tabular-nums dark:bg-[#141B22]`}
                        />
                      </div>

                      {/* Hapus */}
                      <div className="flex items-center justify-between sm:col-span-1 sm:justify-end">
                        <span className="font-mono text-xs font-bold tabular-nums text-[#B8890D] sm:hidden dark:text-[#F5C242]">
                          {formatRupiah(subtotal)}
                        </span>
                        <button
                          type="button"
                          disabled={saving || rows.length <= 1}
                          onClick={() => removeRow(row.uid)}
                          title="Hapus baris"
                          aria-label={`Hapus baris ${idx + 1}`}
                          className="grid size-9 cursor-pointer place-items-center rounded-xl text-rose-500 transition-colors hover:bg-rose-500/10 disabled:cursor-not-allowed disabled:opacity-30 dark:text-rose-400"
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Baris Info Tipis: Subtotal, Selisih Harga Terakhir, Margin, Duplikat */}
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[10.5px]">
                      <div className="flex flex-wrap items-center gap-2">
                        {isDup && (
                          <button
                            type="button"
                            onClick={() => mergeDuplicateProduct(row.product_id)}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-rose-600 px-2 py-0.5 text-[10px] font-bold text-white hover:bg-rose-700"
                          >
                            <span>Produk ganda · Gabungkan</span>
                          </button>
                        )}
                        {prevPrice && priceDiff !== null && priceDiff !== 0 && (
                          <span
                            className={`inline-flex items-center gap-0.5 font-mono font-semibold tabular-nums ${
                              priceDiff > 0
                                ? 'text-rose-600 dark:text-rose-400'
                                : 'text-emerald-600 dark:text-emerald-400'
                            }`}
                          >
                            {priceDiff > 0 ? (
                              <TrendingUp className="size-2.5" />
                            ) : (
                              <TrendingDown className="size-2.5" />
                            )}
                            <span>
                              {priceDiff > 0 ? '+' : ''}
                              {formatRupiah(priceDiff)} vs {formatDateIndo(prevPrice.date)}
                            </span>
                          </span>
                        )}
                        {prevPrice && priceNum === 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setDirty(true);
                              setRows((prev) =>
                                prev.map((r) =>
                                  r.uid === row.uid
                                    ? { ...r, buy_price: String(prevPrice.price) }
                                    : r
                                )
                              );
                            }}
                            className="cursor-pointer font-mono text-[10px] font-semibold text-[#B8890D] underline hover:no-underline dark:text-[#F5C242]"
                          >
                            Pakai terakhir: {formatRupiah(prevPrice.price)}
                          </button>
                        )}
                        {marginPct !== null && (
                          <span
                            className={`font-mono font-semibold tabular-nums ${
                              marginPct < 0
                                ? 'text-rose-600 dark:text-rose-400'
                                : marginPct < 10
                                  ? 'text-amber-700 dark:text-amber-300'
                                  : 'text-emerald-600 dark:text-emerald-400'
                            }`}
                          >
                            Margin {marginPct.toFixed(1)}%
                            {meta.sellPrice ? ` (jual ${formatRupiah(meta.sellPrice)})` : ''}
                          </span>
                        )}
                      </div>
                      <span className="hidden font-mono text-xs font-bold tabular-nums text-[#B8890D] sm:inline dark:text-[#F5C242]">
                        {formatRupiah(subtotal)}
                      </span>
                    </div>

                    {/* Kalkulator Pembagi Total Inline */}
                    <AnimatePresence initial={false}>
                      {showCalc && (
                        <motion.div
                          key={`calc-${row.uid}`}
                          initial={{ opacity: 0, y: -4 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -4 }}
                          transition={{ duration: 0.14 }}
                          className="mt-2.5 flex flex-wrap items-center gap-2 rounded-xl border border-[#F5C242]/40 bg-white px-3 py-2 dark:border-[#F5C242]/30 dark:bg-[#141B22]"
                        >
                          <span className="text-[10.5px] font-medium text-slate-600 dark:text-slate-300">
                            Total bayar baris:
                          </span>
                          <input
                            type="number"
                            min={0}
                            autoFocus
                            value={calcTotalInput}
                            onChange={(e) => setCalcTotalInput(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                applyDivisorCalc(row);
                              }
                            }}
                            placeholder="Mis. 108000"
                            className="h-7 w-32 rounded-lg border border-black/[0.08] bg-[#F7F8FA] px-2 font-mono text-xs tabular-nums text-[#141A21] outline-none focus:border-[#F5C242] dark:border-white/[0.08] dark:bg-[#171F28] dark:text-white"
                          />
                          <span className="font-mono text-[10.5px] tabular-nums text-slate-500 dark:text-slate-400">
                            ÷ {Math.max(1, qtyNum)} ={' '}
                            <strong className="text-[#B8890D] dark:text-[#F5C242]">
                              {formatRupiah(
                                qtyNum >= 1 ? Math.round(toSafeNumber(calcTotalInput) / qtyNum) : 0
                              )}
                            </strong>
                          </span>
                          <div className="ml-auto flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setCalcRowUid(null)}
                              className="h-7 cursor-pointer rounded-full px-2 text-[10.5px] font-semibold text-slate-500 hover:text-[#141A21] dark:text-slate-400 dark:hover:text-white"
                            >
                              Tutup
                            </button>
                            <button
                              type="button"
                              onClick={() => applyDivisorCalc(row)}
                              className="h-7 cursor-pointer rounded-full bg-[#F5C242] px-3 text-[10.5px] font-bold text-[#141A21] hover:bg-[#E8B32E]"
                            >
                              Terapkan
                            </button>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer Modal Sticky */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-black/[0.06] bg-[#F7F8FA]/85 px-4 py-3 sm:px-5 dark:border-white/[0.08] dark:bg-[#0F1419]/85">
          <div className="flex items-center gap-3">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-slate-500 dark:text-slate-400">
                Grand Total ({summary.totalUnits} unit)
              </p>
              <p className="font-mono text-base font-bold tabular-nums text-[#B8890D] dark:text-[#F5C242]">
                {formatRupiah(summary.grandTotal)}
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
              disabled={saving || products.length === 0}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full bg-[#F5C242] px-5 text-xs font-bold text-[#141A21] transition-colors hover:bg-[#E8B32E] disabled:opacity-60"
            >
              {saving && <Loader2 className="size-3.5 animate-spin" />}
              <span>
                {saving
                  ? 'Menyimpan…'
                  : isEdit
                    ? 'Simpan Perubahan'
                    : 'Simpan & Tambah Stok'}
              </span>
            </motion.button>
          </div>
        </div>
      </motion.form>
    </motion.div>
  );
}

interface StockInDetailDrawerProps {
  record: StockInRecord;
  supplierName: string;
  supplierPhone: string | null;
  productById: Map<string, Product>;
  currentIndex: number;
  totalCount: number;
  busy: boolean;
  copiedKey: string | null;
  keyboardEnabled: boolean;
  onClose: () => void;
  onPrev: () => void;
  onNext: () => void;
  onCopyText: (key: string, text: string, label: string) => void;
  onEdit: (rec: StockInRecord) => void;
  onDuplicate: (rec: StockInRecord) => void;
  onRequestDelete: (rec: StockInRecord) => void;
}

function StockInDetailDrawer({
  record,
  supplierName,
  supplierPhone,
  productById,
  currentIndex,
  totalCount,
  busy,
  copiedKey,
  keyboardEnabled,
  onClose,
  onPrev,
  onNext,
  onCopyText,
  onEdit,
  onDuplicate,
  onRequestDelete,
}: StockInDetailDrawerProps) {
  const titleId = useId();
  const items = getRecordItems(record);
  const unitTotal = getRecordUnitTotal(record);
  const serverTotal = toSafeNumber(record.total_amount);
  const computedTotal = getRecordItemsSum(record);
  const hasMismatch = Math.abs(serverTotal - computedTotal) > 1;
  const hasNav = currentIndex >= 0 && totalCount > 1;
  const waMessage = `Halo ${supplierName}, terkait nota barang masuk ${record.invoice_number} tanggal ${formatDateIndo(record.purchase_date)} di Reefite.`;
  const waUrl = buildWaUrl(supplierPhone, waMessage);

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
        className="flex h-dvh w-full max-w-xl flex-col overflow-hidden border-l border-black/[0.08] bg-white dark:border-white/[0.1] dark:bg-[#141B22]"
      >
        {/* Header Sticky */}
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-black/[0.06] px-5 py-4 dark:border-white/[0.08]">
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-[#F5C242]/20 px-2.5 py-0.5 font-mono text-[11px] font-bold tabular-nums text-[#8F6907] dark:text-[#F5C242]">
                {record.invoice_number}
              </span>
              <button
                type="button"
                onClick={() =>
                  onCopyText(`inv-${record.id}`, record.invoice_number, 'No. nota disalin')
                }
                aria-label="Salin nomor nota"
                className="inline-flex h-6 cursor-pointer items-center gap-1 rounded-full border border-black/[0.08] bg-[#F7F8FA] px-2 text-[10px] font-semibold text-slate-600 hover:border-[#F5C242] dark:border-white/[0.08] dark:bg-[#1E2732] dark:text-slate-300"
              >
                {copiedKey === `inv-${record.id}` ? (
                  <Check className="size-2.5 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <Copy className="size-2.5" />
                )}
                <span>{copiedKey === `inv-${record.id}` ? 'Disalin' : 'Salin'}</span>
              </button>
            </div>
            <h2
              id={titleId}
              className="truncate font-display text-lg font-bold tracking-tight text-[#141A21] dark:text-white"
            >
              {supplierName}
            </h2>
            <p className="inline-flex items-center gap-1.5 font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
              <Calendar className="size-3" />
              <span>{formatDateIndo(record.purchase_date)}</span>
              {formatRelativeDateHint(record.purchase_date) && (
                <span>({formatRelativeDateHint(record.purchase_date)})</span>
              )}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup detail nota"
            className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-full border border-black/[0.08] text-slate-500 hover:bg-[#F7F8FA] hover:text-[#141A21] dark:border-white/[0.08] dark:text-slate-400 dark:hover:bg-[#1E2732] dark:hover:text-white"
          >
            <X className="size-4" />
          </button>
        </div>

        {/* Body Independent Scroll */}
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-5 py-4">
          {/* Stat Mini */}
          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-2xl border border-black/[0.06] bg-[#F7F8FA] p-3 dark:border-white/[0.08] dark:bg-[#171F28]">
              <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-slate-500 dark:text-slate-400">
                Total Modal
              </p>
              <p className="mt-0.5 truncate font-mono text-sm font-bold tabular-nums text-[#B8890D] sm:text-base dark:text-[#F5C242]">
                {formatRupiah(serverTotal)}
              </p>
            </div>
            <div className="rounded-2xl border border-black/[0.06] bg-[#F7F8FA] p-3 dark:border-white/[0.08] dark:bg-[#171F28]">
              <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-slate-500 dark:text-slate-400">
                SKU / Baris
              </p>
              <p className="mt-0.5 font-mono text-sm font-bold tabular-nums text-[#141A21] sm:text-base dark:text-white">
                {items.length} item
              </p>
            </div>
            <div className="rounded-2xl border border-black/[0.06] bg-[#F7F8FA] p-3 dark:border-white/[0.08] dark:bg-[#171F28]">
              <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-slate-500 dark:text-slate-400">
                Total Unit
              </p>
              <p className="mt-0.5 font-mono text-sm font-bold tabular-nums text-emerald-600 sm:text-base dark:text-emerald-400">
                +{unitTotal}
              </p>
            </div>
          </div>

          {hasMismatch && (
            <div className="flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:border-amber-400/25 dark:bg-amber-400/12 dark:text-amber-300">
              <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
              <span>
                Terdapat selisih antara total tersimpan ({formatRupiah(serverTotal)}) dan hasil
                penjumlahan baris item ({formatRupiah(computedTotal)}).
              </span>
            </div>
          )}

          {/* Quick Actions Komunikasi */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                onCopyText(
                  `sum-${record.id}`,
                  buildInvoiceSummaryText(record, supplierName, productById),
                  'Ringkasan nota disalin'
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
              onClick={() => onDuplicate(record)}
              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border border-black/[0.08] bg-white px-3 text-xs font-semibold text-[#141A21] hover:border-[#F5C242] dark:border-white/[0.08] dark:bg-[#1E2732] dark:text-white"
            >
              <Files className="size-3.5 text-[#B8890D] dark:text-[#F5C242]" />
              <span>Duplikat Nota</span>
            </button>
            {waUrl && (
              <a
                href={waUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-8 items-center gap-1.5 rounded-full bg-emerald-600 px-3 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                <MessageCircle className="size-3.5" />
                <span>Chat Supplier</span>
              </a>
            )}
          </div>

          {record.notes?.trim() && (
            <div className="flex items-start gap-2.5 rounded-2xl border border-black/[0.06] bg-[#F7F8FA]/80 p-3 text-xs dark:border-white/[0.08] dark:bg-[#171F28]/80">
              <StickyNote className="mt-0.5 size-3.5 shrink-0 text-slate-400 dark:text-slate-500" />
              <div className="min-w-0">
                <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-slate-400 dark:text-slate-500">
                  Catatan Nota
                </p>
                <p className="mt-0.5 leading-relaxed text-[#141A21] wrap-break-word dark:text-slate-200">
                  {record.notes}
                </p>
              </div>
            </div>
          )}

          {/* Tabel Item Lengkap */}
          <div className="overflow-hidden rounded-2xl border border-black/[0.06] dark:border-white/[0.08]">
            <div className="border-b border-black/[0.06] bg-[#F7F8FA] px-3.5 py-2 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-slate-500 dark:border-white/[0.08] dark:bg-[#171F28] dark:text-slate-400">
              Rincian Produk Masuk ({items.length})
            </div>
            <div className="divide-y divide-black/[0.06] dark:divide-white/[0.08]">
              {items.length === 0 ? (
                <p className="px-4 py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                  Tidak ada baris item tercatat.
                </p>
              ) : (
                items.map((it, idx) => {
                  const product = productById.get(it.product_id);
                  const meta = getProductMeta(product);
                  const pName = it.product_name || product?.name || 'Produk Tidak Diketahui';
                  const unit = it.unit || product?.unit || 'pcs';
                  const qty = toSafeNumber(it.quantity);
                  const price = toSafeNumber(it.buy_price);
                  const sub =
                    it.subtotal !== undefined && it.subtotal !== null
                      ? toSafeNumber(it.subtotal)
                      : qty * price;
                  const share = computedTotal > 0 ? Math.round((sub / computedTotal) * 100) : 0;
                  const marginPct =
                    meta.sellPrice && meta.sellPrice > 0 && price > 0
                      ? ((meta.sellPrice - price) / meta.sellPrice) * 100
                      : null;

                  return (
                    <div key={it.id ?? `${record.id}-${idx}`} className="space-y-1.5 px-3.5 py-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate font-display text-xs font-bold tracking-tight text-[#141A21] dark:text-white">
                            {pName}
                          </p>
                          <p className="mt-0.5 font-mono text-[10.5px] tabular-nums text-slate-500 dark:text-slate-400">
                            <span className="font-bold text-emerald-600 dark:text-emerald-400">
                              +{qty} {unit}
                            </span>{' '}
                            × {formatRupiah(price)}
                            {marginPct !== null && (
                              <span
                                className={`ml-2 ${
                                  marginPct < 0
                                    ? 'text-rose-600 dark:text-rose-400'
                                    : 'text-slate-500 dark:text-slate-400'
                                }`}
                              >
                                · Margin {marginPct.toFixed(1)}%
                              </span>
                            )}
                          </p>
                        </div>
                        <div className="shrink-0 text-right">
                          <p className="font-mono text-xs font-bold tabular-nums text-[#B8890D] dark:text-[#F5C242]">
                            {formatRupiah(sub)}
                          </p>
                          <p className="font-mono text-[10px] tabular-nums text-slate-400 dark:text-slate-500">
                            {share}% nota
                          </p>
                        </div>
                      </div>
                      <div className="h-1 overflow-hidden rounded-full bg-black/[0.05] dark:bg-white/[0.08]">
                        <div
                          className="h-full rounded-full bg-[#F5C242]"
                          style={{ width: `${Math.min(100, Math.max(2, share))}%` }}
                        />
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {hasNav && (
            <div className="flex items-center justify-end gap-1.5 pt-1">
              <button
                type="button"
                onClick={onPrev}
                aria-label="Nota sebelumnya"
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
                aria-label="Nota berikutnya"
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
            <span>Hapus</span>
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => onEdit(record)}
            className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full bg-[#F5C242] px-4 text-xs font-bold text-[#141A21] hover:bg-[#E8B32E] disabled:opacity-45"
          >
            <Pencil className="size-3.5" />
            <span>Edit Nota</span>
          </button>
        </div>
      </motion.aside>
    </motion.div>
  );
}

interface DeleteStockInModalProps {
  target: Exclude<DeleteTarget, null>;
  productById: Map<string, Product>;
  deleting: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

function DeleteStockInModal({
  target,
  productById,
  deleting,
  onCancel,
  onConfirm,
}: DeleteStockInModalProps) {
  const titleId = useId();
  const isBulk = target.mode === 'bulk';
  const recordsList = useMemo(
    () => (target.mode === 'bulk' ? target.records : [target.record]),
    [target]
  );

  const stockImpacts = useMemo(() => {
    const agg = new Map<
      string,
      { id: string; name: string; unit: string; current: number; deduct: number; hasCatalog: boolean }
    >();
    for (const r of recordsList) {
      for (const it of getRecordItems(r)) {
        const prod = productById.get(it.product_id);
        const existing = agg.get(it.product_id);
        const qty = Math.max(0, toSafeNumber(it.quantity));
        if (existing) {
          existing.deduct += qty;
        } else {
          agg.set(it.product_id, {
            id: it.product_id,
            name: it.product_name || prod?.name || 'Produk',
            unit: it.unit || prod?.unit || 'pcs',
            current: prod ? toSafeNumber(prod.stock) : 0,
            deduct: qty,
            hasCatalog: Boolean(prod),
          });
        }
      }
    }
    return Array.from(agg.values());
  }, [recordsList, productById]);

  const negativeRiskCount = stockImpacts.filter(
    (item) => item.hasCatalog && item.current - item.deduct < 0
  ).length;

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
                ? `Hapus ${recordsList.length} nota barang masuk?`
                : `Hapus nota ${recordsList[0]?.invoice_number ?? ''}?`}
            </h2>
            <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              Stok produk dari nota yang dihapus akan dikurangi kembali secara otomatis.
            </p>
          </div>
        </div>

        {negativeRiskCount > 0 && (
          <div className="mt-3 flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-[11px] font-medium text-rose-700 dark:border-rose-400/25 dark:bg-rose-500/12 dark:text-rose-300">
            <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
            <span>
              Perhatian: {negativeRiskCount} produk berisiko memiliki stok minus setelah
              pengurangan ini. Pastikan stok fisik sudah sesuai.
            </span>
          </div>
        )}

        {stockImpacts.length > 0 && (
          <div className="mt-3 overflow-hidden rounded-2xl border border-black/[0.06] dark:border-white/[0.08]">
            <div className="border-b border-black/[0.06] bg-[#F7F8FA] px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.1em] text-slate-500 dark:border-white/[0.08] dark:bg-[#171F28] dark:text-slate-400">
              Dampak Pengurangan Stok ({stockImpacts.length} produk)
            </div>
            <div className="max-h-52 divide-y divide-black/[0.06] overflow-y-auto overscroll-contain dark:divide-white/[0.08]">
              {stockImpacts.map((s) => {
                const after = s.current - s.deduct;
                const willBeNegative = s.hasCatalog && after < 0;
                return (
                  <div
                    key={s.id}
                    className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
                  >
                    <span className="truncate font-medium text-[#141A21] dark:text-slate-200">
                      {s.name}
                    </span>
                    <span
                      className={`shrink-0 font-mono text-[11px] font-semibold tabular-nums ${
                        willBeNegative
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      -{s.deduct} {s.unit}
                      {s.hasCatalog && (
                        <span className="ml-1 text-[10px] opacity-80">
                          ({s.current}→{after})
                        </span>
                      )}
                    </span>
                  </div>
                );
              })}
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
            <span>{deleting ? 'Menghapus…' : 'Hapus & Kurangi Stok'}</span>
          </motion.button>
        </div>
      </motion.div>
    </motion.div>
  );
}

export function AdminStockInView() {
  const toast = useToast();
  const toastRef = useRef(toast);
  const mountedRef = useRef(true);
  const requestIdRef = useRef(0);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const [records, setRecords] = useState<StockInRecord[] | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [partialWarning, setPartialWarning] = useState<string | null>(null);
  const [lastUpdatedTs, setLastUpdatedTs] = useState<number | null>(null);

  // View & Filters
  const [viewMode, setViewMode] = useState<ViewMode>('invoices');
  const [query, setQuery] = useState('');
  const [supplierFilter, setSupplierFilter] = useState('ALL');
  const [datePreset, setDatePreset] = useState<DatePreset>('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [invoiceSort, setInvoiceSort] = useState<InvoiceSort>('date_desc');
  const [itemSort, setItemSort] = useState<ItemSort>('date_desc');
  const [density, setDensity] = useState<DensityMode>('compact');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(PAGE_SIZE_OPTIONS[0]);

  // Interactive UI State
  const [expandedIds, setExpandedIds] = useState<string[]>([]);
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
  const supFilterId = useId();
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

    const [inRes, prodRes, supRes] = await Promise.allSettled([
      apiFetch<StockInRecord[]>('/api/admin/stock-in'),
      apiFetch<Product[]>('/api/admin/products'),
      apiFetch<Supplier[]>('/api/admin/suppliers'),
    ]);

    if (!mountedRef.current || reqId !== requestIdRef.current) return;

    if (inRes.status === 'fulfilled') {
      setRecords(Array.isArray(inRes.value) ? inRes.value : []);
      setLastUpdatedTs(Date.now());
    } else {
      const msg = errorMessage(inRes.reason);
      setError(msg);
      toastRef.current.error(msg);
    }

    const warnings: string[] = [];
    if (prodRes.status === 'fulfilled') {
      setProducts(Array.isArray(prodRes.value) ? prodRes.value : []);
    } else {
      warnings.push('produk');
    }

    if (supRes.status === 'fulfilled') {
      setSuppliers(Array.isArray(supRes.value) ? supRes.value : []);
    } else {
      warnings.push('supplier');
    }

    if (warnings.length > 0 && inRes.status === 'fulfilled') {
      setPartialWarning(
        `Daftar ${warnings.join(' & ')} gagal dimuat. Sebagian pilihan input mungkin belum lengkap.`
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

  const supplierById = useMemo(() => {
    const map = new Map<string, Supplier>();
    for (const s of suppliers) map.set(s.id, s);
    return map;
  }, [suppliers]);

  const getSupplierName = useCallback(
    (rec: StockInRecord) =>
      rec.suppliers?.name ||
      (rec.supplier_id ? supplierById.get(rec.supplier_id)?.name : null) ||
      'Belanja Pasar / Tunai Umum',
    [supplierById]
  );

  const getSupplierPhone = useCallback(
    (rec: StockInRecord) =>
      rec.suppliers?.phone ||
      (rec.supplier_id ? supplierById.get(rec.supplier_id)?.phone : null) ||
      null,
    [supplierById]
  );

  const lastBuyPriceMap = useMemo(() => {
    const map = new Map<string, LastPriceInfo>();
    const sorted = [...recordList].sort((a, b) =>
      (b.purchase_date ?? '').localeCompare(a.purchase_date ?? '')
    );
    for (const r of sorted) {
      for (const it of getRecordItems(r)) {
        const price = toSafeNumber(it.buy_price);
        if (it.product_id && price > 0 && !map.has(it.product_id)) {
          map.set(it.product_id, {
            price,
            date: r.purchase_date,
            invoiceNumber: r.invoice_number,
          });
        }
      }
    }
    return map;
  }, [recordList]);

  const dateRangeInverted = Boolean(dateFrom && dateTo && dateFrom > dateTo);

  const filteredRecords = useMemo(() => {
    const q = query.trim().toLowerCase();
    const matched = recordList.filter((r) => {
      if (supplierFilter !== 'ALL' && (r.supplier_id ?? 'NONE') !== supplierFilter) {
        return false;
      }
      const pDate = (r.purchase_date ?? '').slice(0, 10);
      if (dateFrom && pDate < dateFrom) return false;
      if (dateTo && pDate > dateTo) return false;
      if (!q) return true;
      const supName = getSupplierName(r).toLowerCase();
      const invMatch = (r.invoice_number ?? '').toLowerCase().includes(q);
      const noteMatch = (r.notes ?? '').toLowerCase().includes(q);
      const itemMatch = getRecordItems(r).some((it) => {
        const name = (it.product_name || productById.get(it.product_id)?.name || '').toLowerCase();
        return name.includes(q);
      });
      return invMatch || supName.includes(q) || noteMatch || itemMatch;
    });

    return [...matched].sort((a, b) => {
      if (invoiceSort === 'date_asc') {
        const diff = (a.purchase_date ?? '').localeCompare(b.purchase_date ?? '');
        return diff !== 0 ? diff : (a.invoice_number ?? '').localeCompare(b.invoice_number ?? '');
      }
      if (invoiceSort === 'total_desc') {
        return toSafeNumber(b.total_amount) - toSafeNumber(a.total_amount);
      }
      if (invoiceSort === 'total_asc') {
        return toSafeNumber(a.total_amount) - toSafeNumber(b.total_amount);
      }
      if (invoiceSort === 'items_desc') {
        return getRecordUnitTotal(b) - getRecordUnitTotal(a);
      }
      if (invoiceSort === 'invoice_asc') {
        return (a.invoice_number ?? '').localeCompare(b.invoice_number ?? '');
      }
      const diff = (b.purchase_date ?? '').localeCompare(a.purchase_date ?? '');
      return diff !== 0 ? diff : (b.invoice_number ?? '').localeCompare(a.invoice_number ?? '');
    });
  }, [recordList, query, supplierFilter, dateFrom, dateTo, invoiceSort, getSupplierName, productById]);

  const flatAuditItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    const out: FlatAuditItem[] = [];

    for (const rec of filteredRecords) {
      const supName = getSupplierName(rec);
      const items = getRecordItems(rec);
      const invMatch = !q || (rec.invoice_number ?? '').toLowerCase().includes(q);
      const supMatch = !q || supName.toLowerCase().includes(q);
      const noteMatch = !q || (rec.notes ?? '').toLowerCase().includes(q);

      items.forEach((it, idx) => {
        const prod = productById.get(it.product_id);
        const pName = it.product_name || prod?.name || 'Produk';
        if (q && !invMatch && !supMatch && !noteMatch && !pName.toLowerCase().includes(q)) {
          return;
        }
        const unit = it.unit || prod?.unit || 'pcs';
        const qty = Math.max(0, toSafeNumber(it.quantity));
        const price = Math.max(0, toSafeNumber(it.buy_price));
        const sub =
          it.subtotal !== undefined && it.subtotal !== null ? toSafeNumber(it.subtotal) : qty * price;
        out.push({
          key: it.id ? `${rec.id}-${it.id}` : `${rec.id}-${idx}`,
          record: rec,
          item: it,
          supplierName: supName,
          productName: pName,
          unit,
          quantity: qty,
          buyPrice: price,
          subtotal: sub,
        });
      });
    }

    return [...out].sort((a, b) => {
      if (itemSort === 'date_asc') {
        return (a.record.purchase_date ?? '').localeCompare(b.record.purchase_date ?? '');
      }
      if (itemSort === 'product_asc') {
        return a.productName.localeCompare(b.productName, 'id');
      }
      if (itemSort === 'qty_desc') {
        return b.quantity - a.quantity;
      }
      if (itemSort === 'price_desc') {
        return b.buyPrice - a.buyPrice;
      }
      if (itemSort === 'subtotal_desc') {
        return b.subtotal - a.subtotal;
      }
      return (b.record.purchase_date ?? '').localeCompare(a.record.purchase_date ?? '');
    });
  }, [filteredRecords, query, getSupplierName, productById, itemSort]);

  const stats = useMemo(() => {
    let totalSpend = 0;
    let totalUnits = 0;
    let totalSkus = 0;
    const spendBySupplier = new Map<string, number>();

    for (const r of filteredRecords) {
      const amount = toSafeNumber(r.total_amount);
      totalSpend += amount;
      totalUnits += getRecordUnitTotal(r);
      totalSkus += getRecordItems(r).length;
      const supName = getSupplierName(r);
      spendBySupplier.set(supName, (spendBySupplier.get(supName) ?? 0) + amount);
    }

    let topSup = '';
    let topSupSpend = 0;
    for (const [name, amt] of spendBySupplier.entries()) {
      if (amt > topSupSpend) {
        topSupSpend = amt;
        topSup = name;
      }
    }

    return {
      invoiceCount: filteredRecords.length,
      totalSpend,
      totalUnits,
      totalSkus,
      avgPerInvoice: filteredRecords.length > 0 ? totalSpend / filteredRecords.length : 0,
      topSup: topSupSpend > 0 ? topSup : null,
      topSupSpend,
    };
  }, [filteredRecords, getSupplierName]);

  const activeTotalCount =
    viewMode === 'invoices' ? filteredRecords.length : flatAuditItems.length;
  const totalPages = Math.max(1, Math.ceil(activeTotalCount / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const startIndex = (safePage - 1) * pageSize;

  const paginatedRecords = useMemo(
    () => filteredRecords.slice(startIndex, startIndex + pageSize),
    [filteredRecords, startIndex, pageSize]
  );
  const paginatedItems = useMemo(
    () => flatAuditItems.slice(startIndex, startIndex + pageSize),
    [flatAuditItems, startIndex, pageSize]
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

  const exportSourceRecords = useMemo(
    () =>
      activeSelectedIds.length > 0
        ? recordList.filter((r) => selectedSet.has(r.id))
        : filteredRecords,
    [activeSelectedIds.length, recordList, selectedSet, filteredRecords]
  );

  const exportRows = useMemo(() => {
    const flat: Record<string, string | number>[] = [];
    for (const r of exportSourceRecords) {
      for (const it of getRecordItems(r)) {
        const qty = toSafeNumber(it.quantity);
        const price = toSafeNumber(it.buy_price);
        const sub =
          it.subtotal !== undefined && it.subtotal !== null ? toSafeNumber(it.subtotal) : qty * price;
        flat.push({
          date: r.purchase_date,
          invoice: r.invoice_number,
          supplier: getSupplierName(r),
          product: it.product_name || productById.get(it.product_id)?.name || '-',
          qty: `${qty} ${it.unit || productById.get(it.product_id)?.unit || 'pcs'}`,
          buy_price: formatRupiah(price),
          subtotal: formatRupiah(sub),
        });
      }
    }
    return flat;
  }, [exportSourceRecords, getSupplierName, productById]);

  const exportSpend = useMemo(
    () => exportSourceRecords.reduce((sum, r) => sum + toSafeNumber(r.total_amount), 0),
    [exportSourceRecords]
  );

  const hasActiveFilter =
    query.trim().length > 0 ||
    supplierFilter !== 'ALL' ||
    datePreset !== 'all' ||
    Boolean(dateFrom) ||
    Boolean(dateTo) ||
    invoiceSort !== 'date_desc' ||
    itemSort !== 'date_desc';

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
    setSupplierFilter('ALL');
    setDatePreset('all');
    setDateFrom('');
    setDateTo('');
    setInvoiceSort('date_desc');
    setItemSort('date_desc');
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

  const handleToggleExpand = useCallback((id: string) => {
    setExpandedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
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

  const handleToggleInvoiceSort = useCallback((col: 'date' | 'total' | 'invoice') => {
    setInvoiceSort((prev) => {
      if (col === 'date') return prev === 'date_desc' ? 'date_asc' : 'date_desc';
      if (col === 'total') return prev === 'total_desc' ? 'total_asc' : 'total_desc';
      return prev === 'invoice_asc' ? 'date_desc' : 'invoice_asc';
    });
    setPage(1);
  }, []);

  const handleToggleItemSort = useCallback((col: 'date' | 'product' | 'qty' | 'price' | 'subtotal') => {
    setItemSort((prev) => {
      if (col === 'date') return prev === 'date_desc' ? 'date_asc' : 'date_desc';
      if (col === 'product') return prev === 'product_asc' ? 'date_desc' : 'product_asc';
      if (col === 'qty') return 'qty_desc';
      if (col === 'price') return 'price_desc';
      return 'subtotal_desc';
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

  const handleOpenEdit = useCallback((rec: StockInRecord) => {
    setFormState({ open: true, mode: 'edit', source: rec });
  }, []);

  const handleOpenDuplicate = useCallback((rec: StockInRecord) => {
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
        await apiFetch(`/api/admin/stock-in/${target.id}`, { method: 'DELETE' });
        if (!mountedRef.current) return;
        setDeleteTarget(null);
        if (detailId === target.id) setDetailId(null);
        setSelectedIds((prev) => prev.filter((id) => id !== target.id));
        setExpandedIds((prev) => prev.filter((id) => id !== target.id));
        toastRef.current.success('Nota barang masuk dihapus & stok disesuaikan');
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
          apiFetch(`/api/admin/stock-in/${rec.id}`, { method: 'DELETE' })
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
      setExpandedIds((prev) => prev.filter((id) => !removed.has(id)));

      if (removed.size > 0) {
        toastRef.current.success(`${removed.size} nota dihapus & stok disesuaikan`);
      }
      if (failedIds.length > 0) {
        toastRef.current.error(`${failedIds.length} nota gagal dihapus`);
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
    return <StockInSkeleton />;
  }

  const rangeStart = activeTotalCount === 0 ? 0 : startIndex + 1;
  const rangeEnd = Math.min(startIndex + pageSize, activeTotalCount);
  const lastUpdatedLabel = formatTimeOnly(lastUpdatedTs);
  const padY = density === 'compact' ? 'py-2' : 'py-3';
  const exportSubtitle =
    activeSelectedIds.length > 0
      ? `${activeSelectedIds.length} nota terpilih`
      : `Periode: ${dateFrom || 'Awal'} s/d ${dateTo || 'Hari Ini'}`;

  const contentViewKey =
    records === null && error
      ? 'error'
      : activeTotalCount === 0
        ? `empty-${viewMode}-${datePreset}`
        : `${viewMode}-${safePage}-${pageSize}-${invoiceSort}-${itemSort}`;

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
                Logistik &amp; Stok Masuk
              </span>
              {lastUpdatedLabel && (
                <span className="font-mono text-[10.5px] tabular-nums text-slate-400 dark:text-slate-500">
                  · Diperbarui {lastUpdatedLabel}
                </span>
              )}
            </div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-[#141A21] dark:text-white">
              Barang Masuk (Kulakan)
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <ExportReportModal
              title="Laporan Barang Masuk (Kulakan Supplier)"
              subtitle={exportSubtitle}
              fileName="laporan_barang_masuk"
              columns={[
                { header: 'Tanggal', key: 'date' },
                { header: 'No. Nota', key: 'invoice' },
                { header: 'Supplier', key: 'supplier' },
                { header: 'Nama Produk', key: 'product' },
                { header: 'Jumlah Masuk', key: 'qty' },
                { header: 'Harga Beli', key: 'buy_price' },
                { header: 'Subtotal Modal', key: 'subtotal' },
              ]}
              rows={exportRows}
              summaryLines={[
                { label: 'Total Transaksi Nota', value: `${exportSourceRecords.length} nota` },
                { label: 'Total Pengeluaran Modal Kulakan', value: formatRupiah(exportSpend) },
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
              title="Muat ulang data barang masuk"
              aria-label="Muat ulang data barang masuk"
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
              <span>Input Barang Masuk</span>
            </motion.button>
          </div>
        </motion.header>

        {/* Banner Error / Partial Warning */}
        <AnimatePresence>
          {error && (
            <motion.div
              key="stock-in-error"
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
              key="stock-in-partial"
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
            aria-label="Ringkasan kulakan barang masuk"
            className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4"
          >
            <KpiCard
              index={0}
              label="Total Modal"
              value={formatRupiah(stats.totalSpend)}
              sublabel={stats.topSup ? `Terbesar: ${stats.topSup}` : 'Sesuai filter aktif'}
              icon={Banknote}
              tone="accent"
              onClick={() => {
                setViewMode('invoices');
                setInvoiceSort((prev) => (prev === 'total_desc' ? 'date_desc' : 'total_desc'));
                setPage(1);
              }}
            />
            <KpiCard
              index={1}
              label="Jumlah Nota"
              value={String(stats.invoiceCount)}
              sublabel={`${stats.totalSkus} baris SKU`}
              icon={FileText}
              tone="neutral"
              onClick={() => {
                setViewMode('invoices');
                setPage(1);
              }}
            />
            <KpiCard
              index={2}
              label="Total Unit Masuk"
              value={`+${stats.totalUnits}`}
              sublabel="Klik untuk audit item"
              icon={PackagePlus}
              tone="success"
              onClick={() => {
                setViewMode('items');
                setPage(1);
              }}
            />
            <KpiCard
              index={3}
              label="Rata-rata / Nota"
              value={formatRupiah(Math.round(stats.avgPerInvoice))}
              sublabel={datePreset === 'all' ? 'Seluruh riwayat' : 'Periode terpilih'}
              icon={Layers}
              tone="info"
            />
          </section>
        )}

        {/* Toolbar Filter Ringkas */}
        <section
          aria-label="Filter dan pencarian barang masuk"
          className="space-y-2.5 rounded-2xl border border-black/[0.06] bg-white p-3 dark:border-white/[0.08] dark:bg-[#141B22]"
        >
          <div className="flex flex-col gap-2 xl:flex-row xl:items-center">
            {/* View Mode Toggle */}
            <div className="inline-flex w-fit shrink-0 items-center gap-0.5 rounded-full border border-black/[0.06] bg-[#F7F8FA] p-0.5 dark:border-white/[0.08] dark:bg-[#0F1419]">
              {[
                { value: 'invoices' as const, label: 'Per Nota', icon: FileText },
                { value: 'items' as const, label: 'Rincian Item', icon: ClipboardList },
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
                        layoutId="stock-in-view-pill"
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
                Cari nomor nota, supplier, produk, atau catatan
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
                placeholder="Cari no. nota, supplier, produk, atau catatan… (/)"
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

            {/* Supplier & Sort */}
            <div className="flex flex-wrap items-center gap-2">
              <label htmlFor={supFilterId} className="sr-only">
                Filter supplier
              </label>
              <select
                id={supFilterId}
                value={supplierFilter}
                onChange={(e) => {
                  setSupplierFilter(e.target.value);
                  setPage(1);
                }}
                className="h-9 max-w-[190px] cursor-pointer rounded-full border border-black/[0.06] bg-[#F7F8FA] px-3 text-xs font-medium text-[#141A21] outline-none [color-scheme:light] focus:border-[#F5C242] dark:border-white/[0.08] dark:bg-[#171F28] dark:text-white dark:[color-scheme:dark]"
              >
                <option value="ALL">Semua Supplier</option>
                <option value="NONE">Belanja Tunai / Umum</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>

              <div className="relative">
                <label htmlFor={sortSelectId} className="sr-only">
                  Urutkan daftar
                </label>
                <ArrowUpDown className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
                <select
                  id={sortSelectId}
                  value={viewMode === 'invoices' ? invoiceSort : itemSort}
                  onChange={(e) => {
                    if (viewMode === 'invoices') setInvoiceSort(e.target.value as InvoiceSort);
                    else setItemSort(e.target.value as ItemSort);
                    setPage(1);
                  }}
                  className="h-9 cursor-pointer rounded-full border border-black/[0.06] bg-[#F7F8FA] pl-8 pr-3 text-xs font-medium text-[#141A21] outline-none [color-scheme:light] focus:border-[#F5C242] dark:border-white/[0.08] dark:bg-[#171F28] dark:text-white dark:[color-scheme:dark]"
                >
                  {(viewMode === 'invoices' ? INVOICE_SORT_OPTIONS : ITEM_SORT_OPTIONS).map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </div>

              <AnimatePresence>
                {hasActiveFilter && (
                  <motion.button
                    key="reset-stock-in-filter"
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
                          layoutId="stock-in-preset-pill"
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
          {viewMode === 'invoices' && activeSelectedIds.length > 0 && (
            <motion.div
              key="stock-in-bulk-bar"
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.16, ease: EASE_OUT }}
              className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#F5C242]/45 bg-[#F5C242]/[0.09] px-3.5 py-2 dark:border-[#F5C242]/35 dark:bg-[#F5C242]/[0.1]"
            >
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-mono font-bold tabular-nums text-[#141A21] dark:text-white">
                  {activeSelectedIds.length} nota dipilih
                </span>
                {!allFilteredSelected && filteredRecords.length > paginatedRecords.length && (
                  <button
                    type="button"
                    onClick={() => setSelectedIds(filteredRecords.map((r) => r.id))}
                    className="cursor-pointer text-[11px] font-semibold text-[#8F6907] underline hover:no-underline dark:text-[#F5C242]"
                  >
                    Pilih semua {filteredRecords.length} nota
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

        {/* Panel Data Rapat dengan Independent Scroll */}
        <section
          aria-label={viewMode === 'invoices' ? 'Tabel nota barang masuk' : 'Tabel rincian item masuk'}
          className="overflow-hidden rounded-3xl border border-black/[0.06] bg-white dark:border-white/[0.08] dark:bg-[#141B22]"
        >
          {/* Sub-header Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-black/[0.06] px-4 py-2.5 dark:border-white/[0.08]">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {records === null && error ? (
                <span>Gagal memuat data</span>
              ) : activeTotalCount > 0 ? (
                <>
                  <span className="font-mono font-semibold tabular-nums text-[#141A21] dark:text-white">
                    {rangeStart}–{rangeEnd}
                  </span>{' '}
                  dari{' '}
                  <span className="font-mono font-semibold tabular-nums text-[#141A21] dark:text-white">
                    {activeTotalCount}
                  </span>{' '}
                  {viewMode === 'invoices' ? 'nota' : 'baris item'}
                </>
              ) : (
                <span>0 data ditampilkan</span>
              )}
            </p>
            <p className="hidden text-[11px] text-slate-400 lg:block dark:text-slate-500">
              Scroll mandiri di dalam tabel · Tekan <kbd className="font-mono font-semibold">N</kbd>{' '}
              untuk input baru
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
                  Data barang masuk belum dapat dimuat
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
            ) : activeTotalCount === 0 ? (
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
                    ? 'Belum ada catatan barang masuk'
                    : 'Tidak ada nota yang sesuai filter'}
                </p>
                <p className="mt-1 max-w-sm text-xs text-slate-500 dark:text-slate-400">
                  {recordList.length === 0
                    ? 'Mulai catat pembelian dari supplier agar stok produk & BBM otomatis terkelola.'
                    : 'Coba ubah rentang tanggal, pilihan supplier, atau kata kunci pencarian.'}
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
                    <span>Input Barang Masuk</span>
                  </button>
                </div>
              </motion.div>
            ) : viewMode === 'invoices' ? (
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
                            aria-label="Pilih semua nota di halaman ini"
                            className="size-3.5 cursor-pointer align-middle accent-[#F5C242]"
                          />
                        </th>
                        <th className="w-8 px-1 py-2.5" aria-label="Perluas item" />
                        <th
                          aria-sort={
                            invoiceSort === 'invoice_asc' ? 'ascending' : 'none'
                          }
                          className="w-40 px-3 py-2.5"
                        >
                          <button
                            type="button"
                            onClick={() => handleToggleInvoiceSort('invoice')}
                            className="inline-flex cursor-pointer items-center gap-1 uppercase hover:text-[#141A21] dark:hover:text-white"
                          >
                            <span>No. Nota</span>
                            <SortIcon active={invoiceSort === 'invoice_asc'} direction="asc" />
                          </button>
                        </th>
                        <th
                          aria-sort={
                            invoiceSort === 'date_asc'
                              ? 'ascending'
                              : invoiceSort === 'date_desc'
                                ? 'descending'
                                : 'none'
                          }
                          className="w-32 px-3 py-2.5"
                        >
                          <button
                            type="button"
                            onClick={() => handleToggleInvoiceSort('date')}
                            className="inline-flex cursor-pointer items-center gap-1 uppercase hover:text-[#141A21] dark:hover:text-white"
                          >
                            <span>Tanggal</span>
                            <SortIcon
                              active={invoiceSort === 'date_asc' || invoiceSort === 'date_desc'}
                              direction={invoiceSort === 'date_asc' ? 'asc' : 'desc'}
                            />
                          </button>
                        </th>
                        <th className="min-w-[200px] px-3 py-2.5">Supplier &amp; Ringkasan</th>
                        <th className="hidden w-28 px-3 py-2.5 text-right lg:table-cell">
                          Volume
                        </th>
                        <th
                          aria-sort={
                            invoiceSort === 'total_asc'
                              ? 'ascending'
                              : invoiceSort === 'total_desc'
                                ? 'descending'
                                : 'none'
                          }
                          className="w-36 px-3 py-2.5 text-right"
                        >
                          <button
                            type="button"
                            onClick={() => handleToggleInvoiceSort('total')}
                            className="inline-flex cursor-pointer items-center gap-1 uppercase hover:text-[#141A21] dark:hover:text-white"
                          >
                            <span>Total Modal</span>
                            <SortIcon
                              active={invoiceSort === 'total_asc' || invoiceSort === 'total_desc'}
                              direction={invoiceSort === 'total_asc' ? 'asc' : 'desc'}
                            />
                          </button>
                        </th>
                        <th className="w-36 py-2.5 pl-2 pr-4 text-right">Aksi</th>
                      </tr>
                    </thead>

                    <tbody className="divide-y divide-black/[0.06] dark:divide-white/[0.08]">
                      {paginatedRecords.map((rec) => {
                        const items = getRecordItems(rec);
                        const unitTotal = getRecordUnitTotal(rec);
                        const supName = getSupplierName(rec);
                        const expanded = expandedIds.includes(rec.id);
                        const selected = selectedSet.has(rec.id);
                        const isBusy = bulkBusy || busyId === rec.id;
                        const firstPreview = items
                          .slice(0, 2)
                          .map((it) => it.product_name || productById.get(it.product_id)?.name || 'Item')
                          .join(', ');
                        const extraItems = Math.max(0, items.length - 2);

                        return (
                          <Fragment key={rec.id}>
                            <tr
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
                                  aria-label={`Pilih nota ${rec.invoice_number}`}
                                  className="size-3.5 cursor-pointer align-middle accent-[#F5C242]"
                                />
                              </td>
                              <td
                                onClick={(e) => e.stopPropagation()}
                                className={`w-8 px-1 align-middle ${padY}`}
                              >
                                <button
                                  type="button"
                                  onClick={() => handleToggleExpand(rec.id)}
                                  aria-expanded={expanded}
                                  aria-label={expanded ? 'Ciutkan rincian item' : 'Perluas rincian item'}
                                  className="grid size-6 cursor-pointer place-items-center rounded-md text-slate-400 hover:bg-black/[0.06] hover:text-[#141A21] dark:text-slate-500 dark:hover:bg-white/[0.08] dark:hover:text-white"
                                >
                                  <ChevronDown
                                    className={`size-3.5 transition-transform duration-150 ${
                                      expanded ? 'rotate-180' : ''
                                    }`}
                                  />
                                </button>
                              </td>
                              <td className={`whitespace-nowrap px-3 align-middle ${padY}`}>
                                <span className="inline-flex rounded-md bg-[#F5C242]/15 px-2 py-0.5 font-mono text-[11px] font-bold tabular-nums text-[#8F6907] dark:text-[#F5C242]">
                                  {rec.invoice_number}
                                </span>
                              </td>
                              <td className={`whitespace-nowrap px-3 align-middle ${padY}`}>
                                <p className="font-mono text-[11px] font-medium tabular-nums text-[#141A21] dark:text-slate-200">
                                  {formatDateIndo(rec.purchase_date)}
                                </p>
                                {formatRelativeDateHint(rec.purchase_date) && (
                                  <p className="text-[10px] text-slate-400 dark:text-slate-500">
                                    {formatRelativeDateHint(rec.purchase_date)}
                                  </p>
                                )}
                              </td>
                              <td className={`max-w-[280px] px-3 align-middle ${padY}`}>
                                <p className="truncate font-display text-xs font-bold tracking-tight text-[#141A21] transition-colors group-hover:text-[#B8890D] dark:text-white dark:group-hover:text-[#F5C242]">
                                  {supName}
                                </p>
                                <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                                  {firstPreview || 'Tanpa item'}
                                  {extraItems > 0 ? ` +${extraItems} lainnya` : ''}
                                </p>
                              </td>
                              <td className={`hidden whitespace-nowrap px-3 text-right align-middle lg:table-cell ${padY}`}>
                                <p className="font-mono text-xs font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                                  +{unitTotal}
                                </p>
                                <p className="font-mono text-[10px] tabular-nums text-slate-400 dark:text-slate-500">
                                  {items.length} SKU
                                </p>
                              </td>
                              <td className={`whitespace-nowrap px-3 text-right align-middle ${padY}`}>
                                <p className="font-mono text-xs font-bold tabular-nums text-[#B8890D] dark:text-[#F5C242]">
                                  {formatRupiah(toSafeNumber(rec.total_amount))}
                                </p>
                                <p className="font-mono text-[10px] tabular-nums text-slate-400 lg:hidden dark:text-slate-500">
                                  {items.length} SKU · +{unitTotal}
                                </p>
                              </td>
                              <td
                                onClick={(e) => e.stopPropagation()}
                                className={`whitespace-nowrap pl-2 pr-4 text-right align-middle ${padY}`}
                              >
                                <div className="inline-flex items-center justify-end gap-0.5">
                                  <button
                                    type="button"
                                    onClick={() => setDetailId(rec.id)}
                                    title="Lihat detail nota"
                                    aria-label={`Detail ${rec.invoice_number}`}
                                    className="grid size-7 cursor-pointer place-items-center rounded-lg text-slate-500 hover:bg-black/[0.06] hover:text-[#141A21] dark:text-slate-400 dark:hover:bg-white/[0.08] dark:hover:text-white"
                                  >
                                    <Eye className="size-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => handleOpenDuplicate(rec)}
                                    title="Duplikat nota untuk kulakan ulang"
                                    aria-label={`Duplikat ${rec.invoice_number}`}
                                    className="grid size-7 cursor-pointer place-items-center rounded-lg text-slate-500 hover:bg-black/[0.06] hover:text-[#B8890D] disabled:opacity-45 dark:text-slate-400 dark:hover:bg-white/[0.08] dark:hover:text-[#F5C242]"
                                  >
                                    <Files className="size-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => handleOpenEdit(rec)}
                                    title="Edit nota"
                                    aria-label={`Edit ${rec.invoice_number}`}
                                    className="grid size-7 cursor-pointer place-items-center rounded-lg text-slate-500 hover:bg-black/[0.06] hover:text-[#141A21] disabled:opacity-45 dark:text-slate-400 dark:hover:bg-white/[0.08] dark:hover:text-white"
                                  >
                                    <Pencil className="size-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => setDeleteTarget({ mode: 'single', record: rec })}
                                    title="Hapus nota"
                                    aria-label={`Hapus ${rec.invoice_number}`}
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

                            {/* Inline Expand Preview */}
                            {expanded && (
                              <tr className="bg-[#F7F8FA]/80 dark:bg-[#0F1419]/65">
                                <td colSpan={8} className="px-4 py-2.5 pl-14">
                                  <div className="flex flex-wrap gap-1.5">
                                    {items.map((it, i) => {
                                      const pName =
                                        it.product_name ||
                                        productById.get(it.product_id)?.name ||
                                        'Produk';
                                      const unit =
                                        it.unit || productById.get(it.product_id)?.unit || 'pcs';
                                      return (
                                        <span
                                          key={it.id ?? `${rec.id}-exp-${i}`}
                                          className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.06] bg-white px-2.5 py-1 text-[11px] dark:border-white/[0.08] dark:bg-[#141B22]"
                                        >
                                          <strong className="font-semibold text-[#141A21] dark:text-slate-100">
                                            {pName}
                                          </strong>
                                          <span className="font-mono font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                                            +{toSafeNumber(it.quantity)} {unit}
                                          </span>
                                          <span className="font-mono tabular-nums text-slate-400 dark:text-slate-500">
                                            @ {formatRupiah(toSafeNumber(it.buy_price))}
                                          </span>
                                        </span>
                                      );
                                    })}
                                  </div>
                                  {rec.notes?.trim() && (
                                    <p className="mt-1.5 text-[11px] italic text-slate-500 dark:text-slate-400">
                                      Catatan: {rec.notes}
                                    </p>
                                  )}
                                </td>
                              </tr>
                            )}
                          </Fragment>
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
                    <span className="font-mono tabular-nums">{paginatedRecords.length} nota</span>
                  </div>

                  {paginatedRecords.map((rec) => {
                    const items = getRecordItems(rec);
                    const unitTotal = getRecordUnitTotal(rec);
                    const selected = selectedSet.has(rec.id);
                    const isBusy = bulkBusy || busyId === rec.id;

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
                              aria-label={`Pilih nota ${rec.invoice_number}`}
                              className="size-3.5 cursor-pointer accent-[#F5C242]"
                            />
                          </div>
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="rounded bg-[#F5C242]/15 px-1.5 py-0.5 font-mono text-[10.5px] font-bold tabular-nums text-[#8F6907] dark:text-[#F5C242]">
                                {rec.invoice_number}
                              </span>
                              <span className="font-mono text-[10.5px] tabular-nums text-slate-500 dark:text-slate-400">
                                {formatDateIndo(rec.purchase_date)}
                              </span>
                            </div>
                            <p className="truncate font-display text-xs font-bold tracking-tight text-[#141A21] dark:text-white">
                              {getSupplierName(rec)}
                            </p>
                            <div
                              onClick={(e) => e.stopPropagation()}
                              className="flex items-center justify-between gap-2 pt-0.5"
                            >
                              <div>
                                <span className="font-mono text-xs font-bold tabular-nums text-[#B8890D] dark:text-[#F5C242]">
                                  {formatRupiah(toSafeNumber(rec.total_amount))}
                                </span>
                                <span className="ml-1.5 font-mono text-[10px] tabular-nums text-emerald-600 dark:text-emerald-400">
                                  +{unitTotal} ({items.length} SKU)
                                </span>
                              </div>
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleOpenEdit(rec)}
                                  aria-label={`Edit ${rec.invoice_number}`}
                                  className="grid size-7 place-items-center rounded-lg border border-black/[0.06] bg-white text-slate-600 disabled:opacity-45 dark:border-white/[0.08] dark:bg-[#1E2732] dark:text-slate-300"
                                >
                                  <Pencil className="size-3" />
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => setDeleteTarget({ mode: 'single', record: rec })}
                                  aria-label={`Hapus ${rec.invoice_number}`}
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
              /* MODE 2: RINCIAN ITEM FLAT (Audit Harga & Qty) */
              <motion.div
                key={contentViewKey}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.16, ease: EASE_OUT }}
                className="max-h-[58dvh] overflow-auto overscroll-contain xl:max-h-[62dvh]"
              >
                <table className="w-full min-w-[680px] border-collapse text-left">
                  <thead className="sticky top-0 z-10 bg-[#F7F8FA] shadow-[inset_0_-1px_0_rgba(0,0,0,0.06)] dark:bg-[#171F28] dark:shadow-[inset_0_-1px_0_rgba(255,255,255,0.08)]">
                    <tr className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400">
                      <th className="w-28 py-2.5 pl-4 pr-3">
                        <button
                          type="button"
                          onClick={() => handleToggleItemSort('date')}
                          className="inline-flex cursor-pointer items-center gap-1 uppercase hover:text-[#141A21] dark:hover:text-white"
                        >
                          <span>Tanggal</span>
                          <SortIcon
                            active={itemSort === 'date_asc' || itemSort === 'date_desc'}
                            direction={itemSort === 'date_asc' ? 'asc' : 'desc'}
                          />
                        </button>
                      </th>
                      <th className="min-w-[180px] px-3 py-2.5">
                        <button
                          type="button"
                          onClick={() => handleToggleItemSort('product')}
                          className="inline-flex cursor-pointer items-center gap-1 uppercase hover:text-[#141A21] dark:hover:text-white"
                        >
                          <span>Produk</span>
                          <SortIcon active={itemSort === 'product_asc'} direction="asc" />
                        </button>
                      </th>
                      <th className="min-w-[160px] px-3 py-2.5">Supplier &amp; Nota</th>
                      <th className="w-24 px-3 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => handleToggleItemSort('qty')}
                          className="inline-flex cursor-pointer items-center gap-1 uppercase hover:text-[#141A21] dark:hover:text-white"
                        >
                          <span>Qty</span>
                          <SortIcon active={itemSort === 'qty_desc'} direction="desc" />
                        </button>
                      </th>
                      <th className="w-28 px-3 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => handleToggleItemSort('price')}
                          className="inline-flex cursor-pointer items-center gap-1 uppercase hover:text-[#141A21] dark:hover:text-white"
                        >
                          <span>Harga Beli</span>
                          <SortIcon active={itemSort === 'price_desc'} direction="desc" />
                        </button>
                      </th>
                      <th className="w-32 py-2.5 pl-3 pr-4 text-right">
                        <button
                          type="button"
                          onClick={() => handleToggleItemSort('subtotal')}
                          className="inline-flex cursor-pointer items-center gap-1 uppercase hover:text-[#141A21] dark:hover:text-white"
                        >
                          <span>Subtotal</span>
                          <SortIcon active={itemSort === 'subtotal_desc'} direction="desc" />
                        </button>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/[0.06] dark:divide-white/[0.08]">
                    {paginatedItems.map((row) => (
                      <tr
                        key={row.key}
                        onClick={() => setDetailId(row.record.id)}
                        className="cursor-pointer transition-colors hover:bg-[#F7F8FA]/90 dark:hover:bg-[#171F28]/90"
                      >
                        <td className={`whitespace-nowrap pl-4 pr-3 font-mono text-[11px] tabular-nums text-slate-600 dark:text-slate-300 ${padY}`}>
                          {formatDateIndo(row.record.purchase_date)}
                        </td>
                        <td className={`max-w-[240px] truncate px-3 font-display text-xs font-bold tracking-tight text-[#141A21] dark:text-white ${padY}`}>
                          {row.productName}
                        </td>
                        <td className={`max-w-[220px] px-3 ${padY}`}>
                          <p className="truncate text-[11px] font-medium text-[#141A21] dark:text-slate-200">
                            {row.supplierName}
                          </p>
                          <p className="font-mono text-[10px] tabular-nums text-[#8F6907] dark:text-[#F5C242]">
                            {row.record.invoice_number}
                          </p>
                        </td>
                        <td className={`whitespace-nowrap px-3 text-right font-mono text-xs font-bold tabular-nums text-emerald-600 dark:text-emerald-400 ${padY}`}>
                          +{row.quantity} {row.unit}
                        </td>
                        <td className={`whitespace-nowrap px-3 text-right font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300 ${padY}`}>
                          {formatRupiah(row.buyPrice)}
                        </td>
                        <td className={`whitespace-nowrap pl-3 pr-4 text-right font-mono text-xs font-bold tabular-nums text-[#B8890D] dark:text-[#F5C242] ${padY}`}>
                          {formatRupiah(row.subtotal)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Pagination Footer Sticky-like */}
          {activeTotalCount > PAGE_SIZE_OPTIONS[0] && (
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
            <StockInDetailDrawer
              record={detailRecord}
              supplierName={getSupplierName(detailRecord)}
              supplierPhone={getSupplierPhone(detailRecord)}
              productById={productById}
              currentIndex={detailIndex}
              totalCount={filteredRecords.length}
              busy={bulkBusy || busyId === detailRecord.id}
              copiedKey={copiedKey}
              keyboardEnabled={!formState.open && !deleteTarget}
              onClose={() => setDetailId(null)}
              onPrev={handlePrevDetail}
              onNext={handleNextDetail}
              onCopyText={(k, t, l) => void handleCopyText(k, t, l)}
              onEdit={handleOpenEdit}
              onDuplicate={handleOpenDuplicate}
              onRequestDelete={(rec) => setDeleteTarget({ mode: 'single', record: rec })}
            />
          )}
        </AnimatePresence>

        {/* Modal Form 2-Kolom Barang Masuk */}
        <AnimatePresence>
          {formState.open && (
            <StockInFormModal
              key={`${formState.mode}-${formState.source?.id ?? 'new'}`}
              formState={formState}
              records={recordList}
              products={products}
              suppliers={suppliers}
              lastBuyPriceMap={lastBuyPriceMap}
              productById={productById}
              onClose={() => setFormState({ open: false, mode: 'create', source: null })}
              onSaved={(msg) => void handleFormSaved(msg)}
            />
          )}
        </AnimatePresence>

        {/* Modal Konfirmasi Hapus + Dampak Stok */}
        <AnimatePresence>
          {deleteTarget && (
            <DeleteStockInModal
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