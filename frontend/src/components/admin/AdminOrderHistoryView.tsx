'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  FileSpreadsheet,
  FileText,
  Loader2,
  Search,
  ShoppingBag,
  TrendingUp,
} from 'lucide-react';
import { PageHeader } from './PageHeader';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { apiFetch, errorMessage } from '@/lib/api';
import { exportOrdersExcel, exportOrdersPdf } from '@/lib/exportReports';
import { formatDate, formatRupiah, orderCode } from '@/lib/format';
import { ORDER_STATUS, paymentLabel } from '@/lib/constants';
import type { Order, OrderStatus } from '@/lib/types';

function getOrderTotal(o: Order): number {
  return Number((o as Order & { total_price?: number }).total_price ?? o.total_amount ?? 0);
}

function getCustomerName(o: Order): string {
  const row = o as Order & { customer_name?: string; profiles?: { full_name?: string } };
  return row.customer_name || row.profiles?.full_name || 'Pelanggan';
}

export function AdminOrderHistoryView() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | OrderStatus>('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  useEffect(() => {
    apiFetch<Order[]>('/api/admin/orders')
      .then((data) => setOrders(data ?? []))
      .catch((e) => setError(errorMessage(e)))
      .finally(() => setLoading(false));
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return orders.filter((o) => {
      if (statusFilter !== 'all' && o.status !== statusFilter) return false;
      if (startDate && o.created_at.slice(0, 10) < startDate) return false;
      if (endDate && o.created_at.slice(0, 10) > endDate) return false;
      if (q) {
        const code = orderCode(o.id).toLowerCase();
        const name = getCustomerName(o).toLowerCase();
        return code.includes(q) || name.includes(q);
      }
      return true;
    });
  }, [orders, query, statusFilter, startDate, endDate]);

  const summary = useMemo(() => {
    const valid = filtered.filter((o) => o.status !== 'cancelled');
    return {
      total: filtered.length,
      completed: filtered.filter((o) => o.status === 'completed').length,
      revenue: valid.reduce((s, o) => s + getOrderTotal(o), 0),
    };
  }, [filtered]);

  const filterLabel = `${statusFilter === 'all' ? 'Semua Status' : ORDER_STATUS[statusFilter].label}${
    startDate || endDate ? ` (${startDate || 'awal'} s/d ${endDate || 'sekarang'})` : ''
  }`;

  if (loading) {
    return (
      <div className="grid place-items-center py-24 text-warung-gray">
        <Loader2 className="size-8 animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-8">
      <PageHeader
        title="Riwayat Pesanan"
        subtitle="Arsip lengkap transaksi pesanan beserta fitur export laporan Excel & PDF."
        action={
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={filtered.length === 0}
              onClick={() => exportOrdersExcel(filtered, filterLabel)}
              className="btn-outline cursor-pointer border-emerald-500/40 py-2! text-xs! text-emerald-700 hover:bg-emerald-500/10 disabled:opacity-50 dark:text-emerald-300"
            >
              <FileSpreadsheet className="size-4" /> Export Excel
            </button>
            <button
              type="button"
              disabled={filtered.length === 0}
              onClick={() => exportOrdersPdf(filtered, filterLabel)}
              className="btn-primary cursor-pointer py-2! text-xs! disabled:opacity-50"
            >
              <FileText className="size-4" /> Export PDF
            </button>
          </div>
        }
      />

      {error && (
        <p className="rounded-xl bg-rose-500/10 p-4 text-sm text-rose-600 dark:text-rose-300">{error}</p>
      )}

      {/* Ringkasan KPI */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="card flex items-center gap-3 p-4">
          <span className="grid size-11 place-items-center rounded-xl bg-sky-500/15 text-sky-600 dark:text-sky-300">
            <ShoppingBag className="size-5" />
          </span>
          <div>
            <p className="text-xs text-warung-gray">Total Pesanan</p>
            <p className="font-display text-xl font-bold text-warung-ink">{summary.total}</p>
          </div>
        </div>
        <div className="card flex items-center gap-3 p-4">
          <span className="grid size-11 place-items-center rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-300">
            <CheckCircle2 className="size-5" />
          </span>
          <div>
            <p className="text-xs text-warung-gray">Pesanan Selesai</p>
            <p className="font-display text-xl font-bold text-warung-ink">{summary.completed}</p>
          </div>
        </div>
        <div className="card flex items-center gap-3 p-4">
          <span className="grid size-11 place-items-center rounded-xl bg-warung-green/15 text-brand">
            <TrendingUp className="size-5" />
          </span>
          <div>
            <p className="text-xs text-warung-gray">Omzet Valid</p>
            <p className="font-mono text-xl font-bold text-brand">{formatRupiah(summary.revenue)}</p>
          </div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="card grid gap-3 p-4 md:grid-cols-4">
        <div className="relative md:col-span-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-warung-gray" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari kode / nama…"
            className="w-full rounded-xl border border-line bg-warung-paper py-2 pl-9 pr-3 text-xs text-warung-ink outline-none focus:border-warung-green"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | OrderStatus)}
          className="rounded-xl border border-line bg-warung-paper px-3 py-2 text-xs font-medium text-warung-ink outline-none focus:border-warung-green"
        >
          <option value="all">Semua Status</option>
          {Object.entries(ORDER_STATUS).map(([key, val]) => (
            <option key={key} value={key}>
              {val.label}
            </option>
          ))}
        </select>
        <input
          type="date"
          value={startDate}
          onChange={(e) => setStartDate(e.target.value)}
          className="rounded-xl border border-line bg-warung-paper px-3 py-2 text-xs text-warung-ink outline-none focus:border-warung-green"
        />
        <input
          type="date"
          value={endDate}
          onChange={(e) => setEndDate(e.target.value)}
          className="rounded-xl border border-line bg-warung-paper px-3 py-2 text-xs text-warung-ink outline-none focus:border-warung-green"
        />
      </div>

      {/* Tabel Data */}
      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="border-b border-line bg-warung-paper-dim/70 text-[11px] uppercase tracking-wider text-warung-gray">
              <tr>
                <th className="px-4 py-3">Kode</th>
                <th className="px-4 py-3">Tanggal</th>
                <th className="px-4 py-3">Pelanggan</th>
                <th className="px-4 py-3">Pengiriman</th>
                <th className="px-4 py-3">Metode</th>
                <th className="px-4 py-3 text-right">Total</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center text-warung-gray">
                    Tidak ada data riwayat pesanan yang sesuai filter.
                  </td>
                </tr>
              ) : (
                filtered.map((o) => (
                  <tr key={o.id} className="hover:bg-warung-paper-dim/40">
                    <td className="px-4 py-3 font-mono font-bold text-brand">{orderCode(o.id)}</td>
                    <td className="px-4 py-3 whitespace-nowrap text-warung-gray">{formatDate(o.created_at)}</td>
                    <td className="px-4 py-3 font-medium text-warung-ink">{getCustomerName(o)}</td>
                    <td className="px-4 py-3 text-warung-gray">
                      {o.delivery_method === 'pickup' ? 'Ambil di Warung' : `Diantar (${o.distance_km ?? 0} km)`}
                    </td>
                    <td className="px-4 py-3 text-warung-gray">{paymentLabel(o.payment_method)}</td>
                    <td className="px-4 py-3 text-right font-mono font-bold text-warung-ink">
                      {formatRupiah(getOrderTotal(o))}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={o.status} />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}