"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  Clock,
  LogIn,
  Repeat,
  Search,
  ShoppingBag,
  ShoppingCart,
} from "lucide-react";
import { useAuth } from "@/components/providers/AuthProvider";

interface RepeatProduct {
  id: string;
  name: string;
  category: string;
  price: number;
  unit?: string;
  stock: number;
  image_url?: string | null;
  order_count: number;
  last_ordered_at: string;
}

const formatRupiah = (n: number) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(n);

const formatDate = (iso: string) => {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
};

export default function BeliLagiPage() {
  const { user } = useAuth();
  const [items, setItems] = useState<RepeatProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [sortBy, setSortBy] = useState<"sering" | "terbaru">("sering");

  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }

    let cancelled = false;
    async function loadRepeatItems() {
      setLoading(true);
      try {
        // Sesuaikan dengan endpoint riwayat pesanan / orders backend kamu
        const res = await fetch("/api/orders/repeat");
        if (!res.ok) throw new Error("Gagal memuat riwayat belanja");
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

    loadRepeatItems();
    return () => {
      cancelled = true;
    };
  }, [user]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q
      ? items.filter(
          (item) =>
            item.name.toLowerCase().includes(q) ||
            item.category.toLowerCase().includes(q)
        )
      : [...items];

    if (sortBy === "sering") {
      list.sort((a, b) => b.order_count - a.order_count);
    } else {
      list.sort(
        (a, b) =>
          new Date(b.last_ordered_at).getTime() -
          new Date(a.last_ordered_at).getTime()
      );
    }
    return list;
  }, [items, query, sortBy]);

  return (
    <section className="container-page min-h-[70vh] py-10 sm:py-14">
      {/* Header Halaman */}
      <div className="flex flex-col gap-4 border-b border-line pb-6 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-warung-green/10 px-3 py-1 text-xs font-semibold text-brand">
            <Repeat className="size-3.5" /> Repeat Order Cepat
          </span>
          <h1 className="mt-3 font-display text-3xl font-extrabold tracking-tight text-warung-ink sm:text-4xl">
            Beli Lagi
          </h1>
          <p className="mt-1.5 text-sm text-warung-gray">
            Barang yang pernah kamu pesan di Warung Mamah Zihan, siap dibeli
            ulang dalam satu klik.
          </p>
        </div>

        {user && items.length > 0 && (
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-warung-gray" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Cari barang langganan…"
                className="w-full rounded-full border border-line bg-surface py-2.5 pl-10 pr-4 text-sm text-warung-ink outline-none transition placeholder:text-warung-gray focus:border-warung-green"
              />
            </div>

            <div className="inline-flex rounded-full border border-line bg-surface p-1">
              <button
                type="button"
                onClick={() => setSortBy("sering")}
                className={`cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                  sortBy === "sering"
                    ? "bg-warung-green text-white"
                    : "text-warung-gray hover:text-warung-ink"
                }`}
              >
                Paling Sering
              </button>
              <button
                type="button"
                onClick={() => setSortBy("terbaru")}
                className={`cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                  sortBy === "terbaru"
                    ? "bg-warung-green text-white"
                    : "text-warung-gray hover:text-warung-ink"
                }`}
              >
                Terakhir Dibeli
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Konten */}
      {!user ? (
        <div className="mx-auto mt-14 flex max-w-md flex-col items-center rounded-2xl border border-line bg-surface p-8 text-center shadow-soft">
          <div className="grid size-14 place-items-center rounded-2xl bg-warung-green/10 text-brand">
            <Repeat className="size-7" />
          </div>
          <h2 className="mt-4 font-display text-xl font-bold">
            Masuk untuk Melihat Riwayat Belanja
          </h2>
          <p className="mt-2 text-sm text-warung-gray">
            Login dulu supaya daftar barang langgananmu otomatis muncul di sini.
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
              className="h-76 animate-pulse rounded-2xl border border-line bg-surface"
            />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="mx-auto mt-14 flex max-w-md flex-col items-center rounded-2xl border border-line bg-surface p-8 text-center shadow-soft">
          <div className="grid size-14 place-items-center rounded-2xl bg-warung-green/10 text-brand">
            <ShoppingBag className="size-7" />
          </div>
          <h2 className="mt-4 font-display text-xl font-bold">
            {query ? "Barang tidak ditemukan" : "Belum ada riwayat belanja"}
          </h2>
          <p className="mt-2 text-sm text-warung-gray">
            {query
              ? `Tidak ada barang langganan yang cocok dengan "${query}".`
              : "Setelah kamu menyelesaikan pesanan pertamamu, produknya akan muncul di sini untuk memudahkan belanja berikutnya."}
          </p>
          <Link href="/produk" className="btn-primary mt-6 px-6 py-3">
            <ShoppingBag className="size-4" /> Mulai Belanja
          </Link>
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {filtered.map((item, idx) => {
            const outOfStock = item.stock <= 0;
            return (
              <motion.article
                key={item.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25, delay: Math.min(idx * 0.04, 0.25) }}
                className="group flex flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-soft transition hover:-translate-y-0.5 hover:border-warung-green/40"
              >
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

                  <span className="absolute left-2.5 top-2.5 rounded-full bg-warung-yellow px-2.5 py-1 text-[10px] font-bold text-warung-ink shadow">
                    {item.order_count}x dibeli
                  </span>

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

                  <p className="mt-1.5 inline-flex items-center gap-1 text-[11px] text-warung-gray">
                    <Clock className="size-3" /> Terakhir{" "}
                    {formatDate(item.last_ordered_at)}
                  </p>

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
                      {outOfStock ? "Cek Katalog" : "Beli Lagi"}
                    </Link>
                  </div>
                </div>
              </motion.article>
            );
          })}
        </div>
      )}
    </section>
  );
}