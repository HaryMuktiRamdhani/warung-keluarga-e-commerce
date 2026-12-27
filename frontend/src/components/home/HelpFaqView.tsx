'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Banknote,
  ChevronDown,
  Clock,
  Fuel,
  HelpCircle,
  MapPin,
  MessageCircle,
  PackageCheck,
  Search,
  ShoppingBag,
  Truck,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { formatRupiah } from '@/lib/format';
import { site } from '@/lib/site';

interface PublicStoreSettings {
  max_delivery_km?: number;
  base_shipping_fee?: number;
  fee_per_km?: number;
  free_shipping_min_subtotal?: number;
  cod_max_km?: number;
  cod_max_amount?: number;
}

interface FaqItem {
  id: string;
  category: 'Pengantaran & Ongkir' | 'Pembayaran' | 'Produk & BBM' | 'Pesanan & Retur';
  question: string;
  answer: string;
}

const STEPS = [
  {
    step: '01',
    title: 'Pilih Produk & BBM',
    desc: 'Cari sembako, jajanan, kebutuhan harian, atau BBM eceran lalu masukkan ke keranjang.',
    icon: ShoppingBag,
  },
  {
    step: '02',
    title: 'Atur Pengantaran',
    desc: 'Pilih diantar kurir warung ke alamat rumah atau ambil sendiri langsung di warung.',
    icon: Truck,
  },
  {
    step: '03',
    title: 'Pilih Pembayaran',
    desc: 'Bayar di tempat (COD) untuk area sekitar, atau Transfer Bank & QRIS dengan upload bukti.',
    icon: Banknote,
  },
  {
    step: '04',
    title: 'Pesanan Diproses',
    desc: 'Pantau status pesanan di menu "Pesanan Saya" hingga barang sampai di depan pintu.',
    icon: PackageCheck,
  },
];

