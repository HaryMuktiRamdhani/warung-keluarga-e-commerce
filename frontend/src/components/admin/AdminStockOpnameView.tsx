'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardCheck,
  Eye,
  Loader2,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { PageHeader } from './PageHeader';
import { ExportReportModal } from './ExportReportModal';
import { useToast } from '@/components/providers/ToastProvider';
import { apiFetch, errorMessage } from '@/lib/api';
import { LOW_STOCK_THRESHOLD } from '@/lib/constants';
import type { Product } from '@/lib/types';

interface OpnameItem {
  id?: string;
  product_id: string;
  product_name: string;
  category: string;
  unit: string;
  system_stock: number;
  physical_stock: number;
  difference: number;
  reason: string | null;
}

interface OpnameRecord {
  id: string;
  opname_code: string;
  opname_date: string;
  total_checked: number;
  total_diff_items: number;
  notes: string | null;
  stock_opname_items: OpnameItem[];
}

export function AdminStockOpnameView() {
  const toast = useToast();
  const [history, setHistory] = useState<OpnameRecord[] | null>(null);
  const [products, setProducts] = useState<Product[]>([]);

  const [modeCreate, setModeCreate] = useState(false);
  const [detailModal, setDetailModal] = useState<OpnameRecord | null>(null);
  const [saving, setSaving] = useState(false);

  // State Worksheet Stok Opname Massal
  const [opnameCode, setOpnameCode] = useState('');
  const [opnameDate, setOpnameDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [opnameNotes, setOpnameNotes] = useState('');
  const [wsQuery, setWsQuery] = useState('');
  const [wsCategory, setWsCategory] = useState('ALL');
  const [wsStockFilter, setWsStockFilter] = useState<'ALL' | 'LOW' | 'DIFF'>('ALL');

  // Map product_id -> { physical_stock, reason }
  const [sheet, setSheet] = useState<Record<string, { physical: string; reason: string }>>({});

  const loadAll = useCallback(async () => {
    try {
      const [opData, prodData] = await Promise.all([
        apiFetch<OpnameRecord[]>('/api/admin/stock-opname'),
        apiFetch<Product[]>('/api/admin/products'),
      ]);
      setHistory(opData);
      setProducts(prodData);
    } catch (e) {
      toast.error(errorMessage(e));
      setHistory([]);
    }
  }, [toast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  function startNewOpname() {
    const stamp = new Date().toISOString().slice(2, 10).replace(/-/g, '');
    setOpnameCode(`OPN-${stamp}-${Math.floor(10 + Math.random() * 90)}`);
    setOpnameDate(new Date().toISOString().slice(0, 10));
    setOpnameNotes('');
    setWsQuery('');
    setWsCategory('ALL');
    setWsStockFilter('ALL');

    const initial: Record<string, { physical: string; reason: string }> = {};
    for (const p of products) {
      initial[p.id] = { physical: String(p.stock), reason: '' };
    }
    setSheet(initial);
    setModeCreate(true);
  }

  const categories = useMemo(
    () => Array.from(new Set(products.map((p) => p.category.trim()).filter(Boolean))).sort(),
    [products],
  );

  // Seluruh produk + perhitungan selisih real-time
  const worksheetRows = useMemo(() => {
    const q = wsQuery.trim().toLowerCase();
    return products
      .map((p) => {
        const entry = sheet[p.id] ?? { physical: String(p.stock), reason: '' };
        const phys = entry.physical === '' ? p.stock : Math.max(0, Math.floor(Number(entry.physical)));
        const diff = phys - p.stock;
        const isLow = p.stock < LOW_STOCK_THRESHOLD;
        return { product: p, phys, rawPhysical: entry.physical, diff, reason: entry.reason, isLow };
      })
      .filter((row) => {
        const matchCat = wsCategory === 'ALL' || row.product.category === wsCategory;
        const matchQ =
          !q ||
          row.product.name.toLowerCase().includes(q) ||
          row.product.category.toLowerCase().includes(q);
        const matchFilter =
          wsStockFilter === 'ALL' ||
          (wsStockFilter === 'LOW' && row.isLow) ||
          (wsStockFilter === 'DIFF' && row.diff !== 0);
        return matchCat && matchQ && matchFilter;
      });
  }, [products, sheet, wsQuery, wsCategory, wsStockFilter]);

  const summary = useMemo(() => {
    let diffCount = 0;
    let lowCount = 0;
    for (const p of products) {
      if (p.stock < LOW_STOCK_THRESHOLD) lowCount++;
      const entry = sheet[p.id];
      const phys = entry && entry.physical !== '' ? Math.floor(Number(entry.physical)) : p.stock;
      if (phys !== p.stock) diffCount++;
    }
    return { total: products.length, diffCount, matchedCount: products.length - diffCount, lowCount };
  }, [products, sheet]);

  async function handleSaveOpname(e: React.FormEvent) {
    e.preventDefault();
    if (products.length === 0) return toast.error('Tidak ada data produk');

    const payloadItems: { product_id: string; physical_stock: number; reason: string | null }[] = [];

    for (const p of products) {
      const entry = sheet[p.id];
      if (!entry || entry.physical === '') {
        return toast.error(`Stok fisik untuk “${p.name}” belum diisi`);
      }
      const phys = Math.floor(Number(entry.physical));
      if (Number.isNaN(phys) || phys < 0) {
        return toast.error(`Angka stok fisik “${p.name}” tidak valid`);
      }
      const diff = phys - p.stock;
      if (diff !== 0 && !entry.reason.trim()) {
        return toast.error(`Produk “${p.name}” memiliki selisih (${diff > 0 ? `+${diff}` : diff}). Wajib isi catatan alasan!`);
      }
      payloadItems.push({
        product_id: p.id,
        physical_stock: phys,
        reason: entry.reason.trim() || null,
      });
    }

    if (
      !window.confirm(
        `Simpan Berita Acara Stok Opname (${summary.total} produk dicek, ${summary.diffCount} produk berselisih)? Stok di sistem akan disesuaikan dengan stok fisik.`,
      )
    )
      return;

    setSaving(true);
    try {
      await apiFetch('/api/admin/stock-opname', {
        method: 'POST',
        body: JSON.stringify({
          opname_code: opnameCode,
          opname_date: opnameDate,
          notes: opnameNotes.trim() || null,
          items: payloadItems,
        }),
      });
      toast.success('Stok Opname berhasil disimpan & stok sistem diperbarui');
      setModeCreate(false);
      await loadAll();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  async function removeHistory(rec: OpnameRecord) {
    if (!window.confirm(`Hapus arsip berita acara “${rec.opname_code}”?`)) return;
    try {
      await apiFetch(`/api/admin/stock-opname/${rec.id}`, { method: 'DELETE' });
      toast.success('Arsip stok opname dihapus');
      await loadAll();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  }

  return (
    <>
      <PageHeader
        title="Stok Opname (Audit Fisik)"
        subtitle="Cek seluruh stok produk sekaligus, pantau barang menipis, dan cocokkan hitungan fisik dengan sistem"
        action={
          modeCreate ? (
            <button type="button" onClick={() => setModeCreate(false)} className="btn-outline cursor-pointer">
              <X className="size-4" /> Kembali ke Riwayat
            </button>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <ExportReportModal
                title="Form Lembar Kerja Cek Fisik Stok Opname"
                subtitle="Gunakan lembar ini untuk menghitung stok fisik di rak warung"
                fileName="form_cek_fisik_opname"
                columns={[
                  { header: 'Nama Produk', key: 'name' },
                  { header: 'Kategori', key: 'category' },
                  { header: 'Stok Sistem', key: 'system_stock' },
                  { header: 'Status Stok', key: 'status' },
                  { header: 'Hitungan Fisik', key: 'physical' },
                  { header: 'Catatan', key: 'notes' },
                ]}
                rows={products.map((p) => ({
                  name: p.name,
                  category: p.category,
                  system_stock: `${p.stock} ${p.unit}`,
                  status: p.stock === 0 ? 'HABIS' : p.stock < LOW_STOCK_THRESHOLD ? 'MENIPIS' : 'Aman',
                  physical: '..........',
                  notes: '',
                }))}
              />
              <button type="button" onClick={startNewOpname} className="btn-primary cursor-pointer">
                <Plus className="size-4" /> Mulai Stok Opname Baru
              </button>
            </div>
          )
        }
      />

      {modeCreate ? (
        <form onSubmit={handleSaveOpname} className="space-y-5">
          {/* Header Sesi Opname */}
          <div className="card grid gap-4 p-5 sm:grid-cols-3">
            <div>
              <label className="label">Kode Berita Acara *</label>
              <input
                required
                className="input font-mono"
                value={opnameCode}
                onChange={(e) => setOpnameCode(e.target.value)}
              />
            </div>
            <div>
              <label className="label">Tanggal Audit Fisik *</label>
              <input
                type="date"
                required
                className="input"
                value={opnameDate}
                onChange={(e) => setOpnameDate(e.target.value)}
              />
            </div>
            <div>
              <label className="label">Catatan Umum Audit (Opsional)</label>
              <input
                className="input"
                placeholder="Contoh: Opname rutin akhir pekan"
                value={opnameNotes}
                onChange={(e) => setOpnameNotes(e.target.value)}
              />
            </div>
          </div>

          {/* Kartu Ringkasan Real-Time */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="card p-4">
              <p className="text-xs text-warung-gray">Total Seluruh Produk</p>
              <p className="mt-1 font-mono text-2xl font-bold text-warung-ink">{summary.total}</p>
            </div>
            <div className="card p-4">
              <p className="text-xs text-warung-gray">Stok Menipis / Habis</p>
              <p className="mt-1 font-mono text-2xl font-bold text-amber-600">{summary.lowCount}</p>
            </div>
            <div className="card p-4">
              <p className="text-xs text-warung-gray">Sesuai Sistem (0 Selisih)</p>
              <p className="mt-1 font-mono text-2xl font-bold text-emerald-600">{summary.matchedCount}</p>
            </div>
            <div className="card p-4">
              <p className="text-xs text-warung-gray">Ada Selisih Hitungan</p>
              <p className="mt-1 font-mono text-2xl font-bold text-rose-600">{summary.diffCount}</p>
            </div>
          </div>

          {/* Filter Worksheet */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-1 flex-wrap gap-2">
              <div className="relative min-w-56 flex-1 sm:max-w-xs">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-warung-gray" />
                <input
                  className="input pl-10!"
                  placeholder="Cari produk di daftar…"
                  value={wsQuery}
                  onChange={(e) => setWsQuery(e.target.value)}
                />
              </div>
              <select
                className="input w-44 cursor-pointer"
                value={wsCategory}
                onChange={(e) => setWsCategory(e.target.value)}
              >
                <option value="ALL">Semua Kategori</option>
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'ALL', label: `Semua (${products.length})` },
                  { id: 'LOW', label: `Stok Menipis (${summary.lowCount})` },
                  { id: 'DIFF', label: `Ada Selisih (${summary.diffCount})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setWsStockFilter(tab.id)}
                  className={`cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                    wsStockFilter === tab.id
                      ? 'bg-warung-green text-white'
                      : 'border border-line bg-surface text-warung-ink'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* Tabel Worksheet Seluruh Produk */}
          <div className="card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-line bg-warung-paper-dim text-xs uppercase text-warung-gray">
                  <tr>
                    <th className="px-4 py-3">Produk & Kategori</th>
                    <th className="px-4 py-3">Status Stok</th>
                    <th className="px-4 py-3 text-center">Stok Sistem</th>
                    <th className="w-36 px-4 py-3 text-center">Stok Fisik *</th>
                    <th className="px-4 py-3 text-center">Selisih</th>
                    <th className="min-w-52 px-4 py-3">Catatan / Alasan Selisih</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {worksheetRows.map(({ product: p, rawPhysical, diff, reason, isLow }) => (
                    <tr
                      key={p.id}
                      className={
                        diff !== 0
                          ? 'bg-amber-500/5'
                          : isLow
                            ? 'bg-rose-500/5'
                            : 'hover:bg-warung-paper-dim/30'
                      }
                    >
                      <td className="px-4 py-3">
                        <p className="font-semibold text-warung-ink">{p.name}</p>
                        <p className="text-xs text-warung-gray">
                          {p.category} · Satuan: {p.unit}
                        </p>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        {p.stock === 0 ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-2.5 py-0.5 text-xs font-bold text-rose-600">
                            <AlertCircle className="size-3" /> Habis
                          </span>
                        ) : isLow ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-xs font-bold text-amber-700 dark:text-amber-300">
                            Menipis
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                            Aman
                          </span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-center font-mono font-semibold">
                        {p.stock} {p.unit}
                      </td>
                      <td className="px-4 py-3">
                        <input
                          type="number"
                          min={0}
                          required
                          className="input py-1.5! text-center font-mono font-bold"
                          value={rawPhysical}
                          onChange={(e) =>
                            setSheet((prev) => ({
                              ...prev,
                              [p.id]: { physical: e.target.value, reason: prev[p.id]?.reason ?? '' },
                            }))
                          }
                        />
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-center font-mono font-bold">
                        {diff === 0 ? (
                          <span className="text-emerald-600">0 (Sesuai)</span>
                        ) : diff < 0 ? (
                          <span className="text-rose-600">{diff} (Kurang)</span>
                        ) : (
                          <span className="text-sky-600">+{diff} (Lebih)</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <input
                          className={`input py-1.5! text-xs! ${
                            diff !== 0 && !reason.trim() ? 'border-rose-500 ring-1 ring-rose-500/30' : ''
                          }`}
                          placeholder={diff !== 0 ? 'Wajib isi alasan selisih…' : 'Opsional…'}
                          value={reason}
                          onChange={(e) =>
                            setSheet((prev) => ({
                              ...prev,
                              [p.id]: { physical: prev[p.id]?.physical ?? String(p.stock), reason: e.target.value },
                            }))
                          }
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setModeCreate(false)} className="btn-ghost cursor-pointer">
              Batal
            </button>
            <button type="submit" disabled={saving} className="btn-primary cursor-pointer px-6!">
              {saving ? <Loader2 className="size-4 animate-spin" /> : <ClipboardCheck className="size-4" />}
              Simpan Berita Acara Stok Opname
            </button>
          </div>
        </form>
      ) : history === null ? (
        <div className="grid place-items-center py-24 text-warung-gray">
          <Loader2 className="size-8 animate-spin" />
        </div>
      ) : history.length === 0 ? (
        <div className="card px-6 py-16 text-center text-sm text-warung-gray">
          Belum ada riwayat stok opname. Klik &quot;Mulai Stok Opname Baru&quot; untuk memeriksa seluruh stok warung.
        </div>
      ) : (
        <div className="space-y-3">
          {history.map((rec) => (
            <div key={rec.id} className="card flex flex-wrap items-center justify-between gap-4 p-5">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-lg bg-warung-green/10 px-2.5 py-1 font-mono text-xs font-bold text-brand">
                    {rec.opname_code}
                  </span>
                  <span className="font-mono text-xs text-warung-gray">{rec.opname_date}</span>
                  {rec.total_diff_items === 0 ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                      <CheckCircle2 className="size-3" /> Semua Sesuai ({rec.total_checked} item)
                    </span>
                  ) : (
                    <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-xs font-semibold text-amber-700">
                      {rec.total_diff_items} item berselisih dari {rec.total_checked} item
                    </span>
                  )}
                </div>
                {rec.notes && <p className="mt-1.5 text-xs text-warung-gray">{rec.notes}</p>}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <ExportReportModal
                  title={`Berita Acara Stok Opname (${rec.opname_code})`}
                  subtitle={`Tanggal Audit: ${rec.opname_date}${rec.notes ? ` · ${rec.notes}` : ''}`}
                  fileName={`berita_acara_${rec.opname_code.toLowerCase()}`}
                  columns={[
                    { header: 'Nama Produk', key: 'name' },
                    { header: 'Kategori', key: 'category' },
                    { header: 'Stok Sistem', key: 'sys' },
                    { header: 'Stok Fisik', key: 'phys' },
                    { header: 'Selisih', key: 'diff' },
                    { header: 'Keterangan', key: 'reason' },
                  ]}
                  rows={rec.stock_opname_items.map((it) => ({
                    name: it.product_name,
                    category: it.category,
                    sys: `${it.system_stock} ${it.unit}`,
                    phys: `${it.physical_stock} ${it.unit}`,
                    diff: it.difference === 0 ? '0 (Sesuai)' : it.difference > 0 ? `+${it.difference}` : String(it.difference),
                    reason: it.reason || '-',
                  }))}
                  summaryLines={[
                    { label: 'Total Produk Diperiksa', value: `${rec.total_checked} produk` },
                    { label: 'Jumlah Item Berselisih', value: `${rec.total_diff_items} produk` },
                  ]}
                />
                <button
                  type="button"
                  onClick={() => setDetailModal(rec)}
                  className="btn-outline cursor-pointer px-3! py-2! text-xs!"
                >
                  <Eye className="size-3.5" /> Rincian
                </button>
                <button
                  type="button"
                  onClick={() => removeHistory(rec)}
                  className="btn-ghost cursor-pointer p-2! text-rose-600"
                  title="Hapus arsip"
                >
                  <Trash2 className="size-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal Detail Rincian Opname */}
      {detailModal && (
        <div
          onClick={() => setDetailModal(null)}
          className="fixed inset-0 z-50 flex cursor-pointer items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[85vh] w-full max-w-3xl cursor-default flex-col rounded-2xl border border-line bg-surface shadow-soft-lg"
          >
            <div className="flex items-center justify-between border-b border-line px-5 py-4">
              <div>
                <h3 className="font-display text-base font-bold">
                  Rincian Stok Opname — {detailModal.opname_code}
                </h3>
                <p className="text-xs text-warung-gray">Tanggal: {detailModal.opname_date}</p>
              </div>
              <button type="button" onClick={() => setDetailModal(null)} className="cursor-pointer rounded-lg p-1.5">
                <X className="size-5" />
              </button>
            </div>
            <div className="overflow-auto p-5">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-line bg-warung-paper-dim uppercase text-warung-gray">
                  <tr>
                    <th className="px-3 py-2">Produk</th>
                    <th className="px-3 py-2 text-center">Sistem</th>
                    <th className="px-3 py-2 text-center">Fisik</th>
                    <th className="px-3 py-2 text-center">Selisih</th>
                    <th className="px-3 py-2">Alasan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {detailModal.stock_opname_items.map((it, idx) => (
                    <tr key={it.id ?? idx} className={it.difference !== 0 ? 'bg-amber-500/5' : ''}>
                      <td className="px-3 py-2 font-semibold">{it.product_name}</td>
                      <td className="px-3 py-2 text-center font-mono">{it.system_stock}</td>
                      <td className="px-3 py-2 text-center font-mono">{it.physical_stock}</td>
                      <td className="px-3 py-2 text-center font-mono font-bold">
                        {it.difference === 0 ? '0' : it.difference > 0 ? `+${it.difference}` : it.difference}
                      </td>
                      <td className="px-3 py-2 text-warung-gray">{it.reason || '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </>
  );
}