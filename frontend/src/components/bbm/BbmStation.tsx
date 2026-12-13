'use client';

import { useMemo, useState } from 'react';
import { FaClock, FaGasPump, FaMotorcycle, FaShieldAlt, FaShoppingBasket, FaWhatsapp } from 'react-icons/fa';
import { ArrowLeftRight, CheckCircle2, Fuel, Sparkles } from 'lucide-react';
import { Reveal } from '@/components/ui/Reveal';
import { SectionHeading } from '@/components/ui/SectionHeading';
import { Faq } from '@/components/ui/Faq';
import { useCart } from '@/components/providers/CartProvider';
import { useToast } from '@/components/providers/ToastProvider';
import { formatRupiah } from '@/lib/format';
import { waLink } from '@/lib/site';
import bbm from '@/content/bbm.json';
import type { Product } from '@/lib/types';

interface FuelItem {
  id: string;
  nama: string;
  harga: number;
  satuan: string;
  stokStatus: 'tersedia' | 'hampir-habis' | 'habis' | 'belum tersedia';
  stokAngka: number | null;
  warna: string;
  ron: string;
  deskripsi: string;
  product: Product | null;
}

const STOCK_BADGE: Record<string, { label: string; dot: string; badge: string }> = {
  tersedia: {
    label: 'Stok Tersedia',
    dot: 'bg-emerald-500',
    badge: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 ring-1 ring-emerald-500/20',
  },
  'hampir-habis': {
    label: 'Hampir Habis',
    dot: 'bg-amber-500',
    badge: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 ring-1 ring-amber-500/25',
  },
  habis: {
    label: 'Stok Habis',
    dot: 'bg-rose-500',
    badge: 'bg-rose-500/10 text-rose-700 dark:text-rose-300 ring-1 ring-rose-500/20',
  },
  'belum tersedia': {
    label: 'Belum Tersedia',
    dot: 'bg-slate-400',
    badge: 'bg-slate-500/10 text-slate-600 dark:text-slate-300 ring-1 ring-slate-400/20',
  },
};

const SAFETY = [
  'Matikan mesin kendaraan sebelum pengisian BBM berlangsung.',
  'Dilarang merokok atau menyalakan api di sekitar area pengisian.',
  'Gunakan jerigen/wadah standar SNI untuk pembelian dibawa pulang.',
  'Pemesanan online dikirim menggunakan kemasan aman tersegel oleh kurir warung.',
];

const NOMINAL_PRESETS = [10000, 15000, 20000, 30000, 50000];
const LITER_PRESETS = [1, 2, 3, 5];

