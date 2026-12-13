'use client';

import { useEffect, useState } from 'react';
import { Banknote, Loader2, MapPin, QrCode, Save, Truck, Upload } from 'lucide-react';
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
    } catch (e: unknown) {
      toast.error(errorMessage(e) || 'Gagal mengunggah gambar QRIS');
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
      toast.success('Pengaturan pembayaran & ongkir berhasil disimpan!');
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
      <PageHeader
        title="Pembayaran & Ongkir"
        subtitle="Kelola rekening transfer, kode QRIS, titik koordinat warung, tarif ongkir per km, dan batas COD"
      />

      <form onSubmit={handleSave} className="space-y-6">
        <div className="grid items-start gap-6 xl:grid-cols-12">
          {/* KOLOM KIRI (6 Kolom): Metode Pembayaran (Bank & QRIS) */}
          <div className="space-y-6 xl:col-span-6">
            {/* Kartu 1: Rekening Transfer */}
            <section className="card p-6">
              <div className="flex items-center gap-2.5 border-b border-line pb-3.5">
                <span className="flex size-9 items-center justify-center rounded-xl bg-warung-green/10 text-brand">
                  <Banknote className="size-5" />
                </span>
                <div>
                  <h2 className="font-display text-base font-semibold text-warung-ink">Rekening Transfer Bank</h2>
                  <p className="text-xs text-warung-gray">Ditampilkan kepada pelanggan saat memilih transfer bank</p>
                </div>
              </div>

              <div className="mt-5 grid gap-4 sm:grid-cols-2">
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
              </div>
            </section>

            {/* Kartu 2: Barcode QRIS */}
            <section className="card p-6">
              <div className="flex items-center gap-2.5 border-b border-line pb-3.5">
                <span className="flex size-9 items-center justify-center rounded-xl bg-warung-green/10 text-brand">
                  <QrCode className="size-5" />
                </span>
                <div>
                  <h2 className="font-display text-base font-semibold text-warung-ink">Barcode QRIS E-Wallet</h2>
                  <p className="text-xs text-warung-gray">Unggah gambar kode QR DANA & GoPay warung</p>
                </div>
              </div>

              <div className="mt-5 grid gap-5 sm:grid-cols-2">
                {(['dana_qr_url', 'gopay_qr_url'] as const).map((field) => (
                  <div key={field} className="flex flex-col justify-between rounded-2xl border border-line bg-warung-paper-dim/50 p-4">
                    <div>
                      <span className="label">{field === 'dana_qr_url' ? 'QRIS DANA' : 'QRIS GoPay'}</span>
                      <div className="my-3 flex h-44 items-center justify-center overflow-hidden rounded-xl border border-dashed border-line bg-white p-2">
                        {form[field] ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={form[field]!} alt={field} className="size-full object-contain" />
                        ) : (
                          <span className="text-center text-xs text-gray-400">Belum ada barcode</span>
                        )}
                      </div>
                    </div>

                    <label className="btn-outline w-full cursor-pointer justify-center py-2! text-xs!">
                      {uploadingField === field ? <Loader2 className="size-4 animate-spin" /> : <Upload className="size-4" />}
                      {uploadingField === field ? 'Mengunggah…' : 'Ganti Foto QRIS'}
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
                  </div>
                ))}
              </div>
            </section>
          </div>

          {/* KOLOM KANAN (6 Kolom): Lokasi Warung, Ongkir & Aturan COD */}
          <div className="space-y-6 xl:col-span-6">
            {/* Kartu 3: Titik Koordinat & Jam Layanan */}
            <section className="card p-6">
              <div className="flex items-center gap-2.5 border-b border-line pb-3.5">
                <span className="flex size-9 items-center justify-center rounded-xl bg-warung-green/10 text-brand">
                  <MapPin className="size-5" />
                </span>
                <div>
                  <h2 className="font-display text-base font-semibold text-warung-ink">Titik Lokasi & Jam Pengantaran</h2>
                  <p className="text-xs text-warung-gray">Acuan perhitungan jarak otomatis dari warung ke alamat pembeli</p>
                </div>
              </div>

              <div className="mt-5 grid gap-4 sm:grid-cols-2">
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
                  <label className="label">Jam Buka Antar</label>
                  <input
                    type="time"
                    className="input font-mono"
                    value={form.delivery_open_hour}
                    onChange={(e) => setForm({ ...form, delivery_open_hour: e.target.value })}
                  />
                </div>
                <div>
                  <label className="label">Jam Tutup Antar</label>
                  <input
                    type="time"
                    className="input font-mono"
                    value={form.delivery_close_hour}
                    onChange={(e) => setForm({ ...form, delivery_close_hour: e.target.value })}
                  />
                </div>
              </div>
            </section>

            {/* Kartu 4: Tarif Ongkir & Batas COD */}
            <section className="card p-6">
              <div className="flex items-center gap-2.5 border-b border-line pb-3.5">
                <span className="flex size-9 items-center justify-center rounded-xl bg-warung-green/10 text-brand">
                  <Truck className="size-5" />
                </span>
                <div>
                  <h2 className="font-display text-base font-semibold text-warung-ink">Tarif Ongkir & Aturan COD</h2>
                  <p className="text-xs text-warung-gray">Atur biaya pengiriman per kilometer, gratis ongkir, dan syarat bayar di tempat</p>
                </div>
              </div>

              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="label">Tarif Ongkir per Km (Rp)</label>
                  <input
                    type="number"
                    className="input font-mono"
                    value={form.delivery_rate_per_km}
                    onChange={(e) => setForm({ ...form, delivery_rate_per_km: Number(e.target.value) })}
                  />
                </div>
                <div>
                  <label className="label">Batas Jarak Antar Maks. (Km)</label>
                  <input
                    type="number"
                    step="0.5"
                    className="input font-mono"
                    value={form.max_delivery_km}
                    onChange={(e) => setForm({ ...form, max_delivery_km: Number(e.target.value) })}
                  />
                </div>
                <div>
                  <label className="label">Batas Jarak Gratis Ongkir (Km)</label>
                  <input
                    type="number"
                    step="0.5"
                    className="input font-mono"
                    value={form.free_delivery_max_km}
                    onChange={(e) => setForm({ ...form, free_delivery_max_km: Number(e.target.value) })}
                  />
                </div>
                <div>
                  <label className="label">Min. Belanja Gratis Ongkir (Rp)</label>
                  <input
                    type="number"
                    className="input font-mono"
                    value={form.free_delivery_min_purchase}
                    onChange={(e) => setForm({ ...form, free_delivery_min_purchase: Number(e.target.value) })}
                  />
                </div>
                <div>
                  <label className="label">Maks. Jarak COD (Km)</label>
                  <input
                    type="number"
                    step="0.5"
                    className="input font-mono"
                    value={form.cod_max_km}
                    onChange={(e) => setForm({ ...form, cod_max_km: Number(e.target.value) })}
                  />
                </div>
                <div>
                  <label className="label">Maks. Total Belanja COD (Rp)</label>
                  <input
                    type="number"
                    className="input font-mono"
                    value={form.cod_max_amount}
                    onChange={(e) => setForm({ ...form, cod_max_amount: Number(e.target.value) })}
                  />
                </div>
              </div>
            </section>
          </div>
        </div>

        {/* Tombol Simpan */}
        <div className="flex justify-end border-t border-line pt-4">
          <button type="submit" disabled={saving} className="btn-primary px-6! py-3!">
            {saving ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
            Simpan Pengaturan Pembayaran & Ongkir
          </button>
        </div>
      </form>
    </>
  );
}