"use client";

import { useEffect, useMemo, useState } from "react";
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
import { useAuth } from "@/components/providers/AuthProvider";

interface FavoriteProduct {
  id: string;
  name: string;
  category: string;
  price: number;
  unit?: string;
  stock: number;
  image_url?: string | null;
}

const formatRupiah = (n: number) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(n);

export default function FavoritPage() {
  const { user } = useAuth();
  const [items, setItems] = useState<FavoriteProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [removingId, setRemovingId] = useState<string | null>(null);

  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }

    let cancelled = false;
    async function loadFavorites() {
      setLoading(true);
      try {
        // Sesuaikan endpoint ini dengan helper API backend kamu
        const res = await fetch("/api/favorites");
        if (!res.ok) throw new Error("Gagal memuat favorit");
        const data = await res.json();
        if (!cancelled) {
          setItems(Array.isArray(data) ? data : data.items ?? []);
        }
      } catch {
        if (!cancelled) setItems([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadFavorites();
    return () => {
      cancelled = true;
    };
  }, [user]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
    );
  }, [items, query]);

  async function handleRemove(id: string) {
    setRemovingId(id);
    try {
      await fetch(`/api/favorites/${id}`, { method: "DELETE" });
      setItems((prev) => prev.filter((item) => item.id !== id));
    } finally {
      setRemovingId(null);
    }
  }

  return (
    <section className="container-page min-h-[70vh] py-10 sm:py-14">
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
            Simpan barang belanjaan langgananmu agar lebih cepat dibeli lagi.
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
        /* Skeleton Loading */
        <div className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="h-72 animate-pulse rounded-2xl border border-line bg-surface"
            />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        /* Empty State */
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
        /* Grid Produk Favorit */
        <motion.div
          layout
          className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4"
        >
          <AnimatePresence>
            {filtered.map((item) => {
              const outOfStock = item.stock <= 0;
              return (
                <motion.article
                  key={item.id}
                  layout
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  className="group flex flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-soft transition hover:-translate-y-0.5 hover:border-warung-green/40"
                >
                  {/* Foto Produk */}
                  <div className="relative aspect-square w-full overflow-hidden bg-black/5 dark:bg-white/5">
                    {item.image_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={item.image_url}
                        alt={item.name}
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

                  {/* Detail Produk */}
                  <div className="flex flex-1 flex-col p-3.5 sm:p-4">
                    <span className="text-[11px] font-medium uppercase tracking-wide text-warung-gray">
                      {item.category}
                    </span>
                    <h3 className="mt-1 line-clamp-2 font-display text-sm font-bold text-warung-ink sm:text-base">
                      {item.name}
                    </h3>

                    <div className="mt-auto pt-3">
                      <p className="font-display text-base font-extrabold text-brand sm:text-lg">
                        {formatRupiah(item.price)}
                        {item.unit && (
                          <span className="ml-1 text-xs font-normal text-warung-gray">
                            / {item.unit}
                          </span>
                        )}
                      </p>

                      <Link
                        href={`/produk?cari=${encodeURIComponent(item.name)}`}
                        className={`mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition sm:text-sm ${
                          outOfStock
                            ? "border border-line text-warung-gray"
                            : "bg-warung-green text-white hover:bg-warung-green-dark"
                        }`}
                      >
                        <ShoppingCart className="size-4" />
                        {outOfStock ? "Cek Katalog" : "Beli Sekarang"}
                      </Link>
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