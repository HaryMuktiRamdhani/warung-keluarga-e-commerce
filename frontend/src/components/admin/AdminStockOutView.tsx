'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpFromLine,
  Loader2,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { PageHeader } from './PageHeader';
import { ExportReportModal } from './ExportReportModal';
import { useToast } from '@/components/providers/ToastProvider';
import { apiFetch, errorMessage } from '@/lib/api';
import type { Product } from '@/lib/types';

interface StockOutRecord {
  id: string;
  product_id: string;
  product_name: string;
  unit: string;
  quantity: number;
  reason: string;
  out_date: string;
  notes: string | null;
}

const REASONS = ['Rusak / Bocor', 'Kedaluwarsa', 'Dipakai Sendiri', 'Retur ke Supplier', 'Hilang / Selisih'];

export function AdminStockOutView() {
  const toast = useToast();
  const [records, setRecords] = useState<StockOutRecord[] | null>(null);
  const [products, setProducts] = useState<Product[]>([]);

  const [query, setQuery] = useState('');
  const [reasonFilter, setReasonFilter] = useState('ALL');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<StockOutRecord | null>(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    product_id: '',
    quantity: '1',
    reason: REASONS[0],
    out_date: new Date().toISOString().slice(0, 10),
    notes: '',
  });

  const loadAll = useCallback(async () => {
    try {
      const [outData, prodData] = await Promise.all([
        apiFetch<StockOutRecord[]>('/api/admin/stock-out'),
        apiFetch<Product[]>('/api/admin/products'),
      ]);
      setRecords(outData);
      setProducts(prodData);
    } catch (e) {
      toast.error(errorMessage(e));
      setRecords([]);
    }
  }, [toast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const selectedProduct = products.find((p) => p.id === form.product_id);
  const maxAllowed = selectedProduct
    ? selectedProduct.stock + (editing && editing.product_id === selectedProduct.id ? editing.quantity : 0)
    : 0;

  function openCreate() {
    setEditing(null);
    setForm({
      product_id: products[0]?.id ?? '',
      quantity: '1',
      reason: REASONS[0],
      out_date: new Date().toISOString().slice(0, 10),
      notes: '',
    });
    setShowForm(true);
  }

  function openEdit(rec: StockOutRecord) {
    setEditing(rec);
    setForm({
      product_id: rec.product_id,
      quantity: String(rec.quantity),
      reason: rec.reason,
      out_date: rec.out_date,
      notes: rec.notes ?? '',
    });
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.product_id) return toast.error('Produk wajib dipilih');
    const qty = Math.floor(Number(form.quantity));
    if (qty < 1) return toast.error('Jumlah keluar minimal 1');
    if (qty > maxAllowed) {
      return toast.error(`Jumlah melebihi stok tersedia (maksimal ${maxAllowed} ${selectedProduct?.unit ?? ''})`);
    }

    setSaving(true);
    try {
      const payload = {
        product_id: form.product_id,
        quantity: qty,
        reason: form.reason,
        out_date: form.out_date,
        notes: form.notes.trim() || null,
      };

      if (editing) {
        await apiFetch(`/api/admin/stock-out/${editing.id}`, { method: 'PUT', body: JSON.stringify(payload) });
        toast.success('Catatan barang keluar diperbarui');
      } else {
        await apiFetch('/api/admin/stock-out', { method: 'POST', body: JSON.stringify(payload) });
        toast.success('Barang keluar dicatat & stok otomatis berkurang');
      }
      setShowForm(false);
      setEditing(null);
      await loadAll();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  async function remove(rec: StockOutRecord) {
    if (!window.confirm(`Hapus catatan keluar “${rec.product_name}” (-${rec.quantity} ${rec.unit})? Stok akan dikembalikan.`))
      return;
    try {
      await apiFetch(`/api/admin/stock-out/${rec.id}`, { method: 'DELETE' });
      toast.success('Catatan dihapus & stok dikembalikan');
      await loadAll();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  }

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (records ?? []).filter((r) => {
      const matchReason = reasonFilter === 'ALL' || r.reason === reasonFilter;
      const matchFrom = !dateFrom || r.out_date >= dateFrom;
      const matchTo = !dateTo || r.out_date <= dateTo;
      const matchQ =
        !q || r.product_name.toLowerCase().includes(q) || (r.notes ?? '').toLowerCase().includes(q);
      return matchReason && matchFrom && matchTo && matchQ;
    });
  }, [records, query, reasonFilter, dateFrom, dateTo]);

  return (
    <>
      <PageHeader
        title="Barang Keluar (Non-Penjualan)"
        subtitle="Catat barang rusak, bocor, kedaluwarsa, dipakai sendiri, atau retur ke supplier"
        action={
          <div className="flex flex-wrap items-center gap-2">
            <ExportReportModal
              title="Laporan Barang Keluar Non-Penjualan"
              subtitle={`Kategori: ${reasonFilter === 'ALL' ? 'Semua Alasan' : reasonFilter} | Periode: ${dateFrom || 'Awal'} s/d ${dateTo || 'Hari Ini'}`}
              fileName="laporan_barang_keluar"
              columns={[
                { header: 'Tanggal', key: 'date' },
                { header: 'Nama Produk', key: 'product' },
                { header: 'Jumlah Keluar', key: 'qty' },
                { header: 'Alasan Keluar', key: 'reason' },
                { header: 'Keterangan', key: 'notes' },
              ]}
              rows={filtered.map((r) => ({
                date: r.out_date,
                product: r.product_name,
                qty: `${r.quantity} ${r.unit}`,
                reason: r.reason,
                notes: r.notes || '-',
              }))}
            />
            <button type="button" onClick={openCreate} className="btn-primary cursor-pointer">
              <Plus className="size-4" /> Catat Barang Keluar
            </button>
          </div>
        }
      />

      {showForm && (
        <form onSubmit={handleSubmit} className="card mb-6 grid gap-4 p-6 sm:grid-cols-2 lg:grid-cols-4">
          <div className="flex items-center justify-between border-b border-line pb-3 sm:col-span-2 lg:col-span-4">
            <div className="flex items-center gap-2">
              <ArrowUpFromLine className="size-5 text-rose-600" />
              <h2 className="font-display text-base font-bold">
                {editing ? 'Edit Catatan Barang Keluar' : 'Input Barang Keluar Baru'}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="btn-ghost cursor-pointer py-1! text-xs"
            >
              <X className="size-4" /> Batal
            </button>
          </div>

          <div className="sm:col-span-2">
            <label className="label">Pilih Produk *</label>
            <select
              required
              className="input cursor-pointer"
              value={form.product_id}
              onChange={(e) => setForm({ ...form, product_id: e.target.value })}
            >
              <option value="">-- Pilih Produk --</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} (Sisa Stok: {p.stock} {p.unit})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="label">Jumlah Keluar * (Maks: {maxAllowed})</label>
            <input
              type="number"
              min={1}
              max={maxAllowed || undefined}
              required
              className="input font-mono"
              value={form.quantity}
              onChange={(e) => setForm({ ...form, quantity: e.target.value })}
            />
          </div>

          <div>
            <label className="label">Tanggal Keluar *</label>
            <input
              type="date"
              required
              className="input"
              value={form.out_date}
              onChange={(e) => setForm({ ...form, out_date: e.target.value })}
            />
          </div>

          <div>
            <label className="label">Kategori Alasan *</label>
            <select
              className="input cursor-pointer"
              value={form.reason}
              onChange={(e) => setForm({ ...form, reason: e.target.value })}
            >
              {REASONS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-3">
            <label className="label">Keterangan Detail</label>
            <input
              className="input"
              placeholder="Contoh: Kemasan minyak goreng bocor saat ditata di rak"
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
            />
          </div>

          <div className="flex justify-end gap-2 border-t border-line pt-3 sm:col-span-2 lg:col-span-4">
            <button type="submit" disabled={saving} className="btn-primary cursor-pointer px-6!">
              {saving && <Loader2 className="size-4 animate-spin" />}
              {editing ? 'Simpan Perubahan' : 'Simpan & Kurangi Stok'}
            </button>
          </div>
        </form>
      )}

      {/* Filter */}
      <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-warung-gray" />
          <input
            className="input pl-10!"
            placeholder="Cari nama produk atau keterangan…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <select
          className="input cursor-pointer"
          value={reasonFilter}
          onChange={(e) => setReasonFilter(e.target.value)}
        >
          <option value="ALL">Semua Alasan</option>
          {REASONS.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </select>
        <input type="date" className="input" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
        <input type="date" className="input" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
      </div>

      {records === null ? (
        <div className="grid place-items-center py-24 text-warung-gray">
          <Loader2 className="size-8 animate-spin" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="card px-6 py-16 text-center text-sm text-warung-gray">
          Belum ada catatan barang keluar non-penjualan.
        </div>
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line bg-warung-paper-dim text-xs uppercase text-warung-gray">
                <tr>
                  <th className="px-4 py-3">Tanggal</th>
                  <th className="px-4 py-3">Produk</th>
                  <th className="px-4 py-3">Jumlah</th>
                  <th className="px-4 py-3">Alasan</th>
                  <th className="px-4 py-3">Keterangan</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {filtered.map((rec) => (
                  <tr key={rec.id} className="hover:bg-warung-paper-dim/40">
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-xs">{rec.out_date}</td>
                    <td className="px-4 py-3 font-semibold text-warung-ink">{rec.product_name}</td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono font-bold text-rose-600">
                      -{rec.quantity} {rec.unit}
                    </td>
                    <td className="px-4 py-3">
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-xs font-semibold text-amber-700 dark:text-amber-300">
                        <AlertTriangle className="size-3" /> {rec.reason}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-warung-gray">{rec.notes || '-'}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => openEdit(rec)}
                        className="btn-ghost cursor-pointer p-1.5!"
                        title="Edit"
                      >
                        <Pencil className="size-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => remove(rec)}
                        className="btn-ghost cursor-pointer p-1.5! text-rose-600"
                        title="Hapus"
                      >
                        <Trash2 className="size-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </>
  );
}