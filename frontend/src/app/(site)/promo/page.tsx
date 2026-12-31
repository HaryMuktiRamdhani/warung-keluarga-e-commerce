'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import {
  ArrowRight,
  CalendarClock,
  Check,
  Copy,
  Maximize2,
  Search,
  ShoppingBag,
  Tag,
  X,
} from 'lucide-react';
import { useToast } from '@/components/providers/ToastProvider';
import { apiFetch } from '@/lib/api';
import { formatDate, formatRupiah } from '@/lib/format';
import { site } from '@/lib/site';
import type { PromoCoupon } from '@/lib/types';

type PromoFilter = 'all' | 'harian' | 'mingguan' | 'bulanan';

const EASE_OUT = [0.22, 1, 0.36, 1] as const;

const FILTER_TABS: readonly { key: PromoFilter; label: string }[] = [
  { key: 'all', label: 'Semua' },
  { key: 'harian', label: 'Hari Ini' },
  { key: 'mingguan', label: 'Mingguan' },
  { key: 'bulanan', label: 'Bulanan' },
];

const TYPE_META: Record<string, { label: string; badgeClass: string }> = {
  harian: {
    label: 'Hari Ini',
    badgeClass:
      'bg-[#F5C242]/20 text-[#8E6A0A] dark:bg-[#F5C242]/15 dark:text-[#F5C242]',
  },
  mingguan: {
    label: 'Mingguan',
    badgeClass:
      'bg-black/[0.05] text-[#141A21] dark:bg-white/[0.08] dark:text-slate-200',
  },
  bulanan: {
    label: 'Bulanan',
    badgeClass:
      'bg-slate-200/70 text-slate-700 dark:bg-[#1E2732] dark:text-slate-300',
  },
};

function getTypeMeta(promoType: string) {
  return (
    TYPE_META[promoType] ?? {
      label: promoType,
      badgeClass:
        'bg-black/[0.05] text-[#141A21] dark:bg-white/[0.08] dark:text-slate-200',
    }
  );
}

function formatShortDiscount(coupon: PromoCoupon): {
  top: string;
  value: string;
} {
  const amount = Number(coupon.discount_value);
  if (!Number.isFinite(amount) || amount <= 0) {
    return { top: 'Promo', value: 'Spesial' };
  }

  if (coupon.discount_type !== 'fixed') {
    const formatted = Number.isInteger(amount)
      ? String(amount)
      : amount.toFixed(1).replace('.', ',');
    return { top: 'Diskon', value: `${formatted}%` };
  }

  if (amount >= 1_000_000) {
    const juta = amount / 1_000_000;
    const formatted = Number.isInteger(juta)
      ? String(juta)
      : juta.toFixed(1).replace('.', ',');
    return { top: 'Hemat', value: `Rp${formatted}jt` };
  }

  if (amount >= 1_000) {
    const ribu = amount / 1_000;
    const formatted = Number.isInteger(ribu)
      ? String(ribu)
      : ribu.toFixed(1).replace('.', ',');
    return { top: 'Hemat', value: `Rp${formatted}rb` };
  }

  return { top: 'Hemat', value: formatRupiah(amount) };
}

function getRemainingQuota(coupon: PromoCoupon): number | null {
  if (coupon.usage_limit === null || coupon.usage_limit === undefined) {
    return null;
  }
  const limit = Number(coupon.usage_limit);
  const used = Number(coupon.used_count ?? 0);
  if (!Number.isFinite(limit)) return null;
  return Math.max(0, limit - (Number.isFinite(used) ? used : 0));
}

function fallbackCopyText(text: string): boolean {
  if (typeof document === 'undefined') return false;
  const el = document.createElement('textarea');
  el.value = text;
  el.setAttribute('readonly', '');
  el.style.position = 'fixed';
  el.style.opacity = '0';
  document.body.appendChild(el);
  el.select();
  try {
    return document.execCommand('copy');
  } catch {
    return false;
  } finally {
    document.body.removeChild(el);
  }
}

