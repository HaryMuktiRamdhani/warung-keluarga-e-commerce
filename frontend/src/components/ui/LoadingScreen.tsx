'use client';

import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { site } from '@/lib/site';

/** Splash screen singkat saat halaman pertama dibuka (0,9 detik). */
export function LoadingScreen() {
  const [show, setShow] = useState(true);
  useEffect(() => {
    const t = setTimeout(() => setShow(false), 900);
    return () => clearTimeout(t);
  }, []);

  return (
    <AnimatePresence>
      {show && (
        <motion.div
          className="fixed inset-0 z-100 flex flex-col items-center justify-center overflow-hidden bg-warung-green-dark px-6 dark:bg-[#0e261b]"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0, scale: 1.02 }}
          transition={{ duration: 0.45, ease: 'easeInOut' }}
        >
          {/* Dekorasi latar kiri-kanan agar layar tidak kosong */}
          <div className="pointer-events-none absolute inset-0 overflow-hidden">
            <motion.div
              initial={{ opacity: 0, scale: 0.7 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.7, ease: 'easeOut' }}
              className="absolute left-1/2 top-1/2 size-80 -translate-x-1/2 -translate-y-1/2 rounded-full bg-warung-yellow/15 blur-3xl sm:size-112"
            />
            <div className="absolute -left-24 top-1/2 size-64 -translate-y-1/2 rounded-full border border-white/10 sm:size-96" />
            <div className="absolute -right-24 top-1/2 size-64 -translate-y-1/2 rounded-full border border-white/10 sm:size-96" />
            <div className="absolute left-1/2 top-1/2 size-88 -translate-x-1/2 -translate-y-1/2 rounded-full border border-warung-yellow/15 sm:size-120" />
          </div>

          {/* Konten Utama di Tengah */}
          <div className="relative z-10 flex flex-col items-center text-center">
            <motion.div
              initial={{ scale: 0.75, opacity: 0, y: 12 }}
              animate={{ scale: 1, opacity: 1, y: [0, -6, 0] }}
              transition={{
                scale: { type: 'spring', stiffness: 220, damping: 18 },
                opacity: { duration: 0.35 },
                y: { repeat: Infinity, duration: 2.2, ease: 'easeInOut' },
              }}
              className="relative"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/e-commerce-warung.png"
                alt={`Logo ${site.namaWarung}`}
                className="h-32 w-auto object-contain drop-shadow-[0_12px_28px_rgba(0,0,0,0.35)] sm:h-40"
              />
            </motion.div>

            {/* Judul dengan garis aksen simetris kiri-kanan */}
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: 0.15 }}
              className="mt-4 flex items-center gap-3 sm:gap-4"
            >
              <span className="h-px w-8 bg-linear-to-r from-transparent to-warung-yellow/70 sm:w-14" />
              <p className="font-display text-base font-semibold tracking-wide text-white sm:text-lg">
                {site.namaWarung}
              </p>
              <span className="h-px w-8 bg-linear-to-l from-transparent to-warung-yellow/70 sm:w-14" />
            </motion.div>

            <motion.p
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.4, delay: 0.25 }}
              className="mt-1 text-xs text-white/70 sm:text-sm"
            >
              {site.slogan}
            </motion.p>

            {/* Progress bar */}
            <div className="mt-5 h-1.5 w-44 overflow-hidden rounded-full bg-white/15 sm:w-56">
              <motion.div
                className="h-full w-1/2 rounded-full bg-warung-yellow"
                animate={{ x: ['-100%', '200%'] }}
                transition={{ repeat: Infinity, duration: 1.0, ease: 'easeInOut' }}
              />
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}