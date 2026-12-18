'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { FaMapMarkerAlt, FaStore, FaWhatsapp } from 'react-icons/fa';
import {
  ArrowRight,
  CheckCircle2,
  Fuel,
  MapPin,
  Search,
  ShoppingBag,
  ShoppingBasket,
  Sparkles,
  Tag,
  Truck,
} from 'lucide-react';
import { site, waLink } from '@/lib/site';

const QUICK_ACCESS = [
  {
    href: '/produk',
    label: 'Katalog Produk',
    sub: 'Sembako & harian',
    icon: ShoppingBag,
    accent: 'text-warung-yellow',
  },
  {
    href: '/bbm-eceran',
    label: 'BBM Eceran',
    sub: 'Pertalite & Pertamax',
    icon: Fuel,
    accent: 'text-emerald-300',
  },
  {
    href: '/promo',
    label: 'Promo & Voucher',
    sub: 'Klaim kode diskon',
    icon: Tag,
    accent: 'text-amber-300',
  },
  {
    href: '/lokasi',
    label: 'Lokasi & Ongkir',
    sub: 'Cek jarak rumah',
    icon: MapPin,
    accent: 'text-sky-300',
  },
];

export function Hero() {
  const router = useRouter();
  const [searchText, setSearchText] = useState('');

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    const q = searchText.trim();
    if (!q) {
      router.push('/#produk');
      return;
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('home-product-search', { detail: q }));
    }
    const el = document.getElementById('produk');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    } else {
      router.push('/produk');
    }
  }

  return (
    <section className="relative overflow-hidden border-b border-line bg-warung-green-dark dark:bg-[#0e261b]">
      {/* Latar Belakang Foto & Overlay Gradasi */}
      <div className="absolute inset-0">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="https://images.unsplash.com/photo-1604719312566-8912e9227c6a?w=1600&q=80"
          alt=""
          className="size-full object-cover opacity-35 dark:opacity-25"
          onError={(e) => {
            e.currentTarget.src = '/warung.jpg';
          }}
        />
        <div className="absolute inset-0 bg-linear-to-b from-warung-green-dark/70 via-warung-green-dark/85 to-warung-green-dark dark:from-[#0e261b]/75 dark:via-[#0e261b]/90 dark:to-[#0e261b]" />
      </div>

      {/* Cahaya Dekoratif Simetris */}
      <div className="pointer-events-none absolute left-1/2 top-16 size-112 -translate-x-1/2 rounded-full bg-warung-yellow/10 blur-3xl" />

      <div className="container-page relative flex flex-col items-center pb-16 pt-16 text-center sm:pb-20 sm:pt-24">
        {/* Badge Identitas */}
        <motion.div
          initial={{ opacity: 0, y: -12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45 }}
          className="inline-flex flex-wrap items-center justify-center gap-2 rounded-full border border-white/15 bg-white/10 px-4 py-1.5 text-xs font-semibold text-white/95 backdrop-blur-md sm:text-sm"
        >
          <FaStore className="text-warung-yellow" />
          <span>Melayani Warga Sejak 2019</span>
          <span className="hidden text-white/40 sm:inline">•</span>
          <span className="hidden items-center gap-1 text-emerald-300 sm:inline-flex">
            <Sparkles className="size-3.5" /> Belanja Online & Antar COD
          </span>
        </motion.div>

        {/* Judul Utama Center Berkarakter Kuat */}
        <motion.h1
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.08 }}
          className="mt-6 max-w-4xl font-display text-4xl font-extrabold leading-[1.12] tracking-tight text-white sm:text-6xl lg:text-7xl"
        >
          {site.namaWarung}
        </motion.h1>

        {/* Slogan & Subjudul */}
        <motion.p
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.16 }}
          className="mt-4 max-w-2xl text-base leading-relaxed text-white/85 sm:text-xl"
        >
          {site.slogan}
        </motion.p>

        {/* Kotak Pencarian Cepat Center (Tanpa outline/border kuning saat diklik) */}
        <motion.form
          onSubmit={handleSearchSubmit}
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.22 }}
          className="mt-8 w-full max-w-xl"
        >
          <div className="flex items-center rounded-2xl border border-white/20 bg-white/95 p-1.5 shadow-2xl backdrop-blur-md transition focus-within:border-white/40 dark:bg-surface">
            <Search className="ml-3.5 size-5 shrink-0 text-warung-gray" />
            <input
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Cari beras, minyak, mie instan, minuman, atau BBM…"
              style={{ outline: 'none', boxShadow: 'none' }}
              className="w-full border-0! bg-transparent px-3 py-32.5 text-sm text-warung-ink outline-none! ring-0! placeholder:text-warung-gray focus:border-0! focus:outline-none! focus:ring-0! focus-visible:outline-none!"
            />
            <button
              type="submit"
              className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl bg-warung-green px-5 py-2.5 text-xs font-bold text-white transition hover:bg-warung-green-dark sm:text-sm"
            >
              Cari <ArrowRight className="size-4" />
            </button>
          </div>
        </motion.form>

        {/* 3 Tombol CTA Utama Center */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.28 }}
          className="mt-6 flex flex-wrap items-center justify-center gap-3"
        >
          <Link
            href="/#produk"
            className="inline-flex items-center justify-center gap-2 rounded-full bg-warung-yellow px-7 py-3.5 text-sm font-extrabold text-warung-green-dark shadow-soft-lg transition-transform hover:-translate-y-0.5"
          >
            <ShoppingBasket className="size-4" /> Belanja Sekarang
          </Link>
          <a
            href={waLink()}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2 rounded-full border border-white/20 bg-white/12 px-6 py-3.5 text-sm font-semibold text-white backdrop-blur-md transition-transform hover:-translate-y-0.5 hover:bg-white/20"
          >
            <FaWhatsapp className="size-4 text-[#25D366]" /> Chat WhatsApp
          </a>
          <Link
            href="/lokasi"
            className="inline-flex items-center justify-center gap-2 rounded-full border border-white/25 px-6 py-3.5 text-sm font-semibold text-white transition-transform hover:-translate-y-0.5 hover:bg-white/10"
          >
            <FaMapMarkerAlt className="size-3.5 text-warung-yellow" /> Cek Lokasi & Ongkir
          </Link>
        </motion.div>

        {/* Strip Trust Pill Center */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.55, delay: 0.35 }}
          className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs font-medium text-white/75"
        >
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle2 className="size-4 text-emerald-400" /> Stok Real-Time Terupdate
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Truck className="size-4 text-warung-yellow" /> Bisa Antar ke Rumah atau Pickup
          </span>
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle2 className="size-4 text-emerald-400" /> Bayar COD, QRIS, atau Transfer
          </span>
        </motion.div>

        {/* 4 Kartu Akses Cepat Fitur Utama */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, delay: 0.4 }}
          className="mt-12 grid w-full max-w-4xl grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4"
        >
          {QUICK_ACCESS.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className="group flex flex-col items-center rounded-2xl border border-white/15 bg-white/10 p-4 text-center backdrop-blur-md transition hover:-translate-y-1 hover:border-warung-yellow/50 hover:bg-white/15"
              >
                <div className="flex size-11 items-center justify-center rounded-2xl bg-black/25 transition group-hover:scale-110">
                  <Icon className={`size-5 ${item.accent}`} />
                </div>
                <p className="mt-3 font-display text-sm font-bold text-white">{item.label}</p>
                <p className="mt-0.5 text-[11px] text-white/70">{item.sub}</p>
              </Link>
            );
          })}
        </motion.div>
      </div>
    </section>
  );
}