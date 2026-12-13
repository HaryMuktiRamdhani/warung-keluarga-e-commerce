'use client';

import { useEffect, useState } from 'react';
import { Banknote, CheckCircle2, Clock, Loader2, MapPin, QrCode, Save, ShieldCheck, Truck, Upload } from 'lucide-react';
import { PageHeader } from './PageHeader';
import { useToast } from '@/components/providers/ToastProvider';
import { apiFetch, errorMessage } from '@/lib/api';
import { createClient } from '@/lib/supabase/client';
import { formatRupiah } from '@/lib/format';
import type { StoreSettings } from '@/lib/types';

type MainTab = 'bank' | 'ewallet' | 'delivery';
type SelectedBank = 'seabank' | 'jago';
type SelectedWallet = 'dana' | 'gopay';
type SelectedDeliveryCard = 'lokasi' | 'ongkir' | 'cod';

export function AdminSettingsView() {
  const toast = useToast();
  const [form, setForm] = useState<StoreSettings | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploadingField, setUploadingField] = useState<'dana_qr_url' | 'gopay_qr_url' | null>(null);

  const [activeTab, setActiveTab] = useState<MainTab>('bank');
  const [selectedBank, setSelectedBank] = useState<SelectedBank>('seabank');
  const [selectedWallet, setSelectedWallet] = useState<SelectedWallet>('dana');
  const [selectedDelivery, setSelectedDelivery] = useState<SelectedDeliveryCard>('lokasi');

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
      toast.success('Barcode QRIS berhasil diunggah! Jangan lupa klik Simpan.');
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
      toast.success('Pengaturan Pembayaran & Ongkir berhasil disimpan!');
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
    <div className="mx-auto max-w-4xl">
      <PageHeader
        title="Pembayaran & Ongkir"
        subtitle="Pilih kategori di bawah untuk mengatur rekening bank, barcode QRIS e-wallet, titik warung, dan tarif ongkir"
      />

      {/* Tab Utama */}
      <div className="mb-6 grid grid-cols-3 gap-2 rounded-2xl border border-line bg-surface p-1.5 shadow-soft">
        <button
          type="button"
          onClick={() => setActiveTab('bank')}
          className={`flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs font-semibold transition sm:text-sm ${
            activeTab === 'bank'
              ? 'bg-warung-green text-white shadow-xs'
              : 'text-warung-gray hover:bg-warung-paper-dim hover:text-warung-ink'
          }`}
        >
          <Banknote className="size-4 shrink-0" />
          <span>Transfer Bank</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('ewallet')}
          className={`flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs font-semibold transition sm:text-sm ${
            activeTab === 'ewallet'
              ? 'bg-warung-green text-white shadow-xs'
              : 'text-warung-gray hover:bg-warung-paper-dim hover:text-warung-ink'
          }`}
        >
          <QrCode className="size-4 shrink-0" />
          <span>QRIS E-Wallet</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('delivery')}
          className={`flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs font-semibold transition sm:text-sm ${
            activeTab === 'delivery'
              ? 'bg-warung-green text-white shadow-xs'
              : 'text-warung-gray hover:bg-warung-paper-dim hover:text-warung-ink'
          }`}
        >
          <Truck className="size-4 shrink-0" />
          <span>Lokasi & Ongkir</span>
        </button>
      </div>

      <form onSubmit={handleSave} className="space-y-6">
        {/* ================= TAB 1: TRANSFER BANK ================= */}
        {activeTab === 'bank' && (
          <div className="space-y-5">
            {/* Kartu Pilihan Bank dengan Logo */}
            <div className="grid gap-4 sm:grid-cols-2">
              {/* Kartu SeaBank */}
              <button
                type="button"
                onClick={() => setSelectedBank('seabank')}
                className={`flex items-center justify-between rounded-2xl border p-4 text-left transition ${
                  selectedBank === 'seabank'
                    ? 'border-orange-500 bg-orange-500/5 ring-2 ring-orange-500/30'
                    : 'border-line bg-surface hover:border-orange-500/40'
                }`}
              >
                <div className="flex items-center gap-3.5">
                  <div className="flex h-12 w-16 shrink-0 items-center justify-center rounded-xl bg-orange-500 font-display text-xs font-extrabold tracking-tight text-white shadow-xs">
                    SeaBank
                  </div>
                  <div className="min-w-0">
                    <p className="font-display text-sm font-bold text-warung-ink">Transfer SeaBank</p>
                    <p className="truncate font-mono text-xs text-warung-gray">
                      {form.seabank_account_number || 'Belum diatur'}
                    </p>
                  </div>
                </div>
                {selectedBank === 'seabank' && <CheckCircle2 className="size-5 shrink-0 text-orange-500" />}
              </button>

              {/* Kartu Bank Jago */}
              <button
                type="button"
                onClick={() => setSelectedBank('jago')}
                className={`flex items-center justify-between rounded-2xl border p-4 text-left transition ${
                  selectedBank === 'jago'
                    ? 'border-amber-500 bg-amber-500/5 ring-2 ring-amber-500/30'
                    : 'border-line bg-surface hover:border-amber-500/40'
                }`}
              >
                <div className="flex items-center gap-3.5">
                  <div className="flex h-12 w-16 shrink-0 items-center justify-center rounded-xl bg-amber-400 font-display text-sm font-black tracking-tight text-purple-950 shadow-xs">
                    Jago
                  </div>
                  <div className="min-w-0">
                    <p className="font-display text-sm font-bold text-warung-ink">Transfer Bank Jago</p>
                    <p className="truncate font-mono text-xs text-warung-gray">
                      {form.jago_account_number || 'Belum diatur'}
                    </p>
                  </div>
                </div>
                {selectedBank === 'jago' && <CheckCircle2 className="size-5 shrink-0 text-amber-500" />}
              </button>
            </div>

            {/* Panel Edit Rekening Terpilih */}
            <section className="card p-6">
              {selectedBank === 'seabank' ? (
                <>
                  <div className="flex items-center gap-3 border-b border-line pb-4">
                    <span className="flex h-9 px-3 items-center justify-center rounded-lg bg-orange-500 font-display text-xs font-extrabold text-white">
                      SeaBank
                    </span>
                    <div>
                      <h2 className="font-display text-base font-semibold text-warung-ink">Detail Rekening SeaBank</h2>
                      <p className="text-xs text-warung-gray">Klik simpan setelah mengubah nomor rekening atau nama pemilik</p>
                    </div>
                  </div>
                  <div className="mt-5 grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="label">Nomor Rekening SeaBank</label>
                      <input
                        className="input font-mono text-base"
                        placeholder="Contoh: 901234567890"
                        value={form.seabank_account_number || ''}
                        onChange={(e) => setForm({ ...form, seabank_account_number: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className="label">Atas Nama Pemilik Rekening</label>
                      <input
                        className="input text-base"
                        placeholder="Contoh: Warung Mamah Zihan"
                        value={form.seabank_account_name || ''}
                        onChange={(e) => setForm({ ...form, seabank_account_name: e.target.value })}
                      />
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <div className="flex items-center gap-3 border-b border-line pb-4">
                    <span className="flex h-9 px-3 items-center justify-center rounded-lg bg-amber-400 font-display text-xs font-black text-purple-950">
                      Jago
                    </span>
                    <div>
                      <h2 className="font-display text-base font-semibold text-warung-ink">Detail Rekening Bank Jago</h2>
                      <p className="text-xs text-warung-gray">Klik simpan setelah mengubah nomor rekening atau nama pemilik</p>
                    </div>
                  </div>
                  <div className="mt-5 grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="label">Nomor Rekening Bank Jago</label>
                      <input
                        className="input font-mono text-base"
                        placeholder="Contoh: 1029384756"
                        value={form.jago_account_number || ''}
                        onChange={(e) => setForm({ ...form, jago_account_number: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className="label">Atas Nama Pemilik Rekening</label>
                      <input
                        className="input text-base"
                        placeholder="Contoh: Warung Mamah Zihan"
                        value={form.jago_account_name || ''}
                        onChange={(e) => setForm({ ...form, jago_account_name: e.target.value })}
                      />
                    </div>
                  </div>
                </>
              )}
            </section>
          </div>
        )}

        {/* ================= TAB 2: QRIS E-WALLET ================= */}
        {activeTab === 'ewallet' && (
          <div className="space-y-5">
            {/* Kartu Pilihan E-Wallet dengan Logo */}
            <div className="grid gap-4 sm:grid-cols-2">
              {/* Kartu DANA */}
              <button
                type="button"
                onClick={() => setSelectedWallet('dana')}
                className={`flex items-center justify-between rounded-2xl border p-4 text-left transition ${
                  selectedWallet === 'dana'
                    ? 'border-sky-500 bg-sky-500/5 ring-2 ring-sky-500/30'
                    : 'border-line bg-surface hover:border-sky-500/40'
                }`}
              >
                <div className="flex items-center gap-3.5">
                  <div className="flex h-12 w-16 shrink-0 items-center justify-center rounded-xl bg-sky-500 font-display text-sm font-black tracking-wide text-white shadow-xs">
                    DANA
                  </div>
                  <div>
                    <p className="font-display text-sm font-bold text-warung-ink">QRIS DANA</p>
                    <p className="text-xs text-warung-gray">
                      {form.dana_qr_url ? 'Barcode aktif terpasang' : 'Belum diunggah'}
                    </p>
                  </div>
                </div>
                {selectedWallet === 'dana' && <CheckCircle2 className="size-5 shrink-0 text-sky-500" />}
              </button>

              {/* Kartu GoPay */}
              <button
                type="button"
                onClick={() => setSelectedWallet('gopay')}
                className={`flex items-center justify-between rounded-2xl border p-4 text-left transition ${
                  selectedWallet === 'gopay'
                    ? 'border-teal-500 bg-teal-500/5 ring-2 ring-teal-500/30'
                    : 'border-line bg-surface hover:border-teal-500/40'
                }`}
              >
                <div className="flex items-center gap-3.5">
                  <div className="flex h-12 w-16 shrink-0 items-center justify-center rounded-xl bg-teal-600 font-display text-sm font-extrabold tracking-tight text-white shadow-xs">
                    gopay
                  </div>
                  <div>
                    <p className="font-display text-sm font-bold text-warung-ink">QRIS GoPay</p>
                    <p className="text-xs text-warung-gray">
                      {form.gopay_qr_url ? 'Barcode aktif terpasang' : 'Belum diunggah'}
                    </p>
                  </div>
                </div>
                {selectedWallet === 'gopay' && <CheckCircle2 className="size-5 shrink-0 text-teal-500" />}
              </button>
            </div>

            {/* Panel Pratinjau & Upload QRIS Terpilih */}
            <section className="card p-6">
              {(() => {
                const isDana = selectedWallet === 'dana';
                const field = isDana ? 'dana_qr_url' : 'gopay_qr_url';
                const currentUrl = form[field];
                return (
                  <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-start">
                    <div className="flex size-56 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-line bg-white p-3 shadow-soft">
                      {currentUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={currentUrl} alt={field} className="size-full object-contain" />
                      ) : (
                        <div className="text-center text-xs text-gray-400">
                          <QrCode className="mx-auto mb-2 size-8 opacity-40" />
                          Belum ada foto QRIS
                        </div>
                      )}
                    </div>

                    <div className="flex-1 space-y-3 text-center sm:text-left">
                      <span
                        className={`inline-block rounded-lg px-3 py-1 font-display text-xs font-extrabold text-white ${
                          isDana ? 'bg-sky-500' : 'bg-teal-600'
                        }`}
                      >
                        {isDana ? 'QRIS DANA' : 'QRIS GoPay'}
                      </span>
                      <h2 className="font-display text-lg font-semibold text-warung-ink">
                        Barcode Pembayaran {isDana ? 'DANA' : 'GoPay'}
                      </h2>
                      <p className="text-xs leading-relaxed text-warung-gray">
                        Unggah gambar kode QR resmi warung (format PNG/JPG). Gambar ini akan muncul otomatis saat pelanggan
                        memilih pembayaran QRIS {isDana ? 'DANA' : 'GoPay'} di halaman checkout.
                      </p>

                      <div className="pt-2">
                        <label className="btn-outline inline-flex cursor-pointer">
                          {uploadingField === field ? (
                            <Loader2 className="size-4 animate-spin" />
                          ) : (
                            <Upload className="size-4" />
                          )}
                          {uploadingField === field ? 'Mengunggah Barcode…' : 'Pilih & Unggah Gambar QRIS'}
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
                    </div>
                  </div>
                );
              })()}
            </section>
          </div>
        )}

        {/* ================= TAB 3: LOKASI, ONGKIR & COD ================= */}
        {activeTab === 'delivery' && (
          <div className="space-y-5">
            {/* 3 Kartu Pilihan Sub-Pengaturan */}
            <div className="grid gap-3 sm:grid-cols-3">
              <button
                type="button"
                onClick={() => setSelectedDelivery('lokasi')}
                className={`flex items-center gap-3 rounded-2xl border p-4 text-left transition ${
                  selectedDelivery === 'lokasi'
                    ? 'border-warung-green bg-warung-green/5 ring-2 ring-warung-green/30'
                    : 'border-line bg-surface hover:border-warung-green/40'
                }`}
              >
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-warung-green/10 text-brand">
                  <MapPin className="size-5" />
                </span>
                <div className="min-w-0">
                  <p className="font-display text-sm font-bold text-warung-ink">Lokasi & Jam</p>
                  <p className="truncate font-mono text-xs text-warung-gray">
                    {form.delivery_open_hour} – {form.delivery_close_hour}
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setSelectedDelivery('ongkir')}
                className={`flex items-center gap-3 rounded-2xl border p-4 text-left transition ${
                  selectedDelivery === 'ongkir'
                    ? 'border-warung-green bg-warung-green/5 ring-2 ring-warung-green/30'
                    : 'border-line bg-surface hover:border-warung-green/40'
                }`}
              >
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-warung-green/10 text-brand">
                  <Truck className="size-5" />
                </span>
                <div className="min-w-0">
                  <p className="font-display text-sm font-bold text-warung-ink">Tarif Ongkir</p>
                  <p className="truncate font-mono text-xs text-warung-gray">
                    {formatRupiah(form.delivery_rate_per_km)}/km
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setSelectedDelivery('cod')}
                className={`flex items-center gap-3 rounded-2xl border p-4 text-left transition ${
                  selectedDelivery === 'cod'
                    ? 'border-warung-green bg-warung-green/5 ring-2 ring-warung-green/30'
                    : 'border-line bg-surface hover:border-warung-green/40'
                }`}
              >
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-warung-green/10 text-brand">
                  <ShieldCheck className="size-5" />
                </span>
                <div className="min-w-0">
                  <p className="font-display text-sm font-bold text-warung-ink">Aturan COD</p>
                  <p className="truncate font-mono text-xs text-warung-gray">
                    Maks. {form.cod_max_km} km
                  </p>
                </div>
              </button>
            </div>

            {/* Panel Edit sesuai Kartu Terpilih */}
            <section className="card p-6">
              {selectedDelivery === 'lokasi' && (
                <>
                  <div className="flex items-center gap-2.5 border-b border-line pb-3.5">
                    <Clock className="size-5 text-brand" />
                    <div>
                      <h2 className="font-display text-base font-semibold text-warung-ink">Titik Koordinat GPS & Jam Operasional Antar</h2>
                      <p className="text-xs text-warung-gray">Digunakan untuk menghitung jarak otomatis ke alamat rumah pelanggan</p>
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
                      <label className="label">Jam Buka Layanan Antar</label>
                      <input
                        type="time"
                        className="input font-mono"
                        value={form.delivery_open_hour}
                        onChange={(e) => setForm({ ...form, delivery_open_hour: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className="label">Jam Tutup Layanan Antar</label>
                      <input
                        type="time"
                        className="input font-mono"
                        value={form.delivery_close_hour}
                        onChange={(e) => setForm({ ...form, delivery_close_hour: e.target.value })}
                      />
                    </div>
                  </div>
                </>
              )}

              {selectedDelivery === 'ongkir' && (
                <>
                  <div className="flex items-center gap-2.5 border-b border-line pb-3.5">
                    <Truck className="size-5 text-brand" />
                    <div>
                      <h2 className="font-display text-base font-semibold text-warung-ink">Tarif Pengiriman & Gratis Ongkir</h2>
                      <p className="text-xs text-warung-gray">Atur biaya antar per kilometer dan syarat bebas ongkos kirim</p>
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
                      <label className="label">Batas Jarak Antar Maksimal (Km)</label>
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
                      <label className="label">Minimal Belanja Gratis Ongkir (Rp)</label>
                      <input
                        type="number"
                        className="input font-mono"
                        value={form.free_delivery_min_purchase}
                        onChange={(e) => setForm({ ...form, free_delivery_min_purchase: Number(e.target.value) })}
                      />
                    </div>
                  </div>
                </>
              )}

              {selectedDelivery === 'cod' && (
                <>
                  <div className="flex items-center gap-2.5 border-b border-line pb-3.5">
                    <ShieldCheck className="size-5 text-brand" />
                    <div>
                      <h2 className="font-display text-base font-semibold text-warung-ink">Batasan Bayar di Tempat (COD)</h2>
                      <p className="text-xs text-warung-gray">Mencegah pesanan COD jarak jauh atau nominal terlalu besar</p>
                    </div>
                  </div>
                  <div className="mt-5 grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="label">Maksimal Jarak COD (Km)</label>
                      <input
                        type="number"
                        step="0.5"
                        className="input font-mono"
                        value={form.cod_max_km}
                        onChange={(e) => setForm({ ...form, cod_max_km: Number(e.target.value) })}
                      />
                    </div>
                    <div>
                      <label className="label">Maksimal Total Belanja COD (Rp)</label>
                      <input
                        type="number"
                        className="input font-mono"
                        value={form.cod_max_amount}
                        onChange={(e) => setForm({ ...form, cod_max_amount: Number(e.target.value) })}
                      />
                    </div>
                  </div>
                </>
              )}
            </section>
          </div>
        )}

        {/* Tombol Simpan Global */}
        <div className="flex justify-end">
          <button type="submit" disabled={saving} className="btn-primary px-6! py-3!">
            {saving ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
            Simpan Perubahan
          </button>
        </div>
      </form>
    </div>
  );
}