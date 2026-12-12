'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import { Eye, Heart, ImageOff, Loader2, ShoppingCart } from 'lucide-react';
import { useCart } from '@/components/providers/CartProvider';
import { formatRupiah } from '@/lib/format';
import { BADGES, stockInfo } from '@/lib/product';
import type { Product } from '@/lib/types';

export function ProductCard({
  product,
  onView,
  isFavorite = false,
  onToggleFavorite,
}: {
  product: Product;
  onView: (p: Product) => void;
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
}) {
  const { addItem } = useCart();
  const [busy, setBusy] = useState(false);
  const [broken, setBroken] = useState(false);
  const soldOut = product.stock <= 0;
  const stock = stockInfo(product.stock);
  const badge = product.badge ? BADGES[product.badge] : null;

  async function handleAdd() {
    setBusy(true);
    await addItem(product);
    setBusy(false);
  }

  return (
    <motion.article
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35 }}
      className="group relative flex flex-col overflow-hidden rounded-2xl bg-surface shadow-soft ring-1 ring-line transition-shadow hover:shadow-soft-lg"
    >
      <div className="receipt-edge-bottom relative aspect-4/3 w-full overflow-hidden bg-warung-paper-dim">
        {product.image_url && !broken ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={product.image_url}
            alt={product.name}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setBroken(true)}
            className={`size-full object-cover transition-transform duration-500 group-hover:scale-105 ${soldOut ? 'grayscale' : ''}`}
          />
        ) : (
          <div className="grid size-full place-items-center text-warung-gray/50">
            <ImageOff className="size-10" />
          </div>
        )}
        {badge && (
          <span className={`price-tag-notch absolute left-0 top-3 px-3 py-1 text-xs font-semibold ${badge.className}`}>
            {badge.label}
          </span>
        )}
        {soldOut && (
          <span className="absolute inset-0 grid place-items-center bg-black/45 text-sm font-semibold text-white">
            Stok Habis
          </span>
        )}

        <div className="absolute right-3 top-3 flex flex-col gap-1.5">
          {onToggleFavorite && (
            <button
              type="button"
              onClick={onToggleFavorite}
              aria-label={isFavorite ? `Hapus ${product.name} dari favorit` : `Simpan ${product.name} ke favorit`}
              className={`flex size-9 items-center justify-center rounded-full shadow-soft transition ${
                isFavorite
                  ? 'bg-rose-600 text-white'
                  : 'bg-white/90 text-warung-gray hover:text-rose-600'
              }`}
            >
              <Heart size={16} className={isFavorite ? 'fill-current' : ''} />
            </button>
          )}
          <button
            type="button"
            onClick={() => onView(product)}
            aria-label={`Lihat detail ${product.name}`}
            className="flex size-9 items-center justify-center rounded-full bg-white/90 text-warung-green shadow-soft transition-opacity duration-300 sm:opacity-0 sm:group-hover:opacity-100"
          >
            <Eye size={16} />
          </button>
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-2 p-3.5 pt-4 sm:p-4">
        <span className="font-mono text-[11px] uppercase tracking-wide text-warung-gray">{product.category}</span>
        <h3 className="line-clamp-2 font-display text-sm font-semibold leading-snug text-warung-ink sm:text-base">
          {product.name}
        </h3>
        <span className="font-mono text-base font-bold text-brand sm:text-lg">
          {formatRupiah(product.price)}
          <span className="ml-1 text-xs font-normal text-warung-gray">/{product.unit}</span>
        </span>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className={`w-fit rounded-full px-2.5 py-1 text-[11px] font-medium ${stock.className}`}>
            {stock.label}
          </span>
          {!soldOut && (
            <span className="text-xs text-warung-gray">
              Sisa stok: {product.stock} {product.unit}
            </span>
          )}
        </div>
        <button onClick={handleAdd} disabled={soldOut || busy} className="btn-primary mt-auto w-full px-3!">
          {busy ? <Loader2 className="size-4 animate-spin" /> : <ShoppingCart className="size-4" />}
          <span className="sm:hidden">Tambah</span>
          <span className="hidden sm:inline">Tambah ke Keranjang</span>
        </button>
      </div>
    </motion.article>
  );
}