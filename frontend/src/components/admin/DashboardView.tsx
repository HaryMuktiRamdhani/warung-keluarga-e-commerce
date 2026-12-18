'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  Banknote,
  CheckCircle2,
  Clock,
  Crown,
  Flame,
  Fuel,
  Loader2,
  Package,
  PackagePlus,
  Plus,
  ShoppingBag,
  Sparkles,
  Store,
  Ticket,
  TrendingUp,
  Truck,
  Users,
  XCircle,
} from 'lucide-react';
import { PageHeader } from './PageHeader';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { createClient } from '@/lib/supabase/client';
import { apiFetch, errorMessage } from '@/lib/api';
import { formatDate, formatRupiah, orderCode } from '@/lib/format';
import { site } from '@/lib/site';
import type { AdminCustomer, AdminStats, Order, Product } from '@/lib/types';

function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = 'green',
  href,
}: {
  label: string;
  value: string;
  hint?: string;
  icon: React.ComponentType<{ className?: string }>;
  tone?: 'green' | 'yellow' | 'red' | 'blue';
  href?: string;
}) {
  const tones = {
    green: 'bg-warung-green/12 text-brand ring-warung-green/20',
    yellow: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 ring-amber-500/20',
    red: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 ring-rose-500/20',
    blue: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 ring-sky-500/20',
  };

  const content = (
    <div className="card group flex h-full flex-col justify-between p-5 transition hover:-translate-y-0.5 hover:border-warung-green/40 hover:shadow-md">
      <div className="flex items-start justify-between gap-3">
        <span className={`grid size-12 shrink-0 place-items-center rounded-2xl ring-1 ${tones[tone]}`}>
          <Icon className="size-5" />
        </span>
        {href && (
          <ArrowRight className="size-4 text-warung-gray transition group-hover:translate-x-0.5 group-hover:text-brand" />
        )}
      </div>
      <div className="mt-4 min-w-0">
        <p className="text-xs font-medium uppercase tracking-wider text-warung-gray">{label}</p>
        <p className="mt-1 truncate font-display text-2xl font-bold text-warung-ink">{value}</p>
        {hint && <p className="mt-1 text-xs text-warung-gray">{hint}</p>}
      </div>
    </div>
  );

  return href ? (
    <Link href={href} className="block cursor-pointer">
      {content}
    </Link>
  ) : (
    content
  );
}

