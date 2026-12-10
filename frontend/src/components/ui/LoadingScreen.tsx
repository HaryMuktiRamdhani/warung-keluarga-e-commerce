'use client';

import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { site } from '@/lib/site';

/** Splash screen singkat saat halaman pertama dibuka (sama seperti website lama, 0,9 detik). */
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
          className="fixed inset-0 z-[100] flex flex-col items-center justify-center gap-4 bg-warung-green"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.5, ease: 'easeInOut' }}
        >
          <motion.div
            initial={{ scale: 0.8, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 0.4 }}
            className="flex size-16 items-center justify-center rounded-2xl bg-warung-paper text-2xl font-bold text-warung-green"
          >
            WK
          </motion.div>
          <p className="font-display text-sm tracking-wide text-warung-paper/80">{site.namaWarung}</p>
          <div className="h-1 w-32 overflow-hidden rounded-full bg-warung-paper/20">
            <motion.div
              className="h-full w-1/2 rounded-full bg-warung-yellow"
              animate={{ x: ['-100%', '200%'] }}
              transition={{ repeat: Infinity, duration: 1.1, ease: 'easeInOut' }}
            />
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
