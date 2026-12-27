'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { ArrowUp } from 'lucide-react';
import { useScrollPosition } from '@/hooks/useScrollPosition';

export function BackToTop() {
  const visible = useScrollPosition(400);
  return (
    <AnimatePresence>
      {visible && (
        <motion.button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          aria-label="Kembali ke atas halaman"
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 16 }}
          transition={{ duration: 0.22 }}
          className="fixed bottom-42 right-[22px] z-40 flex size-11 cursor-pointer items-center justify-center rounded-full border border-slate-900/10 bg-white/85 text-[#141A21] shadow-lg backdrop-blur-xl transition-colors hover:border-[#F5C242] hover:bg-[#F5C242] dark:border-white/15 dark:bg-slate-900/80 dark:text-white dark:hover:border-[#F5C242] dark:hover:bg-[#F5C242] dark:hover:text-[#141A21] lg:bottom-24 lg:right-[30px]"
        >
          <ArrowUp size={18} />
        </motion.button>
      )}
    </AnimatePresence>
  );
}
