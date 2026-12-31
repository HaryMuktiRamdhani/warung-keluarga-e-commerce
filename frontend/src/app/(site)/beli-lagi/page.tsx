'use client';

import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import {
  ArrowRight,
  Check,
  Clock,
  Heart,
  LayoutGrid,
  List,
  LogIn,
  Minus,
  Package,
  PackageSearch,
  Plus,
  Repeat,
  RotateCcw,
  Search,
  ShoppingBag,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { useAuth } from '@/components/providers/AuthProvider';
import { useCart } from '@/components/providers/CartProvider';
import { useToast } from '@/components/providers/ToastProvider';
import { apiFetch, errorMessage } from '@/lib/api';
import { flyFromCart, flyToCart } from '@/lib/flyToCart';
import { formatDate, formatRupiah } from '@/lib/format';
import { preloadProductCutout } from '@/lib/productCutout';
import { site } from '@/lib/site';
import type { Order, Product } from '@/lib/types';

type RepeatSortKey =
  | 'sering'
  | 'terbaru'
  | 'harga_asc'
  | 'harga_desc'
  | 'nama';

interface RepeatItem {
  product: Product;
  orderCount: number;
  totalQty: number;
  lastQty: number;
  lastOrderedAt: string;
}

type ProductWithActiveFlag = Product & { is_active?: boolean | null };

const REPEAT_SORT_OPTIONS: readonly { value: RepeatSortKey; label: string }[] = [
  { value: 'sering', label: 'Paling Sering' },
  { value: 'terbaru', label: 'Terakhir Dibeli' },
  { value: 'harga_asc', label: 'Harga Terendah' },
  { value: 'harga_desc', label: 'Harga Tertinggi' },
  { value: 'nama', label: 'Nama A–Z' },
];

const EASE_OUT_EXPO = [0.22, 1, 0.36, 1] as const;

function getSafeTimestamp(iso: string): number {
  const ts = new Date(iso).getTime();
  return Number.isNaN(ts) ? 0 : ts;
}

function getStockMeta(stock: number) {
  const isOutOfStock = stock <= 0;
  const isLowStock = stock > 0 && stock <= 5;

  return {
    isOutOfStock,
    dotClass: isOutOfStock
      ? 'bg-slate-400'
      : isLowStock
        ? 'bg-amber-500'
        : 'bg-emerald-500',
    textClass: isOutOfStock
      ? 'text-slate-400 dark:text-slate-500'
      : isLowStock
        ? 'text-amber-600 dark:text-amber-400'
        : 'text-slate-500 dark:text-slate-400',
    label: isOutOfStock
      ? 'Habis'
      : isLowStock
        ? `Sisa ${stock}`
        : `Stok ${stock}`,
  };
}

/* ==================== KARTU PRODUK (Selaras dengan ProductCard /produk) ==================== */
interface RepeatProductCardProps {
  item: RepeatItem;
  layout: 'grid' | 'list';
  onView: (item: RepeatItem) => void;
  isFavorite: boolean;
  onToggleFavorite: () => void;
}

function RepeatProductCard({
  item,
  layout,
  onView,
  isFavorite,
  onToggleFavorite,
}: RepeatProductCardProps) {
  const { product, orderCount, lastOrderedAt } = item;
  const { items, addItem, setQuantity, removeItem } = useCart();
  const toast = useToast();

  const imgRef = useRef<HTMLImageElement | null>(null);
  const mediaBoxRef = useRef<HTMLButtonElement | null>(null);
  const addingRef = useRef<boolean>(false);
  const [adding, setAdding] = useState(false);
  const [imgError, setImgError] = useState(false);

  const imageUrl = product.image_url?.trim() || null;
  const unitLabel = product.unit?.trim() || 'pcs';
  const price = Number(product.price ?? 0);
  const stock = Number(product.stock ?? 0);
  const stockMeta = getStockMeta(stock);
  const { isOutOfStock } = stockMeta;

  const cartItem = items.find((it) => it.product_id === product.id);
  const qty = cartItem?.quantity ?? 0;
  const qtyRef = useRef<number>(qty);

  useEffect(() => {
    setImgError(false);
  }, [imageUrl]);

  useEffect(() => {
    qtyRef.current = qty;
  }, [qty]);

  function handlePreload() {
    if (imageUrl && !imgError) {
      preloadProductCutout(imageUrl);
    }
  }

  async function handleAdd(e: React.MouseEvent<HTMLButtonElement>) {
    e.stopPropagation();
    if (isOutOfStock || addingRef.current) return;

    handlePreload();
    const triggerBtn = e.currentTarget;
    addingRef.current = true;
    setAdding(true);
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
      setAdding(false);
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

    handlePreload();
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

    handlePreload();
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
    onView(item);
  }

  const mediaBadge = isOutOfStock
    ? {
        label: 'Habis',
        className: 'bg-[#141A21]/85 text-white backdrop-blur-xs',
      }
    : {
        label: `${orderCount}x dibeli`,
        className: 'bg-[#F5C242] text-[#141A21]',
      };

  const formattedLastDate = formatDate(lastOrderedAt);
  const metaNote = isOutOfStock
    ? `${orderCount}x dibeli · ${formattedLastDate}`
    : `Terakhir ${formattedLastDate}`;

  if (layout === 'list') {
    return (
      <article
        onPointerEnter={handlePreload}
        onTouchStart={handlePreload}
        onFocus={handlePreload}
        className="group flex items-center gap-3.5 overflow-hidden rounded-2xl border border-black/[0.06] bg-white p-2.5 transition-all duration-200 hover:border-black/[0.14] hover:shadow-[0_10px_30px_-16px_rgba(0,0,0,0.2)] dark:border-white/[0.07] dark:bg-[#141B23] dark:hover:border-white/[0.16] sm:p-3"
      >
        <button
          ref={mediaBoxRef}
          type="button"
          onClick={handleView}
          aria-label={`Lihat detail dan atur jumlah ${product.name}`}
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
          <span
            className={`pointer-events-none absolute left-1.5 top-1.5 rounded-full px-1.5 py-0.5 text-[9px] font-bold leading-none tabular-nums ${mediaBadge.className}`}
          >
            {mediaBadge.label}
          </span>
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
          </div>

          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
            <span className="truncate">{unitLabel}</span>
            <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
              ·
            </span>
            <span className={`inline-flex items-center gap-1 font-medium ${stockMeta.textClass}`}>
              <span className={`size-1.5 rounded-full ${stockMeta.dotClass}`} />
              {stockMeta.label}
            </span>
          </div>

          <p className="mt-1 inline-flex max-w-full items-center gap-1 truncate text-[10.5px] font-medium text-slate-400 dark:text-slate-500">
            <Clock className="size-3 shrink-0" />
            <span className="truncate">{metaNote}</span>
          </p>

          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
            <p className="font-mono text-sm font-bold tabular-nums text-[#141A21] dark:text-white sm:text-[15px]">
              {formatRupiah(price)}
            </p>

            {isOutOfStock ? (
              qty > 0 && cartItem ? (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    void removeItem(cartItem.id);
                  }}
                  className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1 rounded-full border border-rose-500/25 bg-rose-500/10 px-3 text-[11px] font-semibold text-rose-600 transition hover:bg-rose-500/15 dark:text-rose-400"
                >
                  <Trash2 className="size-3" />
                  Hapus
                </button>
              ) : (
                <span className="rounded-full bg-black/[0.05] px-3 py-1.5 text-[11px] font-semibold text-slate-400 dark:bg-white/[0.06] dark:text-slate-500">
                  Habis
                </span>
              )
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
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleView();
                  }}
                  title="Klik untuk atur jumlah langsung"
                  aria-label={`Jumlah ${product.name} ${qty}, klik untuk ubah langsung`}
                  className="min-w-5 cursor-pointer rounded-full px-1 text-center font-mono text-xs font-bold tabular-nums transition hover:bg-black/10"
                >
                  {qty}
                </button>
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
                disabled={adding}
                aria-label={`Tambah ${product.name} ke keranjang`}
                className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1 rounded-full bg-[#F5C242] px-3.5 text-xs font-bold text-[#141A21] transition hover:bg-[#E8B32E] active:scale-95 disabled:opacity-60"
              >
                <Plus className="size-3.5 stroke-[2.5]" />
                Beli Lagi
              </button>
            )}
          </div>
        </div>
      </article>
    );
  }

  return (
    <article
      onPointerEnter={handlePreload}
      onTouchStart={handlePreload}
      onFocus={handlePreload}
      className="group flex h-full flex-col overflow-hidden rounded-2xl border border-black/[0.06] bg-white transition-all duration-200 hover:-translate-y-0.5 hover:border-black/[0.14] hover:shadow-[0_14px_34px_-18px_rgba(0,0,0,0.22)] dark:border-white/[0.07] dark:bg-[#141B23] dark:hover:border-white/[0.16] dark:hover:shadow-[0_18px_40px_-20px_rgba(0,0,0,0.65)]"
    >
      <div className="relative overflow-hidden border-b border-black/[0.05] bg-white dark:border-white/[0.06]">
        <button
          ref={mediaBoxRef}
          type="button"
          onClick={handleView}
          aria-label={`Lihat detail dan atur jumlah ${product.name}`}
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

        <span
          className={`pointer-events-none absolute left-2.5 top-2.5 rounded-full px-2.5 py-0.5 text-[10px] font-bold leading-tight tracking-wide tabular-nums ${mediaBadge.className}`}
        >
          {mediaBadge.label}
        </span>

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
      </div>

      <div className="flex flex-1 flex-col p-3 sm:p-3.5">
        <button
          type="button"
          onClick={handleView}
          className="line-clamp-2 min-h-[2.5em] cursor-pointer text-left font-display text-[13px] font-semibold leading-snug text-[#141A21] transition-colors group-hover:text-[#A87600] dark:text-white dark:group-hover:text-[#F5C242] sm:text-sm"
        >
          {product.name}
        </button>

        <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
          <span className="truncate">{unitLabel}</span>
          <span className={`inline-flex shrink-0 items-center gap-1 font-medium ${stockMeta.textClass}`}>
            <span className={`size-1.5 rounded-full ${stockMeta.dotClass}`} />
            {stockMeta.label}
          </span>
        </div>

        <p className="mt-1 inline-flex items-center gap-1 truncate text-[10.5px] font-medium text-slate-400 dark:text-slate-500">
          <Clock className="size-3 shrink-0" />
          <span className="truncate">{metaNote}</span>
        </p>

        <div className="mt-auto flex flex-wrap items-center justify-between gap-x-2 gap-y-2 pt-3">
          <p className="font-mono text-[13.5px] font-bold leading-none tabular-nums text-[#141A21] dark:text-white sm:text-[15px]">
            {formatRupiah(price)}
          </p>

          {isOutOfStock ? (
            qty > 0 && cartItem ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  void removeItem(cartItem.id);
                }}
                aria-label={`Hapus ${product.name} yang habis dari keranjang`}
                className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full border border-rose-500/25 bg-rose-500/10 px-2.5 py-1 text-[10px] font-semibold text-rose-600 transition hover:bg-rose-500/15 dark:text-rose-400"
              >
                <Trash2 className="size-3" />
                Hapus
              </button>
            ) : (
              <span className="shrink-0 rounded-full bg-black/[0.05] px-2.5 py-1 text-[10px] font-semibold text-slate-400 dark:bg-white/[0.06] dark:text-slate-500">
                Habis
              </span>
            )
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
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleView();
                }}
                title="Klik untuk atur jumlah langsung"
                aria-label={`Jumlah ${product.name} ${qty}, klik untuk ubah langsung`}
                className="min-w-4.5 cursor-pointer rounded-full px-1 text-center font-mono text-xs font-bold tabular-nums transition hover:bg-black/10"
              >
                {qty}
              </button>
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
              disabled={adding}
              title="Tambah ke keranjang"
              aria-label={`Tambah ${product.name} ke keranjang`}
              className="grid size-8.5 shrink-0 cursor-pointer place-items-center rounded-full bg-[#F5C242] text-[#141A21] transition duration-150 hover:scale-105 hover:bg-[#E8B32E] active:scale-90 disabled:opacity-60 sm:size-9"
            >
              <Plus className="size-4.5 stroke-[2.5]" />
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

