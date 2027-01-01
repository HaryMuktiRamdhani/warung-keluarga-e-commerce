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
  ArrowUpDown,
  Award,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  ExternalLink,
  Mail,
  Phone,
  RefreshCw,
  RotateCcw,
  Search,
  ShoppingBag,
  UserCheck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { apiFetch, errorMessage } from '@/lib/api';
import { formatDate, formatRupiah } from '@/lib/format';
import type { AdminCustomer } from '@/lib/types';

type SegmentFilter = 'all' | 'active' | 'loyal' | 'inactive';
type SortMode = 'spent_desc' | 'orders_desc' | 'newest' | 'oldest' | 'name_asc';

const EASE_OUT = [0.22, 1, 0.36, 1] as const;
const PILL_SPRING = { type: 'spring', stiffness: 460, damping: 36 } as const;
const PAGE_SIZE_OPTIONS = [12, 24, 48] as const;
const LOYAL_ORDER_THRESHOLD = 3;

const SORT_OPTIONS: ReadonlyArray<{ value: SortMode; label: string }> = [
  { value: 'spent_desc', label: 'Total Belanja Tertinggi' },
  { value: 'orders_desc', label: 'Transaksi Terbanyak' },
  { value: 'newest', label: 'Terbaru Bergabung' },
  { value: 'oldest', label: 'Terlama Bergabung' },
  { value: 'name_asc', label: 'Nama (A–Z)' },
];

const SEGMENT_TABS: ReadonlyArray<{ id: SegmentFilter; label: string }> = [
  { id: 'all', label: 'Semua' },
  { id: 'active', label: 'Pernah Belanja' },
  { id: 'loyal', label: `Setia (≥ ${LOYAL_ORDER_THRESHOLD}x)` },
  { id: 'inactive', label: 'Belum Belanja' },
];

function toSafeNumber(value: number | string | null | undefined): number {
  const num = Number(value);
  return Number.isFinite(num) ? num : 0;
}

function getSafeName(name: string | null | undefined): string {
  return typeof name === 'string' && name.trim().length > 0 ? name.trim() : '-';
}

function getSafeTimestamp(value: string | null | undefined): number {
  if (typeof value !== 'string' || !value.trim()) return 0;
  const ts = Date.parse(value);
  return Number.isFinite(ts) ? ts : 0;
}

function formatDisplayDate(value: string | null | undefined): string {
  if (!value || getSafeTimestamp(value) === 0) return '-';
  try {
    return formatDate(value);
  } catch {
    return '-';
  }
}

function formatDisplayCurrency(value: number | string | null | undefined): string {
  return formatRupiah(toSafeNumber(value));
}

function getInitials(name: string | null | undefined): string {
  const safe = getSafeName(name);
  if (safe === '-') return 'C';
  const parts = safe.split(/\s+/).filter(Boolean);
  const first = parts[0];
  if (!first) return 'C';
  const second = parts[1];
  if (!second) return first.slice(0, 2).toUpperCase();
  return `${first.charAt(0)}${second.charAt(0)}`.toUpperCase();
}

function formatWaUrl(phone: string | null | undefined): string | null {
  if (typeof phone !== 'string') return null;
  let digits = phone.replace(/\D/g, '');
  if (digits.startsWith('0')) {
    digits = `62${digits.slice(1)}`;
  } else if (digits.startsWith('8')) {
    digits = `62${digits}`;
  }
  if (digits.length < 9) return null;
  return `https://wa.me/${digits}`;
}

function getCustomerTier(orderCount: number): 'loyal' | 'active' | 'inactive' {
  if (orderCount >= LOYAL_ORDER_THRESHOLD) return 'loyal';
  if (orderCount > 0) return 'active';
  return 'inactive';
}

function getSegmentLabel(segment: SegmentFilter): string {
  const found = SEGMENT_TABS.find((tab) => tab.id === segment);
  return found ? found.label : 'Semua';
}

