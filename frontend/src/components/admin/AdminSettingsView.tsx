'use client';

import { useEffect, useState } from 'react';
import { Loader2, Save, Upload } from 'lucide-react';
import { PageHeader } from './PageHeader';
import { useToast } from '@/components/providers/ToastProvider';
import { apiFetch, errorMessage } from '@/lib/api';
import { createClient } from '@/lib/supabase/client';
import type { StoreSettings } from '@/lib/types';

export function AdminSettingsView() {
  const toast = useToast();
  const [form, setForm] = useState<StoreSettings | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploadingField, setUploadingField] = useState<'dana_qr_url' | 'gopay_qr_url' | null>(null);

  useEffect(() => {
    apiFetch<StoreSettings>('/api/admin/settings')
      .then(setForm)
      .catch((e) => toast.error(errorMessage(e)));
  }, [toast]);

  async function handleUploadQr(field: 'dana_qr_url' | 'gopay_qr_url', file: File) {
    setUploadingField(field);
    try {
      const supabase = createClient();
      const ext = file.name.split('.').pop() || 'png';
      const path = `qris/${field}-${Date.now()}.${ext}`;
      const { error } = await supabase.storage.from('payment-proofs').upload(path, file, { upsert: true });
      if (error) throw error;
      const { data } = supabase.storage.from('payment-proofs').getPublicUrl(path);
      setForm((prev) => (prev ? { ...prev, [field]: data.publicUrl } : prev));
      toast.success('Gambar barcode QRIS berhasil diunggah!');
    } catch (e: any) {
      toast.error(e?.message || 'Gagal mengunggah gambar QRIS');
    } finally {
      setUploadingField(null);
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!form) return;
    setSaving(true);
    try {
      const updated = await apiFetch<StoreSettings>('/api/admin/settings', {
        method: 'PUT',
        body: JSON.stringify(form),
      });
      setForm(updated);
      toast.success('Pengaturan warung berhasil disimpan!');
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  if (!form) {
    return (
      <div className="grid place-items-center py-24 text-warung-gray">
        <Loader2 className="size-8 animate-spin" />
      </div>
    );
  }

  return (
    <>
      <PageHeader title="Pengaturan Warung & Pembayaran" subtitle="Atur rekening bank, barcode QRIS, koordinat warung, dan tarif ongkir" />

      <form onSubmit={handleSave} className="space-y-6">
        {/* 1. Rekening Transfer */}
        <section className="card grid gap-4 p-5 sm:grid-cols-2">
          <h2 className="sm:col-span-2 font-bold text-base border-b border-line pb-2">1. Rekening Transfer Bank</h2>
          <div>
            <label className="label">No. Rekening SeaBank</label>
            <input
              className="input font-mono"
              placeholder="Contoh: 901234567890"
              value={form.seabank_account_number || ''}
              onChange={(e) => setForm({ ...form, seabank_account_number: e.target.value })}
            />
          </div>
          <div>
            <label className="label">Atas Nama SeaBank</label>
            <input
              className="input"
              placeholder="Contoh: Mamah Zihan"
              value={form.seabank_account_name || ''}
              onChange={(e) => setForm({ ...form, seabank_account_name: e.target.value })}
            />
          </div>
          <div>
            <label className="label">No. Rekening Bank Jago</label>
            <input
              className="input font-mono"
              placeholder="Contoh: 1029384756"
              value={form.jago_account_number || ''}
              onChange={(e) => setForm({ ...form, jago_account_number: e.target.value })}
            />
          </div>
          <div>
            <label className="label">Atas Nama Bank Jago</label>
            <input
              className="input"
              placeholder="Contoh: Mamah Zihan"
              value={form.jago_account_name || ''}
              onChange={(e) => setForm({ ...form, jago_account_name: e.target.value })}
            />
          </div>
        </section>

        {/* 2. Barcode QRIS DANA & GoPay */}
        <section className="card grid gap-5 p-5 sm:grid-cols-2">
          <h2 className="sm:col-span-2 font-bold text-base border-b border-line pb-2">2. Barcode QRIS (DANA & GoPay)</h2>

          {(['dana_qr_url', 'gopay_qr_url'] as const).map((field) => (
            <div key={field} className="space-y-2">
              <label className="label">{field === 'dana_qr_url' ? 'Barcode QRIS DANA' : 'Barcode QRIS GoPay'}</label>
              <label className="btn-outline w-full justify-center cursor-pointer py-2! text-xs">
                {uploadingField === field ? <Loader2 className="size-4 animate-spin" /> : <Upload className="size-4" />}
                {uploadingField === field ? 'Mengunggah…' : 'Upload Foto Barcode'}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleUploadQr(field, f);
                  }}
                />
              </label>
              {form[field] && (
                <div className="rounded-xl border border-line bg-white p-3 flex justify-center">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={form[field]!} alt={field} className="h-44 w-44 object-contain" />
                </div>
              )}
            </div>
          ))}
        </section>

        {/* 3. Ongkir, Jarak & Aturan COD */}
        <section className="card grid gap-4 p-5 sm:grid-cols-3">
          <h2 className="sm:col-span-3 font-bold text-base border-b border-line pb-2">3. Koordinat Warung, Ongkir & Aturan COD</h2>
          <div>
            <label className="label">Latitude Warung</label>
            <input
              type="number"
              step="any"
              className="input font-mono"
              value={form.store_lat}
              onChange={(e) => setForm({ ...form, store_lat: Number(e.target.value) })}
            />
          </div>
          <div>
            <label className="label">Longitude Warung</label>
            <input
              type="number"
              step="any"
              className="input font-mono"
              value={form.store_lng}
              onChange={(e) => setForm({ ...form, store_lng: Number(e.target.value) })}
            />
          </div>
          <div>
            <label className="label">Tarif Ongkir per Km (Rp)</label>
            <input
              type="number"
              className="input"
              value={form.delivery_rate_per_km}
              onChange={(e) => setForm({ ...form, delivery_rate_per_km: Number(e.target.value) })}
            />
          </div>
          <div>
            <label className="label">Batas Jarak Antar Maks. (Km)</label>
            <input
              type="number"
              step="0.5"
              className="input"
              value={form.max_delivery_km}
              onChange={(e) => setForm({ ...form, max_delivery_km: Number(e.target.value) })}
            />
          </div>
          <div>
            <label className="label">Batas Jarak Gratis Ongkir (Km)</label>
            <input
              type="number"
              step="0.5"
              className="input"
              value={form.free_delivery_max_km}
              onChange={(e) => setForm({ ...form, free_delivery_max_km: Number(e.target.value) })}
            />
          </div>
          <div>
            <label className="label">Min. Belanja Gratis Ongkir (Rp)</label>
            <input
              type="number"
              className="input"
              value={form.free_delivery_min_purchase}
              onChange={(e) => setForm({ ...form, free_delivery_min_purchase: Number(e.target.value) })}
            />
          </div>
          <div>
            <label className="label">Maks. Jarak COD (Km)</label>
            <input
              type="number"
              step="0.5"
              className="input"
              value={form.cod_max_km}
              onChange={(e) => setForm({ ...form, cod_max_km: Number(e.target.value) })}
            />
          </div>
          <div>
            <label className="label">Maks. Total Belanja COD (Rp)</label>
            <input
              type="number"
              className="input"
              value={form.cod_max_amount}
              onChange={(e) => setForm({ ...form, cod_max_amount: Number(e.target.value) })}
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="label">Jam Buka Antar</label>
              <input
                type="time"
                className="input"
                value={form.delivery_open_hour}
                onChange={(e) => setForm({ ...form, delivery_open_hour: e.target.value })}
              />
            </div>
            <div>
              <label className="label">Jam Tutup Antar</label>
              <input
                type="time"
                className="input"
                value={form.delivery_close_hour}
                onChange={(e) => setForm({ ...form, delivery_close_hour: e.target.value })}
              />
            </div>
          </div>
        </section>

        <div className="flex justify-end">
          <button type="submit" disabled={saving} className="btn-primary px-6! py-3!">
            {saving ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
            Simpan Pengaturan Warung
          </button>
        </div>
      </form>
    </>
  );
}