'use client';

import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ImageOff, Loader2, Minus, Plus, ShoppingCart, Tag, X } from 'lucide-react';
import { FaWhatsapp } from 'react-icons/fa';
import { useCart } from '@/components/providers/CartProvider';
import { formatRupiah } from '@/lib/format';
import { BADGES, stockInfo } from '@/lib/product';
import { waLink } from '@/lib/site';
import type { Product } from '@/lib/types';

export function ProductModal({ product, onClose }: { product: Product | null; onClose: () => void }) {
  const { addItem } = useCart();
  const [busy, setBusy] = useState(false);
  const [qty, setQty] = useState(1);

  useEffect(() => {
    setQty(1);
  }, [product?.id]);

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
    if (!product || product.stock <= 0) return;
    setBusy(true);
    const ok = await addItem(product, qty);
    setBusy(false);
    if (ok) onClose();
  }

  const badge = product?.badge ? BADGES[product.badge] : null;
  const maxStock = product ? Math.max(1, product.stock) : 1;

  return (
    <AnimatePresence>
      {product && (
        <motion.div
          className="fixed inset-0 z-90 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={product.name}
            initial={{ opacity: 0, scale: 0.94, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 16 }}
            transition={{ duration: 0.22 }}
            onClick={(e) => e.stopPropagation()}
            className="relative grid max-h-[90dvh] w-full max-w-2xl grid-cols-1 overflow-y-auto rounded-3xl border border-line bg-surface shadow-2xl sm:grid-cols-2"
          >
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup detail produk"
              className="absolute right-3.5 top-3.5 z-10 flex size-9 cursor-pointer items-center justify-center rounded-full bg-black/60 text-white backdrop-blur-xs transition hover:bg-black/80"
            >
              <X size={18} />
            </button>

            <div className="relative aspect-square w-full bg-warung-paper-dim sm:aspect-auto">
              {product.image_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={product.image_url}
                  alt={product.name}
                  referrerPolicy="no-referrer"
                  className="size-full object-cover"
                />
              ) : (
                <div className="grid size-full min-h-56 place-items-center text-warung-gray/50">
                  <ImageOff className="size-12" />
                </div>
              )}

              {badge && (
                <span className={`price-tag-notch absolute left-0 top-4 px-3 py-1 text-xs font-semibold ${badge.className}`}>
                  {badge.label}
                </span>
              )}
            </div>

            <div className="flex flex-col justify-between gap-4 p-6">
              <div className="space-y-3">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-warung-green/10 px-3 py-1 font-mono text-[11px] font-semibold uppercase tracking-wide text-brand">
                  <Tag className="size-3" /> {product.category}
                </span>

                <h3 className="font-display text-xl font-bold leading-snug text-warung-ink">{product.name}</h3>

                <div className="flex flex-wrap items-center gap-2">
                  <span className={`w-fit rounded-full px-2.5 py-1 text-xs font-medium ${stockInfo(product.stock).className}`}>
                    {stockInfo(product.stock).label}
                  </span>
                  {product.stock > 0 && (
                    <span className="text-xs text-warung-gray">
                      Tersedia: <strong className="text-warung-ink">{product.stock}</strong> {product.unit}
                    </span>
                  )}
                </div>

                <div>
                  <span className="font-mono text-2xl font-extrabold text-brand">
                    {formatRupiah(product.price)}
                  </span>
                  <span className="ml-1 text-sm font-normal text-warung-gray">/{product.unit}</span>
                </div>

                {product.description ? (
                  <p className="border-t border-line pt-3 text-sm leading-relaxed text-warung-gray">
                    {product.description}
                  </p>
                ) : (
                  <p className="border-t border-line pt-3 text-xs italic text-warung-gray">
                    Produk kebutuhan harian berkualitas dari Warung Mamah Zihan.
                  </p>
                )}
              </div>

              <div className="space-y-3 border-t border-line pt-4">
                {product.stock > 0 && (
                  <div className="flex items-center justify-between rounded-2xl border border-line bg-warung-paper-dim/50 px-3.5 py-2">
                    <span className="text-xs font-semibold text-warung-gray">Jumlah Beli</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setQty((q) => Math.max(1, q - 1))}
                        className="flex size-8 cursor-pointer items-center justify-center rounded-lg bg-surface text-warung-ink shadow-2xs hover:bg-warung-green hover:text-white"
                      >
                        <Minus className="size-3.5" />
                      </button>
                      <span className="min-w-8 text-center font-mono text-sm font-bold text-warung-ink">{qty}</span>
                      <button
                        type="button"
                        onClick={() => setQty((q) => Math.min(maxStock, q + 1))}
                        className="flex size-8 cursor-pointer items-center justify-center rounded-lg bg-surface text-warung-ink shadow-2xs hover:bg-warung-green hover:text-white"
                      >
                        <Plus className="size-3.5" />
                      </button>
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  onClick={handleAdd}
                  disabled={product.stock <= 0 || busy}
                  className="btn-primary w-full cursor-pointer py-3!"
                >
                  {busy ? <Loader2 className="size-4 animate-spin" /> : <ShoppingCart className="size-4" />}
                  {product.stock <= 0
                    ? 'Stok Habis'
                    : `Tambah (${formatRupiah(product.price * qty)})`}
                </button>

                <a
                  href={waLink(`Halo, saya ingin menanyakan ketersediaan ${product.name}.`)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-outline w-full py-2.5! text-xs"
                >
                  <FaWhatsapp /> Tanya via WhatsApp
                </a>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}