'use client';

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentType,
} from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  Award,
  Banknote,
  CheckCircle2,
  ClipboardList,
  Clock,
  Fuel,
  MessageSquarePlus,
  Package,
  Plus,
  RefreshCw,
  ShoppingBag,
  Store,
  TicketPercent,
  TrendingUp,
  Truck,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { PageHeader } from './PageHeader';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { createClient } from '@/lib/supabase/client';
import { apiFetch, errorMessage } from '@/lib/api';
import { formatDate, formatRupiah, orderCode } from '@/lib/format';
import { site } from '@/lib/site';
import type { AdminCustomer, AdminStats, Order, Product } from '@/lib/types';

type IconComponent = ComponentType<{ className?: string; strokeWidth?: number }>;
type StatTone = 'neutral' | 'amber' | 'rose' | 'emerald';
type PeriodKey = 'all' | '30d' | '7d';
type RankTab = 'products' | 'customers';

const EASE_OUT = [0.22, 1, 0.36, 1] as const;

const PERIOD_OPTIONS: ReadonlyArray<{ key: PeriodKey; label: string }> = [
  { key: 'all', label: 'Semua' },
  { key: '30d', label: '30 Hari' },
  { key: '7d', label: '7 Hari' },
];

const RANK_TABS: ReadonlyArray<{ key: RankTab; label: string }> = [
  { key: 'products', label: 'Produk Terlaris' },
  { key: 'customers', label: 'Pelanggan Aktif' },
];

const STAT_TONES: Record<StatTone, string> = {
  neutral:
    'border-black/[0.06] bg-[#F7F8FA] text-slate-600 dark:border-white/[0.08] dark:bg-[#171F28] dark:text-slate-300',
  amber:
    'border-[#F5C242]/30 bg-[#F5C242]/15 text-[#B8890D] dark:border-[#F5C242]/25 dark:bg-[#F5C242]/15 dark:text-[#F5C242]',
  rose:
    'border-rose-500/20 bg-rose-500/10 text-rose-600 dark:border-rose-500/25 dark:bg-rose-500/15 dark:text-rose-400',
  emerald:
    'border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:border-emerald-500/25 dark:bg-emerald-500/15 dark:text-emerald-400',
};

function getOrderTotal(order: Order): number {
  const raw =
    (order as unknown as Record<string, unknown>).total_price ?? order.total_amount ?? 0;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : 0;
}

function getInitials(name: string): string {
  const parts = (name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'P';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

async function fetchPendingRequestCount(): Promise<number> {
  try {
    const { count, error } = await createClient()
      .from('product_requests')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'pending');
    if (error) return 0;
    return count ?? 0;
  } catch {
    return 0;
  }
}

function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = 'neutral',
  href,
  index,
}: {
  label: string;
  value: string;
  hint?: string;
  icon: IconComponent;
  tone?: StatTone;
  href?: string;
  index: number;
}) {
  const inner = (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, delay: index * 0.04, ease: EASE_OUT }}
      whileTap={href ? { scale: 0.985 } : undefined}
      className="group flex h-full flex-col justify-between rounded-2xl border border-black/[0.07] bg-white p-4 transition-[transform,border-color] duration-200 hover:-translate-y-0.5 hover:border-black/[0.16] dark:border-white/[0.08] dark:bg-[#141B22] dark:hover:border-white/[0.18] sm:p-5"
    >
      <div className="flex items-start justify-between gap-2">
        <span
          className={`flex size-10 shrink-0 items-center justify-center rounded-xl border ${STAT_TONES[tone]}`}
        >
          <Icon className="size-4.5" strokeWidth={1.9} />
        </span>
        {href && (
          <ArrowUpRight
            className="size-4 shrink-0 text-slate-400 transition-[transform,color] duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-[#B8890D] dark:text-slate-500 dark:group-hover:text-[#F5C242]"
            strokeWidth={1.9}
          />
        )}
      </div>

      <div className="mt-4 min-w-0">
        <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400">
          {label}
        </p>
        <p className="mt-1 truncate font-mono text-xl font-bold tracking-tight tabular-nums text-[#141A21] dark:text-white sm:text-2xl">
          {value}
        </p>
        {hint && (
          <p className="mt-1 truncate text-xs text-slate-500 dark:text-slate-400">
            {hint}
          </p>
        )}
      </div>
    </motion.div>
  );

  return href ? (
    <Link href={href} className="block h-full cursor-pointer">
      {inner}
    </Link>
  ) : (
    inner
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-5 pb-8" aria-busy="true" aria-label="Memuat dashboard">
      <div className="h-16 w-full animate-pulse rounded-2xl bg-[#ECEFF3] dark:bg-[#141B22]" />
      <div className="h-28 w-full animate-pulse rounded-3xl bg-[#ECEFF3] dark:bg-[#141B22]" />
      <div className="grid grid-cols-2 gap-3.5 sm:gap-4 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className="h-36 animate-pulse rounded-2xl bg-[#ECEFF3] dark:bg-[#141B22]"
          />
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-12">
        <div className="h-80 animate-pulse rounded-3xl bg-[#ECEFF3] dark:bg-[#141B22] lg:col-span-7" />
        <div className="space-y-4 lg:col-span-5">
          <div className="h-38 animate-pulse rounded-3xl bg-[#ECEFF3] dark:bg-[#141B22]" />
          <div className="h-38 animate-pulse rounded-3xl bg-[#ECEFF3] dark:bg-[#141B22]" />
        </div>
      </div>
    </div>
  );
}

