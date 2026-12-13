'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { FaClock, FaGasPump, FaShieldAlt, FaShoppingBasket, FaWhatsapp } from 'react-icons/fa';
import { ArrowRight, CheckCircle2, Fuel } from 'lucide-react';
import { Reveal } from '@/components/ui/Reveal';
import { SectionHeading } from '@/components/ui/SectionHeading';
import { Faq } from '@/components/ui/Faq';
import { useCart } from '@/components/providers/CartProvider';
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
    label: 'Tersedia',
    dot: 'bg-emerald-500',
    badge: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 ring-1 ring-emerald-500/20',
  },
  'hampir-habis': {
    label: 'Stok Menipis',
    dot: 'bg-amber-500',
    badge: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 ring-1 ring-amber-500/25',
  },
  habis: {
    label: 'Habis',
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
  'Pengantaran ke rumah dikemas dalam jerigen/botol takar aman tersegel.',
  'Pilihan Ambil di Warung (Pickup) atau Antar ke Rumah (Delivery) dipilih saat Checkout.',
];

const LITER_PRESETS = [1, 2, 3, 5, 10];

export function BbmStation({ products }: { products: Product[] }) {
  const { items, addItem } = useCart();
  const router = useRouter();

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
              : 'Bahan bakar harian hemat untuk motor dan kendaraan operasional.'),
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
          : 'Bahan bakar harian hemat untuk motor dan kendaraan operasional.',
        product: null,
      };
    });
  }, [products]);

  const [selectedId, setSelectedId] = useState<string>(fuels[0]?.id ?? '');
  const [liter, setLiter] = useState<number>(2);
  const [adding, setAdding] = useState(false);

  const selectedFuel = fuels.find((f) => f.id === selectedId) ?? fuels[0];
  const safeLiter = Math.max(1, Math.floor(liter || 1));
  const totalBayar = selectedFuel ? selectedFuel.harga * safeLiter : 0;

  const isOutOfStock =
    !selectedFuel || selectedFuel.stokStatus === 'habis' || selectedFuel.stokStatus === 'belum tersedia';
  const melebihiStok =
    selectedFuel?.stokAngka !== null && selectedFuel?.stokAngka !== undefined && safeLiter > selectedFuel.stokAngka;

  async function handleAddToCart() {
    if (!selectedFuel?.product || isOutOfStock || melebihiStok) return;
    setAdding(true);
    try {
      await addItem(selectedFuel.product, safeLiter);
    } finally {
      setAdding(false);
    }
  }

  async function handleDirectCheckout() {
    if (!selectedFuel?.product || isOutOfStock || melebihiStok) return;
    setAdding(true);
    try {
      // Jika keranjang masih kosong, masukkan BBM yang dipilih dulu lalu langsung ke /checkout
      if (items.length === 0) {
        const ok = await addItem(selectedFuel.product, safeLiter);
        if (!ok) return;
      }
      router.push('/checkout');
    } finally {
      setAdding(false);
    }
  }

  const whatsappText = selectedFuel
    ? `Halo Warung Mamah Zihan, saya ingin tanya/pesan *${selectedFuel.nama}* sebanyak *${safeLiter} ${selectedFuel.satuan}* (${formatRupiah(totalBayar)}).`
    : '';

  return (
    <>
      {/* Hero Banner */}
      <section className="relative overflow-hidden bg-warung-green-dark py-14 text-center dark:bg-emerald-950">
        <div className="container-page relative">
          <Reveal className="mx-auto flex max-w-2xl flex-col items-center gap-3">
            <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-1.5 text-xs font-medium text-white">
              <Fuel className="size-3.5 text-warung-yellow" /> Layanan BBM Eceran
            </span>
            <h1 className="font-display text-3xl font-semibold text-white sm:text-4xl">
              Pesan BBM Eceran Online
            </h1>
            <p className="text-sm text-white/80 sm:text-base">
              Pilih jenis BBM dan jumlah liter, masukkan ke keranjang, lalu pilih ambil di warung atau antar ke rumah
              saat checkout.
            </p>
          </Reveal>
        </div>
      </section>

      {/* Kartu Pemesanan BBM Terpadu */}
      <section className="container-page py-14">
        <div className="overflow-hidden rounded-3xl border border-line bg-surface shadow-soft-lg">
          <div className="grid lg:grid-cols-12">
            {/* Sisi Kiri (7 kolom): Pilih Jenis & Takaran Liter */}
            <div className="space-y-8 p-6 sm:p-8 lg:col-span-7">
              {/* Step 1 */}
              <div>
                <div className="flex items-center gap-2">
                  <span className="flex size-6 items-center justify-center rounded-full bg-warung-green text-xs font-bold text-white">
                    1
                  </span>
                  <h2 className="font-display text-lg font-semibold text-warung-ink">Pilih Jenis Bahan Bakar</h2>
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
                        className={`flex cursor-pointer flex-col justify-between rounded-2xl border p-5 text-left transition ${
                          active
                            ? 'border-warung-green bg-warung-green/5 ring-2 ring-warung-green/30 dark:border-emerald-400 dark:bg-emerald-950/40 dark:ring-emerald-400/30'
                            : 'border-line bg-warung-paper-dim/50 hover:border-warung-green/40'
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
                          <h3 className="mt-3 font-display text-base font-semibold text-warung-ink">{item.nama}</h3>
                          <p className="mt-1 line-clamp-2 text-xs text-warung-gray">{item.deskripsi}</p>
                        </div>

                        <div className="mt-4 flex items-baseline justify-between border-t border-line pt-3">
                          <div>
                            <span className="font-mono text-xl font-bold text-brand">{formatRupiah(item.harga)}</span>
                            <span className="ml-1 text-xs text-warung-gray">/{item.satuan}</span>
                          </div>
                          {item.stokAngka !== null && item.stokAngka > 0 && (
                            <span className="font-mono text-xs text-warung-gray">Stok: {item.stokAngka}L</span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Step 2 */}
              <div className="border-t border-line pt-6">
                <div className="flex items-center gap-2">
                  <span className="flex size-6 items-center justify-center rounded-full bg-warung-green text-xs font-bold text-white">
                    2
                  </span>
                  <h2 className="font-display text-lg font-semibold text-warung-ink">Tentukan Jumlah Liter</h2>
                </div>

                <div className="mt-4 flex flex-wrap gap-2">
                  {LITER_PRESETS.map((val) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setLiter(val)}
                      className={`cursor-pointer rounded-xl px-4 py-2.5 font-mono text-xs font-semibold transition ${
                        safeLiter === val
                          ? 'bg-warung-yellow text-warung-green-dark shadow-xs'
                          : 'bg-warung-paper-dim text-warung-ink hover:bg-warung-green/10'
                      }`}
                    >
                      {val} Liter
                    </button>
                  ))}
                </div>

                <div className="mt-4 max-w-xs">
                  <label htmlFor="jumlah-liter" className="label">
                    Atau masukkan jumlah liter manual
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      id="jumlah-liter"
                      type="number"
                      min={1}
                      max={selectedFuel?.stokAngka ?? 50}
                      step={1}
                      value={liter}
                      onChange={(e) => setLiter(Math.max(1, Number(e.target.value)))}
                      className="input font-mono text-base font-semibold"
                    />
                    <span className="text-sm font-medium text-warung-gray">Liter</span>
                  </div>
                  {melebihiStok && (
                    <p className="mt-1.5 text-xs text-rose-600 dark:text-rose-400">
                      Jumlah melebihi sisa stok tersedia ({selectedFuel?.stokAngka} Liter).
                    </p>
                  )}
                </div>
              </div>
            </div>

            {/* Sisi Kanan (5 kolom): Ringkasan Pesanan & Checkout */}
            <div className="flex flex-col justify-between border-t border-line bg-warung-paper-dim p-6 sm:p-8 lg:col-span-5 lg:border-l lg:border-t-0">
              <div>
                <div className="flex items-center gap-2">
                  <span className="flex size-6 items-center justify-center rounded-full bg-warung-green text-xs font-bold text-white">
                    3
                  </span>
                  <h2 className="font-display text-lg font-semibold text-warung-ink">Ringkasan Pesanan BBM</h2>
                </div>

                <div className="mt-5 rounded-2xl border border-line bg-surface p-5 shadow-soft">
                  <div className="flex items-center justify-between border-b border-line pb-3">
                    <span className="text-xs text-warung-gray">Jenis BBM</span>
                    <span className="font-display text-sm font-semibold text-warung-ink">
                      {selectedFuel?.nama ?? '-'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between border-b border-line py-3">
                    <span className="text-xs text-warung-gray">Harga Satuan</span>
                    <span className="font-mono text-sm font-medium text-warung-ink">
                      {selectedFuel ? `${formatRupiah(selectedFuel.harga)} / ${selectedFuel.satuan}` : '-'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between border-b border-line py-3">
                    <span className="text-xs text-warung-gray">Jumlah Pesanan</span>
                    <span className="font-mono text-sm font-semibold text-warung-ink">
                      {safeLiter} {selectedFuel?.satuan ?? 'Liter'}
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between pt-4">
                    <span className="text-sm font-semibold text-warung-ink">Total Harga</span>
                    <span className="font-mono text-2xl font-bold text-brand">{formatRupiah(totalBayar)}</span>
                  </div>
                </div>

                <div className="mt-4 flex items-start gap-2.5 rounded-xl bg-warung-green/10 p-3.5 text-xs leading-relaxed text-warung-ink">
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-brand" />
                  <span>
                    Bisa digabung dengan belanja sembako. Opsi <strong>Ambil di Warung (Pickup)</strong> atau{' '}
                    <strong>Antar ke Rumah (Delivery + Ongkir)</strong> dipilih pada halaman Checkout.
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
                      <Link href="/checkout" className="btn-outline w-full cursor-pointer py-3!">
                        Lanjut ke Checkout ({items.reduce((s, i) => s + i.quantity, 0)} item) <ArrowRight className="size-4" />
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