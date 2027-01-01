'use client';

import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import {
  AlertCircle,
  AlertTriangle,
  BarChart3,
  Check,
  CheckCheck,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Copy,
  Eye,
  Filter,
  FolderOpen,
  History,
  Keyboard,
  Layers,
  List,
  Loader2,
  Minus,
  PackageX,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { PageHeader } from './PageHeader';
import { ExportReportModal } from './ExportReportModal';
import { useToast } from '@/components/providers/ToastProvider';
import { apiFetch, errorMessage } from '@/lib/api';
import { LOW_STOCK_THRESHOLD } from '@/lib/constants';
import type { Product } from '@/lib/types';

/* -------------------------------------------------------------------------- */
/*                               Types & Const                                */
/* -------------------------------------------------------------------------- */

interface OpnameItem {
  id?: string;
  product_id: string;
  product_name: string;
  category: string;
  unit: string;
  system_stock: number;
  physical_stock: number;
  difference: number;
  reason: string | null;
}

interface OpnameRecord {
  id: string;
  opname_code: string;
  opname_date: string;
  total_checked: number;
  total_diff_items: number;
  notes: string | null;
  stock_opname_items: OpnameItem[];
}

interface SheetEntry {
  physical: string;
  reason: string;
  checked: boolean;
}

type SheetMap = Record<string, SheetEntry>;
type SnapshotStockMap = Record<string, number>;
type CollapsedCatMap = Record<string, boolean>;
type InputRefDict = Record<string, HTMLInputElement | null>;

interface CategoryMeta {
  name: string;
  total: number;
  checked: number;
  diff: number;
  low: number;
  issue: number;
}

interface DraftData {
  version: 1;
  savedAt: string;
  opnameCode: string;
  opnameDate: string;
  opnameNotes: string;
  sheet: SheetMap;
  snapshotStocks: SnapshotStockMap;
}

interface ParsedPhysical {
  empty: boolean;
  valid: boolean;
  isNegative: boolean;
  isFloat: boolean;
  value: number | null;
}

interface WorksheetRowData {
  product: Product;
  rawPhysical: string;
  parsed: ParsedPhysical;
  diff: number | null;
  reason: string;
  checked: boolean;
  isOut: boolean;
  isLow: boolean;
  isModified: boolean;
  needsReason: boolean;
  stockDrifted: boolean;
  snapshotStock: number | null;
}

type WsStatusFilter =
  | 'ALL'
  | 'UNVERIFIED'
  | 'VERIFIED'
  | 'LOW'
  | 'OUT'
  | 'DIFF'
  | 'DEFICIT'
  | 'SURPLUS'
  | 'MISSING'
  | 'EMPTY';

interface StatusTabItem {
  id: WsStatusFilter;
  label: string;
  count: number;
}

type WsSortKey =
  | 'CATEGORY_ASC'
  | 'NAME_ASC'
  | 'NAME_DESC'
  | 'STOCK_ASC'
  | 'STOCK_DESC'
  | 'DIFF_ABS_DESC'
  | 'UNVERIFIED_FIRST';

type WsViewMode = 'TABLE' | 'GROUPED';
type HistoryStatusFilter = 'ALL' | 'MATCHED' | 'DIFF';
type HistorySortKey = 'DATE_DESC' | 'DATE_ASC' | 'DIFF_DESC' | 'ACCURACY_ASC';
type DetailFilter = 'ALL' | 'DIFF' | 'DEFICIT' | 'SURPLUS' | 'MATCHED';

const DRAFT_STORAGE_KEY = 'reefite_stock_opname_draft_v1';
const EASE_SMOOTH: [number, number, number, number] = [0.22, 1, 0.36, 1];
const PILL_SPRING = { type: 'spring' as const, stiffness: 460, damping: 36 };
const REASON_PRESETS = [
  'Rusak',
  'Kadaluarsa',
  'Salah Input',
  'Hilang',
  'Bonus Supplier',
  'Pakai Toko',
] as const;

const MONTH_NAMES_ID = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
] as const;

const INPUT_BASE_CLS =
  'w-full rounded-xl border border-black/[0.08] bg-white px-3.5 py-2 text-sm text-[#141A21] placeholder:text-slate-400 outline-none transition focus:border-[#F5C242] focus:ring-2 focus:ring-[#F5C242]/25 dark:border-white/[0.1] dark:bg-[#171F28] dark:text-white dark:placeholder:text-slate-500';

/* -------------------------------------------------------------------------- */
/*                               Pure Helpers                                 */
/* -------------------------------------------------------------------------- */

function getInputElement(dict: InputRefDict, id: string): HTMLInputElement | null {
  if (!Object.prototype.hasOwnProperty.call(dict, id)) return null;
  return dict[id] ?? null;
}

function getLocalTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function generateOpnameCode(dateIso: string): string {
  const cleanDate = dateIso.slice(0, 10).replace(/-/g, '').slice(2, 8) || '000000';
  const suffix = String(Math.floor(100 + Math.random() * 900));
  return `OPN-${cleanDate}-${suffix}`;
}

function formatDateIndo(dateStr: string): string {
  const dateOnly = dateStr.slice(0, 10);
  const parts = dateOnly.split('-');
  if (parts.length !== 3) return dateStr;
  const year = parts[0] ?? '';
  const monthIdx = Number(parts[1]) - 1;
  const day = parts[2] ?? '';
  const monthName = MONTH_NAMES_ID[monthIdx];
  if (!monthName) return dateStr;
  return `${day} ${monthName} ${year}`;
}

function getMonthKey(dateStr: string): string {
  const dateOnly = dateStr.slice(0, 10);
  return dateOnly.length >= 7 ? dateOnly.slice(0, 7) : '';
}

function formatMonthIndo(monthKey: string): string {
  const parts = monthKey.split('-');
  const year = parts[0] ?? '';
  const idx = Number(parts[1]) - 1;
  const name = MONTH_NAMES_ID[idx];
  if (!year || !name) return monthKey;
  return `${name} ${year}`;
}

function formatSavedTime(iso: string): string {
  try {
    const dt = new Date(iso);
    if (Number.isNaN(dt.getTime())) return '';
    const hh = String(dt.getHours()).padStart(2, '0');
    const mm = String(dt.getMinutes()).padStart(2, '0');
    return `${hh}:${mm}`;
  } catch {
    return '';
  }
}

function parsePhysicalInput(raw: string): ParsedPhysical {
  const trimmed = raw.trim();
  if (trimmed === '') {
    return { empty: true, valid: false, isNegative: false, isFloat: false, value: null };
  }
  const num = Number(trimmed);
  if (!Number.isFinite(num)) {
    return { empty: false, valid: false, isNegative: false, isFloat: false, value: null };
  }
  if (num < 0) {
    return { empty: false, valid: false, isNegative: true, isFloat: false, value: num };
  }
  if (!Number.isInteger(num)) {
    return { empty: false, valid: false, isNegative: false, isFloat: true, value: num };
  }
  return { empty: false, valid: true, isNegative: false, isFloat: false, value: num };
}

function computeAccuracy(totalChecked: number, totalDiffItems: number): number {
  if (totalChecked <= 0) return 100;
  const matched = Math.max(0, totalChecked - totalDiffItems);
  return Math.round((matched / totalChecked) * 1000) / 10;
}

function computeRecordUnitStats(rec: OpnameRecord) {
  const items = rec.stock_opname_items ?? [];
  let deficitItems = 0;
  let surplusItems = 0;
  let deficitUnits = 0;
  let surplusUnits = 0;
  for (const it of items) {
    if (it.difference < 0) {
      deficitItems++;
      deficitUnits += Math.abs(it.difference);
    } else if (it.difference > 0) {
      surplusItems++;
      surplusUnits += it.difference;
    }
  }
  const netUnits = surplusUnits - deficitUnits;
  return { deficitItems, surplusItems, deficitUnits, surplusUnits, netUnits };
}

function buildClipboardReport(rec: OpnameRecord): string {
  const items = rec.stock_opname_items ?? [];
  const accuracy = computeAccuracy(rec.total_checked, rec.total_diff_items);
  const { deficitUnits, surplusUnits, netUnits } = computeRecordUnitStats(rec);
  const diffItems = items.filter((it) => it.difference !== 0);
  const lines = [
    `*Berita Acara Stok Opname — ${rec.opname_code}*`,
    `Tanggal: ${formatDateIndo(rec.opname_date)}`,
    `Total Diperiksa: ${rec.total_checked} produk`,
    `Akurasi: ${accuracy.toFixed(1)}% (${rec.total_checked - rec.total_diff_items} sesuai, ${rec.total_diff_items} selisih)`,
    `Delta Unit: -${deficitUnits} kurang / +${surplusUnits} lebih (Net: ${netUnits > 0 ? `+${netUnits}` : netUnits})`,
  ];
  if (rec.notes?.trim()) {
    lines.push(`Catatan: ${rec.notes.trim()}`);
  }
  if (diffItems.length > 0) {
    lines.push('', 'Daftar Item Berselisih:');
    for (const it of diffItems) {
      const sign = it.difference > 0 ? `+${it.difference}` : String(it.difference);
      lines.push(
        `• ${it.product_name}: ${it.system_stock} → ${it.physical_stock} ${it.unit} (${sign})${it.reason ? ` | ${it.reason}` : ''}`,
      );
    }
  } else {
    lines.push('', 'Semua produk sesuai 100% dengan stok sistem.');
  }
  return lines.join('\n');
}

function readStoredDraft(): DraftData | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(DRAFT_STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    const obj = parsed as Partial<DraftData>;
    if (
      obj.version !== 1 ||
      typeof obj.opnameCode !== 'string' ||
      typeof obj.opnameDate !== 'string' ||
      typeof obj.opnameNotes !== 'string' ||
      typeof obj.savedAt !== 'string' ||
      !obj.sheet ||
      typeof obj.sheet !== 'object'
    ) {
      return null;
    }
    const cleanSheet: SheetMap = {};
    for (const [id, val] of Object.entries(obj.sheet)) {
      if (val && typeof val === 'object') {
        const entry = val as Partial<SheetEntry>;
        cleanSheet[id] = {
          physical: typeof entry.physical === 'string' ? entry.physical : '',
          reason: typeof entry.reason === 'string' ? entry.reason : '',
          checked: Boolean(entry.checked),
        };
      }
    }
    const cleanSnap: SnapshotStockMap = {};
    if (obj.snapshotStocks && typeof obj.snapshotStocks === 'object') {
      for (const [id, val] of Object.entries(obj.snapshotStocks)) {
        if (typeof val === 'number' && Number.isFinite(val)) {
          cleanSnap[id] = val;
        }
      }
    }
    return {
      version: 1,
      savedAt: obj.savedAt,
      opnameCode: obj.opnameCode,
      opnameDate: obj.opnameDate,
      opnameNotes: obj.opnameNotes,
      sheet: cleanSheet,
      snapshotStocks: cleanSnap,
    };
  } catch {
    return null;
  }
}

function clearStoredDraft(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(DRAFT_STORAGE_KEY);
  } catch {
    // Abaikan error penyimpanan browser
  }
}

function safeCategory(cat: string | null | undefined): string {
  const trimmed = cat?.trim();
  return trimmed && trimmed.length > 0 ? trimmed : 'Lainnya';
}

function preventFormSubmitOnEnter(e: KeyboardEvent<HTMLInputElement>): void {
  if (e.key === 'Enter') {
    e.preventDefault();
  }
}

/* -------------------------------------------------------------------------- */
/*                             Sub-Components                                 */
/* -------------------------------------------------------------------------- */

function SectionEyebrow({ label }: { label: string }) {
  return (
    <div className="inline-flex items-center gap-2">
      <span className="size-1.5 rounded-full bg-[#F5C242]" />
      <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
        {label}
      </span>
    </div>
  );
}

interface WorksheetRowProps {
  row: WorksheetRowData;
  onPhysicalChange: (productId: string, value: string, systemStock: number) => void;
  onStep: (productId: string, delta: number, systemStock: number) => void;
  onReasonChange: (productId: string, value: string, systemStock: number) => void;
  onToggleChecked: (productId: string, systemStock: number) => void;
  onResetRow: (productId: string, systemStock: number) => void;
  onKeyNav: (productId: string, e: KeyboardEvent<HTMLInputElement>) => void;
  onInputRef: (productId: string, el: HTMLInputElement | null) => void;
}

