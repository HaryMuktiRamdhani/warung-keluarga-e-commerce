'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Banknote,
  Check,
  Clock,
  Copy,
  ExternalLink,
  Fuel,
  LocateFixed,
  Loader2,
  MapPin,
  MessageCircle,
  Navigation,
  ParkingCircle,
  Phone,
  ShoppingBag,
  Sparkles,
  Store,
  Truck,
} from 'lucide-react';
import { MapSection } from '@/components/ui/MapSection';
import { apiFetch } from '@/lib/api';
import { formatRupiah } from '@/lib/format';
import { site, waLink } from '@/lib/site';

interface PublicStoreSettings {
  store_lat?: number;
  store_lng?: number;
  max_delivery_km?: number;
  base_shipping_fee?: number;
  fee_per_km?: number;
  free_shipping_min_subtotal?: number;
  cod_max_km?: number;
  cod_max_amount?: number;
}

interface ShippingEstimateResponse {
  distance_km: number;
  shipping_fee: number;
  allowed: boolean;
  reason: string | null;
  cod_allowed: boolean;
  cod_max_km: number;
  cod_max_amount: number;
}

const HARI_ID = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

export function LocationView() {
  const [settings, setSettings] = useState<PublicStoreSettings | null>(null);
  const [copied, setCopied] = useState(false);

  // State Kalkulator Cek Jangkauan & Ongkir via GPS
  const [checkingGps, setCheckingGps] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [estimate, setEstimate] = useState<ShippingEstimateResponse | null>(null);

  useEffect(() => {
    apiFetch<PublicStoreSettings>('/api/store-settings')
      .then((data) => setSettings(data))
      .catch(() => setSettings(null));
  }, []);

  const todayName = useMemo(() => HARI_ID[new Date().getDay()], []);

  const googleMapsUrl = useMemo(() => {
    if (settings?.store_lat != null && settings?.store_lng != null) {
      return `https://www.google.com/maps/dir/?api=1&destination=${settings.store_lat},${settings.store_lng}`;
    }
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${site.namaWarung} ${site.alamat}`)}`;
  }, [settings]);

  async function handleCopyAddress() {
    try {
      await navigator.clipboard.writeText(`${site.namaWarung} - ${site.alamat} (Patokan: ${site.patokan})`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Abaikan jika browser memblokir clipboard
    }
  }

  function handleCheckMyLocation() {
    setGpsError(null);
    if (!navigator.geolocation) {
      setGpsError('Browser Anda tidak mendukung fitur deteksi lokasi GPS.');
      return;
    }

    setCheckingGps(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const result = await apiFetch<ShippingEstimateResponse>('/api/shipping/estimate', {
            method: 'POST',
            body: JSON.stringify({
              delivery_method: 'delivery',
              customer_lat: pos.coords.latitude,
              customer_lng: pos.coords.longitude,
              subtotal: 50000, // Simulasi belanja Rp 50.000
            }),
          });
          setEstimate(result);
        } catch (err) {
          setGpsError(err instanceof Error ? err.message : 'Gagal menghitung jarak lokasi.');
        } finally {
          setCheckingGps(false);
        }
      },
      () => {
        setCheckingGps(false);
        setGpsError('Izin akses lokasi ditolak. Aktifkan GPS / izin lokasi browser lalu coba lagi.');
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }

  return (
    <div className="min-h-screen pb-20">
      {/* Hero Header Lokasi */}
      <section className="relative overflow-hidden border-b border-line bg-linear-to-b from-warung-green-dark via-warung-green-dark to-warung-paper pb-14 pt-24 text-white dark:to-transparent sm:pb-18 lg:pt-28">
        <div className="container-page">
          <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
            <div className="max-w-2xl space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-2 rounded-full bg-white/12 px-3.5 py-1 text-xs font-semibold uppercase tracking-wider text-warung-yellow backdrop-blur-xs">
                  <MapPin className="size-3.5" /> Kunjungi & Jangkauan Antar
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 px-3 py-1 text-xs font-semibold text-emerald-300">
                  <span className="size-2 animate-pulse rounded-full bg-emerald-400" /> Melayani Belanja Langsung & Antar
                </span>
              </div>

              <h1 className="font-display text-3xl font-bold tracking-tight sm:text-5xl">
                Lokasi {site.namaWarung}
              </h1>
              <p className="text-sm leading-relaxed text-white/80 sm:text-base">
                Temukan titik lokasi warung kami di peta, cek jam operasional harian, patokan jalan terdekat, serta
                hitung estimasi jarak & ongkos kirim ke rumah Anda.
              </p>
            </div>

            {/* Tombol Aksi Cepat di Hero */}
            <div className="flex flex-wrap gap-2.5">
              <a
                href={googleMapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-warung-yellow px-5 py-3 text-sm font-bold text-warung-green-dark shadow-md transition hover:brightness-105"
              >
                <Navigation className="size-4" /> Petunjuk Arah Maps
              </a>
              <button
                type="button"
                onClick={handleCopyAddress}
                className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-white/25 bg-white/10 px-4 py-3 text-sm font-semibold text-white backdrop-blur-xs transition hover:bg-white/20"
              >
                {copied ? <Check className="size-4 text-emerald-300" /> : <Copy className="size-4" />}
                {copied ? 'Alamat Tersalin!' : 'Salin Alamat'}
              </button>
            </div>
          </div>
        </div>
      </section>

      <div className="container-page space-y-10 pt-10">
        {/* Grid Utama: Peta Interaktif (Kiri) + Kartu Alamat & Jam Buka (Kanan) */}
        <section className="grid gap-6 lg:grid-cols-12">
          {/* Kolom Kiri: Peta + Strip Info Akses */}
          <div className="space-y-4 lg:col-span-8">
            <div className="overflow-hidden rounded-3xl border border-line bg-surface shadow-soft">
              <MapSection />
            </div>

            {/* 3 Highlight Fasilitas & Akses Lokasi */}
            <div className="grid gap-3.5 sm:grid-cols-3">
              <div className="card flex items-start gap-3 p-4">
                <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-warung-green/10 text-brand">
                  <ParkingCircle className="size-5" />
                </div>
                <div>
                  <h3 className="font-display text-sm font-bold text-warung-ink">Akses Mudah & Parkir</h3>
                  <p className="mt-0.5 text-xs leading-relaxed text-warung-gray">
                    Tersedia area berhenti motor & mobil di depan warung untuk ambil pesanan.
                  </p>
                </div>
              </div>

              <div className="card flex items-start gap-3 p-4">
                <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-600">
                  <Fuel className="size-5" />
                </div>
                <div>
                  <h3 className="font-display text-sm font-bold text-warung-ink">Layanan BBM Eceran</h3>
                  <p className="mt-0.5 text-xs leading-relaxed text-warung-gray">
                    Tersedia Pertalite & Pertamax botolan/literan siap isi langsung di lokasi.
                  </p>
                </div>
              </div>

              <div className="card flex items-start gap-3 p-4">
                <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-sky-500/15 text-sky-600">
                  <Store className="size-5" />
                </div>
                <div>
                  <h3 className="font-display text-sm font-bold text-warung-ink">Ambil di Tempat (Pickup)</h3>
                  <p className="mt-0.5 text-xs leading-relaxed text-warung-gray">
                    Pesan lewat website dulu, tinggal ambil tanpa antre dan gratis ongkir Rp 0.
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Kolom Kanan: Detail Alamat, Patokan & Jam Operasional */}
          <div className="flex flex-col gap-5 lg:col-span-4">
            {/* Kartu Alamat & Patokan */}
            <div className="card space-y-5 p-6">
              <div className="flex items-start gap-3.5">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-warung-green/10 text-brand">
                  <MapPin className="size-5" />
                </div>
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold uppercase tracking-wider text-brand">Alamat Lengkap</p>
                  <p className="text-sm font-medium leading-relaxed text-warung-ink">{site.alamat}</p>
                  <div className="rounded-xl border border-line bg-warung-paper-dim/50 px-3 py-2 text-xs text-warung-gray">
                    <span className="font-semibold text-warung-ink">Patokan:</span> {site.patokan}
                  </div>
                </div>
              </div>

              {site.whatsapp && (
                <div className="flex items-center justify-between rounded-xl border border-line px-3.5 py-2.5 text-xs">
                  <span className="flex items-center gap-2 text-warung-gray">
                    <Phone className="size-3.5 text-brand" /> Telepon / WA
                  </span>
                  <span className="font-mono font-semibold text-warung-ink">{site.whatsapp}</span>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2.5">
                <a
                  href={googleMapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-outline justify-center py-2.5! text-xs"
                >
                  <ExternalLink className="size-3.5" /> Buka Maps
                </a>
                <a
                  href={waLink()}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-primary justify-center py-2.5! text-xs"
                >
                  <MessageCircle className="size-3.5" /> Tanya Rute
                </a>
              </div>
            </div>

            {/* Kartu Jam Operasional */}
            <div className="card space-y-4 p-6">
              <div className="flex items-center gap-3">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-warung-green/10 text-brand">
                  <Clock className="size-5" />
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-brand">Jadwal Buka</p>
                  <h2 className="font-display text-base font-bold text-warung-ink">Jam Operasional</h2>
                </div>
              </div>

              <ul className="space-y-1.5 text-sm">
                {site.jamOperasional.map((j) => {
                  const isToday = j.hari.toLowerCase().includes(todayName.toLowerCase());
                  return (
                    <li
                      key={j.hari}
                      className={`flex items-center justify-between rounded-xl px-3 py-2 ${
                        isToday
                          ? 'border border-warung-green/30 bg-warung-green/10 font-semibold text-warung-ink'
                          : 'text-warung-gray'
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        {j.hari}
                        {isToday && (
                          <span className="rounded-full bg-warung-green px-2 py-0.5 text-[10px] font-bold text-white">
                            Hari Ini
                          </span>
                        )}
                      </span>
                      <span className="font-mono text-xs text-warung-ink sm:text-sm">{j.jam}</span>
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>
        </section>

        {/* Seksi Interaktif: Cek Jangkauan Pengantaran & Estimasi Ongkir */}
        <section className="card overflow-hidden border-warung-green/25 p-6 sm:p-8">
          <div className="grid gap-8 lg:grid-cols-12 lg:items-center">
            <div className="space-y-3 lg:col-span-7">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-warung-green/10 px-3 py-1 text-xs font-semibold text-brand">
                <Sparkles className="size-3.5" /> Cek Jangkauan Otomatis
              </span>
              <h2 className="font-display text-xl font-bold text-warung-ink sm:text-2xl">
                Apakah Rumah Anda Masuk Area Antar Kurir?
              </h2>
              <p className="text-sm leading-relaxed text-warung-gray">
                Klik tombol di samping untuk mendeteksi jarak lokasi Anda saat ini ke {site.namaWarung}, lengkap dengan
                estimasi ongkos kirim dan ketersediaan bayar di tempat (COD).
              </p>

              {/* Ringkasan Aturan Area dari store_settings */}
              <div className="flex flex-wrap gap-3 pt-1 text-xs">
                <span className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-warung-paper-dim/50 px-3 py-2 text-warung-ink">
                  <Truck className="size-4 text-brand" />
                  Radius Maks: <strong>{settings?.max_delivery_km ?? 5} km</strong>
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-warung-paper-dim/50 px-3 py-2 text-warung-ink">
                  <Banknote className="size-4 text-amber-600" />
                  Area COD: <strong>≤ {settings?.cod_max_km ?? 3} km</strong> (Maks.{' '}
                  {formatRupiah(settings?.cod_max_amount ?? 150000)})
                </span>
              </div>
            </div>

            {/* Panel Tombol & Hasil Cek GPS */}
            <div className="space-y-3 rounded-2xl border border-line bg-warung-paper-dim/40 p-5 lg:col-span-5">
              <button
                type="button"
                onClick={handleCheckMyLocation}
                disabled={checkingGps}
                className="btn-primary w-full justify-center py-3! cursor-pointer"
              >
                {checkingGps ? (
                  <>
                    <Loader2 className="size-4 animate-spin" /> Menghitung Jarak Lokasi…
                  </>
                ) : (
                  <>
                    <LocateFixed className="size-4" /> Cek Jarak dari Lokasi Saya
                  </>
                )}
              </button>

              {gpsError && (
                <p className="rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-400">
                  {gpsError}
                </p>
              )}

              {estimate && (
                <div className="space-y-2.5 rounded-xl border border-line bg-surface p-4 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-warung-gray">Estimasi Jarak Tempuh</span>
                    <span className="font-mono text-sm font-bold text-warung-ink">
                      {estimate.distance_km.toFixed(2)} km
                    </span>
                  </div>

                  <div className="flex items-center justify-between">
                    <span className="text-warung-gray">Status Pengantaran</span>
                    {estimate.allowed ? (
                      <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 font-semibold text-emerald-500">
                        Masuk Jangkauan Antar
                      </span>
                    ) : (
                      <span className="rounded-full bg-red-500/15 px-2.5 py-0.5 font-semibold text-red-400">
                        Di Luar Radius Antar
                      </span>
                    )}
                  </div>

                  {estimate.allowed ? (
                    <>
                      <div className="flex items-center justify-between">
                        <span className="text-warung-gray">Estimasi Ongkir</span>
                        <span className="font-mono text-sm font-bold text-brand">
                          {estimate.shipping_fee === 0 ? 'GRATIS' : formatRupiah(estimate.shipping_fee)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-warung-gray">Dukungan COD</span>
                        <span className="font-semibold text-warung-ink">
                          {estimate.cod_allowed ? 'Tersedia (Bayar di Tempat)' : 'Transfer / QRIS'}
                        </span>
                      </div>
                    </>
                  ) : (
                    <p className="text-warung-gray">
                      {estimate.reason || 'Anda tetap dapat memesan dan memilih metode Ambil di Warung (Rp 0).'}
                    </p>
                  )}

                  <div className="pt-1">
                    <Link href="/produk" className="btn-outline w-full justify-center py-2! text-xs">
                      <ShoppingBag className="size-3.5" /> Mulai Belanja Sekarang
                    </Link>
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}