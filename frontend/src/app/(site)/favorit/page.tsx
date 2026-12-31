'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import {
  AlertCircle,
  ArrowRight,
  Check,
  CheckSquare,
  ChevronDown,
  Heart,
  LayoutGrid,
  List,
  Loader2,
  LogIn,
  Minus,
  Plus,
  Search,
  ShoppingBag,
  ShoppingCart,
  Square,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { useAuth } from '@/components/providers/AuthProvider';
import { useCart } from '@/components/providers/CartProvider';
import { useToast } from '@/components/providers/ToastProvider';
import { apiFetch, errorMessage } from '@/lib/api';
import { flyFromCart, flyToCart } from '@/lib/flyToCart';
import { formatRupiah } from '@/lib/format';
import { preloadProductCutout } from '@/lib/productCutout';
import type { Product } from '@/lib/types';

type SortOption =
  | 'newest'
  | 'price_asc'
  | 'price_desc'
  | 'name_asc'
  | 'stock_desc';
type ViewMode = 'grid' | 'list';

interface UndoEntry {
  product: Product;
  index: number;
}

const EASE_OUT = [0.22, 1, 0.36, 1] as const;

const SORT_OPTIONS: readonly { value: SortOption; label: string }[] = [
  { value: 'newest', label: 'Terbaru disimpan' },
  { value: 'price_asc', label: 'Harga terendah' },
  { value: 'price_desc', label: 'Harga tertinggi' },
  { value: 'name_asc', label: 'Nama A–Z' },
  { value: 'stock_desc', label: 'Stok terbanyak' },
];

const BADGE_LABELS: Record<string, string> = {
  'best-seller': 'Terlaris',
  bestseller: 'Terlaris',
  terlaris: 'Terlaris',
  promo: 'Promo',
  diskon: 'Diskon',
  baru: 'Baru',
  new: 'Baru',
};

function toSafeNumber(value: unknown): number {
  const num = Number(value);
  return Number.isFinite(num) ? num : 0;
}

function normalizeCategory(raw: string | null | undefined): string {
  const clean = typeof raw === 'string' ? raw.trim() : '';
  return clean || 'Lainnya';
}

