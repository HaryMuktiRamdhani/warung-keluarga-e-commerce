'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  EyeOff,
  Loader2,
  MapPin,
  Pencil,
  Phone,
  Plus,
  Search,
  Trash2,
  Truck,
  User,
  X,
} from 'lucide-react';
import { PageHeader } from './PageHeader';
import { ExportReportModal } from './ExportReportModal';
import { useToast } from '@/components/providers/ToastProvider';
import { apiFetch, errorMessage } from '@/lib/api';
import { formatRupiah } from '@/lib/format';

export interface Supplier {
  id: string;
  name: string;
  contact_person: string | null;
  phone: string | null;
  category: string;
  address: string | null;
  notes: string | null;
  is_active: boolean;
  purchase_count?: number;
  total_purchased?: number;
}

const CATEGORIES = ['Sembako', 'Makanan & Snack', 'Minuman', 'Kebutuhan Harian', 'BBM Eceran', 'Lainnya'];

export function AdminSuppliersView() {
  const toast = useToast();
  const [items, setItems] = useState<Supplier[] | null>(null);
  const [query, setQuery] = useState('');
  const [catFilter, setCatFilter] = useState('ALL');
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Supplier | null>(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    name: '',
    contact_person: '',
    phone: '',
    category: 'Sembako',
    address: '',
    notes: '',
    is_active: true,
  });

  const load = useCallback(async () => {
    try {
      const data = await apiFetch<Supplier[]>('/api/admin/suppliers');
      setItems(data);
    } catch (e) {
      toast.error(errorMessage(e));
      setItems([]);
    }
  }, [toast]);

  useEffect(() => {
    load();
  }, [load]);

  function openCreate() {
    setEditing(null);
    setForm({ name: '', contact_person: '', phone: '', category: 'Sembako', address: '', notes: '', is_active: true });
    setShowForm(true);
  }

  function openEdit(s: Supplier) {
    setEditing(s);
    setForm({
      name: s.name,
      contact_person: s.contact_person ?? '',
      phone: s.phone ?? '',
      category: s.category || 'Sembako',
      address: s.address ?? '',
      notes: s.notes ?? '',
      is_active: s.is_active,
    });
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (form.name.trim().length < 2) return toast.error('Nama supplier minimal 2 karakter');
    if (form.phone && !/^[0-9+\-\s()]{6,25}$/.test(form.phone.trim())) {
      return toast.error('Format nomor telepon / WhatsApp tidak valid');
    }

    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        contact_person: form.contact_person.trim() || null,
        phone: form.phone.trim() || null,
        category: form.category,
        address: form.address.trim() || null,
        notes: form.notes.trim() || null,
        is_active: form.is_active,
      };

      if (editing) {
        await apiFetch(`/api/admin/suppliers/${editing.id}`, { method: 'PUT', body: JSON.stringify(payload) });
        toast.success('Data supplier diperbarui');
      } else {
        await apiFetch('/api/admin/suppliers', { method: 'POST', body: JSON.stringify(payload) });
        toast.success('Supplier baru ditambahkan');
      }
      setShowForm(false);
      setEditing(null);
      await load();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(s: Supplier) {
    try {
      await apiFetch(`/api/admin/suppliers/${s.id}`, {
        method: 'PUT',
        body: JSON.stringify({ is_active: !s.is_active }),
      });
      toast.success(s.is_active ? 'Supplier dinonaktifkan' : 'Supplier diaktifkan');
      await load();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  }

  async function remove(s: Supplier) {
    if (!window.confirm(`Hapus permanen supplier “${s.name}”?`)) return;
    try {
      await apiFetch(`/api/admin/suppliers/${s.id}`, { method: 'DELETE' });
      toast.success('Supplier dihapus');
      await load();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  }

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (items ?? []).filter((s) => {
      const matchCat = catFilter === 'ALL' || s.category === catFilter;
      const matchQ =
        !q ||
        s.name.toLowerCase().includes(q) ||
        (s.contact_person ?? '').toLowerCase().includes(q) ||
        (s.phone ?? '').includes(q);
      return matchCat && matchQ;
    });
  }, [items, query, catFilter]);

  return (
    <>
      <PageHeader
        title="Data Supplier & Agen"
        subtitle="Kelola daftar agen grosir, distributor sembako, dan pemasok BBM warung"
        action={
          <div className="flex flex-wrap items-center gap-2">
            <ExportReportModal
              title="Laporan Data Supplier Warung"
              subtitle={`Filter Kategori: ${catFilter === 'ALL' ? 'Semua' : catFilter}`}
              fileName="laporan_supplier"
              columns={[
                { header: 'Nama Supplier', key: 'name' },
                { header: 'Kategori', key: 'category' },
                { header: 'Kontak / Sales', key: 'contact' },
                { header: 'No. HP / WA', key: 'phone' },
                { header: 'Alamat', key: 'address' },
                { header: 'Total Kulakan', key: 'total' },
              ]}
              rows={filtered.map((s) => ({
                name: s.name,
                category: s.category,
                contact: s.contact_person || '-',
                phone: s.phone || '-',
                address: s.address || '-',
                total: `${s.purchase_count ?? 0} nota (${formatRupiah(s.total_purchased ?? 0)})`,
              }))}
            />
            <button type="button" onClick={openCreate} className="btn-primary cursor-pointer">
              <Plus className="size-4" /> Tambah Supplier
            </button>
          </div>
        }
      />

      {showForm && (
        <form onSubmit={handleSubmit} className="card mb-6 grid gap-4 p-6 sm:grid-cols-2 lg:grid-cols-3">
          <div className="flex items-center justify-between border-b border-line pb-3 sm:col-span-2 lg:col-span-3">
            <h2 className="font-display text-base font-bold">
              {editing ? `Edit Supplier: ${editing.name}` : 'Tambah Supplier Baru'}
            </h2>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="btn-ghost cursor-pointer py-1! text-xs"
            >
              <X className="size-4" /> Tutup
            </button>
          </div>

          <div>
            <label className="label">Nama Supplier / Toko Grosir *</label>
            <input
              required
              className="input"
              placeholder="Contoh: Agen Sembako Sumber Rejeki"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </div>

          <div>
            <label className="label">Kategori Pasokan *</label>
            <select
              className="input cursor-pointer"
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="label">Nama Kontak / Sales</label>
            <input
              className="input"
              placeholder="Contoh: Pak Hendra"
              value={form.contact_person}
              onChange={(e) => setForm({ ...form, contact_person: e.target.value })}
            />
          </div>

          <div>
            <label className="label">Nomor Telepon / WhatsApp</label>
            <input
              className="input font-mono"
              placeholder="0812xxxxxxxx"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
            />
          </div>

          <div className="sm:col-span-2">
            <label className="label">Alamat Agen / Gudang</label>
            <input
              className="input"
              placeholder="Alamat lengkap supplier…"
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
            />
          </div>

          <div className="sm:col-span-2 lg:col-span-3">
            <label className="label">Catatan (Jadwal Kirim / Syarat Pembayaran)</label>
            <input
              className="input"
              placeholder="Contoh: Kirim setiap Selasa & Jumat, pembayaran tunai saat barang datang"
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
            />
          </div>

          <div className="flex justify-end gap-2 border-t border-line pt-3 sm:col-span-2 lg:col-span-3">
            <button type="submit" disabled={saving} className="btn-primary cursor-pointer px-6!">
              {saving && <Loader2 className="size-4 animate-spin" />}
              {editing ? 'Simpan Perubahan' : 'Simpan Supplier'}
            </button>
          </div>
        </form>
      )}

      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative max-w-sm flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-warung-gray" />
          <input
            className="input pl-10!"
            placeholder="Cari nama supplier, sales, atau nomor HP…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <select
          className="input w-full cursor-pointer sm:w-52"
          value={catFilter}
          onChange={(e) => setCatFilter(e.target.value)}
        >
          <option value="ALL">Semua Kategori</option>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>

      {items === null ? (
        <div className="grid place-items-center py-24 text-warung-gray">
          <Loader2 className="size-8 animate-spin" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="card px-6 py-16 text-center text-sm text-warung-gray">
          Belum ada data supplier. Klik &quot;Tambah Supplier&quot; untuk menambahkan agen kulakan.
        </div>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((s) => (
            <li
              key={s.id}
              className={`card flex flex-col justify-between p-5 transition hover:border-warung-green/40 ${
                !s.is_active ? 'opacity-65' : ''
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-lg bg-warung-green/10 px-2.5 py-1 text-xs font-semibold text-brand">
                    <Truck className="size-3.5" /> {s.category}
                  </span>
                  {!s.is_active && (
                    <span className="rounded-lg bg-rose-500/15 px-2 py-0.5 text-[11px] font-bold text-rose-600">
                      Nonaktif
                    </span>
                  )}
                </div>

                <h3 className="mt-3 font-display text-base font-bold text-warung-ink">{s.name}</h3>

                <div className="mt-2.5 space-y-1.5 text-xs text-warung-gray">
                  {s.contact_person && (
                    <p className="flex items-center gap-2">
                      <User className="size-3.5 shrink-0" /> {s.contact_person}
                    </p>
                  )}
                  {s.phone && (
                    <p className="flex items-center gap-2 font-mono">
                      <Phone className="size-3.5 shrink-0" /> {s.phone}
                    </p>
                  )}
                  {s.address && (
                    <p className="flex items-start gap-2">
                      <MapPin className="mt-0.5 size-3.5 shrink-0" /> <span>{s.address}</span>
                    </p>
                  )}
                </div>

                <div className="mt-4 flex items-center justify-between rounded-xl bg-warung-paper-dim px-3 py-2 text-xs">
                  <span className="text-warung-gray">Total Kulakan ({s.purchase_count ?? 0}x)</span>
                  <span className="font-mono font-bold text-brand">{formatRupiah(s.total_purchased ?? 0)}</span>
                </div>
              </div>

              <div className="mt-4 flex items-center gap-1.5 border-t border-line pt-3">
                <button
                  type="button"
                  onClick={() => openEdit(s)}
                  className="btn-outline flex-1 cursor-pointer justify-center py-1.5! text-xs!"
                >
                  <Pencil className="size-3.5" /> Edit
                </button>
                <button
                  type="button"
                  onClick={() => toggleActive(s)}
                  className="btn-ghost cursor-pointer px-2.5! py-1.5!"
                  title={s.is_active ? 'Nonaktifkan' : 'Aktifkan'}
                >
                  {s.is_active ? <EyeOff className="size-4" /> : <CheckCircle2 className="size-4 text-brand" />}
                </button>
                <button
                  type="button"
                  onClick={() => remove(s)}
                  className="btn-ghost cursor-pointer px-2.5! py-1.5! text-rose-600"
                  title="Hapus supplier"
                >
                  <Trash2 className="size-4" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}