'use client';

import { motion } from 'framer-motion';
import { FaWhatsapp } from 'react-icons/fa';
import { site, waLink } from '@/lib/site';

export function FloatingWhatsApp() {
  return (
    <motion.a
      href={waLink(`Halo ${site.namaWarung}, saya ingin bertanya mengenai produk.`)}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Hubungi kami via WhatsApp"
      initial={{ scale: 0, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ delay: 0.6, type: 'spring', stiffness: 200, damping: 15 }}
      whileHover={{ scale: 1.08 }}
      className="fixed bottom-24 right-4 z-40 flex size-14 items-center justify-center rounded-full bg-[#25D366] text-white shadow-soft-lg lg:bottom-6 lg:right-6"
    >
      <FaWhatsapp size={26} />
    </motion.a>
  );
}