export function BbmStation({ products }: { products: Product[] }) {
  const { addItem } = useCart();
  const toast = useToast();

  // Sinkronkan produk kategori BBM dari database Admin dengan fallback bbm.json
  const fuels: FuelItem[] = useMemo(() => {
    const dbBbm = products.filter(
      (p) =>
        p.category.toLowerCase().includes('bbm') ||
        p.name.toLowerCase().includes('pertalite') ||
        p.name.toLowerCase().includes('pertamax'),
    );

    if (dbBbm.length > 0) {
      return dbBbm.map((p) => {
        const isPertamax = p.name.toLowerCase().includes('pertamax');
        const status: FuelItem['stokStatus'] =
          p.stock <= 0 ? 'habis' : p.stock <= 5 ? 'hampir-habis' : 'tersedia';
        return {
          id: p.id,
          nama: p.name,
          harga: p.price,
          satuan: p.unit || 'Liter',
          stokStatus: status,
          stokAngka: p.stock,
          warna: isPertamax ? '#1d4ed8' : '#15803d',
          ron: isPertamax ? 'RON 92' : 'RON 90',
          deskripsi:
            p.description ||
            (isPertamax
              ? 'Pembakaran lebih bersih dan responsif untuk mesin modern.'
              : 'Bahan bakar harian hemat dan terjangkau untuk motor & kendaraan niaga.'),
          product: p,
        };
      });
    }

    return bbm.jenis.map((item) => {
      const isPertamax = item.nama.toLowerCase().includes('pertamax');
      return {
        id: item.id,
        nama: item.nama,
        harga: item.harga,
        satuan: item.satuan,
        stokStatus: (item.stok as FuelItem['stokStatus']) || 'tersedia',
        stokAngka: null,
        warna: item.warna || (isPertamax ? '#1d4ed8' : '#15803d'),
        ron: isPertamax ? 'RON 92' : 'RON 90',
        deskripsi: isPertamax
          ? 'Pembakaran lebih bersih dan responsif untuk mesin modern.'
          : 'Bahan bakar harian hemat dan terjangkau untuk motor & kendaraan niaga.',
        product: null,
      };
    });
  }, [products]);

  const [selectedId, setSelectedId] = useState<string>(fuels[0]?.id ?? '');
  const [mode, setMode] = useState<'rupiah' | 'liter'>('rupiah');
  const [nominal, setNominal] = useState<number>(20000);
  const [literInput, setLiterInput] = useState<number>(2);
  const [metodeAmbil, setMetodeAmbil] = useState<'pickup' | 'delivery'>('pickup');
  const [adding, setAdding] = useState(false);

  const selectedFuel = fuels.find((f) => f.id === selectedId) ?? fuels[0];

  const { totalRupiah, totalLiter, roundedLiterQty, estimasiKm } = useMemo(() => {
    if (!selectedFuel || selectedFuel.harga <= 0) {
      return { totalRupiah: 0, totalLiter: 0, roundedLiterQty: 1, estimasiKm: 0 };
    }
    if (mode === 'rupiah') {
      const safeNominal = Math.max(0, nominal);
      const liters = safeNominal / selectedFuel.harga;
      return {
        totalRupiah: safeNominal,
        totalLiter: liters,
        roundedLiterQty: Math.max(1, Math.round(liters)),
        estimasiKm: Math.round(liters * 45),
      };
    }
    const safeLiter = Math.max(0.5, literInput);
    return {
      totalRupiah: Math.round(safeLiter * selectedFuel.harga),
      totalLiter: safeLiter,
      roundedLiterQty: Math.max(1, Math.round(safeLiter)),
      estimasiKm: Math.round(safeLiter * 45),
    };
  }, [selectedFuel, mode, nominal, literInput]);

  const isOutOfStock =
    !selectedFuel || selectedFuel.stokStatus === 'habis' || selectedFuel.stokStatus === 'belum tersedia';

  async function handleAddToCart() {
    if (!selectedFuel?.product || isOutOfStock) return;
    setAdding(true);
    try {
      await addItem(selectedFuel.product, roundedLiterQty);
      toast.success(
        `${selectedFuel.nama} (${roundedLiterQty} ${selectedFuel.satuan}) ditambahkan ke keranjang`,
      );
    } catch {
      toast.error('Gagal menambahkan BBM ke keranjang');
    } finally {
      setAdding(false);
    }
  }

  const whatsappMessage = selectedFuel
    ? `Halo Warung Mamah Zihan, saya ingin pesan BBM Eceran:\n` +
      `• Jenis: *${selectedFuel.nama}* (${selectedFuel.ron})\n` +
      `• Takaran: *${totalLiter.toFixed(2)} ${selectedFuel.satuan}*\n` +
      `• Total: *${formatRupiah(totalRupiah)}*\n` +
      `• Layanan: *${metodeAmbil === 'pickup' ? 'Isi / Ambil di Warung' : 'Antar ke Alamat (Delivery)'}*\n\n` +
      `Apakah stok tersedia sekarang?`
    : '';

  return (
    <>
      {/* Hero Banner */}
      <section className="relative overflow-hidden bg-warung-green-dark py-16 text-center dark:bg-emerald-950">
        <div className="pointer-events-none absolute left-1/2 top-1/2 size-80 -translate-x-1/2 -translate-y-1/2 rounded-full bg-warung-yellow/10 blur-3xl" />
        <div className="container-page relative">
          <Reveal className="mx-auto flex max-w-2xl flex-col items-center gap-4">
            <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-1.5 text-xs font-medium text-white">
              <span className="size-2 animate-pulse rounded-full bg-warung-yellow" />
              Mini Fuel Station • Takaran Pas & Terjaga
            </span>
            <h1 className="font-display text-3xl font-semibold text-white sm:text-4xl lg:text-5xl">
              Layanan BBM Eceran
            </h1>
            <p className="text-sm text-white/80 sm:text-base">
              Cek ketersediaan stok secara langsung, hitung takaran Rupiah ke Liter secara otomatis, lalu pesan
              lewat keranjang atau WhatsApp.
            </p>
          </Reveal>
        </div>
      </section>

      {/* Main Interactive Dispenser & Struk Digital */}
      <section className="container-page py-14">
        <div className="grid gap-8 lg:grid-cols-12">
          {/* Kolom Kiri: Pilih Jenis BBM & Kalkulator */}
          <div className="flex flex-col gap-6 lg:col-span-7">
            <div>
              <span className="eyebrow">Langkah 1</span>
              <h2 className="mt-2 font-display text-xl font-semibold text-warung-ink">Pilih Jenis Bahan Bakar</h2>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              {fuels.map((item) => {
                const active = selectedFuel?.id === item.id;
                const stock = STOCK_BADGE[item.stokStatus] ?? STOCK_BADGE['tersedia'];
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSelectedId(item.id)}
                    className={`group relative flex flex-col justify-between rounded-2xl border p-5 text-left transition-all ${
                      active
                        ? 'border-warung-green bg-warung-green/5 shadow-soft ring-2 ring-warung-green/30 dark:border-emerald-400 dark:bg-emerald-950/50 dark:ring-emerald-400/30'
                        : 'border-line bg-surface hover:border-warung-green/40'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-bold text-white"
                          style={{ backgroundColor: item.warna }}
                        >
                          <FaGasPump className="size-3" /> {item.ron}
                        </span>
                        <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${stock.badge}`}>
                          <span className={`size-1.5 rounded-full ${stock.dot}`} />
                          {stock.label}
                        </span>
                      </div>

                      <h3 className="mt-3 font-display text-lg font-semibold text-warung-ink">{item.nama}</h3>
                      <p className="mt-1 line-clamp-2 text-xs text-warung-gray">{item.deskripsi}</p>
                    </div>

                    <div className="mt-4 flex items-baseline justify-between border-t border-line pt-3">
                      <div>
                        <span className="font-mono text-2xl font-bold text-brand">{formatRupiah(item.harga)}</span>
                        <span className="ml-1 text-xs text-warung-gray">/{item.satuan}</span>
                      </div>
                      {item.stokAngka !== null && item.stokAngka > 0 && (
                        <span className="font-mono text-xs text-warung-gray">Sisa {item.stokAngka}L</span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Kalkulator Takaran */}
            <div className="card p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <span className="eyebrow">Langkah 2</span>
                  <h2 className="mt-1.5 font-display text-lg font-semibold text-warung-ink">
                    Atur Nominal atau Jumlah Liter
                  </h2>
                </div>

                {/* Toggle Mode Rupiah <-> Liter */}
                <div className="inline-flex rounded-xl bg-warung-paper-dim p-1 ring-1 ring-line">
                  <button
                    type="button"
                    onClick={() => setMode('rupiah')}
                    className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                      mode === 'rupiah'
                        ? 'bg-warung-green text-white shadow-xs'
                        : 'text-warung-gray hover:text-warung-ink'
                    }`}
                  >
                    Nominal (Rp)
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode('liter')}
                    className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                      mode === 'liter'
                        ? 'bg-warung-green text-white shadow-xs'
                        : 'text-warung-gray hover:text-warung-ink'
                    }`}
                  >
                    Takaran (Liter)
                  </button>
                </div>
              </div>

              {mode === 'rupiah' ? (
                <div className="mt-5">
                  <div className="flex flex-wrap gap-2">
                    {NOMINAL_PRESETS.map((val) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => setNominal(val)}
                        className={`rounded-xl px-3.5 py-2 font-mono text-xs font-semibold transition ${
                          nominal === val
                            ? 'bg-warung-yellow text-warung-green-dark shadow-xs'
                            : 'bg-warung-paper-dim text-warung-ink hover:bg-warung-green/10'
                        }`}
                      >
                        {formatRupiah(val)}
                      </button>
                    ))}
                  </div>
                  <div className="mt-4">
                    <label htmlFor="bbm-nominal" className="label">
                      Atau ketik nominal pembelian (Rp)
                    </label>
                    <input
                      id="bbm-nominal"
                      type="number"
                      min={2000}
                      step={1000}
                      value={nominal || ''}
                      onChange={(e) => setNominal(Number(e.target.value))}
                      className="input font-mono text-base font-semibold"
                      placeholder="Contoh: 25000"
                    />
                  </div>
                </div>
              ) : (
                <div className="mt-5">
                  <div className="flex flex-wrap gap-2">
                    {LITER_PRESETS.map((ltr) => (
                      <button
                        key={ltr}
                        type="button"
                        onClick={() => setLiterInput(ltr)}
                        className={`rounded-xl px-4 py-2 font-mono text-xs font-semibold transition ${
                          literInput === ltr
                            ? 'bg-warung-yellow text-warung-green-dark shadow-xs'
                            : 'bg-warung-paper-dim text-warung-ink hover:bg-warung-green/10'
                        }`}
                      >
                        {ltr} Liter
                      </button>
                    ))}
                  </div>
                  <div className="mt-4">
                    <label htmlFor="bbm-liter" className="label">
                      Atau ketik jumlah liter
                    </label>
                    <input
                      id="bbm-liter"
                      type="number"
                      min={0.5}
                      max={20}
                      step={0.5}
                      value={literInput || ''}
                      onChange={(e) => setLiterInput(Number(e.target.value))}
                      className="input font-mono text-base font-semibold"
                      placeholder="Contoh: 2.5"
                    />
                  </div>
                </div>
              )}

              {/* Pilihan Metode Pengambilan */}
              <div className="mt-5 border-t border-line pt-4">
                <span className="label">Metode Pelayanan</span>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setMetodeAmbil('pickup')}
                    className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold transition ${
                      metodeAmbil === 'pickup'
                        ? 'border-warung-green bg-warung-green/10 text-brand'
                        : 'border-line text-warung-gray hover:text-warung-ink'
                    }`}
                  >
                    <Fuel className="size-4" /> Isi di Warung (Pickup)
                  </button>
                  <button
                    type="button"
                    onClick={() => setMetodeAmbil('delivery')}
                    className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold transition ${
                      metodeAmbil === 'delivery'
                        ? 'border-warung-green bg-warung-green/10 text-brand'
                        : 'border-line text-warung-gray hover:text-warung-ink'
                    }`}
                  >
                    <FaMotorcycle className="size-4" /> Antar ke Rumah
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Kolom Kanan: Struk Digital Dispenser & Tombol Aksi */}
          <div className="lg:col-span-5">
            <div className="sticky top-24 overflow-hidden rounded-3xl border border-line bg-surface shadow-soft-lg">
              {/* Header Struk */}
              <div className="bg-warung-green-dark px-6 py-5 text-white dark:bg-emerald-950">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-2 font-mono text-xs uppercase tracking-wider text-warung-yellow">
                    <Sparkles className="size-3.5" /> Ringkasan Pengisian
                  </span>
                  <ArrowLeftRight className="size-4 text-white/60" />
                </div>
                <p className="mt-1 font-display text-lg font-semibold">
                  {selectedFuel?.nama ?? 'Pilih Jenis BBM'}
                </p>
              </div>

              {/* Layar Digital Dispenser */}
              <div className="space-y-4 p-6">
                <div className="rounded-2xl bg-warung-paper-dim p-4 ring-1 ring-line">
                  <div className="flex items-baseline justify-between">
                    <span className="text-xs font-medium uppercase tracking-wide text-warung-gray">Total Bayar</span>
                    <span className="font-mono text-2xl font-bold text-brand sm:text-3xl">
                      {formatRupiah(totalRupiah)}
                    </span>
                  </div>
                  <div className="mt-3 flex items-baseline justify-between border-t border-line pt-3">
                    <span className="text-xs font-medium uppercase tracking-wide text-warung-gray">
                      Volume Didapat
                    </span>
                    <span className="font-mono text-xl font-bold text-warung-ink">
                      {totalLiter.toFixed(2)} <span className="text-sm font-normal text-warung-gray">Liter</span>
                    </span>
                  </div>
                </div>

                {/* Detail & Estimasi Jarak */}
                <ul className="space-y-2.5 text-xs text-warung-gray">
                  <li className="flex justify-between">
                    <span>Harga per Liter</span>
                    <span className="font-mono font-medium text-warung-ink">
                      {selectedFuel ? formatRupiah(selectedFuel.harga) : '-'}
                    </span>
                  </li>
                  <li className="flex justify-between">
                    <span>Layanan</span>
                    <span className="font-medium text-warung-ink">
                      {metodeAmbil === 'pickup' ? 'Isi di Tempat (Warung)' : 'Antar Kurir (Kemasan Jerigen)'}
                    </span>
                  </li>
                  <li className="flex justify-between">
                    <span>Estimasi Jarak Tempuh Motor</span>
                    <span className="inline-flex items-center gap-1 font-mono font-medium text-brand">
                      <CheckCircle2 className="size-3.5" /> ± {estimasiKm} km
                    </span>
                  </li>
                </ul>

                {/* Tombol Aksi */}
                <div className="space-y-2.5 pt-2">
                  {selectedFuel?.product && (
                    <button
                      type="button"
                      disabled={isOutOfStock || adding || totalRupiah <= 0}
                      onClick={handleAddToCart}
                      className="btn-primary w-full py-3!"
                    >
                      <FaShoppingBasket className="size-4" />
                      {isOutOfStock
                        ? 'Stok BBM Sedang Habis'
                        : adding
                          ? 'Menambahkan...'
                          : `Tambah ke Keranjang (${roundedLiterQty} ${selectedFuel.satuan})`}
                    </button>
                  )}

                  <a
                    href={isOutOfStock ? undefined : waLink(whatsappMessage)}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-disabled={isOutOfStock}
                    className={`btn w-full py-3! ${
                      isOutOfStock
                        ? 'pointer-events-none bg-gray-300 text-gray-500 dark:bg-white/10 dark:text-gray-400'
                        : 'bg-warung-yellow text-warung-green-dark hover:brightness-95'
                    }`}
                  >
                    <FaWhatsapp className="size-4" />
                    {isOutOfStock ? 'Stok Belum Tersedia' : 'Pesan Cepat via WhatsApp'}
                  </a>
                </div>

                {selectedFuel?.product && mode === 'rupiah' && (
                  <p className="text-center text-xs leading-relaxed text-warung-gray">
                    *Pembelian lewat keranjang dibulatkan ke kelipatan 1 {selectedFuel.satuan}. Untuk nominal eceran
                    bebas, gunakan tombol WhatsApp atau isi langsung di warung.
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Jam Pelayanan & Keselamatan */}
      <section className="bg-warung-paper-dim py-16">
        <div className="container-page grid gap-8 lg:grid-cols-2">
          <Reveal type="left" className="card flex flex-col gap-4 p-8">
            <span className="flex size-11 items-center justify-center rounded-xl bg-warung-green/10 text-lg text-brand">
              <FaClock />
            </span>
            <h2 className="font-display text-lg font-semibold text-warung-ink">Jam Pelayanan BBM</h2>
            <ul className="flex flex-col gap-2.5 text-sm text-warung-gray">
              {bbm.jamPelayanan.map((j) => (
                <li key={j.hari} className="flex justify-between border-b border-line pb-2 last:border-none last:pb-0">
                  <span>{j.hari}</span>
                  <span className="font-mono font-medium text-warung-ink">{j.jam}</span>
                </li>
              ))}
            </ul>
          </Reveal>

          <Reveal type="right" className="card flex flex-col gap-4 p-8">
            <span className="flex size-11 items-center justify-center rounded-xl bg-warung-green/10 text-lg text-brand">
              <FaShieldAlt />
            </span>
            <h2 className="font-display text-lg font-semibold text-warung-ink">Standar Keselamatan Pengisian</h2>
            <ul className="space-y-2 text-sm leading-relaxed text-warung-gray">
              {SAFETY.map((s) => (
                <li key={s} className="flex items-start gap-2">
                  <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-warung-green" />
                  <span>{s}</span>
                </li>
              ))}
            </ul>
          </Reveal>
        </div>
      </section>

      {/* FAQ */}
      <section className="mx-auto max-w-4xl px-4 py-16 sm:px-6 lg:px-8">
        <SectionHeading eyebrow="Sering Ditanyakan" title="FAQ BBM Eceran" />
        <div className="mt-10">
          <Faq items={bbm.faq} />
        </div>
      </section>
    </>
  );
}