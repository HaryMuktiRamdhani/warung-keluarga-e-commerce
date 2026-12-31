'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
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
type SelectionIntent = 'checkout' | 'delete';

interface UndoEntry {
  product: Product;
  index: number;
}

interface UndoBatch {
  entries: UndoEntry[];
  label: string;
}

interface AddBatchResult {
  added: number;
  alreadyInCart: number;
  skippedOutOfStock: number;
  failedIds: string[];
}

const EASE_OUT = [0.22, 1, 0.36, 1] as const;

const PRODUCT_GRID_CLASS =
  'grid grid-cols-2 gap-3 sm:gap-3.5 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5';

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
  const router = useRouter();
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

  // Mode pilih massal dengan tujuan aksi eksplisit ('checkout' | 'delete' | null)
  const [selectionIntent, setSelectionIntent] = useState<SelectionIntent | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [selectionNotice, setSelectionNotice] = useState<string | null>(null);
  const [confirmBatchDelete, setConfirmBatchDelete] = useState(false);
  const [batchBusy, setBatchBusy] = useState<'add' | 'checkout' | 'remove' | null>(null);

  // Modal detail produk & status aksi per item
  const [selectedProductId, setSelectedProductId] = useState<string | null>(null);
  const [removingIds, setRemovingIds] = useState<Record<string, boolean>>({});
  const [cartBusyIds, setCartBusyIds] = useState<Record<string, boolean>>({});
  const [imgErrors, setImgErrors] = useState<Record<string, boolean>>({});

  // Undo hapus favorit (mendukung 1 item maupun hapus massal)
  const [undoBatch, setUndoBatch] = useState<UndoBatch | null>(null);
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

  const scheduleUndo = useCallback(
    (entries: UndoEntry[], label: string) => {
      if (entries.length === 0) return;
      clearUndoTimer();
      setUndoBatch({ entries, label });
      undoTimerRef.current = setTimeout(() => {
        if (mountedRef.current) setUndoBatch(null);
      }, 6000);
    },
    [clearUndoTimer],
  );

  const loadFavorites = useCallback(async () => {
    const reqId = loadReqIdRef.current + 1;
    loadReqIdRef.current = reqId;

    if (!user) {
      setItems([]);
      setLoadError(null);
      setLoading(false);
      setSelectionIntent(null);
      setSelectedIds([]);
      setSelectionNotice(null);
      setConfirmBatchDelete(false);
      setActiveCategory('all');
      setSelectedProductId(null);
      setUndoBatch(null);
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
        setSelectionIntent(null);
        setSelectedIds([]);
        return;
      }

      const supabase = createClient();
      const { data, error } = await supabase.from('products').select('*').in('id', ids);

      if (error) throw error;
      if (loadReqIdRef.current !== reqId || !mountedRef.current) return;

      const orderMap = new Map<string, number>();
      ids.forEach((id, idx) => orderMap.set(id, idx));

      const ordered = ((data ?? []) as Product[]).sort(
        (a, b) =>
          (orderMap.get(a.id) ?? Number.MAX_SAFE_INTEGER) -
          (orderMap.get(b.id) ?? Number.MAX_SAFE_INTEGER),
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

  const itemById = useMemo(() => new Map(items.map((item) => [item.id, item])), [items]);

  const selectedProduct = useMemo(
    () => (selectedProductId ? itemById.get(selectedProductId) ?? null : null),
    [itemById, selectedProductId],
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

  // Escape juga bisa menutup mode pilih massal bila modal sedang tertutup
  useEffect(() => {
    if (!selectionIntent || selectedProduct) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectionIntent(null);
        setSelectedIds([]);
        setSelectionNotice(null);
        setConfirmBatchDelete(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectionIntent, selectedProduct]);

  // Reset kategori aktif bila seluruh item di kategori tersebut dihapus
  useEffect(() => {
    if (
      activeCategory !== 'all' &&
      !items.some((item) => normalizeCategory(item.category) === activeCategory)
    ) {
      setActiveCategory('all');
    }
  }, [items, activeCategory]);

  // Keluar dari mode pilih bila daftar favorit kosong
  useEffect(() => {
    if (items.length === 0 && selectionIntent !== null) {
      setSelectionIntent(null);
      setSelectedIds([]);
      setSelectionNotice(null);
      setConfirmBatchDelete(false);
    }
  }, [items.length, selectionIntent]);

  // Bersihkan ID yang sudah tidak valid / habis saat mode checkout
  useEffect(() => {
    setSelectedIds((prev) => {
      const next = prev.filter((id) => {
        const product = itemById.get(id);
        if (!product) return false;
        if (selectionIntent === 'checkout' && toSafeNumber(product.stock) <= 0) {
          return false;
        }
        return true;
      });
      return next.length === prev.length ? prev : next;
    });
  }, [itemById, selectionIntent]);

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
  const filteredIdSet = useMemo(() => new Set(filteredItems.map((i) => i.id)), [filteredItems]);

  // Item yang boleh dipilih di mode aktif
  const selectableFilteredIds = useMemo(
    () =>
      filteredItems
        .filter((item) =>
          selectionIntent === 'checkout' ? toSafeNumber(item.stock) > 0 : true,
        )
        .map((item) => item.id),
    [filteredItems, selectionIntent],
  );

  const outOfStockFilteredIds = useMemo(
    () => filteredItems.filter((item) => toSafeNumber(item.stock) <= 0).map((item) => item.id),
    [filteredItems],
  );

  const allSelectableSelected =
    selectableFilteredIds.length > 0 &&
    selectableFilteredIds.every((id) => selectedSet.has(id));

  const hiddenSelectedCount = useMemo(
    () => selectedIds.filter((id) => !filteredIdSet.has(id)).length,
    [selectedIds, filteredIdSet],
  );

  // Statistik nyata untuk aksi Checkout Massal
  const checkoutStats = useMemo(() => {
    let eligibleCount = 0;
    let newToCartCount = 0;
    let alreadyInCartCount = 0;
    let estimatedTotal = 0;

    for (const id of selectedIds) {
      const product = itemById.get(id);
      if (!product || toSafeNumber(product.stock) <= 0) continue;

      eligibleCount += 1;
      const price = toSafeNumber(product.price);
      const existing = cartByProductId.get(id);
      if (existing && existing.quantity > 0) {
        alreadyInCartCount += 1;
        estimatedTotal += price * existing.quantity;
      } else {
        newToCartCount += 1;
        estimatedTotal += price;
      }
    }

    return {
      eligibleCount,
      newToCartCount,
      alreadyInCartCount,
      estimatedTotal,
    };
  }, [selectedIds, itemById, cartByProductId]);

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

  const openSelectionMode = useCallback((intent: SelectionIntent) => {
    setConfirmBatchDelete(false);
    setSelectionNotice(null);

    if (selectionIntent === intent) {
      setSelectionIntent(null);
      setSelectedIds([]);
      return;
    }

    if (intent === 'checkout') {
      const removedOutOfStock = selectedIds.filter((id) => {
        const product = itemById.get(id);
        return !product || toSafeNumber(product.stock) <= 0;
      });
      if (removedOutOfStock.length > 0) {
        const pruned = selectedIds.filter((id) => {
          const product = itemById.get(id);
          return Boolean(product && toSafeNumber(product.stock) > 0);
        });
        setSelectedIds(pruned);
        setSelectionNotice(
          `${removedOutOfStock.length} produk stok habis dilepas karena tidak dapat di-checkout.`,
        );
      }
    }

    setSelectionIntent(intent);
  }, [itemById, selectedIds, selectionIntent]);

  const exitSelectionMode = useCallback(() => {
    setSelectionIntent(null);
    setSelectedIds([]);
    setSelectionNotice(null);
    setConfirmBatchDelete(false);
  }, []);

  const toggleSelect = useCallback(
    (product: Product) => {
      if (!selectionIntent) return;
      if (selectionIntent === 'checkout' && toSafeNumber(product.stock) <= 0) {
        setSelectionNotice('Produk stok habis tidak dapat dipilih untuk checkout.');
        return;
      }

      setSelectionNotice(null);
      setConfirmBatchDelete(false);
      setSelectedIds((prev) =>
        prev.includes(product.id)
          ? prev.filter((id) => id !== product.id)
          : [...prev, product.id],
      );
    },
    [selectionIntent],
  );

  const toggleSelectAllEligible = useCallback(() => {
    setSelectionNotice(null);
    setConfirmBatchDelete(false);
    if (allSelectableSelected) {
      const removeSet = new Set(selectableFilteredIds);
      setSelectedIds((prev) => prev.filter((id) => !removeSet.has(id)));
      return;
    }
    setSelectedIds((prev) => Array.from(new Set([...prev, ...selectableFilteredIds])));
  }, [allSelectableSelected, selectableFilteredIds]);

  const selectOutOfStock = useCallback(() => {
    setSelectionNotice(null);
    setConfirmBatchDelete(false);
    setSelectedIds((prev) => Array.from(new Set([...prev, ...outOfStockFilteredIds])));
  }, [outOfStockFilteredIds]);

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

          scheduleUndo(
            [{ product, index: prevIndex >= 0 ? prevIndex : 0 }],
            `${product.name} dihapus`,
          );
        }
      } catch (e) {
        if (mountedRef.current) toastRef.current.error(errorMessage(e));
      } finally {
        if (mountedRef.current) setRemoving(product.id, false);
      }
    },
    [items, removingIds, scheduleUndo, selectedProductId, setRemoving],
  );

  const handleUndoRemove = useCallback(async () => {
    if (!undoBatch || restoringUndo) return;
    setRestoringUndo(true);
    clearUndoTimer();

    try {
      const restoredEntries: UndoEntry[] = [];
      for (const entry of undoBatch.entries) {
        const res = await apiFetch<{ product_id: string; is_favorite: boolean }>(
          `/api/favorites/${entry.product.id}`,
          { method: 'POST' },
        );
        if (res.is_favorite) restoredEntries.push(entry);
      }

      if (!mountedRef.current) return;

      if (restoredEntries.length > 0) {
        const sortedRestore = [...restoredEntries].sort((a, b) => a.index - b.index);
        setItems((prev) => {
          const next = [...prev];
          for (const entry of sortedRestore) {
            if (next.some((item) => item.id === entry.product.id)) continue;
            const insertAt = Math.min(Math.max(entry.index, 0), next.length);
            next.splice(insertAt, 0, entry.product);
          }
          return next;
        });

        toastRef.current.success(
          restoredEntries.length === 1
            ? `${restoredEntries[0].product.name} dikembalikan ke Favorit`
            : `${restoredEntries.length} produk dikembalikan ke Favorit`,
        );
      }

      if (restoredEntries.length < undoBatch.entries.length) {
        toastRef.current.error('Sebagian produk gagal dikembalikan ke Favorit');
      }

      setUndoBatch(null);
    } catch (e) {
      if (mountedRef.current) toastRef.current.error(errorMessage(e));
    } finally {
      if (mountedRef.current) setRestoringUndo(false);
    }
  }, [clearUndoTimer, restoringUndo, undoBatch]);

  const addSelectedNewItemsToCart = useCallback(async (): Promise<AddBatchResult> => {
    let added = 0;
    let alreadyInCart = 0;
    let skippedOutOfStock = 0;
    const failedIds: string[] = [];

    for (const id of selectedIds) {
      const product = itemById.get(id);
      if (!product) continue;
      if (toSafeNumber(product.stock) <= 0) {
        skippedOutOfStock += 1;
        continue;
      }
      if (cartByProductId.has(id)) {
        alreadyInCart += 1;
        continue;
      }

      try {
        const ok = await addItem(product, 1);
        if (ok) added += 1;
        else failedIds.push(id);
      } catch {
        failedIds.push(id);
      }
    }

    return { added, alreadyInCart, skippedOutOfStock, failedIds };
  }, [addItem, cartByProductId, itemById, selectedIds]);

  const handleBatchAddOnly = useCallback(async () => {
    if (batchBusy || checkoutStats.newToCartCount === 0) return;
    setBatchBusy('add');
    try {
      const res = await addSelectedNewItemsToCart();
      if (!mountedRef.current) return;

      if (res.added > 0) {
        const note =
          res.alreadyInCart > 0 ? ` (${res.alreadyInCart} sudah di keranjang)` : '';
        toastRef.current.success(`${res.added} produk masuk ke keranjang${note}`);
      }

      if (res.failedIds.length > 0) {
        setSelectedIds(res.failedIds);
        toastRef.current.error(`${res.failedIds.length} produk gagal masuk ke keranjang`);
        return;
      }

      exitSelectionMode();
    } finally {
      if (mountedRef.current) setBatchBusy(null);
    }
  }, [addSelectedNewItemsToCart, batchBusy, checkoutStats.newToCartCount, exitSelectionMode]);

  const handleBatchCheckout = useCallback(async () => {
    if (batchBusy || checkoutStats.eligibleCount === 0) return;
    setBatchBusy('checkout');
    try {
      if (checkoutStats.newToCartCount === 0) {
        exitSelectionMode();
        router.push('/cart');
        return;
      }

      const res = await addSelectedNewItemsToCart();
      if (!mountedRef.current) return;

      if (res.failedIds.length > 0) {
        setSelectedIds(res.failedIds);
        toastRef.current.error(
          `${res.failedIds.length} produk gagal ditambahkan. Periksa kembali sebelum checkout.`,
        );
        return;
      }

      if (res.added > 0) {
        const extra = res.alreadyInCart > 0 ? `, ${res.alreadyInCart} sudah ada` : '';
        toastRef.current.success(
          `${res.added} produk baru ditambahkan${extra}. Membuka keranjang…`,
        );
      }
      exitSelectionMode();
      router.push('/cart');
    } finally {
      if (mountedRef.current) setBatchBusy(null);
    }
  }, [
    addSelectedNewItemsToCart,
    batchBusy,
    checkoutStats.eligibleCount,
    checkoutStats.newToCartCount,
    exitSelectionMode,
    router,
  ]);

  const handleBatchRemove = useCallback(async () => {
    if (batchBusy || selectedIds.length === 0) return;
    if (!confirmBatchDelete) {
      setConfirmBatchDelete(true);
      return;
    }

    setBatchBusy('remove');
    try {
      const snapshot = new Map(
        items.map((product, index) => [product.id, { product, index }]),
      );

      const results = await Promise.allSettled(
        selectedIds.map((id) =>
          apiFetch<{ product_id: string; is_favorite: boolean }>(`/api/favorites/${id}`, {
            method: 'POST',
          }),
        ),
      );

      if (!mountedRef.current) return;

      const removedIds = new Set<string>();
      const removedEntries: UndoEntry[] = [];

      results.forEach((res) => {
        if (res.status === 'fulfilled' && !res.value.is_favorite) {
          removedIds.add(res.value.product_id);
          const snap = snapshot.get(res.value.product_id);
          if (snap) removedEntries.push(snap);
        }
      });

      if (removedIds.size > 0) {
        setItems((prev) => prev.filter((item) => !removedIds.has(item.id)));
        if (selectedProductId && removedIds.has(selectedProductId)) {
          setSelectedProductId(null);
        }
        scheduleUndo(
          removedEntries,
          `${removedEntries.length} produk dihapus dari Favorit`,
        );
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
  }, [batchBusy, confirmBatchDelete, exitSelectionMode, items, scheduleUndo, selectedIds, selectedProductId]);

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
            fromModal ? 'h-11 flex-1' : compact ? 'h-9 min-w-[104px]' : 'h-9 w-full'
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

          <span className="inline-flex min-w-[1.75rem] items-center justify-center font-mono text-xs font-bold tabular-nums text-[#141A21] dark:text-white sm:text-[13px]">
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
          className={`inline-flex cursor-not-allowed items-center justify-center rounded-full border border-black/[0.07] bg-[#F1F3F6] px-3 text-[11.5px] font-semibold text-slate-400 dark:border-white/[0.08] dark:bg-[#171F28] dark:text-slate-500 sm:text-xs ${
            fromModal ? 'h-11 flex-1 text-sm' : compact ? 'h-9 px-3.5' : 'h-9 w-full'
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
        className={`inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-full bg-[#F5C242] px-3 text-[11.5px] font-semibold text-[#141A21] transition hover:bg-[#E8B32E] disabled:cursor-not-allowed disabled:opacity-65 sm:text-xs ${
          fromModal ? 'h-11 flex-1 text-sm' : compact ? 'h-9 shrink-0 px-3.5' : 'h-9 w-full'
        }`}
      >
        {isBusy ? (
          <Loader2 className="size-3.5 animate-spin" />
        ) : (
          <ShoppingCart className="size-3.5" />
        )}
        <span>{fromModal ? 'Tambah ke Keranjang' : 'Tambah'}</span>
      </button>
    );
  }

  function renderSelectionFooterStatus(product: Product) {
    const stock = toSafeNumber(product.stock);
    const outOfStock = stock <= 0;
    const isSelected = selectedSet.has(product.id);
    const cartQty = cartByProductId.get(product.id)?.quantity ?? 0;

    if (selectionIntent === 'checkout') {
      if (outOfStock) {
        return (
          <div className="flex h-9 w-full items-center justify-center rounded-full border border-black/[0.06] bg-[#F1F3F6] px-2.5 text-[11px] font-medium text-slate-400 dark:border-white/[0.07] dark:bg-[#171F28] dark:text-slate-500">
            Tidak tersedia
          </div>
        );
      }

      return (
        <div
          className={`flex h-9 w-full items-center justify-center gap-1.5 rounded-full border px-2.5 text-[11px] font-semibold transition ${
            isSelected
              ? 'border-[#8E6A0A]/45 bg-[#F5C242]/20 text-[#8E6A0A] dark:border-[#F5C242]/50 dark:bg-[#F5C242]/15 dark:text-[#F5C242]'
              : 'border-black/[0.08] bg-[#F7F8FA] text-slate-500 dark:border-white/[0.08] dark:bg-[#171F28] dark:text-slate-400'
          }`}
        >
          {isSelected ? (
            <>
              <Check className="size-3.5 shrink-0 stroke-[2.5]" />
              <span className="truncate">
                {cartQty > 0 ? `Ikut · ×${cartQty}` : 'Ikut · ×1'}
              </span>
            </>
          ) : (
            <span className="truncate">
              {cartQty > 0 ? `Di keranjang (×${cartQty})` : 'Pilih untuk beli'}
            </span>
          )}
        </div>
      );
    }

    return (
      <div
        className={`flex h-9 w-full items-center justify-center gap-1.5 rounded-full border px-2.5 text-[11px] font-semibold transition ${
          isSelected
            ? 'border-rose-500/45 bg-rose-500/10 text-rose-600 dark:border-rose-400/50 dark:bg-rose-500/15 dark:text-rose-400'
            : 'border-black/[0.08] bg-[#F7F8FA] text-slate-500 dark:border-white/[0.08] dark:bg-[#171F28] dark:text-slate-400'
        }`}
      >
        {isSelected ? (
          <>
            <Trash2 className="size-3 shrink-0" />
            <span>Akan dihapus</span>
          </>
        ) : (
          <span>Pilih untuk hapus</span>
        )}
      </div>
    );
  }

  const isCheckoutMode = selectionIntent === 'checkout';
  const isDeleteMode = selectionIntent === 'delete';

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
      <div className="min-h-screen bg-[#F7F8FA] pb-32 text-[#141A21] dark:bg-[#0F1419] dark:text-white lg:pb-24">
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

            {user && !loading && items.length > 0 && (
              <>
                {/* Filter Kategori Dinamis */}
                <div className="-mx-4 mt-5 flex gap-1.5 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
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

                {/* Toolbar Sekunder: Filter Status, Aksi Pilih Massal Eksplisit, Sort, View */}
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

                  <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                    {/* Dua Pintu Masuk Eksplisit — Tanpa Ambiguitas */}
                    <button
                      type="button"
                      onClick={() => openSelectionMode('checkout')}
                      aria-pressed={isCheckoutMode}
                      className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full px-3 text-[11px] font-semibold transition sm:text-xs ${
                        isCheckoutMode
                          ? 'bg-[#F5C242] text-[#141A21]'
                          : 'border border-black/[0.08] bg-white text-[#141A21] hover:border-[#8E6A0A]/45 hover:bg-[#FBF7EB] dark:border-white/[0.08] dark:bg-[#141B22] dark:text-slate-200 dark:hover:border-[#F5C242]/50 dark:hover:bg-[#171F28]'
                      }`}
                    >
                      <ShoppingCart className="size-3.5" />
                      <span>Beli Massal</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => openSelectionMode('delete')}
                      aria-pressed={isDeleteMode}
                      className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full px-3 text-[11px] font-semibold transition sm:text-xs ${
                        isDeleteMode
                          ? 'bg-rose-600 text-white'
                          : 'border border-black/[0.08] bg-white text-slate-600 hover:border-rose-300 hover:bg-rose-50 hover:text-rose-600 dark:border-white/[0.08] dark:bg-[#141B22] dark:text-slate-300 dark:hover:border-rose-500/40 dark:hover:bg-rose-500/10 dark:hover:text-rose-400'
                      }`}
                    >
                      <Trash2 className="size-3.5" />
                      <span>Hapus Massal</span>
                    </button>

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

                {/* Panel Konteks Mode Pilih Massal */}
                <AnimatePresence initial={false}>
                  {selectionIntent && (
                    <motion.div
                      key="fav-selection-banner"
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.2, ease: EASE_OUT }}
                      className="overflow-hidden"
                    >
                      <div
                        className={`mt-3 rounded-2xl border px-3.5 py-2.5 text-xs sm:px-4 ${
                          isCheckoutMode
                            ? 'border-[#8E6A0A]/25 bg-[#FBF7EB] dark:border-[#F5C242]/25 dark:bg-[#1A2018]'
                            : 'border-rose-500/25 bg-rose-50/80 dark:border-rose-400/25 dark:bg-rose-500/[0.08]'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2.5">
                          {/* Kiri: Switcher Tujuan Aksi + Penjelasan Singkat */}
                          <div className="flex flex-wrap items-center gap-2.5">
                            <div
                              role="tablist"
                              aria-label="Tujuan pilihan massal"
                              className="inline-flex rounded-full border border-black/[0.08] bg-white p-0.5 dark:border-white/[0.1] dark:bg-[#0F1419]"
                            >
                              <button
                                type="button"
                                role="tab"
                                aria-selected={isCheckoutMode}
                                onClick={() => openSelectionMode('checkout')}
                                className={`relative cursor-pointer rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                                  isCheckoutMode
                                    ? 'text-[#141A21]'
                                    : 'text-slate-500 hover:text-[#141A21] dark:text-slate-400 dark:hover:text-white'
                                }`}
                              >
                                {isCheckoutMode && (
                                  <motion.span
                                    layoutId="fav-select-intent"
                                    transition={{
                                      type: 'spring',
                                      stiffness: 460,
                                      damping: 36,
                                    }}
                                    className="absolute inset-0 rounded-full bg-[#F5C242]"
                                  />
                                )}
                                <span className="relative z-10">Checkout</span>
                              </button>

                              <button
                                type="button"
                                role="tab"
                                aria-selected={isDeleteMode}
                                onClick={() => openSelectionMode('delete')}
                                className={`relative cursor-pointer rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                                  isDeleteMode
                                    ? 'text-white'
                                    : 'text-slate-500 hover:text-[#141A21] dark:text-slate-400 dark:hover:text-white'
                                }`}
                              >
                                {isDeleteMode && (
                                  <motion.span
                                    layoutId="fav-select-intent"
                                    transition={{
                                      type: 'spring',
                                      stiffness: 460,
                                      damping: 36,
                                    }}
                                    className="absolute inset-0 rounded-full bg-rose-600"
                                  />
                                )}
                                <span className="relative z-10">Hapus</span>
                              </button>
                            </div>

                            <p className="text-[11.5px] leading-snug text-slate-600 dark:text-slate-300">
                              {isCheckoutMode
                                ? 'Pilih produk tersedia untuk dimasukkan ke keranjang & lanjut checkout.'
                                : 'Pilih produk yang ingin dihapus dari daftar Favorit.'}
                            </p>
                          </div>

                          {/* Kanan: Aksi Seleksi Cepat & Selesai */}
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                            {selectableFilteredIds.length > 0 && (
                              <button
                                type="button"
                                onClick={toggleSelectAllEligible}
                                className="inline-flex cursor-pointer items-center gap-1.5 text-[11.5px] font-semibold text-[#141A21] transition hover:opacity-75 dark:text-white"
                              >
                                {allSelectableSelected ? (
                                  <CheckSquare
                                    className={`size-3.5 ${
                                      isCheckoutMode
                                        ? 'text-[#8E6A0A] dark:text-[#F5C242]'
                                        : 'text-rose-600 dark:text-rose-400'
                                    }`}
                                  />
                                ) : (
                                  <Square className="size-3.5 text-slate-400 dark:text-slate-500" />
                                )}
                                <span>
                                  {allSelectableSelected
                                    ? 'Batal semua'
                                    : isCheckoutMode
                                      ? `Pilih tersedia (${selectableFilteredIds.length})`
                                      : `Pilih semua (${selectableFilteredIds.length})`}
                                </span>
                              </button>
                            )}

                            {isDeleteMode && outOfStockFilteredIds.length > 0 && (
                              <button
                                type="button"
                                onClick={selectOutOfStock}
                                className="cursor-pointer text-[11.5px] font-semibold text-rose-600 transition hover:underline dark:text-rose-400"
                              >
                                Pilih stok habis ({outOfStockFilteredIds.length})
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={exitSelectionMode}
                              className="cursor-pointer text-[11.5px] font-semibold text-slate-500 transition hover:text-[#141A21] dark:text-slate-400 dark:hover:text-white"
                            >
                              Tutup
                            </button>
                          </div>
                        </div>

                        {selectionNotice && (
                          <p className="mt-2 border-t border-black/[0.06] pt-1.5 text-[11px] font-medium text-[#8E6A0A] dark:border-white/[0.08] dark:text-[#F5C242]">
                            {selectionNotice}
                          </p>
                        )}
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
            <div className={PRODUCT_GRID_CLASS}>
              {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                <div
                  key={n}
                  className="overflow-hidden rounded-2xl border border-black/[0.06] bg-white dark:border-white/[0.08] dark:bg-[#141B22]"
                >
                  <div className="aspect-square animate-pulse bg-[#ECEFF3] dark:bg-[#171F28]" />
                  <div className="space-y-2 p-3 sm:p-3.5">
                    <div className="h-2.5 w-14 animate-pulse rounded bg-[#ECEFF3] dark:bg-[#171F28]" />
                    <div className="h-3.5 w-4/5 animate-pulse rounded bg-[#ECEFF3] dark:bg-[#171F28]" />
                    <div className="h-3.5 w-1/2 animate-pulse rounded bg-[#ECEFF3] dark:bg-[#171F28]" />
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
                  className={PRODUCT_GRID_CLASS}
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
                      const blockedInCheckout = isCheckoutMode && outOfStock;

                      const cardBorderClass =
                        selectionIntent && isSelected
                          ? isCheckoutMode
                            ? 'border-[#8E6A0A] ring-1 ring-[#F5C242]/65 dark:border-[#F5C242]'
                            : 'border-rose-500 ring-1 ring-rose-500/40 dark:border-rose-400'
                          : blockedInCheckout
                            ? 'border-black/[0.05] opacity-55 dark:border-white/[0.06]'
                            : 'border-black/[0.07] hover:border-black/[0.16] dark:border-white/[0.08] dark:hover:border-white/[0.18]';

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
                          onClick={
                            selectionIntent && !blockedInCheckout
                              ? () => toggleSelect(item)
                              : undefined
                          }
                          className={`group flex h-full flex-col overflow-hidden rounded-2xl border bg-white transition-colors duration-200 dark:bg-[#141B22] ${
                            selectionIntent && !blockedInCheckout ? 'cursor-pointer' : ''
                          } ${cardBorderClass}`}
                        >
                          {/* Area Media — proporsional 5 kolom */}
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
                              disabled={blockedInCheckout}
                              onClick={(e) => {
                                if (selectionIntent) {
                                  e.stopPropagation();
                                  toggleSelect(item);
                                } else {
                                  setSelectedProductId(item.id);
                                }
                              }}
                              aria-label={
                                selectionIntent
                                  ? blockedInCheckout
                                    ? `${item.name} stok habis dan tidak dapat dipilih untuk checkout`
                                    : `${isSelected ? 'Batal pilih' : 'Pilih'} ${item.name} untuk ${
                                        isCheckoutMode ? 'checkout' : 'dihapus'
                                      }`
                                  : `Lihat detail ${item.name}`
                              }
                              className={`flex size-full items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#F5C242] ${
                                blockedInCheckout ? 'cursor-not-allowed' : 'cursor-pointer'
                              } ${hasImage ? 'p-2.5 sm:p-3' : ''}`}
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
                                <ShoppingBag className="size-8 text-slate-300 dark:text-slate-600" />
                              )}
                            </button>

                            {/* Maksimal 1 label di pojok kiri atas */}
                            {outOfStock ? (
                              <span className="pointer-events-none absolute left-2 top-2 rounded-full bg-[#141A21]/80 px-2 py-0.5 text-[10px] font-semibold text-white">
                                Habis
                              </span>
                            ) : (
                              badgeLabel && (
                                <span className="pointer-events-none absolute left-2 top-2 rounded-full bg-[#F5C242] px-2 py-0.5 text-[10px] font-semibold text-[#141A21]">
                                  {badgeLabel}
                                </span>
                              )
                            )}

                            {/* Indikator Seleksi (Checkout=Kuning, Hapus=Merah) atau Hapus Satuan */}
                            {selectionIntent ? (
                              !blockedInCheckout && (
                                <span
                                  aria-hidden="true"
                                  className={`pointer-events-none absolute right-2 top-2 flex size-6 items-center justify-center rounded-full border transition ${
                                    isSelected
                                      ? isCheckoutMode
                                        ? 'border-[#F5C242] bg-[#F5C242] text-[#141A21]'
                                        : 'border-rose-600 bg-rose-600 text-white'
                                      : 'border-black/[0.16] bg-white/95 text-transparent'
                                  }`}
                                >
                                  <Check className="size-3.5 stroke-[2.75]" />
                                </span>
                              )
                            ) : (
                              <button
                                type="button"
                                onClick={() => void handleRemoveFavorite(item)}
                                disabled={isRemoving}
                                aria-label={`Hapus ${item.name} dari favorit`}
                                className="absolute right-2 top-2 flex size-7 cursor-pointer items-center justify-center rounded-full border border-black/[0.08] bg-white/95 text-slate-400 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 disabled:cursor-not-allowed disabled:opacity-50"
                              >
                                {isRemoving ? (
                                  <Loader2 className="size-3.5 animate-spin" />
                                ) : (
                                  <Trash2 className="size-3.5" />
                                )}
                              </button>
                            )}
                          </div>

                          {/* Body Kartu — Ukuran Padat 5 Kolom */}
                          <div className="flex flex-1 flex-col p-3 sm:p-3.5">
                            <div className="flex items-center justify-between gap-1.5 text-[10.5px]">
                              <span className="truncate font-medium text-slate-500 dark:text-slate-400">
                                {categoryLabel}
                              </span>
                              {lowStock && (
                                <span className="shrink-0 font-mono text-[10px] font-semibold tabular-nums text-[#8E6A0A] dark:text-[#F5C242]">
                                  Sisa {stock}
                                </span>
                              )}
                            </div>

                            <button
                              type="button"
                              disabled={blockedInCheckout}
                              onClick={(e) => {
                                if (selectionIntent) {
                                  e.stopPropagation();
                                  toggleSelect(item);
                                } else {
                                  setSelectedProductId(item.id);
                                }
                              }}
                              className={`mt-1 line-clamp-2 text-left font-display text-[13px] font-semibold leading-snug tracking-tight text-[#141A21] transition dark:text-white ${
                                blockedInCheckout
                                  ? 'cursor-not-allowed'
                                  : 'cursor-pointer hover:text-[#8E6A0A] dark:hover:text-[#F5C242]'
                              }`}
                            >
                              {item.name}
                            </button>

                            <div className="mt-auto pt-2.5">
                              <p className="font-mono text-[13.5px] font-bold tabular-nums text-[#141A21] dark:text-white sm:text-sm">
                                {formatRupiah(price)}
                                {item.unit?.trim() && (
                                  <span className="ml-1 font-sans text-[10.5px] font-normal text-slate-500 dark:text-slate-400 sm:text-[11px]">
                                    / {item.unit}
                                  </span>
                                )}
                              </p>

                              <div
                                className="mt-2.5"
                                onClick={(e) => {
                                  if (!selectionIntent) e.stopPropagation();
                                }}
                              >
                                {selectionIntent
                                  ? renderSelectionFooterStatus(item)
                                  : renderCartControl(item)}
                              </div>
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
                      const blockedInCheckout = isCheckoutMode && outOfStock;
                      const cartQty = cartByProductId.get(item.id)?.quantity ?? 0;

                      const rowBorderClass =
                        selectionIntent && isSelected
                          ? isCheckoutMode
                            ? 'border-[#8E6A0A] ring-1 ring-[#F5C242]/65 dark:border-[#F5C242]'
                            : 'border-rose-500 ring-1 ring-rose-500/40 dark:border-rose-400'
                          : blockedInCheckout
                            ? 'border-black/[0.05] opacity-55 dark:border-white/[0.06]'
                            : 'border-black/[0.07] hover:border-black/[0.16] dark:border-white/[0.08] dark:hover:border-white/[0.18]';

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
                          onClick={
                            selectionIntent && !blockedInCheckout
                              ? () => toggleSelect(item)
                              : undefined
                          }
                          className={`flex flex-col gap-3 rounded-2xl border bg-white p-3 transition-colors dark:bg-[#141B22] sm:flex-row sm:items-center sm:gap-4 sm:p-3.5 ${
                            selectionIntent && !blockedInCheckout ? 'cursor-pointer' : ''
                          } ${rowBorderClass}`}
                        >
                          <div className="flex min-w-0 flex-1 items-center gap-3">
                            {selectionIntent && (
                              <span
                                aria-hidden="true"
                                className={`flex size-6 shrink-0 items-center justify-center rounded-full border transition ${
                                  blockedInCheckout
                                    ? 'border-black/[0.08] bg-[#F1F3F6] text-transparent dark:border-white/[0.08] dark:bg-[#171F28]'
                                    : isSelected
                                      ? isCheckoutMode
                                        ? 'border-[#F5C242] bg-[#F5C242] text-[#141A21]'
                                        : 'border-rose-600 bg-rose-600 text-white'
                                      : 'border-black/[0.16] bg-white text-transparent dark:border-white/[0.2] dark:bg-[#171F28]'
                                }`}
                              >
                                <Check className="size-3.5 stroke-[2.75]" />
                              </span>
                            )}

                            <div
                              ref={(el) => {
                                mediaRefs.current[item.id] = el;
                              }}
                              className={`size-[72px] shrink-0 overflow-hidden rounded-xl border border-black/[0.05] dark:border-white/[0.06] ${
                                hasImage
                                  ? 'bg-white'
                                  : 'bg-[#F1F3F6] dark:bg-[#171F28]'
                              }`}
                            >
                              <button
                                type="button"
                                disabled={blockedInCheckout}
                                onClick={(e) => {
                                  if (selectionIntent) {
                                    e.stopPropagation();
                                    toggleSelect(item);
                                  } else {
                                    setSelectedProductId(item.id);
                                  }
                                }}
                                aria-label={`Lihat detail ${item.name}`}
                                className={`flex size-full items-center justify-center ${
                                  blockedInCheckout ? 'cursor-not-allowed' : 'cursor-pointer'
                                } ${hasImage ? 'p-2' : ''}`}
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
                                {cartQty > 0 && (
                                  <span className="font-mono font-semibold tabular-nums text-[#8E6A0A] dark:text-[#F5C242]">
                                    · Di keranjang ×{cartQty}
                                  </span>
                                )}
                              </div>

                              <button
                                type="button"
                                disabled={blockedInCheckout}
                                onClick={(e) => {
                                  if (selectionIntent) {
                                    e.stopPropagation();
                                    toggleSelect(item);
                                  } else {
                                    setSelectedProductId(item.id);
                                  }
                                }}
                                className={`mt-0.5 line-clamp-1 text-left font-display text-sm font-bold tracking-tight text-[#141A21] transition dark:text-white ${
                                  blockedInCheckout
                                    ? 'cursor-not-allowed'
                                    : 'cursor-pointer hover:text-[#8E6A0A] dark:hover:text-[#F5C242]'
                                }`}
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
                            {selectionIntent ? (
                              <div className="w-full sm:w-40">
                                {renderSelectionFooterStatus(item)}
                              </div>
                            ) : (
                              <>
                                {renderCartControl(item, { compact: true })}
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
                              </>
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

        {/* Bilah Aksi Mengambang — Khusus Sesuai Mode (Tidak Tercampur!) */}
        <AnimatePresence>
          {selectionIntent && selectedIds.length > 0 && (
            <motion.div
              key={`fav-batch-bar-${selectionIntent}`}
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 18 }}
              transition={{ duration: 0.2, ease: EASE_OUT }}
              className={`fixed bottom-24 left-1/2 z-40 flex w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 flex-col gap-2.5 rounded-2xl border bg-white px-4 py-3 shadow-[0_18px_48px_-14px_rgba(0,0,0,0.28)] sm:flex-row sm:items-center sm:justify-between sm:rounded-full sm:py-2.5 lg:bottom-6 ${
                isCheckoutMode
                  ? 'border-[#8E6A0A]/30 dark:border-[#F5C242]/35 dark:bg-[#171F28]'
                  : 'border-rose-500/30 dark:border-rose-400/35 dark:bg-[#171F28]'
              }`}
            >
              {isCheckoutMode ? (
                <>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                      <span className="font-mono font-bold tabular-nums text-[#141A21] dark:text-white">
                        {checkoutStats.eligibleCount} dipilih
                      </span>
                      <span className="font-mono font-bold tabular-nums text-[#8E6A0A] dark:text-[#F5C242]">
                        · {formatRupiah(checkoutStats.estimatedTotal)}
                      </span>
                      {hiddenSelectedCount > 0 && (
                        <span className="text-[11px] text-slate-400 dark:text-slate-500">
                          ({hiddenSelectedCount} di filter lain)
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {checkoutStats.newToCartCount === 0
                        ? 'Semua produk pilihan sudah ada di keranjang'
                        : `${checkoutStats.newToCartCount} baru akan ditambahkan ke keranjang`}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    {checkoutStats.newToCartCount > 0 && (
                      <button
                        type="button"
                        disabled={batchBusy !== null}
                        onClick={() => void handleBatchAddOnly()}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-black/[0.1] px-3 py-1.5 text-xs font-semibold text-[#141A21] transition hover:bg-black/[0.04] disabled:opacity-60 dark:border-white/[0.12] dark:text-white dark:hover:bg-white/[0.08]"
                      >
                        {batchBusy === 'add' && <Loader2 className="size-3.5 animate-spin" />}
                        <span>+ Keranjang</span>
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={batchBusy !== null || checkoutStats.eligibleCount === 0}
                      onClick={() => void handleBatchCheckout()}
                      className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-full bg-[#F5C242] px-4 py-1.5 text-xs font-semibold text-[#141A21] transition hover:bg-[#E8B32E] disabled:cursor-not-allowed disabled:opacity-60 sm:flex-none"
                    >
                      {batchBusy === 'checkout' ? (
                        <Loader2 className="size-3.5 animate-spin" />
                      ) : (
                        <>
                          <span>
                            {checkoutStats.newToCartCount === 0
                              ? `Buka Keranjang (${checkoutStats.eligibleCount})`
                              : `Checkout (${checkoutStats.eligibleCount})`}
                          </span>
                          <ArrowRight className="size-3.5" />
                        </>
                      )}
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <div className="min-w-0">
                    <span className="font-mono text-xs font-bold tabular-nums text-[#141A21] dark:text-white">
                      {confirmBatchDelete
                        ? `Hapus ${selectedIds.length} favorit?`
                        : `${selectedIds.length} dipilih untuk dihapus`}
                    </span>
                    {!confirmBatchDelete && hiddenSelectedCount > 0 && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Termasuk {hiddenSelectedCount} produk di filter lain
                      </p>
                    )}
                  </div>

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
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-rose-600 px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-rose-700 disabled:opacity-60"
                        >
                          {batchBusy === 'remove' && (
                            <Loader2 className="size-3.5 animate-spin" />
                          )}
                          Ya, Hapus
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedIds([]);
                            setSelectionNotice(null);
                          }}
                          className="cursor-pointer rounded-full border border-black/[0.08] px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-black/[0.04] dark:border-white/[0.1] dark:text-slate-300 dark:hover:bg-white/[0.08]"
                        >
                          Reset
                        </button>
                        <button
                          type="button"
                          disabled={batchBusy !== null}
                          onClick={() => void handleBatchRemove()}
                          className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-full bg-rose-600 px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-rose-700 disabled:opacity-60 sm:flex-none"
                        >
                          <Trash2 className="size-3.5" />
                          <span>Hapus ({selectedIds.length})</span>
                        </button>
                      </>
                    )}
                  </div>
                </>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Bilah Undo Hapus Favorit (Satuan & Massal) */}
        <AnimatePresence>
          {undoBatch && !(selectionIntent && selectedIds.length > 0) && (
            <motion.div
              key={`fav-undo-${undoBatch.label}-${undoBatch.entries.length}`}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 12 }}
              transition={{ duration: 0.2, ease: EASE_OUT }}
              className="fixed bottom-24 left-1/2 z-40 flex w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 items-center justify-between gap-3 rounded-full border border-white/[0.12] bg-[#141A21] px-4 py-2.5 text-xs text-white shadow-xl dark:border-white/[0.12] dark:bg-[#1E2732] lg:bottom-6"
            >
              <span className="truncate font-medium">{undoBatch.label}</span>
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
                className="relative flex max-h-[calc(100vh-2rem)] w-full max-w-[360px] cursor-default flex-col overflow-y-auto rounded-3xl border border-black/[0.08] bg-white shadow-[0_24px_60px_-16px_rgba(0,0,0,0.35)] dark:border-white/[0.1] dark:bg-[#141B22] sm:max-w-[640px] sm:flex-row sm:overflow-hidden"
              >
                {/* Kiri: Stage Foto */}
                <div
                  ref={modalMediaRef}
                  className={`relative flex h-[220px] w-full shrink-0 items-center justify-center border-b border-black/[0.06] dark:border-white/[0.08] sm:h-auto sm:min-h-[296px] sm:w-[268px] sm:border-b-0 sm:border-r ${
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
                      className={`h-full max-h-[220px] w-full object-contain sm:max-h-[252px] ${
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