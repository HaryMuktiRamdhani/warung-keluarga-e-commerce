'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { useAuth } from './AuthProvider';
import { useToast } from './ToastProvider';
import type { CartItem, Product } from '@/lib/types';

interface CartState {
  items: CartItem[];
  loading: boolean;
  count: number;
  total: number;
  addItem: (product: Product, qty?: number) => Promise<boolean>;
  setQuantity: (itemId: string, quantity: number) => Promise<void>;
  removeItem: (itemId: string) => Promise<void>;
  refresh: () => Promise<void>;
  clearLocal: () => void;
}

const CartContext = createContext<CartState | null>(null);

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart harus dipakai di dalam CartProvider');
  return ctx;
}

type Row = { id: string; product_id: string; quantity: number; product: Product | null };

export function CartProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const toast = useToast();
  const router = useRouter();
  const pathname = usePathname();
  const [items, setItems] = useState<CartItem[]>([]);
  const [loading, setLoading] = useState(false);
  const itemsRef = useRef<CartItem[]>([]);
  itemsRef.current = items;

  const userId = user?.id ?? null;

  const refresh = useCallback(async () => {
    if (!userId) {
      setItems([]);
      return;
    }
    const supabase = createClient();
    setLoading(true);
    const { data, error } = await supabase
      .from('cart_items')
      .select('id, product_id, quantity, product:products(*)')
      .eq('user_id', userId)
      .order('created_at', { ascending: true });
    setLoading(false);
    if (error) return;

    const rows = (data ?? []) as unknown as Row[];
    // Produk yang dinonaktifkan/dihapus admin tidak terlihat (RLS) -> bersihkan dari keranjang.
    const orphan = rows.filter((r) => !r.product).map((r) => r.id);
    if (orphan.length) await supabase.from('cart_items').delete().in('id', orphan);
    setItems(rows.filter((r): r is CartItem => !!r.product));
  }, [userId]);

  useEffect(() => {
    setTimeout(refresh, 0);
  }, [refresh]);

  const goLogin = useCallback(() => {
    const next = window.location.pathname + window.location.search;
    toast.info('Silakan masuk terlebih dahulu untuk berbelanja');
    router.push(`/login?next=${encodeURIComponent(next || pathname)}`);
  }, [router, pathname, toast]);

  const addItem = useCallback(
    async (product: Product, qty = 1) => {
      if (!userId) {
        goLogin();
        return false;
      }
      if (product.stock <= 0) {
        toast.error(`${product.name} sedang habis`);
        return false;
      }
      const supabase = createClient();
      const existing = itemsRef.current.find((i) => i.product_id === product.id);
      const nextQty = (existing?.quantity ?? 0) + qty;
      if (nextQty > product.stock) {
        toast.error(`Stok ${product.name} hanya tersisa ${product.stock} ${product.unit}`);
        return false;
      }

      if (existing) {
        const { error } = await supabase.from('cart_items').update({ quantity: nextQty }).eq('id', existing.id);
        if (error) {
          toast.error(error.message);
          return false;
        }
        setItems((prev) => prev.map((i) => (i.id === existing.id ? { ...i, quantity: nextQty } : i)));
      } else {
        const { data, error } = await supabase
          .from('cart_items')
          .insert({ user_id: userId, product_id: product.id, quantity: qty })
          .select('id, product_id, quantity')
          .single();
        if (error || !data) {
          toast.error(error?.message ?? 'Gagal menambah ke keranjang');
          return false;
        }
        setItems((prev) => [...prev, { id: data.id, product_id: data.product_id, quantity: data.quantity, product }]);
      }
      toast.success(`${product.name} ditambahkan ke keranjang`);
      return true;
    },
    [userId, goLogin, toast],
  );

  const setQuantity = useCallback(
    async (itemId: string, quantity: number) => {
      const item = itemsRef.current.find((i) => i.id === itemId);
      if (!item) return;
      const clamped = Math.max(1, Math.min(quantity, item.product.stock));
      if (quantity > item.product.stock) toast.error(`Stok hanya tersisa ${item.product.stock} ${item.product.unit}`);
      if (clamped === item.quantity) return;

      setItems((prev) => prev.map((i) => (i.id === itemId ? { ...i, quantity: clamped } : i)));
      const supabase = createClient();
      const { error } = await supabase.from('cart_items').update({ quantity: clamped }).eq('id', itemId);
      if (error) {
        toast.error(error.message);
        await refresh();
      }
    },
    [refresh, toast],
  );

  const removeItem = useCallback(
    async (itemId: string) => {
      const previous = itemsRef.current;
      setItems((prev) => prev.filter((i) => i.id !== itemId));
      const supabase = createClient();
      const { error } = await supabase.from('cart_items').delete().eq('id', itemId);
      if (error) {
        toast.error('Gagal menghapus item');
        setItems(previous);
      }
    },
    [toast],
  );

  const clearLocal = useCallback(() => setItems([]), []);

  const value = useMemo<CartState>(
    () => ({
      items,
      loading,
      count: items.reduce((s, i) => s + i.quantity, 0),
      total: items.reduce((s, i) => s + i.quantity * Number(i.product.price), 0),
      addItem,
      setQuantity,
      removeItem,
      refresh,
      clearLocal,
    }),
    [items, loading, addItem, setQuantity, removeItem, refresh, clearLocal],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}
