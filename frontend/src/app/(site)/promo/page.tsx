'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { ArrowUpRight, ChevronRight, Search, Tag, X } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { formatDate, formatRupiah } from '@/lib/format';
import { site } from '@/lib/site';
import type { PromoCoupon } from '@/lib/types';

type PromoFilter = 'all' | 'harian' | 'mingguan' | 'bulanan';
type PromoProduct = PromoCoupon & { image_url: string };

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
      'bg-black/[0.05] text-slate-700 dark:bg-white/[0.08] dark:text-slate-300',
  },
  bulanan: {
    label: 'Bulanan',
    badgeClass:
      'bg-black/[0.05] text-slate-700 dark:bg-white/[0.08] dark:text-slate-300',
  },
};

function getTypeMeta(promoType: string) {
  return (
    TYPE_META[promoType] ?? {
      label: promoType,
      badgeClass:
        'bg-black/[0.05] text-slate-700 dark:bg-white/[0.08] dark:text-slate-300',
    }
  );
}

function formatDiscountText(promo: PromoCoupon): string | null {
  const amount = Number(promo.discount_value);
  if (!Number.isFinite(amount) || amount <= 0) return null;

  if (promo.discount_type === 'fixed') {
    return `Hemat ${formatRupiah(amount)}`;
  }

  const formatted = Number.isInteger(amount)
    ? String(amount)
    : amount.toFixed(1).replace('.', ',');
  return `Diskon ${formatted}%`;
}

function getRemainingQuota(promo: PromoCoupon): number | null {
  if (promo.usage_limit === null || promo.usage_limit === undefined) {
    return null;
  }
  const limit = Number(promo.usage_limit);
  const used = Number(promo.used_count ?? 0);
  if (!Number.isFinite(limit)) return null;
  return Math.max(0, limit - (Number.isFinite(used) ? used : 0));
}

function toPromoProducts(data: PromoCoupon[] | null | undefined): PromoProduct[] {
  if (!Array.isArray(data)) return [];
  return data.filter(
    (item): item is PromoProduct =>
      typeof item.image_url === 'string' && item.image_url.trim().length > 0,
  );
}

