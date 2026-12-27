'use client';

import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { site } from '@/lib/site';

const BRAND_NAME = 'Reefite';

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
          className="fixed inset-0 z-100 flex flex-col items-center justify-center overflow-hidden bg-[#FFFFFF] px-6 dark:bg-[#0F1419]"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0, scale: 1.02 }}
          transition={{ duration: 0.4, ease: 'easeInOut' }}
        >
          {/* Pendaran aksen kuning sangat halus di belakang logo */}
          <motion.div
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.65, ease: 'easeOut' }}
            className="pointer-events-none absolute left-1/2 top-1/2 size-72 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#F5C242]/12 blur-3xl sm:size-88"
          />

          {/* Konten Utama */}
          <div className="relative z-10 flex flex-col items-center text-center">
            <motion.div
              initial={{ scale: 0.82, opacity: 0, y: 10 }}
              animate={{ scale: 1, opacity: 1, y: [0, -5, 0] }}
              transition={{
                scale: { type: 'spring', stiffness: 220, damping: 18 },
                opacity: { duration: 0.3 },
                y: { repeat: Infinity, duration: 2.2, ease: 'easeInOut' },
              }}
              className="relative"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/e-commerce-warung.png"
                alt={`Logo ${BRAND_NAME}`}
                className="h-24 w-auto object-contain sm:h-28"
              />
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.38, delay: 0.12 }}
              className="mt-4 flex items-center gap-3 sm:gap-4"
            >
              <span className="h-px w-8 bg-linear-to-r from-transparent to-[#F5C242]/70 sm:w-12" />
              <p className="font-display text-lg font-bold tracking-tight text-[#141A21] dark:text-white sm:text-xl">
                {BRAND_NAME}
              </p>
              <span className="h-px w-8 bg-linear-to-l from-transparent to-[#F5C242]/70 sm:w-12" />
            </motion.div>

            <motion.p
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.38, delay: 0.2 }}
              className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 sm:text-sm"
            >
              {site.slogan}
            </motion.p>

            {/* Progress bar */}
            <div className="mt-5 h-1.5 w-44 overflow-hidden rounded-full bg-slate-200 dark:bg-white/10 sm:w-56">
              <motion.div
                className="h-full w-1/2 rounded-full bg-[#F5C242]"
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