/* ==================== MODAL DETAIL & ATUR JUMLAH CEPAT ==================== */
interface RepeatProductModalProps {
  item: RepeatItem | null;
  onClose: () => void;
  isFavorite: boolean;
  onToggleFavorite: () => void;
}

function RepeatProductModal({
  item,
  onClose,
  isFavorite,
  onToggleFavorite,
}: RepeatProductModalProps) {
  const titleId = useId();
  const { items, addItem, setQuantity, removeItem } = useCart();
  const toast = useToast();
  const imgRef = useRef<HTMLImageElement | null>(null);
  const itemsRef = useRef(items);

  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  const [imgError, setImgError] = useState(false);
  const [qtyInput, setQtyInput] = useState('1');
  const [submitting, setSubmitting] = useState(false);

  const product = item?.product ?? null;
  const imageUrl = product?.image_url?.trim() || null;
  const cartItem = product
    ? items.find((it) => it.product_id === product.id) ?? null
    : null;
  const existingQty = cartItem?.quantity ?? 0;
  const stock = Number(product?.stock ?? 0);
  const unitLabel = product?.unit?.trim() || 'pcs';
  const price = Number(product?.price ?? 0);
  const isOutOfStock = stock <= 0;

  useEffect(() => {
    if (!item) return;
    setImgError(false);
    const maxStock = Number(item.product.stock ?? 0);
    const currentInCart =
      itemsRef.current.find((it) => it.product_id === item.product.id)
        ?.quantity ?? 0;
    const initialQty =
      maxStock > 0
        ? Math.max(1, Math.min(currentInCart > 0 ? currentInCart : 1, maxStock))
        : 0;
    setQtyInput(String(initialQty));
  }, [item]);

  useEffect(() => {
    if (!item) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        onClose();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [item, onClose]);

  const parsedDraft = Number.parseInt(qtyInput, 10);
  const safeDraftQty = isOutOfStock
    ? 0
    : Math.max(
        1,
        Math.min(Number.isNaN(parsedDraft) ? 1 : parsedDraft, stock),
      );
  const subtotal = safeDraftQty * price;
  const stockMeta = getStockMeta(stock);

  function adjustDraft(delta: number) {
    if (isOutOfStock) return;
    const next = Math.max(1, Math.min(safeDraftQty + delta, stock));
    if (safeDraftQty + delta > stock) {
      toast.info(
        `Stok ${product?.name ?? 'produk'} maksimal (${stock} ${unitLabel})`,
      );
    }
    setQtyInput(String(next));
  }

  function handleInputChange(raw: string) {
    const digitsOnly = raw.replace(/\D/g, '');
    if (digitsOnly === '') {
      setQtyInput('');
      return;
    }
    const num = Number.parseInt(digitsOnly, 10);
    if (Number.isNaN(num)) return;
    if (num > stock && stock > 0) {
      setQtyInput(String(stock));
      toast.info(`Stok maksimal ${stock} ${unitLabel}`);
      return;
    }
    setQtyInput(String(num));
  }

  function handleInputBlur() {
    if (isOutOfStock) {
      setQtyInput('0');
      return;
    }
    setQtyInput(String(safeDraftQty));
  }

  async function handleSubmit(e: React.MouseEvent<HTMLButtonElement>) {
    if (!product || isOutOfStock || submitting) return;

    const triggerBtn = e.currentTarget;
    setSubmitting(true);
    try {
      if (cartItem) {
        if (safeDraftQty === existingQty) {
          onClose();
          return;
        }
        await setQuantity(cartItem.id, safeDraftQty);
        if (safeDraftQty > existingQty) {
          flyToCart({
            sourceEl: imgRef.current,
            fallbackEl: triggerBtn,
            imageSrc: !imgError ? imageUrl : null,
            duration: 580,
          });
        }
        onClose();
      } else {
        const ok = await addItem(product, safeDraftQty);
        if (ok) {
          flyToCart({
            sourceEl: imgRef.current,
            fallbackEl: triggerBtn,
            imageSrc: !imgError ? imageUrl : null,
            duration: 600,
          });
          onClose();
        }
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRemove() {
    if (!cartItem || submitting) return;
    setSubmitting(true);
    try {
      await removeItem(cartItem.id);
      onClose();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AnimatePresence>
      {item && product && (
        <motion.div
          key="repeat-product-modal-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 p-0 backdrop-blur-xs sm:items-center sm:p-4"
        >
          <motion.div
            key="repeat-product-modal-panel"
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            initial={{ opacity: 0, y: 24, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 18, scale: 0.97 }}
            transition={{ duration: 0.24, ease: EASE_OUT_EXPO }}
            onClick={(e) => e.stopPropagation()}
            className="relative max-h-[90vh] w-full overflow-y-auto rounded-t-3xl border border-black/[0.08] bg-white p-5 text-[#141A21] shadow-2xl dark:border-white/[0.08] dark:bg-[#141B23] dark:text-white sm:max-w-lg sm:rounded-3xl sm:p-6"
          >
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup detail produk"
              className="absolute right-4 top-4 z-10 grid size-9 cursor-pointer place-items-center rounded-full border border-black/[0.08] bg-white/90 text-slate-500 backdrop-blur-xs transition hover:bg-black/[0.05] hover:text-[#141A21] dark:border-white/[0.1] dark:bg-[#171F28]/90 dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white"
            >
              <X className="size-4" />
            </button>

            <div className="grid grid-cols-1 gap-5 sm:grid-cols-[170px_1fr]">
              <div className="relative mx-auto aspect-square w-44 overflow-hidden rounded-2xl border border-black/[0.06] bg-white p-4 sm:w-full">
                {imageUrl && !imgError ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    ref={imgRef}
                    src={imageUrl}
                    alt={product.name}
                    referrerPolicy="no-referrer"
                    onError={() => setImgError(true)}
                    className={`size-full object-contain ${
                      isOutOfStock ? 'opacity-45 grayscale' : ''
                    }`}
                  />
                ) : (
                  <span className="grid size-full place-items-center text-slate-300">
                    <Package className="size-10" />
                  </span>
                )}
                <span
                  className={`pointer-events-none absolute left-2.5 top-2.5 rounded-full px-2.5 py-0.5 text-[10px] font-bold leading-tight tabular-nums ${
                    isOutOfStock
                      ? 'bg-[#141A21]/85 text-white'
                      : 'bg-[#F5C242] text-[#141A21]'
                  }`}
                >
                  {isOutOfStock ? 'Habis' : `${item.orderCount}x dibeli`}
                </span>
              </div>

              <div className="flex min-w-0 flex-col pr-0 sm:pr-8">
                <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">
                  {product.category || 'Lainnya'}
                </p>
                <h2
                  id={titleId}
                  className="mt-1 font-display text-xl font-bold leading-snug tracking-tight text-[#141A21] dark:text-white"
                >
                  {product.name}
                </h2>

                <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-mono text-base font-bold tabular-nums text-[#141A21] dark:text-white">
                    {formatRupiah(price)}
                  </span>
                  <span>/ {unitLabel}</span>
                  <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                    ·
                  </span>
                  <span className={`inline-flex items-center gap-1 font-medium ${stockMeta.textClass}`}>
                    <span className={`size-1.5 rounded-full ${stockMeta.dotClass}`} />
                    {stockMeta.label}
                  </span>
                </div>

                <div className="mt-3 rounded-2xl border border-black/[0.06] bg-[#F7F8FA] p-3 text-xs text-slate-600 dark:border-white/[0.07] dark:bg-[#171F28] dark:text-slate-300">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                      <Clock className="size-3.5" />
                      Terakhir dibeli
                    </span>
                    <span className="font-medium text-[#141A21] dark:text-white">
                      {formatDate(item.lastOrderedAt)}
                    </span>
                  </div>
                  <div className="mt-1.5 flex items-center justify-between gap-2 border-t border-black/[0.05] pt-1.5 dark:border-white/[0.06]">
                    <span className="text-slate-500 dark:text-slate-400">
                      Total riwayat
                    </span>
                    <span className="font-mono font-semibold tabular-nums text-[#141A21] dark:text-white">
                      {item.totalQty} {unitLabel} ({item.orderCount}x)
                    </span>
                  </div>
                </div>

                {product.description && (
                  <p className="mt-3 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                    {product.description}
                  </p>
                )}

                <button
                  type="button"
                  onClick={onToggleFavorite}
                  className={`mt-3 inline-flex w-fit cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition active:scale-95 ${
                    isFavorite
                      ? 'border-rose-500/25 bg-rose-500/10 text-rose-600 dark:text-rose-300'
                      : 'border-black/[0.08] bg-transparent text-slate-500 hover:border-rose-500/25 hover:text-rose-500 dark:border-white/[0.1] dark:text-slate-400'
                  }`}
                >
                  <Heart className={`size-3.5 ${isFavorite ? 'fill-current' : ''}`} />
                  {isFavorite ? 'Tersimpan di Favorit' : 'Simpan ke Favorit'}
                </button>
              </div>
            </div>

            <div className="mt-5 border-t border-black/[0.06] pt-4 dark:border-white/[0.07]">
              {!isOutOfStock ? (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold text-[#141A21] dark:text-white">
                        Atur jumlah pembelian
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                        Subtotal:{' '}
                        <span className="font-mono font-bold tabular-nums text-[#141A21] dark:text-white">
                          {formatRupiah(subtotal)}
                        </span>
                      </p>
                    </div>

                    <div className="inline-flex h-10 items-center gap-1 rounded-full border border-black/[0.08] bg-[#F7F8FA] p-1 dark:border-white/[0.1] dark:bg-[#171F28]">
                      <button
                        type="button"
                        onClick={() => adjustDraft(-1)}
                        disabled={safeDraftQty <= 1}
                        aria-label="Kurangi jumlah"
                        className="grid size-8 cursor-pointer place-items-center rounded-full bg-white text-[#141A21] shadow-xs transition hover:bg-[#F5C242] active:scale-90 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-[#1E2732] dark:text-white dark:hover:bg-[#F5C242] dark:hover:text-[#141A21]"
                      >
                        <Minus className="size-3.5 stroke-[2.5]" />
                      </button>
                      <input
                        type="text"
                        inputMode="numeric"
                        aria-label="Jumlah produk"
                        value={qtyInput}
                        onChange={(e) => handleInputChange(e.target.value)}
                        onBlur={handleInputBlur}
                        className="w-12 bg-transparent text-center font-mono text-sm font-bold tabular-nums text-[#141A21] outline-none dark:text-white"
                      />
                      <button
                        type="button"
                        onClick={() => adjustDraft(1)}
                        disabled={safeDraftQty >= stock}
                        aria-label="Tambah jumlah"
                        className="grid size-8 cursor-pointer place-items-center rounded-full bg-white text-[#141A21] shadow-xs transition hover:bg-[#F5C242] active:scale-90 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-[#1E2732] dark:text-white dark:hover:bg-[#F5C242] dark:hover:text-[#141A21]"
                      >
                        <Plus className="size-3.5 stroke-[2.5]" />
                      </button>
                    </div>
                  </div>

                  {item.lastQty > 1 && item.lastQty <= stock && (
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setQtyInput(String(item.lastQty))}
                        className={`cursor-pointer rounded-full border px-3 py-1 text-[11px] font-semibold transition ${
                          safeDraftQty === item.lastQty
                            ? 'border-[#F5C242] bg-[#F5C242]/20 text-[#141A21] dark:text-[#F5C242]'
                            : 'border-black/[0.08] bg-transparent text-slate-600 hover:border-[#F5C242] hover:text-[#141A21] dark:border-white/[0.1] dark:text-slate-300 dark:hover:text-white'
                        }`}
                      >
                        Sesuai terakhir ({item.lastQty} {unitLabel})
                      </button>
                    </div>
                  )}

                  <div className="mt-4 flex items-center gap-2.5">
                    {cartItem && (
                      <button
                        type="button"
                        onClick={handleRemove}
                        disabled={submitting}
                        aria-label="Hapus dari keranjang"
                        className="inline-flex h-11 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-full border border-rose-500/25 bg-rose-500/10 px-4 text-xs font-semibold text-rose-600 transition hover:bg-rose-500/15 active:scale-[0.98] disabled:opacity-50 dark:text-rose-400"
                      >
                        <Trash2 className="size-4" />
                        Hapus
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={handleSubmit}
                      disabled={submitting}
                      className="inline-flex h-11 flex-1 cursor-pointer items-center justify-center gap-2 rounded-full bg-[#F5C242] px-5 text-sm font-bold text-[#141A21] shadow-xs transition hover:bg-[#E8B32E] active:scale-[0.98] disabled:opacity-60"
                    >
                      {cartItem
                        ? safeDraftQty === existingQty
                          ? 'Sudah di Keranjang'
                          : `Simpan (${safeDraftQty} ${unitLabel})`
                        : `Tambah ${safeDraftQty} ${unitLabel} ke Keranjang`}
                    </button>
                  </div>
                </>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Stok produk ini sedang habis. Cek kembali nanti atau pilih
                    produk sejenis di katalog.
                  </p>
                  {cartItem ? (
                    <button
                      type="button"
                      onClick={handleRemove}
                      disabled={submitting}
                      className="inline-flex h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-rose-500/25 bg-rose-500/10 px-4 text-xs font-semibold text-rose-600 transition hover:bg-rose-500/15 disabled:opacity-50 dark:text-rose-400"
                    >
                      <Trash2 className="size-3.5" />
                      Hapus dari Keranjang
                    </button>
                  ) : (
                    <Link
                      href="/produk"
                      onClick={onClose}
                      className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-[#F5C242] px-4 text-xs font-bold text-[#141A21] transition hover:bg-[#E8B32E]"
                    >
                      Cari Alternatif
                      <ArrowRight className="size-3.5" />
                    </Link>
                  )}
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/* ==================== HALAMAN BELI LAGI ==================== */
export default function BeliLagiPage() {
  const { user } = useAuth();
  const { items: cartItems, count: cartCount } = useCart();
  const toast = useToast();

  const userId = user?.id ?? null;
  const toastRef = useRef(toast);
  const requestIdRef = useRef(0);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const pendingFavRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    toastRef.current = toast;
  }, [toast]);

  const [items, setItems] = useState<RepeatItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('semua');
  const [sortBy, setSortBy] = useState<RepeatSortKey>('sering');
  const [onlyAvailable, setOnlyAvailable] = useState(false);
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [favoriteIds, setFavoriteIds] = useState<Set<string>>(new Set());
  const [selectedItem, setSelectedItem] = useState<RepeatItem | null>(null);
  const [searchFocused, setSearchFocused] = useState(false);

  const loadRepeatItems = useCallback(async () => {
    const reqId = ++requestIdRef.current;

    if (!userId) {
      setItems([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();
      const { data: ordersData, error: ordersError } = await supabase
        .from('orders')
        .select(
          'id, status, created_at, order_items(product_id, product_name, quantity, price_at_purchase)',
        )
        .eq('user_id', userId)
        .neq('status', 'cancelled')
        .order('created_at', { ascending: false });

      if (ordersError) throw ordersError;
      if (reqId !== requestIdRef.current) return;

      const orders = (ordersData ?? []) as Pick<
        Order,
        'id' | 'status' | 'created_at' | 'order_items'
      >[];

      const summary = new Map<
        string,
        {
          orderCount: number;
          totalQty: number;
          lastQty: number;
          lastOrderedAt: string;
        }
      >();

      for (const order of orders) {
        const orderTime = getSafeTimestamp(order.created_at);
        const qtyInOrder = new Map<string, number>();

        for (const it of order.order_items ?? []) {
          if (!it.product_id) continue;
          const itemQty = Math.max(0, Number(it.quantity) || 0);
          qtyInOrder.set(
            it.product_id,
            (qtyInOrder.get(it.product_id) ?? 0) + itemQty,
          );
        }

        for (const [productId, orderedQty] of qtyInOrder.entries()) {
          const prev = summary.get(productId);
          if (!prev) {
            summary.set(productId, {
              orderCount: 1,
              totalQty: orderedQty,
              lastQty: Math.max(1, orderedQty),
              lastOrderedAt: order.created_at,
            });
          } else {
            prev.orderCount += 1;
            prev.totalQty += orderedQty;
            if (orderTime > getSafeTimestamp(prev.lastOrderedAt)) {
              prev.lastOrderedAt = order.created_at;
              prev.lastQty = Math.max(1, orderedQty);
            }
          }
        }
      }

      const productIds = Array.from(summary.keys());
      if (productIds.length === 0) {
        setItems([]);
        return;
      }

      const { data: productsData, error: productsError } = await supabase
        .from('products')
        .select('*')
        .in('id', productIds);

      if (productsError) throw productsError;
      if (reqId !== requestIdRef.current) return;

      const activeProducts = ((productsData ?? []) as ProductWithActiveFlag[]).filter(
        (p) => p.is_active !== false,
      );

      const combined: RepeatItem[] = activeProducts
        .map((product) => {
          const meta = summary.get(product.id);
          if (!meta) return null;
          return {
            product,
            orderCount: meta.orderCount,
            totalQty: meta.totalQty,
            lastQty: meta.lastQty,
            lastOrderedAt: meta.lastOrderedAt,
          };
        })
        .filter((x): x is RepeatItem => x !== null);

      setItems(combined);
    } catch {
      if (reqId !== requestIdRef.current) return;
      toastRef.current.error('Gagal memuat riwayat belanja');
      setItems([]);
    } finally {
      if (reqId === requestIdRef.current) {
        setLoading(false);
      }
    }
  }, [userId]);

  useEffect(() => {
    void loadRepeatItems();
    const refAtMount = requestIdRef;
    return () => {
      refAtMount.current += 1;
    };
  }, [loadRepeatItems]);

  useEffect(() => {
    let active = true;
    if (!userId) {
      setFavoriteIds(new Set());
      setOnlyFavorites(false);
      return;
    }
    apiFetch<Array<{ product_id: string }>>('/api/favorites')
      .then((rows) => {
        if (active) {
          setFavoriteIds(new Set(rows.map((r) => r.product_id)));
        }
      })
      .catch(() => null);
    return () => {
      active = false;
    };
  }, [userId]);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (selectedItem) return;
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (
        tag === 'input' ||
        tag === 'textarea' ||
        tag === 'select' ||
        target?.isContentEditable
      ) {
        return;
      }
      e.preventDefault();
      searchInputRef.current?.focus();
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedItem]);

  const toggleFavorite = useCallback(
    async (productId: string) => {
      if (!userId) {
        toastRef.current.error(
          'Silakan masuk terlebih dahulu untuk menyimpan produk favorit',
        );
        return;
      }
      if (pendingFavRef.current.has(productId)) return;

      pendingFavRef.current.add(productId);
      setFavoriteIds((prev) => {
        const next = new Set(prev);
        if (next.has(productId)) next.delete(productId);
        else next.add(productId);
        return next;
      });

      try {
        const res = await apiFetch<{ product_id: string; is_favorite: boolean }>(
          `/api/favorites/${productId}`,
          { method: 'POST' },
        );
        setFavoriteIds((prev) => {
          const next = new Set(prev);
          if (res.is_favorite) next.add(productId);
          else next.delete(productId);
          return next;
        });
        toastRef.current.success(
          res.is_favorite ? 'Ditambahkan ke Favorit' : 'Dihapus dari Favorit',
        );
      } catch (e) {
        setFavoriteIds((prev) => {
          const next = new Set(prev);
          if (next.has(productId)) next.delete(productId);
          else next.add(productId);
          return next;
        });
        toastRef.current.error(errorMessage(e));
      } finally {
        pendingFavRef.current.delete(productId);
      }
    },
    [userId],
  );

  const categories = useMemo(() => {
    const counts = new Map<string, number>();
    for (const it of items) {
      const cat = (it.product.category ?? '').trim() || 'Lainnya';
      counts.set(cat, (counts.get(cat) ?? 0) + 1);
    }
    return [
      { value: 'semua', label: 'Semua', count: items.length },
      ...Array.from(counts.entries())
        .sort(([a], [b]) => a.localeCompare(b, 'id'))
        .map(([cat, cnt]) => ({ value: cat, label: cat, count: cnt })),
    ];
  }, [items]);

  const availableCount = useMemo(
    () => items.filter((it) => Number(it.product.stock ?? 0) > 0).length,
    [items],
  );

  const favoriteCountInHistory = useMemo(
    () => items.filter((it) => favoriteIds.has(it.product.id)).length,
    [items, favoriteIds],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = items.filter((it) => {
      const pCat = (it.product.category ?? '').trim() || 'Lainnya';
      const matchCat =
        category === 'semua' || pCat.toLowerCase() === category.toLowerCase();
      const matchStock = !onlyAvailable || Number(it.product.stock ?? 0) > 0;
      const matchFav = !onlyFavorites || favoriteIds.has(it.product.id);
      const matchQuery =
        !q ||
        (it.product.name ?? '').toLowerCase().includes(q) ||
        pCat.toLowerCase().includes(q) ||
        (it.product.description ?? '').toLowerCase().includes(q);
      return matchCat && matchStock && matchFav && matchQuery;
    });

    list.sort((a, b) => {
      if (sortBy === 'sering') {
        if (b.orderCount !== a.orderCount) return b.orderCount - a.orderCount;
        const timeDiff =
          getSafeTimestamp(b.lastOrderedAt) -
          getSafeTimestamp(a.lastOrderedAt);
        if (timeDiff !== 0) return timeDiff;
        return a.product.name.localeCompare(b.product.name, 'id');
      }
      if (sortBy === 'terbaru') {
        const timeDiff =
          getSafeTimestamp(b.lastOrderedAt) -
          getSafeTimestamp(a.lastOrderedAt);
        if (timeDiff !== 0) return timeDiff;
        return b.orderCount - a.orderCount;
      }
      if (sortBy === 'harga_asc') {
        return Number(a.product.price ?? 0) - Number(b.product.price ?? 0);
      }
      if (sortBy === 'harga_desc') {
        return Number(b.product.price ?? 0) - Number(a.product.price ?? 0);
      }
      return a.product.name.localeCompare(b.product.name, 'id');
    });

    return list;
  }, [
    items,
    query,
    category,
    sortBy,
    onlyAvailable,
    onlyFavorites,
    favoriteIds,
  ]);

  const hasActiveFilters =
    query.trim() !== '' || category !== 'semua' || onlyAvailable || onlyFavorites;

  const showMiniCart = cartItems.length > 0 && cartCount > 0;

  function resetFilters() {
    setQuery('');
    setCategory('semua');
    setOnlyAvailable(false);
    setOnlyFavorites(false);
  }

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-[#F7F8FA] text-[#141A21] dark:bg-[#0D1117] dark:text-white">
        <div
          className={`container-page pt-24 sm:pt-28 lg:pt-32 ${
            showMiniCart ? 'pb-56 lg:pb-32' : 'pb-40 lg:pb-20'
          }`}
        >
          <header className="border-b border-black/[0.06] pb-6 dark:border-white/[0.07]">
            <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-end">
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, ease: EASE_OUT_EXPO }}
                className="max-w-xl"
              >
                <p className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
                  <span className="size-1.5 rounded-full bg-[#F5C242]" />
                  Repeat Order Cepat
                </p>
                <h1 className="mt-2 font-display text-3xl font-extrabold tracking-tight text-[#141A21] dark:text-white sm:text-4xl">
                  Beli Lagi
                </h1>
                <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
                  {user && !loading && items.length > 0 ? (
                    <>
                      <span className="font-medium tabular-nums text-[#141A21] dark:text-slate-200">
                        {availableCount}
                      </span>{' '}
                      barang langganan di {site.namaWarung} siap dipesan ulang.
                    </>
                  ) : (
                    <>
                      Diambil langsung dari riwayat pesananmu di{' '}
                      {site.namaWarung}.
                    </>
                  )}
                </p>
              </motion.div>

              {user && items.length > 0 && (
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: 0.35,
                    delay: 0.05,
                    ease: EASE_OUT_EXPO,
                  }}
                  className="relative w-full lg:max-w-sm"
                >
                  <Search
                    className={`pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 transition-colors ${
                      searchFocused
                        ? 'text-[#B37E00] dark:text-[#F5C242]'
                        : 'text-slate-400 dark:text-slate-500'
                    }`}
                  />
                  <input
                    ref={searchInputRef}
                    type="text"
                    value={query}
                    onFocus={() => setSearchFocused(true)}
                    onBlur={() => setSearchFocused(false)}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') {
                        if (query) {
                          setQuery('');
                        } else {
                          e.currentTarget.blur();
                        }
                      }
                    }}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Cari barang langganan…"
                    aria-label="Cari barang langganan"
                    className="h-11 w-full rounded-full border border-black/[0.08] bg-white pl-11 pr-12 text-sm text-[#141A21] outline-none transition placeholder:text-slate-400 focus:border-[#F5C242] focus:ring-2 focus:ring-[#F5C242]/20 dark:border-white/[0.09] dark:bg-[#141B23] dark:text-white dark:placeholder:text-slate-500 dark:focus:border-[#F5C242]/70"
                  />
                  {query ? (
                    <button
                      type="button"
                      onClick={() => {
                        setQuery('');
                        searchInputRef.current?.focus();
                      }}
                      aria-label="Hapus pencarian"
                      className="absolute right-2.5 top-1/2 flex size-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-slate-400 transition hover:bg-black/[0.06] hover:text-[#141A21] dark:hover:bg-white/10 dark:hover:text-white"
                    >
                      <X className="size-3.5" />
                    </button>
                  ) : (
                    !searchFocused && (
                      <kbd className="pointer-events-none absolute right-3.5 top-1/2 hidden -translate-y-1/2 items-center justify-center rounded-md border border-black/[0.08] bg-black/[0.03] px-1.5 py-0.5 font-mono text-[10px] font-medium text-slate-400 dark:border-white/10 dark:bg-white/[0.05] dark:text-slate-500 sm:inline-flex">
                        /
                      </kbd>
                    )
                  )}
                </motion.div>
              )}
            </div>

            {user && !loading && categories.length > 2 && (
              <nav
                aria-label="Kategori barang langganan"
                className="-mx-4 mt-6 flex snap-x gap-1.5 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0 [&::-webkit-scrollbar]:hidden"
              >
                {categories.map((cat) => {
                  const active =
                    cat.value === 'semua'
                      ? category === 'semua'
                      : category.toLowerCase() === cat.value.toLowerCase();
                  return (
                    <button
                      key={cat.value}
                      type="button"
                      onClick={() => setCategory(cat.value)}
                      aria-pressed={active}
                      className={`relative shrink-0 snap-start cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                        active
                          ? 'text-[#141A21]'
                          : 'text-slate-600 hover:bg-black/[0.05] hover:text-[#141A21] dark:text-slate-300 dark:hover:bg-white/[0.07] dark:hover:text-white'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="beli-lagi-active-category"
                          transition={{
                            type: 'spring',
                            stiffness: 460,
                            damping: 36,
                          }}
                          className="absolute inset-0 rounded-full bg-[#F5C242]"
                        />
                      )}
                      <span className="relative z-10 inline-flex items-center gap-1.5">
                        {cat.label}
                        <span
                          className={`font-mono text-[10px] tabular-nums ${
                            active
                              ? 'text-[#141A21]/70'
                              : 'text-slate-400 dark:text-slate-500'
                          }`}
                        >
                          {cat.count}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </nav>
            )}
          </header>

          {!user ? (
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.28, ease: EASE_OUT_EXPO }}
              className="mx-auto mt-12 flex max-w-md flex-col items-center rounded-3xl border border-black/[0.06] bg-white px-6 py-12 text-center dark:border-white/[0.07] dark:bg-[#141B23]"
            >
              <div className="grid size-13 place-items-center rounded-2xl bg-[#F5C242]/15 text-[#A87600] dark:text-[#F5C242]">
                <Repeat className="size-6" />
              </div>
              <h2 className="mt-4 font-display text-lg font-bold text-[#141A21] dark:text-white">
                Masuk untuk Melihat Riwayat Belanja
              </h2>
              <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
                Login dulu supaya daftar barang langgananmu otomatis muncul di
                sini.
              </p>
              <Link
                href="/login?next=%2Fbeli-lagi"
                className="mt-6 inline-flex items-center justify-center gap-2 rounded-full bg-[#F5C242] px-6 py-2.5 text-sm font-bold text-[#141A21] transition hover:bg-[#E8B32E] active:scale-[0.97]"
              >
                <LogIn className="size-4" />
                Masuk / Daftar
              </Link>
            </motion.div>
          ) : loading ? (
            <div className="mt-5">
              <div className="mb-5 flex items-center justify-between gap-3">
                <div className="flex gap-2">
                  <div className="h-9 w-28 animate-pulse rounded-full bg-black/[0.06] dark:bg-white/[0.07]" />
                  <div className="h-9 w-24 animate-pulse rounded-full bg-black/[0.06] dark:bg-white/[0.07]" />
                </div>
                <div className="h-9 w-36 animate-pulse rounded-full bg-black/[0.06] dark:bg-white/[0.07]" />
              </div>
              <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
                {Array.from({ length: 5 }).map((_, i) => (
                  <div
                    key={i}
                    className="overflow-hidden rounded-2xl border border-black/[0.06] bg-white dark:border-white/[0.07] dark:bg-[#141B23]"
                  >
                    <div className="aspect-square w-full animate-pulse bg-black/[0.04] dark:bg-white/[0.05]" />
                    <div className="space-y-2.5 p-3 sm:p-3.5">
                      <div className="h-4 w-4/5 animate-pulse rounded-md bg-black/[0.06] dark:bg-white/[0.07]" />
                      <div className="h-3 w-1/2 animate-pulse rounded-md bg-black/[0.05] dark:bg-white/[0.06]" />
                      <div className="flex items-center justify-between pt-1">
                        <div className="h-4 w-20 animate-pulse rounded-md bg-black/[0.06] dark:bg-white/[0.07]" />
                        <div className="size-8.5 animate-pulse rounded-full bg-black/[0.06] dark:bg-white/[0.07]" />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : items.length === 0 ? (
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.28, ease: EASE_OUT_EXPO }}
              className="mx-auto mt-12 flex max-w-md flex-col items-center rounded-3xl border border-black/[0.06] bg-white px-6 py-12 text-center dark:border-white/[0.07] dark:bg-[#141B23]"
            >
              <div className="grid size-13 place-items-center rounded-2xl bg-[#F5C242]/15 text-[#A87600] dark:text-[#F5C242]">
                <ShoppingBag className="size-6" />
              </div>
              <h2 className="mt-4 font-display text-lg font-bold text-[#141A21] dark:text-white">
                Belum ada riwayat belanja
              </h2>
              <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
                Setelah kamu menyelesaikan pesanan pertamamu, produknya akan
                muncul di sini agar mudah dipesan ulang.
              </p>
              <Link
                href="/produk"
                className="mt-6 inline-flex items-center justify-center gap-2 rounded-full bg-[#F5C242] px-6 py-2.5 text-sm font-bold text-[#141A21] transition hover:bg-[#E8B32E] active:scale-[0.97]"
              >
                <ShoppingBag className="size-4" />
                Mulai Belanja
              </Link>
            </motion.div>
          ) : (
            <>
              <div className="mt-5 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setOnlyAvailable((v) => !v)}
                    aria-pressed={onlyAvailable}
                    className={`inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold transition active:scale-[0.97] ${
                      onlyAvailable
                        ? 'border-[#141A21] bg-[#141A21] text-white dark:border-[#F5C242]/50 dark:bg-[#F5C242]/15 dark:text-[#F5C242]'
                        : 'border-black/[0.08] bg-white text-slate-600 hover:border-black/20 hover:text-[#141A21] dark:border-white/[0.08] dark:bg-[#141B23] dark:text-slate-300 dark:hover:border-white/20 dark:hover:text-white'
                    }`}
                  >
                    <Check
                      className={`size-3.5 transition-opacity ${
                        onlyAvailable ? 'opacity-100' : 'opacity-45'
                      }`}
                    />
                    Stok Tersedia
                  </button>

                  <button
                    type="button"
                    onClick={() => setOnlyFavorites((v) => !v)}
                    aria-pressed={onlyFavorites}
                    className={`inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold transition active:scale-[0.97] ${
                      onlyFavorites
                        ? 'border-rose-500/35 bg-rose-500/10 text-rose-600 dark:border-rose-400/35 dark:bg-rose-500/15 dark:text-rose-300'
                        : 'border-black/[0.08] bg-white text-slate-600 hover:border-black/20 hover:text-[#141A21] dark:border-white/[0.08] dark:bg-[#141B23] dark:text-slate-300 dark:hover:border-white/20 dark:hover:text-white'
                    }`}
                  >
                    <Heart
                      className={`size-3.5 transition-colors ${
                        onlyFavorites
                          ? 'fill-current text-rose-500'
                          : 'opacity-65'
                      }`}
                    />
                    Favorit
                    {favoriteCountInHistory > 0 && (
                      <span className="font-mono text-[11px] tabular-nums opacity-75">
                        {favoriteCountInHistory}
                      </span>
                    )}
                  </button>

                  <AnimatePresence>
                    {hasActiveFilters && (
                      <motion.button
                        type="button"
                        initial={{ opacity: 0, scale: 0.9 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.9 }}
                        transition={{ duration: 0.16 }}
                        onClick={resetFilters}
                        className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full px-3 text-xs font-medium text-slate-500 transition hover:bg-black/[0.05] hover:text-[#141A21] dark:text-slate-400 dark:hover:bg-white/[0.06] dark:hover:text-white"
                      >
                        <RotateCcw className="size-3.5" />
                        Reset
                      </motion.button>
                    )}
                  </AnimatePresence>
                </div>

                <div className="flex items-center justify-between gap-3 sm:justify-end">
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    <strong className="font-mono font-semibold tabular-nums text-[#141A21] dark:text-white">
                      {filtered.length}
                    </strong>{' '}
                    produk
                  </span>

                  <div className="flex items-center gap-2">
                    <div className="relative flex h-9 items-center gap-1.5 rounded-full border border-black/[0.08] bg-white px-3 transition hover:border-black/20 dark:border-white/[0.08] dark:bg-[#141B23] dark:hover:border-white/20">
                      <SlidersHorizontal className="size-3.5 shrink-0 text-slate-400" />
                      <select
                        id="beli-lagi-sort"
                        aria-label="Urutkan barang langganan"
                        value={sortBy}
                        onChange={(e) =>
                          setSortBy(e.target.value as RepeatSortKey)
                        }
                        className="cursor-pointer bg-transparent pr-1 text-xs font-semibold text-[#141A21] outline-none dark:text-white"
                      >
                        {REPEAT_SORT_OPTIONS.map((o) => (
                          <option
                            key={o.value}
                            value={o.value}
                            className="bg-white text-[#141A21] dark:bg-[#141B23] dark:text-white"
                          >
                            {o.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div
                      role="group"
                      aria-label="Mode tampilan produk"
                      className="inline-flex h-9 items-center rounded-full border border-black/[0.08] bg-white p-0.5 dark:border-white/[0.08] dark:bg-[#141B23]"
                    >
                      <button
                        type="button"
                        onClick={() => setViewMode('grid')}
                        aria-label="Tampilan grid"
                        aria-pressed={viewMode === 'grid'}
                        title="Tampilan Grid"
                        className={`relative grid size-7.5 cursor-pointer place-items-center rounded-full transition-colors ${
                          viewMode === 'grid'
                            ? 'text-[#141A21]'
                            : 'text-slate-400 hover:text-[#141A21] dark:hover:text-white'
                        }`}
                      >
                        {viewMode === 'grid' && (
                          <motion.span
                            layoutId="beli-lagi-view-mode"
                            transition={{
                              type: 'spring',
                              stiffness: 460,
                              damping: 34,
                            }}
                            className="absolute inset-0 rounded-full bg-[#F5C242]"
                          />
                        )}
                        <LayoutGrid className="relative z-10 size-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setViewMode('list')}
                        aria-label="Tampilan daftar"
                        aria-pressed={viewMode === 'list'}
                        title="Tampilan Daftar"
                        className={`relative grid size-7.5 cursor-pointer place-items-center rounded-full transition-colors ${
                          viewMode === 'list'
                            ? 'text-[#141A21]'
                            : 'text-slate-400 hover:text-[#141A21] dark:hover:text-white'
                        }`}
                      >
                        {viewMode === 'list' && (
                          <motion.span
                            layoutId="beli-lagi-view-mode"
                            transition={{
                              type: 'spring',
                              stiffness: 460,
                              damping: 34,
                            }}
                            className="absolute inset-0 rounded-full bg-[#F5C242]"
                          />
                        )}
                        <List className="relative z-10 size-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {filtered.length === 0 ? (
                <motion.div
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.28, ease: EASE_OUT_EXPO }}
                  className="mx-auto mt-10 max-w-md rounded-3xl border border-black/[0.06] bg-white px-6 py-12 text-center dark:border-white/[0.07] dark:bg-[#141B23]"
                >
                  <div className="mx-auto grid size-12 place-items-center rounded-2xl bg-black/[0.04] text-slate-400 dark:bg-white/[0.06] dark:text-slate-400">
                    <PackageSearch className="size-6" />
                  </div>
                  <h2 className="mt-4 font-display text-lg font-bold text-[#141A21] dark:text-white">
                    Barang tidak ditemukan
                  </h2>
                  <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
                    {query.trim()
                      ? `Tidak ada barang langganan yang cocok dengan "${query.trim()}".`
                      : 'Tidak ada barang yang cocok dengan filter yang aktif.'}
                  </p>
                  <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
                    {hasActiveFilters && (
                      <button
                        type="button"
                        onClick={resetFilters}
                        className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-full bg-[#F5C242] px-5 py-2.5 text-xs font-bold text-[#141A21] transition hover:bg-[#E8B32E] active:scale-[0.97] sm:text-sm"
                      >
                        <RotateCcw className="size-3.5" />
                        Tampilkan Semua
                      </button>
                    )}
                    <Link
                      href="/produk"
                      className="inline-flex items-center justify-center gap-1.5 rounded-full border border-black/[0.1] bg-transparent px-5 py-2.5 text-xs font-semibold text-[#141A21] transition hover:bg-black/[0.04] dark:border-white/[0.12] dark:text-white dark:hover:bg-white/[0.06] sm:text-sm"
                    >
                      Lihat Katalog
                    </Link>
                  </div>
                </motion.div>
              ) : (
                <motion.div
                  key={`${viewMode}-${category}-${sortBy}-${onlyAvailable}-${onlyFavorites}`}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.24, ease: EASE_OUT_EXPO }}
                  className={
                    viewMode === 'grid'
                      ? 'mt-5 grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5'
                      : 'mt-5 grid grid-cols-1 gap-3 md:grid-cols-2'
                  }
                >
                  {filtered.map((item) => (
                    <RepeatProductCard
                      key={item.product.id}
                      item={item}
                      layout={viewMode}
                      onView={setSelectedItem}
                      isFavorite={favoriteIds.has(item.product.id)}
                      onToggleFavorite={() => void toggleFavorite(item.product.id)}
                    />
                  ))}
                </motion.div>
              )}

              <div className="mt-10 flex flex-col items-start justify-between gap-4 rounded-3xl border border-black/[0.07] bg-white p-5 dark:border-white/[0.07] dark:bg-[#141B23] sm:flex-row sm:items-center sm:p-6">
                <div className="flex items-start gap-3.5">
                  <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-[#F5C242]/15 text-[#A87600] dark:text-[#F5C242]">
                    <ShoppingBag className="size-5" />
                  </span>
                  <div>
                    <h2 className="font-display text-sm font-bold text-[#141A21] dark:text-white sm:text-base">
                      Cari kebutuhan lain di luar riwayat belanja?
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 sm:text-sm">
                      Jelajahi semua produk {site.namaWarung} yang siap diambil
                      atau diantar hari ini.
                    </p>
                  </div>
                </div>
                <Link
                  href="/produk"
                  className="inline-flex w-full shrink-0 items-center justify-center gap-2 rounded-full bg-[#F5C242] px-5 py-2.5 text-xs font-bold text-[#141A21] transition hover:bg-[#E8B32E] active:scale-[0.97] sm:w-auto sm:text-sm"
                >
                  Buka Katalog
                  <ArrowRight className="size-4" />
                </Link>
              </div>
            </>
          )}
        </div>

        <RepeatProductModal
          item={selectedItem}
          onClose={() => setSelectedItem(null)}
          isFavorite={
            selectedItem ? favoriteIds.has(selectedItem.product.id) : false
          }
          onToggleFavorite={() => {
            if (selectedItem) {
              void toggleFavorite(selectedItem.product.id);
            }
          }}
        />
      </div>
    </MotionConfig>
  );
}