export default function PromoPage() {
  const toast = useToast();
  const [coupons, setCoupons] = useState<PromoCoupon[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeFilter, setActiveFilter] = useState<PromoFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [copied, setCopied] = useState<string | null>(null);
  const [selectedBanner, setSelectedBanner] = useState<PromoCoupon | null>(
    null,
  );
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let cancelled = false;
    apiFetch<PromoCoupon[]>('/api/promos')
      .then((data) => {
        if (!cancelled) setCoupons(data ?? []);
      })
      .catch(() => {
        if (!cancelled) setCoupons([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  // Tutup modal dengan Escape & kunci scroll latar saat modal terbuka
  useEffect(() => {
    if (!selectedBanner) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedBanner(null);
    };
    window.addEventListener('keydown', onKey);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [selectedBanner]);

  function copyCode(code: string) {
    const onCopied = () => {
      setCopied(code);
      toast.success(`Kode kupon ${code} berhasil disalin!`);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopied(null), 2500);
    };

    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      navigator.clipboard
        .writeText(code)
        .then(onCopied)
        .catch(() => {
          if (fallbackCopyText(code)) onCopied();
        });
      return;
    }

    if (fallbackCopyText(code)) onCopied();
  }

  const tabCounts = useMemo<Record<PromoFilter, number>>(() => {
    const counts: Record<PromoFilter, number> = {
      all: coupons.length,
      harian: 0,
      mingguan: 0,
      bulanan: 0,
    };
    for (const c of coupons) {
      if (c.promo_type === 'harian') counts.harian += 1;
      else if (c.promo_type === 'mingguan') counts.mingguan += 1;
      else if (c.promo_type === 'bulanan') counts.bulanan += 1;
    }
    return counts;
  }, [coupons]);

  const filteredPromos = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return coupons.filter((c) => {
      const matchTab = activeFilter === 'all' || c.promo_type === activeFilter;
      const matchSearch =
        !q ||
        c.title.toLowerCase().includes(q) ||
        c.code.toLowerCase().includes(q) ||
        (c.description ?? '').toLowerCase().includes(q);
      return matchTab && matchSearch;
    });
  }, [coupons, activeFilter, searchQuery]);

  const discountCoupons = useMemo(
    () =>
      filteredPromos.filter(
        (c) => Number(c.discount_value) > 0 && Boolean(c.code),
      ),
    [filteredPromos],
  );

  const bannerPromos = useMemo(
    () =>
      filteredPromos.filter(
        (c): c is PromoCoupon & { image_url: string } =>
          typeof c.image_url === 'string' && c.image_url.trim().length > 0,
      ),
    [filteredPromos],
  );

  const hasActiveFilter =
    activeFilter !== 'all' || searchQuery.trim().length > 0;

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-[#F7F8FA] pb-28 text-[#141A21] dark:bg-[#0F1419] dark:text-white lg:pb-20">
        {/* Header Promo — Selaras dengan Permukaan Halaman Reefite Lainnya */}
        <section className="border-b border-black/[0.06] bg-[#F7F8FA] pb-8 pt-24 dark:border-white/[0.08] dark:bg-[#0F1419] sm:pb-10 lg:pt-28">
          <div className="container-page">
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, ease: EASE_OUT }}
              className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end"
            >
              <div className="max-w-2xl space-y-2.5">
                <div className="flex items-center gap-2">
                  <span className="size-1.5 rounded-full bg-[#F5C242]" />
                  <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#B8890D] dark:text-[#F5C242]">
                    Promo &amp; Voucher
                  </span>
                </div>

                <h1 className="font-display text-3xl font-bold tracking-tight text-[#141A21] dark:text-white sm:text-4xl lg:text-[42px] lg:leading-[1.12]">
                  Penawaran Hemat {site.namaWarung}
                </h1>
                <p className="max-w-xl text-sm leading-relaxed text-slate-600 dark:text-slate-400 sm:text-[15px]">
                  Klaim kode voucher aktif dan lihat poster promo harian,
                  mingguan, hingga bulanan dengan lebih ringkas.
                </p>
              </div>

              {/* Pencarian */}
              <div className="relative w-full lg:max-w-xs">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari promo atau kode…"
                  aria-label="Cari promo atau kode voucher"
                  className="w-full rounded-full border border-black/[0.08] bg-white py-2.5 pl-10 pr-9 text-sm text-[#141A21] outline-none transition placeholder:text-slate-400 focus:border-[#B8890D]/50 dark:border-white/[0.08] dark:bg-[#141B22] dark:text-white dark:placeholder:text-slate-500 dark:focus:border-[#F5C242]/60"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Bersihkan pencarian"
                    className="absolute right-2.5 top-1/2 flex size-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-slate-400 transition hover:bg-black/[0.05] hover:text-[#141A21] dark:hover:bg-white/[0.08] dark:hover:text-white"
                  >
                    <X className="size-3.5" />
                  </button>
                )}
              </div>
            </motion.div>

            {/* Filter Periode dengan Indikator Pill Aktif */}
            <div className="-mx-4 mt-7 flex gap-1.5 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
              {FILTER_TABS.map((tab) => {
                const active = activeFilter === tab.key;
                const count = tabCounts[tab.key];

                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setActiveFilter(tab.key)}
                    className={`relative shrink-0 cursor-pointer rounded-full px-4 py-2 text-xs font-semibold transition-colors sm:text-sm ${
                      active
                        ? 'text-[#141A21]'
                        : 'border border-black/[0.07] bg-white text-slate-600 hover:border-black/[0.14] hover:text-[#141A21] dark:border-white/[0.08] dark:bg-[#141B22] dark:text-slate-400 dark:hover:border-white/[0.16] dark:hover:text-white'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="promo-filter-pill"
                        transition={{
                          type: 'spring',
                          stiffness: 420,
                          damping: 34,
                        }}
                        className="absolute inset-0 rounded-full bg-[#F5C242]"
                      />
                    )}
                    <span className="relative z-10 inline-flex items-center gap-1.5">
                      <span>{tab.label}</span>
                      <span
                        className={`font-mono text-[11px] tabular-nums ${
                          active
                            ? 'text-[#141A21]/70'
                            : 'text-slate-400 dark:text-slate-500'
                        }`}
                      >
                        {count}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Konten Utama */}
        <div className="container-page space-y-12 pt-10">
          {loading ? (
            <div className="space-y-12">
              <div className="grid gap-3.5 md:grid-cols-2">
                {[1, 2].map((n) => (
                  <div
                    key={n}
                    className="h-[108px] animate-pulse rounded-2xl border border-black/[0.06] bg-white dark:border-white/[0.08] dark:bg-[#141B22]"
                  />
                ))}
              </div>
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {[1, 2, 3].map((n) => (
                  <div
                    key={n}
                    className="overflow-hidden rounded-2xl border border-black/[0.06] bg-white dark:border-white/[0.08] dark:bg-[#141B22]"
                  >
                    <div className="aspect-4/3 animate-pulse bg-[#ECEFF3] dark:bg-[#171F28]" />
                    <div className="space-y-2.5 p-5">
                      <div className="h-3.5 w-24 animate-pulse rounded bg-[#ECEFF3] dark:bg-[#171F28]" />
                      <div className="h-5 w-3/4 animate-pulse rounded bg-[#ECEFF3] dark:bg-[#171F28]" />
                      <div className="h-3.5 w-full animate-pulse rounded bg-[#ECEFF3] dark:bg-[#171F28]" />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : filteredPromos.length === 0 ? (
            <div className="mx-auto max-w-md rounded-3xl border border-black/[0.06] bg-white px-6 py-14 text-center dark:border-white/[0.08] dark:bg-[#141B22]">
              <div className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-[#F7F8FA] text-slate-400 dark:bg-[#171F28] dark:text-slate-500">
                <Tag className="size-5" />
              </div>
              <h2 className="mt-4 font-display text-lg font-bold tracking-tight text-[#141A21] dark:text-white">
                Belum Ada Promo Tersedia
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-500 dark:text-slate-400">
                Tidak ada promo yang cocok dengan filter atau kata kunci saat
                ini.
              </p>
              {hasActiveFilter && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveFilter('all');
                    setSearchQuery('');
                  }}
                  className="mt-5 inline-flex cursor-pointer items-center justify-center rounded-full bg-[#F5C242] px-5 py-2.5 text-xs font-semibold text-[#141A21] transition hover:bg-[#E8B32E]"
                >
                  Tampilkan Semua Promo
                </button>
              )}
            </div>
          ) : (
            <>
              {/* Bagian 1: Ticket-Strip Voucher Ringkas */}
              {discountCoupons.length > 0 && (
                <motion.section
                  initial={{ opacity: 0, y: 14 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.25 }}
                  transition={{ duration: 0.45, ease: EASE_OUT }}
                  aria-labelledby="voucher-heading"
                >
                  <div className="mb-5 flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="size-1.5 rounded-full bg-[#F5C242]" />
                        <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#B8890D] dark:text-[#F5C242]">
                          Kode Kupon
                        </span>
                      </div>
                      <h2
                        id="voucher-heading"
                        className="mt-1 font-display text-xl font-bold tracking-tight text-[#141A21] dark:text-white sm:text-2xl"
                      >
                        Voucher Siap Pakai
                      </h2>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Salin kode lalu tempel saat checkout di Keranjang
                    </p>
                  </div>

                  <div
                    className={`grid gap-3.5 ${
                      discountCoupons.length === 1
                        ? 'max-w-xl'
                        : 'md:grid-cols-2'
                    }`}
                  >
                    {discountCoupons.map((coupon, idx) => {
                      const discount = formatShortDiscount(coupon);
                      const typeInfo = getTypeMeta(coupon.promo_type);
                      const remaining = getRemainingQuota(coupon);
                      const isCopied = copied === coupon.code;
                      const minPurchase = Number(coupon.min_purchase);
                      const maxDiscount = Number(coupon.max_discount ?? 0);

                      const metaParts: string[] = [];
                      if (minPurchase > 0) {
                        metaParts.push(`Min. ${formatRupiah(minPurchase)}`);
                      }
                      if (maxDiscount > 0) {
                        metaParts.push(`Maks. ${formatRupiah(maxDiscount)}`);
                      }
                      if (coupon.expires_at) {
                        metaParts.push(`s/d ${formatDate(coupon.expires_at)}`);
                      }

                      return (
                        <motion.article
                          key={`${activeFilter}-${coupon.id}`}
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{
                            duration: 0.35,
                            ease: EASE_OUT,
                            delay: Math.min(idx * 0.04, 0.2),
                          }}
                          className="group relative flex min-h-[108px] items-stretch overflow-hidden rounded-2xl border border-black/[0.07] bg-white transition-all duration-200 hover:border-black/[0.14] hover:shadow-[0_8px_24px_-12px_rgba(20,26,33,0.16)] dark:border-white/[0.08] dark:bg-[#141B22] dark:hover:border-white/[0.16] dark:hover:shadow-none"
                        >
                          {/* Potongan Kiri (Nilai Diskon) */}
                          <div className="flex w-[96px] shrink-0 flex-col items-center justify-center bg-[#F5C242]/[0.12] px-2.5 py-3 text-center dark:bg-[#F5C242]/[0.10] sm:w-[108px]">
                            <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#8E6A0A] dark:text-[#F5C242]/80">
                              {discount.top}
                            </span>
                            <span className="mt-1 whitespace-nowrap font-mono text-[15px] font-bold leading-none tabular-nums text-[#B8890D] dark:text-[#F5C242] sm:text-[17px]">
                              {discount.value}
                            </span>
                          </div>

                          {/* Garis Sobekan Tiket */}
                          <div className="relative w-px shrink-0 border-l border-dashed border-black/[0.10] dark:border-white/[0.12]">
                            <span className="pointer-events-none absolute -left-[7px] -top-2 size-3.5 rounded-full border border-black/[0.07] bg-[#F7F8FA] dark:border-white/[0.08] dark:bg-[#0F1419]" />
                            <span className="pointer-events-none absolute -bottom-2 -left-[7px] size-3.5 rounded-full border border-black/[0.07] bg-[#F7F8FA] dark:border-white/[0.08] dark:bg-[#0F1419]" />
                          </div>

                          {/* Konten Kanan */}
                          <div className="flex min-w-0 flex-1 flex-col justify-between gap-2.5 px-4 py-3.5">
                            <div className="min-w-0 space-y-1">
                              <div className="flex items-center justify-between gap-2">
                                <h3 className="truncate font-display text-sm font-bold tracking-tight text-[#141A21] dark:text-white sm:text-[15px]">
                                  {coupon.title}
                                </h3>
                                <span
                                  className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${typeInfo.badgeClass}`}
                                >
                                  {typeInfo.label}
                                </span>
                              </div>

                              {(metaParts.length > 0 || remaining !== null) && (
                                <p className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] leading-snug text-slate-500 dark:text-slate-400">
                                  {metaParts.map((part, partIdx) => (
                                    <span
                                      key={part}
                                      className="inline-flex items-center gap-1.5 font-mono tabular-nums"
                                    >
                                      {partIdx > 0 && (
                                        <span aria-hidden="true">·</span>
                                      )}
                                      {part}
                                    </span>
                                  ))}
                                  {remaining !== null && (
                                    <span
                                      className={`inline-flex items-center gap-1.5 font-mono font-medium tabular-nums ${
                                        remaining === 0
                                          ? 'text-rose-600 dark:text-rose-400'
                                          : 'text-[#B8890D] dark:text-[#F5C242]'
                                      }`}
                                    >
                                      {metaParts.length > 0 && (
                                        <span
                                          aria-hidden="true"
                                          className="text-slate-400 dark:text-slate-500"
                                        >
                                          ·
                                        </span>
                                      )}
                                      {remaining === 0
                                        ? 'Kuota habis'
                                        : `Sisa ${remaining}`}
                                    </span>
                                  )}
                                </p>
                              )}
                            </div>

                            {/* Aksi Ringkas */}
                            <div className="flex items-center justify-between gap-2 pt-0.5">
                              <button
                                type="button"
                                onClick={() => copyCode(coupon.code)}
                                aria-label={`Salin kode ${coupon.code}`}
                                className={`inline-flex min-w-0 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1.5 font-mono text-xs font-semibold transition ${
                                  isCopied
                                    ? 'border-[#B8890D]/40 bg-[#F5C242]/15 text-[#8E6A0A] dark:border-[#F5C242]/50 dark:bg-[#F5C242]/15 dark:text-[#F5C242]'
                                    : 'border-black/[0.08] bg-[#F7F8FA] text-[#141A21] hover:border-[#B8890D]/40 hover:bg-[#F5C242]/10 dark:border-white/[0.08] dark:bg-[#171F28] dark:text-white dark:hover:border-[#F5C242]/45 dark:hover:bg-[#F5C242]/10'
                                }`}
                              >
                                <span className="truncate">{coupon.code}</span>
                                {isCopied ? (
                                  <Check className="size-3.5 shrink-0" />
                                ) : (
                                  <Copy className="size-3.5 shrink-0 text-slate-400 dark:text-slate-500" />
                                )}
                              </button>

                              <Link
                                href="/cart"
                                className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-[#B8890D] transition hover:text-[#141A21] dark:text-[#F5C242] dark:hover:text-white"
                              >
                                Pakai
                                <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
                              </Link>
                            </div>
                          </div>
                        </motion.article>
                      );
                    })}
                  </div>
                </motion.section>
              )}

              {/* Bagian 2: Katalog Poster Promo (Utuh Tanpa Crop/Zoom) */}
              {bannerPromos.length > 0 && (
                <motion.section
                  initial={{ opacity: 0, y: 14 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.15 }}
                  transition={{ duration: 0.45, ease: EASE_OUT }}
                  aria-labelledby="poster-heading"
                >
                  <div className="mb-5 flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="size-1.5 rounded-full bg-[#F5C242]" />
                        <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#B8890D] dark:text-[#F5C242]">
                          Katalog Visual
                        </span>
                      </div>
                      <h2
                        id="poster-heading"
                        className="mt-1 font-display text-xl font-bold tracking-tight text-[#141A21] dark:text-white sm:text-2xl"
                      >
                        Poster &amp; Penawaran Pilihan
                      </h2>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Klik poster untuk melihat ukuran penuh
                    </p>
                  </div>

                  <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                    {bannerPromos.map((promo, idx) => {
                      const typeInfo = getTypeMeta(promo.promo_type);
                      const hasDiscount =
                        Number(promo.discount_value) > 0 &&
                        Boolean(promo.code);
                      const isCopied = copied === promo.code;
                      const minPurchase = Number(promo.min_purchase);
                      const maxDiscount = Number(promo.max_discount ?? 0);

                      return (
                        <motion.article
                          key={`${activeFilter}-${promo.id}`}
                          initial={{ opacity: 0, y: 12 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{
                            duration: 0.35,
                            ease: EASE_OUT,
                            delay: Math.min(idx * 0.04, 0.24),
                          }}
                          className="group flex flex-col overflow-hidden rounded-2xl border border-black/[0.06] bg-white transition-all duration-200 hover:border-black/[0.14] hover:shadow-[0_12px_28px_-14px_rgba(20,26,33,0.18)] dark:border-white/[0.08] dark:bg-[#141B22] dark:hover:border-white/[0.16] dark:hover:shadow-none"
                        >
                          {/* Bingkai Gambar Poster Studio (Proporsi Utuh, Tanpa Zoom Berlebih) */}
                          <button
                            type="button"
                            onClick={() => setSelectedBanner(promo)}
                            aria-label={`Lihat detail poster ${promo.title}`}
                            className="relative flex aspect-4/3 w-full cursor-pointer items-center justify-center overflow-hidden bg-[#F1F3F6] p-3.5 text-left transition-colors group-hover:bg-[#E9ECF0] dark:bg-[#171F28] dark:group-hover:bg-[#1C2632]"
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={promo.image_url}
                              alt={promo.title}
                              loading="lazy"
                              decoding="async"
                              referrerPolicy="no-referrer"
                              className="max-h-full max-w-full rounded-xl object-contain shadow-[0_4px_14px_-6px_rgba(20,26,33,0.16)] dark:shadow-[0_6px_18px_-8px_rgba(0,0,0,0.45)]"
                            />
                            <span className="pointer-events-none absolute bottom-3 right-3 flex size-8 items-center justify-center rounded-full border border-black/[0.06] bg-white/95 text-[#141A21] opacity-0 shadow-sm transition-opacity duration-200 group-hover:opacity-100 group-focus-visible:opacity-100 dark:border-white/[0.1] dark:bg-[#141B22]/95 dark:text-white">
                              <Maximize2 className="size-3.5" />
                            </span>
                          </button>

                          {/* Info Poster di Luar Gambar */}
                          <div className="flex flex-1 flex-col justify-between gap-4 p-5">
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <span
                                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${typeInfo.badgeClass}`}
                                >
                                  {typeInfo.label}
                                </span>
                                {Number(promo.discount_value) > 0 && (
                                  <span className="font-mono text-[11px] font-semibold tabular-nums text-[#B8890D] dark:text-[#F5C242]">
                                    {promo.discount_type === 'fixed'
                                      ? `Hemat ${formatRupiah(promo.discount_value)}`
                                      : `Diskon ${promo.discount_value}%`}
                                  </span>
                                )}
                                {promo.expires_at && (
                                  <span className="ml-auto inline-flex items-center gap-1 font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                                    <CalendarClock className="size-3" />
                                    {formatDate(promo.expires_at)}
                                  </span>
                                )}
                              </div>

                              <h3 className="mt-2.5 font-display text-base font-bold leading-snug tracking-tight text-[#141A21] transition-colors group-hover:text-[#B8890D] dark:text-white dark:group-hover:text-[#F5C242]">
                                {promo.title}
                              </h3>
                              {promo.description && (
                                <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400 sm:text-sm">
                                  {promo.description}
                                </p>
                              )}
                            </div>

                            <div className="space-y-3 border-t border-black/[0.06] pt-3.5 dark:border-white/[0.08]">
                              {minPurchase > 0 && (
                                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                  Min. belanja{' '}
                                  <strong className="font-mono font-semibold tabular-nums text-[#141A21] dark:text-slate-200">
                                    {formatRupiah(minPurchase)}
                                  </strong>
                                  {maxDiscount > 0 && (
                                    <>
                                      {' '}
                                      · Maks.{' '}
                                      <strong className="font-mono font-semibold tabular-nums text-[#141A21] dark:text-slate-200">
                                        {formatRupiah(maxDiscount)}
                                      </strong>
                                    </>
                                  )}
                                </p>
                              )}

                              {hasDiscount ? (
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => copyCode(promo.code)}
                                    className="flex min-w-0 flex-1 cursor-pointer items-center justify-between gap-2 rounded-full border border-black/[0.08] bg-[#F7F8FA] px-3.5 py-2 font-mono text-xs font-semibold text-[#141A21] transition hover:border-[#B8890D]/40 dark:border-white/[0.08] dark:bg-[#171F28] dark:text-white dark:hover:border-[#F5C242]/50"
                                  >
                                    <span className="truncate">
                                      {promo.code}
                                    </span>
                                    {isCopied ? (
                                      <Check className="size-3.5 shrink-0 text-[#B8890D] dark:text-[#F5C242]" />
                                    ) : (
                                      <Copy className="size-3.5 shrink-0 text-slate-400 dark:text-slate-500" />
                                    )}
                                  </button>
                                  <Link
                                    href="/produk"
                                    className="inline-flex shrink-0 items-center justify-center rounded-full bg-[#F5C242] px-4 py-2 text-xs font-semibold text-[#141A21] transition hover:bg-[#E8B32E]"
                                  >
                                    Belanja
                                  </Link>
                                </div>
                              ) : (
                                <Link
                                  href="/produk"
                                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-[#F5C242] px-4 py-2.5 text-xs font-semibold text-[#141A21] transition hover:bg-[#E8B32E]"
                                >
                                  <ShoppingBag className="size-3.5" />
                                  Lihat Produk Promo
                                </Link>
                              )}
                            </div>
                          </div>
                        </motion.article>
                      );
                    })}
                  </div>
                </motion.section>
              )}
            </>
          )}
        </div>

        {/* Modal Pratinjau Poster Penuh */}
        <AnimatePresence>
          {selectedBanner && selectedBanner.image_url && (
            <motion.div
              key="promo-modal-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={() => setSelectedBanner(null)}
              className="fixed inset-0 z-50 flex cursor-pointer items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
            >
              <motion.div
                key={`promo-modal-${selectedBanner.id}`}
                role="dialog"
                aria-modal="true"
                aria-labelledby="promo-modal-title"
                initial={{ opacity: 0, scale: 0.96, y: 12 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.97, y: 8 }}
                transition={{ duration: 0.25, ease: EASE_OUT }}
                onClick={(e) => e.stopPropagation()}
                className="relative flex max-h-[90vh] w-full max-w-2xl cursor-default flex-col overflow-hidden rounded-3xl border border-black/[0.08] bg-white shadow-2xl dark:border-white/[0.1] dark:bg-[#141B22]"
              >
                {/* Header Modal Terpisah (Tombol Tutup Tidak Menimpa Poster) */}
                <div className="flex items-center justify-between gap-3 border-b border-black/[0.06] px-5 py-3.5 dark:border-white/[0.08]">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        getTypeMeta(selectedBanner.promo_type).badgeClass
                      }`}
                    >
                      {getTypeMeta(selectedBanner.promo_type).label}
                    </span>
                    {selectedBanner.expires_at && (
                      <span className="inline-flex items-center gap-1 font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                        <CalendarClock className="size-3.5" />
                        s/d {formatDate(selectedBanner.expires_at)}
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => setSelectedBanner(null)}
                    aria-label="Tutup detail promo"
                    className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full border border-black/[0.08] bg-[#F7F8FA] text-[#141A21] transition hover:bg-black/[0.06] dark:border-white/[0.1] dark:bg-[#1E2732] dark:text-white dark:hover:bg-white/[0.12]"
                  >
                    <X className="size-4" />
                  </button>
                </div>

                {/* Isi Scrollable */}
                <div className="overflow-y-auto">
                  <div className="flex items-center justify-center bg-[#F1F3F6] p-4 dark:bg-[#0F1419] sm:p-6">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={selectedBanner.image_url}
                      alt={selectedBanner.title}
                      referrerPolicy="no-referrer"
                      className="max-h-[54vh] max-w-full rounded-2xl object-contain"
                    />
                  </div>

                  <div className="space-y-4 p-5 sm:p-6">
                    <div>
                      <h3
                        id="promo-modal-title"
                        className="font-display text-lg font-bold tracking-tight text-[#141A21] dark:text-white sm:text-xl"
                      >
                        {selectedBanner.title}
                      </h3>
                      {selectedBanner.description && (
                        <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                          {selectedBanner.description}
                        </p>
                      )}
                      {Number(selectedBanner.min_purchase) > 0 && (
                        <p className="mt-2 font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                          Min. belanja{' '}
                          {formatRupiah(selectedBanner.min_purchase)}
                          {Number(selectedBanner.max_discount ?? 0) > 0
                            ? ` · Maks. potongan ${formatRupiah(selectedBanner.max_discount ?? 0)}`
                            : ''}
                        </p>
                      )}
                    </div>

                    {Number(selectedBanner.discount_value) > 0 &&
                    selectedBanner.code ? (
                      <div className="flex flex-col gap-3 rounded-2xl border border-black/[0.07] bg-[#F7F8FA] p-4 dark:border-white/[0.08] dark:bg-[#171F28] sm:flex-row sm:items-center sm:justify-between">
                        <div className="min-w-0">
                          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                            Kode Voucher
                          </p>
                          <p className="truncate font-mono text-base font-bold text-[#B8890D] dark:text-[#F5C242]">
                            {selectedBanner.code}
                          </p>
                        </div>
                        <div className="flex shrink-0 gap-2">
                          <button
                            type="button"
                            onClick={() => copyCode(selectedBanner.code)}
                            className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-full border border-black/[0.1] bg-white px-4 py-2 text-xs font-semibold text-[#141A21] transition hover:border-[#B8890D]/50 dark:border-white/[0.1] dark:bg-[#141B22] dark:text-white dark:hover:border-[#F5C242]/60"
                          >
                            {copied === selectedBanner.code ? (
                              <Check className="size-3.5 text-[#B8890D] dark:text-[#F5C242]" />
                            ) : (
                              <Copy className="size-3.5" />
                            )}
                            {copied === selectedBanner.code
                              ? 'Tersalin'
                              : 'Salin'}
                          </button>
                          <Link
                            href="/cart"
                            className="inline-flex items-center justify-center rounded-full bg-[#F5C242] px-4 py-2 text-xs font-semibold text-[#141A21] transition hover:bg-[#E8B32E]"
                          >
                            Pakai di Keranjang
                          </Link>
                        </div>
                      </div>
                    ) : (
                      <Link
                        href="/produk"
                        className="inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-[#F5C242] px-5 py-2.5 text-sm font-semibold text-[#141A21] transition hover:bg-[#E8B32E]"
                      >
                        <ShoppingBag className="size-4" />
                        Belanja Produk Sekarang
                      </Link>
                    )}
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