const WorksheetRow = memo(function WorksheetRow({
  row,
  onPhysicalChange,
  onStep,
  onReasonChange,
  onToggleChecked,
  onResetRow,
  onKeyNav,
  onInputRef,
}: WorksheetRowProps) {
  const {
    product: p,
    rawPhysical,
    parsed,
    diff,
    reason,
    checked,
    isOut,
    isLow,
    isModified,
    needsReason,
    stockDrifted,
    snapshotStock,
  } = row;

  const rowBg = !parsed.valid
    ? 'bg-rose-500/[0.04] dark:bg-rose-500/[0.08]'
    : needsReason
      ? 'bg-amber-500/[0.05] dark:bg-amber-500/[0.08]'
      : diff !== null && diff !== 0
        ? 'bg-[#F5C242]/[0.05] dark:bg-[#F5C242]/[0.06]'
        : checked
          ? 'bg-emerald-500/[0.03] dark:bg-emerald-500/[0.05]'
          : 'hover:bg-black/[0.015] dark:hover:bg-white/[0.025]';

  return (
    <tr className={`align-top transition-colors ${rowBg}`}>
      {/* Toggle Verifikasi */}
      <td className="px-3 py-3 text-center sm:pl-5">
        <button
          type="button"
          onClick={() => onToggleChecked(p.id, p.stock)}
          aria-label={checked ? `Batalkan cek ${p.name}` : `Tandai ${p.name} sudah dicek`}
          aria-pressed={checked}
          className={`mx-auto mt-0.5 grid size-8 cursor-pointer place-items-center rounded-xl border transition active:scale-95 ${
            checked
              ? 'border-emerald-500 bg-emerald-500 text-white dark:border-emerald-400 dark:bg-emerald-500'
              : 'border-black/[0.12] bg-white text-transparent hover:border-[#F5C242] dark:border-white/[0.14] dark:bg-[#171F28]'
          }`}
        >
          <Check className="size-4 stroke-[2.75]" />
        </button>
      </td>

      {/* Produk & Kategori */}
      <td className="min-w-52 px-3 py-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <p className="font-display text-sm font-bold leading-snug tracking-tight text-[#141A21] dark:text-white">
            {p.name}
          </p>
          {stockDrifted && snapshotStock !== null && (
            <span
              title={`Stok sistem berubah sejak draf dibuat (${snapshotStock} → ${p.stock})`}
              className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300"
            >
              Stok berubah ({snapshotStock}→{p.stock})
            </span>
          )}
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span>{safeCategory(p.category)}</span>
          <span className="text-black/15 dark:text-white/15">•</span>
          <span className="font-mono tabular-nums">Satuan: {p.unit}</span>
        </div>
      </td>

      {/* Status Stok */}
      <td className="whitespace-nowrap px-3 py-3.5">
        {isOut ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/12 px-2.5 py-0.5 text-[11px] font-semibold text-rose-700 dark:bg-rose-500/20 dark:text-rose-300">
            <AlertCircle className="size-3" /> Habis
          </span>
        ) : isLow ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/12 px-2.5 py-0.5 text-[11px] font-semibold text-amber-700 dark:bg-amber-500/20 dark:text-amber-300">
            <AlertTriangle className="size-3" /> Menipis
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
            Aman
          </span>
        )}
      </td>

      {/* Stok Sistem */}
      <td className="whitespace-nowrap px-3 py-3.5 text-center font-mono text-sm font-semibold tabular-nums text-[#141A21] dark:text-slate-200">
        {p.stock}
        <span className="ml-1 text-[11px] font-normal text-slate-400 dark:text-slate-500">
          {p.unit}
        </span>
      </td>

      {/* Input Stok Fisik + Stepper */}
      <td className="px-3 py-2.5">
        <div className="mx-auto flex w-fit items-center gap-1">
          <button
            type="button"
            onClick={() => onStep(p.id, -1, p.stock)}
            aria-label={`Kurangi stok fisik ${p.name}`}
            className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-xl border border-black/[0.08] bg-white text-slate-600 transition hover:border-black/20 hover:text-[#141A21] active:scale-95 dark:border-white/[0.1] dark:bg-[#1E2732] dark:text-slate-300 dark:hover:border-white/25 dark:hover:text-white"
          >
            <Minus className="size-3.5" />
          </button>
          <input
            ref={(el) => onInputRef(p.id, el)}
            type="number"
            min={0}
            step={1}
            inputMode="numeric"
            aria-label={`Stok fisik ${p.name}`}
            value={rawPhysical}
            onChange={(e) => onPhysicalChange(p.id, e.target.value, p.stock)}
            onKeyDown={(e) => onKeyNav(p.id, e)}
            onWheel={(e) => e.currentTarget.blur()}
            className={`w-16 rounded-xl border bg-white py-1.5 text-center font-mono text-sm font-bold tabular-nums text-[#141A21] outline-none transition focus:ring-2 dark:bg-[#171F28] dark:text-white [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none ${
              !parsed.valid
                ? 'border-rose-500 ring-2 ring-rose-500/20 focus:border-rose-500 focus:ring-rose-500/30'
                : diff !== null && diff !== 0
                  ? 'border-[#F5C242] focus:border-[#F5C242] focus:ring-[#F5C242]/30'
                  : 'border-black/[0.09] focus:border-[#F5C242] focus:ring-[#F5C242]/25 dark:border-white/[0.12]'
            }`}
          />
          <button
            type="button"
            onClick={() => onStep(p.id, 1, p.stock)}
            aria-label={`Tambah stok fisik ${p.name}`}
            className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-xl border border-black/[0.08] bg-white text-slate-600 transition hover:border-black/20 hover:text-[#141A21] active:scale-95 dark:border-white/[0.1] dark:bg-[#1E2732] dark:text-slate-300 dark:hover:border-white/25 dark:hover:text-white"
          >
            <Plus className="size-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onResetRow(p.id, p.stock)}
            title="Samakan ke stok sistem"
            aria-label={`Samakan ${p.name} ke stok sistem`}
            disabled={!isModified && reason === ''}
            className={`grid size-7 shrink-0 place-items-center rounded-lg text-slate-400 transition dark:text-slate-500 ${
              isModified || reason !== ''
                ? 'cursor-pointer hover:bg-black/[0.05] hover:text-[#141A21] dark:hover:bg-white/[0.08] dark:hover:text-white'
                : 'cursor-default opacity-25'
            }`}
          >
            <RotateCcw className="size-3.5" />
          </button>
        </div>
        {!parsed.valid && (
          <p className="mt-1 text-center text-[10px] font-semibold text-rose-600 dark:text-rose-400">
            {parsed.empty
              ? 'Wajib diisi'
              : parsed.isNegative
                ? 'Tidak boleh minus'
                : parsed.isFloat
                  ? 'Harus angka bulat'
                  : 'Tidak valid'}
          </p>
        )}
      </td>

      {/* Selisih */}
      <td className="whitespace-nowrap px-3 py-3.5 text-center font-mono text-xs font-bold tabular-nums">
        {!parsed.valid || diff === null ? (
          <span className="rounded-full bg-rose-500/12 px-2 py-0.5 text-rose-600 dark:bg-rose-500/20 dark:text-rose-300">
            {parsed.empty ? 'Kosong' : 'Error'}
          </span>
        ) : diff === 0 ? (
          <span className="text-emerald-600 dark:text-emerald-400">0</span>
        ) : diff < 0 ? (
          <span className="inline-flex items-center rounded-full bg-rose-500/12 px-2.5 py-0.5 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300">
            {diff}
          </span>
        ) : (
          <span className="inline-flex items-center rounded-full bg-sky-500/12 px-2.5 py-0.5 text-sky-700 dark:bg-sky-500/20 dark:text-sky-300">
            +{diff}
          </span>
        )}
      </td>

      {/* Catatan / Alasan Selisih */}
      <td className="min-w-60 px-3 py-2.5 sm:pr-5">
        <input
          type="text"
          value={reason}
          aria-label={`Alasan atau catatan ${p.name}`}
          placeholder={
            diff !== null && diff !== 0 ? 'Wajib isi alasan selisih…' : 'Catatan opsional…'
          }
          onChange={(e) => onReasonChange(p.id, e.target.value, p.stock)}
          onKeyDown={preventFormSubmitOnEnter}
          className={`w-full rounded-xl border bg-white px-3 py-1.5 text-xs text-[#141A21] placeholder:text-slate-400 outline-none transition focus:ring-2 dark:bg-[#171F28] dark:text-white dark:placeholder:text-slate-500 ${
            needsReason
              ? 'border-rose-500 ring-1 ring-rose-500/25 focus:border-rose-500 focus:ring-rose-500/30'
              : 'border-black/[0.08] focus:border-[#F5C242] focus:ring-[#F5C242]/25 dark:border-white/[0.1]'
          }`}
        />
        {diff !== null && diff !== 0 && (
          <div className="mt-1.5 flex flex-wrap gap-1">
            {REASON_PRESETS.map((preset) => {
              const isSelected = reason.trim().toLowerCase() === preset.toLowerCase();
              return (
                <button
                  key={preset}
                  type="button"
                  onClick={() => onReasonChange(p.id, preset, p.stock)}
                  className={`cursor-pointer rounded-full px-2 py-0.5 text-[10px] font-semibold transition active:scale-95 ${
                    isSelected
                      ? 'bg-[#F5C242] text-[#141A21]'
                      : 'border border-black/[0.07] bg-black/[0.02] text-slate-600 hover:border-[#F5C242]/60 hover:text-[#141A21] dark:border-white/[0.08] dark:bg-white/[0.03] dark:text-slate-400 dark:hover:border-[#F5C242]/50 dark:hover:text-white'
                  }`}
                >
                  {preset}
                </button>
              );
            })}
          </div>
        )}
      </td>
    </tr>
  );
});

interface OpnameDetailModalProps {
  record: OpnameRecord | null;
  onClose: () => void;
  onCopy: (rec: OpnameRecord) => Promise<void>;
  copiedId: string | null;
}

function OpnameDetailModal({ record, onClose, onCopy, copiedId }: OpnameDetailModalProps) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<DetailFilter>('ALL');

  useEffect(() => {
    setQuery('');
    setFilter('ALL');
  }, [record?.id]);

  const items = record?.stock_opname_items ?? [];

  const stats = useMemo(() => {
    if (!record) {
      return { accuracy: 100, deficitItems: 0, surplusItems: 0, matchedItems: 0, netUnits: 0 };
    }
    const accuracy = computeAccuracy(record.total_checked, record.total_diff_items);
    const { deficitItems, surplusItems, netUnits } = computeRecordUnitStats(record);
    const matchedItems = items.filter((it) => it.difference === 0).length;
    return { accuracy, deficitItems, surplusItems, matchedItems, netUnits };
  }, [record, items]);

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((it) => {
      const matchQ =
        !q ||
        it.product_name.toLowerCase().includes(q) ||
        it.category.toLowerCase().includes(q) ||
        (it.reason ?? '').toLowerCase().includes(q);
      const matchFilter =
        filter === 'ALL' ||
        (filter === 'DIFF' && it.difference !== 0) ||
        (filter === 'DEFICIT' && it.difference < 0) ||
        (filter === 'SURPLUS' && it.difference > 0) ||
        (filter === 'MATCHED' && it.difference === 0);
      return matchQ && matchFilter;
    });
  }, [items, query, filter]);

  return (
    <AnimatePresence>
      {record && (
        <motion.div
          key="opname-detail-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex cursor-pointer items-center justify-center bg-black/55 p-3 backdrop-blur-[2px] sm:p-5"
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={`Rincian stok opname ${record.opname_code}`}
            initial={{ opacity: 0, scale: 0.97, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 8 }}
            transition={{ duration: 0.24, ease: EASE_SMOOTH }}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[88vh] w-full max-w-4xl cursor-default flex-col overflow-hidden rounded-3xl border border-black/[0.08] bg-white dark:border-white/[0.08] dark:bg-[#141B22]"
          >
            {/* Header */}
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-black/[0.06] px-5 py-4 dark:border-white/[0.08] sm:px-6">
              <div>
                <SectionEyebrow label="Berita Acara Audit" />
                <div className="mt-1.5 flex flex-wrap items-center gap-2">
                  <h3 className="font-display text-lg font-bold tracking-tight text-[#141A21] dark:text-white">
                    {record.opname_code}
                  </h3>
                  <span className="rounded-full border border-black/[0.07] bg-[#F7F8FA] px-2.5 py-0.5 font-mono text-[11px] font-medium tabular-nums text-slate-600 dark:border-white/[0.08] dark:bg-[#171F28] dark:text-slate-300">
                    {formatDateIndo(record.opname_date)}
                  </span>
                </div>
                {record.notes && (
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{record.notes}</p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void onCopy(record)}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-black/[0.08] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#141A21] transition hover:bg-black/[0.03] active:scale-95 dark:border-white/[0.1] dark:bg-[#171F28] dark:text-white dark:hover:bg-white/[0.06]"
                >
                  {copiedId === record.id ? (
                    <>
                      <Check className="size-3.5 text-emerald-500" /> Disalin
                    </>
                  ) : (
                    <>
                      <Copy className="size-3.5" /> Salin Ringkasan
                    </>
                  )}
                </button>
                <ExportReportModal
                  title={`Berita Acara Stok Opname (${record.opname_code})`}
                  subtitle={`Tanggal Audit: ${formatDateIndo(record.opname_date)}${record.notes ? ` · ${record.notes}` : ''}`}
                  fileName={`berita_acara_${record.opname_code.toLowerCase()}`}
                  columns={[
                    { header: 'Nama Produk', key: 'name' },
                    { header: 'Kategori', key: 'category' },
                    { header: 'Stok Sistem', key: 'sys' },
                    { header: 'Stok Fisik', key: 'phys' },
                    { header: 'Selisih', key: 'diff' },
                    { header: 'Keterangan', key: 'reason' },
                  ]}
                  rows={items.map((it) => ({
                    name: it.product_name,
                    category: it.category,
                    sys: `${it.system_stock} ${it.unit}`,
                    phys: `${it.physical_stock} ${it.unit}`,
                    diff:
                      it.difference === 0
                        ? '0 (Sesuai)'
                        : it.difference > 0
                          ? `+${it.difference}`
                          : String(it.difference),
                    reason: it.reason || '-',
                  }))}
                  summaryLines={[
                    { label: 'Total Produk Diperiksa', value: `${record.total_checked} produk` },
                    { label: 'Jumlah Item Berselisih', value: `${record.total_diff_items} produk` },
                    { label: 'Tingkat Akurasi', value: `${stats.accuracy.toFixed(1)}%` },
                  ]}
                />
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Tutup rincian"
                  className="grid size-8 cursor-pointer place-items-center rounded-full text-slate-500 transition hover:bg-black/[0.05] hover:text-[#141A21] dark:text-slate-400 dark:hover:bg-white/[0.08] dark:hover:text-white"
                >
                  <X className="size-4" />
                </button>
              </div>
            </div>

            {/* Ringkasan KPI dalam Modal */}
            <div className="grid grid-cols-3 divide-x divide-black/[0.06] border-b border-black/[0.06] bg-[#F7F8FA] dark:divide-white/[0.08] dark:border-white/[0.08] dark:bg-[#171F28] sm:grid-cols-6">
              {[
                {
                  label: 'Diperiksa',
                  value: String(record.total_checked),
                  cls: 'text-[#141A21] dark:text-white',
                },
                {
                  label: 'Sesuai',
                  value: String(stats.matchedItems),
                  cls: 'text-emerald-600 dark:text-emerald-400',
                },
                {
                  label: 'Kurang',
                  value: String(stats.deficitItems),
                  cls: 'text-rose-600 dark:text-rose-400',
                },
                {
                  label: 'Lebih',
                  value: String(stats.surplusItems),
                  cls: 'text-sky-600 dark:text-sky-400',
                },
                {
                  label: 'Net Unit',
                  value: stats.netUnits > 0 ? `+${stats.netUnits}` : String(stats.netUnits),
                  cls:
                    stats.netUnits === 0
                      ? 'text-slate-600 dark:text-slate-300'
                      : stats.netUnits < 0
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-sky-600 dark:text-sky-400',
                },
                {
                  label: 'Akurasi',
                  value: `${stats.accuracy.toFixed(1)}%`,
                  cls: 'text-[#B8890D] dark:text-[#F5C242]',
                },
              ].map((kpi) => (
                <div key={kpi.label} className="px-3 py-3 text-center">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {kpi.label}
                  </p>
                  <p
                    className={`mt-0.5 font-mono text-sm font-bold tabular-nums sm:text-base ${kpi.cls}`}
                  >
                    {kpi.value}
                  </p>
                </div>
              ))}
            </div>

            {/* Filter dalam Modal */}
            <div className="flex flex-col gap-2.5 border-b border-black/[0.06] px-5 py-3 dark:border-white/[0.08] sm:flex-row sm:items-center sm:justify-between sm:px-6">
              <div className="relative flex-1 sm:max-w-xs">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Cari produk atau alasan…"
                  className={`${INPUT_BASE_CLS} py-1.5 pl-9 pr-8 text-xs`}
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    aria-label="Hapus pencarian"
                    className="absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer text-slate-400 hover:text-[#141A21] dark:hover:text-white"
                  >
                    <X className="size-3.5" />
                  </button>
                )}
              </div>

              <div className="flex flex-wrap gap-1">
                {(
                  [
                    { id: 'ALL', label: `Semua (${items.length})` },
                    { id: 'DIFF', label: `Selisih (${stats.deficitItems + stats.surplusItems})` },
                    { id: 'DEFICIT', label: `Kurang (${stats.deficitItems})` },
                    { id: 'SURPLUS', label: `Lebih (${stats.surplusItems})` },
                    { id: 'MATCHED', label: `Sesuai (${stats.matchedItems})` },
                  ] as const
                ).map((tab) => {
                  const active = filter === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setFilter(tab.id)}
                      className={`relative cursor-pointer rounded-full px-3 py-1 text-[11px] font-semibold transition ${
                        active
                          ? 'text-[#141A21]'
                          : 'text-slate-600 hover:text-[#141A21] dark:text-slate-400 dark:hover:text-white'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="opname-detail-filter-pill"
                          transition={PILL_SPRING}
                          className="absolute inset-0 rounded-full bg-[#F5C242]"
                        />
                      )}
                      <span className="relative z-10">{tab.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Tabel Item Modal */}
            <div className="flex-1 overflow-auto">
              {filteredItems.length === 0 ? (
                <div className="px-6 py-12 text-center text-xs text-slate-500 dark:text-slate-400">
                  Tidak ada item yang sesuai dengan filter.
                </div>
              ) : (
                <table className="w-full min-w-[580px] text-left text-xs">
                  <thead className="sticky top-0 z-10 border-b border-black/[0.06] bg-[#F7F8FA] text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:border-white/[0.08] dark:bg-[#171F28] dark:text-slate-400">
                    <tr>
                      <th className="px-5 py-2.5 sm:px-6">Produk & Kategori</th>
                      <th className="px-3 py-2.5 text-center">Sistem</th>
                      <th className="px-3 py-2.5 text-center">Fisik</th>
                      <th className="px-3 py-2.5 text-center">Selisih</th>
                      <th className="px-5 py-2.5 sm:px-6">Alasan / Keterangan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/[0.05] dark:divide-white/[0.06]">
                    {filteredItems.map((it, idx) => (
                      <tr
                        key={it.id ?? `${it.product_id}-${idx}`}
                        className={
                          it.difference !== 0
                            ? 'bg-[#F5C242]/[0.05] dark:bg-[#F5C242]/[0.06]'
                            : 'hover:bg-black/[0.015] dark:hover:bg-white/[0.02]'
                        }
                      >
                        <td className="px-5 py-2.5 sm:px-6">
                          <p className="font-display font-bold text-[#141A21] dark:text-white">
                            {it.product_name}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            {it.category} · {it.unit}
                          </p>
                        </td>
                        <td className="px-3 py-2.5 text-center font-mono tabular-nums text-slate-600 dark:text-slate-300">
                          {it.system_stock}
                        </td>
                        <td className="px-3 py-2.5 text-center font-mono font-semibold tabular-nums text-[#141A21] dark:text-white">
                          {it.physical_stock}
                        </td>
                        <td className="px-3 py-2.5 text-center font-mono font-bold tabular-nums">
                          {it.difference === 0 ? (
                            <span className="text-emerald-600 dark:text-emerald-400">0</span>
                          ) : it.difference < 0 ? (
                            <span className="rounded-full bg-rose-500/12 px-2 py-0.5 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300">
                              {it.difference}
                            </span>
                          ) : (
                            <span className="rounded-full bg-sky-500/12 px-2 py-0.5 text-sky-700 dark:bg-sky-500/20 dark:text-sky-300">
                              +{it.difference}
                            </span>
                          )}
                        </td>
                        <td className="px-5 py-2.5 text-slate-500 dark:text-slate-400 sm:px-6">
                          {it.reason || '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

interface ConfirmSaveModalProps {
  open: boolean;
  saving: boolean;
  opnameCode: string;
  opnameDate: string;
  opnameNotes: string;
  totalCount: number;
  diffRows: WorksheetRowData[];
  unverifiedCount: number;
  onClose: () => void;
  onConfirm: () => Promise<void>;
}

function ConfirmSaveModal({
  open,
  saving,
  opnameCode,
  opnameDate,
  opnameNotes,
  totalCount,
  diffRows,
  unverifiedCount,
  onClose,
  onConfirm,
}: ConfirmSaveModalProps) {
  const { deficitUnits, surplusUnits, matchedCount } = useMemo(() => {
    let def = 0;
    let sur = 0;
    for (const r of diffRows) {
      if (r.diff !== null && r.diff < 0) def += Math.abs(r.diff);
      if (r.diff !== null && r.diff > 0) sur += r.diff;
    }
    return {
      deficitUnits: def,
      surplusUnits: sur,
      matchedCount: Math.max(0, totalCount - diffRows.length),
    };
  }, [diffRows, totalCount]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="opname-save-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={() => {
            if (!saving) onClose();
          }}
          className="fixed inset-0 z-50 flex cursor-pointer items-center justify-center bg-black/55 p-3 backdrop-blur-[2px] sm:p-5"
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Konfirmasi simpan berita acara stok opname"
            initial={{ opacity: 0, scale: 0.97, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 8 }}
            transition={{ duration: 0.22, ease: EASE_SMOOTH }}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[88vh] w-full max-w-2xl cursor-default flex-col overflow-hidden rounded-3xl border border-black/[0.08] bg-white dark:border-white/[0.08] dark:bg-[#141B22]"
          >
            <div className="border-b border-black/[0.06] px-6 py-4 dark:border-white/[0.08]">
              <SectionEyebrow label="Tinjauan Sebelum Simpan" />
              <h3 className="mt-1.5 font-display text-lg font-bold tracking-tight text-[#141A21] dark:text-white">
                Konfirmasi Berita Acara {opnameCode}
              </h3>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Tanggal {formatDateIndo(opnameDate)}
                {opnameNotes.trim() ? ` · ${opnameNotes.trim()}` : ''}. Stok sistem akan otomatis
                disesuaikan mengikuti hitungan fisik.
              </p>
            </div>

            <div className="grid grid-cols-2 divide-x divide-y divide-black/[0.06] border-b border-black/[0.06] bg-[#F7F8FA] dark:divide-white/[0.08] dark:border-white/[0.08] dark:bg-[#171F28] sm:grid-cols-4 sm:divide-y-0">
              <div className="px-4 py-3 text-center">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Total Produk
                </p>
                <p className="mt-0.5 font-mono text-lg font-bold tabular-nums text-[#141A21] dark:text-white">
                  {totalCount}
                </p>
              </div>
              <div className="px-4 py-3 text-center">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Sesuai
                </p>
                <p className="mt-0.5 font-mono text-lg font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                  {matchedCount}
                </p>
              </div>
              <div className="px-4 py-3 text-center">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Berselisih
                </p>
                <p className="mt-0.5 font-mono text-lg font-bold tabular-nums text-[#B8890D] dark:text-[#F5C242]">
                  {diffRows.length}
                </p>
              </div>
              <div className="px-4 py-3 text-center">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Delta Unit
                </p>
                <p className="mt-0.5 font-mono text-sm font-bold tabular-nums text-[#141A21] dark:text-white sm:text-base">
                  <span className="text-rose-600 dark:text-rose-400">-{deficitUnits}</span>
                  <span className="mx-1 text-slate-400">/</span>
                  <span className="text-sky-600 dark:text-sky-400">+{surplusUnits}</span>
                </p>
              </div>
            </div>

            <div className="flex-1 overflow-auto px-6 py-4">
              {unverifiedCount > 0 && (
                <div className="mb-3 flex items-start gap-2.5 rounded-2xl border border-amber-500/25 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-800 dark:border-amber-400/25 dark:bg-amber-500/10 dark:text-amber-200">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                  <p>
                    Masih ada <strong className="font-mono">{unverifiedCount}</strong> produk yang
                    belum ditandai centang cek. Produk tersebut tetap disimpan sesuai angka saat ini.
                  </p>
                </div>
              )}

              {diffRows.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-2xl border border-emerald-500/20 bg-emerald-500/[0.06] px-4 py-8 text-center">
                  <CheckCircle2 className="size-8 text-emerald-600 dark:text-emerald-400" />
                  <p className="mt-2 font-display text-sm font-bold text-[#141A21] dark:text-white">
                    Stok Fisik 100% Sesuai Sistem
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Tidak ada perubahan jumlah stok produk, berita acara tetap tercatat rapi.
                  </p>
                </div>
              ) : (
                <div className="overflow-hidden rounded-2xl border border-black/[0.06] dark:border-white/[0.08]">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-black/[0.06] bg-[#F7F8FA] text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:border-white/[0.08] dark:bg-[#171F28] dark:text-slate-400">
                      <tr>
                        <th className="px-3.5 py-2">Produk</th>
                        <th className="px-2 py-2 text-center">Perubahan</th>
                        <th className="px-3.5 py-2">Alasan</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-black/[0.05] dark:divide-white/[0.06]">
                      {diffRows.map((r) => (
                        <tr key={r.product.id}>
                          <td className="px-3.5 py-2">
                            <p className="font-semibold text-[#141A21] dark:text-white">
                              {r.product.name}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              {safeCategory(r.product.category)}
                            </p>
                          </td>
                          <td className="whitespace-nowrap px-2 py-2 text-center font-mono tabular-nums">
                            <span className="text-slate-500 dark:text-slate-400">
                              {r.product.stock}
                            </span>
                            <span className="mx-1 text-slate-400">→</span>
                            <strong className="text-[#141A21] dark:text-white">
                              {r.parsed.value}
                            </strong>
                            <span
                              className={`ml-1.5 font-bold ${
                                (r.diff ?? 0) < 0
                                  ? 'text-rose-600 dark:text-rose-400'
                                  : 'text-sky-600 dark:text-sky-400'
                              }`}
                            >
                              ({(r.diff ?? 0) > 0 ? `+${r.diff}` : r.diff})
                            </span>
                          </td>
                          <td className="px-3.5 py-2 text-slate-600 dark:text-slate-300">
                            {r.reason.trim()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-black/[0.06] px-6 py-4 dark:border-white/[0.08]">
              <button
                type="button"
                disabled={saving}
                onClick={onClose}
                className="cursor-pointer rounded-full border border-black/[0.08] px-4 py-2 text-xs font-semibold text-[#141A21] transition hover:bg-black/[0.03] disabled:opacity-50 dark:border-white/[0.1] dark:text-white dark:hover:bg-white/[0.06]"
              >
                Periksa Lagi
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void onConfirm()}
                className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-[#F5C242] px-5 py-2 text-xs font-bold text-[#141A21] transition hover:bg-[#E8B32E] active:scale-[0.98] disabled:opacity-60"
              >
                {saving ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <ClipboardCheck className="size-3.5" />
                )}
                {saving ? 'Menyimpan…' : 'Simpan & Perbarui Stok'}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

interface ConfirmDeleteModalProps {
  record: OpnameRecord | null;
  deleting: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void>;
}

function ConfirmDeleteModal({ record, deleting, onClose, onConfirm }: ConfirmDeleteModalProps) {
  return (
    <AnimatePresence>
      {record && (
        <motion.div
          key="opname-delete-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={() => {
            if (!deleting) onClose();
          }}
          className="fixed inset-0 z-50 flex cursor-pointer items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={`Hapus arsip ${record.opname_code}`}
            initial={{ opacity: 0, scale: 0.97, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 8 }}
            transition={{ duration: 0.2, ease: EASE_SMOOTH }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md cursor-default rounded-3xl border border-black/[0.08] bg-white p-6 dark:border-white/[0.08] dark:bg-[#141B22]"
          >
            <div className="grid size-11 place-items-center rounded-2xl bg-rose-500/12 text-rose-600 dark:bg-rose-500/20 dark:text-rose-400">
              <Trash2 className="size-5" />
            </div>
            <h3 className="mt-4 font-display text-base font-bold text-[#141A21] dark:text-white">
              Hapus Arsip {record.opname_code}?
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              Berita acara tanggal{' '}
              <span className="font-mono font-semibold text-[#141A21] dark:text-slate-200">
                {formatDateIndo(record.opname_date)}
              </span>{' '}
              ({record.total_checked} produk diperiksa) akan dihapus permanen. Perubahan stok yang
              sebelumnya tersimpan tidak dikembalikan otomatis.
            </p>
            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={deleting}
                onClick={onClose}
                className="cursor-pointer rounded-full border border-black/[0.08] px-4 py-2 text-xs font-semibold text-[#141A21] transition hover:bg-black/[0.03] disabled:opacity-50 dark:border-white/[0.1] dark:text-white dark:hover:bg-white/[0.06]"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void onConfirm()}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-rose-600 px-4 py-2 text-xs font-bold text-white transition hover:bg-rose-700 active:scale-[0.98] disabled:opacity-60"
              >
                {deleting ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <Trash2 className="size-3.5" />
                )}
                Hapus Arsip
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/* -------------------------------------------------------------------------- */
/*                     History Row + Expandable Preview                       */
/* -------------------------------------------------------------------------- */

interface HistoryRowGroupProps {
  record: OpnameRecord;
  items: OpnameItem[];
  diffItems: OpnameItem[];
  accuracy: number;
  netUnits: number;
  deficitUnits: number;
  surplusUnits: number;
  isExpanded: boolean;
  onToggle: () => void;
  onOpenDetail: () => void;
  onRequestDelete: () => void;
  onCopy: () => void;
  copied: boolean;
}

function HistoryRowGroup({
  record: rec,
  items,
  diffItems,
  accuracy,
  netUnits,
  deficitUnits,
  surplusUnits,
  isExpanded,
  onToggle,
  onOpenDetail,
  onRequestDelete,
  onCopy,
  copied,
}: HistoryRowGroupProps) {
  return (
    <>
      <tr
        onClick={onToggle}
        className={`cursor-pointer transition-colors ${
          isExpanded
            ? 'bg-[#F7F8FA] dark:bg-[#171F28]/90'
            : 'hover:bg-black/[0.015] dark:hover:bg-white/[0.025]'
        }`}
      >
        <td className="px-3 py-3.5 text-center sm:pl-5">
          <ChevronRight
            className={`mx-auto size-4 text-slate-400 transition-transform duration-200 ${
              isExpanded ? 'rotate-90 text-[#B8890D] dark:text-[#F5C242]' : ''
            }`}
          />
        </td>

        <td className="whitespace-nowrap px-3 py-3.5">
          <p className="font-mono text-xs font-bold tabular-nums text-[#141A21] dark:text-white">
            {rec.opname_code}
          </p>
          <p className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
            {formatDateIndo(rec.opname_date)}
          </p>
        </td>

        <td className="max-w-56 px-3 py-3.5">
          <p
            title={rec.notes || undefined}
            className="truncate text-xs text-slate-600 dark:text-slate-300"
          >
            {rec.notes?.trim() || '—'}
          </p>
        </td>

        <td className="px-3 py-3.5">
          <div className="flex items-center justify-between gap-2">
            {rec.total_diff_items === 0 ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/12 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
                <CheckCircle2 className="size-3" /> Sesuai
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#F5C242]/20 px-2 py-0.5 text-[11px] font-semibold text-[#8A6608] dark:text-[#F5C242]">
                {rec.total_diff_items} selisih
              </span>
            )}
            <span className="font-mono text-[11px] font-bold tabular-nums text-[#141A21] dark:text-slate-200">
              {accuracy.toFixed(1)}%
            </span>
          </div>
          <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-black/[0.06] dark:bg-white/[0.08]">
            <div
              style={{ width: `${accuracy}%` }}
              className={`h-full rounded-full ${
                rec.total_diff_items === 0
                  ? 'bg-emerald-500'
                  : accuracy >= 90
                    ? 'bg-[#F5C242]'
                    : 'bg-rose-500'
              }`}
            />
          </div>
        </td>

        <td className="whitespace-nowrap px-3 py-3.5 text-center font-mono text-xs font-semibold tabular-nums text-[#141A21] dark:text-slate-200">
          {rec.total_checked}
          <span className="ml-1 font-sans text-[11px] font-normal text-slate-400">item</span>
        </td>

        <td className="whitespace-nowrap px-3 py-3.5 text-center font-mono text-xs tabular-nums">
          {netUnits === 0 && deficitUnits === 0 && surplusUnits === 0 ? (
            <span className="text-slate-400 dark:text-slate-500">0</span>
          ) : (
            <div className="inline-flex flex-col items-center leading-tight">
              <span
                className={`font-bold ${
                  netUnits === 0
                    ? 'text-slate-600 dark:text-slate-300'
                    : netUnits < 0
                      ? 'text-rose-600 dark:text-rose-400'
                      : 'text-sky-600 dark:text-sky-400'
                }`}
              >
                {netUnits > 0 ? `+${netUnits}` : netUnits}
              </span>
              <span className="text-[10px] text-slate-400 dark:text-slate-500">
                -{deficitUnits} / +{surplusUnits}
              </span>
            </div>
          )}
        </td>

        <td
          className="whitespace-nowrap px-4 py-3.5 text-right sm:pr-5"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="inline-flex items-center gap-1.5">
            <ExportReportModal
              title={`Berita Acara Stok Opname (${rec.opname_code})`}
              subtitle={`Tanggal Audit: ${formatDateIndo(rec.opname_date)}${rec.notes ? ` · ${rec.notes}` : ''}`}
              fileName={`berita_acara_${rec.opname_code.toLowerCase()}`}
              columns={[
                { header: 'Nama Produk', key: 'name' },
                { header: 'Kategori', key: 'category' },
                { header: 'Stok Sistem', key: 'sys' },
                { header: 'Stok Fisik', key: 'phys' },
                { header: 'Selisih', key: 'diff' },
                { header: 'Keterangan', key: 'reason' },
              ]}
              rows={items.map((it) => ({
                name: it.product_name,
                category: it.category,
                sys: `${it.system_stock} ${it.unit}`,
                phys: `${it.physical_stock} ${it.unit}`,
                diff:
                  it.difference === 0
                    ? '0 (Sesuai)'
                    : it.difference > 0
                      ? `+${it.difference}`
                      : String(it.difference),
                reason: it.reason || '-',
              }))}
              summaryLines={[
                { label: 'Total Produk Diperiksa', value: `${rec.total_checked} produk` },
                { label: 'Jumlah Item Berselisih', value: `${rec.total_diff_items} produk` },
                { label: 'Akurasi', value: `${accuracy.toFixed(1)}%` },
              ]}
            />
            <button
              type="button"
              onClick={onOpenDetail}
              className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-black/[0.08] bg-white px-3 py-1.5 text-[11px] font-semibold text-[#141A21] transition hover:border-[#F5C242] dark:border-white/[0.1] dark:bg-[#1E2732] dark:text-white dark:hover:border-[#F5C242]"
            >
              <Eye className="size-3.5" /> Rincian
            </button>
            <button
              type="button"
              onClick={onRequestDelete}
              title="Hapus arsip"
              aria-label={`Hapus arsip ${rec.opname_code}`}
              className="grid size-8 cursor-pointer place-items-center rounded-full text-slate-400 transition hover:bg-rose-500/12 hover:text-rose-600 dark:text-slate-500 dark:hover:bg-rose-500/20 dark:hover:text-rose-400"
            >
              <Trash2 className="size-3.5" />
            </button>
          </div>
        </td>
      </tr>

      {/* Inline Accordion Pratinjau Selisih */}
      <AnimatePresence initial={false}>
        {isExpanded && (
          <tr>
            <td colSpan={7} className="bg-[#F7F8FA] p-0 dark:bg-[#171F28]">
              <motion.div
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.2, ease: EASE_SMOOTH }}
                className="border-t border-black/[0.05] px-5 py-4 dark:border-white/[0.06] sm:pl-14 sm:pr-6"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {diffItems.length > 0
                      ? `Pratinjau Item Berselisih (${Math.min(diffItems.length, 6)} dari ${diffItems.length})`
                      : 'Ringkasan Audit'}
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={onCopy}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-black/[0.08] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#141A21] transition hover:border-[#F5C242] dark:border-white/[0.1] dark:bg-[#1E2732] dark:text-white"
                    >
                      {copied ? (
                        <>
                          <Check className="size-3 text-emerald-500" /> Tersalin
                        </>
                      ) : (
                        <>
                          <Copy className="size-3" /> Salin Ringkasan
                        </>
                      )}
                    </button>
                    {diffItems.length > 6 && (
                      <button
                        type="button"
                        onClick={onOpenDetail}
                        className="cursor-pointer text-[11px] font-bold text-[#B8890D] hover:underline dark:text-[#F5C242]"
                      >
                        Lihat semua ({diffItems.length}) →
                      </button>
                    )}
                  </div>
                </div>

                {diffItems.length === 0 ? (
                  <p className="mt-2 inline-flex items-center gap-1.5 text-xs text-emerald-700 dark:text-emerald-300">
                    <CheckCircle2 className="size-3.5" /> Seluruh {rec.total_checked} produk pada
                    audit ini sesuai 100% dengan stok sistem.
                  </p>
                ) : (
                  <div className="mt-2.5 grid gap-x-8 gap-y-1.5 sm:grid-cols-2">
                    {diffItems.slice(0, 6).map((it, idx) => (
                      <div
                        key={it.id ?? `${it.product_id}-${idx}`}
                        className="flex items-center justify-between gap-3 border-b border-black/[0.05] pb-1.5 text-xs last:border-b-0 dark:border-white/[0.06]"
                      >
                        <div className="min-w-0">
                          <span className="font-semibold text-[#141A21] dark:text-white">
                            {it.product_name}
                          </span>
                          {it.reason && (
                            <span className="ml-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                              · {it.reason}
                            </span>
                          )}
                        </div>
                        <span className="shrink-0 font-mono text-[11px] tabular-nums">
                          <span className="text-slate-500 dark:text-slate-400">
                            {it.system_stock}→{it.physical_stock}
                          </span>
                          <span
                            className={`ml-1.5 font-bold ${
                              it.difference < 0
                                ? 'text-rose-600 dark:text-rose-400'
                                : 'text-sky-600 dark:text-sky-400'
                            }`}
                          >
                            ({it.difference > 0 ? `+${it.difference}` : it.difference})
                          </span>
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </motion.div>
            </td>
          </tr>
        )}
      </AnimatePresence>
    </>
  );
}

/* -------------------------------------------------------------------------- */
/*                             Main Component                                 */
/* -------------------------------------------------------------------------- */

export function AdminStockOpnameView() {
  const toast = useToast();
  const mountedRef = useRef(true);
  const inputRefs = useRef<InputRefDict>({});
  const pendingFocusRef = useRef<string | null>(null);

  const [history, setHistory] = useState<OpnameRecord[] | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const [modeCreate, setModeCreate] = useState(false);
  const [detailModal, setDetailModal] = useState<OpnameRecord | null>(null);
  const [confirmSaveOpen, setConfirmSaveOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<OpnameRecord | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Saved draft state
  const [savedDraft, setSavedDraft] = useState<DraftData | null>(null);
  const [lastAutoSavedAt, setLastAutoSavedAt] = useState<string | null>(null);
  const [snapshotStocks, setSnapshotStocks] = useState<SnapshotStockMap>({});

  // History Table Filters
  const [histQuery, setHistQuery] = useState('');
  const [histStatus, setHistStatus] = useState<HistoryStatusFilter>('ALL');
  const [histMonth, setHistMonth] = useState('ALL');
  const [histSort, setHistSort] = useState<HistorySortKey>('DATE_DESC');
  const [expandedHistId, setExpandedHistId] = useState<string | null>(null);
  const [histPage, setHistPage] = useState(1);
  const histPageSize = 15;

  // Worksheet State
  const [opnameCode, setOpnameCode] = useState('');
  const [opnameDate, setOpnameDate] = useState('');
  const [opnameNotes, setOpnameNotes] = useState('');
  const [sheet, setSheet] = useState<SheetMap>({});

  // Worksheet Filters & View
  const [wsQuery, setWsQuery] = useState('');
  const [wsCategory, setWsCategory] = useState('ALL');
  const [wsStockFilter, setWsStockFilter] = useState<WsStatusFilter>('ALL');
  const [wsSort, setWsSort] = useState<WsSortKey>('CATEGORY_ASC');
  const [wsViewMode, setWsViewMode] = useState<WsViewMode>('GROUPED');
  const [collapsedCats, setCollapsedCats] = useState<CollapsedCatMap>({});
  const [wsPage, setWsPage] = useState(1);
  const [wsPageSize, setWsPageSize] = useState<number>(50);
  const [bulkReason, setBulkReason] = useState('');
  const [focusTick, setFocusTick] = useState(0);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const loadAll = useCallback(
    async (silent = false) => {
      if (silent) setRefreshing(true);
      try {
        const [opData, prodData] = await Promise.all([
          apiFetch<OpnameRecord[]>('/api/admin/stock-opname'),
          apiFetch<Product[]>('/api/admin/products'),
        ]);
        if (!mountedRef.current) return;
        setHistory(Array.isArray(opData) ? opData : []);
        setProducts(Array.isArray(prodData) ? prodData : []);
      } catch (e) {
        if (!mountedRef.current) return;
        toast.error(errorMessage(e));
        setHistory((prev) => prev ?? []);
      } finally {
        if (mountedRef.current) setRefreshing(false);
      }
    },
    [toast],
  );

  useEffect(() => {
    void loadAll(false);
    setSavedDraft(readStoredDraft());
  }, [loadAll]);

  // Escape key & scroll lock for modals
  useEffect(() => {
    const hasModal = Boolean(detailModal || confirmSaveOpen || deleteTarget);
    if (!hasModal) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (deleteTarget && !deleting) setDeleteTarget(null);
      else if (confirmSaveOpen && !saving) setConfirmSaveOpen(false);
      else if (detailModal) setDetailModal(null);
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [detailModal, confirmSaveOpen, deleteTarget, deleting, saving]);

  // Debounced auto-save draft while creating
  useEffect(() => {
    if (!modeCreate || products.length === 0 || !opnameCode) return;
    const timer = window.setTimeout(() => {
      const savedAt = new Date().toISOString();
      const draft: DraftData = {
        version: 1,
        savedAt,
        opnameCode,
        opnameDate: opnameDate || getLocalTodayISO(),
        opnameNotes,
        sheet,
        snapshotStocks,
      };
      try {
        window.localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft));
        if (mountedRef.current) {
          setSavedDraft(draft);
          setLastAutoSavedAt(savedAt);
        }
      } catch {
        // Abaikan quota / storage denial
      }
    }, 450);

    return () => window.clearTimeout(timer);
  }, [modeCreate, products.length, opnameCode, opnameDate, opnameNotes, sheet, snapshotStocks]);

  // Reset pagination when filters change
  useEffect(() => {
    setWsPage(1);
  }, [wsQuery, wsCategory, wsStockFilter, wsSort, wsPageSize, wsViewMode]);

  useEffect(() => {
    setHistPage(1);
  }, [histQuery, histStatus, histMonth, histSort]);

  // Deferred focus after switching filter/group
  useEffect(() => {
    const targetId = pendingFocusRef.current;
    if (!targetId) return;
    const frame = window.requestAnimationFrame(() => {
      const el = getInputElement(inputRefs.current, targetId);
      if (el) {
        const prefersReduced =
          window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
        el.scrollIntoView({ behavior: prefersReduced ? 'auto' : 'smooth', block: 'center' });
        el.focus();
        el.select();
        pendingFocusRef.current = null;
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, [wsCategory, wsQuery, wsStockFilter, wsPage, collapsedCats, wsViewMode, focusTick]);

  /* -------------------------- Start / Draft Actions ------------------------- */

  function startNewOpname(initialFilter: WsStatusFilter = 'ALL') {
    if (products.length === 0) {
      toast.error('Belum ada data produk untuk diaudit');
      return;
    }
    const today = getLocalTodayISO();
    const initialSheet: SheetMap = {};
    const snap: SnapshotStockMap = {};
    for (const p of products) {
      initialSheet[p.id] = { physical: String(p.stock), reason: '', checked: false };
      snap[p.id] = p.stock;
    }
    setOpnameCode(generateOpnameCode(today));
    setOpnameDate(today);
    setOpnameNotes('');
    setSheet(initialSheet);
    setSnapshotStocks(snap);
    setWsQuery('');
    setWsCategory('ALL');
    setWsStockFilter(initialFilter);
    setWsSort(initialFilter === 'LOW' ? 'STOCK_ASC' : 'CATEGORY_ASC');
    setCollapsedCats({});
    setWsPage(1);
    setLastAutoSavedAt(null);
    setBulkReason('');
    setModeCreate(true);
  }

  function restoreDraft() {
    if (!savedDraft) return;
    const merged: SheetMap = {};
    for (const p of products) {
      const existing = savedDraft.sheet[p.id];
      merged[p.id] = existing
        ? { ...existing }
        : { physical: String(p.stock), reason: '', checked: false };
    }
    setOpnameCode(savedDraft.opnameCode);
    setOpnameDate(savedDraft.opnameDate || getLocalTodayISO());
    setOpnameNotes(savedDraft.opnameNotes);
    setSheet(merged);
    setSnapshotStocks(savedDraft.snapshotStocks ?? {});
    setWsQuery('');
    setWsCategory('ALL');
    setWsStockFilter('ALL');
    setCollapsedCats({});
    setLastAutoSavedAt(savedDraft.savedAt);
    setModeCreate(true);
    toast.success('Draf stok opname berhasil dipulihkan');
  }

  function discardDraft() {
    clearStoredDraft();
    setSavedDraft(null);
    setLastAutoSavedAt(null);
    toast.success('Draf stok opname dihapus');
  }

  function manualSaveDraft() {
    const savedAt = new Date().toISOString();
    const draft: DraftData = {
      version: 1,
      savedAt,
      opnameCode,
      opnameDate: opnameDate || getLocalTodayISO(),
      opnameNotes,
      sheet,
      snapshotStocks,
    };
    try {
      window.localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft));
      setSavedDraft(draft);
      setLastAutoSavedAt(savedAt);
      toast.success('Draf tersimpan di perangkat ini');
    } catch {
      toast.error('Tidak dapat menyimpan draf ke penyimpanan browser');
    }
  }

  /* --------------------------- Computed Inventories ------------------------- */

  const inventoryStats = useMemo(() => {
    let outCount = 0;
    let lowOnlyCount = 0;
    const catSet = new Set<string>();
    for (const p of products) {
      catSet.add(safeCategory(p.category));
      if (p.stock === 0) outCount++;
      else if (p.stock < LOW_STOCK_THRESHOLD) lowOnlyCount++;
    }
    return {
      totalProducts: products.length,
      categoryCount: catSet.size,
      outCount,
      lowOnlyCount,
      lowTotalCount: outCount + lowOnlyCount,
    };
  }, [products]);

  const historyStats = useMemo(() => {
    const list = history ?? [];
    if (list.length === 0) {
      return {
        totalAudits: 0,
        avgAccuracy: 100,
        totalDiffEvents: 0,
        latestDate: null as string | null,
      };
    }
    let accuracySum = 0;
    let totalDiffEvents = 0;
    let latestDate = list[0]?.opname_date ?? null;
    for (const rec of list) {
      accuracySum += computeAccuracy(rec.total_checked, rec.total_diff_items);
      totalDiffEvents += rec.total_diff_items;
      if (latestDate === null || rec.opname_date > latestDate) {
        latestDate = rec.opname_date;
      }
    }
    return {
      totalAudits: list.length,
      avgAccuracy: Math.round((accuracySum / list.length) * 10) / 10,
      totalDiffEvents,
      latestDate,
    };
  }, [history]);

  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    for (const rec of history ?? []) {
      const m = getMonthKey(rec.opname_date);
      if (m) set.add(m);
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [history]);

  const trendItems = useMemo(() => {
    const list = [...(history ?? [])];
    list.sort(
      (a, b) =>
        a.opname_date.localeCompare(b.opname_date) || a.opname_code.localeCompare(b.opname_code),
    );
    return list.slice(-8).map((rec) => ({
      rec,
      accuracy: computeAccuracy(rec.total_checked, rec.total_diff_items),
    }));
  }, [history]);

  const filteredHistory = useMemo(() => {
    const list = history ?? [];
    const q = histQuery.trim().toLowerCase();
    const matched = list.filter((rec) => {
      const matchStatus =
        histStatus === 'ALL' ||
        (histStatus === 'MATCHED' && rec.total_diff_items === 0) ||
        (histStatus === 'DIFF' && rec.total_diff_items > 0);
      const matchMonth = histMonth === 'ALL' || getMonthKey(rec.opname_date) === histMonth;
      const matchQ =
        !q ||
        rec.opname_code.toLowerCase().includes(q) ||
        (rec.notes ?? '').toLowerCase().includes(q) ||
        rec.opname_date.includes(q) ||
        (rec.stock_opname_items ?? []).some((it) => it.product_name.toLowerCase().includes(q));
      return matchStatus && matchMonth && matchQ;
    });

    return [...matched].sort((a, b) => {
      switch (histSort) {
        case 'DATE_ASC':
          return (
            a.opname_date.localeCompare(b.opname_date) || a.opname_code.localeCompare(b.opname_code)
          );
        case 'DIFF_DESC':
          return b.total_diff_items - a.total_diff_items || b.opname_date.localeCompare(a.opname_date);
        case 'ACCURACY_ASC':
          return (
            computeAccuracy(a.total_checked, a.total_diff_items) -
            computeAccuracy(b.total_checked, b.total_diff_items)
          );
        case 'DATE_DESC':
        default:
          return (
            b.opname_date.localeCompare(a.opname_date) || b.opname_code.localeCompare(a.opname_code)
          );
      }
    });
  }, [history, histQuery, histStatus, histMonth, histSort]);

  const totalHistPages = Math.max(1, Math.ceil(filteredHistory.length / histPageSize));
  const paginatedHistory = useMemo(() => {
    const start = (histPage - 1) * histPageSize;
    return filteredHistory.slice(start, start + histPageSize);
  }, [filteredHistory, histPage]);

  /* -------------------------- Computed Worksheet Rows ----------------------- */

  const allWorksheetRows = useMemo<WorksheetRowData[]>(() => {
    return products.map((p) => {
      const entry = sheet[p.id];
      const rawPhysical = entry ? entry.physical : String(p.stock);
      const reason = entry ? entry.reason : '';
      const checked = entry ? entry.checked : false;
      const parsed = parsePhysicalInput(rawPhysical);
      const diff = parsed.valid && parsed.value !== null ? parsed.value - p.stock : null;
      const isOut = p.stock === 0;
      const isLow = p.stock > 0 && p.stock < LOW_STOCK_THRESHOLD;
      const isModified = parsed.valid ? diff !== 0 : true;
      const needsReason = diff !== null && diff !== 0 && reason.trim() === '';
      const snapVal = Object.prototype.hasOwnProperty.call(snapshotStocks, p.id)
        ? (snapshotStocks[p.id] ?? null)
        : null;
      const stockDrifted = snapVal !== null && snapVal !== p.stock;

      return {
        product: p,
        rawPhysical,
        parsed,
        diff,
        reason,
        checked,
        isOut,
        isLow,
        isModified,
        needsReason,
        stockDrifted,
        snapshotStock: snapVal,
      };
    });
  }, [products, sheet, snapshotStocks]);

  const wsSummary = useMemo(() => {
    let checkedCount = 0;
    let diffCount = 0;
    let deficitCount = 0;
    let surplusCount = 0;
    let deficitUnits = 0;
    let surplusUnits = 0;
    let missingReasonCount = 0;
    let invalidCount = 0;
    let outCount = 0;
    let lowTotalCount = 0;
    let driftedCount = 0;

    for (const r of allWorksheetRows) {
      if (r.checked) checkedCount++;
      if (r.isOut) outCount++;
      if (r.isOut || r.isLow) lowTotalCount++;
      if (r.stockDrifted) driftedCount++;
      if (!r.parsed.valid) {
        invalidCount++;
      } else if (r.diff !== null && r.diff !== 0) {
        diffCount++;
        if (r.diff < 0) {
          deficitCount++;
          deficitUnits += Math.abs(r.diff);
        } else {
          surplusCount++;
          surplusUnits += r.diff;
        }
        if (r.needsReason) missingReasonCount++;
      }
    }

    const total = allWorksheetRows.length;
    const progressPct = total > 0 ? Math.round((checkedCount / total) * 100) : 0;

    return {
      total,
      checkedCount,
      unverifiedCount: total - checkedCount,
      progressPct,
      diffCount,
      matchedCount: total - diffCount - invalidCount,
      deficitCount,
      surplusCount,
      netUnits: surplusUnits - deficitUnits,
      missingReasonCount,
      invalidCount,
      outCount,
      lowTotalCount,
      driftedCount,
    };
  }, [allWorksheetRows]);

  const categoryMeta = useMemo<CategoryMeta[]>(() => {
    const map = new Map<string, CategoryMeta>();
    for (const r of allWorksheetRows) {
      const cat = safeCategory(r.product.category);
      const cur = map.get(cat) ?? { name: cat, total: 0, checked: 0, diff: 0, low: 0, issue: 0 };
      cur.total++;
      if (r.checked) cur.checked++;
      if (r.diff !== null && r.diff !== 0) cur.diff++;
      if (r.isOut || r.isLow) cur.low++;
      if (!r.parsed.valid || r.needsReason) cur.issue++;
      map.set(cat, cur);
    }
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name, 'id'));
  }, [allWorksheetRows]);

  const scopedRows = useMemo(() => {
    const q = wsQuery.trim().toLowerCase();
    return allWorksheetRows.filter((r) => {
      const cat = safeCategory(r.product.category);
      const matchCat = wsCategory === 'ALL' || cat === wsCategory;
      const matchQ =
        !q ||
        r.product.name.toLowerCase().includes(q) ||
        cat.toLowerCase().includes(q) ||
        r.product.unit.toLowerCase().includes(q);
      return matchCat && matchQ;
    });
  }, [allWorksheetRows, wsCategory, wsQuery]);

  const scopedCounts = useMemo(() => {
    let unverified = 0;
    let verified = 0;
    let low = 0;
    let out = 0;
    let diff = 0;
    let deficit = 0;
    let surplus = 0;
    let missing = 0;
    let empty = 0;
    for (const r of scopedRows) {
      if (r.checked) verified++;
      else unverified++;
      if (r.isOut) out++;
      if (r.isOut || r.isLow) low++;
      if (!r.parsed.valid) empty++;
      else if (r.diff !== null && r.diff !== 0) {
        diff++;
        if (r.diff < 0) deficit++;
        else surplus++;
        if (r.needsReason) missing++;
      }
    }
    return {
      all: scopedRows.length,
      unverified,
      verified,
      low,
      out,
      diff,
      deficit,
      surplus,
      missing,
      empty,
    };
  }, [scopedRows]);

  const statusTabs = useMemo<StatusTabItem[]>(() => {
    const base: StatusTabItem[] = [
      { id: 'ALL', label: 'Semua', count: scopedCounts.all },
      { id: 'UNVERIFIED', label: 'Belum Dicek', count: scopedCounts.unverified },
      { id: 'VERIFIED', label: 'Sudah Dicek', count: scopedCounts.verified },
      { id: 'LOW', label: 'Menipis/Habis', count: scopedCounts.low },
      { id: 'OUT', label: 'Habis', count: scopedCounts.out },
      { id: 'DIFF', label: 'Ada Selisih', count: scopedCounts.diff },
      { id: 'DEFICIT', label: 'Kurang', count: scopedCounts.deficit },
      { id: 'SURPLUS', label: 'Lebih', count: scopedCounts.surplus },
    ];
    if (scopedCounts.missing > 0 || wsStockFilter === 'MISSING') {
      base.push({ id: 'MISSING', label: 'Perlu Alasan', count: scopedCounts.missing });
    }
    if (scopedCounts.empty > 0 || wsStockFilter === 'EMPTY') {
      base.push({ id: 'EMPTY', label: 'Input Kosong', count: scopedCounts.empty });
    }
    return base;
  }, [scopedCounts, wsStockFilter]);

  const filteredSortedRows = useMemo(() => {
    const filtered = scopedRows.filter((r) => {
      switch (wsStockFilter) {
        case 'UNVERIFIED':
          return !r.checked;
        case 'VERIFIED':
          return r.checked;
        case 'LOW':
          return r.isOut || r.isLow;
        case 'OUT':
          return r.isOut;
        case 'DIFF':
          return r.diff !== null && r.diff !== 0;
        case 'DEFICIT':
          return r.diff !== null && r.diff < 0;
        case 'SURPLUS':
          return r.diff !== null && r.diff > 0;
        case 'MISSING':
          return r.needsReason;
        case 'EMPTY':
          return !r.parsed.valid;
        case 'ALL':
        default:
          return true;
      }
    });

    return [...filtered].sort((a, b) => {
      switch (wsSort) {
        case 'NAME_ASC':
          return a.product.name.localeCompare(b.product.name, 'id');
        case 'NAME_DESC':
          return b.product.name.localeCompare(a.product.name, 'id');
        case 'STOCK_ASC':
          return (
            a.product.stock - b.product.stock || a.product.name.localeCompare(b.product.name, 'id')
          );
        case 'STOCK_DESC':
          return (
            b.product.stock - a.product.stock || a.product.name.localeCompare(b.product.name, 'id')
          );
        case 'DIFF_ABS_DESC': {
          const da = a.diff !== null ? Math.abs(a.diff) : 999999;
          const db = b.diff !== null ? Math.abs(b.diff) : 999999;
          return db - da || a.product.name.localeCompare(b.product.name, 'id');
        }
        case 'UNVERIFIED_FIRST':
          return (
            Number(a.checked) - Number(b.checked) ||
            safeCategory(a.product.category).localeCompare(safeCategory(b.product.category), 'id') ||
            a.product.name.localeCompare(b.product.name, 'id')
          );
        case 'CATEGORY_ASC':
        default:
          return (
            safeCategory(a.product.category).localeCompare(safeCategory(b.product.category), 'id') ||
            a.product.name.localeCompare(b.product.name, 'id')
          );
      }
    });
  }, [scopedRows, wsStockFilter, wsSort]);

  const groupedRows = useMemo(() => {
    const map = new Map<string, WorksheetRowData[]>();
    for (const r of filteredSortedRows) {
      const cat = safeCategory(r.product.category);
      const list = map.get(cat);
      if (list) list.push(r);
      else map.set(cat, [r]);
    }
    return Array.from(map.entries()).map(([category, rows]) => {
      let checked = 0;
      let diff = 0;
      let low = 0;
      let issue = 0;
      for (const r of rows) {
        if (r.checked) checked++;
        if (r.diff !== null && r.diff !== 0) diff++;
        if (r.isOut || r.isLow) low++;
        if (!r.parsed.valid || r.needsReason) issue++;
      }
      return { category, rows, checked, diff, low, issue };
    });
  }, [filteredSortedRows]);

  const totalWsPages =
    wsPageSize === 0 ? 1 : Math.max(1, Math.ceil(filteredSortedRows.length / wsPageSize));

  const paginatedFlatRows = useMemo(() => {
    if (wsPageSize === 0) return filteredSortedRows;
    const start = (wsPage - 1) * wsPageSize;
    return filteredSortedRows.slice(start, start + wsPageSize);
  }, [filteredSortedRows, wsPage, wsPageSize]);

  // Urutan baris tampil untuk navigasi keyboard Enter / Panah
  const renderedOrderIds = useMemo(() => {
    if (wsViewMode === 'TABLE') {
      return paginatedFlatRows.map((r) => r.product.id);
    }
    const ids: string[] = [];
    for (const group of groupedRows) {
      if (!collapsedCats[group.category]) {
        for (const r of group.rows) ids.push(r.product.id);
      }
    }
    return ids;
  }, [wsViewMode, paginatedFlatRows, groupedRows, collapsedCats]);

  const diffRowsForConfirm = useMemo(
    () => allWorksheetRows.filter((r) => r.diff !== null && r.diff !== 0),
    [allWorksheetRows],
  );

  /* ----------------------------- Row Handlers ------------------------------- */

  const handleInputRef = useCallback((productId: string, el: HTMLInputElement | null) => {
    if (el) {
      inputRefs.current[productId] = el;
    } else {
      delete inputRefs.current[productId];
    }
  }, []);

  const handlePhysicalChange = useCallback(
    (productId: string, value: string, systemStock: number) => {
      const parsed = parsePhysicalInput(value);
      setSheet((prev) => {
        const cur = prev[productId] ?? { physical: String(systemStock), reason: '', checked: false };
        return {
          ...prev,
          [productId]: {
            ...cur,
            physical: value,
            checked: parsed.valid,
          },
        };
      });
    },
    [],
  );

  const handleStep = useCallback((productId: string, delta: number, systemStock: number) => {
    setSheet((prev) => {
      const cur = prev[productId] ?? { physical: String(systemStock), reason: '', checked: false };
      const parsed = parsePhysicalInput(cur.physical);
      const base = parsed.valid && parsed.value !== null ? parsed.value : systemStock;
      const next = Math.max(0, base + delta);
      return {
        ...prev,
        [productId]: {
          ...cur,
          physical: String(next),
          checked: true,
        },
      };
    });
  }, []);

  const handleReasonChange = useCallback(
    (productId: string, value: string, systemStock: number) => {
      setSheet((prev) => {
        const cur = prev[productId] ?? { physical: String(systemStock), reason: '', checked: false };
        return {
          ...prev,
          [productId]: {
            ...cur,
            reason: value,
          },
        };
      });
    },
    [],
  );

  const handleToggleChecked = useCallback((productId: string, systemStock: number) => {
    setSheet((prev) => {
      const cur = prev[productId] ?? { physical: String(systemStock), reason: '', checked: false };
      return {
        ...prev,
        [productId]: {
          ...cur,
          checked: !cur.checked,
        },
      };
    });
  }, []);

  const handleResetRow = useCallback((productId: string, systemStock: number) => {
    setSheet((prev) => ({
      ...prev,
      [productId]: {
        physical: String(systemStock),
        reason: '',
        checked: true,
      },
    }));
  }, []);

  const handleKeyNav = useCallback(
    (productId: string, e: KeyboardEvent<HTMLInputElement>) => {
      if (e.key !== 'Enter' && e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      e.preventDefault();
      const idx = renderedOrderIds.indexOf(productId);
      if (idx === -1) return;
      const nextIdx = e.key === 'ArrowUp' ? idx - 1 : idx + 1;
      const nextId = renderedOrderIds[nextIdx];
      if (!nextId) return;
      const nextEl = getInputElement(inputRefs.current, nextId);
      if (nextEl) {
        nextEl.focus();
        nextEl.select();
      }
    },
    [renderedOrderIds],
  );

  /* ----------------------------- Bulk Actions ------------------------------- */

  function matchRowsToSystem(targetRows: WorksheetRowData[], label: string) {
    if (targetRows.length === 0) return;
    setSheet((prev) => {
      const next: SheetMap = { ...prev };
      for (const r of targetRows) {
        next[r.product.id] = {
          physical: String(r.product.stock),
          reason: '',
          checked: true,
        };
      }
      return next;
    });
    toast.success(`${targetRows.length} produk (${label}) disamakan ke stok sistem`);
  }

  function markRowsVerified(targetRows: WorksheetRowData[], checked: boolean) {
    if (targetRows.length === 0) return;
    setSheet((prev) => {
      const next: SheetMap = { ...prev };
      for (const r of targetRows) {
        const cur = prev[r.product.id] ?? {
          physical: String(r.product.stock),
          reason: '',
          checked: false,
        };
        next[r.product.id] = { ...cur, checked };
      }
      return next;
    });
    toast.success(
      `${targetRows.length} produk ditandai ${checked ? 'sudah dicek' : 'belum dicek'}`,
    );
  }

  function applyBulkMissingReason() {
    const text = bulkReason.trim();
    if (!text) {
      toast.error('Isi alasan massal terlebih dahulu');
      return;
    }
    const targets = allWorksheetRows.filter((r) => r.needsReason);
    if (targets.length === 0) return;
    setSheet((prev) => {
      const next: SheetMap = { ...prev };
      for (const r of targets) {
        const cur = prev[r.product.id] ?? {
          physical: String(r.product.stock),
          reason: '',
          checked: true,
        };
        next[r.product.id] = { ...cur, reason: text };
      }
      return next;
    });
    setBulkReason('');
    toast.success(`Alasan “${text}” diterapkan ke ${targets.length} item selisih`);
  }

  function focusRow(row: WorksheetRowData, targetFilter: WsStatusFilter) {
    setWsQuery('');
    setWsCategory('ALL');
    setWsStockFilter(targetFilter);
    setWsViewMode('GROUPED');
    setWsPage(1);
    const cat = safeCategory(row.product.category);
    setCollapsedCats((prev) => ({ ...prev, [cat]: false }));
    pendingFocusRef.current = row.product.id;
    setFocusTick((t) => t + 1);
  }

  function focusFirstProblem() {
    const invalidRow = allWorksheetRows.find((r) => !r.parsed.valid);
    if (invalidRow) {
      focusRow(invalidRow, 'EMPTY');
      return;
    }
    const missingRow = allWorksheetRows.find((r) => r.needsReason);
    if (missingRow) {
      focusRow(missingRow, 'MISSING');
    }
  }

  function toggleCategoryCollapse(category: string) {
    setCollapsedCats((prev) => ({ ...prev, [category]: !prev[category] }));
  }

  function setAllGroupsCollapsed(collapsed: boolean) {
    const next: CollapsedCatMap = {};
    for (const g of groupedRows) next[g.category] = collapsed;
    setCollapsedCats(next);
  }

  function resetWorksheetFilters() {
    setWsQuery('');
    setWsCategory('ALL');
    setWsStockFilter('ALL');
    setWsSort('CATEGORY_ASC');
  }

  /* ------------------------------ Save / Delete ----------------------------- */

  function handleValidateAndOpenConfirm(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (products.length === 0) {
      toast.error('Tidak ada data produk');
      return;
    }
    if (!opnameCode.trim()) {
      toast.error('Kode berita acara wajib diisi');
      return;
    }
    if (!opnameDate) {
      toast.error('Tanggal audit fisik wajib diisi');
      return;
    }
    const invalidRow = allWorksheetRows.find((r) => !r.parsed.valid);
    if (invalidRow) {
      focusRow(invalidRow, 'EMPTY');
      toast.error(
        invalidRow.parsed.empty
          ? `Stok fisik “${invalidRow.product.name}” belum diisi`
          : `Angka stok fisik “${invalidRow.product.name}” harus bilangan bulat ≥ 0`,
      );
      return;
    }
    const missingRow = allWorksheetRows.find((r) => r.needsReason);
    if (missingRow) {
      focusRow(missingRow, 'MISSING');
      const d = missingRow.diff ?? 0;
      toast.error(
        `Produk “${missingRow.product.name}” berselisih (${d > 0 ? `+${d}` : d}). Wajib isi alasan!`,
      );
      return;
    }
    setConfirmSaveOpen(true);
  }

  async function executeSaveOpname() {
    setSaving(true);
    try {
      const payloadItems = allWorksheetRows.map((r) => ({
        product_id: r.product.id,
        physical_stock: r.parsed.value ?? r.product.stock,
        reason: r.reason.trim() || null,
      }));

      await apiFetch('/api/admin/stock-opname', {
        method: 'POST',
        body: JSON.stringify({
          opname_code: opnameCode.trim(),
          opname_date: opnameDate,
          notes: opnameNotes.trim() || null,
          items: payloadItems,
        }),
      });

      clearStoredDraft();
      setSavedDraft(null);
      setLastAutoSavedAt(null);
      setConfirmSaveOpen(false);
      setModeCreate(false);
      toast.success('Stok Opname berhasil disimpan & stok sistem diperbarui');
      await loadAll(false);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      if (mountedRef.current) setSaving(false);
    }
  }

  async function executeDeleteHistory() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiFetch(`/api/admin/stock-opname/${deleteTarget.id}`, { method: 'DELETE' });
      toast.success(`Arsip “${deleteTarget.opname_code}” berhasil dihapus`);
      if (expandedHistId === deleteTarget.id) setExpandedHistId(null);
      if (detailModal?.id === deleteTarget.id) setDetailModal(null);
      setDeleteTarget(null);
      await loadAll(false);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      if (mountedRef.current) setDeleting(false);
    }
  }

  async function handleCopySummary(rec: OpnameRecord) {
    const text = buildClipboardReport(rec);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(rec.id);
      toast.success('Ringkasan berita acara disalin');
      window.setTimeout(() => {
        if (mountedRef.current) {
          setCopiedId((cur) => (cur === rec.id ? null : cur));
        }
      }, 2200);
    } catch {
      toast.error('Browser menolak akses clipboard');
    }
  }

  const hasActiveWsFilter =
    wsQuery.trim() !== '' || wsCategory !== 'ALL' || wsStockFilter !== 'ALL';

  const problemCount = wsSummary.invalidCount + wsSummary.missingReasonCount;

  /* -------------------------------- Render ---------------------------------- */

  return (
    <MotionConfig reducedMotion="user">
      <div className="container-page min-w-0 space-y-5 pb-32 sm:space-y-6">
        <PageHeader
          title="Stok Opname (Audit Fisik)"
          subtitle="Kelola audit stok menyeluruh, pantau selisih dan barang menipis, serta simpan berita acara resmi secara akurat"
          action={
            modeCreate ? (
              <div className="flex flex-wrap items-center gap-2">
                {lastAutoSavedAt && (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.07] bg-[#F7F8FA] px-3 py-1.5 font-mono text-[11px] font-medium tabular-nums text-slate-600 dark:border-white/[0.08] dark:bg-[#171F28] dark:text-slate-300">
                    <span className="size-1.5 rounded-full bg-emerald-500" />
                    Draf {formatSavedTime(lastAutoSavedAt)}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => setModeCreate(false)}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-black/[0.08] bg-white px-4 py-2 text-xs font-semibold text-[#141A21] transition hover:bg-black/[0.03] active:scale-[0.98] dark:border-white/[0.1] dark:bg-[#141B22] dark:text-white dark:hover:bg-white/[0.06]"
                >
                  <X className="size-3.5" /> Kembali ke Riwayat
                </button>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void loadAll(true)}
                  disabled={refreshing}
                  title="Muat ulang data terbaru"
                  aria-label="Muat ulang data"
                  className="grid size-9 cursor-pointer place-items-center rounded-full border border-black/[0.08] bg-white text-slate-600 transition hover:text-[#141A21] active:scale-95 disabled:opacity-50 dark:border-white/[0.1] dark:bg-[#141B22] dark:text-slate-300 dark:hover:text-white"
                >
                  <RefreshCw className={`size-4 ${refreshing ? 'animate-spin' : ''}`} />
                </button>
                <ExportReportModal
                  title="Form Lembar Kerja Cek Fisik Stok Opname"
                  subtitle="Gunakan lembar ini untuk menghitung stok fisik di rak warung"
                  fileName="form_cek_fisik_opname"
                  columns={[
                    { header: 'Nama Produk', key: 'name' },
                    { header: 'Kategori', key: 'category' },
                    { header: 'Stok Sistem', key: 'system_stock' },
                    { header: 'Status Stok', key: 'status' },
                    { header: 'Hitungan Fisik', key: 'physical' },
                    { header: 'Catatan', key: 'notes' },
                  ]}
                  rows={products.map((p) => ({
                    name: p.name,
                    category: safeCategory(p.category),
                    system_stock: `${p.stock} ${p.unit}`,
                    status: p.stock === 0 ? 'HABIS' : p.stock < LOW_STOCK_THRESHOLD ? 'MENIPIS' : 'Aman',
                    physical: '..........',
                    notes: '',
                  }))}
                />
                <motion.button
                  whileTap={{ scale: 0.97 }}
                  type="button"
                  onClick={() => startNewOpname('ALL')}
                  disabled={products.length === 0}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-[#F5C242] px-4 py-2 text-xs font-bold text-[#141A21] transition hover:-translate-y-0.5 hover:bg-[#E8B32E] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Plus className="size-4" /> Mulai Stok Opname
                </motion.button>
              </div>
            )
          }
        />

        <AnimatePresence mode="wait">
          {modeCreate ? (
            /* ================================================================ */
            /*                        MODE 2: WORKSHEET                         */
            /* ================================================================ */
            <motion.form
              key="mode-create"
              onSubmit={handleValidateAndOpenConfirm}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.28, ease: EASE_SMOOTH }}
              className="space-y-4 sm:space-y-5"
            >
              {/* Banner Peringatan Stok Server Berubah */}
              {wsSummary.driftedCount > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-900 dark:border-amber-400/25 dark:bg-amber-500/10 dark:text-amber-200">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="size-4 shrink-0" />
                    <span>
                      Ada <strong className="font-mono">{wsSummary.driftedCount}</strong> produk
                      yang stok sistemnya berubah sejak draf ini dibuat. Selisih sudah dihitung
                      ulang otomatis terhadap stok terbaru.
                    </span>
                  </div>
                </div>
              )}

              {/* Panel Sesi + Ringkasan Real-Time Terpadu */}
              <div className="overflow-hidden rounded-3xl border border-black/[0.07] bg-white dark:border-white/[0.08] dark:bg-[#141B22]">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-black/[0.06] px-5 py-3.5 dark:border-white/[0.08] sm:px-6">
                  <SectionEyebrow label="Sesi Audit Baru" />
                  <span className="font-mono text-xs font-bold tabular-nums text-[#B8890D] dark:text-[#F5C242]">
                    {wsSummary.checkedCount}/{wsSummary.total} terverifikasi (
                    {wsSummary.progressPct}%)
                  </span>
                </div>

                {/* Progress Bar Halus */}
                <div className="h-1 w-full bg-black/[0.05] dark:bg-white/[0.06]">
                  <motion.div
                    initial={false}
                    animate={{ width: `${wsSummary.progressPct}%` }}
                    transition={{ duration: 0.35, ease: EASE_SMOOTH }}
                    className="h-full bg-[#F5C242]"
                  />
                </div>

                {/* Metadata Sesi */}
                <div className="grid gap-4 border-b border-black/[0.06] p-5 dark:border-white/[0.08] sm:grid-cols-12 sm:p-6">
                  <div className="sm:col-span-4 lg:col-span-3">
                    <label
                      htmlFor="opname-code"
                      className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
                    >
                      Kode Berita Acara *
                    </label>
                    <div className="flex gap-1.5">
                      <input
                        id="opname-code"
                        required
                        className={`${INPUT_BASE_CLS} font-mono font-semibold tabular-nums`}
                        value={opnameCode}
                        onChange={(e) => setOpnameCode(e.target.value)}
                        onKeyDown={preventFormSubmitOnEnter}
                      />
                      <button
                        type="button"
                        title="Buat kode acak baru"
                        aria-label="Buat kode baru"
                        onClick={() =>
                          setOpnameCode(generateOpnameCode(opnameDate || getLocalTodayISO()))
                        }
                        className="grid w-10 shrink-0 cursor-pointer place-items-center rounded-xl border border-black/[0.08] bg-[#F7F8FA] text-slate-600 transition hover:text-[#141A21] active:scale-95 dark:border-white/[0.1] dark:bg-[#171F28] dark:text-slate-300 dark:hover:text-white"
                      >
                        <RefreshCw className="size-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="sm:col-span-4 lg:col-span-3">
                    <label
                      htmlFor="opname-date"
                      className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
                    >
                      Tanggal Audit Fisik *
                    </label>
                    <input
                      id="opname-date"
                      type="date"
                      required
                      className={`${INPUT_BASE_CLS} font-mono tabular-nums`}
                      value={opnameDate}
                      onChange={(e) => setOpnameDate(e.target.value)}
                      onKeyDown={preventFormSubmitOnEnter}
                    />
                  </div>
                  <div className="sm:col-span-4 lg:col-span-6">
                    <label
                      htmlFor="opname-notes"
                      className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
                    >
                      Catatan Umum Audit (Opsional)
                    </label>
                    <input
                      id="opname-notes"
                      className={INPUT_BASE_CLS}
                      placeholder="Contoh: Opname rutin akhir pekan rak depan & gudang"
                      value={opnameNotes}
                      onChange={(e) => setOpnameNotes(e.target.value)}
                      onKeyDown={preventFormSubmitOnEnter}
                    />
                  </div>
                </div>

                {/* KPI Strip Terpadu */}
                <div className="grid grid-cols-2 divide-x divide-y divide-black/[0.06] bg-[#F7F8FA]/70 dark:divide-white/[0.08] dark:bg-[#171F28]/60 sm:grid-cols-3 lg:grid-cols-6 lg:divide-y-0">
                  {[
                    {
                      step: '01',
                      label: 'Total Produk',
                      value: String(wsSummary.total),
                      sub: `${categoryMeta.length} kategori`,
                      valueCls: 'text-[#141A21] dark:text-white',
                      onClick: () => setWsStockFilter('ALL'),
                    },
                    {
                      step: '02',
                      label: 'Belum Dicek',
                      value: String(wsSummary.unverifiedCount),
                      sub: `${wsSummary.checkedCount} selesai`,
                      valueCls:
                        wsSummary.unverifiedCount > 0
                          ? 'text-slate-700 dark:text-slate-200'
                          : 'text-emerald-600 dark:text-emerald-400',
                      onClick: () => setWsStockFilter('UNVERIFIED'),
                    },
                    {
                      step: '03',
                      label: 'Sesuai Sistem',
                      value: String(wsSummary.matchedCount),
                      sub: '0 selisih',
                      valueCls: 'text-emerald-600 dark:text-emerald-400',
                      onClick: () => setWsStockFilter('ALL'),
                    },
                    {
                      step: '04',
                      label: 'Ada Selisih',
                      value: String(wsSummary.diffCount),
                      sub: `${wsSummary.deficitCount} kurang · ${wsSummary.surplusCount} lebih`,
                      valueCls:
                        wsSummary.diffCount > 0
                          ? 'text-[#B8890D] dark:text-[#F5C242]'
                          : 'text-slate-600 dark:text-slate-300',
                      onClick: () => setWsStockFilter('DIFF'),
                    },
                    {
                      step: '05',
                      label: 'Perlu Alasan',
                      value: String(wsSummary.missingReasonCount + wsSummary.invalidCount),
                      sub:
                        wsSummary.invalidCount > 0
                          ? `${wsSummary.invalidCount} input kosong`
                          : 'Wajib sebelum simpan',
                      valueCls:
                        problemCount > 0
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-emerald-600 dark:text-emerald-400',
                      onClick: focusFirstProblem,
                    },
                    {
                      step: '06',
                      label: 'Menipis / Habis',
                      value: String(wsSummary.lowTotalCount),
                      sub: `${wsSummary.outCount} habis`,
                      valueCls:
                        wsSummary.lowTotalCount > 0
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-slate-600 dark:text-slate-300',
                      onClick: () => setWsStockFilter('LOW'),
                    },
                  ].map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      onClick={item.onClick}
                      className="cursor-pointer px-4 py-3.5 text-left transition hover:bg-black/[0.025] dark:hover:bg-white/[0.03]"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                          {item.label}
                        </span>
                        <span className="font-mono text-[10px] tabular-nums text-slate-400 dark:text-slate-500">
                          {item.step}
                        </span>
                      </div>
                      <p className={`mt-1 font-mono text-xl font-bold tabular-nums ${item.valueCls}`}>
                        {item.value}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                        {item.sub}
                      </p>
                    </button>
                  ))}
                </div>
              </div>

              {/* Panel Filter Berlapis & Pengaturan Tampilan */}
              <div className="space-y-3 rounded-3xl border border-black/[0.07] bg-white p-4 dark:border-white/[0.08] dark:bg-[#141B22] sm:p-5">
                {/* Baris 1: Pencarian, Kategori Select, Sortir, Toggle Mode */}
                <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
                  <div className="flex flex-1 flex-col gap-2.5 sm:flex-row">
                    <div className="relative flex-1 sm:max-w-xs">
                      <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        className={`${INPUT_BASE_CLS} pl-10 pr-9`}
                        placeholder="Cari produk, kategori, satuan…"
                        value={wsQuery}
                        onChange={(e) => setWsQuery(e.target.value)}
                        onKeyDown={preventFormSubmitOnEnter}
                      />
                      {wsQuery && (
                        <button
                          type="button"
                          aria-label="Hapus pencarian"
                          onClick={() => setWsQuery('')}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer text-slate-400 hover:text-[#141A21] dark:hover:text-white"
                        >
                          <X className="size-4" />
                        </button>
                      )}
                    </div>

                    <select
                      aria-label="Pilih kategori produk"
                      value={wsCategory}
                      onChange={(e) => setWsCategory(e.target.value)}
                      className={`${INPUT_BASE_CLS} cursor-pointer sm:w-56`}
                    >
                      <option value="ALL">Semua Kategori ({wsSummary.total})</option>
                      {categoryMeta.map((cat) => (
                        <option key={cat.name} value={cat.name}>
                          {cat.name} ({cat.total})
                          {cat.diff > 0 ? ` · ${cat.diff} selisih` : ''}
                        </option>
                      ))}
                    </select>

                    <select
                      aria-label="Urutkan produk"
                      value={wsSort}
                      onChange={(e) => setWsSort(e.target.value as WsSortKey)}
                      className={`${INPUT_BASE_CLS} cursor-pointer sm:w-48`}
                    >
                      <option value="CATEGORY_ASC">Urut: Kategori A–Z</option>
                      <option value="UNVERIFIED_FIRST">Urut: Belum Dicek Dulu</option>
                      <option value="NAME_ASC">Urut: Nama A–Z</option>
                      <option value="NAME_DESC">Urut: Nama Z–A</option>
                      <option value="STOCK_ASC">Urut: Stok Terkecil</option>
                      <option value="STOCK_DESC">Urut: Stok Terbesar</option>
                      <option value="DIFF_ABS_DESC">Urut: Selisih Terbesar</option>
                    </select>
                  </div>

                  {/* Toggle Datar / Grup */}
                  <div className="inline-flex w-fit items-center rounded-full border border-black/[0.07] bg-[#F7F8FA] p-1 dark:border-white/[0.08] dark:bg-[#171F28]">
                    {(
                      [
                        { id: 'GROUPED', label: 'Per Kategori', icon: Layers },
                        { id: 'TABLE', label: 'Tabel Datar', icon: List },
                      ] as const
                    ).map((opt) => {
                      const active = wsViewMode === opt.id;
                      const Icon = opt.icon;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setWsViewMode(opt.id)}
                          className={`relative inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                            active
                              ? 'text-[#141A21]'
                              : 'text-slate-600 hover:text-[#141A21] dark:text-slate-400 dark:hover:text-white'
                          }`}
                        >
                          {active && (
                            <motion.span
                              layoutId="opname-ws-view-pill"
                              transition={PILL_SPRING}
                              className="absolute inset-0 rounded-full bg-[#F5C242]"
                            />
                          )}
                          <Icon className="relative z-10 size-3.5" />
                          <span className="relative z-10">{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Baris 2: Horizontal Scroll Category Chips */}
                {categoryMeta.length > 1 && (
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                    <button
                      type="button"
                      onClick={() => setWsCategory('ALL')}
                      className={`shrink-0 cursor-pointer rounded-full px-3 py-1 text-xs font-semibold transition ${
                        wsCategory === 'ALL'
                          ? 'bg-[#141A21] text-white dark:bg-white dark:text-[#141A21]'
                          : 'border border-black/[0.07] bg-[#F7F8FA] text-slate-600 hover:text-[#141A21] dark:border-white/[0.08] dark:bg-[#171F28] dark:text-slate-300 dark:hover:text-white'
                      }`}
                    >
                      Semua <span className="ml-1 font-mono opacity-75">{wsSummary.total}</span>
                    </button>
                    {categoryMeta.map((cat) => {
                      const active = wsCategory === cat.name;
                      return (
                        <button
                          key={cat.name}
                          type="button"
                          onClick={() => setWsCategory(active ? 'ALL' : cat.name)}
                          className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition ${
                            active
                              ? 'bg-[#141A21] text-white dark:bg-white dark:text-[#141A21]'
                              : 'border border-black/[0.07] bg-[#F7F8FA] text-slate-600 hover:text-[#141A21] dark:border-white/[0.08] dark:bg-[#171F28] dark:text-slate-300 dark:hover:text-white'
                          }`}
                        >
                          <span>{cat.name}</span>
                          <span className="font-mono text-[11px] opacity-70">{cat.total}</span>
                          {cat.issue > 0 ? (
                            <span
                              className="size-1.5 rounded-full bg-rose-500"
                              title="Ada input/alasan belum lengkap"
                            />
                          ) : cat.diff > 0 ? (
                            <span
                              className="size-1.5 rounded-full bg-[#F5C242]"
                              title="Ada selisih"
                            />
                          ) : cat.checked === cat.total ? (
                            <Check className="size-3 text-emerald-500" />
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Baris 3: Pill Filter Status + Aksi Massal */}
                <div className="flex flex-col gap-3 border-t border-black/[0.06] pt-3 dark:border-white/[0.08] xl:flex-row xl:items-center xl:justify-between">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {statusTabs.map((tab) => {
                      const active = wsStockFilter === tab.id;
                      const isAlert = tab.id === 'MISSING' || tab.id === 'EMPTY';
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setWsStockFilter(tab.id)}
                          className={`relative cursor-pointer rounded-full px-3 py-1 text-xs font-semibold transition ${
                            active
                              ? 'text-[#141A21]'
                              : isAlert
                                ? 'bg-rose-500/12 text-rose-700 hover:bg-rose-500/20 dark:bg-rose-500/20 dark:text-rose-300'
                                : 'text-slate-600 hover:bg-black/[0.04] hover:text-[#141A21] dark:text-slate-400 dark:hover:bg-white/[0.06] dark:hover:text-white'
                          }`}
                        >
                          {active && (
                            <motion.span
                              layoutId="opname-ws-status-pill"
                              transition={PILL_SPRING}
                              className="absolute inset-0 rounded-full bg-[#F5C242]"
                            />
                          )}
                          <span className="relative z-10 inline-flex items-center gap-1">
                            {tab.label}
                            <span className="font-mono text-[10px] tabular-nums opacity-75">
                              {tab.count}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Aksi Massal */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {wsViewMode === 'GROUPED' && groupedRows.length > 1 && (
                      <>
                        <button
                          type="button"
                          onClick={() => setAllGroupsCollapsed(false)}
                          className="cursor-pointer rounded-full border border-black/[0.08] px-2.5 py-1 text-[11px] font-semibold text-slate-600 transition hover:text-[#141A21] dark:border-white/[0.1] dark:text-slate-300 dark:hover:text-white"
                        >
                          Buka Semua
                        </button>
                        <button
                          type="button"
                          onClick={() => setAllGroupsCollapsed(true)}
                          className="cursor-pointer rounded-full border border-black/[0.08] px-2.5 py-1 text-[11px] font-semibold text-slate-600 transition hover:text-[#141A21] dark:border-white/[0.1] dark:text-slate-300 dark:hover:text-white"
                        >
                          Tutup Semua
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      disabled={filteredSortedRows.length === 0}
                      onClick={() => markRowsVerified(filteredSortedRows, true)}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-black/[0.08] bg-[#F7F8FA] px-3 py-1 text-[11px] font-semibold text-[#141A21] transition hover:border-[#F5C242] disabled:opacity-40 dark:border-white/[0.1] dark:bg-[#171F28] dark:text-white dark:hover:border-[#F5C242]"
                    >
                      <CheckCheck className="size-3.5 text-emerald-600 dark:text-emerald-400" />
                      Tandai Cek ({filteredSortedRows.length})
                    </button>
                    <button
                      type="button"
                      disabled={filteredSortedRows.length === 0}
                      onClick={() => matchRowsToSystem(filteredSortedRows, 'baris tampil')}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-black/[0.08] bg-[#F7F8FA] px-3 py-1 text-[11px] font-semibold text-[#141A21] transition hover:border-[#F5C242] disabled:opacity-40 dark:border-white/[0.1] dark:bg-[#171F28] dark:text-white dark:hover:border-[#F5C242]"
                    >
                      <RotateCcw className="size-3" /> Samakan Tampil
                    </button>
                    {hasActiveWsFilter && (
                      <button
                        type="button"
                        onClick={resetWorksheetFilters}
                        className="cursor-pointer rounded-full px-2.5 py-1 text-[11px] font-semibold text-rose-600 transition hover:bg-rose-500/10 dark:text-rose-400"
                      >
                        Reset
                      </button>
                    )}
                  </div>
                </div>

                {/* Strip Isi Alasan Massal */}
                <AnimatePresence initial={false}>
                  {wsSummary.missingReasonCount > 0 && (
                    <motion.div
                      initial={{ opacity: 0, y: -6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.2, ease: EASE_SMOOTH }}
                      className="flex flex-col gap-2 rounded-2xl border border-rose-500/25 bg-rose-500/[0.06] p-3 dark:border-rose-400/25 dark:bg-rose-500/[0.09] sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex items-center gap-2 text-xs text-rose-700 dark:text-rose-300">
                        <Sparkles className="size-4 shrink-0" />
                        <span>
                          <strong className="font-mono">{wsSummary.missingReasonCount}</strong>{' '}
                          produk berselisih belum memiliki alasan. Isi massal sekaligus:
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <input
                          type="text"
                          value={bulkReason}
                          onChange={(e) => setBulkReason(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              applyBulkMissingReason();
                            }
                          }}
                          placeholder="Ketik alasan umum…"
                          className="w-44 rounded-full border border-rose-500/30 bg-white px-3 py-1 text-xs text-[#141A21] outline-none focus:border-[#F5C242] dark:bg-[#171F28] dark:text-white"
                        />
                        <button
                          type="button"
                          onClick={applyBulkMissingReason}
                          className="cursor-pointer rounded-full bg-rose-600 px-3 py-1 text-[11px] font-bold text-white transition hover:bg-rose-700"
                        >
                          Terapkan Semua
                        </button>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Tabel Worksheet Produk */}
              <div className="overflow-hidden rounded-3xl border border-black/[0.07] bg-white dark:border-white/[0.08] dark:bg-[#141B22]">
                {/* Hint Keyboard Desktop */}
                <div className="hidden items-center justify-between border-b border-black/[0.06] bg-[#F7F8FA]/80 px-5 py-2 text-[11px] text-slate-500 dark:border-white/[0.08] dark:bg-[#171F28]/70 dark:text-slate-400 sm:flex">
                  <span className="inline-flex items-center gap-1.5">
                    <Filter className="size-3.5" />
                    Menampilkan{' '}
                    <strong className="font-mono text-[#141A21] dark:text-white">
                      {filteredSortedRows.length}
                    </strong>{' '}
                    dari{' '}
                    <strong className="font-mono text-[#141A21] dark:text-white">
                      {wsSummary.total}
                    </strong>{' '}
                    produk
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Keyboard className="size-3.5" />
                    Tekan{' '}
                    <kbd className="rounded border border-black/15 px-1 font-mono text-[10px] dark:border-white/15">
                      Enter
                    </kbd>{' '}
                    /{' '}
                    <kbd className="rounded border border-black/15 px-1 font-mono text-[10px] dark:border-white/15">
                      ↓
                    </kbd>{' '}
                    baris bawah ·{' '}
                    <kbd className="rounded border border-black/15 px-1 font-mono text-[10px] dark:border-white/15">
                      ↑
                    </kbd>{' '}
                    baris atas
                  </span>
                </div>

                {filteredSortedRows.length === 0 ? (
                  <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
                    <div className="grid size-12 place-items-center rounded-2xl bg-[#F7F8FA] text-slate-400 dark:bg-[#171F28] dark:text-slate-500">
                      <Search className="size-5" />
                    </div>
                    <p className="mt-3 font-display text-sm font-bold text-[#141A21] dark:text-white">
                      Tidak ada produk cocok dengan filter
                    </p>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      Coba ubah kata kunci pencarian, kategori, atau tab status.
                    </p>
                    <button
                      type="button"
                      onClick={resetWorksheetFilters}
                      className="mt-4 cursor-pointer rounded-full bg-[#F5C242] px-4 py-1.5 text-xs font-bold text-[#141A21] transition hover:bg-[#E8B32E]"
                    >
                      Reset Semua Filter
                    </button>
                  </div>
                ) : wsViewMode === 'GROUPED' ? (
                  <div className="divide-y divide-black/[0.06] dark:divide-white/[0.08]">
                    {groupedRows.map((group) => {
                      const isCollapsed = Boolean(collapsedCats[group.category]);
                      const pct = Math.round((group.checked / group.rows.length) * 100);
                      return (
                        <div key={group.category}>
                          <div
                            onClick={() => toggleCategoryCollapse(group.category)}
                            role="button"
                            tabIndex={0}
                            aria-expanded={!isCollapsed}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                toggleCategoryCollapse(group.category);
                              }
                            }}
                            className="flex cursor-pointer flex-wrap items-center justify-between gap-3 bg-[#F7F8FA] px-4 py-3 transition hover:bg-black/[0.025] dark:bg-[#171F28] dark:hover:bg-white/[0.03] sm:px-5"
                          >
                            <div className="flex flex-wrap items-center gap-2.5">
                              <ChevronDown
                                className={`size-4 text-slate-500 transition-transform duration-200 dark:text-slate-400 ${
                                  isCollapsed ? '-rotate-90' : 'rotate-0'
                                }`}
                              />
                              <FolderOpen className="size-4 text-[#B8890D] dark:text-[#F5C242]" />
                              <span className="font-display text-sm font-bold tracking-tight text-[#141A21] dark:text-white">
                                {group.category}
                              </span>
                              <span className="rounded-full border border-black/[0.07] bg-white px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-slate-600 dark:border-white/[0.08] dark:bg-[#1E2732] dark:text-slate-300">
                                {group.checked}/{group.rows.length} cek
                              </span>
                              {group.diff > 0 && (
                                <span className="rounded-full bg-[#F5C242]/20 px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-[#8A6608] dark:text-[#F5C242]">
                                  {group.diff} selisih
                                </span>
                              )}
                              {group.low > 0 && (
                                <span className="rounded-full bg-amber-500/12 px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-amber-700 dark:bg-amber-500/20 dark:text-amber-300">
                                  {group.low} menipis
                                </span>
                              )}
                              {group.issue > 0 && (
                                <span className="rounded-full bg-rose-500/12 px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-rose-700 dark:bg-rose-500/20 dark:text-rose-300">
                                  {group.issue} belum lengkap
                                </span>
                              )}
                            </div>

                            <div className="flex items-center gap-3">
                              <div className="hidden h-1.5 w-20 overflow-hidden rounded-full bg-black/[0.08] dark:bg-white/[0.1] sm:block">
                                <div
                                  style={{ width: `${pct}%` }}
                                  className="h-full rounded-full bg-[#F5C242] transition-all duration-300"
                                />
                              </div>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  matchRowsToSystem(group.rows, group.category);
                                }}
                                className="cursor-pointer rounded-full border border-black/[0.08] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#141A21] transition hover:border-[#F5C242] dark:border-white/[0.1] dark:bg-[#1E2732] dark:text-white"
                              >
                                Samakan Kategori
                              </button>
                            </div>
                          </div>

                          <AnimatePresence initial={false}>
                            {!isCollapsed && (
                              <motion.div
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                                exit={{ opacity: 0 }}
                                transition={{ duration: 0.16 }}
                                className="overflow-x-auto"
                              >
                                <table className="w-full min-w-[860px] text-left text-sm">
                                  <thead className="border-y border-black/[0.06] bg-white text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:border-white/[0.06] dark:bg-[#141B22] dark:text-slate-500">
                                    <tr>
                                      <th className="w-14 px-3 py-2 text-center sm:pl-5">Cek</th>
                                      <th className="px-3 py-2">Produk & Kategori</th>
                                      <th className="w-28 px-3 py-2">Status</th>
                                      <th className="w-28 px-3 py-2 text-center">Sistem</th>
                                      <th className="w-48 px-3 py-2 text-center">Stok Fisik *</th>
                                      <th className="w-24 px-3 py-2 text-center">Selisih</th>
                                      <th className="px-3 py-2 sm:pr-5">Alasan / Catatan</th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-black/[0.05] dark:divide-white/[0.06]">
                                    {group.rows.map((r) => (
                                      <WorksheetRow
                                        key={r.product.id}
                                        row={r}
                                        onPhysicalChange={handlePhysicalChange}
                                        onStep={handleStep}
                                        onReasonChange={handleReasonChange}
                                        onToggleChecked={handleToggleChecked}
                                        onResetRow={handleResetRow}
                                        onKeyNav={handleKeyNav}
                                        onInputRef={handleInputRef}
                                      />
                                    ))}
                                  </tbody>
                                </table>
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <>
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[860px] text-left text-sm">
                        <thead className="border-b border-black/[0.06] bg-[#F7F8FA] text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:border-white/[0.08] dark:bg-[#171F28] dark:text-slate-400">
                          <tr>
                            <th className="w-14 px-3 py-3 text-center sm:pl-5">Cek</th>
                            <th className="px-3 py-3">Produk & Kategori</th>
                            <th className="w-28 px-3 py-3">Status</th>
                            <th className="w-28 px-3 py-3 text-center">Sistem</th>
                            <th className="w-48 px-3 py-3 text-center">Stok Fisik *</th>
                            <th className="w-24 px-3 py-3 text-center">Selisih</th>
                            <th className="px-3 py-3 sm:pr-5">Alasan / Catatan</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-black/[0.05] dark:divide-white/[0.06]">
                          {paginatedFlatRows.map((r) => (
                            <WorksheetRow
                              key={r.product.id}
                              row={r}
                              onPhysicalChange={handlePhysicalChange}
                              onStep={handleStep}
                              onReasonChange={handleReasonChange}
                              onToggleChecked={handleToggleChecked}
                              onResetRow={handleResetRow}
                              onKeyNav={handleKeyNav}
                              onInputRef={handleInputRef}
                            />
                          ))}
                        </tbody>
                      </table>
                    </div>

                    {/* Paginasi Tabel Datar */}
                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-black/[0.06] px-5 py-3 text-xs text-slate-500 dark:border-white/[0.08] dark:text-slate-400">
                      <div className="flex items-center gap-2">
                        <span>Per halaman:</span>
                        <select
                          aria-label="Jumlah baris per halaman"
                          value={wsPageSize}
                          onChange={(e) => setWsPageSize(Number(e.target.value))}
                          className="cursor-pointer rounded-lg border border-black/[0.08] bg-white px-2 py-1 font-mono text-xs text-[#141A21] dark:border-white/[0.1] dark:bg-[#171F28] dark:text-white"
                        >
                          <option value={25}>25</option>
                          <option value={50}>50</option>
                          <option value={100}>100</option>
                          <option value={0}>Semua</option>
                        </select>
                      </div>

                      {wsPageSize > 0 && totalWsPages > 1 && (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={wsPage <= 1}
                            onClick={() => setWsPage((p) => Math.max(1, p - 1))}
                            aria-label="Halaman sebelumnya"
                            className="grid size-8 cursor-pointer place-items-center rounded-full border border-black/[0.08] disabled:opacity-40 dark:border-white/[0.1]"
                          >
                            <ChevronLeft className="size-4" />
                          </button>
                          <span className="px-2 font-mono font-semibold tabular-nums text-[#141A21] dark:text-white">
                            {wsPage} / {totalWsPages}
                          </span>
                          <button
                            type="button"
                            disabled={wsPage >= totalWsPages}
                            onClick={() => setWsPage((p) => Math.min(totalWsPages, p + 1))}
                            aria-label="Halaman berikutnya"
                            className="grid size-8 cursor-pointer place-items-center rounded-full border border-black/[0.08] disabled:opacity-40 dark:border-white/[0.1]"
                          >
                            <ChevronRight className="size-4" />
                          </button>
                        </div>
                      )}
                    </div>
                  </>
                )}
              </div>

              {/* Sticky Bottom Action Bar */}
              <div className="sticky bottom-3 z-30 flex flex-col gap-3 rounded-2xl border border-black/[0.08] bg-white/95 px-4 py-3 backdrop-blur-md dark:border-white/[0.1] dark:bg-[#141B22]/95 sm:flex-row sm:items-center sm:justify-between sm:px-5">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                  <span className="font-mono font-bold tabular-nums text-[#141A21] dark:text-white">
                    {wsSummary.checkedCount}/{wsSummary.total}{' '}
                    <span className="font-sans font-normal text-slate-500 dark:text-slate-400">
                      dicek
                    </span>
                  </span>
                  <span className="font-mono font-semibold tabular-nums text-[#B8890D] dark:text-[#F5C242]">
                    {wsSummary.diffCount}{' '}
                    <span className="font-sans font-normal text-slate-500 dark:text-slate-400">
                      selisih
                    </span>
                  </span>
                  <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                    Net:{' '}
                    <strong
                      className={
                        wsSummary.netUnits === 0
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : wsSummary.netUnits < 0
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-sky-600 dark:text-sky-400'
                      }
                    >
                      {wsSummary.netUnits > 0 ? `+${wsSummary.netUnits}` : wsSummary.netUnits}
                    </strong>
                  </span>
                  {problemCount > 0 && (
                    <button
                      type="button"
                      onClick={focusFirstProblem}
                      className="cursor-pointer rounded-full bg-rose-500/12 px-2.5 py-0.5 font-semibold text-rose-700 transition hover:bg-rose-500/20 dark:bg-rose-500/20 dark:text-rose-300"
                    >
                      Fokus Bermasalah ({problemCount})
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={manualSaveDraft}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-black/[0.08] px-3.5 py-2 text-xs font-semibold text-[#141A21] transition hover:bg-black/[0.03] active:scale-[0.98] dark:border-white/[0.1] dark:text-white dark:hover:bg-white/[0.06]"
                  >
                    <Save className="size-3.5" /> Simpan Draf
                  </button>
                  <button
                    type="button"
                    onClick={() => setModeCreate(false)}
                    className="cursor-pointer rounded-full px-3 py-2 text-xs font-semibold text-slate-500 transition hover:text-[#141A21] dark:text-slate-400 dark:hover:text-white"
                  >
                    Tutup
                  </button>
                  <motion.button
                    whileTap={{ scale: 0.97 }}
                    type="submit"
                    disabled={saving}
                    className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-[#F5C242] px-5 py-2 text-xs font-bold text-[#141A21] transition hover:bg-[#E8B32E] disabled:opacity-60"
                  >
                    {saving ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <ClipboardCheck className="size-4" />
                    )}
                    Tinjau & Simpan
                  </motion.button>
                </div>
              </div>
            </motion.form>
          ) : (
            /* ================================================================ */
            /*                    MODE 1: RIWAYAT (TABLE-FIRST)                 */
            /* ================================================================ */
            <motion.div
              key="mode-history"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.28, ease: EASE_SMOOTH }}
              className="space-y-4 sm:space-y-5"
            >
              {/* Banner Pemulihan Draf Tersimpan */}
              <AnimatePresence initial={false}>
                {savedDraft && products.length > 0 && (
                  <motion.div
                    initial={{ opacity: 0, y: -8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.22, ease: EASE_SMOOTH }}
                    className="flex flex-col gap-3 rounded-2xl border border-[#F5C242]/45 bg-[#F5C242]/12 px-4 py-3.5 dark:border-[#F5C242]/30 dark:bg-[#F5C242]/[0.08] sm:flex-row sm:items-center sm:justify-between sm:px-5"
                  >
                    <div className="flex items-start gap-3">
                      <div className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-xl bg-[#F5C242] text-[#141A21]">
                        <History className="size-4" />
                      </div>
                      <div>
                        <p className="font-display text-sm font-bold text-[#141A21] dark:text-white">
                          Ada draf audit belum selesai ({savedDraft.opnameCode})
                        </p>
                        <p className="text-xs text-slate-600 dark:text-slate-300">
                          Terakhir disimpan pukul{' '}
                          <span className="font-mono">
                            {formatSavedTime(savedDraft.savedAt) || '-'}
                          </span>
                          {' · '}Tanggal {formatDateIndo(savedDraft.opnameDate)}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={discardDraft}
                        className="cursor-pointer rounded-full border border-black/[0.08] bg-white/80 px-3.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-white dark:border-white/[0.1] dark:bg-[#171F28] dark:text-slate-300"
                      >
                        Buang Draf
                      </button>
                      <button
                        type="button"
                        onClick={restoreDraft}
                        className="cursor-pointer rounded-full bg-[#F5C242] px-4 py-1.5 text-xs font-bold text-[#141A21] transition hover:bg-[#E8B32E]"
                      >
                        Lanjutkan Draf
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Panel Ringkasan KPI Terpadu + Tren Akurasi */}
              <div className="overflow-hidden rounded-3xl border border-black/[0.07] bg-white dark:border-white/[0.08] dark:bg-[#141B22]">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-black/[0.06] px-5 py-3.5 dark:border-white/[0.08] sm:px-6">
                  <SectionEyebrow label="Ringkasan Audit & Inventaris" />
                  <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                    {historyStats.latestDate
                      ? `Audit terakhir: ${formatDateIndo(historyStats.latestDate)}`
                      : 'Belum ada riwayat audit'}
                  </span>
                </div>

                <div className="grid grid-cols-2 divide-x divide-y divide-black/[0.06] dark:divide-white/[0.08] lg:grid-cols-4 lg:divide-y-0">
                  <div className="p-5 sm:px-6">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        Total Sesi Audit
                      </p>
                      <span className="font-mono text-[10px] tabular-nums text-slate-400">01</span>
                    </div>
                    <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-[#141A21] dark:text-white">
                      {historyStats.totalAudits}
                    </p>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-mono font-semibold text-[#141A21] dark:text-slate-200">
                        {historyStats.totalDiffEvents}
                      </span>{' '}
                      total selisih tercatat
                    </p>
                  </div>

                  <div className="p-5 sm:px-6">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        Akurasi Rata-rata
                      </p>
                      <span className="font-mono text-[10px] tabular-nums text-slate-400">02</span>
                    </div>
                    <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-[#B8890D] dark:text-[#F5C242]">
                      {historyStats.totalAudits > 0
                        ? `${historyStats.avgAccuracy.toFixed(1)}%`
                        : '—'}
                    </p>
                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-black/[0.06] dark:bg-white/[0.08]">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{
                          width: `${historyStats.totalAudits > 0 ? historyStats.avgAccuracy : 0}%`,
                        }}
                        transition={{ duration: 0.55, ease: EASE_SMOOTH }}
                        className="h-full rounded-full bg-[#F5C242]"
                      />
                    </div>
                  </div>

                  <div className="p-5 sm:px-6">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        Produk Terdata
                      </p>
                      <span className="font-mono text-[10px] tabular-nums text-slate-400">03</span>
                    </div>
                    <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-[#141A21] dark:text-white">
                      {inventoryStats.totalProducts}
                    </p>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      Tersebar di{' '}
                      <span className="font-mono font-semibold text-[#141A21] dark:text-slate-200">
                        {inventoryStats.categoryCount}
                      </span>{' '}
                      kategori
                    </p>
                  </div>

                  <div className="flex flex-col justify-between p-5 sm:px-6">
                    <div>
                      <div className="flex items-center justify-between">
                        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                          Stok Perlu Cek
                        </p>
                        <span className="font-mono text-[10px] tabular-nums text-slate-400">
                          04
                        </span>
                      </div>
                      <p
                        className={`mt-2 font-mono text-2xl font-bold tabular-nums ${
                          inventoryStats.lowTotalCount > 0
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-emerald-600 dark:text-emerald-400'
                        }`}
                      >
                        {inventoryStats.lowTotalCount}
                      </p>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        {inventoryStats.outCount} habis · {inventoryStats.lowOnlyCount} menipis
                      </span>
                      {inventoryStats.lowTotalCount > 0 && (
                        <button
                          type="button"
                          onClick={() => startNewOpname('LOW')}
                          className="cursor-pointer text-[11px] font-bold text-[#B8890D] underline-offset-2 hover:underline dark:text-[#F5C242]"
                        >
                          Audit →
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Strip Mini Tren Akurasi (muncul jika >= 2 riwayat) */}
                {trendItems.length >= 2 && (
                  <div className="border-t border-black/[0.06] bg-[#F7F8FA]/70 px-5 py-3.5 dark:border-white/[0.08] dark:bg-[#171F28]/60 sm:px-6">
                    <div className="mb-2.5 flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                        <BarChart3 className="size-3.5 text-[#B8890D] dark:text-[#F5C242]" />
                        Tren Akurasi ({trendItems.length} Audit Terakhir)
                      </span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        Klik batang untuk membuka rincian
                      </span>
                    </div>
                    <div className="flex h-16 items-end gap-2">
                      {trendItems.map(({ rec, accuracy }) => (
                        <button
                          key={rec.id}
                          type="button"
                          onClick={() => setDetailModal(rec)}
                          title={`${rec.opname_code} · ${formatDateIndo(rec.opname_date)} · Akurasi ${accuracy.toFixed(1)}%`}
                          className="group flex flex-1 cursor-pointer flex-col items-center gap-1"
                        >
                          <span className="font-mono text-[10px] font-semibold tabular-nums text-slate-500 opacity-0 transition group-hover:opacity-100 dark:text-slate-400">
                            {accuracy.toFixed(0)}%
                          </span>
                          <div className="flex h-10 w-full items-end overflow-hidden rounded-lg bg-black/[0.05] dark:bg-white/[0.06]">
                            <motion.div
                              initial={{ height: 0 }}
                              animate={{ height: `${Math.max(12, accuracy)}%` }}
                              transition={{ duration: 0.45, ease: EASE_SMOOTH }}
                              className={`w-full rounded-t-md transition-colors ${
                                accuracy >= 99.9
                                  ? 'bg-emerald-500 group-hover:bg-emerald-400'
                                  : accuracy >= 90
                                    ? 'bg-[#F5C242] group-hover:bg-[#E8B32E]'
                                    : 'bg-rose-500 group-hover:bg-rose-400'
                              }`}
                            />
                          </div>
                          <span className="truncate font-mono text-[9px] tabular-nums text-slate-400 dark:text-slate-500">
                            {rec.opname_date.slice(5, 10)}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Panel Tabel Riwayat Stok Opname */}
              <div className="overflow-hidden rounded-3xl border border-black/[0.07] bg-white dark:border-white/[0.08] dark:bg-[#141B22]">
                {/* Toolbar Tabel Riwayat */}
                <div className="flex flex-col gap-3 border-b border-black/[0.06] p-4 dark:border-white/[0.08] sm:p-5 lg:flex-row lg:items-center lg:justify-between">
                  <div className="flex flex-1 flex-col gap-2.5 sm:flex-row sm:items-center">
                    <div className="relative flex-1 sm:max-w-xs">
                      <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        placeholder="Cari kode, catatan, nama produk…"
                        value={histQuery}
                        onChange={(e) => setHistQuery(e.target.value)}
                        className={`${INPUT_BASE_CLS} pl-10 pr-8`}
                      />
                      {histQuery && (
                        <button
                          type="button"
                          aria-label="Hapus pencarian riwayat"
                          onClick={() => setHistQuery('')}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer text-slate-400 hover:text-[#141A21] dark:hover:text-white"
                        >
                          <X className="size-4" />
                        </button>
                      )}
                    </div>

                    {availableMonths.length > 1 && (
                      <select
                        aria-label="Filter bulan audit"
                        value={histMonth}
                        onChange={(e) => setHistMonth(e.target.value)}
                        className={`${INPUT_BASE_CLS} cursor-pointer sm:w-40`}
                      >
                        <option value="ALL">Semua Bulan</option>
                        {availableMonths.map((m) => (
                          <option key={m} value={m}>
                            {formatMonthIndo(m)}
                          </option>
                        ))}
                      </select>
                    )}

                    <select
                      aria-label="Urutkan riwayat"
                      value={histSort}
                      onChange={(e) => setHistSort(e.target.value as HistorySortKey)}
                      className={`${INPUT_BASE_CLS} cursor-pointer sm:w-44`}
                    >
                      <option value="DATE_DESC">Urut: Terbaru</option>
                      <option value="DATE_ASC">Urut: Terlama</option>
                      <option value="DIFF_DESC">Urut: Selisih Terbanyak</option>
                      <option value="ACCURACY_ASC">Urut: Akurasi Terendah</option>
                    </select>
                  </div>

                  <div className="inline-flex w-fit items-center gap-1 rounded-full border border-black/[0.07] bg-[#F7F8FA] p-1 dark:border-white/[0.08] dark:bg-[#171F28]">
                    {(
                      [
                        { id: 'ALL', label: 'Semua' },
                        { id: 'MATCHED', label: 'Sesuai 100%' },
                        { id: 'DIFF', label: 'Ada Selisih' },
                      ] as const
                    ).map((tab) => {
                      const active = histStatus === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setHistStatus(tab.id)}
                          className={`relative cursor-pointer rounded-full px-3.5 py-1 text-xs font-semibold transition ${
                            active
                              ? 'text-[#141A21]'
                              : 'text-slate-600 hover:text-[#141A21] dark:text-slate-400 dark:hover:text-white'
                          }`}
                        >
                          {active && (
                            <motion.span
                              layoutId="opname-history-status-pill"
                              transition={PILL_SPRING}
                              className="absolute inset-0 rounded-full bg-[#F5C242]"
                            />
                          )}
                          <span className="relative z-10">{tab.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Isi Tabel Riwayat */}
                {history === null ? (
                  <div className="grid place-items-center py-24 text-slate-400">
                    <Loader2 className="size-7 animate-spin text-[#F5C242]" />
                  </div>
                ) : history.length === 0 ? (
                  <div className="flex flex-col items-center justify-center px-6 py-20 text-center">
                    <div className="grid size-14 place-items-center rounded-2xl bg-[#F7F8FA] text-slate-400 dark:bg-[#171F28] dark:text-slate-500">
                      <PackageX className="size-6" />
                    </div>
                    <h3 className="mt-4 font-display text-base font-bold text-[#141A21] dark:text-white">
                      Belum ada riwayat stok opname
                    </h3>
                    <p className="mt-1 max-w-sm text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                      Mulai audit fisik pertama untuk mencocokkan stok rak dengan sistem dan
                      membuat berita acara resmi secara otomatis.
                    </p>
                    <button
                      type="button"
                      onClick={() => startNewOpname('ALL')}
                      disabled={products.length === 0}
                      className="mt-5 inline-flex cursor-pointer items-center gap-2 rounded-full bg-[#F5C242] px-5 py-2 text-xs font-bold text-[#141A21] transition hover:bg-[#E8B32E] disabled:opacity-50"
                    >
                      <Plus className="size-4" /> Mulai Stok Opname Pertama
                    </button>
                  </div>
                ) : filteredHistory.length === 0 ? (
                  <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
                    <p className="font-display text-sm font-bold text-[#141A21] dark:text-white">
                      Tidak ada arsip yang cocok
                    </p>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      Ubah filter status, bulan, atau kata kunci pencarian.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setHistQuery('');
                        setHistStatus('ALL');
                        setHistMonth('ALL');
                      }}
                      className="mt-4 cursor-pointer rounded-full border border-black/[0.08] px-4 py-1.5 text-xs font-semibold text-[#141A21] transition hover:bg-black/[0.03] dark:border-white/[0.1] dark:text-white dark:hover:bg-white/[0.06]"
                    >
                      Reset Filter Riwayat
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[820px] text-left text-sm">
                        <thead className="border-b border-black/[0.06] bg-[#F7F8FA] text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:border-white/[0.08] dark:bg-[#171F28] dark:text-slate-400">
                          <tr>
                            <th className="w-10 px-3 py-3 sm:pl-5" aria-label="Buka pratinjau" />
                            <th className="px-3 py-3">Kode & Tanggal</th>
                            <th className="px-3 py-3">Catatan</th>
                            <th className="w-44 px-3 py-3">Status & Akurasi</th>
                            <th className="w-28 px-3 py-3 text-center">Diperiksa</th>
                            <th className="w-28 px-3 py-3 text-center">Delta Unit</th>
                            <th className="px-4 py-3 text-right sm:pr-5">Aksi</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-black/[0.06] dark:divide-white/[0.07]">
                          {paginatedHistory.map((rec) => {
                            const items = rec.stock_opname_items ?? [];
                            const diffItems = items.filter((it) => it.difference !== 0);
                            const accuracy = computeAccuracy(
                              rec.total_checked,
                              rec.total_diff_items,
                            );
                            const { netUnits, deficitUnits, surplusUnits } =
                              computeRecordUnitStats(rec);
                            const isExpanded = expandedHistId === rec.id;

                            return (
                              <HistoryRowGroup
                                key={rec.id}
                                record={rec}
                                items={items}
                                diffItems={diffItems}
                                accuracy={accuracy}
                                netUnits={netUnits}
                                deficitUnits={deficitUnits}
                                surplusUnits={surplusUnits}
                                isExpanded={isExpanded}
                                onToggle={() =>
                                  setExpandedHistId((cur) => (cur === rec.id ? null : rec.id))
                                }
                                onOpenDetail={() => setDetailModal(rec)}
                                onRequestDelete={() => setDeleteTarget(rec)}
                                onCopy={() => void handleCopySummary(rec)}
                                copied={copiedId === rec.id}
                              />
                            );
                          })}
                        </tbody>
                      </table>
                    </div>

                    {/* Footer Tabel Riwayat */}
                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-black/[0.06] px-5 py-3 text-xs text-slate-500 dark:border-white/[0.08] dark:text-slate-400">
                      <span>
                        Menampilkan{' '}
                        <strong className="font-mono text-[#141A21] dark:text-white">
                          {paginatedHistory.length}
                        </strong>{' '}
                        dari{' '}
                        <strong className="font-mono text-[#141A21] dark:text-white">
                          {filteredHistory.length}
                        </strong>{' '}
                        arsip
                      </span>

                      {totalHistPages > 1 && (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={histPage <= 1}
                            onClick={() => setHistPage((p) => Math.max(1, p - 1))}
                            aria-label="Halaman riwayat sebelumnya"
                            className="grid size-8 cursor-pointer place-items-center rounded-full border border-black/[0.08] disabled:opacity-40 dark:border-white/[0.1]"
                          >
                            <ChevronLeft className="size-4" />
                          </button>
                          <span className="px-2 font-mono font-semibold tabular-nums text-[#141A21] dark:text-white">
                            {histPage} / {totalHistPages}
                          </span>
                          <button
                            type="button"
                            disabled={histPage >= totalHistPages}
                            onClick={() => setHistPage((p) => Math.min(totalHistPages, p + 1))}
                            aria-label="Halaman riwayat berikutnya"
                            className="grid size-8 cursor-pointer place-items-center rounded-full border border-black/[0.08] disabled:opacity-40 dark:border-white/[0.1]"
                          >
                            <ChevronRight className="size-4" />
                          </button>
                        </div>
                      )}
                    </div>
                  </>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Modals */}
        <OpnameDetailModal
          record={detailModal}
          onClose={() => setDetailModal(null)}
          onCopy={handleCopySummary}
          copiedId={copiedId}
        />

        <ConfirmSaveModal
          open={confirmSaveOpen}
          saving={saving}
          opnameCode={opnameCode}
          opnameDate={opnameDate}
          opnameNotes={opnameNotes}
          totalCount={allWorksheetRows.length}
          diffRows={diffRowsForConfirm}
          unverifiedCount={wsSummary.unverifiedCount}
          onClose={() => setConfirmSaveOpen(false)}
          onConfirm={executeSaveOpname}
        />

        <ConfirmDeleteModal
          record={deleteTarget}
          deleting={deleting}
          onClose={() => setDeleteTarget(null)}
          onConfirm={executeDeleteHistory}
        />
      </div>
    </MotionConfig>
  );
}