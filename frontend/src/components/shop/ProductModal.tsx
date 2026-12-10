'use client';

import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ImageOff, Loader2, ShoppingCart, X } from 'lucide-react';
import { FaWhatsapp } from 'react-icons/fa';
import { useCart } from '@/components/providers/CartProvider';
import { formatRupiah } from '@/lib/format';
import { stockInfo } from '@/lib/product';
import { waLink } from '@/lib/site';
import type { Product } from '@/lib/types';

export function ProductModal({ product, onClose }: { product: Product | null; onClose: () => void }) {
  const { addItem } = useCart();
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!product) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [product, onClose]);

  async function handleAdd() {
    if (!product) return;
    setBusy(true);
    const ok = await addItem(product);
    setBusy(false);
    if (ok) onClose();
  }

  return (
    <AnimatePresence>
      {product && (
        <motion.div
          className="fixed inset-0 z-[90] flex items-center justify-center bg-black/50 p-4"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={product.name}
            initial={{ opacity: 0, scale: 0.92, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.92, y: 16 }}
            transition={{ duration: 0.25 }}
            onClick={(e) => e.stopPropagation()}
            className="relative grid max-h-[90dvh] w-full max-w-2xl grid-cols-1 overflow-y-auto rounded-2xl bg-surface shadow-soft-lg sm:grid-cols-2"
          >
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup detail produk"
              className="absolute right-3 top-3 z-10 flex size-9 items-center justify-center rounded-full bg-white/90 text-warung-green-dark shadow-soft"
            >
              <X size={18} />
            </button>
            <div className="aspect-square w-full bg-warung-paper-dim sm:aspect-auto">
              {product.image_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={product.image_url} alt={product.name} referrerPolicy="no-referrer" className="size-full object-cover" />
              ) : (
                <div className="grid size-full min-h-48 place-items-center text-warung-gray/50">
                  <ImageOff className="size-12" />
                </div>
              )}
            </div>
            <div className="flex flex-col gap-3 p-6">
              <span className="font-mono text-xs uppercase tracking-wide text-warung-gray">{product.category}</span>
              <h3 className="font-display text-xl font-semibold text-warung-ink">{product.name}</h3>
              <div className="flex flex-wrap items-center gap-2">
                <span className={`w-fit rounded-full px-2.5 py-1 text-xs font-medium ${stockInfo(product.stock).className}`}>
                  {stockInfo(product.stock).label}
                </span>
                {product.stock > 0 && (
                  <span className="text-xs text-warung-gray">
                    Sisa stok: {product.stock} {product.unit}
                  </span>
                )}
              </div>
              {product.description && <p className="text-sm leading-relaxed text-warung-gray">{product.description}</p>}
              <span className="font-mono text-2xl font-bold text-brand">
                {formatRupiah(product.price)}
                <span className="ml-1 text-sm font-normal text-warung-gray">/{product.unit}</span>
              </span>
              <button onClick={handleAdd} disabled={product.stock <= 0 || busy} className="btn-primary mt-1 w-full !py-3">
                {busy ? <Loader2 className="size-4 animate-spin" /> : <ShoppingCart className="size-4" />}
                Tambah ke Keranjang
              </button>
              <a
                href={waLink(`Halo, saya ingin menanyakan ketersediaan ${product.name}.`)}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-outline w-full !py-3"
              >
                <FaWhatsapp /> Tanya via WhatsApp
              </a>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
