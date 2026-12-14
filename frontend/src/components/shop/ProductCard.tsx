'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import { Eye, Heart, ImageOff, Loader2, Minus, Plus, ShoppingCart } from 'lucide-react';
import { useCart } from '@/components/providers/CartProvider';
import { formatRupiah } from '@/lib/format';
import { BADGES, stockInfo } from '@/lib/product';
import type { Product } from '@/lib/types';

export function ProductCard({
  product,
  onView,
  isFavorite = false,
  onToggleFavorite,
  layout = 'grid',
}: {
  product: Product;
  onView: (p: Product) => void;
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
  layout?: 'grid' | 'list';
}) {
  const { items, addItem, setQuantity, removeItem } = useCart();
  const [busy, setBusy] = useState(false);
  const [broken, setBroken] = useState(false);

  const soldOut = product.stock <= 0;
  const stock = stockInfo(product.stock);
  const badge = product.badge ? BADGES[product.badge] : null;

  // Cari item di keranjang berdasarkan product_id atau product.id
  const cartItem = items.find((i) => i.product_id === product.id || i.product.id === product.id);
  const qtyInCart = cartItem?.quantity ?? 0;

  async function handleAdd() {
    if (soldOut || busy) return;
    setBusy(true);
    await addItem(product, 1);
    setBusy(false);
  }

  async function handleStep(delta: number) {
    if (!cartItem || busy) return;
    setBusy(true);
    const nextQty = qtyInCart + delta;
    if (nextQty <= 0) {
      await removeItem(cartItem.id);
    } else {
      await setQuantity(cartItem.id, nextQty);
    }
    setBusy(false);
  }

  // Mode List Ringkas (Horizontal)
  if (layout === 'list') {
    return (
      <motion.article
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        className="group flex items-center gap-3.5 rounded-2xl border border-line bg-surface p-3 shadow-soft transition hover:border-warung-green/40 hover:shadow-soft-lg sm:gap-4 sm:p-4"
      >
        <div
          onClick={() => onView(product)}
          className="relative size-22 shrink-0 cursor-pointer overflow-hidden rounded-xl bg-warung-paper-dim sm:size-24"
        >
          {product.image_url && !broken ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={product.image_url}
              alt={product.name}
              loading="lazy"
              referrerPolicy="no-referrer"
              onError={() => setBroken(true)}
              className={`size-full object-cover transition duration-300 group-hover:scale-105 ${soldOut ? 'grayscale' : ''}`}
            />
          ) : (
            <div className="grid size-full place-items-center text-warung-gray/50">
              <ImageOff className="size-7" />
            </div>
          )}
          {soldOut && (
            <span className="absolute inset-0 grid place-items-center bg-black/55 text-[10px] font-bold text-white">
              Habis
            </span>
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="font-mono text-[10px] uppercase tracking-wider text-warung-gray">
              {product.category}
            </span>
            {badge && (
              <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${badge.className}`}>
                {badge.label}
              </span>
            )}
          </div>

          <h3
            onClick={() => onView(product)}
            className="mt-0.5 line-clamp-1 cursor-pointer font-display text-sm font-bold text-warung-ink hover:text-brand sm:text-base"
          >
            {product.name}
          </h3>

          <div className="mt-1 flex flex-wrap items-baseline gap-x-2">
            <span className="font-mono text-base font-extrabold text-brand">
              {formatRupiah(product.price)}
              <span className="ml-0.5 text-xs font-normal text-warung-gray">/{product.unit}</span>
            </span>
            {!soldOut && (
              <span className="text-[11px] text-warung-gray">
                · Stok {product.stock} {product.unit}
              </span>
            )}
          </div>
        </div>

        <div className="flex shrink-0 flex-col items-end gap-2">
          {onToggleFavorite && (
            <button
              type="button"
              onClick={onToggleFavorite}
              aria-label="Favorit"
              className={`flex size-8 cursor-pointer items-center justify-center rounded-full border border-line transition ${
                isFavorite ? 'border-rose-500/30 bg-rose-500/10 text-rose-500' : 'text-warung-gray hover:text-rose-500'
              }`}
            >
              <Heart size={14} className={isFavorite ? 'fill-current' : ''} />
            </button>
          )}

          {qtyInCart > 0 && !soldOut ? (
            <div className="inline-flex items-center rounded-xl border border-warung-green/30 bg-warung-green/10 p-0.5">
              <button
                type="button"
                disabled={busy}
                onClick={() => handleStep(-1)}
                className="flex size-7 cursor-pointer items-center justify-center rounded-lg bg-surface text-warung-ink hover:bg-warung-green hover:text-white"
              >
                <Minus className="size-3.5" />
              </button>
              <span className="min-w-7 text-center font-mono text-xs font-bold text-warung-ink">{qtyInCart}</span>
              <button
                type="button"
                disabled={busy || qtyInCart >= product.stock}
                onClick={() => handleStep(1)}
                className="flex size-7 cursor-pointer items-center justify-center rounded-lg bg-surface text-warung-ink hover:bg-warung-green hover:text-white disabled:opacity-40"
              >
                <Plus className="size-3.5" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleAdd}
              disabled={soldOut || busy}
              className="btn-primary cursor-pointer px-3! py-2! text-xs"
            >
              {busy ? <Loader2 className="size-3.5 animate-spin" /> : <ShoppingCart className="size-3.5" />}
              <span>{soldOut ? 'Habis' : 'Tambah'}</span>
            </button>
          )}
        </div>
      </motion.article>
    );
  }

  // Mode Grid Kartu (Default)
  return (
    <motion.article
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className="group relative flex flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-soft transition-all hover:-translate-y-0.5 hover:border-warung-green/40 hover:shadow-soft-lg"
    >
      {/* Gambar Produk */}
      <div
        onClick={() => onView(product)}
        className="receipt-edge-bottom relative aspect-4/3 w-full cursor-pointer overflow-hidden bg-warung-paper-dim"
      >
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
          <span className="absolute inset-0 grid place-items-center bg-black/50 text-sm font-bold text-white backdrop-blur-[1px]">
            Stok Habis
          </span>
        )}

        {/* Tombol Favorit & Quick View */}
        <div
          onClick={(e) => e.stopPropagation()}
          className="absolute right-2.5 top-2.5 flex flex-col gap-1.5"
        >
          {onToggleFavorite && (
            <button
              type="button"
              onClick={onToggleFavorite}
              aria-label={isFavorite ? `Hapus ${product.name} dari favorit` : `Simpan ${product.name} ke favorit`}
              className={`flex size-9 cursor-pointer items-center justify-center rounded-full shadow-soft transition ${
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
            className="flex size-9 cursor-pointer items-center justify-center rounded-full bg-white/90 text-warung-green shadow-soft transition-opacity duration-300 sm:opacity-0 sm:group-hover:opacity-100"
          >
            <Eye size={16} />
          </button>
        </div>
      </div>

      {/* Konten Kartu */}
      <div className="flex flex-1 flex-col gap-2 p-3.5 pt-4 sm:p-4">
        <span className="font-mono text-[11px] uppercase tracking-wide text-warung-gray">{product.category}</span>

        <h3
          onClick={() => onView(product)}
          className="line-clamp-2 cursor-pointer font-display text-sm font-semibold leading-snug text-warung-ink transition-colors hover:text-brand sm:text-base"
        >
          {product.name}
        </h3>

        <div className="mt-0.5">
          <span className="font-mono text-base font-extrabold text-brand sm:text-lg">
            {formatRupiah(product.price)}
          </span>
          <span className="ml-1 text-xs font-normal text-warung-gray">/{product.unit}</span>
        </div>

        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className={`w-fit rounded-full px-2.5 py-0.5 text-[11px] font-medium ${stock.className}`}>
            {stock.label}
          </span>
          {!soldOut && (
            <span className="text-xs text-warung-gray">
              Sisa: {product.stock} {product.unit}
            </span>
          )}
        </div>

        {/* Tombol Keranjang atau Stepper Qty Langsung */}
        <div className="mt-auto pt-2">
          {qtyInCart > 0 && !soldOut ? (
            <div className="flex items-center justify-between rounded-xl border border-warung-green/35 bg-warung-green/10 p-1">
              <button
                type="button"
                disabled={busy}
                onClick={() => handleStep(-1)}
                aria-label="Kurangi jumlah"
                className="flex size-8 cursor-pointer items-center justify-center rounded-lg bg-surface text-warung-ink shadow-2xs transition hover:bg-warung-green hover:text-white"
              >
                <Minus className="size-4" />
              </button>
              <span className="font-mono text-xs font-bold text-warung-ink sm:text-sm">
                {qtyInCart} {product.unit}
              </span>
              <button
                type="button"
                disabled={busy || qtyInCart >= product.stock}
                onClick={() => handleStep(1)}
                aria-label="Tambah jumlah"
                className="flex size-8 cursor-pointer items-center justify-center rounded-lg bg-surface text-warung-ink shadow-2xs transition hover:bg-warung-green hover:text-white disabled:opacity-40"
              >
                <Plus className="size-4" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleAdd}
              disabled={soldOut || busy}
              className="btn-primary w-full cursor-pointer px-3!"
            >
              {busy ? <Loader2 className="size-4 animate-spin" /> : <ShoppingCart className="size-4" />}
              <span className="sm:hidden">Tambah</span>
              <span className="hidden sm:inline">Tambah ke Keranjang</span>
            </button>
          )}
        </div>
      </div>
    </motion.article>
  );
}