export default function PromoPage() {
  const [promos, setPromos] = useState<PromoProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeFilter, setActiveFilter] = useState<PromoFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPromo, setSelectedPromo] = useState<PromoProduct | null>(null);

  useEffect(() => {
    let cancelled = false;
    apiFetch<PromoCoupon[]>('/api/promos')
      .then((data) => {
        if (!cancelled) setPromos(toPromoProducts(data));
      })
      .catch(() => {
        if (!cancelled) setPromos([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!selectedPromo) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedPromo(null);
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [selectedPromo]);

  const tabCounts = useMemo<Record<PromoFilter, number>>(() => {
    const counts: Record<PromoFilter, number> = {
      all: promos.length,
      harian: 0,
      mingguan: 0,
      bulanan: 0,
    };
    for (const item of promos) {
      if (item.promo_type === 'harian') counts.harian += 1;
      else if (item.promo_type === 'mingguan') counts.mingguan += 1;
      else if (item.promo_type === 'bulanan') counts.bulanan += 1;
    }
    return counts;
  }, [promos]);

  const filteredPromos = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return promos.filter((item) => {
      const matchTab = activeFilter === 'all' || item.promo_type === activeFilter;
      const matchSearch =
        !q ||
        item.title.toLowerCase().includes(q) ||
        (item.description ?? '').toLowerCase().includes(q);
      return matchTab && matchSearch;
    });
  }, [promos, activeFilter, searchQuery]);

  const hasActiveFilter =
    activeFilter !== 'all' || searchQuery.trim().length > 0;

  const selectedDiscount = selectedPromo
    ? formatDiscountText(selectedPromo)
    : null;
  const selectedRemaining = selectedPromo
    ? getRemainingQuota(selectedPromo)
    : null;
  const selectedMinPurchase = selectedPromo
    ? Number(selectedPromo.min_purchase)
    : 0;
  const selectedMaxDiscount = selectedPromo
    ? Number(selectedPromo.max_discount ?? 0)
    : 0;
  const hasSelectedSpecs = Boolean(
    selectedPromo &&
      ((Number.isFinite(selectedMinPurchase) && selectedMinPurchase > 0) ||
        (Number.isFinite(selectedMaxDiscount) && selectedMaxDiscount > 0) ||
        selectedPromo.expires_at ||
        selectedRemaining !== null),
  );

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-[#F7F8FA] pb-28 text-[#141A21] dark:bg-[#0F1419] dark:text-white lg:pb-20">
        {/* Header & Kontrol Filter */}
        <section className="border-b border-black/[0.06] bg-[#F7F8FA] pb-5 pt-24 dark:border-white/[0.08] dark:bg-[#0F1419] lg:pt-28">
          <div className="container-page">
            <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
              <div className="space-y-1">
                <h1 className="font-display text-2xl font-bold tracking-tight text-[#141A21] dark:text-white sm:text-3xl">
                  Promo Barang
                </h1>
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  Produk yang sedang promo di {site.namaWarung}.
                </p>
              </div>

              <div className="relative w-full sm:w-64 lg:w-72">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari nama barang…"
                  aria-label="Cari promo barang"
                  className="w-full rounded-full border border-black/[0.08] bg-white py-2 pl-10 pr-9 text-sm text-[#141A21] outline-none transition placeholder:text-slate-400 focus:border-[#B8890D]/50 dark:border-white/[0.08] dark:bg-[#141B22] dark:text-white dark:placeholder:text-slate-500 dark:focus:border-[#F5C242]/60"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Hapus pencarian"
                    className="absolute right-2 top-1/2 flex size-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-slate-400 transition hover:bg-black/[0.05] hover:text-[#141A21] dark:hover:bg-white/[0.08] dark:hover:text-white"
                  >
                    <X className="size-3.5" />
                  </button>
                )}
              </div>
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
              <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
                {FILTER_TABS.map((tab) => {
                  const active = activeFilter === tab.key;
                  const count = tabCounts[tab.key];

                  return (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setActiveFilter(tab.key)}
                      className={`relative shrink-0 cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors sm:text-[13px] ${
                        active
                          ? 'text-[#141A21]'
                          : 'border border-black/[0.07] bg-white text-slate-600 hover:border-black/[0.15] hover:text-[#141A21] dark:border-white/[0.08] dark:bg-[#141B22] dark:text-slate-400 dark:hover:border-white/[0.16] dark:hover:text-white'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="promo-filter-active"
                          transition={{
                            type: 'spring',
                            stiffness: 440,
                            damping: 36,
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

              {!loading && filteredPromos.length > 0 && (
                <p className="hidden text-xs text-slate-500 dark:text-slate-400 sm:block">
                  <span className="font-mono font-semibold tabular-nums text-[#141A21] dark:text-slate-200">
                    {filteredPromos.length}
                  </span>{' '}
                  produk promo
                </p>
              )}
            </div>
          </div>
        </section>

        {/* Grid Katalog Promo Barang */}
        <div className="container-page pt-7 sm:pt-8">
          {loading ? (
            <div className="grid grid-cols-2 gap-3.5 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">
              {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                <div
                  key={n}
                  className="overflow-hidden rounded-2xl border border-black/[0.06] bg-white dark:border-white/[0.08] dark:bg-[#141B22]"
                >
                  <div className="aspect-square animate-pulse bg-[#ECEFF3] dark:bg-[#171F28]" />
                  <div className="space-y-2 p-3.5 sm:p-4">
                    <div className="h-3 w-16 animate-pulse rounded bg-[#ECEFF3] dark:bg-[#171F28]" />
                    <div className="h-4 w-4/5 animate-pulse rounded bg-[#ECEFF3] dark:bg-[#171F28]" />
                    <div className="h-3 w-2/3 animate-pulse rounded bg-[#ECEFF3] dark:bg-[#171F28]" />
                  </div>
                </div>
              ))}
            </div>
          ) : filteredPromos.length === 0 ? (
            <div className="mx-auto max-w-sm rounded-3xl border border-black/[0.06] bg-white px-6 py-12 text-center dark:border-white/[0.08] dark:bg-[#141B22]">
              <div className="mx-auto flex size-11 items-center justify-center rounded-2xl bg-[#F7F8FA] text-slate-400 dark:bg-[#171F28] dark:text-slate-500">
                <Tag className="size-5" />
              </div>
              <h2 className="mt-4 font-display text-base font-bold tracking-tight text-[#141A21] dark:text-white">
                {hasActiveFilter
                  ? 'Promo tidak ditemukan'
                  : 'Belum ada promo barang'}
              </h2>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                {hasActiveFilter
                  ? 'Coba ubah filter periode atau kata kunci pencarian.'
                  : 'Cek kembali nanti atau lihat produk reguler di katalog.'}
              </p>
              {hasActiveFilter ? (
                <button
                  type="button"
                  onClick={() => {
                    setActiveFilter('all');
                    setSearchQuery('');
                  }}
                  className="mt-5 inline-flex cursor-pointer items-center justify-center rounded-full bg-[#F5C242] px-5 py-2 text-xs font-semibold text-[#141A21] transition hover:bg-[#E8B32E]"
                >
                  Reset Filter
                </button>
              ) : (
                <Link
                  href="/produk"
                  className="mt-5 inline-flex items-center justify-center rounded-full bg-[#F5C242] px-5 py-2 text-xs font-semibold text-[#141A21] transition hover:bg-[#E8B32E]"
                >
                  Lihat Katalog
                </Link>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3.5 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">
              {filteredPromos.map((promo) => {
                const typeInfo = getTypeMeta(promo.promo_type);
                const discountText = formatDiscountText(promo);
                const minPurchase = Number(promo.min_purchase);
                const hasMinPurchase =
                  Number.isFinite(minPurchase) && minPurchase > 0;

                return (
                  <button
                    key={promo.id}
                    type="button"
                    onClick={() => setSelectedPromo(promo)}
                    className="group flex h-full cursor-pointer flex-col overflow-hidden rounded-2xl border border-black/[0.07] bg-white text-left transition-colors duration-200 hover:border-black/[0.16] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C242] dark:border-white/[0.08] dark:bg-[#141B22] dark:hover:border-white/[0.18]"
                  >
                    {/* Media Stage Putih Menyatu (Tanpa Crop, Tanpa Kotak Bersarang) */}
                    <div className="flex aspect-square w-full items-center justify-center overflow-hidden border-b border-black/[0.05] bg-white p-4 dark:border-white/[0.06] sm:p-5">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={promo.image_url.trim()}
                        alt={promo.title}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-contain transition-transform duration-300 ease-out group-hover:scale-[1.03]"
                      />
                    </div>

                    {/* Body Kartu Ringkas */}
                    <div className="flex flex-1 flex-col p-3.5 sm:p-4">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${typeInfo.badgeClass}`}
                        >
                          {typeInfo.label}
                        </span>
                        {discountText && (
                          <span className="font-mono text-[11px] font-bold tabular-nums text-[#B8890D] dark:text-[#F5C242]">
                            {discountText}
                          </span>
                        )}
                      </div>

                      <h2 className="mt-2 line-clamp-2 font-display text-[13px] font-semibold leading-snug tracking-tight text-[#141A21] dark:text-white sm:text-sm">
                        {promo.title}
                      </h2>

                      {promo.description && (
                        <p className="mt-1 line-clamp-1 text-xs text-slate-500 first-letter:uppercase dark:text-slate-400">
                          {promo.description}
                        </p>
                      )}

                      <div className="mt-auto pt-3">
                        <div className="flex items-center justify-between gap-2 border-t border-black/[0.05] pt-2.5 dark:border-white/[0.06]">
                          <span className="truncate font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                            {hasMinPurchase
                              ? `Min. ${formatRupiah(minPurchase)}`
                              : promo.expires_at
                                ? `s/d ${formatDate(promo.expires_at)}`
                                : 'Lihat detail'}
                          </span>
                          <ChevronRight className="size-3.5 shrink-0 text-slate-400 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-[#141A21] dark:text-slate-500 dark:group-hover:text-white" />
                        </div>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Modal Detail Promo Barang — Kompak Horizontal Split */}
        <AnimatePresence>
          {selectedPromo && (
            <motion.div
              key="promo-detail-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              onClick={() => setSelectedPromo(null)}
              className="fixed inset-0 z-50 flex cursor-pointer items-center justify-center bg-black/70 p-4 backdrop-blur-[2px]"
            >
              <motion.div
                key={`promo-detail-${selectedPromo.id}`}
                role="dialog"
                aria-modal="true"
                aria-labelledby="promo-detail-title"
                initial={{ opacity: 0, scale: 0.96, y: 8 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.97, y: 6 }}
                transition={{ duration: 0.2, ease: EASE_OUT }}
                onClick={(e) => e.stopPropagation()}
                className="relative flex max-h-[calc(100vh-2rem)] w-full max-w-[360px] cursor-default flex-col overflow-y-auto rounded-3xl border border-black/[0.08] bg-white shadow-[0_24px_60px_-16px_rgba(0,0,0,0.35)] dark:border-white/[0.1] dark:bg-[#141B22] sm:max-w-[640px] sm:flex-row sm:overflow-hidden"
              >
                {/* Kiri: Stage Gambar Produk */}
                <div className="relative flex h-[220px] w-full shrink-0 items-center justify-center border-b border-black/[0.06] bg-white p-5 dark:border-white/[0.08] sm:h-auto sm:min-h-[288px] sm:w-[272px] sm:border-b-0 sm:border-r sm:p-6">
                  <button
                    type="button"
                    onClick={() => setSelectedPromo(null)}
                    aria-label="Tutup detail promo"
                    className="absolute right-3 top-3 flex size-8 cursor-pointer items-center justify-center rounded-full bg-black/[0.06] text-[#141A21] transition hover:bg-black/[0.12] sm:hidden"
                  >
                    <X className="size-4" />
                  </button>

                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={selectedPromo.image_url.trim()}
                    alt={selectedPromo.title}
                    referrerPolicy="no-referrer"
                    className="h-full max-h-[220px] w-full object-contain sm:max-h-[260px]"
                  />
                </div>

                {/* Kanan: Detail Produk Ringkas */}
                <div className="relative flex min-w-0 flex-1 flex-col justify-between p-5 sm:p-6">
                  <button
                    type="button"
                    onClick={() => setSelectedPromo(null)}
                    aria-label="Tutup detail promo"
                    className="absolute right-4 top-4 hidden size-8 cursor-pointer items-center justify-center rounded-full text-slate-400 transition hover:bg-black/[0.05] hover:text-[#141A21] dark:hover:bg-white/[0.08] dark:hover:text-white sm:flex"
                  >
                    <X className="size-4" />
                  </button>

                  <div>
                    <div className="flex flex-wrap items-center gap-2 sm:pr-8">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          getTypeMeta(selectedPromo.promo_type).badgeClass
                        }`}
                      >
                        {getTypeMeta(selectedPromo.promo_type).label}
                      </span>
                    </div>

                    <h2
                      id="promo-detail-title"
                      className="mt-2.5 font-display text-lg font-bold leading-snug tracking-tight text-[#141A21] dark:text-white sm:pr-8 sm:text-xl"
                    >
                      {selectedPromo.title}
                    </h2>

                    {selectedDiscount && (
                      <p className="mt-1.5 font-mono text-[15px] font-bold tabular-nums text-[#B8890D] dark:text-[#F5C242]">
                        {selectedDiscount}
                      </p>
                    )}

                    {selectedPromo.description && (
                      <p className="mt-2 text-sm leading-relaxed text-slate-600 first-letter:uppercase dark:text-slate-400">
                        {selectedPromo.description}
                      </p>
                    )}

                    {hasSelectedSpecs && (
                      <dl className="mt-4 space-y-2 border-t border-black/[0.06] pt-3.5 text-xs dark:border-white/[0.08]">
                        {Number.isFinite(selectedMinPurchase) &&
                          selectedMinPurchase > 0 && (
                            <div className="flex items-center justify-between gap-4">
                              <dt className="text-slate-500 dark:text-slate-400">
                                Min. belanja
                              </dt>
                              <dd className="font-mono font-medium tabular-nums text-[#141A21] dark:text-slate-200">
                                {formatRupiah(selectedMinPurchase)}
                              </dd>
                            </div>
                          )}

                        {Number.isFinite(selectedMaxDiscount) &&
                          selectedMaxDiscount > 0 && (
                            <div className="flex items-center justify-between gap-4">
                              <dt className="text-slate-500 dark:text-slate-400">
                                Maks. potongan
                              </dt>
                              <dd className="font-mono font-medium tabular-nums text-[#141A21] dark:text-slate-200">
                                {formatRupiah(selectedMaxDiscount)}
                              </dd>
                            </div>
                          )}

                        {selectedPromo.expires_at && (
                          <div className="flex items-center justify-between gap-4">
                            <dt className="text-slate-500 dark:text-slate-400">
                              Berlaku s/d
                            </dt>
                            <dd className="text-right font-mono font-medium tabular-nums text-[#141A21] dark:text-slate-200">
                              {formatDate(selectedPromo.expires_at)}
                            </dd>
                          </div>
                        )}

                        {selectedRemaining !== null && (
                          <div className="flex items-center justify-between gap-4">
                            <dt className="text-slate-500 dark:text-slate-400">
                              Sisa kuota
                            </dt>
                            <dd
                              className={`font-mono font-medium tabular-nums ${
                                selectedRemaining === 0
                                  ? 'text-rose-600 dark:text-rose-400'
                                  : 'text-[#141A21] dark:text-slate-200'
                              }`}
                            >
                              {selectedRemaining === 0
                                ? 'Habis'
                                : `${selectedRemaining} kali`}
                            </dd>
                          </div>
                        )}
                      </dl>
                    )}
                  </div>

                  <div className="mt-6">
                    <Link
                      href="/produk"
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-[#F5C242] px-5 py-2.5 text-sm font-semibold text-[#141A21] transition hover:bg-[#E8B32E]"
                    >
                      Lihat di Katalog
                      <ArrowUpRight className="size-4" />
                    </Link>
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