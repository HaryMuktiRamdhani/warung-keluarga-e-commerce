"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  Check,
  Clock,
  Copy,
  ShoppingBag,
  Sparkles,
  Tag,
  Ticket,
  Truck,
} from "lucide-react";

type VoucherType = "semua" | "diskon" | "ongkir";

interface VoucherItem {
  id: string;
  code: string;
  title: string;
  description: string;
  type: Exclude<VoucherType, "semua">;
  discount_label: string;
  min_purchase: number;
  expires_at: string;
}

const FALLBACK_VOUCHERS: VoucherItem[] = [
  {
    id: "v1",
    code: "WARUNGBARU10",
    title: "Diskon Belanja Harian",
    description: "Berlaku untuk semua produk sembako dan kebutuhan rumah.",
    type: "diskon",
    discount_label: "Diskon 10%",
    min_purchase: 50000,
    expires_at: "2026-12-31",
  },
  {
    id: "v2",
    code: "GRATISONGKIR",
    title: "Potongan Ongkos Kirim",
    description: "Gratis ongkir untuk pengantaran kurir area sekitar warung.",
    type: "ongkir",
    discount_label: "Gratis Ongkir",
    min_purchase: 35000,
    expires_at: "2026-12-31",
  },
  {
    id: "v3",
    code: "HEMAT15K",
    title: "Potongan Belanja Bulanan",
    description: "Cocok untuk stok beras, minyak goreng, dan mie instan.",
    type: "diskon",
    discount_label: "Potongan Rp15rb",
    min_purchase: 120000,
    expires_at: "2026-12-31",
  },
];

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

export default function VoucherPage() {
  const [vouchers, setVouchers] = useState<VoucherItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<VoucherType>("semua");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function loadVouchers() {
      setLoading(true);
      try {
        const res = await fetch("/api/promos");
        if (!res.ok) throw new Error("Gagal memuat voucher");
        const data = await res.json();
        const list = Array.isArray(data) ? data : data.items ?? [];
        if (!cancelled) {
          setVouchers(list.length > 0 ? list : FALLBACK_VOUCHERS);
        }
      } catch {
        if (!cancelled) setVouchers(FALLBACK_VOUCHERS);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadVouchers();
    return () => {
      cancelled = true;
    };
  }, []);

  const filtered = useMemo(() => {
    if (activeTab === "semua") return vouchers;
    return vouchers.filter((v) => v.type === activeTab);
  }, [vouchers, activeTab]);

  async function handleCopy(voucher: VoucherItem) {
    try {
      await navigator.clipboard.writeText(voucher.code);
      setCopiedId(voucher.id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      setCopiedId(null);
    }
  }

  return (
    <section className="container-page min-h-[70vh] py-10 sm:py-14">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-line pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-warung-yellow/15 px-3 py-1 text-xs font-semibold text-warung-yellow">
            <Ticket className="size-3.5" /> Voucher & Kupon
          </span>
          <h1 className="mt-3 font-display text-3xl font-extrabold tracking-tight text-warung-ink sm:text-4xl">
            Voucher Saya
          </h1>
          <p className="mt-1.5 text-sm text-warung-gray">
            Salin kode kupon di bawah dan tempelkan saat checkout di keranjang.
          </p>
        </div>

        {/* Filter Tab */}
        <div className="inline-flex w-fit rounded-full border border-line bg-surface p-1">
          {[
            { key: "semua" as VoucherType, label: "Semua" },
            { key: "diskon" as VoucherType, label: "Diskon" },
            { key: "ongkir" as VoucherType, label: "Gratis Ongkir" },
          ].map((tab) => (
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
        <div className="mt-8 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div
              key={i}
              className="h-48 animate-pulse rounded-2xl border border-line bg-surface"
            />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="mx-auto mt-14 flex max-w-md flex-col items-center rounded-2xl border border-line bg-surface p-8 text-center shadow-soft">
          <div className="grid size-14 place-items-center rounded-2xl bg-warung-green/10 text-brand">
            <Tag className="size-7" />
          </div>
          <h2 className="mt-4 font-display text-xl font-bold">
            Belum ada voucher tersedia
          </h2>
          <p className="mt-2 text-sm text-warung-gray">
            Cek halaman promo secara berkala untuk mendapatkan kode diskon
            terbaru dari Warung Mamah Zihan.
          </p>
          <Link href="/promo" className="btn-primary mt-6 px-6 py-3">
            <Sparkles className="size-4" /> Lihat Semua Promo
          </Link>
        </div>
      ) : (
        <div className="mt-8 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((v, idx) => {
            const isCopied = copiedId === v.id;
            const isOngkir = v.type === "ongkir";

            return (
              <motion.article
                key={v.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25, delay: idx * 0.05 }}
                className="flex flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-soft transition hover:-translate-y-0.5 hover:border-warung-green/50"
              >
                {/* Bagian Atas Kupon */}
                <div className="flex items-start justify-between gap-3 p-5">
                  <div>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                        isOngkir
                          ? "bg-sky-500/15 text-sky-400"
                          : "bg-warung-yellow/15 text-warung-yellow"
                      }`}
                    >
                      {isOngkir ? (
                        <Truck className="size-3" />
                      ) : (
                        <Tag className="size-3" />
                      )}
                      {v.discount_label}
                    </span>
                    <h2 className="mt-2.5 font-display text-lg font-bold text-warung-ink">
                      {v.title}
                    </h2>
                    <p className="mt-1 text-xs leading-relaxed text-warung-gray">
                      {v.description}
                    </p>
                  </div>
                </div>

                {/* Garis Potong Kupon */}
                <div className="relative border-t border-dashed border-line">
                  <span className="absolute -left-2 -top-2 size-4 rounded-full bg-warung-paper" />
                  <span className="absolute -right-2 -top-2 size-4 rounded-full bg-warung-paper" />
                </div>

                {/* Bagian Bawah: Kode & Aksi */}
                <div className="mt-auto p-5 pt-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-warung-gray">
                    <span>Min. belanja {formatRupiah(v.min_purchase)}</span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="size-3" /> s/d {formatDate(v.expires_at)}
                    </span>
                  </div>

                  <div className="mt-3 flex items-center gap-2">
                    <div className="flex-1 truncate rounded-xl border border-dashed border-warung-green/50 bg-warung-green/5 px-3 py-2 text-center font-mono text-xs font-bold tracking-wider text-brand">
                      {v.code}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopy(v)}
                      className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition ${
                        isCopied
                          ? "bg-emerald-600 text-white"
                          : "bg-warung-green text-white hover:bg-warung-green-dark"
                      }`}
                    >
                      {isCopied ? (
                        <>
                          <Check className="size-3.5" /> Tersalin
                        </>
                      ) : (
                        <>
                          <Copy className="size-3.5" /> Salin
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </motion.article>
            );
          })}
        </div>
      )}

      {/* CTA ke Katalog */}
      <div className="mt-10 flex flex-col items-center justify-between gap-4 rounded-2xl border border-warung-green/25 bg-warung-green/10 p-6 text-center sm:flex-row sm:text-left">
        <div>
          <h3 className="font-display text-lg font-bold text-warung-ink">
            Sudah dapat kodenya?
          </h3>
          <p className="mt-0.5 text-sm text-warung-gray">
            Pilih kebutuhan harianmu lalu gunakan kode voucher saat checkout.
          </p>
        </div>
        <Link href="/produk" className="btn-primary shrink-0 px-6 py-3">
          <ShoppingBag className="size-4" /> Belanja Sekarang
        </Link>
      </div>
    </section>
  );
}