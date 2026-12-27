'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { ArrowRight, Search } from 'lucide-react';

const BRAND_NAME = 'Reefite';

const HERO_CATEGORIES = [
  { label: 'Semua', value: 'semua' },
  { label: 'Sembako', value: 'Sembako' },
  { label: 'Lauk', value: 'Lauk Pauk' },
  { label: 'Minuman', value: 'Minuman' },
] as const;

const PILL_BASE =
  'shrink-0 cursor-pointer whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors duration-150';
const PILL_ACTIVE =
  'bg-emerald-600/14 text-emerald-800 ring-1 ring-inset ring-emerald-600/25 dark:bg-emerald-500/20 dark:text-emerald-300 dark:ring-emerald-400/30';
const PILL_INACTIVE =
  'text-slate-600 hover:bg-slate-900/5 hover:text-slate-900 dark:text-white/75 dark:hover:bg-white/10 dark:hover:text-white';

const FADE_EASE = [0.22, 1, 0.36, 1] as const;

export function Hero() {
  const router = useRouter();
  const [searchText, setSearchText] = useState('');
  const [activeCategory, setActiveCategory] = useState<string>('semua');

  function scrollToCatalog() {
    const el = document.getElementById('produk');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    } else {
      router.push('/produk');
    }
  }

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    const q = searchText.trim();
    if (!q) {
      scrollToCatalog();
      return;
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('home-product-search', { detail: q }));
    }
    scrollToCatalog();
  }

  function handleCategoryClick(value: string) {
    setActiveCategory(value);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('home-product-category', { detail: value }));
    }
    scrollToCatalog();
  }

  return (
    <section className="relative flex min-h-[82svh] max-h-[860px] flex-col justify-between overflow-hidden border-b border-black/10 bg-neutral-950 dark:border-white/10 lg:min-h-[88svh]">
      {/* Latar Belakang Foto Lokal & Scrim Netral (Zero Green) */}
      <div className="pointer-events-none absolute inset-0" aria-hidden="true">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/warung.jpg"
          alt=""
          className="size-full scale-[1.04] object-cover object-center blur-[3px] brightness-[0.82] contrast-[0.95] saturate-[0.55]"
        />
        <div className="absolute inset-0 bg-linear-to-b from-neutral-950/60 via-neutral-950/48 to-neutral-950/78" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,transparent_30%,rgba(10,10,12,0.45)_100%)]" />
      </div>

      {/* Kontainer Utama */}
      <div className="container-page relative z-10 flex flex-1 flex-col items-center justify-between pt-28 pb-24 text-center sm:pt-32 lg:pt-36 lg:pb-12">
        {/* Blok Teks Tengah Minimalis */}
        <div className="my-auto flex flex-col items-center py-8 sm:py-10">
          <motion.p
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0, ease: FADE_EASE }}
            className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.26em] text-emerald-300/90 sm:text-[13px]"
          >
            <span className="size-1.5 rounded-full bg-emerald-400" aria-hidden="true" />
            {BRAND_NAME} · Sejak 2019
          </motion.p>

          <motion.h1
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.06, ease: FADE_EASE }}
            className="mt-4 max-w-3xl font-display text-3xl font-semibold leading-[1.16] tracking-[-0.025em] text-white sm:text-5xl lg:text-[56px]"
          >
            Belanja harian dekat rumah,
            <br className="hidden sm:block" /> lebih praktis bersama {BRAND_NAME}
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.12, ease: FADE_EASE }}
            className="mt-4 max-w-xl text-sm font-normal leading-relaxed text-white/75 sm:text-[17px]"
          >
            Cek stok sembako, makanan, minuman, dan BBM eceran secara langsung — siap diambil atau diantar ke rumah.
          </motion.p>
        </div>

        {/* Floating Glass Search & Filter Bar (Identik dengan Navbar.tsx) */}
        <motion.form
          onSubmit={handleSearchSubmit}
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, delay: 0.18, ease: FADE_EASE }}
          aria-label="Pencarian dan filter kategori produk"
          className="w-full max-w-4xl rounded-3xl border border-slate-900/10 bg-white/80 p-2 shadow-[0_12px_40px_rgba(15,23,42,0.22),inset_0_1px_0_rgba(255,255,255,0.75)] backdrop-blur-xl transition-[background-color,border-color,box-shadow] duration-200 dark:border-white/15 dark:bg-slate-900/60 dark:shadow-[0_16px_48px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.12)] sm:p-2.5 lg:rounded-full"
        >
          <div className="flex flex-wrap items-center gap-2 lg:flex-nowrap">
            {/* Kiri: Input Pencarian */}
            <div className="order-1 flex min-w-0 flex-1 items-center gap-2.5 rounded-full bg-slate-900/5 px-3.5 py-2.5 dark:bg-white/8">
              <Search className="size-4 shrink-0 text-slate-500 dark:text-white/55" />
              <input
                type="text"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="Cari beras, minyak, mie, atau minuman…"
                style={{ outline: 'none', boxShadow: 'none' }}
                className="w-full min-w-0 border-0! bg-transparent text-sm text-slate-900 outline-none! ring-0! placeholder:text-slate-500 focus:border-0! focus:outline-none! focus:ring-0! focus-visible:outline-none! dark:text-white dark:placeholder:text-white/50"
              />
            </div>

            {/* Pemisah Desktop */}
            <div
              aria-hidden="true"
              className="mx-1 hidden h-6 w-px shrink-0 bg-slate-900/10 dark:bg-white/15 lg:order-2 lg:block"
            />

            {/* Tengah: Quick Category Pills (1 baris, tidak wrap) */}
            <div className="no-scrollbar order-3 flex w-full flex-nowrap items-center gap-1.5 overflow-x-auto pb-0.5 lg:w-auto lg:overflow-visible lg:pb-0">
              {HERO_CATEGORIES.map((cat) => {
                const isActive = activeCategory === cat.value;
                return (
                  <button
                    key={cat.value}
                    type="button"
                    onClick={() => handleCategoryClick(cat.value)}
                    aria-pressed={isActive}
                    className={`${PILL_BASE} ${isActive ? PILL_ACTIVE : PILL_INACTIVE}`}
                  >
                    {cat.label}
                  </button>
                );
              })}
              <Link href="/bbm-eceran" className={`${PILL_BASE} ${PILL_INACTIVE}`}>
                BBM
              </Link>
            </div>

            {/* Kanan: Tombol Submit Utama */}
            <button
              type="submit"
              className="order-2 inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-full bg-emerald-600 px-5 py-2.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-emerald-700 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400 sm:text-sm lg:order-4"
            >
              Cari <ArrowRight className="size-4" />
            </button>
          </div>
        </motion.form>
      </div>
    </section>
  );
}
