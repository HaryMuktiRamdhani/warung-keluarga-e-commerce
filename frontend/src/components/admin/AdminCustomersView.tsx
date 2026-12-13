'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpDown,
  Award,
  Calendar,
  ExternalLink,
  Loader2,
  Mail,
  Phone,
  Search,
  ShoppingBag,
  User,
  UserCheck,
  Users,
  Wallet,
} from 'lucide-react';
import { PageHeader } from './PageHeader';
import { apiFetch, errorMessage } from '@/lib/api';
import { formatDate, formatRupiah } from '@/lib/format';
import type { AdminCustomer } from '@/lib/types';

type SegmentFilter = 'all' | 'active' | 'loyal' | 'inactive';
type SortMode = 'spent_desc' | 'orders_desc' | 'newest';

export function AdminCustomersView() {
  const [customers, setCustomers] = useState<AdminCustomer[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [segment, setSegment] = useState<SegmentFilter>('all');
  const [sortBy, setSortBy] = useState<SortMode>('spent_desc');

  useEffect(() => {
    apiFetch<AdminCustomer[]>('/api/admin/customers')
      .then(setCustomers)
      .catch((e) => setError(errorMessage(e)));
  }, []);

  const summary = useMemo(() => {
    const list = customers ?? [];
    const activeCount = list.filter((c) => c.order_count > 0).length;
    const totalRevenue = list.reduce((sum, c) => sum + Number(c.total_spent ?? 0), 0);
    return { total: list.length, activeCount, totalRevenue };
  }, [customers]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = (customers ?? []).filter((c) => {
      const matchQuery =
        !q ||
        c.full_name.toLowerCase().includes(q) ||
        (c.email ?? '').toLowerCase().includes(q) ||
        (c.phone ?? '').includes(q);

      if (!matchQuery) return false;
      if (segment === 'active') return c.order_count > 0;
      if (segment === 'loyal') return c.order_count >= 3;
      if (segment === 'inactive') return c.order_count === 0;
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'spent_desc') return Number(b.total_spent) - Number(a.total_spent);
      if (sortBy === 'orders_desc') return Number(b.order_count) - Number(a.order_count);
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    });
  }, [customers, query, segment, sortBy]);

  if (error) {
    return (
      <p className="rounded-xl bg-rose-50 p-4 text-sm text-rose-700 dark:bg-rose-500/10 dark:text-rose-300">{error}</p>
    );
  }

  return (
    <>
      <PageHeader
        title="Data Customer"
        subtitle="Daftar pelanggan terdaftar, kontak WhatsApp, riwayat transaksi, dan total belanja"
      />

      {/* Ringkasan Statistik Customer */}
      {customers !== null && (
        <div className="mb-6 grid gap-4 sm:grid-cols-3">
          <div className="card flex items-center gap-3.5 p-4">
            <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-warung-green/12 text-brand">
              <Users className="size-5" />
            </span>
            <div>
              <p className="text-xs text-warung-gray">Total Customer</p>
              <p className="font-display text-xl font-bold text-warung-ink">{summary.total} Akun</p>
            </div>
          </div>

          <div className="card flex items-center gap-3.5 p-4">
            <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-sky-500/15 text-sky-600 dark:text-sky-300">
              <UserCheck className="size-5" />
            </span>
            <div>
              <p className="text-xs text-warung-gray">Pernah Bertransaksi</p>
              <p className="font-display text-xl font-bold text-warung-ink">{summary.activeCount} Customer</p>
            </div>
          </div>

          <div className="card flex items-center gap-3.5 p-4">
            <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-amber-500/15 text-amber-600 dark:text-amber-300">
              <Wallet className="size-5" />
            </span>
            <div>
              <p className="text-xs text-warung-gray">Akumulasi Belanja</p>
              <p className="font-display text-xl font-bold text-brand">{formatRupiah(summary.totalRevenue)}</p>
            </div>
          </div>
        </div>
      )}

      {/* Search & Urutan */}
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative max-w-md flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-warung-gray" />
          <input
            className="input pl-10!"
            placeholder="Cari nama, email, atau nomor HP…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>

        <div className="flex items-center gap-2">
          <ArrowUpDown className="size-4 shrink-0 text-warung-gray" />
          <select
            className="input w-auto! cursor-pointer py-2! text-xs! sm:text-sm!"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortMode)}
          >
            <option value="spent_desc">Total Belanja Tertinggi</option>
            <option value="orders_desc">Transaksi Terbanyak</option>
            <option value="newest">Terbaru Bergabung</option>
          </select>
        </div>
      </div>

      {/* Filter Segmen Customer */}
      <div className="-mx-4 mb-5 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
        {[
          { id: 'all', label: 'Semua Customer' },
          { id: 'active', label: 'Pernah Belanja' },
          { id: 'loyal', label: 'Pelanggan Setia (≥ 3x)' },
          { id: 'inactive', label: 'Belum Pernah Belanja' },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSegment(tab.id as SegmentFilter)}
            className={`shrink-0 cursor-pointer rounded-full border px-3.5 py-1.5 text-xs font-semibold transition sm:text-sm ${
              segment === tab.id
                ? 'border-warung-green bg-warung-green text-white shadow-xs'
                : 'border-line bg-surface text-warung-ink hover:border-warung-green/40'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {customers === null ? (
        <div className="grid place-items-center py-24 text-warung-gray">
          <Loader2 className="size-8 animate-spin" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="card px-6 py-16 text-center text-sm text-warung-gray">
          Tidak ada customer yang sesuai dengan filter.
        </div>
      ) : (
        <>
          {/* Tabel (Desktop) */}
          <div className="card hidden overflow-x-auto md:block">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line bg-warung-paper text-xs uppercase tracking-wide text-warung-gray">
                <tr>
                  <th className="px-4 py-3.5">
                    <span className="inline-flex items-center gap-1.5">
                      <User className="size-3.5 text-brand" /> Customer
                    </span>
                  </th>
                  <th className="px-4 py-3.5">
                    <span className="inline-flex items-center gap-1.5">
                      <Phone className="size-3.5 text-brand" /> Kontak
                    </span>
                  </th>
                  <th className="px-4 py-3.5">
                    <span className="inline-flex items-center gap-1.5">
                      <Calendar className="size-3.5 text-brand" /> Bergabung
                    </span>
                  </th>
                  <th className="px-4 py-3.5 text-right">
                    <span className="inline-flex items-center justify-end gap-1.5">
                      <ShoppingBag className="size-3.5 text-brand" /> Transaksi
                    </span>
                  </th>
                  <th className="px-4 py-3.5 text-right">
                    <span className="inline-flex items-center justify-end gap-1.5">
                      <Wallet className="size-3.5 text-brand" /> Total Belanja
                    </span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {filtered.map((c) => {
                  const isLoyal = c.order_count >= 3;
                  return (
                    <tr key={c.id} className="transition hover:bg-black/2 dark:hover:bg-white/3">
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-3">
                          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-warung-green/12 font-display text-xs font-bold text-brand">
                            {(c.full_name || 'C').charAt(0).toUpperCase()}
                          </span>
                          <div>
                            <p className="flex items-center gap-1.5 font-semibold text-warung-ink">
                              {c.full_name || '-'}
                              {isLoyal && (
                                <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300">
                                  <Award className="size-3" /> Setia
                                </span>
                              )}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-warung-gray">
                        <p className="flex items-center gap-1.5">
                          <Mail className="size-3.5 shrink-0" /> {c.email || '-'}
                        </p>
                        {c.phone ? (
                          <a
                            href={`https://wa.me/${c.phone.replace(/^0/, '62').replace(/\D/g, '')}`}
                            target="_blank"
                            rel="noreferrer"
                            className="mt-1 inline-flex cursor-pointer items-center gap-1 font-medium text-brand hover:underline"
                          >
                            <Phone className="size-3.5 shrink-0" /> {c.phone} <ExternalLink className="size-3" />
                          </a>
                        ) : (
                          <p className="mt-1 flex items-center gap-1.5">
                            <Phone className="size-3.5 shrink-0" /> -
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-warung-gray">{formatDate(c.created_at)}</td>
                      <td className="px-4 py-3.5 text-right font-mono font-semibold">{c.order_count}x</td>
                      <td className="px-4 py-3.5 text-right font-mono font-bold text-brand">
                        {formatRupiah(c.total_spent)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Kartu (Mobile) */}
          <ul className="space-y-3 md:hidden">
            {filtered.map((c) => (
              <li key={c.id} className="card space-y-3 p-4 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-warung-green/12 font-display text-xs font-bold text-brand">
                      {(c.full_name || 'C').charAt(0).toUpperCase()}
                    </span>
                    <div>
                      <p className="font-semibold text-warung-ink">{c.full_name || '-'}</p>
                      <p className="flex items-center gap-1 text-xs text-warung-gray">
                        <Calendar className="size-3" /> {formatDate(c.created_at)}
                      </p>
                    </div>
                  </div>
                  {c.order_count >= 3 && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-bold text-amber-700 dark:text-amber-300">
                      <Award className="size-3" /> Setia
                    </span>
                  )}
                </div>

                <div className="space-y-1 text-xs text-warung-gray">
                  <p className="flex items-center gap-1.5">
                    <Mail className="size-3.5" /> {c.email || '-'}
                  </p>
                  <p className="flex items-center gap-1.5">
                    <Phone className="size-3.5" /> {c.phone || '-'}
                  </p>
                </div>

                <div className="flex items-center justify-between border-t border-dashed border-line-strong pt-3 text-xs">
                  <span className="inline-flex items-center gap-1 font-medium text-warung-gray">
                    <ShoppingBag className="size-3.5 text-brand" /> {c.order_count} transaksi
                  </span>
                  <span className="inline-flex items-center gap-1 font-mono text-sm font-bold text-brand">
                    <Wallet className="size-3.5" /> {formatRupiah(c.total_spent)}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}