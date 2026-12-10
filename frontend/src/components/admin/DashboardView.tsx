'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { AlertTriangle, Banknote, Loader2, Package, ShoppingBag } from 'lucide-react';
import { PageHeader } from './PageHeader';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { apiFetch, errorMessage } from '@/lib/api';
import { formatDate, formatRupiah, orderCode } from '@/lib/format';
import type { AdminStats } from '@/lib/types';

function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = 'green',
}: {
  label: string;
  value: string;
  hint?: string;
  icon: React.ComponentType<{ className?: string }>;
  tone?: 'green' | 'yellow' | 'red' | 'blue';
}) {
  const tones = {
    green: 'bg-warung-green/10 text-brand',
    yellow: 'bg-warung-yellow/20 text-amber-700 dark:text-amber-300',
    red: 'bg-rose-100 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300',
    blue: 'bg-sky-100 dark:bg-sky-500/15 text-sky-700 dark:text-sky-300',
  };
  return (
    <div className="card flex items-start gap-4 p-5">
      <span className={`grid size-11 shrink-0 place-items-center rounded-xl ${tones[tone]}`}>
        <Icon className="size-5" />
      </span>
      <div className="min-w-0">
        <p className="text-sm text-warung-gray">{label}</p>
        <p className="truncate font-display text-2xl font-bold">{value}</p>
        {hint && <p className="text-xs text-warung-gray">{hint}</p>}
      </div>
    </div>
  );
}

export function DashboardView() {
  const { adminSlug } = useParams<{ adminSlug: string }>();
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<AdminStats>('/api/admin/stats')
      .then(setStats)
      .catch((e) => setError(errorMessage(e)));
  }, []);

  if (error) return <p className="rounded-xl bg-rose-50 dark:bg-rose-500/10 p-4 text-sm text-rose-700 dark:text-rose-300">{error}</p>;
  if (!stats)
    return (
      <div className="grid place-items-center py-24 text-warung-gray">
        <Loader2 className="size-8 animate-spin" />
      </div>
    );

  return (
    <>
      <PageHeader title="Dashboard" subtitle="Ringkasan toko hari ini" />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total Pendapatan"
          value={formatRupiah(stats.total_revenue)}
          hint="Pesanan diproses, dikirim & selesai"
          icon={Banknote}
        />
        <StatCard
          label="Pesanan Masuk Hari Ini"
          value={String(stats.orders_today)}
          hint={`${stats.pending_orders} menunggu konfirmasi`}
          icon={ShoppingBag}
          tone="blue"
        />
        <StatCard
          label="Total Produk"
          value={String(stats.total_products)}
          hint={`${stats.active_products} aktif dijual`}
          icon={Package}
          tone="yellow"
        />
        <StatCard
          label="Stok Menipis"
          value={String(stats.low_stock.length)}
          hint="Produk aktif dengan stok < 5"
          icon={AlertTriangle}
          tone={stats.low_stock.length ? 'red' : 'green'}
        />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section className="card p-5">
          <h2 className="mb-3 flex items-center gap-2 font-semibold">
            <AlertTriangle className="size-5 text-rose-600 dark:text-rose-400" /> Peringatan Stok Menipis
          </h2>
          {stats.low_stock.length === 0 ? (
            <p className="py-6 text-center text-sm text-warung-gray">Semua stok aman 🎉</p>
          ) : (
            <ul className="divide-y divide-line">
              {stats.low_stock.map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                  <span className="truncate">{p.name}</span>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                      p.stock === 0 ? 'bg-rose-100 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300' : 'bg-amber-100 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300'
                    }`}
                  >
                    {p.stock === 0 ? 'Habis' : `Sisa ${p.stock} ${p.unit}`}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <Link href={`/${adminSlug}/products`} className="mt-3 inline-block text-sm font-medium text-brand hover:underline">
            Kelola stok →
          </Link>
        </section>

        <section className="card p-5">
          <h2 className="mb-3 flex items-center gap-2 font-semibold">
            <ShoppingBag className="size-5 text-brand" /> Pesanan Terbaru
          </h2>
          {stats.recent_orders.length === 0 ? (
            <p className="py-6 text-center text-sm text-warung-gray">Belum ada pesanan.</p>
          ) : (
            <ul className="divide-y divide-line">
              {stats.recent_orders.map((o) => (
                <li key={o.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                  <div className="min-w-0">
                    <p className="truncate font-medium">
                      {orderCode(o.id)} · {o.customer_name}
                    </p>
                    <p className="text-xs text-warung-gray">{formatDate(o.created_at)}</p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="font-semibold">{formatRupiah(o.total_amount)}</p>
                    <StatusBadge status={o.status} />
                  </div>
                </li>
              ))}
            </ul>
          )}
          <Link href={`/${adminSlug}/orders`} className="mt-3 inline-block text-sm font-medium text-brand hover:underline">
            Lihat semua pesanan →
          </Link>
        </section>
      </div>
    </>
  );
}
