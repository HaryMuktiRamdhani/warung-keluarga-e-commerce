'use client';

import { useEffect, useRef, useState } from 'react';
import { Heart, Minus, Package, Plus } from 'lucide-react';
import { useCart } from '@/components/providers/CartProvider';
import { useToast } from '@/components/providers/ToastProvider';
import { flyFromCart, flyToCart } from '@/lib/flyToCart';
import { formatRupiah } from '@/lib/format';
import type { Product } from '@/lib/types';

export interface ProductCardProps {
  product: Product;
  index?: number;
  layout?: 'grid' | 'list';
  onView?: (product: Product) => void;
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
}

type ExtendedProduct = Omit<Product, 'badge'> & {
  image_url?: string | null;
  unit?: string | null;
  price?: number | null;
  is_best_seller?: boolean | null;
  is_bestseller?: boolean | null;
  is_featured?: boolean | null;
  sold_count?: number | null;
  badge?: string | null;
};

export function ProductCard({
  product,
  layout = 'grid',
  onView,
  isFavorite = false,
  onToggleFavorite,
}: ProductCardProps) {
  const { items, addItem, setQuantity, removeItem } = useCart();
  const toast = useToast();

  const imgRef = useRef<HTMLImageElement | null>(null);
  const mediaBoxRef = useRef<HTMLButtonElement | null>(null);
  const addingRef = useRef<boolean>(false);
  const [imgError, setImgError] = useState(false);

  const ext = product as ExtendedProduct;
  const imageUrl = ext.image_url?.trim() || null;
  const unitLabel = ext.unit?.trim() || 'pcs';
  const price = Number(ext.price ?? 0);
  const stock = Number(product.stock ?? 0);
  const isOutOfStock = stock <= 0;
  const isLowStock = stock > 0 && stock <= 5;
  const badgeText = (ext.badge ?? '').toLowerCase();
  const isBestSeller = Boolean(
    ext.is_best_seller ||
      ext.is_bestseller ||
      ext.is_featured ||
      badgeText === 'terlaris' ||
      badgeText === 'best_seller' ||
      badgeText === 'laris' ||
      (ext.sold_count ?? 0) >= 5,
  );

  const cartItem = items.find((it) => it.product_id === product.id);
  const qty = cartItem?.quantity ?? 0;

  const qtyRef = useRef<number>(qty);

  useEffect(() => {
    setImgError(false);
  }, [imageUrl]);

  useEffect(() => {
    qtyRef.current = qty;
  }, [qty]);

  async function handleAdd(e: React.MouseEvent<HTMLButtonElement>) {
    e.stopPropagation();
    if (isOutOfStock || addingRef.current) return;

    const triggerBtn = e.currentTarget;
    addingRef.current = true;
    try {
      const ok = await addItem(product, 1);
      if (ok) {
        flyToCart({
          sourceEl: imgRef.current ?? mediaBoxRef.current,
          fallbackEl: triggerBtn,
          imageSrc: !imgError ? imageUrl : null,
          duration: 620,
        });
      }
    } finally {
      addingRef.current = false;
    }
  }

  function handleIncrement(e: React.MouseEvent<HTMLButtonElement>) {
    e.stopPropagation();
    if (!cartItem) return;

    const triggerBtn = e.currentTarget;
    const currentQty = qtyRef.current;

    if (currentQty >= stock) {
      toast.info(`Stok ${product.name} maksimal (${stock} ${unitLabel})`);
      return;
    }

    const nextQty = currentQty + 1;
    qtyRef.current = nextQty;

    flyToCart({
      sourceEl: imgRef.current ?? mediaBoxRef.current,
      fallbackEl: triggerBtn,
      imageSrc: !imgError ? imageUrl : null,
      duration: 600,
    });

    void setQuantity(cartItem.id, nextQty);
  }

  function handleDecrement(e: React.MouseEvent<HTMLButtonElement>) {
    e.stopPropagation();
    if (!cartItem) return;

    const triggerBtn = e.currentTarget;
    const currentQty = qtyRef.current;
    if (currentQty <= 0) return;

    const nextQty = currentQty - 1;
    qtyRef.current = nextQty;

    flyFromCart({
      destEl: imgRef.current ?? mediaBoxRef.current,
      pulseEl: mediaBoxRef.current,
      fallbackEl: triggerBtn,
      imageSrc: !imgError ? imageUrl : null,
      duration: 600,
    });

    if (nextQty <= 0) {
      void removeItem(cartItem.id);
    } else {
      void setQuantity(cartItem.id, nextQty);
    }
  }

  function handleView() {
    onView?.(product);
  }

  // Hanya 1 badge foto agar bersih (info sisa stok cukup ditampilkan di baris meta bawah)
  const mediaBadge = isOutOfStock
    ? {
        label: 'Habis',
        className: 'bg-[#141A21]/85 text-white backdrop-blur-xs',
      }
    : isBestSeller
      ? {
          label: 'Terlaris',
          className: 'bg-[#F5C242] text-[#141A21]',
        }
      : null;

  const stockDotClass = isOutOfStock
    ? 'bg-slate-400'
    : isLowStock
      ? 'bg-amber-500'
      : 'bg-emerald-500';

  const stockTextClass = isOutOfStock
    ? 'text-slate-400 dark:text-slate-500'
    : isLowStock
      ? 'text-amber-600 dark:text-amber-400'
      : 'text-slate-500 dark:text-slate-400';

  const stockLabel = isOutOfStock
    ? 'Habis'
    : isLowStock
      ? `Sisa ${stock}`
      : `Stok ${stock}`;

  /* ==================== MODE LIST (Ringkas Horizontal) ==================== */
  if (layout === 'list') {
    return (
      <article className="group flex items-center gap-3.5 overflow-hidden rounded-2xl border border-black/[0.06] bg-white p-2.5 transition-all duration-200 hover:border-black/[0.14] hover:shadow-[0_10px_30px_-16px_rgba(0,0,0,0.2)] dark:border-white/[0.07] dark:bg-[#141B23] dark:hover:border-white/[0.16] sm:p-3">
        <button
          ref={mediaBoxRef}
          type="button"
          onClick={handleView}
          aria-label={`Lihat detail ${product.name}`}
          className="relative size-22 shrink-0 cursor-pointer overflow-hidden rounded-xl border border-black/[0.05] bg-white p-2 sm:size-24"
        >
          {imageUrl && !imgError ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              ref={imgRef}
              src={imageUrl}
              alt={product.name}
              loading="lazy"
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className={`size-full object-contain transition-transform duration-300 ease-out motion-safe:group-hover:scale-105 ${
                isOutOfStock ? 'opacity-45 grayscale' : ''
              }`}
            />
          ) : (
            <span className="grid size-full place-items-center text-slate-300">
              <Package className="size-7" />
            </span>
          )}
          {mediaBadge && (
            <span
              className={`pointer-events-none absolute left-1.5 top-1.5 rounded-full px-1.5 py-0.5 text-[9px] font-bold leading-none ${mediaBadge.className}`}
            >
              {mediaBadge.label}
            </span>
          )}
        </button>

        <div className="min-w-0 flex-1 py-0.5">
          <div className="flex items-start justify-between gap-2">
            <button
              type="button"
              onClick={handleView}
              className="line-clamp-2 cursor-pointer text-left font-display text-sm font-semibold leading-snug text-[#141A21] transition-colors group-hover:text-[#A87600] dark:text-white dark:group-hover:text-[#F5C242]"
            >
              {product.name}
            </button>
            {onToggleFavorite && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleFavorite();
                }}
                aria-label={isFavorite ? 'Hapus dari favorit' : 'Simpan ke favorit'}
                className={`grid size-7.5 shrink-0 cursor-pointer place-items-center rounded-full border transition active:scale-90 ${
                  isFavorite
                    ? 'border-rose-500/25 bg-rose-500/10 text-rose-500 dark:bg-rose-500/15'
                    : 'border-black/[0.08] bg-transparent text-slate-400 hover:border-rose-500/25 hover:text-rose-500 dark:border-white/[0.1] dark:text-slate-400'
                }`}
              >
                <Heart className={`size-3.5 ${isFavorite ? 'fill-current' : ''}`} />
              </button>
            )}
          </div>

          <div className="mt-1 flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
            <span className="truncate">{unitLabel}</span>
            <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
              ·
            </span>
            <span className={`inline-flex items-center gap-1 font-medium ${stockTextClass}`}>
              <span className={`size-1.5 rounded-full ${stockDotClass}`} />
              {stockLabel}
            </span>
          </div>

          <div className="mt-2.5 flex items-center justify-between gap-2">
            <p className="truncate font-mono text-sm font-bold tabular-nums text-[#141A21] dark:text-white sm:text-[15px]">
              {formatRupiah(price)}
            </p>

            {isOutOfStock ? (
              <span className="rounded-full bg-black/[0.05] px-3 py-1.5 text-[11px] font-semibold text-slate-400 dark:bg-white/[0.06] dark:text-slate-500">
                Habis
              </span>
            ) : qty > 0 ? (
              <div className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full bg-[#F5C242] p-0.5 text-[#141A21]">
                <button
                  type="button"
                  onClick={handleDecrement}
                  aria-label={`Kurangi jumlah ${product.name}`}
                  className="grid size-7 cursor-pointer place-items-center rounded-full transition hover:bg-black/10 active:scale-90"
                >
                  <Minus className="size-3.5 stroke-[2.5]" />
                </button>
                <span className="min-w-5 text-center font-mono text-xs font-bold tabular-nums">
                  {qty}
                </span>
                <button
                  type="button"
                  onClick={handleIncrement}
                  aria-label={`Tambah jumlah ${product.name}`}
                  className="grid size-7 cursor-pointer place-items-center rounded-full transition hover:bg-black/10 active:scale-90"
                >
                  <Plus className="size-3.5 stroke-[2.5]" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleAdd}
                aria-label={`Tambah ${product.name} ke keranjang`}
                className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1 rounded-full bg-[#F5C242] px-3.5 text-xs font-bold text-[#141A21] transition hover:bg-[#F7CE5B] active:scale-95"
              >
                <Plus className="size-3.5 stroke-[2.5]" />
                Tambah
              </button>
            )}
          </div>
        </div>
      </article>
    );
  }

  /* ==================== MODE GRID (Full-Bleed Bersih Ala Home) ==================== */
  return (
    <article className="group flex h-full flex-col overflow-hidden rounded-2xl border border-black/[0.06] bg-white transition-all duration-200 hover:-translate-y-0.5 hover:border-black/[0.14] hover:shadow-[0_14px_34px_-18px_rgba(0,0,0,0.22)] dark:border-white/[0.07] dark:bg-[#141B23] dark:hover:border-white/[0.16] dark:hover:shadow-[0_18px_40px_-20px_rgba(0,0,0,0.65)]">
      {/* Area Gambar Full-Bleed Bersih — tanpa kotak-di-dalam-kotak */}
      <div className="relative overflow-hidden border-b border-black/[0.05] bg-white dark:border-white/[0.06]">
        <button
          ref={mediaBoxRef}
          type="button"
          onClick={handleView}
          aria-label={`Lihat detail ${product.name}`}
          className="relative block aspect-square w-full cursor-pointer p-3.5 sm:p-4"
        >
          {imageUrl && !imgError ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              ref={imgRef}
              src={imageUrl}
              alt={product.name}
              loading="lazy"
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className={`size-full object-contain transition-transform duration-300 ease-out motion-safe:group-hover:scale-[1.05] ${
                isOutOfStock ? 'opacity-45 grayscale' : ''
              }`}
            />
          ) : (
            <span className="grid size-full place-items-center text-slate-300">
              <Package className="size-10" />
            </span>
          )}
        </button>

        {/* Badge Minimalis Kiri Atas (hanya Habis / Terlaris) */}
        {mediaBadge && (
          <span
            className={`pointer-events-none absolute left-2.5 top-2.5 rounded-full px-2.5 py-0.5 text-[10px] font-bold leading-tight tracking-wide ${mediaBadge.className}`}
          >
            {mediaBadge.label}
          </span>
        )}

        {/* Tombol Favorit Frosted Halus Kanan Atas */}
        {onToggleFavorite && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleFavorite();
            }}
            aria-label={isFavorite ? 'Hapus dari favorit' : 'Simpan ke favorit'}
            className={`absolute right-2.5 top-2.5 grid size-8 cursor-pointer place-items-center rounded-full backdrop-blur-xs transition active:scale-90 ${
              isFavorite
                ? 'bg-white/95 text-rose-500 ring-1 ring-rose-500/25 shadow-xs'
                : 'bg-white/85 text-slate-400 ring-1 ring-black/[0.08] hover:text-rose-500'
            }`}
          >
            <Heart className={`size-3.5 ${isFavorite ? 'fill-current' : ''}`} />
          </button>
        )}
      </div>

      {/* Info Produk Ringkas */}
      <div className="flex flex-1 flex-col p-3 sm:p-3.5">
        <button
          type="button"
          onClick={handleView}
          className="line-clamp-2 min-h-[2.5em] cursor-pointer text-left font-display text-[13px] font-semibold leading-snug text-[#141A21] transition-colors group-hover:text-[#A87600] dark:text-white dark:group-hover:text-[#F5C242] sm:text-sm"
        >
          {product.name}
        </button>

        {/* Meta Satu Baris: Satuan · Stok */}
        <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
          <span className="truncate">{unitLabel}</span>
          <span className={`inline-flex shrink-0 items-center gap-1 font-medium ${stockTextClass}`}>
            <span className={`size-1.5 rounded-full ${stockDotClass}`} />
            {stockLabel}
          </span>
        </div>

        {/* Baris Harga & Aksi Kuning Reefite */}
        <div className="mt-auto flex items-center justify-between gap-2 pt-3">
          <p className="truncate font-mono text-[13.5px] font-bold leading-none tabular-nums text-[#141A21] dark:text-white sm:text-[15px]">
            {formatRupiah(price)}
          </p>

          {isOutOfStock ? (
            <span className="shrink-0 rounded-full bg-black/[0.05] px-2.5 py-1 text-[10px] font-semibold text-slate-400 dark:bg-white/[0.06] dark:text-slate-500">
              Habis
            </span>
          ) : qty > 0 ? (
            <div className="inline-flex h-8.5 shrink-0 items-center gap-0.5 rounded-full bg-[#F5C242] p-0.5 text-[#141A21]">
              <button
                type="button"
                onClick={handleDecrement}
                aria-label={`Kurangi jumlah ${product.name}`}
                className="grid size-7 cursor-pointer place-items-center rounded-full transition hover:bg-black/10 active:scale-90"
              >
                <Minus className="size-3.5 stroke-[2.5]" />
              </button>
              <span className="min-w-4 text-center font-mono text-xs font-bold tabular-nums">
                {qty}
              </span>
              <button
                type="button"
                onClick={handleIncrement}
                aria-label={`Tambah jumlah ${product.name}`}
                className="grid size-7 cursor-pointer place-items-center rounded-full transition hover:bg-black/10 active:scale-90"
              >
                <Plus className="size-3.5 stroke-[2.5]" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleAdd}
              title="Tambah ke keranjang"
              aria-label={`Tambah ${product.name} ke keranjang`}
              className="grid size-8.5 shrink-0 cursor-pointer place-items-center rounded-full bg-[#F5C242] text-[#141A21] transition duration-150 hover:scale-105 hover:bg-[#F7CE5B] active:scale-90 sm:size-9"
            >
              <Plus className="size-4.5 stroke-[2.5]" />
            </button>
          )}
        </div>
      </div>
    </article>
  );
}