export function DashboardView() {
  const { adminSlug } = useParams<{ adminSlug: string }>();
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [customers, setCustomers] = useState<AdminCustomer[]>([]);
  const [pendingRequests, setPendingRequests] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      apiFetch<AdminStats>('/api/admin/stats'),
      apiFetch<Order[]>('/api/admin/orders').catch(() => []),
      apiFetch<Product[]>('/api/admin/products').catch(() => []),
      apiFetch<AdminCustomer[]>('/api/admin/customers').catch(() => []),
    ])
      .then(([s, o, p, c]) => {
        setStats(s);
        setOrders(o);
        setProducts(p);
        setCustomers(c);
      })
      .catch((e) => setError(errorMessage(e)));
  }, []);

  useEffect(() => {
    createClient()
      .from('product_requests')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'pending')
      .then(({ count }) => setPendingRequests(count ?? 0));
  }, []);

  const analytics = useMemo(() => {
    const validOrders = orders.filter((o) => o.status !== 'cancelled');
    const avgOrderValue =
      validOrders.length > 0
        ? validOrders.reduce((acc, o) => acc + Number((o as any).total_price ?? o.total_amount ?? 0), 0) / validOrders.length
        : 0;

    const statusCounts = {
      pending: orders.filter((o) => o.status === 'pending').length,
      processing: orders.filter((o) => o.status === 'processing').length,
      shipped: orders.filter((o) => o.status === 'shipped').length,
      completed: orders.filter((o) => o.status === 'completed').length,
      cancelled: orders.filter((o) => o.status === 'cancelled').length,
    };

    const pickupCount = validOrders.filter((o) => o.delivery_method === 'pickup').length;
    const deliveryCount = validOrders.filter((o) => o.delivery_method !== 'pickup').length;

    // Hitung produk terlaris dari order_items
    const productMap = new Map<string, { name: string; qty: number; revenue: number }>();
    validOrders.forEach((o) => {
      (o.order_items ?? []).forEach((it) => {
        const key = it.product_name;
        const prev = productMap.get(key) ?? { name: key, qty: 0, revenue: 0 };
        prev.qty += Number(it.quantity ?? 0);
        prev.revenue += Number(it.quantity ?? 0) * Number(it.price_at_purchase ?? 0);
        productMap.set(key, prev);
      });
    });
    const topProducts = Array.from(productMap.values())
      .sort((a, b) => b.qty - a.qty)
      .slice(0, 5);

    // Top Customer
    const topCustomers = [...customers]
      .filter((c) => c.total_spent > 0)
      .sort((a, b) => b.total_spent - a.total_spent)
      .slice(0, 4);

    // Stok BBM
    const bbmItems = products.filter(
      (p) =>
        p.category.toLowerCase().includes('bbm') ||
        p.name.toLowerCase().includes('pertalite') ||
        p.name.toLowerCase().includes('pertamax'),
    );

    return {
      totalOrders: orders.length,
      avgOrderValue,
      statusCounts,
      pickupCount,
      deliveryCount,
      topProducts,
      topCustomers,
      bbmItems,
    };
  }, [orders, products, customers]);

  if (error) {
    return (
      <p className="rounded-xl bg-rose-50 p-4 text-sm text-rose-700 dark:bg-rose-500/10 dark:text-rose-300">{error}</p>
    );
  }
  if (!stats) {
    return (
      <div className="grid place-items-center py-24 text-warung-gray">
        <Loader2 className="size-8 animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-8">
      <PageHeader
        title="Dashboard Operasional"
        subtitle={`Pusat kendali & analitik real-time ${site.namaWarung}`}
        action={
          <div className="flex flex-wrap gap-2">
            <Link href={`/${adminSlug}/orders`} className="btn-outline cursor-pointer py-2! text-xs!">
              <ShoppingBag className="size-4" /> Cek Pesanan
            </Link>
            <Link href={`/${adminSlug}/products`} className="btn-primary cursor-pointer py-2! text-xs!">
              <Plus className="size-4" /> Kelola Produk
            </Link>
          </div>
        }
      />

      {/* Hero Ringkasan Toko */}
      <section className="relative overflow-hidden rounded-3xl bg-linear-to-br from-warung-green-dark via-warung-green to-emerald-800 p-6 text-white shadow-soft-lg sm:p-7">
        <div className="relative z-10 flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
          <div className="max-w-xl space-y-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-warung-yellow backdrop-blur-xs">
              <Sparkles className="size-3.5" /> Ringkasan Performa Toko
            </span>
            <h2 className="font-display text-2xl font-bold leading-snug sm:text-3xl">
              Halo Admin {site.namaWarung}!
            </h2>
            <p className="text-sm leading-relaxed text-white/85">
              Saat ini terdapat <strong className="text-warung-yellow">{stats.pending_orders} pesanan menunggu konfirmasi</strong>,{' '}
              <strong className="text-warung-yellow">{pendingRequests} request barang baru</strong>, dan{' '}
              <strong className="text-warung-yellow">{stats.low_stock.length} produk</strong> perlu restock segera.
            </p>
          </div>

          {/* Akses Cepat */}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:w-auto lg:grid-cols-5">
            <Link
              href={`/${adminSlug}/orders`}
              className="flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl bg-white/12 px-4 py-3 text-center text-xs font-semibold text-white backdrop-blur-xs transition hover:bg-white/20"
            >
              <ShoppingBag className="size-5 text-warung-yellow" />
              <span>Pesanan ({stats.pending_orders})</span>
            </Link>
            <Link
              href={`/${adminSlug}/request-barang`}
              className="flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl bg-white/12 px-4 py-3 text-center text-xs font-semibold text-white backdrop-blur-xs transition hover:bg-white/20"
            >
              <PackagePlus className="size-5 text-warung-yellow" />
              <span>Request ({pendingRequests})</span>
            </Link>
            <Link
              href={`/${adminSlug}/bbm`}
              className="flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl bg-white/12 px-4 py-3 text-center text-xs font-semibold text-white backdrop-blur-xs transition hover:bg-white/20"
            >
              <Fuel className="size-5 text-warung-yellow" />
              <span>BBM Eceran</span>
            </Link>
            <Link
              href={`/${adminSlug}/promos`}
              className="flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl bg-white/12 px-4 py-3 text-center text-xs font-semibold text-white backdrop-blur-xs transition hover:bg-white/20"
            >
              <Ticket className="size-5 text-warung-yellow" />
              <span>Promo & Kupon</span>
            </Link>
            <Link
              href={`/${adminSlug}/customers`}
              className="flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl bg-white/12 px-4 py-3 text-center text-xs font-semibold text-white backdrop-blur-xs transition hover:bg-white/20"
            >
              <Users className="size-5 text-warung-yellow" />
              <span>Customer ({customers.length})</span>
            </Link>
          </div>
        </div>
      </section>

      {/* 4 Kartu KPI Utama */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total Omzet"
          value={formatRupiah(stats.total_revenue)}
          hint={`Rata-rata ${formatRupiah(Math.round(analytics.avgOrderValue))} / transaksi`}
          icon={Banknote}
          tone="green"
          href={`/${adminSlug}/orders`}
        />
        <StatCard
          label="Pesanan Hari Ini"
          value={`${stats.orders_today} Pesanan`}
          hint={`${stats.pending_orders} menunggu konfirmasi`}
          icon={ShoppingBag}
          tone="blue"
          href={`/${adminSlug}/orders`}
        />
        <StatCard
          label="Katalog Aktif"
          value={`${stats.active_products} / ${stats.total_products}`}
          hint="Item siap dibeli pelanggan"
          icon={Package}
          tone="yellow"
          href={`/${adminSlug}/products`}
        />
        <StatCard
          label="Perlu Restock"
          value={`${stats.low_stock.length} Item`}
          hint="Produk aktif stok < 5 unit"
          icon={AlertTriangle}
          tone={stats.low_stock.length ? 'red' : 'green'}
          href={`/${adminSlug}/products`}
        />
      </div>

      {/* SECTION 2: Alur Status Pesanan & Metode Pengiriman */}
      <div className="grid gap-6 lg:grid-cols-12">
        <section className="card p-5 lg:col-span-7">
          <div className="flex items-center justify-between border-b border-line pb-3.5">
            <div className="flex items-center gap-2.5">
              <span className="grid size-9 place-items-center rounded-xl bg-warung-green/10 text-brand">
                <TrendingUp className="size-5" />
              </span>
              <div>
                <h3 className="font-display text-base font-bold text-warung-ink">Distribusi Status Pesanan</h3>
                <p className="text-xs text-warung-gray">Total {analytics.totalOrders} riwayat pesanan tercatat</p>
              </div>
            </div>
            <Link href={`/${adminSlug}/orders`} className="cursor-pointer text-xs font-semibold text-brand hover:underline">
              Detail →
            </Link>
          </div>

          <div className="mt-4 space-y-3.5">
            {[
              { label: 'Menunggu Konfirmasi', count: analytics.statusCounts.pending, color: 'bg-amber-500', icon: Clock },
              { label: 'Sedang Diproses', count: analytics.statusCounts.processing, color: 'bg-sky-500', icon: Package },
              { label: 'Sedang Diantar', count: analytics.statusCounts.shipped, color: 'bg-indigo-500', icon: Truck },
              { label: 'Pesanan Selesai', count: analytics.statusCounts.completed, color: 'bg-emerald-500', icon: CheckCircle2 },
              { label: 'Dibatalkan', count: analytics.statusCounts.cancelled, color: 'bg-rose-500', icon: XCircle },
            ].map((row) => {
              const pct = analytics.totalOrders > 0 ? Math.round((row.count / analytics.totalOrders) * 100) : 0;
              const Icon = row.icon;
              return (
                <div key={row.label} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-2 font-medium text-warung-ink">
                      <Icon className="size-3.5 text-warung-gray" />
                      {row.label}
                    </span>
                    <span className="font-mono font-semibold text-warung-ink">
                      {row.count} <span className="text-warung-gray">({pct}%)</span>
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-warung-paper-dim">
                    <div className={`h-full rounded-full transition-all ${row.color}`} style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Metode Pengiriman & Monitoring Stok BBM */}
        <div className="space-y-6 lg:col-span-5">
          <section className="card p-5">
            <h3 className="flex items-center gap-2 font-display text-base font-bold text-warung-ink">
              <Truck className="size-5 text-brand" /> Preferensi Pengiriman
            </h3>
            <p className="mt-0.5 text-xs text-warung-gray">Perbandingan pesanan diantar kurir vs ambil di warung</p>

            <div className="mt-4 grid grid-cols-2 gap-3">
              <div className="rounded-2xl border border-line bg-warung-paper-dim/60 p-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-brand">
                  <Truck className="size-4" /> Diantar Kurir
                </div>
                <p className="mt-2 font-display text-2xl font-bold text-warung-ink">{analytics.deliveryCount}</p>
                <p className="text-[11px] text-warung-gray">Pesanan valid</p>
              </div>
              <div className="rounded-2xl border border-line bg-warung-paper-dim/60 p-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-amber-600 dark:text-amber-300">
                  <Store className="size-4" /> Ambil di Warung
                </div>
                <p className="mt-2 font-display text-2xl font-bold text-warung-ink">{analytics.pickupCount}</p>
                <p className="text-[11px] text-warung-gray">Pesanan valid</p>
              </div>
            </div>
          </section>

          <section className="card p-5">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-2 font-display text-base font-bold text-warung-ink">
                <Fuel className="size-5 text-brand" /> Stok BBM Eceran
              </h3>
              <Link href={`/${adminSlug}/bbm`} className="cursor-pointer text-xs font-semibold text-brand hover:underline">
                Kelola BBM →
              </Link>
            </div>
            {analytics.bbmItems.length === 0 ? (
              <p className="mt-3 text-xs text-warung-gray">Belum ada data stok BBM eceran.</p>
            ) : (
              <div className="mt-3 space-y-2.5">
                {analytics.bbmItems.map((b) => (
                  <div key={b.id} className="flex items-center justify-between rounded-xl border border-line bg-warung-paper-dim/50 px-3.5 py-2.5 text-xs">
                    <div>
                      <p className="font-semibold text-warung-ink">{b.name}</p>
                      <p className="text-warung-gray">{formatRupiah(b.price)} / {b.unit}</p>
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-1 font-mono font-bold ${
                        b.stock <= 0
                          ? 'bg-rose-500/15 text-rose-600 dark:text-rose-300'
                          : b.stock <= 5
                            ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                            : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      }`}
                    >
                      {b.stock} {b.unit}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>

      {/* SECTION 3: Pesanan Terbaru & Peringatan Stok Menipis */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="flex items-center gap-2 font-display text-base font-bold">
              <ShoppingBag className="size-5 text-brand" /> Pesanan Terbaru
            </h2>
            <Link href={`/${adminSlug}/orders`} className="cursor-pointer text-xs font-semibold text-brand hover:underline">
              Semua pesanan →
            </Link>
          </div>
          {stats.recent_orders.length === 0 ? (
            <p className="py-8 text-center text-sm text-warung-gray">Belum ada pesanan masuk.</p>
          ) : (
            <ul className="divide-y divide-line">
              {stats.recent_orders.map((o) => (
                <li key={o.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-warung-ink">
                      <span className="font-mono text-brand">{orderCode(o.id)}</span> · {o.customer_name}
                    </p>
                    <p className="text-xs text-warung-gray">{formatDate(o.created_at)}</p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="font-mono font-bold">{formatRupiah(o.total_amount)}</p>
                    <StatusBadge status={o.status} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="flex items-center gap-2 font-display text-base font-bold">
              <AlertTriangle className="size-5 text-rose-600 dark:text-rose-400" /> Peringatan Stok Menipis
            </h2>
            <Link href={`/${adminSlug}/products`} className="cursor-pointer text-xs font-semibold text-brand hover:underline">
              Kelola stok →
            </Link>
          </div>
          {stats.low_stock.length === 0 ? (
            <p className="py-8 text-center text-sm text-warung-gray">Semua stok produk dalam kondisi aman 🎉</p>
          ) : (
            <ul className="divide-y divide-line">
              {stats.low_stock.map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                  <span className="truncate font-medium text-warung-ink">{p.name}</span>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                      p.stock === 0
                        ? 'bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300'
                        : 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300'
                    }`}
                  >
                    {p.stock === 0 ? 'Stok Habis' : `Sisa ${p.stock} ${p.unit}`}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* SECTION 4: Produk Terlaris & Pelanggan Loyal */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card p-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="flex items-center gap-2 font-display text-base font-bold text-warung-ink">
              <Flame className="size-5 text-orange-500" /> Produk Paling Laris
            </h3>
            <Link href={`/${adminSlug}/products`} className="cursor-pointer text-xs font-semibold text-brand hover:underline">
              Lihat katalog →
            </Link>
          </div>
          {analytics.topProducts.length === 0 ? (
            <p className="py-8 text-center text-sm text-warung-gray">Belum ada data penjualan produk.</p>
          ) : (
            <ul className="divide-y divide-line">
              {analytics.topProducts.map((item, idx) => (
                <li key={item.name} className="flex items-center justify-between gap-3 py-3 text-sm">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-warung-yellow/25 font-mono text-xs font-bold text-warung-ink">
                      #{idx + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-warung-ink">{item.name}</p>
                      <p className="text-xs text-warung-gray">Terjual {item.qty} unit</p>
                    </div>
                  </div>
                  <span className="shrink-0 font-mono text-xs font-bold text-brand">{formatRupiah(item.revenue)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card p-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="flex items-center gap-2 font-display text-base font-bold text-warung-ink">
              <Crown className="size-5 text-amber-500" /> Pelanggan Paling Aktif
            </h3>
            <Link href={`/${adminSlug}/customers`} className="cursor-pointer text-xs font-semibold text-brand hover:underline">
              Data customer →
            </Link>
          </div>
          {analytics.topCustomers.length === 0 ? (
            <p className="py-8 text-center text-sm text-warung-gray">Belum ada transaksi pelanggan.</p>
          ) : (
            <ul className="divide-y divide-line">
              {analytics.topCustomers.map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-warung-green/15 font-display text-xs font-bold text-brand">
                      {(c.full_name || 'C').charAt(0).toUpperCase()}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-warung-ink">{c.full_name || 'Pelanggan'}</p>
                      <p className="text-xs text-warung-gray">{c.order_count} transaksi sukses</p>
                    </div>
                  </div>
                  <span className="inline-flex shrink-0 items-center gap-1 font-mono text-xs font-bold text-brand">
                    <Award className="size-3.5" /> {formatRupiah(c.total_spent)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}