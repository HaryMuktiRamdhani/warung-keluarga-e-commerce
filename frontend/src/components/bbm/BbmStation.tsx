'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { FaClock, FaGasPump, FaShieldAlt, FaShoppingBasket, FaWhatsapp } from 'react-icons/fa';
import {
  ArrowRight,
  Bike,
  Car,
  CheckCircle2,
  Droplets,
  Flame,
  Gauge,
  MapPin,
  Minus,
  Plus,
  Route,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { Reveal } from '@/components/ui/Reveal';
import { SectionHeading } from '@/components/ui/SectionHeading';
import { Faq } from '@/components/ui/Faq';
import { useCart } from '@/components/providers/CartProvider';
import { flyToCart } from '@/lib/flyToCart';
import { formatRupiah } from '@/lib/format';
import { preloadProductCutout } from '@/lib/productCutout';
import { waLink } from '@/lib/site';
import bbm from '@/content/bbm.json';
import type { Product } from '@/lib/types';

interface FuelTheme {
  accentHex: string;
  badgeBg: string;
  cardBorder: string;
  cardBg: string;
  glowBg: string;
  nozzleBg: string;
  barFill: string;
  textAccent: string;
  labelSeries: string;
}

interface FuelItem {
  id: string;
  nama: string;
  harga: number;
  satuan: string;
  stokStatus: 'tersedia' | 'hampir-habis' | 'habis' | 'belum tersedia';
  stokAngka: number | null;
  ron: string;
  deskripsi: string;
  theme: FuelTheme;
  product: Product | null;
}

interface VehicleProfile {
  id: 'motor-matic' | 'motor-sport' | 'mobil-lcgc' | 'mobil-mpv';
  label: string;
  sublabel: string;
  kmPerLiter: number;
  icon: 'bike' | 'car';
}

const VEHICLES: VehicleProfile[] = [
  {
    id: 'motor-matic',
    label: 'Motor Matic / Bebek',
    sublabel: '± 45 km / Liter',
    kmPerLiter: 45,
    icon: 'bike',
  },
  {
    id: 'motor-sport',
    label: 'Motor Sport / 150cc+',
    sublabel: '± 35 km / Liter',
    kmPerLiter: 35,
    icon: 'bike',
  },
  {
    id: 'mobil-lcgc',
    label: 'Mobil LCGC / City Car',
    sublabel: '± 18 km / Liter',
    kmPerLiter: 18,
    icon: 'car',
  },
  {
    id: 'mobil-mpv',
    label: 'Mobil Keluarga / MPV',
    sublabel: '± 13 km / Liter',
    kmPerLiter: 13,
    icon: 'car',
  },
];

function getFuelTheme(name: string): FuelTheme {
  const lower = name.toLowerCase();
  if (lower.includes('pertamax turbo') || lower.includes('turbo') || lower.includes('merah')) {
    return {
      accentHex: '#dc2626',
      badgeBg: 'bg-red-600 text-white',
      cardBorder: 'border-red-500 ring-2 ring-red-500/30',
      cardBg: 'bg-red-500/8 dark:bg-red-950/35',
      glowBg: 'from-red-600/20 via-red-500/5 to-transparent',
      nozzleBg: 'bg-gradient-to-br from-red-500 to-red-700 text-white shadow-red-600/30',
      barFill: 'bg-gradient-to-r from-red-500 to-rose-400',
      textAccent: 'text-red-600 dark:text-red-400',
      labelSeries: 'PERFORMA TINGGI',
    };
  }
  if (lower.includes('pertamax')) {
    return {
      accentHex: '#1d4ed8',
      badgeBg: 'bg-blue-600 text-white',
      cardBorder: 'border-blue-500 ring-2 ring-blue-500/30',
      cardBg: 'bg-blue-500/8 dark:bg-blue-950/35',
      glowBg: 'from-blue-600/20 via-blue-500/5 to-transparent',
      nozzleBg: 'bg-gradient-to-br from-blue-500 to-blue-700 text-white shadow-blue-600/30',
      barFill: 'bg-gradient-to-r from-blue-600 to-sky-400',
      textAccent: 'text-blue-600 dark:text-blue-400',
      labelSeries: 'OKTAN TINGGI',
    };
  }
  if (lower.includes('dex') || lower.includes('solar')) {
    return {
      accentHex: '#d97706',
      badgeBg: 'bg-amber-600 text-white',
      cardBorder: 'border-amber-500 ring-2 ring-amber-500/30',
      cardBg: 'bg-amber-500/8 dark:bg-amber-950/35',
      glowBg: 'from-amber-500/20 via-amber-500/5 to-transparent',
      nozzleBg: 'bg-gradient-to-br from-amber-500 to-orange-600 text-white shadow-amber-600/30',
      barFill: 'bg-gradient-to-r from-amber-500 to-yellow-400',
      textAccent: 'text-amber-600 dark:text-amber-400',
      labelSeries: 'DIESEL SERIES',
    };
  }
  // Default: Pertalite (Hijau Publik BBM)
  return {
    accentHex: '#15803d',
    badgeBg: 'bg-emerald-600 text-white',
    cardBorder: 'border-emerald-500 ring-2 ring-emerald-500/30',
    cardBg: 'bg-emerald-500/8 dark:bg-emerald-950/35',
    glowBg: 'from-emerald-600/20 via-emerald-500/5 to-transparent',
    nozzleBg: 'bg-gradient-to-br from-emerald-500 to-green-700 text-white shadow-emerald-600/30',
    barFill: 'bg-gradient-to-r from-emerald-600 to-lime-400',
    textAccent: 'text-emerald-600 dark:text-emerald-400',
    labelSeries: 'HEMAT HARIAN',
  };
}

const STOCK_BADGE: Record<string, { label: string; dot: string; badge: string }> = {
  tersedia: {
    label: 'Ready Stok',
    dot: 'bg-emerald-500',
    badge: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 ring-1 ring-emerald-500/25',
  },
  'hampir-habis': {
    label: 'Stok Menipis',
    dot: 'bg-amber-500',
    badge: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 ring-1 ring-amber-500/25',
  },
  habis: {
    label: 'Habis',
    dot: 'bg-rose-500',
    badge: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 ring-1 ring-rose-500/25',
  },
  'belum tersedia': {
    label: 'Belum Tersedia',
    dot: 'bg-slate-400',
    badge: 'bg-slate-500/15 text-slate-600 dark:text-slate-300 ring-1 ring-slate-400/25',
  },
};

const SAFETY = [
  'Matikan mesin kendaraan sebelum pengisian BBM berlangsung.',
  'Dilarang merokok atau menyalakan api di sekitar area pengisian.',
  'Pengantaran ke rumah dikemas dalam jerigen/botol takar aman tersegel.',
  'Pilihan Ambil di Warung (Pickup) atau Antar ke Rumah (Delivery) dipilih saat Checkout.',
];

const LITER_PRESETS = [1, 2, 3, 5, 10];

// Titik koordinat di sepanjang jalur berkelok SVG (viewBox 0 0 800 220) untuk penempatan ikon kendaraan & milestone
const ROUTE_WAYPOINTS = [
  { t: 0, x: 55, y: 168 },
  { t: 0.125, x: 145, y: 82 },
  { t: 0.25, x: 245, y: 125 },
  { t: 0.375, x: 345, y: 162 },
  { t: 0.5, x: 435, y: 92 },
  { t: 0.625, x: 525, y: 58 },
  { t: 0.75, x: 615, y: 138 },
  { t: 0.875, x: 690, y: 160 },
  { t: 1, x: 748, y: 86 },
];

function getPointAtProgress(progress: number) {
  const clamped = Math.max(0, Math.min(1, progress));
  const scaled = clamped * (ROUTE_WAYPOINTS.length - 1);
  const idx = Math.floor(scaled);
  const nextIdx = Math.min(ROUTE_WAYPOINTS.length - 1, idx + 1);
  const frac = scaled - idx;
  const p1 = ROUTE_WAYPOINTS[idx];
  const p2 = ROUTE_WAYPOINTS[nextIdx];
  return {
    x: p1.x + (p2.x - p1.x) * frac,
    y: p1.y + (p2.y - p1.y) * frac,
  };
}

export function BbmStation({ products }: { products: Product[] }) {
  const { items, addItem } = useCart();
  const router = useRouter();

  const fuels: FuelItem[] = useMemo(() => {
    const dbBbm = products.filter(
      (p) =>
        p.category.toLowerCase().includes('bbm') ||
        p.name.toLowerCase().includes('pertalite') ||
        p.name.toLowerCase().includes('pertamax') ||
        p.name.toLowerCase().includes('solar') ||
        p.name.toLowerCase().includes('dex'),
    );

    if (dbBbm.length > 0) {
      return dbBbm.map((p) => {
        const lower = p.name.toLowerCase();
        const isPertamaxTurbo = lower.includes('turbo');
        const isPertamax = lower.includes('pertamax');
        const isDex = lower.includes('dex') || lower.includes('solar');
        const status: FuelItem['stokStatus'] =
          p.stock <= 0 ? 'habis' : p.stock <= 5 ? 'hampir-habis' : 'tersedia';

        return {
          id: p.id,
          nama: p.name,
          harga: p.price,
          satuan: p.unit || 'Liter',
          stokStatus: status,
          stokAngka: p.stock,
          ron: isPertamaxTurbo ? 'RON 98' : isPertamax ? 'RON 92' : isDex ? 'CN 51' : 'RON 90',
          deskripsi:
            p.description ||
            (isPertamax
              ? 'Pembakaran lebih bersih dan responsif untuk mesin modern.'
              : 'Bahan bakar harian hemat untuk motor dan kendaraan operasional.'),
          theme: getFuelTheme(p.name),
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
        ron: isPertamax ? 'RON 92' : 'RON 90',
        deskripsi: isPertamax
          ? 'Pembakaran lebih bersih dan responsif untuk mesin modern.'
          : 'Bahan bakar harian hemat untuk motor dan kendaraan operasional.',
        theme: getFuelTheme(item.nama),
        product: null,
      };
    });
  }, [products]);

  const [selectedId, setSelectedId] = useState<string>(fuels[0]?.id ?? '');
  const [liter, setLiter] = useState<number>(2);
  const [vehicleId, setVehicleId] = useState<VehicleProfile['id']>('motor-matic');
  const [adding, setAdding] = useState(false);

  const selectedFuel = fuels.find((f) => f.id === selectedId) ?? fuels[0];
  const selectedVehicle = VEHICLES.find((v) => v.id === vehicleId) ?? VEHICLES[0];

  useEffect(() => {
    if (selectedFuel?.product?.image_url) {
      preloadProductCutout(selectedFuel.product.image_url);
    }
  }, [selectedFuel?.product?.image_url]);

  const safeLiter = Math.max(1, Math.floor(liter || 1));
  const totalBayar = selectedFuel ? selectedFuel.harga * safeLiter : 0;

  // Perhitungan simulasi jarak tempuh & persentase skala peta (maks skala visual 450 km)
  const estimatedDistanceKm = safeLiter * selectedVehicle.kmPerLiter;
  const maxVisualKm = selectedVehicle.icon === 'bike' ? 450 : 200;
  const routeProgress = Math.min(1, estimatedDistanceKm / maxVisualKm);
  const vehicleCoord = getPointAtProgress(routeProgress);

  // Persentase pengisian tangki dispenser visual (maksimal 10L untuk bar meter)
  const dispenserFillPercent = Math.min(100, (safeLiter / 10) * 100);

  const isOutOfStock =
    !selectedFuel || selectedFuel.stokStatus === 'habis' || selectedFuel.stokStatus === 'belum tersedia';
  const melebihiStok =
    selectedFuel?.stokAngka !== null && selectedFuel?.stokAngka !== undefined && safeLiter > selectedFuel.stokAngka;

  async function handleAddToCart(e: React.MouseEvent<HTMLButtonElement>) {
    if (!selectedFuel?.product || isOutOfStock || melebihiStok) return;
    const triggerBtn = e.currentTarget;
    if (selectedFuel.product.image_url) {
      preloadProductCutout(selectedFuel.product.image_url);
    }
    setAdding(true);
    try {
      const ok = await addItem(selectedFuel.product, safeLiter);
      if (ok) {
        flyToCart({
          sourceEl: triggerBtn,
          imageSrc: selectedFuel.product.image_url ?? null,
          duration: 640,
        });
      }
    } finally {
      setAdding(false);
    }
  }

  async function handleDirectCheckout() {
    if (!selectedFuel?.product || isOutOfStock || melebihiStok) return;
    setAdding(true);
    try {
      if (items.length === 0) {
        const ok = await addItem(selectedFuel.product, safeLiter);
        if (!ok) return;
      }
      router.push('/cart');
    } finally {
      setAdding(false);
    }
  }

  const whatsappText = selectedFuel
    ? `Halo Warung Mamah Zihan, saya ingin tanya/pesan *${selectedFuel.nama}* sebanyak *${safeLiter} ${selectedFuel.satuan}* (${formatRupiah(totalBayar)}).`
    : '';

  return (
    <div className="min-h-screen pb-16">
      {/* Hero Banner Stasiun BBM */}
      <section className="relative overflow-hidden border-b border-line bg-linear-to-b from-warung-green-dark via-warung-green-dark to-warung-paper pb-14 pt-24 text-white dark:to-transparent sm:pb-18 lg:pt-28">
        {/* Dekorasi Aksen Warna BBM */}
        <div className="pointer-events-none absolute -right-20 -top-20 size-80 rounded-full bg-red-500/15 blur-3xl" />
        <div className="pointer-events-none absolute -left-20 bottom-0 size-72 rounded-full bg-emerald-400/15 blur-3xl" />

        <div className="container-page relative">
          <div className="grid items-center gap-8 lg:grid-cols-12">
            {/* Kiri: Judul & Badge Warna BBM */}
            <div className="space-y-4 lg:col-span-7">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-2 rounded-full bg-red-600/90 px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-white shadow-sm">
                  <Flame className="size-3.5" /> Pom Mini & BBM Eceran
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/12 px-3 py-1 text-xs font-semibold text-warung-yellow backdrop-blur-xs">
                  <Sparkles className="size-3.5" /> Takaran Pas & Tersegel Aman
                </span>
              </div>

              <h1 className="font-display text-3xl font-bold tracking-tight sm:text-5xl">
                Stasiun BBM Eceran Online
              </h1>
              <p className="max-w-xl text-sm leading-relaxed text-white/80 sm:text-base">
                Pilih jenis bahan bakar sesuai warna dispenser, atur takaran liter, cek simulasi jarak tempuh motor
                atau mobil Anda, lalu pesan untuk diambil di warung atau diantar ke rumah.
              </p>

              {/* Legenda Warna Publik BBM */}
              <div className="flex flex-wrap gap-2.5 pt-1 text-xs font-semibold">
                <span className="inline-flex items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-500/20 px-3.5 py-1.5 text-emerald-200">
                  <span className="size-2.5 rounded-full bg-emerald-400" /> Hijau · Pertalite (RON 90)
                </span>
                <span className="inline-flex items-center gap-2 rounded-full border border-blue-400/30 bg-blue-500/20 px-3.5 py-1.5 text-blue-200">
                  <span className="size-2.5 rounded-full bg-blue-400" /> Biru · Pertamax (RON 92)
                </span>
                <span className="inline-flex items-center gap-2 rounded-full border border-red-400/30 bg-red-500/20 px-3.5 py-1.5 text-red-200">
                  <span className="size-2.5 rounded-full bg-red-400" /> Merah · Performa Tinggi
                </span>
              </div>
            </div>

            {/* Kanan: Ilustrasi Visual Dispenser Pompa BBM Besar */}
            <div className="lg:col-span-5">
              <div className="relative mx-auto max-w-sm overflow-hidden rounded-3xl border border-white/15 bg-black/35 p-6 shadow-2xl backdrop-blur-md">
                {/* Top Header Canopy Merah-Hijau ala SPBU */}
                <div className="mb-4 flex items-center justify-between rounded-2xl bg-linear-to-r from-red-600 via-red-500 to-emerald-600 px-4 py-2.5 text-white shadow-md">
                  <div className="flex items-center gap-2">
                    <FaGasPump className="size-5" />
                    <span className="font-display text-xs font-extrabold uppercase tracking-wider">
                      DISPENSER WARUNG
                    </span>
                  </div>
                  <span className="rounded-full bg-black/25 px-2.5 py-0.5 font-mono text-[11px] font-bold">
                    {selectedFuel?.ron ?? 'RON 90'}
                  </span>
                </div>

                {/* Layar Digital Dispenser */}
                <div className="grid grid-cols-12 items-center gap-4">
                  {/* Ikon Pompa BBM Besar Berwarna Dinamis */}
                  <div
                    className={`col-span-5 flex aspect-square flex-col items-center justify-center rounded-2xl shadow-lg transition-all duration-300 ${
                      selectedFuel?.theme.nozzleBg ?? 'bg-emerald-600 text-white'
                    }`}
                  >
                    <FaGasPump className="size-14 sm:size-16" />
                    <span className="mt-2 text-[10px] font-extrabold uppercase tracking-widest opacity-90">
                      {selectedFuel?.nama.split(' ')[0] ?? 'BBM'}
                    </span>
                  </div>

                  {/* Layar LED Harga & Takaran */}
                  <div className="col-span-7 space-y-2.5 rounded-2xl border border-white/10 bg-slate-950/90 p-4 font-mono">
                    <div>
                      <p className="text-[10px] uppercase tracking-wider text-slate-400">Total Rupiah</p>
                      <p className="text-xl font-extrabold text-amber-400 sm:text-2xl">
                        {formatRupiah(totalBayar)}
                      </p>
                    </div>
                    <div className="grid grid-cols-2 gap-2 border-t border-white/10 pt-2">
                      <div>
                        <p className="text-[10px] uppercase text-slate-400">Takaran</p>
                        <p className="text-base font-bold text-emerald-400">{safeLiter}.00 L</p>
                      </div>
                      <div>
                        <p className="text-[10px] uppercase text-slate-400">Harga / L</p>
                        <p className="text-xs font-semibold text-white">
                          {selectedFuel ? formatRupiah(selectedFuel.harga) : '-'}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Meteran Tangki Visual */}
                <div className="mt-4 space-y-1.5">
                  <div className="flex justify-between text-[11px] text-white/75">
                    <span>Indikator Takaran Pengisian</span>
                    <span className="font-mono font-bold text-warung-yellow">{safeLiter} Liter</span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/15 p-0.5">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        selectedFuel?.theme.barFill ?? 'bg-emerald-500'
                      }`}
                      style={{ width: `${dispenserFillPercent}%` }}
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Bagian Utama: Panel Pemilihan BBM & Checkout */}
      <section className="container-page pt-10">
        <div className="overflow-hidden rounded-3xl border border-line bg-surface shadow-soft-lg">
          <div className="grid lg:grid-cols-12">
            {/* Sisi Kiri (7 kolom): Pilih Nozzle BBM & Takaran Liter */}
            <div className="space-y-8 p-6 sm:p-8 lg:col-span-7">
              {/* Step 1: Pilih Nozzle Warna BBM */}
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="flex size-7 items-center justify-center rounded-full bg-red-600 text-xs font-bold text-white">
                      1
                    </span>
                    <h2 className="font-display text-lg font-bold text-warung-ink">
                      Pilih Jenis & Nozzle Bahan Bakar
                    </h2>
                  </div>
                  <span className="hidden text-xs text-warung-gray sm:inline">Klik kartu untuk mengganti jenis</span>
                </div>

                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  {fuels.map((item) => {
                    const active = selectedFuel?.id === item.id;
                    const stock = STOCK_BADGE[item.stokStatus] ?? STOCK_BADGE['tersedia'];

                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setSelectedId(item.id)}
                        className={`group relative flex cursor-pointer flex-col justify-between overflow-hidden rounded-2xl border p-5 text-left transition-all ${
                          active
                            ? `${item.theme.cardBorder} ${item.theme.cardBg} shadow-md`
                            : 'border-line bg-warung-paper-dim/50 hover:border-warung-green/40'
                        }`}
                      >
                        {/* Latar Gradasi Halus Sesuai Warna BBM */}
                        <div
                          className={`pointer-events-none absolute inset-0 bg-linear-to-br opacity-60 ${item.theme.glowBg}`}
                        />

                        <div className="relative">
                          <div className="flex items-start justify-between gap-3">
                            {/* Ikon Nozzle Besar */}
                            <div
                              className={`flex size-14 shrink-0 items-center justify-center rounded-2xl shadow-md transition-transform group-hover:scale-105 ${item.theme.nozzleBg}`}
                            >
                              <FaGasPump className="size-7" />
                            </div>

                            <div className="flex flex-col items-end gap-1.5">
                              <span
                                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${stock.badge}`}
                              >
                                <span className={`size-1.5 rounded-full ${stock.dot}`} />
                                {stock.label}
                              </span>
                              <span className={`rounded-md px-2 py-0.5 font-mono text-[11px] font-bold ${item.theme.badgeBg}`}>
                                {item.ron}
                              </span>
                            </div>
                          </div>

                          <div className="mt-4">
                            <p className={`text-[10px] font-extrabold uppercase tracking-wider ${item.theme.textAccent}`}>
                              {item.theme.labelSeries}
                            </p>
                            <h3 className="font-display text-lg font-bold text-warung-ink">{item.nama}</h3>
                            <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-warung-gray">
                              {item.deskripsi}
                            </p>
                          </div>
                        </div>

                        <div className="relative mt-4 flex items-baseline justify-between border-t border-line pt-3">
                          <div>
                            <span className={`font-mono text-xl font-extrabold ${item.theme.textAccent}`}>
                              {formatRupiah(item.harga)}
                            </span>
                            <span className="ml-1 text-xs text-warung-gray">/{item.satuan}</span>
                          </div>
                          {item.stokAngka !== null && item.stokAngka > 0 && (
                            <span className="rounded-lg bg-surface px-2 py-1 font-mono text-xs font-semibold text-warung-ink ring-1 ring-line">
                              Sisa: {item.stokAngka}L
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Step 2: Takaran Liter */}
              <div className="border-t border-line pt-6">
                <div className="flex items-center gap-2.5">
                  <span className="flex size-7 items-center justify-center rounded-full bg-emerald-600 text-xs font-bold text-white">
                    2
                  </span>
                  <h2 className="font-display text-lg font-bold text-warung-ink">Tentukan Takaran Liter</h2>
                </div>

                {/* Preset Tombol Cepat */}
                <div className="mt-4 flex flex-wrap gap-2">
                  {LITER_PRESETS.map((val) => {
                    const isSelected = safeLiter === val;
                    return (
                      <button
                        key={val}
                        type="button"
                        onClick={() => setLiter(val)}
                        className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2.5 font-mono text-xs font-bold transition ${
                          isSelected
                            ? 'bg-warung-yellow text-warung-green-dark shadow-sm ring-2 ring-warung-yellow/50'
                            : 'bg-warung-paper-dim text-warung-ink hover:bg-warung-green/10'
                        }`}
                      >
                        <Droplets className="size-3.5" /> {val} Liter
                      </button>
                    );
                  })}
                </div>

                {/* Kontrol Stepper + Input Manual */}
                <div className="mt-4 flex flex-wrap items-center gap-4">
                  <div className="inline-flex items-center rounded-2xl border border-line bg-warung-paper-dim/50 p-1">
                    <button
                      type="button"
                      onClick={() => setLiter((prev) => Math.max(1, (prev || 1) - 1))}
                      aria-label="Kurangi 1 liter"
                      className="flex size-10 cursor-pointer items-center justify-center rounded-xl bg-surface text-warung-ink shadow-2xs transition hover:bg-warung-green/10"
                    >
                      <Minus className="size-4" />
                    </button>
                    <input
                      id="jumlah-liter"
                      type="number"
                      min={1}
                      max={selectedFuel?.stokAngka ?? 50}
                      step={1}
                      value={liter}
                      onChange={(e) => setLiter(Math.max(1, Number(e.target.value)))}
                      className="w-20 bg-transparent text-center font-mono text-lg font-extrabold text-warung-ink outline-none"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setLiter((prev) => Math.min(selectedFuel?.stokAngka ?? 50, (prev || 1) + 1))
                      }
                      aria-label="Tambah 1 liter"
                      className="flex size-10 cursor-pointer items-center justify-center rounded-xl bg-surface text-warung-ink shadow-2xs transition hover:bg-warung-green/10"
                    >
                      <Plus className="size-4" />
                    </button>
                  </div>
                  <span className="text-sm font-semibold text-warung-gray">
                    Liter ({formatRupiah(totalBayar)})
                  </span>
                </div>

                {melebihiStok && (
                  <p className="mt-2 text-xs font-medium text-rose-600 dark:text-rose-400">
                    Jumlah melebihi sisa stok tersedia ({selectedFuel?.stokAngka} Liter).
                  </p>
                )}
              </div>
            </div>

            {/* Sisi Kanan (5 kolom): Struk Digital & Checkout */}
            <div className="flex flex-col justify-between border-t border-line bg-warung-paper-dim p-6 sm:p-8 lg:col-span-5 lg:border-l lg:border-t-0">
              <div>
                <div className="flex items-center gap-2.5">
                  <span className="flex size-7 items-center justify-center rounded-full bg-blue-600 text-xs font-bold text-white">
                    3
                  </span>
                  <h2 className="font-display text-lg font-bold text-warung-ink">Struk Pengisian BBM</h2>
                </div>

                <div className="mt-5 overflow-hidden rounded-2xl border border-line bg-surface shadow-soft">
                  {/* Strip Warna Atas Sesuai BBM Terpilih */}
                  <div
                    className="h-2 w-full transition-colors duration-300"
                    style={{ backgroundColor: selectedFuel?.theme.accentHex ?? '#15803d' }}
                  />
                  <div className="p-5">
                    <div className="flex items-center justify-between border-b border-dashed border-line pb-3">
                      <span className="text-xs text-warung-gray">Jenis Bahan Bakar</span>
                      <span className="font-display text-sm font-bold text-warung-ink">
                        {selectedFuel?.nama ?? '-'} ({selectedFuel?.ron})
                      </span>
                    </div>
                    <div className="flex items-center justify-between border-b border-dashed border-line py-3">
                      <span className="text-xs text-warung-gray">Harga per Liter</span>
                      <span className="font-mono text-sm font-medium text-warung-ink">
                        {selectedFuel ? formatRupiah(selectedFuel.harga) : '-'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between border-b border-dashed border-line py-3">
                      <span className="text-xs text-warung-gray">Volume Takaran</span>
                      <span className="font-mono text-sm font-bold text-warung-ink">
                        {safeLiter} {selectedFuel?.satuan ?? 'Liter'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between border-b border-dashed border-line py-3">
                      <span className="text-xs text-warung-gray">Est. Jarak ({selectedVehicle.label.split('/')[0].trim()})</span>
                      <span className="font-mono text-xs font-bold text-emerald-600 dark:text-emerald-400">
                        ± {estimatedDistanceKm.toLocaleString('id-ID')} km
                      </span>
                    </div>
                    <div className="flex items-baseline justify-between pt-4">
                      <span className="text-sm font-bold text-warung-ink">Total Bayar</span>
                      <span className={`font-mono text-2xl font-extrabold ${selectedFuel?.theme.textAccent ?? 'text-brand'}`}>
                        {formatRupiah(totalBayar)}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="mt-4 flex items-start gap-2.5 rounded-xl bg-warung-green/10 p-3.5 text-xs leading-relaxed text-warung-ink">
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-brand" />
                  <span>
                    Bisa digabung dalam satu keranjang dengan belanja sembako. Opsi{' '}
                    <strong>Ambil di Warung (Pickup)</strong> atau <strong>Antar ke Rumah</strong> dipilih saat
                    Checkout.
                  </span>
                </div>
              </div>

              {/* Tombol Aksi */}
              <div className="mt-6 space-y-3">
                {selectedFuel?.product ? (
                  <>
                    <button
                      type="button"
                      disabled={isOutOfStock || melebihiStok || adding}
                      onClick={handleAddToCart}
                      className="btn-primary w-full cursor-pointer py-3.5!"
                    >
                      <FaShoppingBasket className="size-4" />
                      {isOutOfStock
                        ? 'Stok BBM Habis'
                        : adding
                          ? 'Menambahkan...'
                          : `Tambah ke Keranjang (${safeLiter} ${selectedFuel.satuan})`}
                    </button>

                    {items.length > 0 ? (
                      <Link href="/cart" className="btn-outline w-full cursor-pointer py-3!">
                        Lanjut ke Checkout ({items.reduce((s, i) => s + i.quantity, 0)} item){' '}
                        <ArrowRight className="size-4" />
                      </Link>
                    ) : (
                      <button
                        type="button"
                        disabled={isOutOfStock || melebihiStok || adding}
                        onClick={handleDirectCheckout}
                        className="btn-outline w-full cursor-pointer py-3!"
                      >
                        Pesan & Checkout Sekarang <ArrowRight className="size-4" />
                      </button>
                    )}
                  </>
                ) : (
                  <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-center text-xs text-amber-800 dark:text-amber-300">
                    Produk BBM belum ditambahkan ke katalog Admin. Silakan pesan lewat WhatsApp atau hubungi admin.
                  </div>
                )}

                <a
                  href={waLink(whatsappText)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex cursor-pointer items-center justify-center gap-2 pt-1 text-xs font-medium text-warung-gray transition hover:text-brand"
                >
                  <FaWhatsapp className="size-3.5 text-emerald-600" /> Butuh bantuan cepat? Tanya via WhatsApp
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Simulator Visual Rute Berkelok Jarak Tempuh BBM */}
      <section className="container-page pt-12">
        <div className="card overflow-hidden border-warung-green/25 p-6 sm:p-8">
          <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
            <div className="space-y-1.5">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-warung-green/10 px-3 py-1 text-xs font-semibold text-brand">
                <Route className="size-3.5" /> Simulasi Jarak Tempuh Interaktif
              </span>
              <h2 className="font-display text-xl font-bold text-warung-ink sm:text-2xl">
                Seberapa Jauh {safeLiter} Liter {selectedFuel?.nama ?? 'BBM'} Melaju?
              </h2>
              <p className="text-sm text-warung-gray">
                Pilih jenis kendaraan Anda di bawah ini untuk melihat simulasi perjalanan di jalur berkelok berdasarkan
                takaran <strong>{safeLiter} Liter</strong> yang sedang dipilih.
              </p>
            </div>

            {/* Badge Total Estimasi KM */}
            <div className="flex items-center gap-3 rounded-2xl border border-line bg-warung-paper-dim/60 px-4 py-3">
              <div className="flex size-10 items-center justify-center rounded-xl bg-warung-yellow text-warung-green-dark">
                <Gauge className="size-5" />
              </div>
              <div>
                <p className="text-[11px] font-medium text-warung-gray">Estimasi Jarak Tempuh</p>
                <p className="font-mono text-xl font-extrabold text-warung-ink">
                  ± {estimatedDistanceKm.toLocaleString('id-ID')} km
                </p>
              </div>
            </div>
          </div>

          {/* Pilihan Kendaraan (Motor vs Mobil) */}
          <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {VEHICLES.map((v) => {
              const isSelected = v.id === selectedVehicle.id;
              return (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => setVehicleId(v.id)}
                  className={`flex cursor-pointer items-center gap-3 rounded-2xl border p-3.5 text-left transition ${
                    isSelected
                      ? 'border-warung-green bg-warung-green/10 ring-2 ring-warung-green/25'
                      : 'border-line bg-warung-paper-dim/40 hover:border-warung-green/40'
                  }`}
                >
                  <div
                    className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${
                      isSelected ? 'bg-warung-green text-white' : 'bg-surface text-warung-ink ring-1 ring-line'
                    }`}
                  >
                    {v.icon === 'bike' ? <Bike className="size-5" /> : <Car className="size-5" />}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate font-display text-xs font-bold text-warung-ink sm:text-sm">{v.label}</p>
                    <p className="font-mono text-[11px] text-warung-gray">{v.sublabel}</p>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Kanvas Peta Rute Berkelok (Winding Road SVG) */}
          <div className="relative mt-6 overflow-hidden rounded-3xl border border-line bg-linear-to-b from-slate-900 via-slate-900 to-emerald-950 p-4 text-white shadow-inner sm:p-6">
            {/* Info Header di dalam Kanvas Peta */}
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 font-medium text-white/90">
                <MapPin className="size-3.5 text-red-400" /> Start: Warung Mamah Zihan (0 km)
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-warung-yellow/20 px-3 py-1 font-mono font-bold text-warung-yellow">
                Target: ± {estimatedDistanceKm} km ({safeLiter}L × {selectedVehicle.kmPerLiter} km/L)
              </span>
            </div>

            {/* SVG Rute Berkelok */}
            <div className="relative w-full overflow-x-auto">
              <svg
                viewBox="0 0 800 220"
                className="h-48 w-full min-w-135 sm:h-56"
                role="img"
                aria-label={`Simulasi rute berkelok sejauh ${estimatedDistanceKm} kilometer`}
              >
                <defs>
                  <linearGradient id="fuelRoadProgress" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#10b981" />
                    <stop offset="50%" stopColor="#facc15" />
                    <stop offset="100%" stopColor={selectedFuel?.theme.accentHex ?? '#ef4444'} />
                  </linearGradient>
                </defs>

                {/* Grid Latar Peta */}
                <g stroke="rgba(255,255,255,0.06)" strokeWidth="1">
                  <line x1="0" y1="55" x2="800" y2="55" />
                  <line x1="0" y1="110" x2="800" y2="110" />
                  <line x1="0" y1="165" x2="800" y2="165" />
                  <line x1="200" y1="0" x2="200" y2="220" />
                  <line x1="400" y1="0" x2="400" y2="220" />
                  <line x1="600" y1="0" x2="600" y2="220" />
                </g>

                {/* Aspal Jalan Berkelok (Base Road) */}
                <path
                  d="M 55 168 C 110 60, 190 60, 245 125 C 300 190, 380 180, 435 92 C 490 25, 560 45, 615 138 C 660 195, 715 150, 748 86"
                  fill="none"
                  stroke="#334155"
                  strokeWidth="22"
                  strokeLinecap="round"
                />

                {/* Garis Marka Jalan Putus-Putus */}
                <path
                  d="M 55 168 C 110 60, 190 60, 245 125 C 300 190, 380 180, 435 92 C 490 25, 560 45, 615 138 C 660 195, 715 150, 748 86"
                  fill="none"
                  stroke="rgba(255,255,255,0.28)"
                  strokeWidth="2"
                  strokeDasharray="8 8"
                  strokeLinecap="round"
                />

                {/* Jalur Menyala Sesuai Jarak Tempuh BBM */}
                <path
                  d="M 55 168 C 110 60, 190 60, 245 125 C 300 190, 380 180, 435 92 C 490 25, 560 45, 615 138 C 660 195, 715 150, 748 86"
                  fill="none"
                  stroke="url(#fuelRoadProgress)"
                  strokeWidth="8"
                  strokeLinecap="round"
                  pathLength={100}
                  strokeDasharray={`${Math.max(4, routeProgress * 100)} 100`}
                />

                {/* Titik Start: Pom Warung */}
                <g transform="translate(55, 168)">
                  <circle r="14" fill="#dc2626" stroke="#ffffff" strokeWidth="3" />
                  <text y="30" textAnchor="middle" fill="#cbd5e1" fontSize="11" fontWeight="bold">
                    START (0 km)
                  </text>
                </g>

                {/* Titik Tengah: 50% Skala */}
                <g transform="translate(435, 92)">
                  <circle r="6" fill="#475569" stroke="#94a3b8" strokeWidth="2" />
                  <text y="-14" textAnchor="middle" fill="#94a3b8" fontSize="10">
                    {Math.round(maxVisualKm / 2)} km
                  </text>
                </g>

                {/* Titik Finish Maksimal */}
                <g transform="translate(748, 86)">
                  <circle r="11" fill="#1e293b" stroke="#94a3b8" strokeWidth="2.5" />
                  <text y="-18" textAnchor="middle" fill="#cbd5e1" fontSize="11" fontWeight="bold">
                    {maxVisualKm}+ km
                  </text>
                </g>

                {/* Marker Posisi Kendaraan Aktif di Jalur Berkelok */}
                <g
                  transform={`translate(${vehicleCoord.x}, ${vehicleCoord.y})`}
                  style={{ transition: 'transform 0.45s cubic-bezier(0.22, 1, 0.36, 1)' }}
                >
                  {/* Efek Denyut Radar */}
                  <circle r="24" fill={selectedFuel?.theme.accentHex ?? '#10b981'} opacity="0.28" />
                  <circle
                    r="17"
                    fill="#facc15"
                    stroke="#0f172a"
                    strokeWidth="3"
                  />
                  {/* Label KM di atas Kendaraan */}
                  <g transform="translate(0, -30)">
                    <rect x="-38" y="-12" width="76" height="20" rx="10" fill="#0f172a" stroke="#facc15" strokeWidth="1.5" />
                    <text y="2" textAnchor="middle" fill="#facc15" fontSize="10" fontWeight="bold" fontFamily="monospace">
                      {estimatedDistanceKm} km
                    </text>
                  </g>
                </g>
              </svg>

              {/* Overlay Ikon Motor / Mobil Mengikuti Koordinat Persentase */}
              <div
                className="pointer-events-none absolute top-0 left-0 flex size-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full text-slate-950 transition-all duration-500"
                style={{
                  left: `${(vehicleCoord.x / 800) * 100}%`,
                  top: `${(vehicleCoord.y / 220) * 100}%`,
                }}
              >
                {selectedVehicle.icon === 'bike' ? (
                  <Bike className="size-4 stroke-[2.5]" />
                ) : (
                  <Car className="size-4 stroke-[2.5]" />
                )}
              </div>
            </div>

            <p className="mt-2 text-center text-[11px] text-white/65">
              *Perhitungan jarak bersifat estimasi rata-rata konsumsi bahan bakar dalam kondisi jalan normal & tidak macet.
            </p>
          </div>
        </div>
      </section>

      {/* Jam Pelayanan & Standar Keselamatan */}
      <section className="mt-14 bg-warung-paper-dim py-16">
        <div className="container-page grid gap-8 lg:grid-cols-2">
          <Reveal type="left" className="card flex flex-col gap-4 p-8">
            <div className="flex items-center gap-3">
              <span className="flex size-12 items-center justify-center rounded-2xl bg-emerald-500/15 text-xl text-emerald-600">
                <FaClock />
              </span>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-brand">Jadwal Layanan</p>
                <h2 className="font-display text-lg font-bold text-warung-ink">Jam Pelayanan BBM</h2>
              </div>
            </div>
            <ul className="mt-2 flex flex-col gap-2.5 text-sm text-warung-gray">
              {bbm.jamPelayanan.map((j) => (
                <li key={j.hari} className="flex justify-between border-b border-line pb-2.5 last:border-none last:pb-0">
                  <span>{j.hari}</span>
                  <span className="font-mono font-semibold text-warung-ink">{j.jam}</span>
                </li>
              ))}
            </ul>
          </Reveal>

          <Reveal type="right" className="card flex flex-col gap-4 p-8">
            <div className="flex items-center gap-3">
              <span className="flex size-12 items-center justify-center rounded-2xl bg-red-500/15 text-xl text-red-600">
                <FaShieldAlt />
              </span>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-red-600 dark:text-red-400">
                  Keamanan & Takaran
                </p>
                <h2 className="font-display text-lg font-bold text-warung-ink">Standar Keselamatan Pengisian</h2>
              </div>
            </div>
            <ul className="mt-2 space-y-2.5 text-sm leading-relaxed text-warung-gray">
              {SAFETY.map((s) => (
                <li key={s} className="flex items-start gap-2.5">
                  <ShieldCheck className="mt-0.5 size-4 shrink-0 text-emerald-600" />
                  <span>{s}</span>
                </li>
              ))}
            </ul>
          </Reveal>
        </div>
      </section>

      {/* FAQ */}
      <section className="mx-auto max-w-4xl px-4 pt-16 sm:px-6 lg:px-8">
        <SectionHeading eyebrow="Sering Ditanyakan" title="FAQ BBM Eceran" />
        <div className="mt-10">
          <Faq items={bbm.faq} />
        </div>
      </section>
    </div>
  );
}