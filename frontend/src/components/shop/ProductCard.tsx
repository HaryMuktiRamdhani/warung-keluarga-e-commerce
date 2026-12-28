'use client';

import { useEffect, useRef, useState } from 'react';
import { Eye, Heart, Minus, Package, Plus } from 'lucide-react';
import { useCart } from '@/components/providers/CartProvider';
import { useToast } from '@/components/providers/ToastProvider';
import { flyToCart } from '@/lib/flyToCart';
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

type ExtendedProduct = Product & {
  image_url?: string | null;
  unit?: string | null;
  price?: number | null;
  is_best_seller?: boolean | null;
  is_bestseller?: boolean | null;
  is_featured?: boolean | null;
  sold_count?: number | null;
};

type CartItemShape = {
  id?: string;
  product_id?: string;
  quantity?: number;
  product?: { id?: string };
};

type CartAdapter = {
  items?: CartItemShape[];
  addItem?: (product: Product, qty?: number) => unknown;
  add?: (product: Product, qty?: number) => unknown;
  addToCart?: (product: Product, qty?: number) => unknown;
  updateQuantity?: (productId: string, qty: number) => unknown;
  updateQty?: (productId: string, qty: number) => unknown;
  setQty?: (productId: string, qty: number) => unknown;
  removeItem?: (productId: string) => unknown;
  remove?: (productId: string) => unknown;
};

