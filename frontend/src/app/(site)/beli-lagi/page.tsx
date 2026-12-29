"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/components/providers/AuthProvider";
import { useCart } from "@/components/providers/CartProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { flyToCart } from "@/lib/flyToCart";
import { formatDate, formatRupiah } from "@/lib/format";
import { preloadProductCutout } from "@/lib/productCutout";
import type { Order, Product } from "@/lib/types";

interface RepeatItem {
  product: Product;
  orderCount: number;
  lastOrderedAt: string;
}

export default function BeliLagiPage() {
  const { user } = useAuth();
  const { addItem } = useCart();
  const toast = useToast();

  const [items, setItems] = useState<RepeatItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [sortBy, setSortBy] = useState<"sering" | "terbaru">("sering");
  const [addingId, setAddingId] = useState<string | null>(null);
  const [imgErrors, setImgErrors] = useState<Record<string, boolean>>({});

  const imgRefs = useRef<Record<string, HTMLImageElement | null>>({});
  const mediaRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const loadRepeatItems = useCallback(async () => {
    if (!user) {
      setItems([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();
      const { data: ordersData, error: ordersError } = await supabase
        .from("orders")
        .select(
          "id, status, created_at, order_items(product_id, product_name, quantity, price_at_purchase)"
        )
        .eq("user_id", user.id)
        .neq("status", "cancelled")
        .order("created_at", { ascending: false });

      if (ordersError) throw ordersError;

      const orders = (ordersData ?? []) as Pick<
        Order,
        "id" | "status" | "created_at" | "order_items"
      >[];

      const summary = new Map<
        string,
        { orderCount: number; lastOrderedAt: string }
      >();

      for (const order of orders) {
        for (const it of order.order_items ?? []) {
          if (!it.product_id) continue;
          const prev = summary.get(it.product_id);
          if (!prev) {
            summary.set(it.product_id, {
              orderCount: 1,
              lastOrderedAt: order.created_at,
            });
          } else {
            prev.orderCount += 1;
            if (
              new Date(order.created_at).getTime() >
              new Date(prev.lastOrderedAt).getTime()
            ) {
              prev.lastOrderedAt = order.created_at;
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
        .from("products")
        .select("*")
        .in("id", productIds);

      if (productsError) throw productsError;

      const combined: RepeatItem[] = ((productsData ?? []) as Product[])
        .map((product) => {
          const meta = summary.get(product.id);
          if (!meta) return null;
          return {
            product,
            orderCount: meta.orderCount,
            lastOrderedAt: meta.lastOrderedAt,
          };
        })
        .filter((x): x is RepeatItem => x !== null);

      setItems(combined);
    } catch {
      toast.error("Gagal memuat riwayat belanja");
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [user, toast]);

  useEffect(() => {
    loadRepeatItems();
  }, [loadRepeatItems]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q
      ? items.filter(
          (it) =>
            it.product.name.toLowerCase().includes(q) ||
            it.product.category.toLowerCase().includes(q)
        )
      : [...items];

    if (sortBy === "sering") {
      list.sort((a, b) => b.orderCount - a.orderCount);
    } else {
      list.sort(
        (a, b) =>
          new Date(b.lastOrderedAt).getTime() -
          new Date(a.lastOrderedAt).getTime()
      );
    }
    return list;
  }, [items, query, sortBy]);

  function handlePreload(product: Product) {
    if (product.image_url && !imgErrors[product.id]) {
      preloadProductCutout(product.image_url);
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
      <div className="flex flex-col gap-4 border-b border-line pb-6 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-warung-green/10 px-3 py-1 text-xs font-semibold text-brand">
            <Repeat className="size-3.5" /> Repeat Order Cepat
          </span>
          <h1 className="mt-3 font-display text-3xl font-extrabold tracking-tight text-warung-ink sm:text-4xl">
            Beli Lagi
          </h1>
          <p className="mt-1.5 text-sm text-warung-gray">
            Diambil langsung dari riwayat pesananmu di Warung Mamah Zihan.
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
              : "Setelah kamu menyelesaikan pesanan pertamamu, produknya akan muncul di sini."}
          </p>
          <Link href="/produk" className="btn-primary mt-6 px-6 py-3">
            <ShoppingBag className="size-4" /> Mulai Belanja
          </Link>
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {filtered.map((item, idx) => {
            const p = item.product;
            const outOfStock = p.stock <= 0;
            const hasImage = Boolean(p.image_url && !imgErrors[p.id]);
            return (
              <motion.article
                key={p.id}
                onPointerEnter={() => handlePreload(p)}
                onTouchStart={() => handlePreload(p)}
                onFocus={() => handlePreload(p)}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: 0.25,
                  delay: Math.min(idx * 0.04, 0.25),
                }}
                className="group flex flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-soft transition hover:-translate-y-0.5 hover:border-warung-green/40"
              >
                <div
                  ref={(el) => {
                    mediaRefs.current[p.id] = el;
                  }}
                  className="relative aspect-square w-full overflow-hidden bg-black/5 dark:bg-white/5"
                >
                  {hasImage ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      ref={(el) => {
                        imgRefs.current[p.id] = el;
                      }}
                      src={p.image_url!}
                      alt={p.name}
                      onError={() =>
                        setImgErrors((prev) => ({ ...prev, [p.id]: true }))
                      }
                      className="size-full object-cover transition duration-300 group-hover:scale-105"
                    />
                  ) : (
                    <div className="grid size-full place-items-center text-warung-gray">
                      <ShoppingBag className="size-10 opacity-40" />
                    </div>
                  )}

                  <span className="absolute left-2.5 top-2.5 rounded-full bg-warung-yellow px-2.5 py-1 text-[10px] font-bold text-warung-ink shadow">
                    {item.orderCount}x dibeli
                  </span>

                  {outOfStock && (
                    <span className="absolute bottom-2.5 left-2.5 rounded-full bg-black/75 px-2.5 py-1 text-[11px] font-semibold text-white">
                      Stok Habis
                    </span>
                  )}
                </div>

                <div className="flex flex-1 flex-col p-3.5 sm:p-4">
                  <span className="text-[11px] font-medium uppercase tracking-wide text-warung-gray">
                    {p.category}
                  </span>
                  <h3 className="mt-1 line-clamp-2 font-display text-sm font-bold text-warung-ink sm:text-base">
                    {p.name}
                  </h3>

                  <p className="mt-1.5 inline-flex items-center gap-1 text-[11px] text-warung-gray">
                    <Clock className="size-3" /> Terakhir{" "}
                    {formatDate(item.lastOrderedAt)}
                  </p>

                  <div className="mt-auto pt-3">
                    <p className="font-display text-base font-extrabold text-brand sm:text-lg">
                      {formatRupiah(Number(p.price))}
                      {p.unit && (
                        <span className="ml-1 text-xs font-normal text-warung-gray">
                          / {p.unit}
                        </span>
                      )}
                    </p>

                    <button
                      type="button"
                      onClick={(e) => handleAddToCart(p, e.currentTarget)}
                      disabled={outOfStock || addingId === p.id}
                      className={`mt-3 inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition sm:text-sm ${
                        outOfStock
                          ? "cursor-not-allowed border border-line text-warung-gray"
                          : "bg-warung-green text-white hover:bg-warung-green-dark disabled:opacity-60"
                      }`}
                    >
                      <ShoppingCart className="size-4" />
                      {outOfStock ? "Stok Habis" : "Beli Lagi"}
                    </button>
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