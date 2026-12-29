"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import {
  Heart,
  LogIn,
  Search,
  ShoppingBag,
  ShoppingCart,
  Trash2,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/components/providers/AuthProvider";
import { useCart } from "@/components/providers/CartProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { apiFetch, errorMessage } from "@/lib/api";
import { flyToCart } from "@/lib/flyToCart";
import { formatRupiah } from "@/lib/format";
import { preloadProductCutout } from "@/lib/productCutout";
import type { Product } from "@/lib/types";

export default function FavoritPage() {
  const { user } = useAuth();
  const { addItem } = useCart();
  const toast = useToast();

  const [items, setItems] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [addingId, setAddingId] = useState<string | null>(null);
  const [imgErrors, setImgErrors] = useState<Record<string, boolean>>({});

  const imgRefs = useRef<Record<string, HTMLImageElement | null>>({});
  const mediaRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const loadFavorites = useCallback(async () => {
    if (!user) {
      setItems([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const favRows = await apiFetch<Array<{ product_id: string }>>(
        "/api/favorites"
      );
      const ids = (favRows ?? []).map((r) => r.product_id);

      if (ids.length === 0) {
        setItems([]);
        return;
      }

      const supabase = createClient();
      const { data, error } = await supabase
        .from("products")
        .select("*")
        .in("id", ids);

      if (error) throw error;
      setItems((data ?? []) as Product[]);
    } catch (e) {
      toast.error(errorMessage(e));
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [user, toast]);

  useEffect(() => {
    loadFavorites();
  }, [loadFavorites]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
    );
  }, [items, query]);

  function handlePreload(product: Product) {
    if (product.image_url && !imgErrors[product.id]) {
      preloadProductCutout(product.image_url);
    }
  }

  async function handleRemove(productId: string) {
    setRemovingId(productId);
    try {
      const res = await apiFetch<{ product_id: string; is_favorite: boolean }>(
        `/api/favorites/${productId}`,
        { method: "POST" }
      );
      if (!res.is_favorite) {
        setItems((prev) => prev.filter((item) => item.id !== productId));
        toast.success("Dihapus dari Favorit");
      }
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setRemovingId(null);
    }
  }

  async function handleAddToCart(product: Product, triggerBtn: HTMLButtonElement) {
    handlePreload(product);
    setAddingId(product.id);
    try {
      const ok = await addItem(product, 1);
      if (ok) {
        flyToCart({
          sourceEl: imgRefs.current[product.id] ?? mediaRefs.current[product.id] ?? null,
          fallbackEl: triggerBtn,
          imageSrc: !imgErrors[product.id] ? product.image_url : null,
          duration: 640,
        });
      }
    } finally {
      setAddingId(null);
    }
  }

  return (
    <section className="container-page min-h-[70vh] pb-10 pt-20 sm:pb-14 lg:pt-24">
      {/* Header Halaman */}
      <div className="flex flex-col gap-4 border-b border-line pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-500/10 px-3 py-1 text-xs font-semibold text-rose-500">
            <Heart className="size-3.5 fill-current" /> Daftar Simpanan
          </span>
          <h1 className="mt-3 font-display text-3xl font-extrabold tracking-tight text-warung-ink sm:text-4xl">
            Produk Favorit Saya
          </h1>
          <p className="mt-1.5 text-sm text-warung-gray">
            Terhubung langsung dengan tombol hati di katalog produk.
          </p>
        </div>

        {user && items.length > 0 && (
          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-warung-gray" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari di favorit…"
              className="w-full rounded-full border border-line bg-surface py-2.5 pl-10 pr-4 text-sm text-warung-ink outline-none transition placeholder:text-warung-gray focus:border-warung-green"
            />
          </div>
        )}
      </div>

      {/* Jika Belum Login */}
      {!user ? (
        <div className="mx-auto mt-14 flex max-w-md flex-col items-center rounded-2xl border border-line bg-surface p-8 text-center shadow-soft">
          <div className="grid size-14 place-items-center rounded-2xl bg-rose-500/10 text-rose-500">
            <Heart className="size-7" />
          </div>
          <h2 className="mt-4 font-display text-xl font-bold">
            Masuk untuk Melihat Favorit
          </h2>
          <p className="mt-2 text-sm text-warung-gray">
            Login dulu supaya daftar produk favoritmu tersimpan aman dan bisa
            diakses dari perangkat mana saja.
          </p>
          <Link href="/login" className="btn-primary mt-6 px-6 py-3">
            <LogIn className="size-4" /> Masuk / Daftar
          </Link>
        </div>
      ) : loading ? (
        <div className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="h-72 animate-pulse rounded-2xl border border-line bg-surface"
            />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="mx-auto mt-14 flex max-w-md flex-col items-center rounded-2xl border border-line bg-surface p-8 text-center shadow-soft">
          <div className="grid size-14 place-items-center rounded-2xl bg-warung-green/10 text-brand">
            <ShoppingBag className="size-7" />
          </div>
          <h2 className="mt-4 font-display text-xl font-bold">
            {query ? "Produk tidak ditemukan" : "Belum ada produk favorit"}
          </h2>
          <p className="mt-2 text-sm text-warung-gray">
            {query
              ? `Tidak ada favorit yang cocok dengan "${query}".`
              : "Tekan ikon hati pada produk di katalog untuk menyimpannya di sini."}
          </p>
          <Link href="/produk" className="btn-primary mt-6 px-6 py-3">
            <ShoppingBag className="size-4" /> Jelajahi Produk
          </Link>
        </div>
      ) : (
        <motion.div
          layout
          className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4"
        >
          <AnimatePresence>
            {filtered.map((item) => {
              const outOfStock = item.stock <= 0;
              const hasImage = Boolean(item.image_url && !imgErrors[item.id]);
              return (
                <motion.article
                  key={item.id}
                  layout
                  onPointerEnter={() => handlePreload(item)}
                  onTouchStart={() => handlePreload(item)}
                  onFocus={() => handlePreload(item)}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  className="group flex flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-soft transition hover:-translate-y-0.5 hover:border-warung-green/40"
                >
                  <div
                    ref={(el) => {
                      mediaRefs.current[item.id] = el;
                    }}
                    className="relative aspect-square w-full overflow-hidden bg-black/5 dark:bg-white/5"
                  >
                    {hasImage ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        ref={(el) => {
                          imgRefs.current[item.id] = el;
                        }}
                        src={item.image_url!}
                        alt={item.name}
                        onError={() =>
                          setImgErrors((prev) => ({ ...prev, [item.id]: true }))
                        }
                        className="size-full object-cover transition duration-300 group-hover:scale-105"
                      />
                    ) : (
                      <div className="grid size-full place-items-center text-warung-gray">
                        <ShoppingBag className="size-10 opacity-40" />
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => handleRemove(item.id)}
                      disabled={removingId === item.id}
                      aria-label={`Hapus ${item.name} dari favorit`}
                      className="absolute right-2.5 top-2.5 grid size-9 cursor-pointer place-items-center rounded-full bg-surface/90 text-rose-500 shadow backdrop-blur transition hover:bg-rose-500 hover:text-white disabled:opacity-50"
                    >
                      <Trash2 className="size-4" />
                    </button>

                    {outOfStock && (
                      <span className="absolute bottom-2.5 left-2.5 rounded-full bg-black/75 px-2.5 py-1 text-[11px] font-semibold text-white">
                        Stok Habis
                      </span>
                    )}
                  </div>

                  <div className="flex flex-1 flex-col p-3.5 sm:p-4">
                    <span className="text-[11px] font-medium uppercase tracking-wide text-warung-gray">
                      {item.category}
                    </span>
                    <h3 className="mt-1 line-clamp-2 font-display text-sm font-bold text-warung-ink sm:text-base">
                      {item.name}
                    </h3>

                    <div className="mt-auto pt-3">
                      <p className="font-display text-base font-extrabold text-brand sm:text-lg">
                        {formatRupiah(Number(item.price))}
                        {item.unit && (
                          <span className="ml-1 text-xs font-normal text-warung-gray">
                            / {item.unit}
                          </span>
                        )}
                      </p>

                      <button
                        type="button"
                        onClick={(e) => handleAddToCart(item, e.currentTarget)}
                        disabled={outOfStock || addingId === item.id}
                        className={`mt-3 inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition sm:text-sm ${
                          outOfStock
                            ? "cursor-not-allowed border border-line text-warung-gray"
                            : "bg-warung-green text-white hover:bg-warung-green-dark disabled:opacity-60"
                        }`}
                      >
                        <ShoppingCart className="size-4" />
                        {outOfStock ? "Stok Habis" : "Tambah Keranjang"}
                      </button>
                    </div>
                  </div>
                </motion.article>
              );
            })}
          </AnimatePresence>
        </motion.div>
      )}
    </section>
  );
}