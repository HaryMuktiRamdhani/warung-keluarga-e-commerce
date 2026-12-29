'use client';

import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ImageOff, Loader2, Minus, Plus, ShoppingCart, Tag, X } from 'lucide-react';
import { FaWhatsapp } from 'react-icons/fa';
import { useCart } from '@/components/providers/CartProvider';
import { flyToCart, type RectLike } from '@/lib/flyToCart';
import { formatRupiah } from '@/lib/format';
import { BADGES, stockInfo } from '@/lib/product';
import { preloadProductCutout } from '@/lib/productCutout';
import { waLink } from '@/lib/site';
import type { Product } from '@/lib/types';

const BRAND_NAME = 'Reefite';

function copyRect(el: HTMLElement | null): RectLike | null {
  if (!el || !el.isConnected) return null;
  const r = el.getBoundingClientRect();
  if (r.width <= 0 || r.height <= 0) return null;
  return { left: r.left, top: r.top, width: r.width, height: r.height };
}

export function ProductModal({ product, onClose }: { product: Product | null; onClose: () => void }) {
  const { addItem } = useCart();
  const [busy, setBusy] = useState(false);
  const [qty, setQty] = useState(1);
  const [imgError, setImgError] = useState(false);

  const imgRef = useRef<HTMLImageElement | null>(null);
  const mediaBoxRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setQty(1);
    setImgError(false);
    if (product?.image_url) {
      preloadProductCutout(product.image_url);
    }
  }, [product?.id, product?.image_url]);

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

  async function handleAdd(e: React.MouseEvent<HTMLButtonElement>) {
    if (!product || product.stock <= 0) return;

    const triggerBtn = e.currentTarget;
    const initialRect =
      copyRect(imgRef.current ?? mediaBoxRef.current) ?? copyRect(triggerBtn);

    if (product.image_url && !imgError) {
      preloadProductCutout(product.image_url);
    }

    setBusy(true);
    const ok = await addItem(product, qty);
    setBusy(false);

    if (ok) {
      const latestRect =
        copyRect(imgRef.current ?? mediaBoxRef.current) ?? initialRect ?? copyRect(triggerBtn);
      flyToCart({
        sourceRect: latestRect,
        imageSrc: !imgError ? product.image_url : null,
        duration: 640,
      });
      onClose();
    }
  }

  const badge = product?.badge ? BADGES[product.badge] : null;
  const stock = product ? stockInfo(product.stock) : null;
  const maxStock = product ? Math.max(1, product.stock) : 1;

  return (
    <AnimatePresence>
      {product && (
        <motion.div
          className="fixed inset-0 z-90 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={product.name}
            initial={{ opacity: 0, scale: 0.95, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 14 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="relative grid max-h-[90dvh] w-full max-w-2xl grid-cols-1 overflow-y-auto rounded-3xl border border-line bg-surface shadow-2xl sm:grid-cols-2"
          >
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup detail produk"
              className="absolute right-3.5 top-3.5 z-10 flex size-9 cursor-pointer items-center justify-center rounded-full bg-slate-950/60 text-white backdrop-blur-xs transition-colors hover:bg-slate-950/80"
            >
              <X size={18} />
            </button>

            <div
              ref={mediaBoxRef}
              className="relative aspect-square w-full bg-[#F7F8FA] dark:bg-[#111820] sm:aspect-auto"
            >
              {product.image_url && !imgError ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  ref={imgRef}
                  src={product.image_url}
                  alt={product.name}
                  referrerPolicy="no-referrer"
                  onError={() => setImgError(true)}
                  className="size-full object-cover"
                />
              ) : (
                <div className="grid size-full min-h-56 place-items-center text-slate-400">
                  <ImageOff className="size-12" />
                </div>
              )}

              {badge && (
                <span className={`absolute left-3.5 top-3.5 rounded-full px-3 py-1 text-xs font-bold ${badge.className}`}>
                  {badge.label}
                </span>
              )}
            </div>

            <div className="flex flex-col justify-between gap-4 p-6">
              <div className="space-y-3">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F7F8FA] px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-slate-600 ring-1 ring-inset ring-black/[0.06] dark:bg-white/5 dark:text-slate-300 dark:ring-white/10">
                  <Tag className="size-3" /> {product.category}
                </span>

                <h3 className="font-display text-xl font-bold leading-snug text-[#141A21] dark:text-white">
                  {product.name}
                </h3>

                {stock && (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${stock.className}`}>
                      <span className={`size-1.5 rounded-full ${stock.dotClass}`} aria-hidden="true" />
                      {stock.label}
                    </span>
                    {product.stock > 0 && (
                      <span className="text-xs tabular-nums text-slate-500 dark:text-slate-400">
                        Tersedia: <strong className="text-[#141A21] dark:text-white">{product.stock}</strong> {product.unit}
                      </span>
                    )}
                  </div>
                )}

                <div className="flex items-baseline gap-1">
                  <span className="font-mono text-2xl font-bold tabular-nums text-[#141A21] dark:text-white">
                    {formatRupiah(product.price)}
                  </span>
                  <span className="text-sm font-normal text-slate-500 dark:text-slate-400">/{product.unit}</span>
                </div>

                {product.description ? (
                  <p className="border-t border-line pt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                    {product.description}
                  </p>
                ) : (
                  <p className="border-t border-line pt-3 text-xs italic text-slate-500 dark:text-slate-400">
                    Produk kebutuhan harian berkualitas dari {BRAND_NAME}.
                  </p>
                )}
              </div>

              <div className="space-y-3 border-t border-line pt-4">
                {product.stock > 0 && (
                  <div className="flex items-center justify-between rounded-2xl border border-line bg-[#F7F8FA] px-3.5 py-2 dark:bg-[#141B22]">
                    <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">Jumlah Beli</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setQty((q) => Math.max(1, q - 1))}
                        aria-label="Kurangi jumlah"
                        className="flex size-8 cursor-pointer items-center justify-center rounded-lg bg-white text-[#141A21] shadow-2xs transition-colors hover:bg-[#F5C242] dark:bg-[#0F1419] dark:text-white dark:hover:bg-[#F5C242] dark:hover:text-[#141A21]"
                      >
                        <Minus className="size-3.5" />
                      </button>
                      <span className="min-w-8 text-center font-mono text-sm font-bold tabular-nums text-[#141A21] dark:text-white">
                        {qty}
                      </span>
                      <button
                        type="button"
                        onClick={() => setQty((q) => Math.min(maxStock, q + 1))}
                        aria-label="Tambah jumlah"
                        className="flex size-8 cursor-pointer items-center justify-center rounded-lg bg-white text-[#141A21] shadow-2xs transition-colors hover:bg-[#F5C242] dark:bg-[#0F1419] dark:text-white dark:hover:bg-[#F5C242] dark:hover:text-[#141A21]"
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
                  className="btn-primary w-full cursor-pointer rounded-full! py-3! font-bold"
                >
                  {busy ? <Loader2 className="size-4 animate-spin" /> : <ShoppingCart className="size-4" />}
                  {product.stock <= 0 ? 'Stok Habis' : `Tambah (${formatRupiah(product.price * qty)})`}
                </button>

                <a
                  href={waLink(`Halo ${BRAND_NAME}, saya ingin menanyakan ketersediaan ${product.name}.`)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-outline w-full rounded-full! py-2.5! text-xs"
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