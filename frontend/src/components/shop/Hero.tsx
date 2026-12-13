'use client';

import Link from 'next/link';
import { motion } from 'framer-motion';
import { FaMapMarkerAlt, FaStore, FaWhatsapp } from 'react-icons/fa';
import { ShoppingBasket } from 'lucide-react';
import { site, waLink } from '@/lib/site';

export function Hero() {
  return (
    <section className="relative overflow-hidden bg-warung-green-dark dark:bg-[#0e261b]">
      <div className="absolute inset-0">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="https://images.unsplash.com/photo-1604719312566-8912e9227c6a?w=1600&q=80"
          alt=""
          className="size-full object-cover opacity-40 dark:opacity-30"
          onError={(e) => {
            e.currentTarget.src = '/warung.jpg';
          }}
        />
        <div className="absolute inset-0 bg-linear-to-t from-warung-green-dark via-warung-green-dark/80 to-warung-green-dark/40 dark:from-[#0e261b] dark:via-[#0e261b]/85 dark:to-[#0e261b]/50" />
      </div>

      <div className="container-page relative flex flex-col items-center gap-8 pb-20 pt-16 text-center sm:pt-24">
        <motion.span
          initial={{ opacity: 0, y: -12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="flex items-center gap-2 rounded-full bg-white/10 px-4 py-1.5 text-sm text-warung-paper/90"
        >
          <FaStore className="text-warung-yellow" /> Melayani warga sejak 2019
        </motion.span>

        <motion.h1
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, delay: 0.1 }}
          className="max-w-3xl font-display text-4xl font-semibold leading-tight text-warung-paper sm:text-5xl lg:text-6xl"
        >
          {site.namaWarung}
        </motion.h1>

        <motion.p
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, delay: 0.2 }}
          className="max-w-xl text-base text-warung-paper/80 sm:text-lg"
        >
          {site.slogan}
        </motion.p>

        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, delay: 0.3 }}
          className="flex flex-col gap-3 sm:flex-row"
        >
          <Link
            href="/#produk"
            className="flex items-center justify-center gap-2 rounded-xl bg-warung-yellow px-6 py-3.5 text-sm font-semibold text-warung-ink shadow-soft-lg transition-transform hover:-translate-y-0.5"
          >
            <ShoppingBasket className="size-4" /> Belanja Sekarang
          </Link>
          <a
            href={waLink()}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-center gap-2 rounded-xl bg-white/10 px-6 py-3.5 text-sm font-semibold text-warung-paper backdrop-blur transition-transform hover:-translate-y-0.5 hover:bg-white/20"
          >
            <FaWhatsapp /> Chat WhatsApp
          </a>
          <a
            href={site.mapsLink}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-center gap-2 rounded-xl border border-white/25 px-6 py-3.5 text-sm font-semibold text-warung-paper transition-transform hover:-translate-y-0.5 hover:bg-white/10"
          >
            <FaMapMarkerAlt /> Lihat Lokasi
          </a>
        </motion.div>
      </div>
    </section>
  );
}