function formatBadgeLabel(badge: string | null | undefined): string | null {
  if (typeof badge !== 'string') return null;
  const clean = badge.trim();
  if (!clean) return null;
  const mapped = BADGE_LABELS[clean.toLowerCase()];
  if (mapped) return mapped;
  return clean
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export default function FavoritPage() {
  const { user } = useAuth();
  const { items: cartItems, addItem, setQuantity, removeItem } = useCart();
  const toast = useToast();

  const [items, setItems] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Filter, pencarian, urutan, & tampilan
  const [query, setQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState('all');
  const [onlyInStock, setOnlyInStock] = useState(false);
  const [onlyInCart, setOnlyInCart] = useState(false);
  const [sortBy, setSortBy] = useState<SortOption>('newest');
  const [viewMode, setViewMode] = useState<ViewMode>('grid');

  // Mode pilih banyak (batch actions)
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [confirmBatchDelete, setConfirmBatchDelete] = useState(false);
  const [batchBusy, setBatchBusy] = useState<'cart' | 'remove' | null>(null);

  // Modal detail produk & status aksi per item
  const [selectedProductId, setSelectedProductId] = useState<string | null>(null);
  const [removingIds, setRemovingIds] = useState<Record<string, boolean>>({});
  const [cartBusyIds, setCartBusyIds] = useState<Record<string, boolean>>({});
  const [imgErrors, setImgErrors] = useState<Record<string, boolean>>({});

  // Undo hapus favorit
  const [undoEntry, setUndoEntry] = useState<UndoEntry | null>(null);
  const [restoringUndo, setRestoringUndo] = useState(false);

  const imgRefs = useRef<Record<string, HTMLImageElement | null>>({});
  const mediaRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const modalImgRef = useRef<HTMLImageElement | null>(null);
  const modalMediaRef = useRef<HTMLDivElement | null>(null);

  const toastRef = useRef(toast);
  const mountedRef = useRef(true);
  const loadReqIdRef = useRef(0);
  const undoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    toastRef.current = toast;
  }, [toast]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    };
  }, []);

  const clearUndoTimer = useCallback(() => {
    if (undoTimerRef.current) {
      clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }
  }, []);

  const loadFavorites = useCallback(async () => {
    const reqId = loadReqIdRef.current + 1;
    loadReqIdRef.current = reqId;

    if (!user) {
      setItems([]);
      setLoadError(null);
      setLoading(false);
      setSelectionMode(false);
      setSelectedIds([]);
      setConfirmBatchDelete(false);
      setActiveCategory('all');
      setSelectedProductId(null);
      setUndoEntry(null);
      setImgErrors({});
      clearUndoTimer();
      return;
    }

    setLoading(true);
    setLoadError(null);

    try {
      const favRows = await apiFetch<Array<{ product_id: string }>>('/api/favorites');
      const ids = Array.isArray(favRows)
        ? Array.from(
            new Set(
              favRows
                .map((r) => r?.product_id)
                .filter((id): id is string => typeof id === 'string' && id.trim().length > 0),
            ),
          )
        : [];

      if (loadReqIdRef.current !== reqId || !mountedRef.current) return;

      if (ids.length === 0) {
        setItems([]);
        return;
      }

      const supabase = createClient();
      const { data, error } = await supabase.from('products').select('*').in('id', ids);

      if (error) throw error;
      if (loadReqIdRef.current !== reqId || !mountedRef.current) return;

      const orderMap = new Map<string, number>();
      ids.forEach((id, idx) => orderMap.set(id, idx));

      const ordered = ((data ?? []) as Product[]).sort(
        (a, b) => (orderMap.get(a.id) ?? Number.MAX_SAFE_INTEGER) - (orderMap.get(b.id) ?? Number.MAX_SAFE_INTEGER),
      );
      setItems(ordered);
    } catch (e) {
      if (loadReqIdRef.current !== reqId || !mountedRef.current) return;
      const msg = errorMessage(e);
      setLoadError(msg);
      toastRef.current.error(msg);
      setItems([]);
    } finally {
      if (loadReqIdRef.current === reqId && mountedRef.current) {
        setLoading(false);
      }
    }
  }, [user, clearUndoTimer]);

  useEffect(() => {
    void loadFavorites();
  }, [loadFavorites]);

  // Sinkronkan produk terpilih jika keluar dari daftar favorit
  const selectedProduct = useMemo(
    () => (selectedProductId ? items.find((item) => item.id === selectedProductId) ?? null : null),
    [items, selectedProductId],
  );

  // Kunci scroll & dukung tombol Escape untuk modal detail
  useEffect(() => {
    if (!selectedProduct) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedProductId(null);
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [selectedProduct]);

  // Reset kategori aktif bila seluruh item pada kategori tersebut dihapus
  useEffect(() => {
    if (
      activeCategory !== 'all' &&
      !items.some((item) => normalizeCategory(item.category) === activeCategory)
    ) {
      setActiveCategory('all');
    }
  }, [items, activeCategory]);

  // Peta keranjang berdasarkan product_id -> CartItem (memiliki cartItem.id & quantity)
  const cartByProductId = useMemo(() => {
    const map = new Map<string, (typeof cartItems)[number]>();
    for (const ci of cartItems ?? []) {
      map.set(ci.product_id, ci);
    }
    return map;
  }, [cartItems]);

  // Daftar kategori dinamis lengkap dengan hitungan item
  const categories = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of items) {
      const cat = normalizeCategory(item.category);
      counts.set(cat, (counts.get(cat) ?? 0) + 1);
    }
    const sorted = Array.from(counts.entries()).sort((a, b) => a[0].localeCompare(b[0], 'id'));
    return [
      { key: 'all', label: 'Semua', count: items.length },
      ...sorted.map(([key, count]) => ({ key, label: key, count })),
    ];
  }, [items]);

  const inCartFavoritesCount = useMemo(
    () => items.filter((item) => cartByProductId.has(item.id)).length,
    [items, cartByProductId],
  );

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();

    const list = items.filter((item) => {
      const cat = normalizeCategory(item.category);
      const matchCategory = activeCategory === 'all' || cat === activeCategory;
      const matchSearch =
        !q ||
        item.name.toLowerCase().includes(q) ||
        cat.toLowerCase().includes(q) ||
        (item.description ?? '').toLowerCase().includes(q);
      const matchStock = !onlyInStock || toSafeNumber(item.stock) > 0;
      const matchCart = !onlyInCart || cartByProductId.has(item.id);
      return matchCategory && matchSearch && matchStock && matchCart;
    });

    if (sortBy === 'newest') return list;

    return [...list].sort((a, b) => {
      if (sortBy === 'price_asc') return toSafeNumber(a.price) - toSafeNumber(b.price);
      if (sortBy === 'price_desc') return toSafeNumber(b.price) - toSafeNumber(a.price);
      if (sortBy === 'stock_desc') return toSafeNumber(b.stock) - toSafeNumber(a.stock);
      return a.name.localeCompare(b.name, 'id');
    });
  }, [items, query, activeCategory, onlyInStock, onlyInCart, cartByProductId, sortBy]);

  const hasActiveFilters =
    activeCategory !== 'all' ||
    query.trim().length > 0 ||
    onlyInStock ||
    onlyInCart ||
    sortBy !== 'newest';

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const allFilteredSelected =
    filteredItems.length > 0 && filteredItems.every((item) => selectedSet.has(item.id));

  const setCartBusy = useCallback((productId: string, busy: boolean) => {
    setCartBusyIds((prev) => {
      if (busy) return { ...prev, [productId]: true };
      const next = { ...prev };
      delete next[productId];
      return next;
    });
  }, []);

  const setRemoving = useCallback((productId: string, busy: boolean) => {
    setRemovingIds((prev) => {
      if (busy) return { ...prev, [productId]: true };
      const next = { ...prev };
      delete next[productId];
      return next;
    });
  }, []);

  const handlePreload = useCallback(
    (product: Product) => {
      if (product.image_url && !imgErrors[product.id]) {
        preloadProductCutout(product.image_url);
      }
    },
    [imgErrors],
  );

  const resetFilters = useCallback(() => {
    setActiveCategory('all');
    setQuery('');
    setOnlyInStock(false);
    setOnlyInCart(false);
    setSortBy('newest');
  }, []);

  const toggleSelect = useCallback((productId: string) => {
    setConfirmBatchDelete(false);
    setSelectedIds((prev) =>
      prev.includes(productId) ? prev.filter((id) => id !== productId) : [...prev, productId],
    );
  }, []);

  const toggleSelectAllFiltered = useCallback(() => {
    setConfirmBatchDelete(false);
    const filteredIds = filteredItems.map((item) => item.id);
    if (allFilteredSelected) {
      const removeSet = new Set(filteredIds);
      setSelectedIds((prev) => prev.filter((id) => !removeSet.has(id)));
      return;
    }
    setSelectedIds((prev) => Array.from(new Set([...prev, ...filteredIds])));
  }, [filteredItems, allFilteredSelected]);

  const exitSelectionMode = useCallback(() => {
    setSelectionMode(false);
    setSelectedIds([]);
    setConfirmBatchDelete(false);
  }, []);

  const handleAddToCart = useCallback(
    async (product: Product, triggerEl: HTMLElement | null, fromModal = false) => {
      if (cartBusyIds[product.id]) return;
      const stock = toSafeNumber(product.stock);
      if (stock <= 0) {
        toastRef.current.error('Stok produk sedang habis');
        return;
      }

      handlePreload(product);
      setCartBusy(product.id, true);
      try {
        const ok = await addItem(product, 1);
        if (ok) {
          const sourceEl = fromModal
            ? modalImgRef.current ?? modalMediaRef.current ?? triggerEl
            : imgRefs.current[product.id] ?? mediaRefs.current[product.id] ?? null;

          flyToCart({
            sourceEl,
            fallbackEl: triggerEl,
            imageSrc: !imgErrors[product.id] ? product.image_url : null,
            duration: 640,
          });
        }
      } catch (e) {
        toastRef.current.error(errorMessage(e));
      } finally {
        if (mountedRef.current) setCartBusy(product.id, false);
      }
    },
    [addItem, cartBusyIds, handlePreload, imgErrors, setCartBusy],
  );

  const handleIncrementCart = useCallback(
    async (product: Product, triggerEl: HTMLElement | null, fromModal = false) => {
      if (cartBusyIds[product.id]) return;
      const cartItem = cartByProductId.get(product.id);
      if (!cartItem) {
        await handleAddToCart(product, triggerEl, fromModal);
        return;
      }

      const maxStock = toSafeNumber(product.stock);
      if (cartItem.quantity >= maxStock) {
        toastRef.current.error(
          `Stok maksimal tersisa ${maxStock}${product.unit ? ` ${product.unit}` : ''}`,
        );
        return;
      }

      handlePreload(product);
      setCartBusy(product.id, true);
      try {
        const result: unknown = await setQuantity(cartItem.id, cartItem.quantity + 1);
        if (result !== false) {
          const sourceEl = fromModal
            ? modalImgRef.current ?? modalMediaRef.current ?? triggerEl
            : imgRefs.current[product.id] ?? mediaRefs.current[product.id] ?? null;

          flyToCart({
            sourceEl,
            fallbackEl: triggerEl,
            imageSrc: !imgErrors[product.id] ? product.image_url : null,
            duration: 620,
          });
        }
      } catch (e) {
        toastRef.current.error(errorMessage(e));
      } finally {
        if (mountedRef.current) setCartBusy(product.id, false);
      }
    },
    [cartBusyIds, cartByProductId, handleAddToCart, handlePreload, imgErrors, setCartBusy, setQuantity],
  );

  const handleDecrementCart = useCallback(
    async (product: Product, triggerEl: HTMLElement | null, fromModal = false) => {
      if (cartBusyIds[product.id]) return;
      const cartItem = cartByProductId.get(product.id);
      if (!cartItem) return;

      setCartBusy(product.id, true);
      try {
        const result: unknown =
          cartItem.quantity > 1
            ? await setQuantity(cartItem.id, cartItem.quantity - 1)
            : await removeItem(cartItem.id);

        if (result !== false) {
          const destEl = fromModal
            ? modalImgRef.current ?? modalMediaRef.current ?? null
            : imgRefs.current[product.id] ?? mediaRefs.current[product.id] ?? null;
          const pulseEl = fromModal
            ? modalMediaRef.current ?? null
            : mediaRefs.current[product.id] ?? null;

          flyFromCart({
            destEl,
            pulseEl,
            fallbackEl: triggerEl,
            imageSrc: !imgErrors[product.id] ? product.image_url : null,
            duration: 620,
          });
        }
      } catch (e) {
        toastRef.current.error(errorMessage(e));
      } finally {
        if (mountedRef.current) setCartBusy(product.id, false);
      }
    },
    [cartBusyIds, cartByProductId, imgErrors, removeItem, setCartBusy, setQuantity],
  );

  const handleRemoveFavorite = useCallback(
    async (product: Product) => {
      if (removingIds[product.id]) return;
      setRemoving(product.id, true);
      try {
        const res = await apiFetch<{ product_id: string; is_favorite: boolean }>(
          `/api/favorites/${product.id}`,
          { method: 'POST' },
        );

        if (!mountedRef.current) return;

        if (!res.is_favorite) {
          const prevIndex = items.findIndex((item) => item.id === product.id);
          setItems((prev) => prev.filter((item) => item.id !== product.id));
          setSelectedIds((prev) => prev.filter((id) => id !== product.id));
          if (selectedProductId === product.id) setSelectedProductId(null);

          clearUndoTimer();
          setUndoEntry({ product, index: prevIndex >= 0 ? prevIndex : 0 });
          undoTimerRef.current = setTimeout(() => {
            if (mountedRef.current) setUndoEntry(null);
          }, 5500);
        }
      } catch (e) {
        if (mountedRef.current) toastRef.current.error(errorMessage(e));
      } finally {
        if (mountedRef.current) setRemoving(product.id, false);
      }
    },
    [clearUndoTimer, items, removingIds, selectedProductId, setRemoving],
  );

  const handleUndoRemove = useCallback(async () => {
    if (!undoEntry || restoringUndo) return;
    setRestoringUndo(true);
    clearUndoTimer();

    try {
      const res = await apiFetch<{ product_id: string; is_favorite: boolean }>(
        `/api/favorites/${undoEntry.product.id}`,
        { method: 'POST' },
      );

      if (!mountedRef.current) return;

      if (res.is_favorite) {
        setItems((prev) => {
          if (prev.some((item) => item.id === undoEntry.product.id)) return prev;
          const next = [...prev];
          const insertAt = Math.min(Math.max(undoEntry.index, 0), next.length);
          next.splice(insertAt, 0, undoEntry.product);
          return next;
        });
        toastRef.current.success(`${undoEntry.product.name} dikembalikan ke Favorit`);
      }
      setUndoEntry(null);
    } catch (e) {
      if (mountedRef.current) toastRef.current.error(errorMessage(e));
    } finally {
      if (mountedRef.current) setRestoringUndo(false);
    }
  }, [clearUndoTimer, restoringUndo, undoEntry]);

  const handleBatchAddToCart = useCallback(async () => {
    if (batchBusy || selectedIds.length === 0) return;
    setBatchBusy('cart');
    setConfirmBatchDelete(false);

    const itemById = new Map(items.map((item) => [item.id, item]));
    let added = 0;
    let skippedOutOfStock = 0;
    let skippedAlreadyInCart = 0;

    try {
      for (const id of selectedIds) {
        const product = itemById.get(id);
        if (!product) continue;
        if (toSafeNumber(product.stock) <= 0) {
          skippedOutOfStock += 1;
          continue;
        }
        if (cartByProductId.has(id)) {
          skippedAlreadyInCart += 1;
          continue;
        }
        const ok = await addItem(product, 1);
        if (ok) added += 1;
      }

      if (!mountedRef.current) return;

      const notes: string[] = [];
      if (skippedAlreadyInCart > 0) notes.push(`${skippedAlreadyInCart} sudah ada`);
      if (skippedOutOfStock > 0) notes.push(`${skippedOutOfStock} stok habis`);

      if (added > 0) {
        const suffix = notes.length > 0 ? ` (${notes.join(', ')})` : '';
        toastRef.current.success(`${added} produk ditambahkan ke keranjang${suffix}`);
        exitSelectionMode();
      } else if (notes.length > 0) {
        toastRef.current.error(`Tidak ada produk baru ditambahkan (${notes.join(', ')})`);
      }
    } catch (e) {
      if (mountedRef.current) toastRef.current.error(errorMessage(e));
    } finally {
      if (mountedRef.current) setBatchBusy(null);
    }
  }, [addItem, batchBusy, cartByProductId, exitSelectionMode, items, selectedIds]);

  const handleBatchRemove = useCallback(async () => {
    if (batchBusy || selectedIds.length === 0) return;
    if (!confirmBatchDelete) {
      setConfirmBatchDelete(true);
      return;
    }

    setBatchBusy('remove');
    try {
      const results = await Promise.allSettled(
        selectedIds.map((id) =>
          apiFetch<{ product_id: string; is_favorite: boolean }>(`/api/favorites/${id}`, {
            method: 'POST',
          }),
        ),
      );

      if (!mountedRef.current) return;

      const removedIds = new Set<string>();
      results.forEach((res) => {
        if (res.status === 'fulfilled' && !res.value.is_favorite) {
          removedIds.add(res.value.product_id);
        }
      });

      if (removedIds.size > 0) {
        setItems((prev) => prev.filter((item) => !removedIds.has(item.id)));
        if (selectedProductId && removedIds.has(selectedProductId)) {
          setSelectedProductId(null);
        }
        toastRef.current.success(`${removedIds.size} produk dihapus dari Favorit`);
      }

      const remainingSelected = selectedIds.filter((id) => !removedIds.has(id));
      if (remainingSelected.length === 0) {
        exitSelectionMode();
      } else {
        setSelectedIds(remainingSelected);
        setConfirmBatchDelete(false);
        toastRef.current.error(`${remainingSelected.length} produk gagal dihapus`);
      }
    } finally {
      if (mountedRef.current) setBatchBusy(null);
    }
  }, [batchBusy, confirmBatchDelete, exitSelectionMode, selectedIds, selectedProductId]);

  function renderCartControl(
    product: Product,
    opts?: { compact?: boolean; fromModal?: boolean },
  ) {
    const compact = Boolean(opts?.compact);
    const fromModal = Boolean(opts?.fromModal);
    const stock = toSafeNumber(product.stock);
    const outOfStock = stock <= 0;
    const cartItem = cartByProductId.get(product.id);
    const cartQty = cartItem?.quantity ?? 0;
    const isBusy = Boolean(cartBusyIds[product.id]);

    if (cartQty > 0) {
      const atMax = cartQty >= stock;
      return (
        <div
          role="group"
          aria-label={`Atur jumlah ${product.name} di keranjang`}
          className={`flex items-center justify-between rounded-full border border-black/[0.09] bg-[#F7F8FA] p-1 dark:border-white/[0.1] dark:bg-[#171F28] ${
            fromModal ? 'h-11 flex-1' : compact ? 'h-9 min-w-[108px]' : 'h-9 w-full'
          }`}
        >
          <button
            type="button"
            disabled={isBusy}
            onClick={(e) => void handleDecrementCart(product, e.currentTarget, fromModal)}
            aria-label={
              cartQty === 1
                ? `Hapus ${product.name} dari keranjang`
                : `Kurangi jumlah ${product.name}`
            }
            className={`flex cursor-pointer items-center justify-center rounded-full bg-white text-[#141A21] transition hover:bg-black/[0.06] disabled:cursor-not-allowed disabled:opacity-50 dark:bg-[#141B22] dark:text-white dark:hover:bg-white/[0.12] ${
              fromModal ? 'size-9' : 'size-7'
            }`}
          >
            {cartQty === 1 ? (
              <Trash2 className="size-3.5 text-rose-600 dark:text-rose-400" />
            ) : (
              <Minus className="size-3.5" />
            )}
          </button>

          <span className="inline-flex min-w-[2.25rem] items-center justify-center font-mono text-xs font-bold tabular-nums text-[#141A21] dark:text-white sm:text-[13px]">
            {isBusy ? <Loader2 className="size-3.5 animate-spin text-slate-400" /> : cartQty}
          </span>

          <button
            type="button"
            disabled={isBusy || atMax}
            onClick={(e) => void handleIncrementCart(product, e.currentTarget, fromModal)}
            aria-label={`Tambah jumlah ${product.name}`}
            title={atMax ? 'Batas stok tercapai' : undefined}
            className={`flex cursor-pointer items-center justify-center rounded-full bg-[#F5C242] text-[#141A21] transition hover:bg-[#E8B32E] disabled:cursor-not-allowed disabled:opacity-45 ${
              fromModal ? 'size-9' : 'size-7'
            }`}
          >
            <Plus className="size-3.5" />
          </button>
        </div>
      );
    }

    if (outOfStock) {
      return (
        <button
          type="button"
          disabled
          className={`inline-flex cursor-not-allowed items-center justify-center rounded-full border border-black/[0.07] bg-[#F1F3F6] px-3 text-xs font-semibold text-slate-400 dark:border-white/[0.08] dark:bg-[#171F28] dark:text-slate-500 ${
            fromModal ? 'h-11 flex-1' : compact ? 'h-9 px-3.5' : 'h-9 w-full'
          }`}
        >
          Stok habis
        </button>
      );
    }

    return (
      <button
        type="button"
        disabled={isBusy}
        onClick={(e) => void handleAddToCart(product, e.currentTarget, fromModal)}
        className={`inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-full bg-[#F5C242] px-3.5 text-xs font-semibold text-[#141A21] transition hover:bg-[#E8B32E] disabled:cursor-not-allowed disabled:opacity-65 ${
          fromModal ? 'h-11 flex-1 text-sm' : compact ? 'h-9 shrink-0' : 'h-9 w-full'
        }`}
      >
        {isBusy ? (
          <Loader2 className="size-3.5 animate-spin" />
        ) : (
          <ShoppingCart className="size-3.5" />
        )}
        <span>{compact ? 'Tambah' : 'Tambah Keranjang'}</span>
      </button>
    );
  }

  const modalCartQty = selectedProduct
    ? cartByProductId.get(selectedProduct.id)?.quantity ?? 0
    : 0;
  const modalStock = selectedProduct ? toSafeNumber(selectedProduct.stock) : 0;
  const modalPrice = selectedProduct ? toSafeNumber(selectedProduct.price) : 0;
  const modalBadge = selectedProduct ? formatBadgeLabel(selectedProduct.badge) : null;
  const modalHasImage = Boolean(
    selectedProduct?.image_url && !imgErrors[selectedProduct.id],
  );

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-[#F7F8FA] pb-28 text-[#141A21] dark:bg-[#0F1419] dark:text-white lg:pb-20">
        {/* Header & Filter Bar */}
        <section className="border-b border-black/[0.06] bg-[#F7F8FA] pb-5 pt-24 dark:border-white/[0.08] dark:bg-[#0F1419] lg:pt-28">
          <div className="container-page">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div className="space-y-1">
                <h1 className="font-display text-2xl font-bold tracking-tight text-[#141A21] dark:text-white sm:text-3xl">
                  Favorit
                </h1>
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  {user && items.length > 0 ? (
                    <>
                      <span className="font-mono font-semibold tabular-nums text-[#141A21] dark:text-slate-200">
                        {items.length}
                      </span>{' '}
                      produk tersimpan
                      {inCartFavoritesCount > 0 && (
                        <>
                          {' '}
                          ·{' '}
                          <span className="font-mono font-semibold tabular-nums text-[#8E6A0A] dark:text-[#F5C242]">
                            {inCartFavoritesCount}
                          </span>{' '}
                          di keranjang
                        </>
                      )}
                    </>
                  ) : (
                    'Produk yang kamu simpan dari katalog.'
                  )}
                </p>
              </div>

              {user && items.length > 0 && (
                <div className="relative w-full sm:w-64 lg:w-72">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Cari nama atau kategori…"
                    aria-label="Cari produk favorit"
                    className="w-full rounded-full border border-black/[0.08] bg-white py-2 pl-10 pr-9 text-sm text-[#141A21] outline-none transition placeholder:text-slate-400 focus:border-[#8E6A0A]/50 dark:border-white/[0.08] dark:bg-[#141B22] dark:text-white dark:placeholder:text-slate-500 dark:focus:border-[#F5C242]/60"
                  />
                  {query && (
                    <button
                      type="button"
                      onClick={() => setQuery('')}
                      aria-label="Hapus pencarian"
                      className="absolute right-2 top-1/2 flex size-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-slate-400 transition hover:bg-black/[0.05] hover:text-[#141A21] dark:hover:bg-white/[0.08] dark:hover:text-white"
                    >
                      <X className="size-3.5" />
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Filter Kategori Dinamis */}
            {user && !loading && items.length > 0 && (
              <>
                <div className="mt-5 -mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
                  {categories.map((cat) => {
                    const active = activeCategory === cat.key;
                    return (
                      <button
                        key={cat.key}
                        type="button"
                        onClick={() => setActiveCategory(cat.key)}
                        aria-pressed={active}
                        className={`relative shrink-0 cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors sm:text-[13px] ${
                          active
                            ? 'text-[#141A21]'
                            : 'border border-black/[0.07] bg-white text-slate-600 hover:border-black/[0.15] hover:text-[#141A21] dark:border-white/[0.08] dark:bg-[#141B22] dark:text-slate-400 dark:hover:border-white/[0.16] dark:hover:text-white'
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="fav-category-active"
                            transition={{
                              type: 'spring',
                              stiffness: 440,
                              damping: 36,
                            }}
                            className="absolute inset-0 rounded-full bg-[#F5C242]"
                          />
                        )}
                        <span className="relative z-10 inline-flex items-center gap-1.5">
                          <span>{cat.label}</span>
                          <span
                            className={`font-mono text-[11px] tabular-nums ${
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
                </div>

                {/* Toolbar Sekunder: Filter Status, Sort, Pilih Banyak, View Mode */}
                <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setOnlyInStock((prev) => !prev)}
                      aria-pressed={onlyInStock}
                      className={`cursor-pointer rounded-full px-3 py-1 text-[11px] font-semibold transition sm:text-xs ${
                        onlyInStock
                          ? 'bg-[#141A21] text-white dark:bg-white dark:text-[#141A21]'
                          : 'border border-black/[0.08] bg-white text-slate-600 hover:border-black/[0.16] dark:border-white/[0.08] dark:bg-[#141B22] dark:text-slate-400 dark:hover:border-white/[0.18]'
                      }`}
                    >
                      Stok tersedia
                    </button>

                    <button
                      type="button"
                      onClick={() => setOnlyInCart((prev) => !prev)}
                      aria-pressed={onlyInCart}
                      className={`cursor-pointer rounded-full px-3 py-1 text-[11px] font-semibold transition sm:text-xs ${
                        onlyInCart
                          ? 'bg-[#141A21] text-white dark:bg-white dark:text-[#141A21]'
                          : 'border border-black/[0.08] bg-white text-slate-600 hover:border-black/[0.16] dark:border-white/[0.08] dark:bg-[#141B22] dark:text-slate-400 dark:hover:border-white/[0.18]'
                      }`}
                    >
                      Di keranjang
                    </button>

                    {hasActiveFilters && (
                      <button
                        type="button"
                        onClick={resetFilters}
                        className="cursor-pointer px-2 py-1 text-[11px] font-semibold text-[#8E6A0A] transition hover:text-[#141A21] dark:text-[#F5C242] dark:hover:text-white sm:text-xs"
                      >
                        Reset
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <div className="relative">
                      <select
                        value={sortBy}
                        onChange={(e) => setSortBy(e.target.value as SortOption)}
                        aria-label="Urutkan produk favorit"
                        className="h-8 cursor-pointer appearance-none rounded-full border border-black/[0.08] bg-white pl-3 pr-7 text-[11px] font-semibold text-[#141A21] outline-none transition hover:border-black/[0.16] dark:border-white/[0.08] dark:bg-[#141B22] dark:text-white dark:hover:border-white/[0.18] sm:text-xs"
                      >
                        {SORT_OPTIONS.map((opt) => (
                          <option
                            key={opt.value}
                            value={opt.value}
                            className="bg-white text-[#141A21] dark:bg-[#141B22] dark:text-white"
                          >
                            {opt.label}
                          </option>
                        ))}
                      </select>
                      <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 size-3.5 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        selectionMode ? exitSelectionMode() : setSelectionMode(true)
                      }
                      aria-pressed={selectionMode}
                      className={`h-8 cursor-pointer rounded-full px-3 text-[11px] font-semibold transition sm:text-xs ${
                        selectionMode
                          ? 'bg-[#141A21] text-white dark:bg-white dark:text-[#141A21]'
                          : 'border border-black/[0.08] bg-white text-slate-600 hover:border-black/[0.16] hover:text-[#141A21] dark:border-white/[0.08] dark:bg-[#141B22] dark:text-slate-400 dark:hover:border-white/[0.18] dark:hover:text-white'
                      }`}
                    >
                      {selectionMode ? 'Selesai' : 'Pilih'}
                    </button>

                    <div
                      role="group"
                      aria-label="Mode tampilan daftar"
                      className="inline-flex h-8 items-center rounded-full border border-black/[0.08] bg-white p-0.5 dark:border-white/[0.08] dark:bg-[#141B22]"
                    >
                      <button
                        type="button"
                        onClick={() => setViewMode('grid')}
                        aria-label="Tampilan grid"
                        aria-pressed={viewMode === 'grid'}
                        className={`relative flex size-7 cursor-pointer items-center justify-center rounded-full transition-colors ${
                          viewMode === 'grid'
                            ? 'text-[#141A21] dark:text-white'
                            : 'text-slate-400 hover:text-[#141A21] dark:text-slate-500 dark:hover:text-white'
                        }`}
                      >
                        {viewMode === 'grid' && (
                          <motion.span
                            layoutId="fav-view-mode"
                            transition={{
                              type: 'spring',
                              stiffness: 460,
                              damping: 36,
                            }}
                            className="absolute inset-0 rounded-full bg-[#F7F8FA] dark:bg-[#1E2732]"
                          />
                        )}
                        <LayoutGrid className="relative z-10 size-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => setViewMode('list')}
                        aria-label="Tampilan daftar"
                        aria-pressed={viewMode === 'list'}
                        className={`relative flex size-7 cursor-pointer items-center justify-center rounded-full transition-colors ${
                          viewMode === 'list'
                            ? 'text-[#141A21] dark:text-white'
                            : 'text-slate-400 hover:text-[#141A21] dark:text-slate-500 dark:hover:text-white'
                        }`}
                      >
                        {viewMode === 'list' && (
                          <motion.span
                            layoutId="fav-view-mode"
                            transition={{
                              type: 'spring',
                              stiffness: 460,
                              damping: 36,
                            }}
                            className="absolute inset-0 rounded-full bg-[#F7F8FA] dark:bg-[#1E2732]"
                          />
                        )}
                        <List className="relative z-10 size-3.5" />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Bar Seleksi Cepat saat Mode Pilih Aktif */}
                <AnimatePresence initial={false}>
                  {selectionMode && filteredItems.length > 0 && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.18, ease: EASE_OUT }}
                      className="overflow-hidden"
                    >
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-black/[0.07] bg-white px-3.5 py-2 text-xs dark:border-white/[0.08] dark:bg-[#141B22]">
                        <button
                          type="button"
                          onClick={toggleSelectAllFiltered}
                          className="inline-flex cursor-pointer items-center gap-2 font-semibold text-[#141A21] transition hover:text-[#8E6A0A] dark:text-white dark:hover:text-[#F5C242]"
                        >
                          {allFilteredSelected ? (
                            <CheckSquare className="size-4 text-[#8E6A0A] dark:text-[#F5C242]" />
                          ) : (
                            <Square className="size-4 text-slate-400 dark:text-slate-500" />
                          )}
                          <span>
                            {allFilteredSelected
                              ? 'Batalkan pilih semua'
                              : `Pilih semua (${filteredItems.length})`}
                          </span>
                        </button>
                        <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                          {selectedIds.length} dipilih
                        </span>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </>
            )}
          </div>
        </section>

        {/* Konten Utama */}
        <div className="container-page pt-6 sm:pt-7">
          {!user ? (
            <div className="mx-auto mt-6 max-w-sm rounded-3xl border border-black/[0.06] bg-white px-6 py-12 text-center dark:border-white/[0.08] dark:bg-[#141B22]">
              <div className="mx-auto flex size-11 items-center justify-center rounded-2xl bg-[#F7F8FA] text-slate-400 dark:bg-[#171F28] dark:text-slate-500">
                <Heart className="size-5" />
              </div>
              <h2 className="mt-4 font-display text-base font-bold tracking-tight text-[#141A21] dark:text-white">
                Masuk untuk melihat favorit
              </h2>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                Daftar simpanan terhubung ke akunmu dan bisa diakses di semua perangkat.
              </p>
              <Link
                href="/login"
                className="mt-5 inline-flex items-center justify-center gap-1.5 rounded-full bg-[#F5C242] px-5 py-2.5 text-xs font-semibold text-[#141A21] transition hover:bg-[#E8B32E]"
              >
                <LogIn className="size-3.5" />
                Masuk / Daftar
              </Link>
            </div>
          ) : loading ? (
            <div className="grid grid-cols-2 gap-3.5 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">
              {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                <div
                  key={n}
                  className="overflow-hidden rounded-2xl border border-black/[0.06] bg-white dark:border-white/[0.08] dark:bg-[#141B22]"
                >
                  <div className="aspect-square animate-pulse bg-[#ECEFF3] dark:bg-[#171F28]" />
                  <div className="space-y-2 p-3.5 sm:p-4">
                    <div className="h-3 w-16 animate-pulse rounded bg-[#ECEFF3] dark:bg-[#171F28]" />
                    <div className="h-4 w-4/5 animate-pulse rounded bg-[#ECEFF3] dark:bg-[#171F28]" />
                    <div className="h-4 w-1/2 animate-pulse rounded bg-[#ECEFF3] dark:bg-[#171F28]" />
                    <div className="h-9 w-full animate-pulse rounded-full bg-[#ECEFF3] dark:bg-[#171F28]" />
                  </div>
                </div>
              ))}
            </div>
          ) : loadError ? (
            <div className="mx-auto mt-6 max-w-sm rounded-3xl border border-rose-500/20 bg-white px-6 py-10 text-center dark:border-rose-400/20 dark:bg-[#141B22]">
              <div className="mx-auto flex size-11 items-center justify-center rounded-2xl bg-rose-500/10 text-rose-600 dark:text-rose-400">
                <AlertCircle className="size-5" />
              </div>
              <h2 className="mt-4 font-display text-base font-bold tracking-tight text-[#141A21] dark:text-white">
                Gagal memuat favorit
              </h2>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{loadError}</p>
              <button
                type="button"
                onClick={() => void loadFavorites()}
                className="mt-5 inline-flex cursor-pointer items-center justify-center rounded-full bg-[#F5C242] px-5 py-2 text-xs font-semibold text-[#141A21] transition hover:bg-[#E8B32E]"
              >
                Coba Lagi
              </button>
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="mx-auto mt-6 max-w-sm rounded-3xl border border-black/[0.06] bg-white px-6 py-12 text-center dark:border-white/[0.08] dark:bg-[#141B22]">
              <div className="mx-auto flex size-11 items-center justify-center rounded-2xl bg-[#F7F8FA] text-slate-400 dark:bg-[#171F28] dark:text-slate-500">
                <ShoppingBag className="size-5" />
              </div>
              <h2 className="mt-4 font-display text-base font-bold tracking-tight text-[#141A21] dark:text-white">
                {hasActiveFilters ? 'Produk tidak ditemukan' : 'Belum ada produk favorit'}
              </h2>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                {hasActiveFilters
                  ? 'Coba ubah kategori, kata kunci, atau filter yang aktif.'
                  : 'Tekan ikon hati pada produk di katalog untuk menyimpannya di sini.'}
              </p>
              {hasActiveFilters ? (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="mt-5 inline-flex cursor-pointer items-center justify-center rounded-full bg-[#F5C242] px-5 py-2 text-xs font-semibold text-[#141A21] transition hover:bg-[#E8B32E]"
                >
                  Reset Filter
                </button>
              ) : (
                <Link
                  href="/produk"
                  className="mt-5 inline-flex items-center justify-center gap-1.5 rounded-full bg-[#F5C242] px-5 py-2 text-xs font-semibold text-[#141A21] transition hover:bg-[#E8B32E]"
                >
                  Jelajahi Produk
                  <ArrowRight className="size-3.5" />
                </Link>
              )}
            </div>
          ) : (
            <AnimatePresence mode="wait">
              {viewMode === 'grid' ? (
                <motion.div
                  key="fav-grid-view"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.18, ease: EASE_OUT }}
                  className="grid grid-cols-2 gap-3.5 sm:gap-4 md:grid-cols-3 lg:grid-cols-4"
                >
                  <AnimatePresence mode="popLayout">
                    {filteredItems.map((item) => {
                      const stock = toSafeNumber(item.stock);
                      const price = toSafeNumber(item.price);
                      const outOfStock = stock <= 0;
                      const lowStock = stock > 0 && stock <= 5;
                      const hasImage = Boolean(item.image_url && !imgErrors[item.id]);
                      const categoryLabel = normalizeCategory(item.category);
                      const badgeLabel = formatBadgeLabel(item.badge);
                      const isSelected = selectedSet.has(item.id);
                      const isRemoving = Boolean(removingIds[item.id]);

                      return (
                        <motion.article
                          key={item.id}
                          layout="position"
                          initial={{ opacity: 0, scale: 0.96 }}
                          animate={{ opacity: 1, scale: 1 }}
                          exit={{ opacity: 0, scale: 0.94 }}
                          transition={{ duration: 0.2, ease: EASE_OUT }}
                          onPointerEnter={() => handlePreload(item)}
                          onTouchStart={() => handlePreload(item)}
                          onFocus={() => handlePreload(item)}
                          className={`group flex h-full flex-col overflow-hidden rounded-2xl border bg-white transition-colors duration-200 dark:bg-[#141B22] ${
                            selectionMode && isSelected
                              ? 'border-[#8E6A0A] ring-1 ring-[#F5C242]/60 dark:border-[#F5C242]'
                              : 'border-black/[0.07] hover:border-black/[0.16] dark:border-white/[0.08] dark:hover:border-white/[0.18]'
                          }`}
                        >
                          {/* Area Media */}
                          <div
                            ref={(el) => {
                              mediaRefs.current[item.id] = el;
                            }}
                            className={`relative aspect-square w-full overflow-hidden border-b border-black/[0.05] dark:border-white/[0.06] ${
                              hasImage
                                ? 'bg-white'
                                : 'bg-[#F1F3F6] dark:bg-[#171F28]'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() =>
                                selectionMode
                                  ? toggleSelect(item.id)
                                  : setSelectedProductId(item.id)
                              }
                              aria-label={
                                selectionMode
                                  ? `${isSelected ? 'Batal pilih' : 'Pilih'} ${item.name}`
                                  : `Lihat detail ${item.name}`
                              }
                              className={`flex size-full cursor-pointer items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#F5C242] ${
                                hasImage ? 'p-3.5 sm:p-4' : ''
                              }`}
                            >
                              {hasImage ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                  ref={(el) => {
                                    imgRefs.current[item.id] = el;
                                  }}
                                  src={item.image_url!}
                                  alt={item.name}
                                  loading="lazy"
                                  decoding="async"
                                  referrerPolicy="no-referrer"
                                  onError={() =>
                                    setImgErrors((prev) => ({
                                      ...prev,
                                      [item.id]: true,
                                    }))
                                  }
                                  className={`h-full w-full object-contain transition-transform duration-300 ease-out group-hover:scale-[1.03] ${
                                    outOfStock ? 'opacity-50 grayscale' : ''
                                  }`}
                                />
                              ) : (
                                <ShoppingBag className="size-9 text-slate-300 dark:text-slate-600" />
                              )}
                            </button>

                            {/* Maksimal 1 label di pojok kiri atas */}
                            {outOfStock ? (
                              <span className="pointer-events-none absolute left-2.5 top-2.5 rounded-full bg-[#141A21]/80 px-2 py-0.5 text-[10px] font-semibold text-white">
                                Habis
                              </span>
                            ) : (
                              badgeLabel && (
                                <span className="pointer-events-none absolute left-2.5 top-2.5 rounded-full bg-[#F5C242] px-2 py-0.5 text-[10px] font-semibold text-[#141A21]">
                                  {badgeLabel}
                                </span>
                              )
                            )}

                            {/* Checkbox Seleksi atau Tombol Hapus */}
                            {selectionMode ? (
                              <button
                                type="button"
                                onClick={() => toggleSelect(item.id)}
                                aria-label={
                                  isSelected
                                    ? `Batal pilih ${item.name}`
                                    : `Pilih ${item.name}`
                                }
                                className={`absolute right-2.5 top-2.5 flex size-7 cursor-pointer items-center justify-center rounded-full border transition ${
                                  isSelected
                                    ? 'border-[#F5C242] bg-[#F5C242] text-[#141A21]'
                                    : 'border-black/[0.14] bg-white/95 text-transparent hover:border-[#8E6A0A]'
                                }`}
                              >
                                <Check className="size-3.5 stroke-[2.75]" />
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => void handleRemoveFavorite(item)}
                                disabled={isRemoving}
                                aria-label={`Hapus ${item.name} dari favorit`}
                                className="absolute right-2.5 top-2.5 flex size-8 cursor-pointer items-center justify-center rounded-full border border-black/[0.08] bg-white/95 text-slate-400 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 disabled:cursor-not-allowed disabled:opacity-50"
                              >
                                {isRemoving ? (
                                  <Loader2 className="size-3.5 animate-spin" />
                                ) : (
                                  <Trash2 className="size-3.5" />
                                )}
                              </button>
                            )}
                          </div>

                          {/* Body Kartu */}
                          <div className="flex flex-1 flex-col p-3.5 sm:p-4">
                            <div className="flex items-center justify-between gap-2 text-[11px]">
                              <span className="truncate font-medium text-slate-500 dark:text-slate-400">
                                {categoryLabel}
                              </span>
                              {lowStock && (
                                <span className="shrink-0 font-mono text-[10.5px] font-semibold tabular-nums text-[#8E6A0A] dark:text-[#F5C242]">
                                  Sisa {stock}
                                </span>
                              )}
                            </div>

                            <button
                              type="button"
                              onClick={() =>
                                selectionMode
                                  ? toggleSelect(item.id)
                                  : setSelectedProductId(item.id)
                              }
                              className="mt-1 line-clamp-2 cursor-pointer text-left font-display text-[13px] font-semibold leading-snug tracking-tight text-[#141A21] transition hover:text-[#8E6A0A] dark:text-white dark:hover:text-[#F5C242] sm:text-sm"
                            >
                              {item.name}
                            </button>

                            <div className="mt-auto pt-3">
                              <p className="font-mono text-sm font-bold tabular-nums text-[#141A21] dark:text-white sm:text-[15px]">
                                {formatRupiah(price)}
                                {item.unit?.trim() && (
                                  <span className="ml-1 font-sans text-[11px] font-normal text-slate-500 dark:text-slate-400">
                                    / {item.unit}
                                  </span>
                                )}
                              </p>

                              <div className="mt-2.5">{renderCartControl(item)}</div>
                            </div>
                          </div>
                        </motion.article>
                      );
                    })}
                  </AnimatePresence>
                </motion.div>
              ) : (
                <motion.div
                  key="fav-list-view"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.18, ease: EASE_OUT }}
                  className="space-y-2.5"
                >
                  <AnimatePresence mode="popLayout">
                    {filteredItems.map((item) => {
                      const stock = toSafeNumber(item.stock);
                      const price = toSafeNumber(item.price);
                      const outOfStock = stock <= 0;
                      const lowStock = stock > 0 && stock <= 5;
                      const hasImage = Boolean(item.image_url && !imgErrors[item.id]);
                      const categoryLabel = normalizeCategory(item.category);
                      const isSelected = selectedSet.has(item.id);
                      const isRemoving = Boolean(removingIds[item.id]);

                      return (
                        <motion.article
                          key={item.id}
                          layout="position"
                          initial={{ opacity: 0, y: 8 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, x: -12 }}
                          transition={{ duration: 0.2, ease: EASE_OUT }}
                          onPointerEnter={() => handlePreload(item)}
                          onTouchStart={() => handlePreload(item)}
                          className={`flex flex-col gap-3 rounded-2xl border bg-white p-3 transition-colors dark:bg-[#141B22] sm:flex-row sm:items-center sm:gap-4 sm:p-3.5 ${
                            selectionMode && isSelected
                              ? 'border-[#8E6A0A] ring-1 ring-[#F5C242]/60 dark:border-[#F5C242]'
                              : 'border-black/[0.07] hover:border-black/[0.16] dark:border-white/[0.08] dark:hover:border-white/[0.18]'
                          }`}
                        >
                          <div className="flex min-w-0 flex-1 items-center gap-3">
                            {selectionMode && (
                              <button
                                type="button"
                                onClick={() => toggleSelect(item.id)}
                                aria-label={
                                  isSelected
                                    ? `Batal pilih ${item.name}`
                                    : `Pilih ${item.name}`
                                }
                                className={`flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-full border transition ${
                                  isSelected
                                    ? 'border-[#F5C242] bg-[#F5C242] text-[#141A21]'
                                    : 'border-black/[0.16] bg-white text-transparent dark:border-white/[0.2] dark:bg-[#171F28]'
                                }`}
                              >
                                <Check className="size-3.5 stroke-[2.75]" />
                              </button>
                            )}

                            <div
                              ref={(el) => {
                                mediaRefs.current[item.id] = el;
                              }}
                              className={`size-20 shrink-0 overflow-hidden rounded-xl border border-black/[0.05] dark:border-white/[0.06] sm:size-[76px] ${
                                hasImage
                                  ? 'bg-white'
                                  : 'bg-[#F1F3F6] dark:bg-[#171F28]'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() =>
                                  selectionMode
                                    ? toggleSelect(item.id)
                                    : setSelectedProductId(item.id)
                                }
                                aria-label={`Lihat detail ${item.name}`}
                                className={`flex size-full cursor-pointer items-center justify-center ${
                                  hasImage ? 'p-2' : ''
                                }`}
                              >
                                {hasImage ? (
                                  // eslint-disable-next-line @next/next/no-img-element
                                  <img
                                    ref={(el) => {
                                      imgRefs.current[item.id] = el;
                                    }}
                                    src={item.image_url!}
                                    alt={item.name}
                                    loading="lazy"
                                    decoding="async"
                                    referrerPolicy="no-referrer"
                                    onError={() =>
                                      setImgErrors((prev) => ({
                                        ...prev,
                                        [item.id]: true,
                                      }))
                                    }
                                    className={`h-full w-full object-contain ${
                                      outOfStock ? 'opacity-50 grayscale' : ''
                                    }`}
                                  />
                                ) : (
                                  <ShoppingBag className="size-6 text-slate-300 dark:text-slate-600" />
                                )}
                              </button>
                            </div>

                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px]">
                                <span className="font-medium text-slate-500 dark:text-slate-400">
                                  {categoryLabel}
                                </span>
                                {outOfStock ? (
                                  <span className="font-semibold text-rose-600 dark:text-rose-400">
                                    Stok habis
                                  </span>
                                ) : lowStock ? (
                                  <span className="font-mono font-semibold tabular-nums text-[#8E6A0A] dark:text-[#F5C242]">
                                    Sisa {stock}
                                  </span>
                                ) : null}
                              </div>

                              <button
                                type="button"
                                onClick={() =>
                                  selectionMode
                                    ? toggleSelect(item.id)
                                    : setSelectedProductId(item.id)
                                }
                                className="mt-0.5 line-clamp-1 cursor-pointer text-left font-display text-sm font-bold tracking-tight text-[#141A21] transition hover:text-[#8E6A0A] dark:text-white dark:hover:text-[#F5C242]"
                              >
                                {item.name}
                              </button>

                              <p className="mt-0.5 font-mono text-sm font-bold tabular-nums text-[#141A21] dark:text-white">
                                {formatRupiah(price)}
                                {item.unit?.trim() && (
                                  <span className="ml-1 font-sans text-[11px] font-normal text-slate-500 dark:text-slate-400">
                                    / {item.unit}
                                  </span>
                                )}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center justify-end gap-2 border-t border-black/[0.05] pt-2.5 dark:border-white/[0.06] sm:border-t-0 sm:pt-0">
                            {renderCartControl(item, { compact: true })}

                            {!selectionMode && (
                              <button
                                type="button"
                                onClick={() => void handleRemoveFavorite(item)}
                                disabled={isRemoving}
                                aria-label={`Hapus ${item.name} dari favorit`}
                                className="flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full border border-black/[0.08] bg-[#F7F8FA] text-slate-400 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50 dark:border-white/[0.08] dark:bg-[#171F28] dark:hover:border-rose-500/30 dark:hover:bg-rose-500/10 dark:hover:text-rose-400"
                              >
                                {isRemoving ? (
                                  <Loader2 className="size-3.5 animate-spin" />
                                ) : (
                                  <Trash2 className="size-3.5" />
                                )}
                              </button>
                            )}
                          </div>
                        </motion.article>
                      );
                    })}
                  </AnimatePresence>
                </motion.div>
              )}
            </AnimatePresence>
          )}
        </div>

        {/* Bilah Aksi Massal Mengambang */}
        <AnimatePresence>
          {selectionMode && selectedIds.length > 0 && (
            <motion.div
              key="fav-batch-bar"
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 18 }}
              transition={{ duration: 0.2, ease: EASE_OUT }}
              className="fixed bottom-24 left-1/2 z-40 flex w-[calc(100%-2rem)] max-w-md -translate-x-1/2 items-center justify-between gap-2 rounded-full border border-black/[0.1] bg-white px-4 py-2.5 shadow-[0_18px_48px_-14px_rgba(0,0,0,0.28)] dark:border-white/[0.12] dark:bg-[#171F28] lg:bottom-6"
            >
              <span className="truncate font-mono text-xs font-semibold tabular-nums text-[#141A21] dark:text-white">
                {confirmBatchDelete ? `Hapus ${selectedIds.length}?` : `${selectedIds.length} dipilih`}
              </span>

              <div className="flex shrink-0 items-center gap-1.5">
                {confirmBatchDelete ? (
                  <>
                    <button
                      type="button"
                      disabled={batchBusy !== null}
                      onClick={() => setConfirmBatchDelete(false)}
                      className="cursor-pointer rounded-full border border-black/[0.08] px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-black/[0.04] dark:border-white/[0.1] dark:text-slate-300 dark:hover:bg-white/[0.08]"
                    >
                      Batal
                    </button>
                    <button
                      type="button"
                      disabled={batchBusy !== null}
                      onClick={() => void handleBatchRemove()}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-rose-600 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-rose-700 disabled:opacity-60"
                    >
                      {batchBusy === 'remove' && <Loader2 className="size-3.5 animate-spin" />}
                      Ya, hapus
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      disabled={batchBusy !== null}
                      onClick={() => void handleBatchRemove()}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-black/[0.08] px-3 py-1.5 text-xs font-semibold text-rose-600 transition hover:bg-rose-50 disabled:opacity-60 dark:border-white/[0.1] dark:text-rose-400 dark:hover:bg-rose-500/10"
                    >
                      <Trash2 className="size-3.5" />
                      Hapus
                    </button>
                    <button
                      type="button"
                      disabled={batchBusy !== null}
                      onClick={() => void handleBatchAddToCart()}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#F5C242] px-3.5 py-1.5 text-xs font-semibold text-[#141A21] transition hover:bg-[#E8B32E] disabled:opacity-60"
                    >
                      {batchBusy === 'cart' ? (
                        <Loader2 className="size-3.5 animate-spin" />
                      ) : (
                        <ShoppingCart className="size-3.5" />
                      )}
                      Ke Keranjang
                    </button>
                  </>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Bilah Undo Hapus Favorit */}
        <AnimatePresence>
          {undoEntry && !(selectionMode && selectedIds.length > 0) && (
            <motion.div
              key={`fav-undo-${undoEntry.product.id}`}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 12 }}
              transition={{ duration: 0.2, ease: EASE_OUT }}
              className="fixed bottom-24 left-1/2 z-40 flex w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 items-center justify-between gap-3 rounded-full border border-white/[0.12] bg-[#141A21] px-4 py-2.5 text-xs text-white shadow-xl dark:border-white/[0.12] dark:bg-[#1E2732] lg:bottom-6"
            >
              <span className="truncate">
                <span className="font-semibold">{undoEntry.product.name}</span> dihapus
              </span>
              <button
                type="button"
                disabled={restoringUndo}
                onClick={() => void handleUndoRemove()}
                className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full bg-[#F5C242] px-3 py-1 font-semibold text-[#141A21] transition hover:bg-[#E8B32E] disabled:opacity-60"
              >
                {restoringUndo ? (
                  <Loader2 className="size-3 animate-spin" />
                ) : (
                  <Undo2 className="size-3" />
                )}
                Urungkan
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Modal Detail Produk — Horizontal Split Kompak */}
        <AnimatePresence>
          {selectedProduct && (
            <motion.div
              key="fav-detail-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              onClick={() => setSelectedProductId(null)}
              className="fixed inset-0 z-50 flex cursor-pointer items-center justify-center bg-black/70 p-4 backdrop-blur-[2px]"
            >
              <motion.div
                key={`fav-detail-${selectedProduct.id}`}
                role="dialog"
                aria-modal="true"
                aria-labelledby="fav-detail-title"
                initial={{ opacity: 0, scale: 0.96, y: 8 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.97, y: 6 }}
                transition={{ duration: 0.2, ease: EASE_OUT }}
                onClick={(e) => e.stopPropagation()}
                className="relative flex max-h-[calc(100vh-2rem)] w-full max-w-[360px] cursor-default flex-col overflow-y-auto rounded-3xl border border-black/[0.08] bg-white shadow-[0_24px_60px_-16px_rgba(0,0,0,0.35)] dark:border-white/[0.1] dark:bg-[#141B22] sm:max-w-[660px] sm:flex-row sm:overflow-hidden"
              >
                {/* Kiri: Stage Foto */}
                <div
                  ref={modalMediaRef}
                  className={`relative flex h-[220px] w-full shrink-0 items-center justify-center border-b border-black/[0.06] dark:border-white/[0.08] sm:h-auto sm:min-h-[300px] sm:w-[276px] sm:border-b-0 sm:border-r ${
                    modalHasImage
                      ? 'bg-white p-5 sm:p-6'
                      : 'bg-[#F1F3F6] dark:bg-[#171F28]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setSelectedProductId(null)}
                    aria-label="Tutup detail produk"
                    className="absolute right-3 top-3 flex size-8 cursor-pointer items-center justify-center rounded-full bg-black/[0.06] text-[#141A21] transition hover:bg-black/[0.12] sm:hidden"
                  >
                    <X className="size-4" />
                  </button>

                  {modalHasImage ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      ref={modalImgRef}
                      src={selectedProduct.image_url!}
                      alt={selectedProduct.name}
                      referrerPolicy="no-referrer"
                      className={`h-full max-h-[220px] w-full object-contain sm:max-h-[260px] ${
                        modalStock <= 0 ? 'opacity-50 grayscale' : ''
                      }`}
                    />
                  ) : (
                    <ShoppingBag className="size-12 text-slate-300 dark:text-slate-600" />
                  )}
                </div>

                {/* Kanan: Detail Produk & Kontrol Keranjang */}
                <div className="relative flex min-w-0 flex-1 flex-col justify-between p-5 sm:p-6">
                  <button
                    type="button"
                    onClick={() => setSelectedProductId(null)}
                    aria-label="Tutup detail produk"
                    className="absolute right-4 top-4 hidden size-8 cursor-pointer items-center justify-center rounded-full text-slate-400 transition hover:bg-black/[0.05] hover:text-[#141A21] dark:hover:bg-white/[0.08] dark:hover:text-white sm:flex"
                  >
                    <X className="size-4" />
                  </button>

                  <div>
                    <div className="flex flex-wrap items-center gap-2 sm:pr-8">
                      <span className="rounded-full bg-black/[0.05] px-2.5 py-0.5 text-[11px] font-semibold text-slate-600 dark:bg-white/[0.08] dark:text-slate-300">
                        {normalizeCategory(selectedProduct.category)}
                      </span>
                      {modalBadge && (
                        <span className="rounded-full bg-[#F5C242]/20 px-2.5 py-0.5 text-[11px] font-semibold text-[#8E6A0A] dark:bg-[#F5C242]/15 dark:text-[#F5C242]">
                          {modalBadge}
                        </span>
                      )}
                    </div>

                    <h2
                      id="fav-detail-title"
                      className="mt-2.5 font-display text-lg font-bold leading-snug tracking-tight text-[#141A21] dark:text-white sm:pr-8 sm:text-xl"
                    >
                      {selectedProduct.name}
                    </h2>

                    <p className="mt-1.5 font-mono text-lg font-bold tabular-nums text-[#8E6A0A] dark:text-[#F5C242]">
                      {formatRupiah(modalPrice)}
                      {selectedProduct.unit?.trim() && (
                        <span className="ml-1 font-sans text-xs font-normal text-slate-500 dark:text-slate-400">
                          / {selectedProduct.unit}
                        </span>
                      )}
                    </p>

                    <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                      Stok:{' '}
                      {modalStock <= 0 ? (
                        <span className="font-semibold text-rose-600 dark:text-rose-400">
                          Habis
                        </span>
                      ) : (
                        <span className="font-mono font-semibold tabular-nums text-[#141A21] dark:text-slate-200">
                          {modalStock}
                          {selectedProduct.unit?.trim() ? ` ${selectedProduct.unit}` : ''}
                        </span>
                      )}
                      {modalStock > 0 && modalStock <= 5 && (
                        <span className="ml-1.5 font-semibold text-[#8E6A0A] dark:text-[#F5C242]">
                          (Menipis)
                        </span>
                      )}
                    </p>

                    <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                      {selectedProduct.description?.trim()
                        ? selectedProduct.description
                        : 'Belum ada deskripsi untuk produk ini.'}
                    </p>

                    {modalCartQty > 0 && (
                      <div className="mt-4 flex items-center justify-between border-t border-black/[0.06] pt-3 text-xs dark:border-white/[0.08]">
                        <span className="text-slate-500 dark:text-slate-400">
                          Subtotal di keranjang
                        </span>
                        <span className="font-mono font-bold tabular-nums text-[#141A21] dark:text-white">
                          {formatRupiah(modalPrice * modalCartQty)}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="mt-6 space-y-2.5">
                    <div className="flex items-center gap-2">
                      {renderCartControl(selectedProduct, { fromModal: true })}

                      {modalCartQty > 0 && (
                        <Link
                          href="/cart"
                          className="inline-flex h-11 shrink-0 items-center justify-center rounded-full bg-[#141A21] px-4 text-xs font-semibold text-white transition hover:bg-[#232D38] dark:bg-white dark:text-[#141A21] dark:hover:bg-slate-200"
                        >
                          Keranjang
                        </Link>
                      )}
                    </div>

                    <div className="flex items-center justify-between pt-1 text-xs">
                      <button
                        type="button"
                        disabled={Boolean(removingIds[selectedProduct.id])}
                        onClick={() => void handleRemoveFavorite(selectedProduct)}
                        className="inline-flex cursor-pointer items-center gap-1.5 font-semibold text-slate-500 transition hover:text-rose-600 disabled:opacity-50 dark:text-slate-400 dark:hover:text-rose-400"
                      >
                        {removingIds[selectedProduct.id] ? (
                          <Loader2 className="size-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="size-3.5" />
                        )}
                        Hapus dari Favorit
                      </button>

                      {modalCartQty === 0 && (
                        <Link
                          href="/cart"
                          className="font-semibold text-[#8E6A0A] transition hover:text-[#141A21] dark:text-[#F5C242] dark:hover:text-white"
                        >
                          Buka Keranjang
                        </Link>
                      )}
                    </div>
                  </div>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}