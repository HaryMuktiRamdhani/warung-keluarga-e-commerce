'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDownToLine,
  Calendar,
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
import { formatRupiah } from '@/lib/format';
import type { Product } from '@/lib/types';
import type { Supplier } from './AdminSuppliersView';

interface StockInItemRow {
  id?: string;
  product_id: string;
  product_name?: string;
  unit?: string;
  quantity: number;
  buy_price: number;
  subtotal?: number;
}

interface StockInRecord {
  id: string;
  invoice_number: string;
  supplier_id: string | null;
  purchase_date: string;
  total_amount: number;
  notes: string | null;
  suppliers?: { name: string; phone: string | null } | null;
  stock_in_items: StockInItemRow[];
}

export function AdminStockInView() {
  const toast = useToast();
  const [records, setRecords] = useState<StockInRecord[] | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);

  const [query, setQuery] = useState('');
  const [supplierFilter, setSupplierFilter] = useState('ALL');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [supplierId, setSupplierId] = useState('');
  const [purchaseDate, setPurchaseDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState('');
  const [rows, setRows] = useState<{ product_id: string; quantity: string; buy_price: string }[]>([
    { product_id: '', quantity: '1', buy_price: '0' },
  ]);

  const loadAll = useCallback(async () => {
    try {
      const [inData, prodData, supData] = await Promise.all([
        apiFetch<StockInRecord[]>('/api/admin/stock-in'),
        apiFetch<Product[]>('/api/admin/products'),
        apiFetch<Supplier[]>('/api/admin/suppliers'),
      ]);
      setRecords(inData);
      setProducts(prodData);
      setSuppliers(supData);
    } catch (e) {
      toast.error(errorMessage(e));
      setRecords([]);
    }
  }, [toast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  function openCreate() {
    setEditingId(null);
    const stamp = new Date().toISOString().slice(2, 10).replace(/-/g, '');
    setInvoiceNumber(`MSK-${stamp}-${Math.floor(100 + Math.random() * 900)}`);
    setSupplierId('');
    setPurchaseDate(new Date().toISOString().slice(0, 10));
    setNotes('');
    setRows([{ product_id: products[0]?.id ?? '', quantity: '1', buy_price: '0' }]);
    setShowForm(true);
  }

  function openEdit(rec: StockInRecord) {
    setEditingId(rec.id);
    setInvoiceNumber(rec.invoice_number);
    setSupplierId(rec.supplier_id ?? '');
    setPurchaseDate(rec.purchase_date);
    setNotes(rec.notes ?? '');
    setRows(
      rec.stock_in_items.map((it) => ({
        product_id: it.product_id,
        quantity: String(it.quantity),
        buy_price: String(it.buy_price),
      })),
    );
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function addRow() {
    setRows((prev) => [...prev, { product_id: products[0]?.id ?? '', quantity: '1', buy_price: '0' }]);
  }

  function removeRow(idx: number) {
    if (rows.length <= 1) return;
    setRows((prev) => prev.filter((_, i) => i !== idx));
  }

  const grandTotal = useMemo(
    () =>
      rows.reduce((sum, r) => {
        const q = Math.max(0, Number(r.quantity || 0));
        const p = Math.max(0, Number(r.buy_price || 0));
        return sum + q * p;
      }, 0),
    [rows],
  );

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!invoiceNumber.trim()) return toast.error('Nomor nota wajib diisi');
    if (rows.some((r) => !r.product_id)) return toast.error('Semua baris produk wajib dipilih');
    if (rows.some((r) => Number(r.quantity) < 1)) return toast.error('Jumlah barang masuk minimal 1');
    if (rows.some((r) => Number(r.buy_price) < 0)) return toast.error('Harga beli tidak boleh negatif');

    // Cek duplikat produk dalam satu nota
    const ids = rows.map((r) => r.product_id);
    if (new Set(ids).size !== ids.length) {
      return toast.error('Ada produk ganda dalam satu nota. Gabungkan jumlahnya di satu baris.');
    }

    setSaving(true);
    try {
      const payload = {
        invoice_number: invoiceNumber.trim(),
        supplier_id: supplierId || null,
        purchase_date: purchaseDate,
        notes: notes.trim() || null,
        items: rows.map((r) => ({
          product_id: r.product_id,
          quantity: Math.floor(Number(r.quantity)),
          buy_price: Number(r.buy_price || 0),
        })),
      };

      if (editingId) {
        await apiFetch(`/api/admin/stock-in/${editingId}`, { method: 'PUT', body: JSON.stringify(payload) });
        toast.success('Nota barang masuk diperbarui & stok disesuaikan');
      } else {
        await apiFetch('/api/admin/stock-in', { method: 'POST', body: JSON.stringify(payload) });
        toast.success('Barang masuk disimpan & stok produk bertambah');
      }
      setShowForm(false);
      setEditingId(null);
      await loadAll();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  async function remove(rec: StockInRecord) {
    if (!window.confirm(`Hapus nota “${rec.invoice_number}”? Stok barang pada nota ini akan dikurangi kembali.`)) return;
    try {
      await apiFetch(`/api/admin/stock-in/${rec.id}`, { method: 'DELETE' });
      toast.success('Nota barang masuk dihapus');
      await loadAll();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  }

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (records ?? []).filter((r) => {
      const matchSup = supplierFilter === 'ALL' || (r.supplier_id ?? 'NONE') === supplierFilter;
      const matchFrom = !dateFrom || r.purchase_date >= dateFrom;
      const matchTo = !dateTo || r.purchase_date <= dateTo;
      const matchQ =
        !q ||
        r.invoice_number.toLowerCase().includes(q) ||
        (r.suppliers?.name ?? '').toLowerCase().includes(q) ||
        r.stock_in_items.some((it) => (it.product_name ?? '').toLowerCase().includes(q));
      return matchSup && matchFrom && matchTo && matchQ;
    });
  }, [records, query, supplierFilter, dateFrom, dateTo]);

  const totalSpend = useMemo(
    () => filtered.reduce((s, r) => s + Number(r.total_amount || 0), 0),
    [filtered],
  );

  // Baris datar untuk Export Laporan (detail per item masuk)
  const exportRows = useMemo(() => {
    const flat: Record<string, string | number>[] = [];
    for (const r of filtered) {
      for (const it of r.stock_in_items) {
        flat.push({
          date: r.purchase_date,
          invoice: r.invoice_number,
          supplier: r.suppliers?.name ?? 'Belanja Tunai / Umum',
          product: it.product_name ?? '-',
          qty: `${it.quantity} ${it.unit ?? 'pcs'}`,
          buy_price: formatRupiah(it.buy_price),
          subtotal: formatRupiah(it.subtotal ?? it.quantity * it.buy_price),
        });
      }
    }
    return flat;
  }, [filtered]);

  return (
    <>
      <PageHeader
        title="Barang Masuk (Kulakan)"
        subtitle="Catat pembelian barang dari supplier untuk menambah stok produk dan BBM secara otomatis"
        action={
          <div className="flex flex-wrap items-center gap-2">
            <ExportReportModal
              title="Laporan Barang Masuk (Kulakan Supplier)"
              subtitle={`Periode: ${dateFrom || 'Awal'} s/d ${dateTo || 'Hari Ini'}`}
              fileName="laporan_barang_masuk"
              columns={[
                { header: 'Tanggal', key: 'date' },
                { header: 'No. Nota', key: 'invoice' },
                { header: 'Supplier', key: 'supplier' },
                { header: 'Nama Produk', key: 'product' },
                { header: 'Jumlah Masuk', key: 'qty' },
                { header: 'Harga Beli', key: 'buy_price' },
                { header: 'Subtotal Modal', key: 'subtotal' },
              ]}
              rows={exportRows}
              summaryLines={[
                { label: 'Total Transaksi Nota', value: `${filtered.length} nota` },
                { label: 'Total Pengeluaran Modal Kulakan', value: formatRupiah(totalSpend) },
              ]}
            />
            <button type="button" onClick={openCreate} className="btn-primary cursor-pointer">
              <Plus className="size-4" /> Input Barang Masuk
            </button>
          </div>
        }
      />

      {showForm && (
        <form onSubmit={handleSubmit} className="card mb-6 space-y-5 p-6">
          <div className="flex items-center justify-between border-b border-line pb-3">
            <div className="flex items-center gap-2">
              <ArrowDownToLine className="size-5 text-brand" />
              <h2 className="font-display text-base font-bold">
                {editingId ? `Edit Nota Barang Masuk: ${invoiceNumber}` : 'Catat Barang Masuk Baru'}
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

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="label">Nomor Nota / Faktur *</label>
              <input
                required
                className="input font-mono"
                value={invoiceNumber}
                onChange={(e) => setInvoiceNumber(e.target.value)}
              />
            </div>
            <div>
              <label className="label">Supplier / Agen</label>
              <select
                className="input cursor-pointer"
                value={supplierId}
                onChange={(e) => setSupplierId(e.target.value)}
              >
                <option value="">-- Belanja Pasar / Tunai Umum --</option>
                {suppliers
                  .filter((s) => s.is_active || s.id === supplierId)
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.category})
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="label">Tanggal Masuk *</label>
              <input
                type="date"
                required
                className="input"
                value={purchaseDate}
                onChange={(e) => setPurchaseDate(e.target.value)}
              />
            </div>
          </div>

          {/* Daftar Item Kulakan */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="label mb-0!">Rincian Barang yang Dibeli *</span>
              <button type="button" onClick={addRow} className="btn-outline cursor-pointer py-1! text-xs!">
                <Plus className="size-3.5" /> Tambah Baris Produk
              </button>
            </div>

            <div className="space-y-2">
              {rows.map((row, idx) => {
                const sub = Math.max(0, Number(row.quantity || 0)) * Math.max(0, Number(row.buy_price || 0));
                return (
                  <div
                    key={idx}
                    className="grid items-end gap-2.5 rounded-xl border border-line bg-warung-paper-dim/50 p-3 sm:grid-cols-12"
                  >
                    <div className="sm:col-span-5">
                      <label className="label text-[11px]">Produk / BBM</label>
                      <select
                        required
                        className="input cursor-pointer"
                        value={row.product_id}
                        onChange={(e) => {
                          const next = [...rows];
                          next[idx] = { ...next[idx], product_id: e.target.value };
                          setRows(next);
                        }}
                      >
                        <option value="">-- Pilih Produk --</option>
                        {products.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} (Stok: {p.stock} {p.unit})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="sm:col-span-2">
                      <label className="label text-[11px]">Jumlah Masuk</label>
                      <input
                        type="number"
                        min={1}
                        required
                        className="input font-mono"
                        value={row.quantity}
                        onChange={(e) => {
                          const next = [...rows];
                          next[idx] = { ...next[idx], quantity: e.target.value };
                          setRows(next);
                        }}
                      />
                    </div>

                    <div className="sm:col-span-3">
                      <label className="label text-[11px]">Harga Beli Satuan (Rp)</label>
                      <input
                        type="number"
                        min={0}
                        className="input font-mono"
                        value={row.buy_price}
                        onChange={(e) => {
                          const next = [...rows];
                          next[idx] = { ...next[idx], buy_price: e.target.value };
                          setRows(next);
                        }}
                      />
                    </div>

                    <div className="flex items-center justify-between gap-2 sm:col-span-2">
                      <div className="text-right">
                        <p className="text-[10px] text-warung-gray">Subtotal</p>
                        <p className="font-mono text-xs font-bold text-brand">{formatRupiah(sub)}</p>
                      </div>
                      {rows.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeRow(idx)}
                          className="cursor-pointer rounded-lg p-2 text-rose-600 hover:bg-rose-500/10"
                          title="Hapus baris"
                        >
                          <Trash2 className="size-4" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-12">
            <div className="sm:col-span-8">
              <label className="label">Catatan Kulakan (Opsional)</label>
              <input
                className="input"
                placeholder="Contoh: Pembayaran lunas tunai, barang diterima lengkap"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>
            <div className="flex flex-col justify-center rounded-xl bg-warung-green/10 px-4 py-3 text-right sm:col-span-4">
              <span className="text-xs text-warung-gray">Total Modal Belanja</span>
              <span className="font-mono text-xl font-bold text-brand">{formatRupiah(grandTotal)}</span>
            </div>
          </div>

          <div className="flex justify-end gap-2 border-t border-line pt-4">
            <button type="submit" disabled={saving} className="btn-primary cursor-pointer px-6!">
              {saving && <Loader2 className="size-4 animate-spin" />}
              {editingId ? 'Simpan Perubahan Nota' : 'Simpan & Tambah Stok'}
            </button>
          </div>
        </form>
      )}

      {/* Filter Periode & Supplier */}
      <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-warung-gray" />
          <input
            className="input pl-10!"
            placeholder="Cari no. nota atau produk…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <select
          className="input cursor-pointer"
          value={supplierFilter}
          onChange={(e) => setSupplierFilter(e.target.value)}
        >
          <option value="ALL">Semua Supplier</option>
          <option value="NONE">Belanja Tunai / Umum</option>
          {suppliers.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        <input
          type="date"
          className="input"
          value={dateFrom}
          onChange={(e) => setDateFrom(e.target.value)}
          title="Dari tanggal"
        />
        <input
          type="date"
          className="input"
          value={dateTo}
          onChange={(e) => setDateTo(e.target.value)}
          title="Sampai tanggal"
        />
      </div>

      {records === null ? (
        <div className="grid place-items-center py-24 text-warung-gray">
          <Loader2 className="size-8 animate-spin" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="card px-6 py-16 text-center text-sm text-warung-gray">
          Belum ada catatan barang masuk sesuai filter ini.
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((rec) => (
            <div key={rec.id} className="card p-5">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-lg bg-warung-green/10 px-2.5 py-1 font-mono text-xs font-bold text-brand">
                      {rec.invoice_number}
                    </span>
                    <span className="inline-flex items-center gap-1 text-xs text-warung-gray">
                      <Calendar className="size-3.5" /> {rec.purchase_date}
                    </span>
                  </div>
                  <h3 className="mt-1.5 font-display text-base font-bold text-warung-ink">
                    {rec.suppliers?.name ?? 'Belanja Pasar / Tunai Umum'}
                  </h3>
                  {rec.notes && <p className="text-xs text-warung-gray">{rec.notes}</p>}
                </div>

                <div className="flex items-center gap-2">
                  <div className="mr-2 text-right">
                    <p className="text-[11px] text-warung-gray">Total Modal</p>
                    <p className="font-mono text-base font-bold text-brand">{formatRupiah(rec.total_amount)}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => openEdit(rec)}
                    className="btn-outline cursor-pointer px-3! py-1.5! text-xs!"
                  >
                    <Pencil className="size-3.5" /> Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => remove(rec)}
                    className="btn-ghost cursor-pointer px-2.5! py-1.5! text-rose-600"
                    title="Hapus nota"
                  >
                    <Trash2 className="size-4" />
                  </button>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap gap-2">
                {rec.stock_in_items.map((it, i) => (
                  <span
                    key={it.id ?? i}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-warung-paper-dim px-3 py-1.5 text-xs"
                  >
                    <strong className="text-warung-ink">{it.product_name}</strong>
                    <span className="font-mono font-bold text-emerald-600">
                      +{it.quantity} {it.unit}
                    </span>
                    <span className="text-warung-gray">@ {formatRupiah(it.buy_price)}</span>
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}