export function ProductCard({
  product,
  layout = 'grid',
  onView,
  isFavorite = false,
  onToggleFavorite,
}: ProductCardProps) {
  const cart = useCart() as unknown as CartAdapter;
  const toast = useToast();

  const imgRef = useRef<HTMLImageElement | null>(null);
  const mediaBoxRef = useRef<HTMLButtonElement | null>(null);
  const [imgError, setImgError] = useState(false);

  const ext = product as ExtendedProduct;
  const imageUrl = ext.image_url?.trim() || null;
  const unitLabel = ext.unit?.trim() || 'pcs';
  const price = Number(ext.price ?? 0);
  const stock = Number(product.stock ?? 0);
  const isOutOfStock = stock <= 0;
  const isLowStock = stock > 0 && stock <= 5;
  const isBestSeller = Boolean(
    ext.is_best_seller || ext.is_bestseller || ext.is_featured || (ext.sold_count ?? 0) >= 5,
  );

  useEffect(() => {
    setImgError(false);
  }, [imageUrl]);

  const cartItem = (cart.items ?? []).find(
    (it) => it.product_id === product.id || it.product?.id === product.id || it.id === product.id,
  );
  const qty = Number(cartItem?.quantity ?? 0);

  function callAdd() {
    if (typeof cart.addItem === 'function') {
      cart.addItem(product, 1);
      return true;
    }
    if (typeof cart.add === 'function') {
      cart.add(product, 1);
      return true;
    }
    if (typeof cart.addToCart === 'function') {
      cart.addToCart(product, 1);
      return true;
    }
    return false;
  }

  function callUpdate(nextQty: number) {
    if (nextQty <= 0) {
      if (typeof cart.removeItem === 'function') {
        cart.removeItem(product.id);
        return;
      }
      if (typeof cart.remove === 'function') {
        cart.remove(product.id);
        return;
      }
    }
    if (typeof cart.updateQuantity === 'function') {
      cart.updateQuantity(product.id, nextQty);
    } else if (typeof cart.updateQty === 'function') {
      cart.updateQty(product.id, nextQty);
    } else if (typeof cart.setQty === 'function') {
      cart.setQty(product.id, nextQty);
    } else if (nextQty > qty) {
      callAdd();
    }
  }

  function triggerFlyAnimation(triggerBtn?: HTMLElement | null) {
    flyToCart({
      sourceEl: imgRef.current ?? mediaBoxRef.current,
      fallbackEl: triggerBtn ?? null,
      imageSrc: !imgError ? imageUrl : null,
      duration: 640,
    });
  }

  function handleAdd(e: React.MouseEvent<HTMLButtonElement>) {
    e.stopPropagation();
    if (isOutOfStock) return;
    if (qty >= stock) {
      toast.info(`Stok ${product.name} sudah maksimal (${stock})`);
      return;
    }

    const ok = callAdd();
    if (!ok) {
      toast.error('Tidak dapat menambahkan ke keranjang');
      return;
    }
    triggerFlyAnimation(e.currentTarget);
  }

  function handleIncrement(e: React.MouseEvent<HTMLButtonElement>) {
    e.stopPropagation();
    if (qty >= stock) {
      toast.info(`Stok ${product.name} sudah maksimal (${stock})`);
      return;
    }
    callUpdate(qty + 1);
    triggerFlyAnimation(e.currentTarget);
  }

  function handleDecrement(e: React.MouseEvent<HTMLButtonElement>) {
    e.stopPropagation();
    callUpdate(qty - 1);
  }

  function handleView() {
    onView?.(product);
  }

  const badge = isOutOfStock
    ? {
        label: 'Habis',
        className: 'bg-slate-800/90 text-white',
      }
    : isLowStock
      ? {
          label: `Sisa ${stock}`,
          className: 'bg-amber-500 text-white',
        }
      : isBestSeller
        ? {
            label: 'Terlaris',
            className: 'bg-warung-yellow text-warung-green-dark',
          }
        : null;

  /* ==================== MODE LIST (Ringkas Horizontal) ==================== */
  if (layout === 'list') {
    return (
      <article className="group flex items-center gap-3 rounded-2xl border border-line bg-surface p-2.5 transition duration-200 hover:border-warung-green/45 hover:shadow-sm sm:p-3">
        <button
          ref={mediaBoxRef}
          type="button"
          onClick={handleView}
          aria-label={`Lihat detail ${product.name}`}
          className="relative size-20 shrink-0 cursor-pointer overflow-hidden rounded-xl bg-white p-1.5 sm:size-22"
        >
          {imageUrl && !imgError ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              ref={imgRef}
              src={imageUrl}
              alt={product.name}
              loading="lazy"
              onError={() => setImgError(true)}
              className="size-full object-contain transition-transform duration-300 motion-safe:group-hover:scale-105"
            />
          ) : (
            <span className="grid size-full place-items-center text-slate-300">
              <Package className="size-7" />
            </span>
          )}
          {isOutOfStock && (
            <span className="absolute inset-0 grid place-items-center bg-slate-900/45 text-[10px] font-bold uppercase tracking-wide text-white">
              Habis
            </span>
          )}
        </button>

        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <button
              type="button"
              onClick={handleView}
              className="line-clamp-2 cursor-pointer text-left font-display text-sm font-semibold leading-snug text-warung-ink hover:text-brand"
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
                className={`grid size-7 shrink-0 cursor-pointer place-items-center rounded-full border transition active:scale-90 ${
                  isFavorite
                    ? 'border-rose-500/30 bg-rose-500 text-white'
                    : 'border-line bg-warung-paper-dim/60 text-warung-gray hover:text-rose-500'
                }`}
              >
                <Heart className={`size-3.5 ${isFavorite ? 'fill-current' : ''}`} />
              </button>
            )}
          </div>

          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-warung-gray">
            <span>{unitLabel}</span>
            <span>·</span>
            <span className={isOutOfStock ? 'text-rose-500' : isLowStock ? 'text-amber-500' : 'text-emerald-600 dark:text-emerald-400'}>
              {isOutOfStock ? 'Habis' : `Stok ${stock}`}
            </span>
            {badge && !isOutOfStock && (
              <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none ${badge.className}`}>
                {badge.label}
              </span>
            )}
          </div>

          <div className="mt-2 flex items-center justify-between gap-2">
            <p className="truncate font-mono text-sm font-extrabold text-warung-ink sm:text-[15px]">
              {formatRupiah(price)}
            </p>

            {isOutOfStock ? (
              <span className="rounded-full bg-warung-paper-dim px-3 py-1.5 text-[11px] font-semibold text-warung-gray">
                Habis
              </span>
            ) : qty > 0 ? (
              <div className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full bg-warung-green p-0.5 text-white shadow-xs">
                <button
                  type="button"
                  onClick={handleDecrement}
                  aria-label="Kurangi jumlah"
                  className="grid size-7 cursor-pointer place-items-center rounded-full transition hover:bg-white/15 active:scale-90"
                >
                  <Minus className="size-3.5 stroke-[2.5]" />
                </button>
                <span className="min-w-5 text-center font-mono text-xs font-bold tabular-nums">{qty}</span>
                <button
                  type="button"
                  onClick={handleIncrement}
                  aria-label="Tambah jumlah"
                  className="grid size-7 cursor-pointer place-items-center rounded-full transition hover:bg-white/15 active:scale-90"
                >
                  <Plus className="size-3.5 stroke-[2.5]" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleAdd}
                aria-label={`Tambah ${product.name} ke keranjang`}
                className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1 rounded-full bg-warung-green px-3.5 text-xs font-bold text-white shadow-xs transition hover:bg-emerald-600 active:scale-95"
              >
                <Plus className="size-3.5 stroke-[2.5]" /> Keranjang
              </button>
            )}
          </div>
        </div>
      </article>
    );
  }

  /* ==================== MODE GRID (Ringkas Ala Tazaj Mart) ==================== */
  return (
    <article className="group flex h-full flex-col rounded-2xl border border-line bg-surface p-2 transition duration-200 hover:border-warung-green/45 hover:shadow-md sm:p-2.5">
      {/* Area Gambar Persegi Bersih */}
      <div className="relative">
        <button
          ref={mediaBoxRef}
          type="button"
          onClick={handleView}
          aria-label={`Lihat detail ${product.name}`}
          className="relative block aspect-square w-full cursor-pointer overflow-hidden rounded-xl bg-white p-2 sm:p-2.5"
        >
          {imageUrl && !imgError ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              ref={imgRef}
              src={imageUrl}
              alt={product.name}
              loading="lazy"
              onError={() => setImgError(true)}
              className={`size-full object-contain transition-transform duration-300 motion-safe:group-hover:scale-105 ${
                isOutOfStock ? 'opacity-50 grayscale' : ''
              }`}
            />
          ) : (
            <span className="grid size-full place-items-center text-slate-300">
              <Package className="size-9" />
            </span>
          )}
        </button>

        {/* Badge Status Ringkas Kiri Atas */}
        {badge && (
          <span
            className={`pointer-events-none absolute left-2 top-2 rounded-full px-2 py-0.5 text-[10px] font-bold leading-tight shadow-xs ${badge.className}`}
          >
            {badge.label}
          </span>
        )}

        {/* Tombol Favorit & Quick-View Kanan Atas */}
        <div className="absolute right-2 top-2 flex flex-col gap-1.5">
          {onToggleFavorite && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleFavorite();
              }}
              aria-label={isFavorite ? 'Hapus dari favorit' : 'Simpan ke favorit'}
              className={`grid size-7 cursor-pointer place-items-center rounded-full shadow-xs backdrop-blur-xs transition active:scale-90 sm:size-7.5 ${
                isFavorite
                  ? 'bg-rose-500 text-white'
                  : 'bg-white/90 text-slate-500 ring-1 ring-slate-200/80 hover:text-rose-500'
              }`}
            >
              <Heart className={`size-3.5 ${isFavorite ? 'fill-current' : ''}`} />
            </button>
          )}
          {onView && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleView();
              }}
              aria-label={`Intip detail ${product.name}`}
              className="hidden size-7.5 cursor-pointer place-items-center rounded-full bg-white/90 text-slate-600 opacity-0 shadow-xs ring-1 ring-slate-200/80 transition hover:text-emerald-600 group-hover:opacity-100 sm:grid"
            >
              <Eye className="size-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Konten Ringkas */}
      <div className="flex flex-1 flex-col px-0.5 pt-2">
        <button
          type="button"
          onClick={handleView}
          className="line-clamp-2 min-h-[2.45em] cursor-pointer text-left font-display text-[13px] font-semibold leading-snug text-warung-ink transition-colors hover:text-brand sm:text-sm"
        >
          {product.name}
        </button>

        {/* Baris Meta: Unit & Stok */}
        <div className="mt-1 flex items-center justify-between gap-1.5 text-[11px] text-warung-gray">
          <span className="truncate">{unitLabel}</span>
          <span
            className={`inline-flex shrink-0 items-center gap-1 font-medium ${
              isOutOfStock
                ? 'text-rose-500'
                : isLowStock
                  ? 'text-amber-500'
                  : 'text-emerald-600 dark:text-emerald-400'
            }`}
          >
            <span
              className={`size-1.5 rounded-full ${
                isOutOfStock ? 'bg-rose-500' : isLowStock ? 'bg-amber-500' : 'bg-emerald-500'
              }`}
            />
            {isOutOfStock ? 'Habis' : `Sisa ${stock}`}
          </span>
        </div>

        {/* Baris Bawah: Harga Tegas + Tombol Bulat (+) / Stepper */}
        <div className="mt-auto flex items-center justify-between gap-2 pt-2.5">
          <p className="truncate font-mono text-[13.5px] font-extrabold leading-none text-warung-ink sm:text-[15px]">
            {formatRupiah(price)}
          </p>

          {isOutOfStock ? (
            <span className="shrink-0 rounded-full bg-warung-paper-dim px-2.5 py-1 text-[10px] font-bold text-warung-gray">
              Habis
            </span>
          ) : qty > 0 ? (
            <div className="inline-flex h-8.5 shrink-0 items-center gap-0.5 rounded-full bg-warung-green p-0.5 text-white shadow-xs">
              <button
                type="button"
                onClick={handleDecrement}
                aria-label={`Kurangi ${product.name}`}
                className="grid size-7 cursor-pointer place-items-center rounded-full transition hover:bg-white/15 active:scale-90"
              >
                <Minus className="size-3.5 stroke-[2.5]" />
              </button>
              <span className="min-w-4 text-center font-mono text-xs font-bold tabular-nums">{qty}</span>
              <button
                type="button"
                onClick={handleIncrement}
                aria-label={`Tambah ${product.name}`}
                className="grid size-7 cursor-pointer place-items-center rounded-full transition hover:bg-white/15 active:scale-90"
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
              className="grid size-8.5 shrink-0 cursor-pointer place-items-center rounded-full bg-warung-green text-white shadow-sm transition duration-150 hover:scale-105 hover:bg-emerald-600 active:scale-90 sm:size-9"
            >
              <Plus className="size-4.5 stroke-[2.6]" />
            </button>
          )}
        </div>
      </div>
    </article>
  );
}