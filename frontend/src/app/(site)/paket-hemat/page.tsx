"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  Check,
  Gift,
  ShoppingBag,
  ShoppingCart,
  Sparkles,
} from "lucide-react";
import { FaWhatsapp } from "react-icons/fa";
import { waLink } from "@/lib/site";

type BundleCategory = "semua" | "sembako" | "harian" | "kos";

interface BundleItem {
  id: string;
  name: string;
  subtitle: string;
  category: Exclude<BundleCategory, "semua">;
  badge?: string;
  original_price: number;
  bundle_price: number;
  contents: string[];
  image_url?: string | null;
}

const FALLBACK_BUNDLES: BundleItem[] = [
  {
    id: "p1",
    name: "Paket Sembako Mingguan",
    subtitle: "Cocok untuk kebutuhan dapur keluarga selama 5–7 hari.",
    category: "sembako",
    badge: "Paling Laris",
    original_price: 118000,
    bundle_price: 105000,
    contents: [
      "Beras Premium 5 kg",
      "Minyak Goreng 1 L",
      "Gula Pasir 1 kg",
      "Telur Ayam 500 gr",
    ],
  },
  {
    id: "p2",
    name: "Paket Anak Kos Hemat",
    subtitle: "Stok praktis anti ribet untuk sarapan dan makan malam.",
    category: "kos",
    badge: "Hemat Banget",
    original_price: 49000,
    bundle_price: 42000,
    contents: [
      "Mie Instan Goreng 5 pcs",
      "Mie Instan Kuah 3 pcs",
      "Sarden Kaleng Kecil 1 pcs",
      "Kopi Sachet 1 renceng",
    ],
  },
  {
    id: "p3",
    name: "Paket Kebersihan Rumah",
    subtitle: "Kebutuhan mencuci dan menjaga rumah tetap bersih & wangi.",
    category: "harian",
    original_price: 58000,
    bundle_price: 49000,
    contents: [
      "Deterjen Cair 750 ml",
      "Sabun Cuci Piring 400 ml",
      "Tisu Wajah 1 pack",
      "Pewangi Lantai 1 pouch",
    ],
  },
  {
    id: "p4",
    name: "Paket Minuman Santai",
    subtitle: "Siap stok di rumah buat kumpul bareng keluarga atau teman.",
    category: "harian",
    original_price: 44000,
    bundle_price: 38000,
    contents: [
      "Teh Celup 1 kotak",
      "Kopi Hitam 1 bungkus",
      "Susu Kental Manis 1 kaleng",
      "Biskuit Kaleng / Pack 1 pcs",
    ],
  },
];

const formatRupiah = (n: number) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(n);

const CATEGORY_TABS: { key: BundleCategory; label: string }[] = [
  { key: "semua", label: "Semua" },
  { key: "sembako", label: "Sembako" },
  { key: "harian", label: "Harian" },
  { key: "kos", label: "Anak Kos" },
];

