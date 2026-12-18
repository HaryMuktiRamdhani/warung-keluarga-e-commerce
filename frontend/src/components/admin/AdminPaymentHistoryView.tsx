'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  CreditCard,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Loader2,
  Receipt,
  Search,
  Wallet,
} from 'lucide-react';
import { PageHeader } from './PageHeader';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { apiFetch, errorMessage } from '@/lib/api';
import { exportPaymentsExcel, exportPaymentsPdf } from '@/lib/exportReports';
import { formatDate, formatRupiah, orderCode } from '@/lib/format';
import { paymentLabel } from '@/lib/constants';
import type { Order, PaymentMethod } from '@/lib/types';

const PROVIDER_LABELS: Record<string, string> = {
  seabank: 'SeaBank',
  jago: 'Bank Jago',
  dana: 'DANA (QRIS)',
  gopay: 'GoPay (QRIS)',
};

function getOrderTotal(o: Order): number {
  return Number((o as Order & { total_price?: number }).total_price ?? o.total_amount ?? 0);
}

function getCustomerName(o: Order): string {
  const row = o as Order & { customer_name?: string; profiles?: { full_name?: string } };
  return row.customer_name || row.profiles?.full_name || 'Pelanggan';
}

export function AdminPaymentHistoryView() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [query, setQuery] = useState('');
  const [methodFilter, setMethodFilter] = useState<'all' | PaymentMethod>('all');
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
      if (methodFilter !== 'all' && o.payment_method !== methodFilter) return false;
      if (startDate && o.created_at.slice(0, 10) < startDate) return false;
      if (endDate && o.created_at.slice(0, 10) > endDate) return false;
      if (q) {
        const code = orderCode(o.id).toLowerCase();
        const name = getCustomerName(o).toLowerCase();
        return code.includes(q) || name.includes(q);
      }
      return true;
    });
  }, [orders, query, methodFilter, startDate, endDate]);

  const summary = useMemo(() => {
    const valid = filtered.filter((o) => o.status !== 'cancelled');
    return {
      totalNominal: valid.reduce((s, o) => s + getOrderTotal(o), 0),
      nonCashCount: valid.filter((o) => o.payment_method === 'bank_transfer' || o.payment_method === 'qris').length,
      proofCount: filtered.filter((o) => Boolean(o.payment_proof_url)).length,
    };
  }, [filtered]);

  const filterLabel = `${methodFilter === 'all' ? 'Semua Metode' : paymentLabel(methodFilter)}${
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
        title="Riwayat Pembayaran"
        subtitle="Pantau metode pembayaran, bukti transfer/QRIS, dan export laporan Excel & PDF."
        action={
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={filtered.length === 0}
              onClick={() => exportPaymentsExcel(filtered, filterLabel)}
              className="btn-outline cursor-pointer border-emerald-500/40 py-2! text-xs! text-emerald-700 hover:bg-emerald-500/10 disabled:opacity-50 dark:text-emerald-300"
            >
              <FileSpreadsheet className="size-4" /> Export Excel
            </button>
            <button
              type="button"
              disabled={filtered.length === 0}
              onClick={() => exportPaymentsPdf(filtered, filterLabel)}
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
          <span className="grid size-11 place-items-center rounded-xl bg-warung-green/15 text-brand">
            <Wallet className="size-5" />
          </span>
          <div>
            <p className="text-xs text-warung-gray">Total Pembayaran Valid</p>
            <p className="font-mono text-xl font-bold text-brand">{formatRupiah(summary.totalNominal)}</p>
          </div>
        </div>
        <div className="card flex items-center gap-3 p-4">
          <span className="grid size-11 place-items-center rounded-xl bg-sky-500/15 text-sky-600 dark:text-sky-300">
            <CreditCard className="size-5" />
          </span>
          <div>
            <p className="text-xs text-warung-gray">Transaksi Non-Tunai</p>
            <p className="font-display text-xl font-bold text-warung-ink">{summary.nonCashCount}</p>
          </div>
        </div>
        <div className="card flex items-center gap-3 p-4">
          <span className="grid size-11 place-items-center rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-300">
            <Receipt className="size-5" />
          </span>
          <div>
            <p className="text-xs text-warung-gray">Bukti Transfer Terunggah</p>
            <p className="font-display text-xl font-bold text-warung-ink">{summary.proofCount}</p>
          </div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="card grid gap-3 p-4 md:grid-cols-4">
        <div className="relative">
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
          value={methodFilter}
          onChange={(e) => setMethodFilter(e.target.value as 'all' | PaymentMethod)}
          className="rounded-xl border border-line bg-warung-paper px-3 py-2 text-xs font-medium text-warung-ink outline-none focus:border-warung-green"
        >
          <option value="all">Semua Metode</option>
          <option value="cod">Bayar di Tempat (COD)</option>
          <option value="bank_transfer">Transfer Bank</option>
          <option value="qris">QRIS</option>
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

      {/* Tabel Pembayaran */}
      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="border-b border-line bg-warung-paper-dim/70 text-[11px] uppercase tracking-wider text-warung-gray">
              <tr>
                <th className="px-4 py-3">Kode</th>
                <th className="px-4 py-3">Tanggal</th>
                <th className="px-4 py-3">Pelanggan</th>
                <th className="px-4 py-3">Metode & Provider</th>
                <th className="px-4 py-3">Bukti Bayar</th>
                <th className="px-4 py-3 text-right">Nominal</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center text-warung-gray">
                    Tidak ada data pembayaran yang sesuai filter.
                  </td>
                </tr>
              ) : (
                filtered.map((o) => {
                  const isNonCash = o.payment_method === 'bank_transfer' || o.payment_method === 'qris';
                  return (
                    <tr key={o.id} className="hover:bg-warung-paper-dim/40">
                      <td className="px-4 py-3 font-mono font-bold text-brand">{orderCode(o.id)}</td>
                      <td className="px-4 py-3 whitespace-nowrap text-warung-gray">{formatDate(o.created_at)}</td>
                      <td className="px-4 py-3 font-medium text-warung-ink">{getCustomerName(o)}</td>
                      <td className="px-4 py-3 text-warung-gray">
                        {paymentLabel(o.payment_method)}
                        {o.payment_provider && (
                          <span className="block text-[11px] opacity-80">
                            {PROVIDER_LABELS[o.payment_provider] ?? o.payment_provider}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {o.payment_proof_url ? (
                          <a
                            href={o.payment_proof_url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 hover:underline dark:text-emerald-300"
                          >
                            Lihat Bukti <ExternalLink className="size-3" />
                          </a>
                        ) : isNonCash ? (
                          <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                            Belum Upload
                          </span>
                        ) : (
                          <span className="text-xs text-warung-gray">Tunai / COD</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-warung-ink">
                        {formatRupiah(getOrderTotal(o))}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={o.status} />
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}