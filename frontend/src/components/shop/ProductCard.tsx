'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import { Eye, Heart, ImageOff, Loader2, Minus, Plus } from 'lucide-react';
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
  index = 0,
}: {
  product: Product;
  onView: (p: Product) => void;
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
  layout?: 'grid' | 'list';
  index?: number;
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
        initial={{ opacity: 0, y: 12 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.08 }}
        transition={{ duration: 0.32, delay: Math.min(index * 0.03, 0.2), ease: [0.22, 1, 0.36, 1] }}
        className="group flex items-center gap-3.5 rounded-2xl border border-black/[0.07] bg-white p-3 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.06)] transition-[border-color,box-shadow] duration-200 hover:border-[#F5C242]/60 hover:shadow-[0_12px_28px_-10px_rgba(15,23,42,0.12)] dark:border-white/[0.08] dark:bg-[#171F28] dark:shadow-[0_4px_16px_-6px_rgba(0,0,0,0.4)] dark:hover:border-[#F5C242]/50 sm:gap-4 sm:p-4"
      >
        <div
          onClick={() => onView(product)}
          className="relative size-22 shrink-0 cursor-pointer overflow-hidden rounded-xl bg-[#F7F8FA] dark:bg-[#111820] sm:size-24"
        >
          {product.image_url && !broken ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={product.image_url}
              alt={product.name}
              loading="lazy"
              referrerPolicy="no-referrer"
              onError={() => setBroken(true)}
              className={`size-full object-cover transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.05] ${soldOut ? 'grayscale' : ''}`}
            />
          ) : (
            <div className="grid size-full place-items-center text-slate-400">
              <ImageOff className="size-7" />
            </div>
          )}
          {soldOut && (
            <span className="absolute inset-0 grid place-items-center bg-slate-950/60 text-[10px] font-bold text-white">
              Habis
            </span>
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[10px] font-semibold uppercase tracking-[0.08em] text-slate-500 dark:text-slate-400">
              {product.category}
            </span>
            {badge && (
              <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${badge.className}`}>
                {badge.label}
              </span>
            )}
          </div>

          <h3
            onClick={() => onView(product)}
            className="mt-0.5 line-clamp-1 cursor-pointer font-display text-sm font-semibold text-[#141A21] transition-colors hover:text-[#B8890D] dark:text-slate-100 dark:hover:text-[#F5C242] sm:text-base"
          >
            {product.name}
          </h3>

          <div className="mt-1 flex flex-wrap items-baseline gap-x-2">
            <span className="font-mono text-base font-bold tabular-nums text-[#141A21] dark:text-white">
              {formatRupiah(product.price)}
              <span className="ml-1 text-[11px] font-normal text-slate-500 dark:text-slate-400">/{product.unit}</span>
            </span>
            {!soldOut && (
              <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                <span className={`size-1.5 rounded-full ${stock.dotClass}`} aria-hidden="true" />
                <span className="tabular-nums">Sisa {product.stock}</span>
              </span>
            )}
          </div>
        </div>

        <div className="flex shrink-0 flex-col items-end gap-2">
          {onToggleFavorite && (
            <button
              type="button"
              onClick={onToggleFavorite}
              aria-label={isFavorite ? `Hapus ${product.name} dari favorit` : `Simpan ${product.name} ke favorit`}
              className={`flex size-8 cursor-pointer items-center justify-center rounded-full border transition-colors ${
                isFavorite
                  ? 'border-rose-500/30 bg-rose-500 text-white'
                  : 'border-black/[0.08] bg-[#F7F8FA] text-slate-500 hover:text-rose-500 dark:border-white/10 dark:bg-[#111820] dark:text-slate-300'
              }`}
            >
              <Heart size={14} className={isFavorite ? 'fill-current' : ''} />
            </button>
          )}

          {qtyInCart > 0 && !soldOut ? (
            <div className="flex h-9 items-center justify-between gap-1 rounded-xl border border-[#F5C242]/60 bg-[#F5C242]/12 p-1">
              <button
                type="button"
                disabled={busy}
                onClick={() => handleStep(-1)}
                aria-label="Kurangi jumlah"
                className="flex size-7 cursor-pointer items-center justify-center rounded-lg bg-white text-[#141A21] shadow-2xs transition-colors hover:bg-[#F5C242] dark:bg-[#141B22] dark:text-white dark:hover:bg-[#F5C242] dark:hover:text-[#141A21]"
              >
                <Minus className="size-3.5" />
              </button>
              <span className="min-w-6 text-center font-mono text-xs font-bold tabular-nums text-[#141A21] dark:text-white">
                {qtyInCart}
              </span>
              <button
                type="button"
                disabled={busy || qtyInCart >= product.stock}
                onClick={() => handleStep(1)}
                aria-label="Tambah jumlah"
                className="flex size-7 cursor-pointer items-center justify-center rounded-lg bg-white text-[#141A21] shadow-2xs transition-colors hover:bg-[#F5C242] disabled:opacity-40 dark:bg-[#141B22] dark:text-white dark:hover:bg-[#F5C242] dark:hover:text-[#141A21]"
              >
                <Plus className="size-3.5" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleAdd}
              disabled={soldOut || busy}
              className="inline-flex h-9 cursor-pointer items-center justify-center gap-1 rounded-xl bg-[#F5C242] px-3.5 text-xs font-semibold text-[#141A21] transition-colors hover:bg-[#E8B32E] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {busy ? <Loader2 className="size-3.5 animate-spin" /> : !soldOut && <Plus className="size-3.5" />}
              <span>{soldOut ? 'Habis' : 'Keranjang'}</span>
            </button>
          )}
        </div>
      </motion.article>
    );
  }

  // Mode Grid Kartu (Default)
  return (
    <motion.article
      initial={{ opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.08 }}
      transition={{ duration: 0.42, delay: Math.min(index * 0.04, 0.24), ease: [0.22, 1, 0.36, 1] }}
      className="group relative flex h-full flex-col overflow-hidden rounded-2xl border border-black/[0.07] bg-white shadow-[0_2px_12px_-4px_rgba(15,23,42,0.06)] transition-[transform,border-color,box-shadow] duration-300 hover:-translate-y-1 hover:border-[#F5C242]/60 hover:shadow-[0_14px_34px_-10px_rgba(15,23,42,0.14)] dark:border-white/[0.08] dark:bg-[#171F28] dark:shadow-[0_4px_16px_-6px_rgba(0,0,0,0.4)] dark:hover:border-[#F5C242]/50 dark:hover:shadow-[0_16px_38px_-10px_rgba(0,0,0,0.6)]"
    >
      {/* Area Gambar (Bersih tanpa gerigi receipt) */}
      <div
        onClick={() => onView(product)}
        className="relative aspect-[4/3] w-full cursor-pointer overflow-hidden bg-[#F7F8FA] dark:bg-[#111820]"
      >
        {product.image_url && !broken ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={product.image_url}
            alt={product.name}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setBroken(true)}
            className={`size-full object-cover transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.05] ${soldOut ? 'grayscale' : ''}`}
          />
        ) : (
          <div className="grid size-full place-items-center text-slate-400">
            <ImageOff className="size-10" />
          </div>
        )}

        {badge && (
          <span
            className={`absolute left-2.5 top-2.5 rounded-full px-2.5 py-1 text-[10px] font-bold tracking-wide ${badge.className}`}
          >
            {badge.label}
          </span>
        )}

        {soldOut && (
          <span className="absolute inset-0 grid place-items-center bg-slate-950/55 text-xs font-bold tracking-wide text-white backdrop-blur-[1px] sm:text-sm">
            Stok Habis
          </span>
        )}

        {/* Tombol Favorit & Quick View (Frosted Glass) */}
        <div
          onClick={(e) => e.stopPropagation()}
          className="absolute right-2.5 top-2.5 flex flex-col gap-1.5"
        >
          {onToggleFavorite && (
            <button
              type="button"
              onClick={onToggleFavorite}
              aria-label={isFavorite ? `Hapus ${product.name} dari favorit` : `Simpan ${product.name} ke favorit`}
              className={`flex size-8 cursor-pointer items-center justify-center rounded-full shadow-xs backdrop-blur-md transition-colors ${
                isFavorite
                  ? 'bg-rose-500 text-white'
                  : 'bg-white/88 text-slate-600 hover:text-rose-500 dark:bg-slate-900/75 dark:text-slate-200 dark:hover:text-rose-400'
              }`}
            >
              <Heart size={15} className={isFavorite ? 'fill-current' : ''} />
            </button>
          )}
          <button
            type="button"
            onClick={() => onView(product)}
            aria-label={`Lihat detail ${product.name}`}
            className="flex size-8 cursor-pointer items-center justify-center rounded-full bg-white/88 text-slate-600 shadow-xs backdrop-blur-md transition-[opacity,color] duration-200 hover:text-[#141A21] dark:bg-slate-900/75 dark:text-slate-200 dark:hover:text-white sm:opacity-0 sm:group-hover:opacity-100"
          >
            <Eye size={15} />
          </button>
        </div>
      </div>

      {/* Area Info */}
      <div className="flex flex-1 flex-col p-3.5 sm:p-4">
        <span className="text-[10px] font-semibold uppercase tracking-[0.08em] text-slate-500 dark:text-slate-400">
          {product.category}
        </span>

        <h3
          onClick={() => onView(product)}
          className="mt-1 line-clamp-2 min-h-[2.45rem] cursor-pointer font-display text-[13.5px] font-semibold leading-snug text-[#141A21] transition-colors hover:text-[#B8890D] dark:text-slate-100 dark:hover:text-[#F5C242] sm:text-[15px]"
        >
          {product.name}
        </h3>

        <div className="mt-2 flex items-baseline gap-1">
          <span className="font-mono text-base font-bold tracking-tight tabular-nums text-[#141A21] dark:text-white sm:text-[18px]">
            {formatRupiah(product.price)}
          </span>
          <span className="text-[11px] font-normal text-slate-500 dark:text-slate-400">/{product.unit}</span>
        </div>

        <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[10px] font-semibold ${stock.className}`}>
            <span className={`size-1.5 rounded-full ${stock.dotClass}`} aria-hidden="true" />
            {stock.label}
          </span>
          {!soldOut && (
            <span className="text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
              Sisa {product.stock}
            </span>
          )}
        </div>

        {/* Aksi Bawah */}
        <div className="mt-auto pt-3">
          {qtyInCart > 0 && !soldOut ? (
            <div className="flex h-10 items-center justify-between rounded-xl border border-[#F5C242]/60 bg-[#F5C242]/12 p-1">
              <button
                type="button"
                disabled={busy}
                onClick={() => handleStep(-1)}
                aria-label="Kurangi jumlah"
                className="flex size-8 cursor-pointer items-center justify-center rounded-lg bg-white text-[#141A21] shadow-2xs transition-colors hover:bg-[#F5C242] dark:bg-[#141B22] dark:text-white dark:hover:bg-[#F5C242] dark:hover:text-[#141A21]"
              >
                <Minus className="size-4" />
              </button>
              <span className="font-mono text-xs font-bold tabular-nums text-[#141A21] dark:text-white sm:text-sm">
                {qtyInCart}
              </span>
              <button
                type="button"
                disabled={busy || qtyInCart >= product.stock}
                onClick={() => handleStep(1)}
                aria-label="Tambah jumlah"
                className="flex size-8 cursor-pointer items-center justify-center rounded-lg bg-white text-[#141A21] shadow-2xs transition-colors hover:bg-[#F5C242] disabled:opacity-40 dark:bg-[#141B22] dark:text-white dark:hover:bg-[#F5C242] dark:hover:text-[#141A21]"
              >
                <Plus className="size-4" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleAdd}
              disabled={soldOut || busy}
              className="flex h-10 w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#F5C242] text-xs font-semibold text-[#141A21] transition-colors hover:bg-[#E8B32E] disabled:cursor-not-allowed disabled:opacity-50 sm:text-sm"
            >
              {busy ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                !soldOut && <Plus className="size-4 shrink-0" />
              )}
              <span>{soldOut ? 'Stok Habis' : 'Keranjang'}</span>
            </button>
          )}
        </div>
      </div>
    </motion.article>
  );
}