function CustomersSkeleton() {
  return (
    <div
      className="container-page space-y-5 py-6 pb-28 sm:space-y-6 sm:py-8 lg:pb-12"
      aria-busy="true"
      aria-label="Memuat data customer"
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2.5">
          <div className="h-3.5 w-32 animate-pulse rounded-full bg-slate-200 dark:bg-[#1E2732]" />
          <div className="h-8 w-56 animate-pulse rounded-xl bg-slate-200 dark:bg-[#1E2732]" />
          <div className="h-4 w-80 max-w-full animate-pulse rounded-lg bg-slate-200/80 dark:bg-[#171F28]" />
        </div>
        <div className="h-10 w-32 animate-pulse rounded-full bg-slate-200 dark:bg-[#1E2732]" />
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
                <div className="h-7 w-24 animate-pulse rounded-lg bg-slate-200 dark:bg-[#1E2732]" />
                <div className="h-3 w-28 animate-pulse rounded bg-slate-200/70 dark:bg-[#171F28]" />
              </div>
              <div className="size-9 animate-pulse rounded-xl bg-slate-200 dark:bg-[#1E2732]" />
            </div>
          </div>
        ))}
      </div>

      <div className="space-y-4 rounded-3xl border border-black/[0.06] bg-white p-4 sm:p-5 dark:border-white/[0.08] dark:bg-[#141B22]">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
          <div className="h-10 animate-pulse rounded-2xl bg-[#F7F8FA] md:col-span-7 lg:col-span-8 dark:bg-[#171F28]" />
          <div className="h-10 animate-pulse rounded-2xl bg-[#F7F8FA] md:col-span-5 lg:col-span-4 dark:bg-[#171F28]" />
        </div>
        <div className="flex gap-2 overflow-hidden border-t border-black/[0.06] pt-3 dark:border-white/[0.08]">
          {[0, 1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="h-8 w-28 shrink-0 animate-pulse rounded-full bg-[#F7F8FA] dark:bg-[#171F28]"
            />
          ))}
        </div>
      </div>

      <div className="rounded-3xl border border-black/[0.06] bg-white p-4 sm:p-5 dark:border-white/[0.08] dark:bg-[#141B22]">
        <div className="space-y-3">
          {[0, 1, 2, 3, 4].map((idx) => (
            <div
              key={idx}
              className="flex items-center justify-between gap-4 rounded-2xl border border-black/[0.06] bg-[#F7F8FA]/80 p-3.5 dark:border-white/[0.08] dark:bg-[#171F28]"
            >
              <div className="flex items-center gap-3">
                <div className="size-10 animate-pulse rounded-full bg-slate-200 dark:bg-[#1E2732]" />
                <div className="space-y-1.5">
                  <div className="h-4 w-32 animate-pulse rounded bg-slate-200 dark:bg-[#1E2732]" />
                  <div className="h-3 w-44 animate-pulse rounded bg-slate-200/80 dark:bg-[#1E2732]" />
                </div>
              </div>
              <div className="hidden h-5 w-24 animate-pulse rounded bg-slate-200 sm:block dark:bg-[#1E2732]" />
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
  suffix?: string;
  helper: string;
  valueKey: string;
  icon: ComponentType<{ className?: string }>;
  tone: 'accent' | 'info' | 'neutral' | 'success';
  index: number;
  onClick?: () => void;
  active?: boolean;
}

const KPI_ICON_TONES: Record<KpiCardProps['tone'], string> = {
  accent: 'bg-[#F5C242]/15 text-[#B8890D] dark:bg-[#F5C242]/15 dark:text-[#F5C242]',
  info: 'bg-sky-500/10 text-sky-600 dark:bg-sky-400/10 dark:text-sky-400',
  success: 'bg-emerald-500/10 text-emerald-600 dark:bg-emerald-400/10 dark:text-emerald-400',
  neutral: 'bg-[#F7F8FA] text-slate-600 dark:bg-[#1E2732] dark:text-slate-300',
};

function KpiCard({
  label,
  value,
  suffix,
  helper,
  valueKey,
  icon: Icon,
  tone,
  index,
  onClick,
  active = false,
}: KpiCardProps) {
  const baseClass = `w-full rounded-2xl border p-4 text-left transition-all duration-200 hover:-translate-y-0.5 dark:bg-[#141B22] ${
    active
      ? 'border-[#F5C242] bg-[#F5C242]/[0.06] ring-2 ring-[#F5C242]/25 dark:border-[#F5C242] dark:bg-[#F5C242]/[0.08]'
      : 'border-black/[0.06] bg-white dark:border-white/[0.08]'
  }`;

  const content = (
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
          className={`flex flex-wrap items-baseline gap-1 font-mono text-lg font-bold tabular-nums sm:text-xl ${
            tone === 'accent'
              ? 'text-[#B8890D] dark:text-[#F5C242]'
              : 'text-[#141A21] dark:text-white'
          }`}
        >
          <span className="break-all sm:break-normal">{value}</span>
          {suffix && (
            <span className="text-[11px] font-medium text-slate-400 dark:text-slate-500">
              {suffix}
            </span>
          )}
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
  );

  if (onClick) {
    return (
      <motion.button
        type="button"
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        whileTap={{ scale: 0.98 }}
        transition={{ duration: 0.36, delay: 0.04 + index * 0.04, ease: EASE_OUT }}
        onClick={onClick}
        aria-pressed={active}
        className={`${baseClass} cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C242]/60`}
      >
        {content}
      </motion.button>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.36, delay: 0.04 + index * 0.04, ease: EASE_OUT }}
      className={baseClass}
    >
      {content}
    </motion.div>
  );
}

interface CopyInlineButtonProps {
  value: string;
  copyKey: string;
  copiedKey: string | null;
  label: string;
  onCopy: (key: string, text: string) => void;
}

function CopyInlineButton({
  value,
  copyKey,
  copiedKey,
  label,
  onCopy,
}: CopyInlineButtonProps) {
  const isCopied = copiedKey === copyKey;
  return (
    <motion.button
      type="button"
      whileTap={{ scale: 0.94 }}
      onClick={() => onCopy(copyKey, value)}
      title={isCopied ? 'Tersalin' : `Salin ${label}`}
      aria-label={isCopied ? `${label} tersalin` : `Salin ${label}`}
      className="grid size-5 shrink-0 cursor-pointer place-items-center rounded-md bg-black/[0.04] text-slate-500 transition-colors hover:bg-[#F5C242]/20 hover:text-[#141A21] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C242]/60 dark:bg-white/[0.06] dark:text-slate-400 dark:hover:bg-[#F5C242]/20 dark:hover:text-[#F5C242]"
    >
      <AnimatePresence mode="wait" initial={false}>
        {isCopied ? (
          <motion.span
            key="check"
            initial={{ scale: 0.6, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.6, opacity: 0 }}
            transition={{ duration: 0.14, ease: EASE_OUT }}
          >
            <Check className="size-3 text-emerald-600 dark:text-emerald-400" />
          </motion.span>
        ) : (
          <motion.span
            key="copy"
            initial={{ scale: 0.6, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.6, opacity: 0 }}
            transition={{ duration: 0.14, ease: EASE_OUT }}
          >
            <Copy className="size-3" />
          </motion.span>
        )}
      </AnimatePresence>
    </motion.button>
  );
}

interface CustomerStatusBadgeProps {
  tier: 'loyal' | 'active' | 'inactive';
}

function CustomerStatusBadge({ tier }: CustomerStatusBadgeProps) {
  if (tier === 'loyal') {
    return (
      <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#F5C242]/35 bg-[#F5C242]/15 px-2 py-0.5 text-[10px] font-bold text-[#8C6608] dark:border-[#F5C242]/30 dark:bg-[#F5C242]/15 dark:text-[#F5C242]">
        <Award className="size-3" />
        <span>Setia</span>
      </span>
    );
  }
  if (tier === 'active') {
    return (
      <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:border-emerald-400/25 dark:bg-emerald-500/15 dark:text-emerald-300">
        <UserCheck className="size-3" />
        <span>Aktif</span>
      </span>
    );
  }
  return (
    <span className="inline-flex shrink-0 items-center rounded-full border border-black/[0.06] bg-[#F7F8FA] px-2 py-0.5 text-[10px] font-medium text-slate-500 dark:border-white/[0.08] dark:bg-[#1E2732] dark:text-slate-400">
      Baru
    </span>
  );
}

interface CustomerAvatarProps {
  name: string | null | undefined;
  tier: 'loyal' | 'active' | 'inactive';
}

function CustomerAvatar({ name, tier }: CustomerAvatarProps) {
  const toneClass =
    tier === 'loyal'
      ? 'border-[#F5C242]/40 bg-[#F5C242]/15 text-[#8C6608] dark:border-[#F5C242]/30 dark:bg-[#F5C242]/15 dark:text-[#F5C242]'
      : tier === 'active'
        ? 'border-sky-500/25 bg-sky-500/10 text-sky-700 dark:border-sky-400/25 dark:bg-sky-500/15 dark:text-sky-300'
        : 'border-black/[0.06] bg-[#F7F8FA] text-[#141A21] dark:border-white/[0.08] dark:bg-[#1E2732] dark:text-white';

  return (
    <span
      aria-hidden="true"
      className={`grid size-9 shrink-0 place-items-center rounded-full border font-display text-xs font-bold tracking-tight sm:size-10 ${toneClass}`}
    >
      {getInitials(name)}
    </span>
  );
}

interface CustomerMobileCardProps {
  customer: AdminCustomer;
  index: number;
  copiedKey: string | null;
  onCopy: (key: string, text: string) => void;
}

function CustomerMobileCard({
  customer,
  index,
  copiedKey,
  onCopy,
}: CustomerMobileCardProps) {
  const orderCount = toSafeNumber(customer.order_count);
  const totalSpent = toSafeNumber(customer.total_spent);
  const avgSpent = orderCount > 0 ? totalSpent / orderCount : 0;
  const tier = getCustomerTier(orderCount);
  const name = getSafeName(customer.full_name);
  const email = typeof customer.email === 'string' && customer.email.trim() ? customer.email.trim() : null;
  const phone = typeof customer.phone === 'string' && customer.phone.trim() ? customer.phone.trim() : null;
  const waUrl = formatWaUrl(phone);

  return (
    <motion.li
      layout="position"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.26, delay: Math.min(index * 0.03, 0.18), ease: EASE_OUT }}
      className="flex h-full flex-col gap-3 rounded-2xl border border-black/[0.06] bg-[#F7F8FA]/80 p-4 transition-all duration-200 hover:-translate-y-0.5 hover:border-black/[0.12] dark:border-white/[0.08] dark:bg-[#171F28] dark:hover:border-white/[0.16]"
    >
      <div className="flex items-start justify-between gap-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <CustomerAvatar name={customer.full_name} tier={tier} />
          <div className="min-w-0">
            <p className="truncate font-display text-sm font-bold tracking-tight text-[#141A21] dark:text-white">
              {name}
            </p>
            <p className="mt-0.5 flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
              <Calendar className="size-3 shrink-0" />
              <span className="truncate">{formatDisplayDate(customer.created_at)}</span>
            </p>
          </div>
        </div>
        <CustomerStatusBadge tier={tier} />
      </div>

      <div className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
        <div className="flex items-center justify-between gap-2">
          <span className="flex min-w-0 items-center gap-1.5">
            <Mail className="size-3.5 shrink-0 text-slate-400 dark:text-slate-500" />
            <span className="truncate">{email ?? '-'}</span>
          </span>
          {email && (
            <CopyInlineButton
              value={email}
              copyKey={`${customer.id}:email`}
              copiedKey={copiedKey}
              label={`email ${name}`}
              onCopy={onCopy}
            />
          )}
        </div>

        <div className="flex items-center justify-between gap-2">
          {waUrl && phone ? (
            <a
              href={waUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-w-0 cursor-pointer items-center gap-1.5 font-mono font-semibold tabular-nums text-[#B8890D] transition-colors hover:text-[#141A21] dark:text-[#F5C242] dark:hover:text-white"
            >
              <Phone className="size-3.5 shrink-0" />
              <span className="truncate">{phone}</span>
              <ExternalLink className="size-3 shrink-0" />
            </a>
          ) : (
            <span className="flex min-w-0 items-center gap-1.5 font-mono tabular-nums text-slate-500 dark:text-slate-400">
              <Phone className="size-3.5 shrink-0 text-slate-400 dark:text-slate-500" />
              <span className="truncate">{phone ?? '-'}</span>
            </span>
          )}
          {phone && (
            <CopyInlineButton
              value={phone}
              copyKey={`${customer.id}:phone`}
              copiedKey={copiedKey}
              label={`nomor HP ${name}`}
              onCopy={onCopy}
            />
          )}
        </div>
      </div>

      <div className="mt-auto flex items-end justify-between gap-2 border-t border-black/[0.06] pt-3 dark:border-white/[0.08]">
        <div>
          <p className="flex items-center gap-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
            <ShoppingBag className="size-3.5 text-slate-400 dark:text-slate-500" />
            <span className="font-mono font-semibold tabular-nums text-[#141A21] dark:text-white">
              {orderCount}x
            </span>
            <span>transaksi</span>
          </p>
          {orderCount > 0 && (
            <p className="mt-0.5 font-mono text-[10px] tabular-nums text-slate-400 dark:text-slate-500">
              Avg {formatDisplayCurrency(avgSpent)}
            </p>
          )}
        </div>

        <div className="text-right">
          <p className="text-[10px] uppercase tracking-[0.12em] text-slate-400 dark:text-slate-500">
            Total Belanja
          </p>
          <p className="font-mono text-sm font-bold tabular-nums text-[#B8890D] dark:text-[#F5C242]">
            {formatDisplayCurrency(totalSpent)}
          </p>
        </div>
      </div>
    </motion.li>
  );
}

export function AdminCustomersView() {
  const [customers, setCustomers] = useState<AdminCustomer[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const [query, setQuery] = useState('');
  const [segment, setSegment] = useState<SegmentFilter>('all');
  const [sortBy, setSortBy] = useState<SortMode>('spent_desc');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(12);

  const searchId = useId();
  const sortId = useId();
  const pageSizeId = useId();

  const mountedRef = useRef(true);
  const requestIdRef = useRef(0);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  const fetchCustomers = useCallback(async (isRefresh: boolean) => {
    const reqId = ++requestIdRef.current;
    if (isRefresh) {
      setRefreshing(true);
    }
    setError(null);

    try {
      const data = await apiFetch<AdminCustomer[]>('/api/admin/customers');
      if (!mountedRef.current || reqId !== requestIdRef.current) return;
      setCustomers(Array.isArray(data) ? data : []);
    } catch (e) {
      if (!mountedRef.current || reqId !== requestIdRef.current) return;
      setError(errorMessage(e));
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
      await fetchCustomers(false);
    })();
    return () => {
      active = false;
    };
  }, [fetchCustomers]);

  const summary = useMemo(() => {
    const list = customers ?? [];
    let activeCount = 0;
    let loyalCount = 0;
    let totalRevenue = 0;

    for (const c of list) {
      const orders = toSafeNumber(c.order_count);
      const spent = toSafeNumber(c.total_spent);
      if (orders > 0) activeCount += 1;
      if (orders >= LOYAL_ORDER_THRESHOLD) loyalCount += 1;
      totalRevenue += spent;
    }

    const total = list.length;
    const activePct = total > 0 ? Math.round((activeCount / total) * 100) : 0;
    const avgPerActive = activeCount > 0 ? totalRevenue / activeCount : 0;

    return { total, activeCount, loyalCount, totalRevenue, activePct, avgPerActive };
  }, [customers]);

  const matchesSearch = useMemo(() => {
    const list = customers ?? [];
    const q = query.trim().toLowerCase();
    if (!q) return list;
    const qDigits = q.replace(/\D/g, '');

    return list.filter((c) => {
      const name = (c.full_name ?? '').toLowerCase();
      const email = (c.email ?? '').toLowerCase();
      const phoneRaw = (c.phone ?? '').toLowerCase();
      const phoneDigits = phoneRaw.replace(/\D/g, '');
      return (
        name.includes(q) ||
        email.includes(q) ||
        phoneRaw.includes(q) ||
        (qDigits.length >= 3 && phoneDigits.includes(qDigits))
      );
    });
  }, [customers, query]);

  const segmentCounts = useMemo<Record<SegmentFilter, number>>(() => {
    const counts: Record<SegmentFilter, number> = {
      all: 0,
      active: 0,
      loyal: 0,
      inactive: 0,
    };
    for (const c of matchesSearch) {
      const orders = toSafeNumber(c.order_count);
      counts.all += 1;
      if (orders > 0) counts.active += 1;
      if (orders >= LOYAL_ORDER_THRESHOLD) counts.loyal += 1;
      if (orders === 0) counts.inactive += 1;
    }
    return counts;
  }, [matchesSearch]);

  const filtered = useMemo(() => {
    const list = matchesSearch.filter((c) => {
      const orders = toSafeNumber(c.order_count);
      if (segment === 'active') return orders > 0;
      if (segment === 'loyal') return orders >= LOYAL_ORDER_THRESHOLD;
      if (segment === 'inactive') return orders === 0;
      return true;
    });

    list.sort((a, b) => {
      if (sortBy === 'spent_desc') {
        const diff = toSafeNumber(b.total_spent) - toSafeNumber(a.total_spent);
        return diff !== 0 ? diff : toSafeNumber(b.order_count) - toSafeNumber(a.order_count);
      }
      if (sortBy === 'orders_desc') {
        const diff = toSafeNumber(b.order_count) - toSafeNumber(a.order_count);
        return diff !== 0 ? diff : toSafeNumber(b.total_spent) - toSafeNumber(a.total_spent);
      }
      if (sortBy === 'newest') {
        return getSafeTimestamp(b.created_at) - getSafeTimestamp(a.created_at);
      }
      if (sortBy === 'oldest') {
        return getSafeTimestamp(a.created_at) - getSafeTimestamp(b.created_at);
      }
      return getSafeName(a.full_name).localeCompare(getSafeName(b.full_name), 'id');
    });

    return list;
  }, [matchesSearch, segment, sortBy]);

  const filteredRevenue = useMemo(
    () => filtered.reduce((sum, c) => sum + toSafeNumber(c.total_spent), 0),
    [filtered]
  );

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const startIndex = (safePage - 1) * pageSize;
  const paginatedCustomers = useMemo(
    () => filtered.slice(startIndex, startIndex + pageSize),
    [filtered, startIndex, pageSize]
  );

  const hasActiveFilter = query.trim().length > 0 || segment !== 'all';

  const handleToggleSegment = useCallback((next: SegmentFilter) => {
    setSegment((prev) => (prev === next ? 'all' : next));
    setPage(1);
  }, []);

  const handleResetFilters = useCallback(() => {
    setQuery('');
    setSegment('all');
    setSortBy('spent_desc');
    setPage(1);
  }, []);

  const handleCopy = useCallback(async (key: string, text: string) => {
    if (!text) return;
    try {
      if (typeof navigator === 'undefined' || !navigator.clipboard?.writeText) {
        return;
      }
      await navigator.clipboard.writeText(text);
      if (!mountedRef.current) return;
      setCopiedKey(key);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => {
        if (mountedRef.current) setCopiedKey(null);
      }, 1600);
    } catch {
      // Abaikan bila izin clipboard ditolak browser
    }
  }, []);

  if (loading && customers === null) {
    return <CustomersSkeleton />;
  }

  const allCustomersCount = customers?.length ?? 0;
  const rangeStart = filtered.length === 0 ? 0 : startIndex + 1;
  const rangeEnd = Math.min(startIndex + pageSize, filtered.length);
  const contentViewKey =
    customers === null && error
      ? 'load-error'
      : filtered.length === 0
        ? 'empty'
        : `${segment}-${sortBy}-${safePage}-${pageSize}`;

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
                Manajemen Pelanggan
              </span>
            </div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-[#141A21] sm:text-3xl dark:text-white">
              Data Customer
            </h1>
            <p className="max-w-xl text-sm text-slate-500 dark:text-slate-400">
              Daftar pelanggan terdaftar, kontak WhatsApp, riwayat transaksi, dan total belanja.
            </p>
          </div>

          <motion.button
            type="button"
            whileTap={{ scale: 0.96 }}
            disabled={refreshing}
            onClick={() => fetchCustomers(true)}
            aria-label="Muat ulang data customer"
            className="inline-flex h-10 w-fit cursor-pointer items-center gap-2 rounded-full border border-black/[0.08] bg-white px-4 text-xs font-semibold text-[#141A21] transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#F7F8FA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C242]/60 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-y-0 dark:border-white/[0.08] dark:bg-[#141B22] dark:text-white dark:hover:bg-[#1E2732]"
          >
            <RefreshCw className={`size-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>{refreshing ? 'Memuat…' : 'Muat Ulang'}</span>
          </motion.button>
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
                  onClick={() => fetchCustomers(true)}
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

        {/* Summary KPI */}
        {customers !== null && (
          <section
            aria-label="Ringkasan statistik customer"
            className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4"
          >
            <KpiCard
              index={0}
              label="Total Customer"
              value={String(summary.total)}
              suffix="akun"
              valueKey={`tot-${summary.total}`}
              helper="Akun terdaftar"
              icon={Users}
              tone="neutral"
            />
            <KpiCard
              index={1}
              label="Pernah Belanja"
              value={String(summary.activeCount)}
              suffix={`${summary.activePct}%`}
              valueKey={`act-${summary.activeCount}`}
              helper={
                segment === 'active'
                  ? 'Filter aktif · klik reset'
                  : 'Minimal 1 transaksi · klik filter'
              }
              icon={UserCheck}
              tone="info"
              onClick={() => handleToggleSegment('active')}
              active={segment === 'active'}
            />
            <KpiCard
              index={2}
              label="Pelanggan Setia"
              value={String(summary.loyalCount)}
              suffix={`≥ ${LOYAL_ORDER_THRESHOLD}x`}
              valueKey={`lyl-${summary.loyalCount}`}
              helper={
                segment === 'loyal'
                  ? 'Filter aktif · klik reset'
                  : 'Repeat order · klik filter'
              }
              icon={Award}
              tone="success"
              onClick={() => handleToggleSegment('loyal')}
              active={segment === 'loyal'}
            />
            <KpiCard
              index={3}
              label="Akumulasi Belanja"
              value={formatDisplayCurrency(summary.totalRevenue)}
              valueKey={`rev-${summary.totalRevenue}`}
              helper={
                summary.activeCount > 0
                  ? `Rata-rata ${formatDisplayCurrency(summary.avgPerActive)} / aktif`
                  : 'Belum ada transaksi'
              }
              icon={Wallet}
              tone="accent"
            />
          </section>
        )}

        {/* Filter Panel */}
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.38, delay: 0.16, ease: EASE_OUT }}
          aria-label="Pencarian dan filter customer"
          className="space-y-4 rounded-3xl border border-black/[0.06] bg-white p-4 sm:p-5 dark:border-white/[0.08] dark:bg-[#141B22]"
        >
          <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
            {/* Search */}
            <div className="md:col-span-7 lg:col-span-8">
              <label htmlFor={searchId} className="sr-only">
                Cari nama, email, atau nomor HP customer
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
                  placeholder="Cari nama, email, atau nomor HP…"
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

            {/* Sort */}
            <div className="md:col-span-5 lg:col-span-4">
              <label htmlFor={sortId} className="sr-only">
                Urutkan daftar customer
              </label>
              <div className="relative">
                <ArrowUpDown className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
                <select
                  id={sortId}
                  value={sortBy}
                  onChange={(e) => {
                    setSortBy(e.target.value as SortMode);
                    setPage(1);
                  }}
                  className="h-10 w-full cursor-pointer rounded-2xl border border-black/[0.06] bg-[#F7F8FA] pl-10 pr-3.5 text-xs font-medium text-[#141A21] outline-none transition-colors [color-scheme:light] focus:border-[#F5C242] focus:ring-2 focus:ring-[#F5C242]/20 sm:text-sm dark:border-white/[0.08] dark:bg-[#171F28] dark:text-white dark:[color-scheme:dark] dark:focus:border-[#F5C242] dark:focus:ring-[#F5C242]/20"
                >
                  {SORT_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Segment Filter Pills + Reset */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-black/[0.06] pt-3 dark:border-white/[0.08]">
            <div className="-mx-1 max-w-full overflow-x-auto px-1 pb-0.5">
              <div className="inline-flex min-w-max items-center gap-1.5 rounded-full border border-black/[0.06] bg-[#F7F8FA] p-1 dark:border-white/[0.08] dark:bg-[#0F1419]">
                {SEGMENT_TABS.map((tab) => {
                  const active = segment === tab.id;
                  const count = segmentCounts[tab.id];
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        setSegment(tab.id);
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
                          layoutId="customers-segment-filter"
                          transition={PILL_SPRING}
                          className="absolute inset-0 rounded-full bg-[#F5C242]"
                        />
                      )}
                      <span className="relative z-10 whitespace-nowrap">{tab.label}</span>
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
        </motion.section>

        {/* Data List Panel */}
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.38, delay: 0.22, ease: EASE_OUT }}
          aria-label="Daftar customer"
          className="overflow-hidden rounded-3xl border border-black/[0.06] bg-white dark:border-white/[0.08] dark:bg-[#141B22]"
        >
          {/* Meta Header */}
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
                  customer
                </>
              ) : (
                <span>0 customer ditampilkan</span>
              )}
            </p>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
              <span>Segmen: {getSegmentLabel(segment)}</span>
              {filtered.length > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>
                    Total:{' '}
                    <span className="font-mono font-bold tabular-nums text-[#B8890D] dark:text-[#F5C242]">
                      {formatDisplayCurrency(filteredRevenue)}
                    </span>
                  </span>
                </>
              )}
            </div>
          </div>

          <AnimatePresence mode="wait">
            {customers === null && error ? (
              <motion.div
                key={contentViewKey}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.22, ease: EASE_OUT }}
                className="flex flex-col items-center justify-center px-6 py-14 text-center"
              >
                <span className="grid size-12 place-items-center rounded-2xl bg-rose-500/10 text-rose-600 dark:bg-rose-500/15 dark:text-rose-400">
                  <AlertCircle className="size-6" />
                </span>
                <p className="mt-4 font-display text-base font-bold tracking-tight text-[#141A21] dark:text-white">
                  Data customer belum bisa dimuat
                </p>
                <p className="mt-1 max-w-sm text-xs text-slate-500 sm:text-sm dark:text-slate-400">
                  Periksa koneksi atau coba muat ulang beberapa saat lagi.
                </p>
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.97 }}
                  onClick={() => fetchCustomers(true)}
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
                className="flex flex-col items-center justify-center px-6 py-14 text-center"
              >
                <span className="grid size-12 place-items-center rounded-2xl bg-[#F7F8FA] text-slate-400 dark:bg-[#171F28] dark:text-slate-500">
                  <Users className="size-6" />
                </span>
                <p className="mt-4 font-display text-base font-bold tracking-tight text-[#141A21] dark:text-white">
                  {allCustomersCount === 0
                    ? 'Belum ada customer terdaftar'
                    : 'Tidak ada customer yang cocok'}
                </p>
                <p className="mt-1 max-w-sm text-xs text-slate-500 sm:text-sm dark:text-slate-400">
                  {allCustomersCount === 0
                    ? 'Akun pelanggan baru beserta riwayat belanjanya akan otomatis tampil di sini.'
                    : 'Coba ubah kata kunci pencarian atau pilih segmen customer lain.'}
                </p>
                {hasActiveFilter && (
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.97 }}
                    onClick={handleResetFilters}
                    className="mt-5 inline-flex cursor-pointer items-center gap-2 rounded-full border border-black/[0.08] bg-[#F7F8FA] px-4 py-2 text-xs font-semibold text-[#141A21] transition-colors hover:bg-[#ECEFF3] dark:border-white/[0.08] dark:bg-[#1E2732] dark:text-white dark:hover:bg-[#263140]"
                  >
                    <RotateCcw className="size-3.5" />
                    <span>Reset semua filter</span>
                  </motion.button>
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
                {/* Desktop Table */}
                <div className="hidden overflow-x-auto md:block">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-black/[0.06] bg-[#F7F8FA]/80 text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500 dark:border-white/[0.08] dark:bg-[#171F28] dark:text-slate-400">
                      <tr>
                        <th scope="col" className="px-5 py-3.5">
                          <span className="inline-flex items-center gap-1.5">
                            <Users className="size-3.5 text-[#B8890D] dark:text-[#F5C242]" />
                            <span>Customer</span>
                          </span>
                        </th>
                        <th scope="col" className="px-4 py-3.5">
                          <span className="inline-flex items-center gap-1.5">
                            <Phone className="size-3.5 text-[#B8890D] dark:text-[#F5C242]" />
                            <span>Kontak</span>
                          </span>
                        </th>
                        <th scope="col" className="px-4 py-3.5">
                          <span className="inline-flex items-center gap-1.5">
                            <Calendar className="size-3.5 text-[#B8890D] dark:text-[#F5C242]" />
                            <span>Bergabung</span>
                          </span>
                        </th>
                        <th scope="col" className="px-4 py-3.5 text-right">
                          <span className="inline-flex items-center justify-end gap-1.5">
                            <ShoppingBag className="size-3.5 text-[#B8890D] dark:text-[#F5C242]" />
                            <span>Transaksi</span>
                          </span>
                        </th>
                        <th scope="col" className="px-5 py-3.5 text-right">
                          <span className="inline-flex items-center justify-end gap-1.5">
                            <Wallet className="size-3.5 text-[#B8890D] dark:text-[#F5C242]" />
                            <span>Total Belanja</span>
                          </span>
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-black/[0.06] dark:divide-white/[0.08]">
                      {paginatedCustomers.map((c, idx) => {
                        const orderCount = toSafeNumber(c.order_count);
                        const totalSpent = toSafeNumber(c.total_spent);
                        const avgSpent = orderCount > 0 ? totalSpent / orderCount : 0;
                        const tier = getCustomerTier(orderCount);
                        const name = getSafeName(c.full_name);
                        const email =
                          typeof c.email === 'string' && c.email.trim() ? c.email.trim() : null;
                        const phone =
                          typeof c.phone === 'string' && c.phone.trim() ? c.phone.trim() : null;
                        const waUrl = formatWaUrl(phone);

                        return (
                          <motion.tr
                            key={c.id}
                            initial={{ opacity: 0, y: 6 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{
                              duration: 0.22,
                              delay: Math.min(idx * 0.025, 0.16),
                              ease: EASE_OUT,
                            }}
                            className="transition-colors hover:bg-[#F7F8FA]/80 dark:hover:bg-[#171F28]/80"
                          >
                            <td className="px-5 py-3.5">
                              <div className="flex items-center gap-3">
                                <CustomerAvatar name={c.full_name} tier={tier} />
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <p className="truncate font-display text-sm font-bold tracking-tight text-[#141A21] dark:text-white">
                                      {name}
                                    </p>
                                    <CustomerStatusBadge tier={tier} />
                                  </div>
                                </div>
                              </div>
                            </td>

                            <td className="px-4 py-3.5 text-xs">
                              <div className="space-y-1">
                                <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                                  <Mail className="size-3.5 shrink-0 text-slate-400 dark:text-slate-500" />
                                  <span className="max-w-[210px] truncate">{email ?? '-'}</span>
                                  {email && (
                                    <CopyInlineButton
                                      value={email}
                                      copyKey={`${c.id}:email`}
                                      copiedKey={copiedKey}
                                      label={`email ${name}`}
                                      onCopy={handleCopy}
                                    />
                                  )}
                                </div>

                                <div className="flex items-center gap-1.5">
                                  {waUrl && phone ? (
                                    <a
                                      href={waUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex cursor-pointer items-center gap-1.5 font-mono font-semibold tabular-nums text-[#B8890D] transition-colors hover:text-[#141A21] dark:text-[#F5C242] dark:hover:text-white"
                                    >
                                      <Phone className="size-3.5 shrink-0" />
                                      <span>{phone}</span>
                                      <ExternalLink className="size-3 shrink-0" />
                                    </a>
                                  ) : (
                                    <span className="inline-flex items-center gap-1.5 font-mono tabular-nums text-slate-500 dark:text-slate-400">
                                      <Phone className="size-3.5 shrink-0 text-slate-400 dark:text-slate-500" />
                                      <span>{phone ?? '-'}</span>
                                    </span>
                                  )}
                                  {phone && (
                                    <CopyInlineButton
                                      value={phone}
                                      copyKey={`${c.id}:phone`}
                                      copiedKey={copiedKey}
                                      label={`nomor HP ${name}`}
                                      onCopy={handleCopy}
                                    />
                                  )}
                                </div>
                              </div>
                            </td>

                            <td className="whitespace-nowrap px-4 py-3.5 text-xs text-slate-500 dark:text-slate-400">
                              {formatDisplayDate(c.created_at)}
                            </td>

                            <td className="whitespace-nowrap px-4 py-3.5 text-right font-mono text-sm font-semibold tabular-nums text-[#141A21] dark:text-white">
                              {orderCount}x
                            </td>

                            <td className="whitespace-nowrap px-5 py-3.5 text-right">
                              <p className="font-mono text-sm font-bold tabular-nums text-[#B8890D] dark:text-[#F5C242]">
                                {formatDisplayCurrency(totalSpent)}
                              </p>
                              {orderCount > 0 && (
                                <p className="mt-0.5 font-mono text-[10px] tabular-nums text-slate-400 dark:text-slate-500">
                                  Avg {formatDisplayCurrency(avgSpent)}
                                </p>
                              )}
                            </td>
                          </motion.tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Mobile Cards */}
                <ul className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 sm:p-5 md:hidden">
                  {paginatedCustomers.map((c, idx) => (
                    <CustomerMobileCard
                      key={c.id}
                      customer={c}
                      index={idx}
                      copiedKey={copiedKey}
                      onCopy={handleCopy}
                    />
                  ))}
                </ul>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Pagination (only when items exceed smallest page size) */}
          {filtered.length > PAGE_SIZE_OPTIONS[0] && (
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