'use client';

import { useCallback, useEffect, useState } from 'react';
import { Loader2, Plus, Ticket, Trash2 } from 'lucide-react';
import { PageHeader } from './PageHeader';
import { useToast } from '@/components/providers/ToastProvider';
import { apiFetch, errorMessage } from '@/lib/api';
import { formatDate, formatRupiah } from '@/lib/format';
import type { PromoCoupon } from '@/lib/types';

export function AdminPromosView() {
  const toast = useToast();
  const [promos, setPromos] = useState<PromoCoupon[] | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);

  const [code, setCode] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [promoType, setPromoType] = useState<'harian' | 'mingguan' | 'bulanan'>('harian');
  const [discountType, setDiscountType] = useState<'fixed' | 'percent'>('fixed');
  const [discountValue, setDiscountValue] = useState('5000');
  const [maxDiscount, setMaxDiscount] = useState('');
  const [minPurchase, setMinPurchase] = useState('30000');
  const [usageLimit, setUsageLimit] = useState('');
  const [expiresAt, setExpiresAt] = useState('');

  const load = useCallback(async () => {
    try {
      const data = await apiFetch<PromoCoupon[]>('/api/admin/promos');
      setPromos(data);
    } catch (e) {
      toast.error(errorMessage(e));
      setPromos([]);
    }
  }, [toast]);

  useEffect(() => {
    load();
  }, [load]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch('/api/admin/promos', {
        method: 'POST',
        body: JSON.stringify({
          code: code.trim().toUpperCase(),
          title: title.trim(),
          description: description.trim() || null,
          promo_type: promoType,
          discount_type: discountType,
          discount_value: Number(discountValue),
          max_discount: discountType === 'percent' && maxDiscount ? Number(maxDiscount) : null,
          min_purchase: Number(minPurchase || 0),
          usage_limit: usageLimit ? Number(usageLimit) : null,
          expires_at: expiresAt ? new Date(expiresAt).toISOString() : null,
          is_active: true,
        }),
      });
      toast.success('Kupon promo berhasil dibuat!');
      setCode('');
      setTitle('');
      setDescription('');
      setShowForm(false);
      await load();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(p: PromoCoupon) {
    try {
      await apiFetch(`/api/admin/promos/${p.id}`, {
        method: 'PUT',
        body: JSON.stringify({ is_active: !p.is_active }),
      });
      toast.success(p.is_active ? 'Kupon dinonaktifkan' : 'Kupon diaktifkan');
      await load();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  }

  async function deletePromo(p: PromoCoupon) {
    if (!window.confirm(`Hapus permanen kupon ${p.code}?`)) return;
    try {
      await apiFetch(`/api/admin/promos/${p.id}`, { method: 'DELETE' });
      toast.success('Kupon dihapus');
      await load();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  }

  return (
    <>
      <PageHeader
        title="Promo & Kupon Diskon"
        subtitle="Buat kode voucher yang otomatis muncul di halaman Promo & Keranjang"
        action={
          <button onClick={() => setShowForm((v) => !v)} className="btn-primary py-2!">
            <Plus className="size-4" /> {showForm ? 'Tutup Form' : 'Buat Kupon Baru'}
          </button>
        }
      />

      {showForm && (
        <form onSubmit={handleCreate} className="card mb-6 grid gap-4 p-5 sm:grid-cols-2">
          <div>
            <label className="label">Kode Kupon *</label>
            <input
              required
              className="input uppercase font-mono"
              placeholder="Contoh: HEMAT10"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
            />
          </div>
          <div>
            <label className="label">Judul Promo *</label>
            <input
              required
              className="input"
              placeholder="Contoh: Diskon Akhir Pekan 10%"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>
          <div>
            <label className="label">Jenis Potongan *</label>
            <select className="input" value={discountType} onChange={(e) => setDiscountType(e.target.value as 'fixed' | 'percent')}>
              <option value="fixed">Nominal Tetap (Rupiah)</option>
              <option value="percent">Persentase (%)</option>
            </select>
          </div>
          <div>
            <label className="label">{discountType === 'fixed' ? 'Nominal Potongan (Rp) *' : 'Persentase Diskon (%) *'}</label>
            <input
              type="number"
              required
              min={1}
              max={discountType === 'percent' ? 100 : undefined}
              className="input"
              value={discountValue}
              onChange={(e) => setDiscountValue(e.target.value)}
            />
          </div>
          {discountType === 'percent' && (
            <div>
              <label className="label">Maksimal Potongan (Rp) — Opsional</label>
              <input
                type="number"
                min={1}
                className="input"
                placeholder="Contoh: 15000"
                value={maxDiscount}
                onChange={(e) => setMaxDiscount(e.target.value)}
              />
            </div>
          )}
          <div>
            <label className="label">Minimal Belanja (Rp)</label>
            <input
              type="number"
              min={0}
              className="input"
              value={minPurchase}
              onChange={(e) => setMinPurchase(e.target.value)}
            />
          </div>
          <div>
            <label className="label">Kategori Tampilan Promo</label>
            <select className="input" value={promoType} onChange={(e) => setPromoType(e.target.value as 'harian' | 'mingguan' | 'bulanan')}>
              <option value="harian">Promo Hari Ini</option>
              <option value="mingguan">Promo Mingguan</option>
              <option value="bulanan">Promo Bulanan</option>
            </select>
          </div>
          <div>
            <label className="label">Batas Kuota Pemakaian (Kosong = Tanpa Batas)</label>
            <input
              type="number"
              min={1}
              className="input"
              placeholder="Contoh: 50"
              value={usageLimit}
              onChange={(e) => setUsageLimit(e.target.value)}
            />
          </div>
          <div>
            <label className="label">Berlaku Sampai (Opsional)</label>
            <input type="datetime-local" className="input" value={expiresAt} onChange={(e) => setExpiresAt(e.target.value)} />
          </div>
          <div className="sm:col-span-2">
            <label className="label">Deskripsi Singkat</label>
            <input
              className="input"
              placeholder="Syarat & ketentuan promo yang dilihat pelanggan…"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
          <div className="sm:col-span-2 flex justify-end">
            <button type="submit" disabled={saving} className="btn-primary">
              {saving && <Loader2 className="size-4 animate-spin" />} Simpan Kupon
            </button>
          </div>
        </form>
      )}

      {promos === null ? (
        <div className="grid place-items-center py-20 text-warung-gray">
          <Loader2 className="size-8 animate-spin" />
        </div>
      ) : promos.length === 0 ? (
        <div className="card p-12 text-center text-sm text-warung-gray">Belum ada kode kupon. Klik &quot;Buat Kupon Baru&quot; untuk menambahkan.</div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {promos.map((p) => (
            <div key={p.id} className={`card flex flex-col justify-between gap-3 p-5 ${!p.is_active ? 'opacity-60' : ''}`}>
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-lg bg-warung-yellow/25 px-3 py-1 font-mono text-sm font-bold text-warung-ink">
                    <Ticket className="size-4 text-brand" /> {p.code}
                  </span>
                  <span className="text-xs text-warung-gray">
                    Terpakai: {p.used_count}
                    {p.usage_limit ? ` / ${p.usage_limit}` : ''}
                  </span>
                </div>
                <h3 className="mt-2.5 font-semibold">{p.title}</h3>
                {p.description && <p className="mt-1 text-xs text-warung-gray">{p.description}</p>}
                <p className="mt-2 text-sm font-bold text-brand">
                  Potongan:{' '}
                  {p.discount_type === 'fixed'
                    ? formatRupiah(p.discount_value)
                    : `${p.discount_value}%${p.max_discount ? ` (maks. ${formatRupiah(p.max_discount)})` : ''}`}
                </p>
                <p className="text-xs text-warung-gray">
                  Min. belanja: {formatRupiah(p.min_purchase)}
                  {p.expires_at ? ` · Berlaku s/d ${formatDate(p.expires_at)}` : ''}
                </p>
              </div>
              <div className="flex items-center justify-between border-t border-line pt-3">
                <button onClick={() => toggleActive(p)} className="btn-outline py-1.5! text-xs">
                  {p.is_active ? 'Nonaktifkan' : 'Aktifkan'}
                </button>
                <button onClick={() => deletePromo(p)} className="btn-ghost py-1.5! text-xs text-rose-600">
                  <Trash2 className="size-3.5" /> Hapus
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}