export default function PaketHematPage() {
  const [bundles, setBundles] = useState<BundleItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<BundleCategory>("semua");

  useEffect(() => {
    let cancelled = false;
    async function loadBundles() {
      setLoading(true);
      try {
        // Jika backend sudah punya endpoint paket, otomatis dipakai; kalau belum pakai fallback
        const res = await fetch("/api/bundles");
        if (!res.ok) throw new Error("Endpoint paket belum tersedia");
        const data = await res.json();
        const list = Array.isArray(data) ? data : data.items ?? [];
        if (!cancelled) {
          setBundles(list.length > 0 ? list : FALLBACK_BUNDLES);
        }
      } catch {
        if (!cancelled) setBundles(FALLBACK_BUNDLES);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadBundles();
    return () => {
      cancelled = true;
    };
  }, []);

  const filtered = useMemo(() => {
    if (activeTab === "semua") return bundles;
    return bundles.filter((b) => b.category === activeTab);
  }, [bundles, activeTab]);

  return (
    <section className="container-page min-h-[70vh] pb-10 pt-20 sm:pb-14 lg:pt-24">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-line pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-warung-green/10 px-3 py-1 text-xs font-semibold text-brand">
            <Gift className="size-3.5" /> Bundling Lebih Untung
          </span>
          <h1 className="mt-3 font-display text-3xl font-extrabold tracking-tight text-warung-ink sm:text-4xl">
            Paket Hemat
          </h1>
          <p className="mt-1.5 text-sm text-warung-gray">
            Pilihan paket kebutuhan siap angkut dengan harga lebih miring
            dibanding beli satuan.
          </p>
        </div>

        {/* Filter Kategori */}
        <div className="inline-flex w-fit flex-wrap rounded-full border border-line bg-surface p-1">
          {CATEGORY_TABS.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                activeTab === tab.key
                  ? "bg-warung-green text-white"
                  : "text-warung-gray hover:text-warung-ink"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Konten */}
      {loading ? (
        <div className="mt-8 grid gap-5 md:grid-cols-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="h-64 animate-pulse rounded-2xl border border-line bg-surface"
            />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="mx-auto mt-14 flex max-w-md flex-col items-center rounded-2xl border border-line bg-surface p-8 text-center shadow-soft">
          <div className="grid size-14 place-items-center rounded-2xl bg-warung-green/10 text-brand">
            <ShoppingBag className="size-7" />
          </div>
          <h2 className="mt-4 font-display text-xl font-bold">
            Paket belum tersedia
          </h2>
          <p className="mt-2 text-sm text-warung-gray">
            Belum ada paket hemat di kategori ini. Cek kategori lain atau
            belanja satuan di katalog.
          </p>
          <Link href="/produk" className="btn-primary mt-6 px-6 py-3">
            <ShoppingBag className="size-4" /> Buka Katalog Produk
          </Link>
        </div>
      ) : (
        <div className="mt-8 grid gap-5 md:grid-cols-2">
          {filtered.map((bundle, idx) => {
            const savings = Math.max(
              0,
              bundle.original_price - bundle.bundle_price
            );
            const waText = `Halo Warung Mamah Zihan, saya mau pesan *${bundle.name}* (${formatRupiah(bundle.bundle_price)}). Apakah stoknya tersedia?`;
            const orderWaUrl = `${waLink()}?text=${encodeURIComponent(waText)}`;

            return (
              <motion.article
                key={bundle.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25, delay: idx * 0.05 }}
                className="flex flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-soft transition hover:-translate-y-0.5 hover:border-warung-green/50"
              >
                <div className="flex flex-1 flex-col p-5 sm:p-6">
                  {/* Badge Atas */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 rounded-full bg-warung-yellow/15 px-2.5 py-0.5 text-[11px] font-bold text-warung-yellow">
                      <Sparkles className="size-3" />
                      {bundle.badge || "Paket Bundling"}
                    </span>
                    {savings > 0 && (
                      <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-bold text-emerald-400">
                        Hemat {formatRupiah(savings)}
                      </span>
                    )}
                  </div>

                  {/* Judul & Deskripsi */}
                  <h2 className="mt-3 font-display text-xl font-extrabold text-warung-ink">
                    {bundle.name}
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-warung-gray sm:text-sm">
                    {bundle.subtitle}
                  </p>

                  {/* Isi Paket */}
                  <div className="mt-4 rounded-xl border border-line bg-black/5 p-3.5 dark:bg-white/5">
                    <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-warung-gray">
                      Isi Paket:
                    </p>
                    <ul className="grid gap-1.5 sm:grid-cols-2">
                      {bundle.contents.map((item) => (
                        <li
                          key={item}
                          className="flex items-start gap-2 text-xs text-warung-ink/90 sm:text-sm"
                        >
                          <Check className="mt-0.5 size-3.5 shrink-0 text-emerald-400" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {/* Harga & Tombol Aksi */}
                  <div className="mt-auto flex flex-col gap-3 pt-5 sm:flex-row sm:items-end sm:justify-between">
                    <div>
                      {savings > 0 && (
                        <p className="text-xs text-warung-gray line-through">
                          {formatRupiah(bundle.original_price)}
                        </p>
                      )}
                      <p className="font-display text-2xl font-extrabold text-brand">
                        {formatRupiah(bundle.bundle_price)}
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <Link
                        href="/produk"
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-line px-4 py-2.5 text-xs font-semibold text-warung-ink transition hover:bg-black/5 dark:hover:bg-white/10"
                      >
                        <ShoppingCart className="size-3.5" /> Pilih Satuan
                      </Link>
                      <a
                        href={orderWaUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-warung-green px-4 py-2.5 text-xs font-bold text-white transition hover:bg-warung-green-dark"
                      >
                        <FaWhatsapp className="size-4" /> Pesan Paket
                      </a>
                    </div>
                  </div>
                </div>
              </motion.article>
            );
          })}
        </div>
      )}

      {/* Catatan Custom Paket */}
      <div className="mt-10 flex flex-col items-center justify-between gap-4 rounded-2xl border border-warung-green/25 bg-warung-green/10 p-6 text-center sm:flex-row sm:text-left">
        <div>
          <h3 className="font-display text-lg font-bold text-warung-ink">
            Mau request isi paket sendiri?
          </h3>
          <p className="mt-0.5 text-sm text-warung-gray">
            Kirim daftar belanjaanmu ke WhatsApp warung untuk disiapkan dalam
            satu kali antar.
          </p>
        </div>
        <a
          href={waLink()}
          target="_blank"
          rel="noopener noreferrer"
          className="btn-primary shrink-0 px-6 py-3"
        >
          <FaWhatsapp className="size-4" /> Request Paket
        </a>
      </div>
    </section>
  );
}