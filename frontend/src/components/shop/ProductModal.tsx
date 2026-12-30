'use client';

import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Heart,
  ImageOff,
  Loader2,
  Minus,
  Plus,
  ShoppingCart,
  Tag,
  X,
} from 'lucide-react';
import { FaWhatsapp } from 'react-icons/fa';
import { useCart } from '@/components/providers/CartProvider';
import { formatRupiah } from '@/lib/format';
import { BADGES, stockInfo } from '@/lib/product';
import { waLink } from '@/lib/site';
import type { Product } from '@/lib/types';

const BRAND_NAME = 'Reefite';

export function ProductModal({
  product,
  onClose,
  isFavorite = false,
  onToggleFavorite,
}: {
  product: Product | null;
  onClose: () => void;
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
}) {
  const { items, addItem } = useCart();
  const [busy, setBusy] = useState(false);
  const [qty, setQty] = useState(1);
  const [imgError, setImgError] = useState(false);

  const inCartQty = product
    ? (items.find((it) => it.product_id === product.id)?.quantity ?? 0)
    : 0;
  const rawStock = product ? Number(product.stock ?? 0) : 0;
  const remainingStock = Math.max(0, rawStock - inCartQty);

  useEffect(() => {
    setQty(1);
    setImgError(false);
  }, [product?.id]);

  useEffect(() => {
    if (remainingStock > 0 && qty > remainingStock) {
      setQty(remainingStock);
    }
  }, [remainingStock, qty]);

  useEffect(() => {
    if (!product) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [product, onClose]);

  async function handleAdd() {
    if (!product || remainingStock <= 0 || busy) return;
    setBusy(true);
    try {
      const ok = await addItem(product, qty);
      if (ok) onClose();
    } finally {
      setBusy(false);
    }
  }

  const badge = product?.badge ? BADGES[product.badge] : null;
  const stock = product ? stockInfo(rawStock) : null;
  const price = Number(product?.price ?? 0);
  const unit = product?.unit?.trim() || 'pcs';

  return (
    <AnimatePresence>
      {product && (
        <motion.div
          className="fixed inset-0 z-90 flex items-end justify-center bg-[#070A0F]/65 p-0 backdrop-blur-xs sm:items-center sm:p-4"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={onClose}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={product.name}
            initial={{ opacity: 0, scale: 0.96, y: 24 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 20 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="relative grid max-h-[92dvh] w-full max-w-2xl grid-cols-1 overflow-y-auto rounded-t-3xl border border-black/[0.08] bg-white shadow-2xl dark:border-white/[0.09] dark:bg-[#141B23] sm:max-h-[90dvh] sm:grid-cols-2 sm:rounded-3xl"
          >
            {/* Kontrol Atas Kanan: Favorit & Tutup */}
            <div className="absolute right-3.5 top-3.5 z-10 flex items-center gap-2">
              {onToggleFavorite && (
                <button
                  type="button"
                  onClick={onToggleFavorite}
                  aria-label={isFavorite ? 'Hapus dari favorit' : 'Simpan ke favorit'}
                  className={`flex size-9 cursor-pointer items-center justify-center rounded-full backdrop-blur-xs transition active:scale-90 ${
                    isFavorite
                      ? 'bg-white text-rose-500 ring-1 ring-rose-500/25 shadow-sm'
                      : 'bg-white/90 text-slate-500 ring-1 ring-black/10 hover:text-rose-500 dark:bg-[#0D1117]/80 dark:text-slate-200 dark:ring-white/15'
                  }`}
                >
                  <Heart className={`size-4 ${isFavorite ? 'fill-current' : ''}`} />
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label="Tutup detail produk"
                className="flex size-9 cursor-pointer items-center justify-center rounded-full bg-[#141A21]/75 text-white backdrop-blur-xs transition hover:bg-[#141A21]"
              >
                <X className="size-4.5" />
              </button>
            </div>

            {/* Area Gambar — object-contain agar kemasan produk utuh tidak terpotong */}
            <div className="relative aspect-square w-full border-b border-black/[0.05] bg-white p-6 dark:border-white/[0.06] sm:aspect-auto sm:min-h-[340px] sm:border-b-0 sm:border-r sm:p-8">
              {product.image_url && !imgError ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={product.image_url}
                  alt={product.name}
                  referrerPolicy="no-referrer"
                  onError={() => setImgError(true)}
                  className={`size-full object-contain ${
                    rawStock <= 0 ? 'opacity-50 grayscale' : ''
                  }`}
                />
              ) : (
                <div className="grid size-full min-h-56 place-items-center text-slate-300">
                  <ImageOff className="size-12" />
                </div>
              )}

              {badge && (
                <span
                  className={`absolute left-4 top-4 rounded-full px-3 py-1 text-[11px] font-bold ${badge.className}`}
                >
                  {badge.label}
                </span>
              )}
            </div>

            {/* Area Detail Produk */}
            <div className="flex flex-col justify-between gap-5 p-5 sm:p-6">
              <div className="space-y-3">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-black/[0.04] px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.1em] text-slate-600 dark:bg-white/[0.06] dark:text-slate-300">
                  <Tag className="size-3" /> {product.category}
                </span>

                <h3 className="font-display text-xl font-bold leading-snug text-[#141A21] dark:text-white">
                  {product.name}
                </h3>

                {stock && (
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${stock.className}`}
                    >
                      <span
                        className={`size-1.5 rounded-full ${stock.dotClass}`}
                        aria-hidden="true"
                      />
                      {stock.label}
                    </span>
                    {rawStock > 0 && (
                      <span className="text-xs tabular-nums text-slate-500 dark:text-slate-400">
                        Tersedia:{' '}
                        <strong className="text-[#141A21] dark:text-white">
                          {rawStock}
                        </strong>{' '}
                        {unit}
                      </span>
                    )}
                  </div>
                )}

                <div className="flex items-baseline gap-1 pt-0.5">
                  <span className="font-mono text-2xl font-bold tabular-nums text-[#141A21] dark:text-white">
                    {formatRupiah(price)}
                  </span>
                  <span className="text-sm font-normal text-slate-500 dark:text-slate-400">
                    /{unit}
                  </span>
                </div>

                {product.description ? (
                  <p className="border-t border-black/[0.06] pt-3 text-sm leading-relaxed text-slate-600 dark:border-white/[0.07] dark:text-slate-300">
                    {product.description}
                  </p>
                ) : (
                  <p className="border-t border-black/[0.06] pt-3 text-xs text-slate-500 dark:border-white/[0.07] dark:text-slate-400">
                    Produk kebutuhan harian pilihan dari {BRAND_NAME}.
                  </p>
                )}
              </div>

              <div className="space-y-2.5 border-t border-black/[0.06] pt-4 dark:border-white/[0.07]">
                {rawStock > 0 && inCartQty > 0 && (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Sudah ada{' '}
                    <strong className="font-mono text-[#141A21] dark:text-white">
                      {inCartQty}
                    </strong>{' '}
                    {unit} di keranjang
                    {remainingStock > 0
                      ? ` · bisa tambah ${remainingStock} lagi.`
                      : ' (maksimal stok).'}
                  </p>
                )}

                {remainingStock > 0 && (
                  <div className="flex items-center justify-between rounded-full border border-black/[0.07] bg-[#F7F8FA] px-4 py-1.5 dark:border-white/[0.08] dark:bg-[#0D1117]">
                    <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                      Jumlah
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setQty((q) => Math.max(1, q - 1))}
                        aria-label="Kurangi jumlah"
                        className="flex size-8 cursor-pointer items-center justify-center rounded-full bg-white text-[#141A21] ring-1 ring-black/[0.08] transition hover:bg-[#F5C242] hover:ring-[#F5C242] dark:bg-[#141B23] dark:text-white dark:ring-white/10 dark:hover:bg-[#F5C242] dark:hover:text-[#141A21]"
                      >
                        <Minus className="size-3.5" />
                      </button>
                      <span className="min-w-8 text-center font-mono text-sm font-bold tabular-nums text-[#141A21] dark:text-white">
                        {qty}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setQty((q) => Math.min(remainingStock, q + 1))
                        }
                        aria-label="Tambah jumlah"
                        className="flex size-8 cursor-pointer items-center justify-center rounded-full bg-white text-[#141A21] ring-1 ring-black/[0.08] transition hover:bg-[#F5C242] hover:ring-[#F5C242] dark:bg-[#141B23] dark:text-white dark:ring-white/10 dark:hover:bg-[#F5C242] dark:hover:text-[#141A21]"
                      >
                        <Plus className="size-3.5" />
                      </button>
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  onClick={handleAdd}
                  disabled={remainingStock <= 0 || busy}
                  className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-[#F5C242] px-5 py-3 text-sm font-bold text-[#141A21] transition hover:bg-[#F7CE5B] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {busy ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <ShoppingCart className="size-4" />
                  )}
                  {rawStock <= 0
                    ? 'Stok Habis'
                    : remainingStock <= 0
                      ? 'Maksimal di Keranjang'
                      : `Tambah (${formatRupiah(price * qty)})`}
                </button>

                <a
                  href={waLink(
                    `Halo ${BRAND_NAME}, saya ingin menanyakan ketersediaan ${product.name}.`,
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex w-full items-center justify-center gap-2 rounded-full border border-black/[0.1] px-5 py-2.5 text-xs font-semibold text-[#141A21] transition hover:bg-black/[0.04] dark:border-white/[0.12] dark:text-white dark:hover:bg-white/[0.06]"
                >
                  <FaWhatsapp className="size-4" /> Tanya via WhatsApp
                </a>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}