export function DashboardView() {
  const params = useParams<{ adminSlug: string }>();
  const rawSlug = params?.adminSlug;
  const slug =
    typeof rawSlug === 'string'
      ? rawSlug
      : Array.isArray(rawSlug)
        ? (rawSlug[0] ?? '')
        : '';
  const basePath = slug ? `/${slug}` : '';
  const brandName = site.namaWarung || 'Reefite';

  const mountedRef = useRef(true);
  const requestIdRef = useRef(0);

  const [stats, setStats] = useState<AdminStats | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [customers, setCustomers] = useState<AdminCustomer[]>([]);
  const [pendingRequests, setPendingRequests] = useState(0);
  const [referenceNow, setReferenceNow] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refreshError, setRefreshError] = useState<string | null>(null);

  const [period, setPeriod] = useState<PeriodKey>('all');
  const [rankTab, setRankTab] = useState<RankTab>('products');

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const loadData = useCallback(async (isManual = false) => {
    const reqId = ++requestIdRef.current;
    if (isManual) {
      setRefreshing(true);
      setRefreshError(null);
    } else {
      setLoading(true);
      setError(null);
    }

    try {
      const [statsRes, ordersRes, productsRes, customersRes, reqCount] =
        await Promise.all([
          apiFetch<AdminStats>('/api/admin/stats'),
          apiFetch<Order[]>('/api/admin/orders').catch(() => [] as Order[]),
          apiFetch<Product[]>('/api/admin/products').catch(() => [] as Product[]),
          apiFetch<AdminCustomer[]>('/api/admin/customers').catch(
            () => [] as AdminCustomer[],
          ),
          fetchPendingRequestCount(),
        ]);

      if (!mountedRef.current || reqId !== requestIdRef.current) return;

      setStats(statsRes);
      setOrders(Array.isArray(ordersRes) ? ordersRes : []);
      setProducts(Array.isArray(productsRes) ? productsRes : []);
      setCustomers(Array.isArray(customersRes) ? customersRes : []);
      setPendingRequests(reqCount);
      setReferenceNow(Date.now());
    } catch (e) {
      if (!mountedRef.current || reqId !== requestIdRef.current) return;
      const message = errorMessage(e);
      if (isManual) {
        setRefreshError(message);
      } else {
        setError(message);
      }
    } finally {
      if (mountedRef.current && reqId === requestIdRef.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  useEffect(() => {
    void loadData(false);
  }, [loadData]);

  const analytics = useMemo(() => {
    const allValidOrders = orders.filter((o) => o.status !== 'cancelled');
    const allTimeAvgOrder =
      allValidOrders.length > 0
        ? allValidOrders.reduce((acc, o) => acc + getOrderTotal(o), 0) /
          allValidOrders.length
        : 0;

    const cutoffMs =
      period === '7d' && referenceNow > 0
        ? referenceNow - 7 * 24 * 60 * 60 * 1000
        : period === '30d' && referenceNow > 0
          ? referenceNow - 30 * 24 * 60 * 60 * 1000
          : 0;

    const scopedOrders =
      period === 'all'
        ? orders
        : orders.filter((o) => {
            const ts = new Date(o.created_at ?? '').getTime();
            return Number.isFinite(ts) && ts >= cutoffMs;
          });

    const validOrders = scopedOrders.filter((o) => o.status !== 'cancelled');

    const statusCounts = {
      pending: scopedOrders.filter((o) => o.status === 'pending').length,
      processing: scopedOrders.filter((o) => o.status === 'processing').length,
      shipped: scopedOrders.filter((o) => o.status === 'shipped').length,
      completed: scopedOrders.filter((o) => o.status === 'completed').length,
      cancelled: scopedOrders.filter((o) => o.status === 'cancelled').length,
    };

    const totalOrders = scopedOrders.length;
    const completionRate =
      totalOrders > 0 ? Math.round((statusCounts.completed / totalOrders) * 100) : 0;

    const pickupCount = validOrders.filter((o) => o.delivery_method === 'pickup').length;
    const deliveryCount = validOrders.filter(
      (o) => o.delivery_method !== 'pickup',
    ).length;
    const fulfillmentTotal = pickupCount + deliveryCount;
    const deliveryRatio = fulfillmentTotal > 0 ? deliveryCount / fulfillmentTotal : 0;
    const pickupRatio = fulfillmentTotal > 0 ? pickupCount / fulfillmentTotal : 0;

    const productMap = new Map<string, { name: string; qty: number; revenue: number }>();
    validOrders.forEach((o) => {
      const items = Array.isArray(o.order_items) ? o.order_items : [];
      items.forEach((it) => {
        const displayName = (it.product_name ?? '').trim() || 'Produk';
        const key = displayName.toLowerCase();
        const rawQty = Number(it.quantity ?? 0);
        const rawPrice = Number(it.price_at_purchase ?? 0);
        const qty = Number.isFinite(rawQty) ? rawQty : 0;
        const price = Number.isFinite(rawPrice) ? rawPrice : 0;
        const prev = productMap.get(key) ?? { name: displayName, qty: 0, revenue: 0 };
        prev.qty += qty;
        prev.revenue += qty * price;
        productMap.set(key, prev);
      });
    });

    const topProducts = Array.from(productMap.values())
      .sort((a, b) => b.qty - a.qty || b.revenue - a.revenue)
      .slice(0, 5);

    const topCustomers = [...customers]
      .filter((c) => Number(c.total_spent ?? 0) > 0)
      .sort((a, b) => Number(b.total_spent ?? 0) - Number(a.total_spent ?? 0))
      .slice(0, 5);

    const bbmItems = products.filter((p) => {
      const cat = (p.category ?? '').toLowerCase();
      const name = (p.name ?? '').toLowerCase();
      return (
        cat.includes('bbm') ||
        name.includes('pertalite') ||
        name.includes('pertamax')
      );
    });

    return {
      allTimeAvgOrder,
      totalOrders,
      completionRate,
      statusCounts,
      pickupCount,
      deliveryCount,
      deliveryRatio,
      pickupRatio,
      topProducts,
      topCustomers,
      bbmItems,
    };
  }, [orders, products, customers, period, referenceNow]);

  if (loading && !stats) {
    return (
      <MotionConfig reducedMotion="user">
        <DashboardSkeleton />
      </MotionConfig>
    );
  }

  if (error || !stats) {
    return (
      <MotionConfig reducedMotion="user">
        <div className="mx-auto mt-8 max-w-md rounded-3xl border border-rose-500/20 bg-white p-6 text-center dark:border-rose-500/25 dark:bg-[#141B22]">
          <span className="mx-auto flex size-12 items-center justify-center rounded-2xl border border-rose-500/20 bg-rose-500/10 text-rose-600 dark:text-rose-400">
            <AlertTriangle className="size-5" />
          </span>
          <h2 className="mt-4 font-display text-lg font-bold tracking-tight text-[#141A21] dark:text-white">
            Gagal memuat dashboard
          </h2>
          <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
            {error ?? 'Terjadi gangguan saat mengambil data toko.'}
          </p>
          <button
            type="button"
            onClick={() => void loadData(false)}
            className="mt-5 inline-flex cursor-pointer items-center gap-2 rounded-full bg-[#F5C242] px-5 py-2.5 text-xs font-bold text-[#141A21] transition hover:bg-[#E8B32E] active:scale-[0.97]"
          >
            <RefreshCw className="size-3.5" />
            <span>Coba Lagi</span>
          </button>
        </div>
      </MotionConfig>
    );
  }

  const lowStockList = Array.isArray(stats.low_stock) ? stats.low_stock : [];
  const recentOrdersList = Array.isArray(stats.recent_orders) ? stats.recent_orders : [];
  const hasAlerts =
    stats.pending_orders > 0 || pendingRequests > 0 || lowStockList.length > 0;

  const statusRows = [
    {
      label: 'Menunggu Konfirmasi',
      count: analytics.statusCounts.pending,
      barColor: 'bg-[#F5C242]',
      icon: Clock,
    },
    {
      label: 'Sedang Diproses',
      count: analytics.statusCounts.processing,
      barColor: 'bg-sky-500',
      icon: Package,
    },
    {
      label: 'Sedang Diantar',
      count: analytics.statusCounts.shipped,
      barColor: 'bg-indigo-500',
      icon: Truck,
    },
    {
      label: 'Pesanan Selesai',
      count: analytics.statusCounts.completed,
      barColor: 'bg-emerald-500',
      icon: CheckCircle2,
    },
    {
      label: 'Dibatalkan',
      count: analytics.statusCounts.cancelled,
      barColor: 'bg-rose-500',
      icon: XCircle,
    },
  ];

  const quickLinks: Array<{
    href: string;
    label: string;
    icon: IconComponent;
    badge?: number;
  }> = [
    {
      href: `${basePath}/orders`,
      label: 'Pesanan',
      icon: ClipboardList,
      badge: stats.pending_orders,
    },
    {
      href: `${basePath}/request-barang`,
      label: 'Request',
      icon: MessageSquarePlus,
      badge: pendingRequests,
    },
    {
      href: `${basePath}/bbm`,
      label: 'BBM',
      icon: Fuel,
    },
    {
      href: `${basePath}/promos`,
      label: 'Promo',
      icon: TicketPercent,
    },
    {
      href: `${basePath}/customers`,
      label: 'Customer',
      icon: Users,
      badge: customers.length,
    },
  ];

  return (
    <MotionConfig reducedMotion="user">
      <div className="space-y-5 pb-10">
        <PageHeader
          eyebrow="Operasional"
          title="Dashboard"
          subtitle={`Ringkasan transaksi, stok, dan performa ${brandName}.`}
          action={
            <div className="flex flex-wrap items-center gap-2">
              <motion.button
                type="button"
                whileTap={{ scale: 0.97 }}
                onClick={() => void loadData(true)}
                disabled={refreshing}
                aria-label="Muat ulang data dashboard"
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border border-black/[0.08] bg-white px-3.5 text-xs font-semibold text-[#141A21] transition hover:border-black/[0.2] disabled:cursor-not-allowed disabled:opacity-60 dark:border-white/[0.1] dark:bg-[#141B22] dark:text-white dark:hover:border-white/[0.2]"
              >
                <RefreshCw
                  className={`size-3.5 ${refreshing ? 'animate-spin' : ''}`}
                  strokeWidth={2}
                />
                <span>{refreshing ? 'Memuat…' : 'Muat Ulang'}</span>
              </motion.button>

              <Link
                href={`${basePath}/orders`}
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border border-black/[0.08] bg-white px-4 text-xs font-semibold text-[#141A21] transition hover:-translate-y-0.5 hover:border-black/[0.2] dark:border-white/[0.1] dark:bg-[#141B22] dark:text-white dark:hover:border-white/[0.2]"
              >
                <ClipboardList className="size-3.5" strokeWidth={2} />
                <span>Cek Pesanan</span>
              </Link>

              <Link
                href={`${basePath}/products`}
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full bg-[#F5C242] px-4 text-xs font-bold text-[#141A21] transition hover:-translate-y-0.5 hover:bg-[#E8B32E]"
              >
                <Plus className="size-3.5" strokeWidth={2.4} />
                <span>Kelola Produk</span>
              </Link>
            </div>
          }
        />

        {/* Banner error ringan bila refresh manual gagal */}
        <AnimatePresence>
          {refreshError && (
            <motion.div
              key="refresh-error"
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2, ease: EASE_OUT }}
              role="alert"
              className="flex items-center justify-between gap-3 rounded-2xl border border-rose-500/20 bg-rose-500/10 px-4 py-2.5 text-xs font-medium text-rose-700 dark:border-rose-500/25 dark:bg-rose-500/15 dark:text-rose-300"
            >
              <span className="truncate">Gagal memperbarui data: {refreshError}</span>
              <button
                type="button"
                onClick={() => setRefreshError(null)}
                aria-label="Tutup pesan error"
                className="shrink-0 cursor-pointer rounded-full p-1 transition hover:bg-black/10 dark:hover:bg-white/10"
              >
                <X className="size-3.5" />
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Ringkasan Antrean & Akses Cepat (Datar, Bersih, Tanpa Gradient) */}
        <motion.section
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, ease: EASE_OUT }}
          className="rounded-3xl border border-black/[0.07] bg-white p-4 dark:border-white/[0.08] dark:bg-[#141B22] sm:p-5"
        >
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="min-w-0 space-y-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-base font-bold tracking-tight text-[#141A21] dark:text-white sm:text-lg">
                  Halo, Admin {brandName}
                </h2>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                    hasAlerts
                      ? 'border-[#F5C242]/35 bg-[#F5C242]/15 text-[#B8890D] dark:border-[#F5C242]/25 dark:text-[#F5C242]'
                      : 'border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:border-emerald-500/25 dark:text-emerald-400'
                  }`}
                >
                  <span
                    className={`size-1.5 rounded-full ${
                      hasAlerts ? 'bg-[#F5C242]' : 'bg-emerald-500'
                    }`}
                    aria-hidden="true"
                  />
                  {hasAlerts ? 'Perlu perhatian' : 'Semua terkendali'}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <Link
                  href={`${basePath}/orders`}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-black/[0.06] bg-[#F7F8FA] px-3 py-1 font-medium text-slate-600 transition hover:border-black/[0.16] hover:text-[#141A21] dark:border-white/[0.08] dark:bg-[#171F28] dark:text-slate-300 dark:hover:border-white/[0.18] dark:hover:text-white"
                >
                  <Clock className="size-3.5 text-[#B8890D] dark:text-[#F5C242]" />
                  <span className="font-mono font-bold tabular-nums text-[#141A21] dark:text-white">
                    {stats.pending_orders}
                  </span>
                  <span>pesanan menunggu</span>
                </Link>

                <Link
                  href={`${basePath}/request-barang`}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-black/[0.06] bg-[#F7F8FA] px-3 py-1 font-medium text-slate-600 transition hover:border-black/[0.16] hover:text-[#141A21] dark:border-white/[0.08] dark:bg-[#171F28] dark:text-slate-300 dark:hover:border-white/[0.18] dark:hover:text-white"
                >
                  <MessageSquarePlus className="size-3.5 text-[#B8890D] dark:text-[#F5C242]" />
                  <span className="font-mono font-bold tabular-nums text-[#141A21] dark:text-white">
                    {pendingRequests}
                  </span>
                  <span>request barang</span>
                </Link>

                <Link
                  href={`${basePath}/products`}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-black/[0.06] bg-[#F7F8FA] px-3 py-1 font-medium text-slate-600 transition hover:border-black/[0.16] hover:text-[#141A21] dark:border-white/[0.08] dark:bg-[#171F28] dark:text-slate-300 dark:hover:border-white/[0.18] dark:hover:text-white"
                >
                  <AlertTriangle
                    className={`size-3.5 ${
                      lowStockList.length > 0
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-emerald-600 dark:text-emerald-400'
                    }`}
                  />
                  <span className="font-mono font-bold tabular-nums text-[#141A21] dark:text-white">
                    {lowStockList.length}
                  </span>
                  <span>perlu restock</span>
                </Link>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 lg:shrink-0 lg:justify-end">
              {quickLinks.map(({ href, label, icon: Icon, badge }) => (
                <Link
                  key={href}
                  href={href}
                  className="group inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-black/[0.07] bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:-translate-y-0.5 hover:border-[#F5C242] hover:bg-[#F5C242] hover:text-[#141A21] dark:border-white/[0.08] dark:bg-[#171F28] dark:text-slate-200 dark:hover:border-[#F5C242] dark:hover:bg-[#F5C242] dark:hover:text-[#141A21]"
                >
                  <Icon className="size-3.5 shrink-0" strokeWidth={1.9} />
                  <span>{label}</span>
                  {badge != null && (
                    <span className="rounded-full bg-black/[0.05] px-1.5 py-0.5 font-mono text-[10px] font-bold leading-none tabular-nums text-slate-600 group-hover:bg-[#141A21]/12 group-hover:text-[#141A21] dark:bg-white/[0.08] dark:text-slate-300">
                      {badge}
                    </span>
                  )}
                </Link>
              ))}
            </div>
          </div>
        </motion.section>

        {/* 4 Kartu KPI Utama — 2x2 di mobile agar ringkas */}
        <section
          aria-label="Indikator utama"
          className="grid grid-cols-2 gap-3.5 sm:gap-4 xl:grid-cols-4"
        >
          <StatCard
            index={0}
            label="Total Omzet"
            value={formatRupiah(stats.total_revenue)}
            hint={`Rata-rata ${formatRupiah(Math.round(analytics.allTimeAvgOrder))} / order`}
            icon={Banknote}
            tone="amber"
            href={`${basePath}/orders`}
          />
          <StatCard
            index={1}
            label="Pesanan Hari Ini"
            value={`${stats.orders_today}`}
            hint={`${stats.pending_orders} menunggu konfirmasi`}
            icon={ClipboardList}
            tone="neutral"
            href={`${basePath}/orders`}
          />
          <StatCard
            index={2}
            label="Katalog Aktif"
            value={`${stats.active_products} / ${stats.total_products}`}
            hint="Produk siap dibeli"
            icon={Package}
            tone="neutral"
            href={`${basePath}/products`}
          />
          <StatCard
            index={3}
            label="Perlu Restock"
            value={`${lowStockList.length} item`}
            hint={lowStockList.length > 0 ? 'Stok aktif di bawah 5' : 'Semua stok aman'}
            icon={lowStockList.length > 0 ? AlertTriangle : CheckCircle2}
            tone={lowStockList.length > 0 ? 'rose' : 'emerald'}
            href={`${basePath}/products`}
          />
        </section>

        {/* Analitik Status Pesanan + Pengiriman & Stok BBM */}
        <div className="grid gap-4 lg:grid-cols-12">
          <motion.section
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, delay: 0.08, ease: EASE_OUT }}
            className="flex flex-col rounded-3xl border border-black/[0.07] bg-white p-5 dark:border-white/[0.08] dark:bg-[#141B22] lg:col-span-7"
          >
            <div className="flex flex-col gap-3 border-b border-black/[0.06] pb-4 dark:border-white/[0.08] sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2.5">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-black/[0.06] bg-[#F7F8FA] text-[#141A21] dark:border-white/[0.08] dark:bg-[#171F28] dark:text-slate-200">
                  <TrendingUp className="size-4" strokeWidth={2} />
                </span>
                <div>
                  <h3 className="font-display text-base font-bold tracking-tight text-[#141A21] dark:text-white">
                    Distribusi Status Pesanan
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-mono font-semibold tabular-nums text-[#141A21] dark:text-slate-200">
                      {analytics.totalOrders}
                    </span>{' '}
                    pesanan tercatat · penyelesaian{' '}
                    <span className="font-mono font-semibold tabular-nums text-[#B8890D] dark:text-[#F5C242]">
                      {analytics.completionRate}%
                    </span>
                  </p>
                </div>
              </div>

              {/* Filter Periode (Semua / 30 Hari / 7 Hari) */}
              <div
                role="tablist"
                aria-label="Filter periode analitik"
                className="inline-flex w-fit items-center gap-0.5 rounded-full border border-black/[0.06] bg-[#F7F8FA] p-0.5 dark:border-white/[0.08] dark:bg-[#171F28]"
              >
                {PERIOD_OPTIONS.map((opt) => {
                  const active = period === opt.key;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setPeriod(opt.key)}
                      className={`relative cursor-pointer rounded-full px-3 py-1 text-[11px] font-semibold transition-colors ${
                        active
                          ? 'text-[#141A21]'
                          : 'text-slate-500 hover:text-[#141A21] dark:text-slate-400 dark:hover:text-white'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="dashboard-period-pill"
                          transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                          className="absolute inset-0 rounded-full bg-[#F5C242]"
                          aria-hidden="true"
                        />
                      )}
                      <span className="relative z-10 whitespace-nowrap">{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mt-4 flex-1 space-y-3.5">
              {statusRows.map((row, idx) => {
                const ratio =
                  analytics.totalOrders > 0 ? row.count / analytics.totalOrders : 0;
                const pct = Math.round(ratio * 100);
                const Icon = row.icon;
                return (
                  <div key={row.label} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="flex min-w-0 items-center gap-2 font-medium text-[#141A21] dark:text-slate-200">
                        <Icon
                          className="size-3.5 shrink-0 text-slate-400 dark:text-slate-500"
                          strokeWidth={1.9}
                        />
                        <span className="truncate">{row.label}</span>
                      </span>
                      <span className="shrink-0 font-mono text-xs font-bold tabular-nums text-[#141A21] dark:text-white">
                        {row.count}{' '}
                        <span className="font-medium text-slate-400 dark:text-slate-500">
                          ({pct}%)
                        </span>
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[#ECEFF3] dark:bg-[#1E2732]">
                      <motion.div
                        initial={{ scaleX: 0 }}
                        animate={{ scaleX: Math.max(0, Math.min(1, ratio)) }}
                        transition={{
                          duration: 0.48,
                          delay: 0.06 + idx * 0.035,
                          ease: EASE_OUT,
                        }}
                        className={`h-full w-full origin-left rounded-full ${row.barColor}`}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="mt-5 flex items-center justify-between border-t border-black/[0.06] pt-3 text-xs dark:border-white/[0.08]">
              <span className="text-slate-500 dark:text-slate-400">
                Periode memengaruhi status, pengiriman, dan produk terlaris.
              </span>
              <Link
                href={`${basePath}/orders`}
                className="group inline-flex shrink-0 cursor-pointer items-center gap-1 font-semibold text-[#B8890D] transition hover:text-[#141A21] dark:text-[#F5C242] dark:hover:text-white"
              >
                <span>Detail</span>
                <ArrowRight className="size-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
              </Link>
            </div>
          </motion.section>

          <div className="flex flex-col gap-4 lg:col-span-5">
            {/* Preferensi Pengiriman */}
            <motion.section
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, delay: 0.12, ease: EASE_OUT }}
              className="rounded-3xl border border-black/[0.07] bg-white p-5 dark:border-white/[0.08] dark:bg-[#141B22]"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="flex items-center gap-2 font-display text-sm font-bold tracking-tight text-[#141A21] dark:text-white sm:text-base">
                  <Truck
                    className="size-4 text-[#B8890D] dark:text-[#F5C242]"
                    strokeWidth={2}
                  />
                  <span>Preferensi Pengiriman</span>
                </h3>
                <span className="font-mono text-[11px] font-semibold tabular-nums text-slate-500 dark:text-slate-400">
                  {analytics.deliveryCount + analytics.pickupCount} valid
                </span>
              </div>

              <div className="mt-3.5 grid grid-cols-2 gap-3">
                <div className="rounded-2xl border border-black/[0.06] bg-[#F7F8FA] p-3.5 dark:border-white/[0.08] dark:bg-[#171F28]">
                  <p className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    <span
                      className="size-2 shrink-0 rounded-full bg-[#F5C242]"
                      aria-hidden="true"
                    />
                    <Truck className="size-3.5 shrink-0" strokeWidth={1.9} />
                    <span className="truncate">Diantar Kurir</span>
                  </p>
                  <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-[#141A21] dark:text-white">
                    {analytics.deliveryCount}
                  </p>
                  <p className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                    {Math.round(analytics.deliveryRatio * 100)}% dari pesanan
                  </p>
                </div>

                <div className="rounded-2xl border border-black/[0.06] bg-[#F7F8FA] p-3.5 dark:border-white/[0.08] dark:bg-[#171F28]">
                  <p className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    <span
                      className="size-2 shrink-0 rounded-full bg-[#141A21] dark:bg-slate-400"
                      aria-hidden="true"
                    />
                    <Store className="size-3.5 shrink-0" strokeWidth={1.9} />
                    <span className="truncate">Ambil di Warung</span>
                  </p>
                  <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-[#141A21] dark:text-white">
                    {analytics.pickupCount}
                  </p>
                  <p className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                    {Math.round(analytics.pickupRatio * 100)}% dari pesanan
                  </p>
                </div>
              </div>

              <div
                aria-hidden="true"
                className="relative mt-3.5 h-2 w-full overflow-hidden rounded-full bg-[#ECEFF3] dark:bg-[#1E2732]"
              >
                <motion.div
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: analytics.deliveryRatio }}
                  transition={{ duration: 0.48, delay: 0.14, ease: EASE_OUT }}
                  className="absolute inset-y-0 left-0 w-full origin-left bg-[#F5C242]"
                />
                <motion.div
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: analytics.pickupRatio }}
                  transition={{ duration: 0.48, delay: 0.14, ease: EASE_OUT }}
                  className="absolute inset-y-0 right-0 w-full origin-right bg-[#141A21] dark:bg-slate-400"
                />
              </div>
            </motion.section>

            {/* Stok BBM Eceran */}
            <motion.section
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, delay: 0.16, ease: EASE_OUT }}
              className="flex flex-1 flex-col rounded-3xl border border-black/[0.07] bg-white p-5 dark:border-white/[0.08] dark:bg-[#141B22]"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="flex items-center gap-2 font-display text-sm font-bold tracking-tight text-[#141A21] dark:text-white sm:text-base">
                  <Fuel
                    className="size-4 text-[#B8890D] dark:text-[#F5C242]"
                    strokeWidth={2}
                  />
                  <span>Stok BBM Eceran</span>
                </h3>
                <Link
                  href={`${basePath}/bbm`}
                  className="group inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-[#B8890D] transition hover:text-[#141A21] dark:text-[#F5C242] dark:hover:text-white"
                >
                  <span>Kelola</span>
                  <ArrowRight className="size-3 transition-transform duration-200 group-hover:translate-x-0.5" />
                </Link>
              </div>

              {analytics.bbmItems.length === 0 ? (
                <p className="mt-4 rounded-2xl border border-dashed border-black/[0.08] bg-[#F7F8FA] px-4 py-6 text-center text-xs text-slate-500 dark:border-white/[0.1] dark:bg-[#171F28] dark:text-slate-400">
                  Belum ada data stok BBM eceran.
                </p>
              ) : (
                <div className="mt-3 space-y-2">
                  {analytics.bbmItems.map((b) => {
                    const stock = Number(b.stock ?? 0);
                    const unit = b.unit || 'liter';
                    return (
                      <div
                        key={b.id}
                        className="flex items-center justify-between gap-3 rounded-2xl border border-black/[0.06] bg-[#F7F8FA] px-3.5 py-2.5 text-xs dark:border-white/[0.08] dark:bg-[#171F28]"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-[#141A21] dark:text-white">
                            {b.name || 'BBM'}
                          </p>
                          <p className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                            {formatRupiah(b.price ?? 0)} / {unit}
                          </p>
                        </div>
                        <span
                          className={`shrink-0 rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-bold tabular-nums ${
                            stock <= 0
                              ? 'border-rose-500/20 bg-rose-500/10 text-rose-600 dark:border-rose-500/25 dark:text-rose-400'
                              : stock <= 5
                                ? 'border-[#F5C242]/35 bg-[#F5C242]/15 text-[#B8890D] dark:border-[#F5C242]/25 dark:text-[#F5C242]'
                                : 'border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:border-emerald-500/25 dark:text-emerald-400'
                          }`}
                        >
                          {stock} {unit}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </motion.section>
          </div>
        </div>

        {/* Pesanan Terbaru (7) & Peringatan Stok Menipis (5) */}
        <div className="grid gap-4 lg:grid-cols-12">
          <motion.section
            initial={{ opacity: 0, y: 12 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.3, ease: EASE_OUT }}
            className="rounded-3xl border border-black/[0.07] bg-white p-5 dark:border-white/[0.08] dark:bg-[#141B22] lg:col-span-7"
          >
            <div className="mb-3 flex items-center justify-between gap-2">
              <div>
                <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">
                  <span
                    className="size-1.5 rounded-full bg-[#F5C242]"
                    aria-hidden="true"
                  />
                  Antrean Masuk
                </p>
                <h2 className="mt-0.5 flex items-center gap-2 font-display text-base font-bold tracking-tight text-[#141A21] dark:text-white">
                  <ClipboardList className="size-4 text-slate-500 dark:text-slate-400" />
                  <span>Pesanan Terbaru</span>
                </h2>
              </div>
              <Link
                href={`${basePath}/orders`}
                className="group inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-[#B8890D] transition hover:text-[#141A21] dark:text-[#F5C242] dark:hover:text-white"
              >
                <span>Semua</span>
                <ArrowRight className="size-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
              </Link>
            </div>

            {recentOrdersList.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-black/[0.08] bg-[#F7F8FA] px-4 py-10 text-center dark:border-white/[0.1] dark:bg-[#171F28]">
                <ClipboardList className="size-6 text-slate-300 dark:text-slate-600" />
                <p className="mt-2 text-sm font-medium text-slate-500 dark:text-slate-400">
                  Belum ada pesanan masuk.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-black/[0.05] dark:divide-white/[0.06]">
                {recentOrdersList.map((o) => (
                  <li
                    key={o.id}
                    className="-mx-2 flex items-center justify-between gap-3 rounded-xl px-2 py-3 text-sm transition-colors hover:bg-[#F7F8FA] dark:hover:bg-[#171F28]"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium text-[#141A21] dark:text-white">
                        <span className="font-mono text-xs font-bold tabular-nums text-[#B8890D] dark:text-[#F5C242]">
                          {orderCode(o.id)}
                        </span>
                        <span className="mx-1.5 text-slate-300 dark:text-slate-600">·</span>
                        <span className="font-semibold">
                          {o.customer_name || 'Pelanggan'}
                        </span>
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        {formatDate(o.created_at)}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <span className="font-mono text-xs font-bold tabular-nums text-[#141A21] dark:text-white sm:text-sm">
                        {formatRupiah(o.total_amount ?? 0)}
                      </span>
                      <StatusBadge status={o.status} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </motion.section>

          <motion.section
            initial={{ opacity: 0, y: 12 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.3, delay: 0.05, ease: EASE_OUT }}
            className="rounded-3xl border border-black/[0.07] bg-white p-5 dark:border-white/[0.08] dark:bg-[#141B22] lg:col-span-5"
          >
            <div className="mb-3 flex items-center justify-between gap-2">
              <div>
                <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">
                  <span
                    className={`size-1.5 rounded-full ${
                      lowStockList.length > 0 ? 'bg-rose-500' : 'bg-emerald-500'
                    }`}
                    aria-hidden="true"
                  />
                  Inventaris
                </p>
                <h2 className="mt-0.5 flex items-center gap-2 font-display text-base font-bold tracking-tight text-[#141A21] dark:text-white">
                  <AlertTriangle
                    className={`size-4 ${
                      lowStockList.length > 0
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-slate-400'
                    }`}
                  />
                  <span>Peringatan Stok</span>
                </h2>
              </div>
              <Link
                href={`${basePath}/products`}
                className="group inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-[#B8890D] transition hover:text-[#141A21] dark:text-[#F5C242] dark:hover:text-white"
              >
                <span>Kelola</span>
                <ArrowRight className="size-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
              </Link>
            </div>

            {lowStockList.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-emerald-500/25 bg-emerald-500/5 px-4 py-10 text-center">
                <CheckCircle2 className="size-6 text-emerald-600 dark:text-emerald-400" />
                <p className="mt-2 text-sm font-semibold text-[#141A21] dark:text-white">
                  Semua stok aman
                </p>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Tidak ada produk aktif dengan stok di bawah 5 unit.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-black/[0.05] dark:divide-white/[0.06]">
                {lowStockList.map((p) => {
                  const qty = Number(p.stock ?? 0);
                  const isEmpty = qty <= 0;
                  return (
                    <li
                      key={p.id}
                      className="-mx-2 flex items-center justify-between gap-3 rounded-xl px-2 py-2.5 text-sm transition-colors hover:bg-[#F7F8FA] dark:hover:bg-[#171F28]"
                    >
                      <span className="truncate font-medium text-[#141A21] dark:text-slate-200">
                        {p.name || 'Produk'}
                      </span>
                      <span
                        className={`shrink-0 rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-bold tabular-nums ${
                          isEmpty
                            ? 'border-rose-500/20 bg-rose-500/10 text-rose-600 dark:border-rose-500/25 dark:text-rose-400'
                            : 'border-[#F5C242]/35 bg-[#F5C242]/15 text-[#B8890D] dark:border-[#F5C242]/25 dark:text-[#F5C242]'
                        }`}
                      >
                        {isEmpty ? 'Habis' : `Sisa ${qty} ${p.unit || 'unit'}`}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </motion.section>
        </div>

        {/* Switcher Mobile untuk Peringkat Produk vs Pelanggan */}
        <div
          role="tablist"
          aria-label="Pilih peringkat"
          className="flex w-full items-center gap-1 rounded-2xl border border-black/[0.07] bg-white p-1 dark:border-white/[0.08] dark:bg-[#141B22] lg:hidden"
        >
          {RANK_TABS.map((tab) => {
            const active = rankTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setRankTab(tab.key)}
                className={`relative flex-1 cursor-pointer rounded-xl py-2 text-xs font-semibold transition-colors ${
                  active
                    ? 'text-[#141A21]'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="dashboard-rank-tab"
                    transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                    className="absolute inset-0 rounded-xl bg-[#F5C242]"
                    aria-hidden="true"
                  />
                )}
                <span className="relative z-10">{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Produk Terlaris & Pelanggan Paling Aktif */}
        <div className="grid gap-4 lg:grid-cols-2">
          <motion.section
            initial={{ opacity: 0, y: 12 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.3, ease: EASE_OUT }}
            className={`rounded-3xl border border-black/[0.07] bg-white p-5 dark:border-white/[0.08] dark:bg-[#141B22] ${
              rankTab === 'products' ? 'block' : 'hidden lg:block'
            }`}
          >
            <div className="mb-3 flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 font-display text-base font-bold tracking-tight text-[#141A21] dark:text-white">
                <ShoppingBag
                  className="size-4 text-[#B8890D] dark:text-[#F5C242]"
                  strokeWidth={2}
                />
                <span>Produk Paling Laris</span>
              </h3>
              <Link
                href={`${basePath}/products`}
                className="group inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-[#B8890D] transition hover:text-[#141A21] dark:text-[#F5C242] dark:hover:text-white"
              >
                <span>Katalog</span>
                <ArrowRight className="size-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
              </Link>
            </div>

            {analytics.topProducts.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-black/[0.08] bg-[#F7F8FA] py-8 text-center text-xs text-slate-500 dark:border-white/[0.1] dark:bg-[#171F28] dark:text-slate-400">
                Belum ada data penjualan pada periode ini.
              </p>
            ) : (
              <ul className="divide-y divide-black/[0.05] dark:divide-white/[0.06]">
                {analytics.topProducts.map((item, idx) => (
                  <li
                    key={item.name.toLowerCase()}
                    className="-mx-2 flex items-center justify-between gap-3 rounded-xl px-2 py-2.5 text-sm transition-colors hover:bg-[#F7F8FA] dark:hover:bg-[#171F28]"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        className={`flex size-7 shrink-0 items-center justify-center rounded-lg font-mono text-[11px] font-bold tabular-nums ${
                          idx === 0
                            ? 'bg-[#F5C242] text-[#141A21]'
                            : 'border border-black/[0.06] bg-[#F7F8FA] text-slate-600 dark:border-white/[0.08] dark:bg-[#171F28] dark:text-slate-300'
                        }`}
                      >
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-[#141A21] dark:text-white">
                          {item.name}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Terjual{' '}
                          <span className="font-mono font-semibold tabular-nums">
                            {item.qty}
                          </span>{' '}
                          unit
                        </p>
                      </div>
                    </div>
                    <span className="shrink-0 font-mono text-xs font-bold tabular-nums text-[#B8890D] dark:text-[#F5C242]">
                      {formatRupiah(item.revenue)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </motion.section>

          <motion.section
            initial={{ opacity: 0, y: 12 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.3, delay: 0.05, ease: EASE_OUT }}
            className={`rounded-3xl border border-black/[0.07] bg-white p-5 dark:border-white/[0.08] dark:bg-[#141B22] ${
              rankTab === 'customers' ? 'block' : 'hidden lg:block'
            }`}
          >
            <div className="mb-3 flex items-center justify-between gap-2">
              <div>
                <h3 className="flex items-center gap-2 font-display text-base font-bold tracking-tight text-[#141A21] dark:text-white">
                  <Users
                    className="size-4 text-[#B8890D] dark:text-[#F5C242]"
                    strokeWidth={2}
                  />
                  <span>Pelanggan Paling Aktif</span>
                </h3>
                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  Berdasarkan akumulasi transaksi keseluruhan
                </p>
              </div>
              <Link
                href={`${basePath}/customers`}
                className="group inline-flex shrink-0 cursor-pointer items-center gap-1 text-xs font-semibold text-[#B8890D] transition hover:text-[#141A21] dark:text-[#F5C242] dark:hover:text-white"
              >
                <span>Customer</span>
                <ArrowRight className="size-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
              </Link>
            </div>

            {analytics.topCustomers.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-black/[0.08] bg-[#F7F8FA] py-8 text-center text-xs text-slate-500 dark:border-white/[0.1] dark:bg-[#171F28] dark:text-slate-400">
                Belum ada transaksi pelanggan.
              </p>
            ) : (
              <ul className="divide-y divide-black/[0.05] dark:divide-white/[0.06]">
                {analytics.topCustomers.map((c) => {
                  const name = c.full_name || 'Pelanggan';
                  return (
                    <li
                      key={c.id}
                      className="-mx-2 flex items-center justify-between gap-3 rounded-xl px-2 py-2.5 text-sm transition-colors hover:bg-[#F7F8FA] dark:hover:bg-[#171F28]"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[#141A21] font-mono text-[11px] font-bold text-white dark:bg-[#F5C242] dark:text-[#141A21]">
                          {getInitials(name)}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-[#141A21] dark:text-white">
                            {name}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            <span className="font-mono font-semibold tabular-nums">
                              {Number(c.order_count ?? 0)}
                            </span>{' '}
                            transaksi sukses
                          </p>
                        </div>
                      </div>
                      <span className="inline-flex shrink-0 items-center gap-1 font-mono text-xs font-bold tabular-nums text-[#B8890D] dark:text-[#F5C242]">
                        <Award className="size-3.5" strokeWidth={2} />
                        {formatRupiah(c.total_spent ?? 0)}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </motion.section>
        </div>
      </div>
    </MotionConfig>
  );
}