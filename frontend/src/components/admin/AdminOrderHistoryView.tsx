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
  ArrowLeftRight,
  BarChart3,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  FileSpreadsheet,
  FileText,
  Inbox,
  Loader2,
  RefreshCw,
  RotateCcw,
  Search,
  ShoppingBag,
  Store,
  TrendingUp,
  Truck,
  X,
} from 'lucide-react';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { apiFetch, errorMessage } from '@/lib/api';
import { exportOrdersExcel, exportOrdersPdf } from '@/lib/exportReports';
import { formatDate, formatRupiah, orderCode } from '@/lib/format';
import { ORDER_STATUS, paymentLabel } from '@/lib/constants';
import type { Order, OrderStatus } from '@/lib/types';

type OrderRow = Order & {
  total_price?: number | string | null;
  customer_name?: string | null;
  profiles?: { full_name?: string | null } | null;
};

type SortOption = 'newest' | 'oldest' | 'highest' | 'lowest';
type DatePreset = 'all' | 'today' | '7d' | '30d' | 'custom';
type ExportTarget = 'excel' | 'pdf';

const EASE_OUT = [0.22, 1, 0.36, 1] as const;
const PILL_SPRING = { type: 'spring', stiffness: 460, damping: 36 } as const;
const PAGE_SIZE_OPTIONS = [12, 24, 48] as const;

const DATE_PRESETS: ReadonlyArray<{ id: Exclude<DatePreset, 'custom'>; label: string }> = [
  { id: 'all', label: 'Semua Waktu' },
  { id: 'today', label: 'Hari Ini' },
  { id: '7d', label: '7 Hari' },
  { id: '30d', label: '30 Hari' },
];

const SORT_OPTIONS: ReadonlyArray<{ value: SortOption; label: string }> = [
  { value: 'newest', label: 'Terbaru' },
  { value: 'oldest', label: 'Terlama' },
  { value: 'highest', label: 'Nominal tertinggi' },
  { value: 'lowest', label: 'Nominal terendah' },
];

function getOrderTotal(o: Order): number {
  const row = o as OrderRow;
  const raw = Number(row.total_price ?? o.total_amount ?? 0);
  return Number.isFinite(raw) ? raw : 0;
}

function getCustomerName(o: Order): string {
  const row = o as OrderRow;
  const name = (row.customer_name || row.profiles?.full_name || '').trim();
  return name || 'Pelanggan';
}

function getOrderDateKey(o: Order): string {
  return typeof o.created_at === 'string' ? o.created_at.slice(0, 10) : '';
}

function getOrderTimestamp(o: Order): number {
  if (typeof o.created_at !== 'string' || !o.created_at) return 0;
  const ts = Date.parse(o.created_at);
  return Number.isFinite(ts) ? ts : 0;
}

function getDeliveryInfo(o: Order): { label: string; isPickup: boolean } {
  if (o.delivery_method === 'pickup') {
    return { label: 'Ambil di Warung', isPickup: true };
  }
  const km = Number(o.distance_km ?? 0);
  const safeKm = Number.isFinite(km) && km > 0 ? km : 0;
  return { label: `Diantar (${safeKm} km)`, isPickup: false };
}

function toLocalIsoDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function HistorySkeleton() {
  return (
    <div
      className="container-page space-y-5 py-6 pb-28 sm:space-y-6 sm:py-8 lg:pb-12"
      aria-busy="true"
      aria-label="Memuat riwayat pesanan"
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2.5">
          <div className="h-3.5 w-32 animate-pulse rounded-full bg-slate-200 dark:bg-[#1E2732]" />
          <div className="h-8 w-56 animate-pulse rounded-xl bg-slate-200 dark:bg-[#1E2732]" />
          <div className="h-4 w-72 max-w-full animate-pulse rounded-lg bg-slate-200/80 dark:bg-[#171F28]" />
        </div>
        <div className="flex gap-2">
          <div className="size-10 animate-pulse rounded-full bg-slate-200 dark:bg-[#1E2732]" />
          <div className="h-10 w-32 animate-pulse rounded-full bg-slate-200 dark:bg-[#1E2732]" />
          <div className="h-10 w-28 animate-pulse rounded-full bg-slate-200 dark:bg-[#1E2732]" />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {[0, 1, 2, 3].map((idx) => (
          <div
            key={idx}
            className="rounded-2xl border border-black/[0.06] bg-white p-4 dark:border-white/[0.08] dark:bg-[#141B22]"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-2">
                <div className="h-3 w-20 animate-pulse rounded bg-slate-200 dark:bg-[#1E2732]" />
                <div className="h-6 w-24 animate-pulse rounded-lg bg-slate-200 dark:bg-[#1E2732]" />
                <div className="h-3 w-16 animate-pulse rounded bg-slate-200/70 dark:bg-[#171F28]" />
              </div>
              <div className="size-9 animate-pulse rounded-xl bg-slate-200 dark:bg-[#1E2732]" />
            </div>
          </div>
        ))}
      </div>

      <div className="rounded-3xl border border-black/[0.06] bg-white p-4 sm:p-5 dark:border-white/[0.08] dark:bg-[#141B22]">
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
          <div className="h-10 animate-pulse rounded-2xl bg-[#F7F8FA] lg:col-span-4 dark:bg-[#171F28]" />
          <div className="h-10 animate-pulse rounded-2xl bg-[#F7F8FA] lg:col-span-5 dark:bg-[#171F28]" />
          <div className="h-10 animate-pulse rounded-2xl bg-[#F7F8FA] lg:col-span-3 dark:bg-[#171F28]" />
        </div>
        <div className="mt-4 flex gap-2 overflow-hidden">
          {[0, 1, 2, 3, 4].map((idx) => (
            <div
              key={idx}
              className="h-8 w-24 shrink-0 animate-pulse rounded-full bg-[#F7F8FA] dark:bg-[#171F28]"
            />
          ))}
        </div>
      </div>

      <div className="overflow-hidden rounded-3xl border border-black/[0.06] bg-white dark:border-white/[0.08] dark:bg-[#141B22]">
        <div className="h-11 border-b border-black/[0.06] bg-[#F7F8FA]/80 dark:border-white/[0.08] dark:bg-[#171F28]" />
        <div className="divide-y divide-black/[0.06] dark:divide-white/[0.08]">
          {[0, 1, 2, 3, 4].map((idx) => (
            <div key={idx} className="flex items-center justify-between gap-4 px-5 py-4">
              <div className="h-4 w-24 animate-pulse rounded bg-slate-200 dark:bg-[#1E2732]" />
              <div className="hidden h-4 w-28 animate-pulse rounded bg-slate-200/80 sm:block dark:bg-[#171F28]" />
              <div className="h-4 w-32 animate-pulse rounded bg-slate-200 dark:bg-[#1E2732]" />
              <div className="h-5 w-20 animate-pulse rounded-full bg-slate-200/80 dark:bg-[#171F28]" />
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
  helper: string;
  valueKey: string;
  icon: ComponentType<{ className?: string }>;
  tone: 'neutral' | 'success' | 'accent' | 'info';
  index: number;
}

const KPI_ICON_TONES: Record<KpiCardProps['tone'], string> = {
  neutral: 'bg-[#F7F8FA] text-slate-600 dark:bg-[#1E2732] dark:text-slate-300',
  success: 'bg-emerald-500/10 text-emerald-600 dark:bg-emerald-400/10 dark:text-emerald-400',
  accent: 'bg-[#F5C242]/15 text-[#B8890D] dark:bg-[#F5C242]/15 dark:text-[#F5C242]',
  info: 'bg-sky-500/10 text-sky-600 dark:bg-sky-400/10 dark:text-sky-400',
};

function KpiCard({ label, value, helper, valueKey, icon: Icon, tone, index }: KpiCardProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.38, delay: 0.04 + index * 0.045, ease: EASE_OUT }}
      className="rounded-2xl border border-black/[0.06] bg-white p-4 transition-transform duration-200 hover:-translate-y-0.5 dark:border-white/[0.08] dark:bg-[#141B22]"
    >
      <div className="flex items-start justify-between gap-2.5">
        <div className="min-w-0 space-y-1">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400">
            {label}
          </p>
          <motion.p
            key={valueKey}
            initial={{ opacity: 0.45, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.22, ease: EASE_OUT }}
            className={`truncate font-mono text-base font-bold tabular-nums sm:text-xl ${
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
    </motion.div>
  );
}

interface CopyCodeButtonProps {
  code: string;
  copied: boolean;
  onCopy: (code: string) => void;
}

function CopyCodeButton({ code, copied, onCopy }: CopyCodeButtonProps) {
  return (
    <motion.button
      type="button"
      whileTap={{ scale: 0.96 }}
      onClick={(e) => {
        e.stopPropagation();
        onCopy(code);
      }}
      title={copied ? 'Kode tersalin' : 'Salin kode pesanan'}
      aria-label={copied ? `Kode ${code} tersalin` : `Salin kode pesanan ${code}`}
      className="group inline-flex cursor-pointer items-center gap-1.5 rounded-lg py-0.5 pr-1 font-mono text-xs font-bold tabular-nums text-[#B8890D] transition-colors hover:text-[#141A21] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C242]/60 sm:text-sm dark:text-[#F5C242] dark:hover:text-white"
    >
      <span>{code}</span>
      <span className="grid size-5 place-items-center rounded-md bg-[#F7F8FA] text-slate-500 transition-colors group-hover:bg-[#F5C242]/20 group-hover:text-[#141A21] dark:bg-[#1E2732] dark:text-slate-400 dark:group-hover:bg-[#F5C242]/20 dark:group-hover:text-[#F5C242]">
        <AnimatePresence mode="wait" initial={false}>
          {copied ? (
            <motion.span
              key="check"
              initial={{ scale: 0.6, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.6, opacity: 0 }}
              transition={{ duration: 0.16, ease: EASE_OUT }}
            >
              <Check className="size-3 text-emerald-600 dark:text-emerald-400" />
            </motion.span>
          ) : (
            <motion.span
              key="copy"
              initial={{ scale: 0.6, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.6, opacity: 0 }}
              transition={{ duration: 0.16, ease: EASE_OUT }}
            >
              <Copy className="size-3" />
            </motion.span>
          )}
        </AnimatePresence>
      </span>
    </motion.button>
  );
}

interface OrderRowProps {
  order: Order;
  index: number;
  copiedCode: string | null;
  onCopy: (code: string) => void;
}

function OrderMobileCard({ order, index, copiedCode, onCopy }: OrderRowProps) {
  const code = orderCode(order.id);
  const delivery = getDeliveryInfo(order);
  const DeliveryIcon = delivery.isPickup ? Store : Truck;

  return (
    <motion.article
      layout="position"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, delay: Math.min(index * 0.03, 0.18), ease: EASE_OUT }}
      className="rounded-2xl border border-black/[0.06] bg-[#F7F8FA]/80 p-3.5 transition-colors hover:border-black/[0.12] dark:border-white/[0.08] dark:bg-[#171F28] dark:hover:border-white/[0.14]"
    >
      <div className="flex items-start justify-between gap-2">
        <CopyCodeButton code={code} copied={copiedCode === code} onCopy={onCopy} />
        <StatusBadge status={order.status} />
      </div>

      <div className="mt-2.5 flex items-baseline justify-between gap-3">
        <p className="truncate font-display text-sm font-bold tracking-tight text-[#141A21] dark:text-white">
          {getCustomerName(order)}
        </p>
        <p className="shrink-0 text-[11px] text-slate-500 dark:text-slate-400">
          {order.created_at ? formatDate(order.created_at) : '-'}
        </p>
      </div>

      <div className="mt-3 flex items-center justify-between gap-2 border-t border-black/[0.06] pt-2.5 dark:border-white/[0.08]">
        <div className="flex min-w-0 flex-wrap items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-400">
          <span className="inline-flex items-center gap-1 rounded-full border border-black/[0.06] bg-white px-2 py-0.5 dark:border-white/[0.08] dark:bg-[#1E2732]">
            <DeliveryIcon className="size-3 shrink-0" />
            <span className="truncate">{delivery.label}</span>
          </span>
          <span className="inline-flex items-center rounded-full border border-black/[0.06] bg-white px-2 py-0.5 dark:border-white/[0.08] dark:bg-[#1E2732]">
            {paymentLabel(order.payment_method)}
          </span>
        </div>

        <p className="shrink-0 font-mono text-sm font-bold tabular-nums text-[#141A21] dark:text-white">
          {formatRupiah(getOrderTotal(order))}
        </p>
      </div>
    </motion.article>
  );
}

function OrderTableRow({ order, index, copiedCode, onCopy }: OrderRowProps) {
  const code = orderCode(order.id);
  const delivery = getDeliveryInfo(order);
  const DeliveryIcon = delivery.isPickup ? Store : Truck;

  return (
    <motion.tr
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.24, delay: Math.min(index * 0.022, 0.16), ease: EASE_OUT }}
      className="transition-colors hover:bg-[#F7F8FA]/80 dark:hover:bg-[#171F28]/70"
    >
      <td className="whitespace-nowrap px-4 py-3.5 sm:px-5">
        <CopyCodeButton code={code} copied={copiedCode === code} onCopy={onCopy} />
      </td>
      <td className="whitespace-nowrap px-4 py-3.5 text-slate-500 dark:text-slate-400">
        {order.created_at ? formatDate(order.created_at) : '-'}
      </td>
      <td className="px-4 py-3.5 font-display font-bold tracking-tight text-[#141A21] dark:text-white">
        {getCustomerName(order)}
      </td>
      <td className="whitespace-nowrap px-4 py-3.5 text-slate-600 dark:text-slate-400">
        <span className="inline-flex items-center gap-1.5">
          <DeliveryIcon className="size-3.5 shrink-0 text-slate-400 dark:text-slate-500" />
          <span>{delivery.label}</span>
        </span>
      </td>
      <td className="whitespace-nowrap px-4 py-3.5 text-slate-600 dark:text-slate-400">
        {paymentLabel(order.payment_method)}
      </td>
      <td className="whitespace-nowrap px-4 py-3.5 text-right font-mono font-bold tabular-nums text-[#141A21] dark:text-white">
        {formatRupiah(getOrderTotal(order))}
      </td>
      <td className="whitespace-nowrap px-4 py-3.5 sm:px-5">
        <StatusBadge status={order.status} />
      </td>
    </motion.tr>
  );
}

export function AdminOrderHistoryView() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [exporting, setExporting] = useState<ExportTarget | null>(null);
  const [exported, setExported] = useState<ExportTarget | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | OrderStatus>('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [datePreset, setDatePreset] = useState<DatePreset>('all');
  const [sortBy, setSortBy] = useState<SortOption>('newest');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(12);

  const searchId = useId();
  const startDateId = useId();
  const endDateId = useId();
  const sortId = useId();
  const pageSizeId = useId();

  const mountedRef = useRef(true);
  const requestIdRef = useRef(0);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const exportTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      if (exportTimerRef.current) clearTimeout(exportTimerRef.current);
    };
  }, []);

  useEffect(() => {
    let active = true;
    const reqId = ++requestIdRef.current;

    (async () => {
      try {
        const data = await apiFetch<Order[]>('/api/admin/orders');
        if (!active || reqId !== requestIdRef.current) return;
        setOrders(Array.isArray(data) ? data : []);
      } catch (e) {
        if (!active || reqId !== requestIdRef.current) return;
        setError(errorMessage(e));
      } finally {
        if (!active || reqId !== requestIdRef.current) return;
        setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  const handleRefresh = useCallback(async () => {
    const reqId = ++requestIdRef.current;
    setRefreshing(true);
    setError(null);
    try {
      const data = await apiFetch<Order[]>('/api/admin/orders');
      if (!mountedRef.current || reqId !== requestIdRef.current) return;
      setOrders(Array.isArray(data) ? data : []);
    } catch (e) {
      if (!mountedRef.current || reqId !== requestIdRef.current) return;
      setError(errorMessage(e));
    } finally {
      if (!mountedRef.current || reqId !== requestIdRef.current) return;
      setRefreshing(false);
    }
  }, []);

  const statusOptions = useMemo(
    () =>
      Object.entries(ORDER_STATUS) as Array<
        [OrderStatus, (typeof ORDER_STATUS)[OrderStatus]]
      >,
    []
  );

  const isDateRangeInvalid = Boolean(startDate && endDate && startDate > endDate);

  const ordersMatchingSearchAndDate = useMemo(() => {
    if (isDateRangeInvalid) return [];
    const q = query.trim().toLowerCase();
    return orders.filter((o) => {
      const dateKey = getOrderDateKey(o);
      if (startDate && (!dateKey || dateKey < startDate)) return false;
      if (endDate && (!dateKey || dateKey > endDate)) return false;
      if (q) {
        const code = orderCode(o.id).toLowerCase();
        const name = getCustomerName(o).toLowerCase();
        const payment = paymentLabel(o.payment_method).toLowerCase();
        return code.includes(q) || name.includes(q) || payment.includes(q);
      }
      return true;
    });
  }, [orders, query, startDate, endDate, isDateRangeInvalid]);

  const statusCounts = useMemo(() => {
    const counts: Record<string, number> = { all: ordersMatchingSearchAndDate.length };
    for (const o of ordersMatchingSearchAndDate) {
      counts[o.status] = (counts[o.status] ?? 0) + 1;
    }
    return counts;
  }, [ordersMatchingSearchAndDate]);

  const filtered = useMemo(() => {
    const byStatus =
      statusFilter === 'all'
        ? ordersMatchingSearchAndDate
        : ordersMatchingSearchAndDate.filter((o) => o.status === statusFilter);

    const sorted = [...byStatus];
    sorted.sort((a, b) => {
      if (sortBy === 'newest') return getOrderTimestamp(b) - getOrderTimestamp(a);
      if (sortBy === 'oldest') return getOrderTimestamp(a) - getOrderTimestamp(b);
      if (sortBy === 'highest') return getOrderTotal(b) - getOrderTotal(a);
      return getOrderTotal(a) - getOrderTotal(b);
    });
    return sorted;
  }, [ordersMatchingSearchAndDate, statusFilter, sortBy]);

  const summary = useMemo(() => {
    let completed = 0;
    let cancelled = 0;
    let validCount = 0;
    let revenue = 0;

    for (const o of filtered) {
      if (o.status === 'completed') completed += 1;
      if (o.status === 'cancelled') {
        cancelled += 1;
      } else {
        validCount += 1;
        revenue += getOrderTotal(o);
      }
    }

    const total = filtered.length;
    const completionRate = total > 0 ? Math.round((completed / total) * 100) : 0;
    const avgOrder = validCount > 0 ? Math.round(revenue / validCount) : 0;

    return { total, completed, cancelled, validCount, revenue, completionRate, avgOrder };
  }, [filtered]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const startIndex = (safePage - 1) * pageSize;
  const paginatedOrders = useMemo(
    () => filtered.slice(startIndex, startIndex + pageSize),
    [filtered, startIndex, pageSize]
  );

  const hasActiveFilter =
    query.trim().length > 0 || statusFilter !== 'all' || Boolean(startDate) || Boolean(endDate);

  const activeStatusLabel =
    statusFilter === 'all'
      ? 'Semua Status'
      : ORDER_STATUS[statusFilter]?.label ?? statusFilter;

  const filterLabel = `${activeStatusLabel}${
    startDate || endDate ? ` (${startDate || 'awal'} s/d ${endDate || 'sekarang'})` : ''
  }`;

  const applyDatePreset = useCallback((preset: Exclude<DatePreset, 'custom'>) => {
    setDatePreset(preset);
    setPage(1);
    if (preset === 'all') {
      setStartDate('');
      setEndDate('');
      return;
    }
    const today = new Date();
    const end = toLocalIsoDate(today);
    const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    if (preset === '7d') start.setDate(start.getDate() - 6);
    if (preset === '30d') start.setDate(start.getDate() - 29);
    setStartDate(toLocalIsoDate(start));
    setEndDate(end);
  }, []);

  const handleResetFilters = useCallback(() => {
    setQuery('');
    setStatusFilter('all');
    setStartDate('');
    setEndDate('');
    setDatePreset('all');
    setSortBy('newest');
    setPage(1);
  }, []);

  const handleSwapDates = useCallback(() => {
    setStartDate(endDate);
    setEndDate(startDate);
    setDatePreset('custom');
    setPage(1);
  }, [startDate, endDate]);

  const handleCopyCode = useCallback(async (code: string) => {
    try {
      if (typeof navigator === 'undefined' || !navigator.clipboard?.writeText) {
        return;
      }
      await navigator.clipboard.writeText(code);
      if (!mountedRef.current) return;
      setCopiedCode(code);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => {
        if (mountedRef.current) setCopiedCode(null);
      }, 1600);
    } catch {
      // Clipboard mungkin diblokir browser; abaikan tanpa memutus interaksi
    }
  }, []);

  const handleExport = useCallback(
    async (target: ExportTarget) => {
      if (filtered.length === 0 || exporting !== null) return;
      setExporting(target);
      setExportError(null);
      setExported(null);
      try {
        if (target === 'excel') {
          await Promise.resolve(exportOrdersExcel(filtered, filterLabel));
        } else {
          await Promise.resolve(exportOrdersPdf(filtered, filterLabel));
        }
        if (!mountedRef.current) return;
        setExported(target);
        if (exportTimerRef.current) clearTimeout(exportTimerRef.current);
        exportTimerRef.current = setTimeout(() => {
          if (mountedRef.current) setExported(null);
        }, 1800);
      } catch (e) {
        if (!mountedRef.current) return;
        setExportError(`Gagal mengekspor ${target === 'excel' ? 'Excel' : 'PDF'}: ${errorMessage(e)}`);
      } finally {
        if (!mountedRef.current) return;
        setExporting(null);
      }
    },
    [exporting, filtered, filterLabel]
  );

  if (loading) {
    return <HistorySkeleton />;
  }

  const contentViewKey = isDateRangeInvalid
    ? 'invalid-date'
    : filtered.length === 0
      ? 'empty'
      : `${statusFilter}-${sortBy}-${safePage}-${pageSize}`;

  const rangeStart = filtered.length === 0 ? 0 : startIndex + 1;
  const rangeEnd = Math.min(startIndex + pageSize, filtered.length);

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
                Arsip Transaksi
              </span>
            </div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-[#141A21] sm:text-3xl dark:text-white">
              Riwayat Pesanan
            </h1>
            <p className="max-w-xl text-sm text-slate-500 dark:text-slate-400">
              Pantau arsip transaksi, saring berdasarkan periode atau status, lalu export ke Excel
              maupun PDF.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <motion.button
              type="button"
              whileTap={{ scale: 0.95 }}
              onClick={handleRefresh}
              disabled={refreshing}
              title="Muat ulang data"
              aria-label="Muat ulang riwayat pesanan"
              className="grid size-10 cursor-pointer place-items-center rounded-full border border-black/[0.08] bg-white text-slate-600 transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#F7F8FA] hover:text-[#141A21] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C242]/60 disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/[0.08] dark:bg-[#141B22] dark:text-slate-300 dark:hover:bg-[#1E2732] dark:hover:text-white"
            >
              <RefreshCw className={`size-4 ${refreshing ? 'animate-spin' : ''}`} />
            </motion.button>

            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              disabled={filtered.length === 0 || exporting !== null}
              onClick={() => handleExport('excel')}
              className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-full border border-black/[0.08] bg-white px-4 text-xs font-semibold text-[#141A21] transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#F7F8FA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C242]/60 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-y-0 dark:border-white/[0.08] dark:bg-[#141B22] dark:text-white dark:hover:bg-[#1E2732]"
            >
              {exporting === 'excel' ? (
                <Loader2 className="size-4 animate-spin text-emerald-600 dark:text-emerald-400" />
              ) : exported === 'excel' ? (
                <Check className="size-4 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <FileSpreadsheet className="size-4 text-emerald-600 dark:text-emerald-400" />
              )}
              <span>{exported === 'excel' ? 'Excel Siap' : 'Export Excel'}</span>
            </motion.button>

            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              disabled={filtered.length === 0 || exporting !== null}
              onClick={() => handleExport('pdf')}
              className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-full bg-[#F5C242] px-4 text-xs font-semibold text-[#141A21] transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#E8B32E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C242]/60 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-y-0"
            >
              {exporting === 'pdf' ? (
                <Loader2 className="size-4 animate-spin" />
              ) : exported === 'pdf' ? (
                <Check className="size-4" />
              ) : (
                <FileText className="size-4" />
              )}
              <span>{exported === 'pdf' ? 'PDF Siap' : 'Export PDF'}</span>
            </motion.button>
          </div>
        </motion.header>

        {/* Alert Error */}
        <AnimatePresence>
          {(error || exportError) && (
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
                <span>{error ?? exportError}</span>
              </div>
              <div className="flex items-center gap-2">
                {error && (
                  <button
                    type="button"
                    onClick={handleRefresh}
                    className="cursor-pointer rounded-full border border-rose-500/30 bg-white px-3 py-1 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-50 dark:border-rose-400/30 dark:bg-[#1E2732] dark:text-rose-300 dark:hover:bg-rose-500/20"
                  >
                    Coba lagi
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setExportError(null);
                  }}
                  aria-label="Tutup pesan error"
                  className="grid size-7 cursor-pointer place-items-center rounded-full text-rose-700 transition-colors hover:bg-rose-500/15 dark:text-rose-300"
                >
                  <X className="size-3.5" />
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* KPI Strip */}
        <section
          aria-label="Ringkasan riwayat pesanan"
          className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4"
        >
          <KpiCard
            index={0}
            label="Total Pesanan"
            value={String(summary.total)}
            valueKey={`total-${summary.total}`}
            helper={
              summary.cancelled > 0 ? `${summary.cancelled} dibatalkan` : 'Semua aktif / selesai'
            }
            icon={ShoppingBag}
            tone="neutral"
          />
          <KpiCard
            index={1}
            label="Pesanan Selesai"
            value={String(summary.completed)}
            valueKey={`done-${summary.completed}`}
            helper={`${summary.completionRate}% dari hasil filter`}
            icon={CheckCircle2}
            tone="success"
          />
          <KpiCard
            index={2}
            label="Omzet Valid"
            value={formatRupiah(summary.revenue)}
            valueKey={`rev-${summary.revenue}`}
            helper="Tidak termasuk batal"
            icon={TrendingUp}
            tone="accent"
          />
          <KpiCard
            index={3}
            label="Rata-rata Order"
            value={formatRupiah(summary.avgOrder)}
            valueKey={`avg-${summary.avgOrder}`}
            helper={`${summary.validCount} transaksi valid`}
            icon={BarChart3}
            tone="info"
          />
        </section>

        {/* Filter & Status Panel */}
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.38, delay: 0.14, ease: EASE_OUT }}
          aria-label="Filter riwayat pesanan"
          className="space-y-4 rounded-3xl border border-black/[0.06] bg-white p-4 sm:p-5 dark:border-white/[0.08] dark:bg-[#141B22]"
        >
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
            {/* Search */}
            <div className="lg:col-span-4">
              <label htmlFor={searchId} className="sr-only">
                Cari kode, pelanggan, atau metode bayar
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
                  placeholder="Cari kode, nama, atau metode…"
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

            {/* Date Range */}
            <div className="grid grid-cols-2 gap-2.5 lg:col-span-5">
              <div className="relative">
                <label
                  htmlFor={startDateId}
                  className="pointer-events-none absolute left-3 top-1 text-[10px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500"
                >
                  Dari
                </label>
                <input
                  id={startDateId}
                  type="date"
                  value={startDate}
                  onChange={(e) => {
                    setStartDate(e.target.value);
                    setDatePreset('custom');
                    setPage(1);
                  }}
                  className="h-10 w-full rounded-2xl border border-black/[0.06] bg-[#F7F8FA] px-3 pt-3.5 pb-1 text-xs text-[#141A21] outline-none transition-colors [color-scheme:light] focus:border-[#F5C242] focus:ring-2 focus:ring-[#F5C242]/20 dark:border-white/[0.08] dark:bg-[#171F28] dark:text-white dark:[color-scheme:dark] dark:focus:border-[#F5C242] dark:focus:ring-[#F5C242]/20"
                />
              </div>

              <div className="relative">
                <label
                  htmlFor={endDateId}
                  className="pointer-events-none absolute left-3 top-1 text-[10px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500"
                >
                  Sampai
                </label>
                <input
                  id={endDateId}
                  type="date"
                  value={endDate}
                  onChange={(e) => {
                    setEndDate(e.target.value);
                    setDatePreset('custom');
                    setPage(1);
                  }}
                  className="h-10 w-full rounded-2xl border border-black/[0.06] bg-[#F7F8FA] px-3 pt-3.5 pb-1 text-xs text-[#141A21] outline-none transition-colors [color-scheme:light] focus:border-[#F5C242] focus:ring-2 focus:ring-[#F5C242]/20 dark:border-white/[0.08] dark:bg-[#171F28] dark:text-white dark:[color-scheme:dark] dark:focus:border-[#F5C242] dark:focus:ring-[#F5C242]/20"
                />
              </div>
            </div>

            {/* Sort */}
            <div className="lg:col-span-3">
              <label htmlFor={sortId} className="sr-only">
                Urutkan pesanan
              </label>
              <select
                id={sortId}
                value={sortBy}
                onChange={(e) => {
                  setSortBy(e.target.value as SortOption);
                  setPage(1);
                }}
                className="h-10 w-full cursor-pointer rounded-2xl border border-black/[0.06] bg-[#F7F8FA] px-3.5 text-xs font-medium text-[#141A21] outline-none transition-colors [color-scheme:light] focus:border-[#F5C242] focus:ring-2 focus:ring-[#F5C242]/20 sm:text-sm dark:border-white/[0.08] dark:bg-[#171F28] dark:text-white dark:[color-scheme:dark] dark:focus:border-[#F5C242] dark:focus:ring-[#F5C242]/20"
              >
                {SORT_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    Urutkan: {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Date Range Warning */}
          <AnimatePresence>
            {isDateRangeInvalid && (
              <motion.div
                key="date-warning"
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.2, ease: EASE_OUT }}
                className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-500/25 bg-[#F5C242]/12 px-3.5 py-2 text-xs text-[#8C6608] dark:border-[#F5C242]/25 dark:bg-[#F5C242]/10 dark:text-[#F5C242]"
              >
                <span className="inline-flex items-center gap-2 font-medium">
                  <AlertCircle className="size-3.5 shrink-0" />
                  Tanggal mulai melewati tanggal akhir.
                </span>
                <button
                  type="button"
                  onClick={handleSwapDates}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-white px-3 py-1 font-semibold text-[#141A21] transition-colors hover:bg-[#F7F8FA] dark:bg-[#1E2732] dark:text-white dark:hover:bg-[#263140]"
                >
                  <ArrowLeftRight className="size-3" />
                  Tukar tanggal
                </button>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Date Presets & Reset */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-black/[0.06] pt-3 dark:border-white/[0.08]">
            <div className="flex flex-wrap items-center gap-1.5">
              {DATE_PRESETS.map((preset) => {
                const active = datePreset === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => applyDatePreset(preset.id)}
                    className={`relative cursor-pointer rounded-full px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C242]/60 ${
                      active
                        ? 'text-[#141A21]'
                        : 'text-slate-600 hover:bg-[#F7F8FA] hover:text-[#141A21] dark:text-slate-400 dark:hover:bg-[#1E2732] dark:hover:text-white'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="history-date-preset"
                        transition={PILL_SPRING}
                        className="absolute inset-0 rounded-full bg-[#F5C242]"
                      />
                    )}
                    <span className="relative z-10">{preset.label}</span>
                  </button>
                );
              })}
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
                  <span>Reset Filter</span>
                </motion.button>
              )}
            </AnimatePresence>
          </div>

          {/* Status Filter Pills */}
          <div className="-mx-1 overflow-x-auto px-1 pb-0.5">
            <div className="inline-flex min-w-max items-center gap-1.5 rounded-full border border-black/[0.06] bg-[#F7F8FA] p-1 dark:border-white/[0.08] dark:bg-[#0F1419]">
              <button
                type="button"
                onClick={() => {
                  setStatusFilter('all');
                  setPage(1);
                }}
                className={`relative inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C242]/60 ${
                  statusFilter === 'all'
                    ? 'text-[#141A21]'
                    : 'text-slate-600 hover:text-[#141A21] dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                {statusFilter === 'all' && (
                  <motion.span
                    layoutId="history-status-pill"
                    transition={PILL_SPRING}
                    className="absolute inset-0 rounded-full bg-[#F5C242]"
                  />
                )}
                <span className="relative z-10">Semua</span>
                <span
                  className={`relative z-10 rounded-full px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums leading-none ${
                    statusFilter === 'all'
                      ? 'bg-[#141A21]/12 text-[#141A21]'
                      : 'bg-black/[0.06] text-slate-600 dark:bg-white/[0.08] dark:text-slate-300'
                  }`}
                >
                  {statusCounts.all ?? 0}
                </span>
              </button>

              {statusOptions.map(([key, val]) => {
                const active = statusFilter === key;
                const count = statusCounts[key] ?? 0;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      setStatusFilter(key);
                      setPage(1);
                    }}
                    className={`relative inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C242]/60 ${
                      active
                        ? 'text-[#141A21]'
                        : 'text-slate-600 hover:text-[#141A21] dark:text-slate-400 dark:hover:text-white'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="history-status-pill"
                        transition={PILL_SPRING}
                        className="absolute inset-0 rounded-full bg-[#F5C242]"
                      />
                    )}
                    <span className="relative z-10">{val.label}</span>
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
        </motion.section>

        {/* Data Panel */}
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.38, delay: 0.2, ease: EASE_OUT }}
          aria-label="Daftar riwayat pesanan"
          className="overflow-hidden rounded-3xl border border-black/[0.06] bg-white dark:border-white/[0.08] dark:bg-[#141B22]"
        >
          {/* Panel Meta Header */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-black/[0.06] px-4 py-3 sm:px-5 dark:border-white/[0.08]">
            <p className="text-xs text-slate-500 dark:text-slate-400">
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
                  pesanan
                </>
              ) : (
                <span>0 pesanan ditampilkan</span>
              )}
            </p>
            <p className="truncate text-[11px] font-medium text-slate-500 dark:text-slate-400">
              {filterLabel}
            </p>
          </div>

          <AnimatePresence mode="wait">
            {isDateRangeInvalid || filtered.length === 0 ? (
              <motion.div
                key={contentViewKey}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.22, ease: EASE_OUT }}
                className="flex flex-col items-center justify-center px-6 py-14 text-center"
              >
                <span className="grid size-12 place-items-center rounded-2xl bg-[#F7F8FA] text-slate-400 dark:bg-[#171F28] dark:text-slate-500">
                  <Inbox className="size-6" />
                </span>
                <p className="mt-4 font-display text-base font-bold tracking-tight text-[#141A21] dark:text-white">
                  {isDateRangeInvalid
                    ? 'Rentang tanggal belum valid'
                    : orders.length === 0
                      ? 'Belum ada riwayat pesanan'
                      : 'Tidak ada pesanan yang cocok'}
                </p>
                <p className="mt-1 max-w-sm text-xs text-slate-500 sm:text-sm dark:text-slate-400">
                  {isDateRangeInvalid
                    ? 'Ubah atau tukar tanggal mulai dan tanggal akhir untuk menampilkan data transaksi.'
                    : orders.length === 0
                      ? 'Pesanan yang masuk akan otomatis tercatat sebagai arsip di halaman ini.'
                      : 'Coba ubah kata kunci pencarian, status, atau rentang tanggal.'}
                </p>
                {isDateRangeInvalid ? (
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.97 }}
                    onClick={handleSwapDates}
                    className="mt-5 inline-flex cursor-pointer items-center gap-2 rounded-full bg-[#F5C242] px-4 py-2 text-xs font-semibold text-[#141A21] transition-colors hover:bg-[#E8B32E]"
                  >
                    <ArrowLeftRight className="size-3.5" />
                    <span>Tukar tanggal</span>
                  </motion.button>
                ) : (
                  hasActiveFilter && (
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.97 }}
                      onClick={handleResetFilters}
                      className="mt-5 inline-flex cursor-pointer items-center gap-2 rounded-full border border-black/[0.08] bg-[#F7F8FA] px-4 py-2 text-xs font-semibold text-[#141A21] transition-colors hover:bg-[#ECEFF3] dark:border-white/[0.08] dark:bg-[#1E2732] dark:text-white dark:hover:bg-[#263140]"
                    >
                      <RotateCcw className="size-3.5" />
                      <span>Reset semua filter</span>
                    </motion.button>
                  )
                )}
              </motion.div>
            ) : (
              <motion.div
                key={contentViewKey}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.2, ease: EASE_OUT }}
              >
                {/* Mobile Cards */}
                <div className="space-y-3 p-3.5 md:hidden">
                  {paginatedOrders.map((o, idx) => (
                    <OrderMobileCard
                      key={o.id}
                      order={o}
                      index={idx}
                      copiedCode={copiedCode}
                      onCopy={handleCopyCode}
                    />
                  ))}
                </div>

                {/* Desktop Table */}
                <div className="hidden overflow-x-auto md:block">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-black/[0.06] bg-[#F7F8FA] text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500 dark:border-white/[0.08] dark:bg-[#171F28] dark:text-slate-400">
                      <tr>
                        <th scope="col" className="px-4 py-3 sm:px-5">
                          Kode
                        </th>
                        <th scope="col" className="px-4 py-3">
                          Tanggal
                        </th>
                        <th scope="col" className="px-4 py-3">
                          Pelanggan
                        </th>
                        <th scope="col" className="px-4 py-3">
                          Pengiriman
                        </th>
                        <th scope="col" className="px-4 py-3">
                          Metode
                        </th>
                        <th scope="col" className="px-4 py-3 text-right">
                          Total
                        </th>
                        <th scope="col" className="px-4 py-3 sm:px-5">
                          Status
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-black/[0.06] dark:divide-white/[0.08]">
                      {paginatedOrders.map((o, idx) => (
                        <OrderTableRow
                          key={o.id}
                          order={o}
                          index={idx}
                          copiedCode={copiedCode}
                          onCopy={handleCopyCode}
                        />
                      ))}
                    </tbody>
                  </table>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Pagination (only when items exceed current pageSize) */}
          {!isDateRangeInvalid && filtered.length > PAGE_SIZE_OPTIONS[0] && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.25 }}
              transition={{ duration: 0.28, ease: EASE_OUT }}
              className="flex flex-wrap items-center justify-between gap-3 border-t border-black/[0.06] bg-[#F7F8FA]/60 px-4 py-3 sm:px-5 dark:border-white/[0.08] dark:bg-[#171F28]/60"
            >
              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <label htmlFor={pageSizeId}>Baris per halaman:</label>
                <select
                  id={pageSizeId}
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value));
                    setPage(1);
                  }}
                  className="h-8 cursor-pointer rounded-full border border-black/[0.08] bg-white px-2.5 font-mono text-xs font-semibold tabular-nums text-[#141A21] outline-none [color-scheme:light] focus:border-[#F5C242] dark:border-white/[0.08] dark:bg-[#1E2732] dark:text-white dark:[color-scheme:dark]"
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
                    className="group inline-flex h-8 cursor-pointer items-center gap-1 rounded-full border border-black/[0.08] bg-white px-3 text-xs font-semibold text-[#141A21] transition-colors hover:bg-[#F7F8FA] disabled:cursor-not-allowed disabled:opacity-40 dark:border-white/[0.08] dark:bg-[#1E2732] dark:text-white dark:hover:bg-[#263140]"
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
                    className="group inline-flex h-8 cursor-pointer items-center gap-1 rounded-full border border-black/[0.08] bg-white px-3 text-xs font-semibold text-[#141A21] transition-colors hover:bg-[#F7F8FA] disabled:cursor-not-allowed disabled:opacity-40 dark:border-white/[0.08] dark:bg-[#1E2732] dark:text-white dark:hover:bg-[#263140]"
                  >
                    <span className="hidden sm:inline">Berikutnya</span>
                    <ChevronRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
                  </motion.button>
                </div>
              )}
            </motion.div>
          )}
        </motion.section>
      </div>
    </MotionConfig>
  );
}