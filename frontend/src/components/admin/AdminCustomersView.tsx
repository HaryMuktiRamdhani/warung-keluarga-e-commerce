'use client';

import { useEffect, useMemo, useState } from 'react';
import { Loader2, Search } from 'lucide-react';
import { PageHeader } from './PageHeader';
import { apiFetch, errorMessage } from '@/lib/api';
import { formatDate, formatRupiah } from '@/lib/format';
import type { AdminCustomer } from '@/lib/types';

export function AdminCustomersView() {
  const [customers, setCustomers] = useState<AdminCustomer[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');

  useEffect(() => {
    apiFetch<AdminCustomer[]>('/api/admin/customers')
      .then(setCustomers)
      .catch((e) => setError(errorMessage(e)));
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (customers ?? []).filter(
      (c) => !q || c.full_name.toLowerCase().includes(q) || (c.email ?? '').toLowerCase().includes(q) || (c.phone ?? '').includes(q),
    );
  }, [customers, query]);

  if (error) return <p className="rounded-xl bg-rose-50 dark:bg-rose-500/10 p-4 text-sm text-rose-700 dark:text-rose-300">{error}</p>;

  return (
    <>
      <PageHeader title="Data Customer" subtitle="Pelanggan terdaftar dan total transaksi (pesanan diproses, dikirim & selesai)" />

      <div className="relative mb-4 max-w-md">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-warung-gray" />
        <input className="input pl-10" placeholder="Cari nama, email, atau nomor HP…" value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>

      {customers === null ? (
        <div className="grid place-items-center py-24 text-warung-gray">
          <Loader2 className="size-8 animate-spin" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="card px-6 py-16 text-center text-sm text-warung-gray">Belum ada customer.</div>
      ) : (
        <>
          {/* Tabel (desktop) */}
          <div className="card hidden overflow-x-auto md:block">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line bg-warung-paper text-xs uppercase tracking-wide text-warung-gray">
                <tr>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Kontak</th>
                  <th className="px-4 py-3">Bergabung</th>
                  <th className="px-4 py-3 text-right">Transaksi</th>
                  <th className="px-4 py-3 text-right">Total Belanja</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {filtered.map((c) => (
                  <tr key={c.id}>
                    <td className="px-4 py-3 font-medium">{c.full_name || '-'}</td>
                    <td className="px-4 py-3 text-warung-gray">
                      {c.email}
                      <br />
                      {c.phone ?? '-'}
                    </td>
                    <td className="px-4 py-3 text-warung-gray">{formatDate(c.created_at)}</td>
                    <td className="px-4 py-3 text-right">{c.order_count}</td>
                    <td className="px-4 py-3 text-right font-semibold text-brand">{formatRupiah(c.total_spent)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Kartu (mobile) */}
          <ul className="space-y-3 md:hidden">
            {filtered.map((c) => (
              <li key={c.id} className="card p-4 text-sm">
                <p className="font-semibold">{c.full_name || '-'}</p>
                <p className="text-warung-gray">{c.email}</p>
                <p className="text-warung-gray">{c.phone ?? '-'}</p>
                <div className="mt-3 flex justify-between border-t border-dashed border-line-strong pt-3">
                  <span className="text-warung-gray">{c.order_count} transaksi</span>
                  <span className="font-semibold text-brand">{formatRupiah(c.total_spent)}</span>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