export function HelpFaqView() {
  const [settings, setSettings] = useState<PublicStoreSettings | null>(null);
  const [query, setQuery] = useState('');
  const [selectedCat, setSelectedCat] = useState<string>('Semua');
  const [openId, setOpenId] = useState<string | null>('faq-1');

  useEffect(() => {
    apiFetch<PublicStoreSettings>('/api/store-settings')
      .then((data) => setSettings(data))
      .catch(() => setSettings(null));
  }, []);

  const faqs: FaqItem[] = useMemo(() => {
    const maxKm = settings?.max_delivery_km ?? 5;
    const codMaxKm = settings?.cod_max_km ?? 3;
    const codMaxAmt = settings?.cod_max_amount ? formatRupiah(settings.cod_max_amount) : 'Rp 150.000';
    const freeMin =
      settings?.free_shipping_min_subtotal && settings.free_shipping_min_subtotal > 0
        ? formatRupiah(settings.free_shipping_min_subtotal)
        : null;

    return [
      {
        id: 'faq-1',
        category: 'Pengantaran & Ongkir',
        question: 'Berapa jarak maksimal pengantaran ke rumah?',
        answer: `Saat ini layanan antar kurir ${site.namaWarung} melayani pengantaran hingga radius ${maxKm} km dari lokasi warung. Saat checkout, Anda bisa menandai titik lokasi di peta agar ongkos kirim terhitung otomatis.`,
      },
      {
        id: 'faq-2',
        category: 'Pengantaran & Ongkir',
        question: 'Bagaimana perhitungan ongkos kirimnya?',
        answer: freeMin
          ? `Ongkos kirim dihitung otomatis berdasarkan jarak tempuh dari warung ke alamat tujuan. Khusus total belanja minimal ${freeMin}, Anda berhak mendapatkan gratis ongkir sesuai ketentuan area layanan.`
          : 'Ongkos kirim dihitung otomatis berdasarkan jarak tempuh dari warung ke alamat tujuan saat Anda memilih metode Antar ke Rumah. Jika memilih Ambil di Warung, biaya ongkir Rp 0.',
      },
      {
        id: 'faq-3',
        category: 'Pembayaran',
        question: 'Apa saja metode pembayaran yang tersedia?',
        answer:
          'Kami menerima pembayaran Tunai di Tempat (COD), Transfer Bank, dan QRIS. Untuk pembayaran non-tunai (Transfer/QRIS), silakan unggah foto bukti pembayaran di halaman detail pesanan agar segera diverifikasi admin.',
      },
      {
        id: 'faq-4',
        category: 'Pembayaran',
        question: 'Apa syarat untuk menggunakan pembayaran COD (Bayar di Tempat)?',
        answer: `Metode COD tersedia untuk alamat pengantaran maksimal ${codMaxKm} km dari warung dengan total transaksi maksimal ${codMaxAmt}. Untuk pesanan di atas batas tersebut atau jarak lebih jauh, silakan gunakan Transfer Bank atau QRIS.`,
      },
      {
        id: 'faq-5',
        category: 'Produk & BBM',
        question: 'Apakah bisa pesan BBM eceran (Pertalite / Pertamax) secara online?',
        answer:
          'Bisa. Buka menu BBM pada navigasi atas untuk melihat ketersediaan liter dan harga terbaru. Demi keamanan pengantaran, pembelian BBM eceran mengikuti batas kapasitas jerigen/botol yang tersedia.',
      },
      {
        id: 'faq-6',
        category: 'Produk & BBM',
        question: 'Apakah harga dan stok di website sama dengan di warung?',
        answer:
          'Ya, stok dan harga produk di website terhubung langsung dengan sistem inventaris warung kami. Jika stok tertulis habis, produk otomatis tidak bisa ditambahkan ke keranjang.',
      },
      {
        id: 'faq-7',
        category: 'Pesanan & Retur',
        question: 'Bagaimana cara melacak status pesanan saya?',
        answer:
          'Login ke akun Anda, klik nama Anda di pojok kanan atas, lalu pilih menu "Pesanan Saya". Di sana terlihat status lengkap mulai dari Menunggu Pembayaran, Diproses, Sedang Diantar, hingga Selesai.',
      },
      {
        id: 'faq-8',
        category: 'Pesanan & Retur',
        question: 'Bagaimana jika barang yang diterima rusak, bocor, atau tidak sesuai?',
        answer:
          'Silakan segera hubungi admin melalui tombol Chat WhatsApp maksimal 1x24 jam setelah pesanan diterima dengan menyertakan foto produk. Kami akan menukar barang baru atau mengembalikan selisih pembayaran.',
      },
    ];
  }, [settings]);

  const categories = ['Semua', 'Pengantaran & Ongkir', 'Pembayaran', 'Produk & BBM', 'Pesanan & Retur'];

  const filteredFaqs = useMemo(() => {
    const q = query.trim().toLowerCase();
    return faqs.filter((item) => {
      const matchCat = selectedCat === 'Semua' || item.category === selectedCat;
      const matchQ =
        !q || item.question.toLowerCase().includes(q) || item.answer.toLowerCase().includes(q);
      return matchCat && matchQ;
    });
  }, [faqs, query, selectedCat]);

  const waDigits = site.whatsapp?.replace(/\D/g, '') || '';
  const waHref = waDigits
    ? `https://wa.me/${waDigits}?text=${encodeURIComponent(`Halo ${site.namaWarung}, saya ingin bertanya seputar cara belanja online.`)}`
    : '/kontak';

  return (
    <div className="min-h-screen pb-20">
      {/* Hero Section */}
      <section className="border-b border-line bg-linear-to-b from-warung-green-dark via-warung-green-dark to-warung-paper pb-14 pt-24 text-white dark:to-transparent sm:pb-18 lg:pt-28">
        <div className="container-page">
          <div className="max-w-2xl space-y-3">
            <span className="inline-flex items-center gap-2 rounded-full bg-white/12 px-3.5 py-1 text-xs font-semibold uppercase tracking-wider text-warung-yellow backdrop-blur-xs">
              <HelpCircle className="size-3.5" /> Pusat Bantuan & Panduan
            </span>
            <h1 className="font-display text-3xl font-bold tracking-tight sm:text-5xl">
              Cara Belanja & Tanya Jawab
            </h1>
            <p className="text-sm leading-relaxed text-white/80 sm:text-base">
              Temukan informasi lengkap seputar cara pemesanan, tarif ongkos kirim, aturan COD, hingga layanan BBM
              eceran di {site.namaWarung}.
            </p>
          </div>

          {/* Search Box */}
          <div className="relative mt-7 max-w-xl">
            <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-warung-gray" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Ketik pertanyaan Anda (misal: COD, ongkir, BBM, retur)…"
              className="w-full rounded-2xl border border-white/15 bg-surface py-3.5 pl-11 pr-4 text-sm text-warung-ink shadow-soft outline-none focus:border-warung-yellow"
            />
          </div>
        </div>
      </section>

      <div className="container-page space-y-12 pt-10">
        {/* 4 Langkah Cara Belanja */}
        <section>
          <div className="mb-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-brand">Alur Pemesanan</p>
            <h2 className="font-display text-xl font-bold text-warung-ink sm:text-2xl">
              4 Langkah Mudah Belanja dari Rumah
            </h2>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((s) => {
              const Icon = s.icon;
              return (
                <div key={s.step} className="card relative overflow-hidden p-5">
                  <span className="absolute right-4 top-3 font-mono text-3xl font-extrabold text-warung-green/10">
                    {s.step}
                  </span>
                  <div className="flex size-10 items-center justify-center rounded-xl bg-warung-green/10 text-brand">
                    <Icon className="size-5" />
                  </div>
                  <h3 className="mt-3.5 font-display text-base font-bold text-warung-ink">{s.title}</h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-warung-gray">{s.desc}</p>
                </div>
              );
            })}
          </div>
        </section>

        {/* Ringkasan Ketentuan Layanan Dinamis */}
        {settings && (
          <section className="grid gap-4 sm:grid-cols-3">
            <div className="card flex items-start gap-3.5 p-5">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-600">
                <Truck className="size-5" />
              </div>
              <div>
                <p className="text-xs text-warung-gray">Radius Pengantaran</p>
                <p className="mt-0.5 font-display text-base font-bold text-warung-ink">
                  Maksimal {settings.max_delivery_km ?? 5} km
                </p>
                <p className="mt-0.5 text-xs text-warung-gray">Atau gratis ambil langsung di warung</p>
              </div>
            </div>

            <div className="card flex items-start gap-3.5 p-5">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-600">
                <Banknote className="size-5" />
              </div>
              <div>
                <p className="text-xs text-warung-gray">Ketentuan COD</p>
                <p className="mt-0.5 font-display text-base font-bold text-warung-ink">
                  Maks. {formatRupiah(settings.cod_max_amount ?? 150000)}
                </p>
                <p className="mt-0.5 text-xs text-warung-gray">
                  Untuk jarak pengantaran ≤ {settings.cod_max_km ?? 3} km
                </p>
              </div>
            </div>

            <div className="card flex items-start gap-3.5 p-5">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-sky-500/15 text-sky-600">
                <Clock className="size-5" />
              </div>
              <div>
                <p className="text-xs text-warung-gray">Layanan Online & BBM</p>
                <p className="mt-0.5 font-display text-base font-bold text-warung-ink">Buka Setiap Hari</p>
                <p className="mt-0.5 text-xs text-warung-gray">Pesanan diproses langsung saat warung buka</p>
              </div>
            </div>
          </section>
        )}

        {/* Daftar Pertanyaan (FAQ Accordion) */}
        <section>
          <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-brand">Tanya Jawab</p>
              <h2 className="font-display text-xl font-bold text-warung-ink sm:text-2xl">
                Pertanyaan yang Sering Diajukan
              </h2>
            </div>

            <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCat(cat)}
                  className={`shrink-0 cursor-pointer rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                    selectedCat === cat
                      ? 'border-warung-green bg-warung-green text-white'
                      : 'border-line bg-surface text-warung-ink hover:border-warung-green/50'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {filteredFaqs.length === 0 ? (
            <div className="card px-6 py-12 text-center text-sm text-warung-gray">
              Tidak ada pertanyaan yang cocok dengan kata kunci &quot;{query}&quot;.
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredFaqs.map((item) => {
                const isOpen = openId === item.id;
                return (
                  <div key={item.id} className="card overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setOpenId(isOpen ? null : item.id)}
                      className="flex w-full cursor-pointer items-center justify-between gap-4 px-5 py-4 text-left transition hover:bg-warung-paper-dim/40"
                    >
                      <div>
                        <span className="text-[11px] font-semibold text-brand">{item.category}</span>
                        <h3 className="mt-0.5 font-display text-sm font-bold text-warung-ink sm:text-base">
                          {item.question}
                        </h3>
                      </div>
                      <ChevronDown
                        className={`size-5 shrink-0 text-warung-gray transition-transform duration-200 ${
                          isOpen ? 'rotate-180 text-brand' : ''
                        }`}
                      />
                    </button>

                    {isOpen && (
                      <div className="border-t border-line bg-warung-paper-dim/30 px-5 py-4 text-sm leading-relaxed text-warung-gray">
                        {item.answer}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Banner Bantuan Lanjutan */}
        <section className="card flex flex-col items-start justify-between gap-4 border-warung-green/30 bg-warung-green/5 p-6 sm:flex-row sm:items-center">
          <div>
            <h3 className="font-display text-lg font-bold text-warung-ink">Masih ada pertanyaan lain?</h3>
            <p className="mt-1 text-sm text-warung-gray">
              Tim {site.namaWarung} siap membantu langsung lewat WhatsApp atau kunjungi lokasi warung kami.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <Link href="/lokasi" className="btn-outline cursor-pointer">
              <MapPin className="size-4" /> Cek Lokasi Warung
            </Link>
            <a
              href={waHref}
              target={waDigits ? '_blank' : undefined}
              rel={waDigits ? 'noopener noreferrer' : undefined}
              className="btn-primary cursor-pointer"
            >
              <MessageCircle className="size-4" /> Chat WhatsApp
            </a>
          </div>
        </section>
      </div>
    </div>
  );
}