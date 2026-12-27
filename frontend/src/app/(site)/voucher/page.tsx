"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  Check,
  Clock,
  Copy,
  Percent,
  ShoppingBag,
  Sparkles,
  Tag,
  Ticket,
} from "lucide-react";
import { useToast } from "@/components/providers/ToastProvider";
import { apiFetch } from "@/lib/api";
import { formatDate, formatRupiah } from "@/lib/format";
import type { PromoCoupon } from "@/lib/types";

type VoucherFilter = "all" | "harian" | "mingguan" | "bulanan";

const FILTER_TABS: { key: VoucherFilter; label: string }[] = [
  { key: "all", label: "Semua" },
  { key: "harian", label: "Harian" },
  { key: "mingguan", label: "Mingguan" },
  { key: "bulanan", label: "Bulanan" },
];

export default function VoucherPage() {
  const toast = useToast();
  const [coupons, setCoupons] = useState<PromoCoupon[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<VoucherFilter>("all");
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<PromoCoupon[]>("/api/promos")
      .then((data) => {
        // Ambil hanya promo yang punya kode voucher & nilai diskon aktif
        const activeCoupons = (data ?? []).filter(
          (c) => Number(c.discount_value) > 0 && Boolean(c.code)
        );
        setCoupons(activeCoupons);
      })
      .catch(() => setCoupons([]))
      .finally(() => setLoading(false));
  }, []);

  const filtered = useMemo(() => {
    if (activeTab === "all") return coupons;
    return coupons.filter((c) => c.promo_type === activeTab);
  }, [coupons, activeTab]);

  function copyCode(code: string) {
    navigator.clipboard.writeText(code);
    setCopiedCode(code);
    toast.success(`Kode kupon ${code} berhasil disalin!`);
    setTimeout(() => setCopiedCode(null), 2500);
  }

  return (
    <section className="container-page min-h-[70vh] pb-10 pt-20 sm:pb-14 lg:pt-24">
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
            Salin kode kupon aktif di bawah dan tempelkan saat checkout di
            keranjang.
          </p>
        </div>

        {/* Filter Periode */}
        <div className="inline-flex w-fit flex-wrap rounded-full border border-line bg-surface p-1">
          {FILTER_TABS.map((tab) => (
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
              className="h-52 animate-pulse rounded-2xl border border-line bg-surface"
            />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="mx-auto mt-14 flex max-w-md flex-col items-center rounded-2xl border border-line bg-surface p-8 text-center shadow-soft">
          <div className="grid size-14 place-items-center rounded-2xl bg-warung-green/10 text-brand">
            <Tag className="size-7" />
          </div>
          <h2 className="mt-4 font-display text-xl font-bold">
            Belum ada voucher aktif
          </h2>
          <p className="mt-2 text-sm text-warung-gray">
            Tidak ada kode kupon untuk kategori ini saat ini. Cek halaman promo
            untuk penawaran lainnya.
          </p>
          <Link href="/promo" className="btn-primary mt-6 px-6 py-3">
            <Sparkles className="size-4" /> Lihat Semua Promo
          </Link>
        </div>
      ) : (
        <div className="mt-8 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((c, idx) => {
            const isCopied = copiedCode === c.code;
            const remaining =
              c.usage_limit !== null
                ? Math.max(0, Number(c.usage_limit) - Number(c.used_count))
                : null;

            return (
              <motion.article
                key={c.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25, delay: idx * 0.05 }}
                className="flex flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-soft transition hover:-translate-y-0.5 hover:border-warung-green/50"
              >
                {/* Bagian Atas Kupon */}
                <div className="p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 rounded-full bg-warung-yellow/15 px-2.5 py-0.5 text-[11px] font-bold uppercase text-warung-yellow">
                      <Ticket className="size-3" /> {c.promo_type}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-warung-green/10 px-2.5 py-0.5 text-[11px] font-bold text-brand">
                      <Percent className="size-3" />
                      {c.discount_type === "fixed"
                        ? `Hemat ${formatRupiah(c.discount_value)}`
                        : `Diskon ${c.discount_value}%`}
                    </span>
                  </div>

                  <h2 className="mt-3 font-display text-lg font-bold text-warung-ink">
                    {c.title}
                  </h2>
                  {c.description && (
                    <p className="mt-1 text-xs leading-relaxed text-warung-gray">
                      {c.description}
                    </p>
                  )}
                </div>

                {/* Garis Potong Kupon */}
                <div className="relative border-t border-dashed border-line">
                  <span className="absolute -left-2 -top-2 size-4 rounded-full bg-warung-paper" />
                  <span className="absolute -right-2 -top-2 size-4 rounded-full bg-warung-paper" />
                </div>

                {/* Bagian Bawah: Info & Tombol Salin */}
                <div className="mt-auto p-5 pt-4">
                  <div className="space-y-1 text-[11px] text-warung-gray">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span>
                        Min. belanja{" "}
                        <strong className="text-warung-ink">
                          {formatRupiah(c.min_purchase)}
                        </strong>
                        {c.max_discount
                          ? ` · Maks. ${formatRupiah(c.max_discount)}`
                          : ""}
                      </span>
                      {c.expires_at && (
                        <span className="inline-flex items-center gap-1">
                          <Clock className="size-3" /> s/d{" "}
                          {formatDate(c.expires_at)}
                        </span>
                      )}
                    </div>
                    {remaining !== null && (
                      <p className="font-semibold text-amber-500">
                        Sisa kuota: {remaining} kali pakai
                      </p>
                    )}
                  </div>

                  <div className="mt-3 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => copyCode(c.code)}
                      className="btn-outline flex-1 cursor-pointer justify-between py-2! font-mono text-xs font-bold"
                    >
                      <span>{c.code}</span>
                      {isCopied ? (
                        <Check className="size-3.5 text-emerald-500" />
                      ) : (
                        <Copy className="size-3.5" />
                      )}
                    </button>
                    <Link href="/cart" className="btn-primary py-2! text-xs">
                      Pakai
                    </Link>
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