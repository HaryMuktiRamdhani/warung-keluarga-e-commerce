'use client';

import Link from 'next/link';
import { motion } from 'framer-motion';
import { ArrowRight, Clock, Package, ShieldCheck } from 'lucide-react';
import { waLink } from '@/lib/site';

const BRAND_NAME = 'Reefite';

const FADE_EASE = [0.22, 1, 0.36, 1] as const;

const TRUST_ITEMS = [
  { label: 'Stok Terupdate', icon: Package },
  { label: 'Antar & Pickup', icon: Clock },
  { label: 'Bayar COD / QRIS', icon: ShieldCheck },
] as const;

export function Hero() {
  return (
    <section className="relative flex w-full flex-col overflow-x-clip overflow-y-hidden border-b border-black/[0.06] bg-[#FFFFFF] transition-[background-color,border-color] duration-200 dark:border-white/[0.08] dark:bg-[#0F1419] lg:min-h-[680px] xl:min-h-[720px]">
      <div className="container-page relative z-10 flex flex-1 flex-col">
        {/* Kolom Kiri: Konten Teks */}
        <div className="flex flex-1 flex-col justify-between pt-24 pb-4 text-left sm:pt-28 lg:w-[48%] lg:pt-32 lg:pb-12 xl:pt-36 xl:pb-14">
          <div className="lg:my-auto">
            {/* Kicker */}
            <motion.p
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.48, delay: 0, ease: FADE_EASE }}
              className="text-xs font-semibold uppercase tracking-[0.22em] text-slate-500 dark:text-slate-400 sm:text-[13px]"
            >
              DEKAT, LENGKAP &amp; RAMAH
            </motion.p>

            {/* Headline 2 Baris Tajam */}
            <motion.h1
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.48, delay: 0.06, ease: FADE_EASE }}
              className="mt-4 font-display text-[32px] font-extrabold uppercase leading-[1.08] tracking-[-0.02em] text-[#141A21] dark:text-white sm:text-[42px] lg:text-[48px] xl:text-[54px]"
            >
              BELANJA HARIAN,
              <br />
              DEKAT &amp; PRAKTIS
            </motion.h1>

            {/* Deskripsi Singkat */}
            <motion.p
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.48, delay: 0.12, ease: FADE_EASE }}
              className="mt-5 max-w-[420px] text-sm leading-relaxed text-slate-600 dark:text-slate-300 sm:text-[16px]"
            >
              Sembako, makanan, minuman, dan BBM eceran siap diambil atau diantar ke rumah.
            </motion.p>

            {/* Baris Tombol Aksi */}
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.48, delay: 0.18, ease: FADE_EASE }}
              className="mt-8 flex flex-wrap items-center gap-5"
            >
              <Link
                href="/#produk"
                className="inline-flex items-center justify-center rounded-full bg-[#F5C242] px-7 py-3.5 text-sm font-bold text-[#141A21] shadow-[0_10px_24px_-6px_rgba(245,194,66,0.45)] transition-transform duration-200 hover:-translate-y-0.5 hover:bg-[#E8B32E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F5C242]"
              >
                Belanja Sekarang
              </Link>

              <a
                href={waLink(`Halo ${BRAND_NAME}, saya ingin bertanya mengenai produk.`)}
                target="_blank"
                rel="noopener noreferrer"
                className="group inline-flex items-center gap-1.5 text-sm font-semibold text-[#141A21] transition-colors hover:text-[#B8890D] dark:text-white/90 dark:hover:text-[#F5C242]"
              >
                Chat WhatsApp
                <ArrowRight className="size-4 transition-transform duration-200 group-hover:translate-x-0.5" />
              </a>
            </motion.div>
          </div>

          {/* Strip 3 Poin Kepercayaan */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.48, delay: 0.24, ease: FADE_EASE }}
            className="mt-10 flex flex-wrap items-center gap-x-6 gap-y-3 text-xs font-medium text-slate-700 dark:text-slate-300 sm:text-[13px] lg:mt-auto lg:pt-12"
          >
            {TRUST_ITEMS.map(({ label, icon: Icon }) => (
              <span key={label} className="inline-flex items-center gap-2">
                <Icon className="size-4 shrink-0 stroke-[1.75]" aria-hidden="true" />
                {label}
              </span>
            ))}
          </motion.div>
        </div>

        {/* Kolom Kanan: Ilustrasi Kurir Reefite (Terkunci di dalam container-page) */}
        <motion.div
          initial={{ opacity: 0, x: 18 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.55, delay: 0.1, ease: FADE_EASE }}
          className="pointer-events-none relative mt-6 flex w-full select-none justify-end lg:absolute lg:bottom-0 lg:right-0 lg:mt-0 lg:h-[76%] lg:max-h-[600px] lg:w-[50%] lg:items-end xl:h-[84%] xl:w-[56%]"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/hero-reefite.webp"
            alt={`Kurir belanja harian ${BRAND_NAME}`}
            loading="eager"
            decoding="async"
            className="block h-auto w-[96%] max-w-[520px] object-contain object-right-bottom opacity-100 filter-none sm:w-[82%] lg:h-full lg:w-auto lg:max-w-full"
          />
        </motion.div>
      </div>
    </section>
  );
}