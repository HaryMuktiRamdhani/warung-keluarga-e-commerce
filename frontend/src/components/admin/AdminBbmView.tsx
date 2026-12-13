'use client';

import { useEffect, useState } from 'react';
import { Eye, EyeOff, Fuel, Loader2, Pencil, Plus, Trash2 } from 'lucide-react';
import { PageHeader } from './PageHeader';
import { ProductFormModal } from './ProductFormModal';
import { useToast } from '@/components/providers/ToastProvider';
import { apiFetch, errorMessage } from '@/lib/api';
import { formatRupiah } from '@/lib/format';
import type { Product } from '@/lib/types';

const isBbmProduct = (p: Product) =>
  p.category.toLowerCase().includes('bbm') ||
  p.name.toLowerCase().includes('pertalite') ||
  p.name.toLowerCase().includes('pertamax');

export function AdminBbmView() {
  const toast = useToast();
  const [fuels, setFuels] = useState<Product[] | null>(null);
  const [editing, setEditing] = useState<Product | null>(null);
  const [creating, setCreating] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<Product[]>('/api/admin/products')
      .then((all) => setFuels(all.filter(isBbmProduct)))
      .catch((e) => {
        toast.error(errorMessage(e));
        setFuels([]);
      });
  }, [toast]);

  function upsert(p: Product) {
    setFuels((prev) => {
      const list = prev ?? [];
      return list.some((x) => x.id === p.id)
        ? list.map((x) => (x.id === p.id ? p : x))
        : [p, ...list];
    });
    setEditing(null);
    setCreating(false);
  }

  async function addStock(p: Product, delta: number) {
    setBusyId(p.id);
    try {
      const nextStock = Math.max(0, p.stock + delta);
      const updated = await apiFetch<Product>(`/api/admin/products/${p.id}`, {
        method: 'PUT',
        body: JSON.stringify({ stock: nextStock }),
      });
      upsert(updated);
      toast.success(`Stok ${p.name} diperbarui menjadi ${nextStock} Liter`);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusyId(null);
    }
  }

  async function toggleActive(p: Product) {
    setBusyId(p.id);
    try {
      const updated = await apiFetch<Product>(`/api/admin/products/${p.id}`, {
        method: 'PUT',
        body: JSON.stringify({ is_active: !p.is_active }),
      });
      upsert(updated);
      toast.success(updated.is_active ? 'Layanan BBM diaktifkan' : 'Layanan BBM dinonaktifkan');
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusyId(null);
    }
  }

  async function remove(p: Product) {
    if (!window.confirm(`Hapus jenis BBM “${p.name}”?`)) return;
    setBusyId(p.id);
    try {
      await apiFetch(`/api/admin/products/${p.id}`, { method: 'DELETE' });
      setFuels((prev) => prev?.filter((x) => x.id !== p.id) ?? prev);
      toast.success('Data BBM dihapus');
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <>
      <PageHeader
        title="Manajemen BBM Eceran"
        subtitle="Atur harga per liter, ketersediaan stok, dan restock jerigen untuk halaman /bbm-eceran"
        action={
          <button onClick={() => setCreating(true)} className="btn-primary">
            <Plus className="size-4" /> Tambah Jenis BBM
          </button>
        }
      />

      {/* Panduan Singkat */}
      <div className="mb-6 rounded-2xl border border-warung-green/20 bg-warung-green/5 p-4 text-xs leading-relaxed text-warung-ink">
        <strong>Tips:</strong> Saat menambah jenis BBM baru, pilih kategori <strong>BBM Eceran</strong> dan isi satuan dengan{' '}
        <strong>Liter</strong> agar otomatis tampil eksklusif di halaman <strong>/bbm-eceran</strong> (tidak tercampur di katalog barang).
      </div>

      {fuels === null ? (
        <div className="grid place-items-center py-24 text-warung-gray">
          <Loader2 className="size-8 animate-spin" />
        </div>
      ) : fuels.length === 0 ? (
        <div className="card flex flex-col items-center gap-3 px-6 py-16 text-center">
          <span className="flex size-12 items-center justify-center rounded-2xl bg-warung-green/10 text-brand">
            <Fuel className="size-6" />
          </span>
          <p className="text-sm font-medium text-warung-ink">Belum ada data BBM Eceran di database</p>
          <p className="max-w-md text-xs text-warung-gray">
            Klik tombol <strong>Tambah Jenis BBM</strong> di atas untuk menambahkan Pertalite atau Pertamax dengan satuan Liter.
          </p>
        </div>
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          {fuels.map((p) => {
            const isPertamax = p.name.toLowerCase().includes('pertamax');
            const outOfStock = p.stock <= 0;
            return (
              <div key={p.id} className={`card flex flex-col justify-between p-6 ${p.is_active ? '' : 'opacity-70'}`}>
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-bold text-white ${
                        isPertamax ? 'bg-blue-700' : 'bg-emerald-700'
                      }`}
                    >
                      <Fuel className="size-3.5" /> {isPertamax ? 'RON 92' : 'RON 90'}
                    </span>

                    <div className="flex items-center gap-2">
                      {!p.is_active && (
                        <span className="rounded-full bg-gray-200 px-2.5 py-0.5 text-xs font-medium text-gray-700 dark:bg-white/15 dark:text-gray-300">
                          Nonaktif
                        </span>
                      )}
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          outOfStock
                            ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                            : p.stock <= 5
                              ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                              : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        }`}
                      >
                        {outOfStock ? 'Stok Habis' : `Sisa ${p.stock} ${p.unit || 'Liter'}`}
                      </span>
                    </div>
                  </div>

                  <h3 className="mt-4 font-display text-xl font-semibold text-warung-ink">{p.name}</h3>
                  {p.description && <p className="mt-1 text-xs text-warung-gray">{p.description}</p>}

                  <div className="mt-4 rounded-xl bg-warung-paper-dim p-4">
                    <span className="text-xs text-warung-gray">Harga Jual per {p.unit || 'Liter'}</span>
                    <p className="mt-0.5 font-mono text-2xl font-bold text-brand">{formatRupiah(p.price)}</p>
                  </div>

                  {/* Restock Cepat Jerigen */}
                  <div className="mt-4">
                    <span className="label">Tambah Stok Cepat (Restock)</span>
                    <div className="flex flex-wrap gap-2">
                      {[5, 10, 20].map((ltr) => (
                        <button
                          key={ltr}
                          type="button"
                          disabled={busyId === p.id}
                          onClick={() => addStock(p, ltr)}
                          className="rounded-xl border border-line bg-warung-paper-dim px-3 py-1.5 font-mono text-xs font-semibold text-warung-ink transition hover:border-warung-green hover:bg-warung-green/10"
                        >
                          +{ltr} Liter
                        </button>
                      ))}
                      {p.stock > 0 && (
                        <button
                          type="button"
                          disabled={busyId === p.id}
                          onClick={() => addStock(p, -p.stock)}
                          className="rounded-xl border border-rose-500/20 bg-rose-500/10 px-3 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-500/20 dark:text-rose-300"
                        >
                          Set Habis (0L)
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Tombol Edit / Aktifkan / Hapus */}
                <div className="mt-6 flex flex-wrap gap-2 border-t border-line pt-4">
                  <button
                    onClick={() => setEditing(p)}
                    className="btn-outline px-3.5! py-2! text-xs!"
                    disabled={busyId === p.id}
                  >
                    <Pencil className="size-3.5" /> Edit Harga & Detail
                  </button>
                  <button
                    onClick={() => toggleActive(p)}
                    className="btn-ghost px-3! py-2! text-xs!"
                    disabled={busyId === p.id}
                  >
                    {p.is_active ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
                    {p.is_active ? 'Nonaktifkan' : 'Aktifkan'}
                  </button>
                  <button
                    onClick={() => remove(p)}
                    className="btn-ghost px-3! py-2! text-xs! text-rose-600 dark:text-rose-400"
                    disabled={busyId === p.id}
                  >
                    <Trash2 className="size-3.5" /> Hapus
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {(creating || editing) && (
        <ProductFormModal
          key={editing?.id ?? 'new-bbm'}
          product={editing}
          categories={['BBM Eceran']}
          onClose={() => {
            setEditing(null);
            setCreating(false);
          }}
          onSaved={upsert}
        />
      )}
    </>
  );
}