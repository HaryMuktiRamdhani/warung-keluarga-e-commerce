'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  CalendarClock,
  Check,
  Copy,
  Flame,
  Maximize2,
  Percent,
  Search,
  ShoppingBag,
  Sparkles,
  Tag,
  Ticket,
  X,
} from 'lucide-react';
import { useToast } from '@/components/providers/ToastProvider';
import { apiFetch } from '@/lib/api';
import { formatDate, formatRupiah } from '@/lib/format';
import { site } from '@/lib/site';
import type { PromoCoupon } from '@/lib/types';

type PromoFilter = 'all' | 'harian' | 'mingguan' | 'bulanan';

const FILTER_TABS: { key: PromoFilter; label: string }[] = [
  { key: 'all', label: 'Semua Promo' },
  { key: 'harian', label: 'Promo Hari Ini' },
  { key: 'mingguan', label: 'Promo Mingguan' },
  { key: 'bulanan', label: 'Promo Bulanan' },
];

const TYPE_BADGE: Record<string, { label: string; badgeClass: string }> = {
  harian: {
    label: 'Hari Ini',
    badgeClass: 'bg-amber-400 text-warung-green-dark',
  },
  mingguan: {
    label: 'Mingguan',
    badgeClass: 'bg-emerald-400 text-warung-green-dark',
  },
  bulanan: {
    label: 'Bulanan',
    badgeClass: 'bg-sky-300 text-warung-green-dark',
  },
};

export default function PromoPage() {
  const toast = useToast();
  const [coupons, setCoupons] = useState<PromoCoupon[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeFilter, setActiveFilter] = useState<PromoFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [copied, setCopied] = useState<string | null>(null);
  const [selectedBanner, setSelectedBanner] = useState<PromoCoupon | null>(null);

  useEffect(() => {
    apiFetch<PromoCoupon[]>('/api/promos')
      .then((data) => setCoupons(data ?? []))
      .catch(() => setCoupons([]))
      .finally(() => setLoading(false));
  }, []);

  // Tutup modal poster dengan tombol Escape
  useEffect(() => {
    if (!selectedBanner) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedBanner(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedBanner]);

  function copyCode(code: string) {
    navigator.clipboard.writeText(code);
    setCopied(code);
    toast.success(`Kode kupon ${code} berhasil disalin!`);
    setTimeout(() => setCopied(null), 2500);
  }

  // Filter berdasarkan tab periode + kata kunci pencarian
  const filteredByTabAndSearch = useMemo(() => {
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

  // Semua gambar/banner promo disatukan sejajar dalam satu grid
  const bannerPromos = useMemo(
    () => filteredByTabAndSearch.filter((c) => Boolean(c.image_url)),
    [filteredByTabAndSearch],
  );

  // Semua kode voucher diskon aktif
  const discountCoupons = useMemo(
    () => filteredByTabAndSearch.filter((c) => Number(c.discount_value) > 0),
    [filteredByTabAndSearch],
  );

  return (
    <div className="min-h-screen pb-20">
      {/* Hero Header Promo */}
      <section className="relative overflow-hidden border-b border-line bg-linear-to-b from-warung-green-dark via-warung-green-dark to-warung-paper pb-14 pt-24 text-white dark:to-transparent sm:pb-18 lg:pt-28">
        <div className="container-page">
          <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
            <div className="max-w-2xl space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-2 rounded-full bg-white/12 px-3.5 py-1 text-xs font-semibold uppercase tracking-wider text-warung-yellow backdrop-blur-xs">
                  <Flame className="size-3.5" /> Penawaran Spesial & Hemat
                </span>
                {!loading && coupons.length > 0 && (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 px-3 py-1 text-xs font-semibold text-emerald-300">
                    <Sparkles className="size-3.5" /> {coupons.length} Promo Aktif
                  </span>
                )}
              </div>

              <h1 className="font-display text-3xl font-bold tracking-tight sm:text-5xl">
                Promo & Voucher {site.namaWarung}
              </h1>
              <p className="text-sm leading-relaxed text-white/80 sm:text-base">
                Belanja kebutuhan harian makin hemat! Klaim kode voucher diskon dan cek katalog promo harian, mingguan,
                serta bulanan dalam satu tampilan praktis.
              </p>
            </div>

            {/* Kotak Pencarian Cepat */}
            <div className="relative w-full lg:max-w-xs">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-warung-gray" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari judul promo atau kode…"
                className="w-full rounded-2xl border border-white/15 bg-surface py-3 pl-10 pr-4 text-sm text-warung-ink shadow-soft outline-none focus:border-warung-yellow"
              />
            </div>
          </div>

          {/* Filter Periode Terpadu (Menyatukan Harian, Mingguan, Bulanan) */}
          <div className="-mx-4 mt-8 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
            {FILTER_TABS.map((tab) => {
              const active = activeFilter === tab.key;
              const count =
                tab.key === 'all'
                  ? coupons.length
                  : coupons.filter((c) => c.promo_type === tab.key).length;

              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setActiveFilter(tab.key)}
                  className={`shrink-0 cursor-pointer rounded-full px-4 py-2 text-xs font-semibold transition sm:text-sm ${
                    active
                      ? 'bg-warung-yellow text-warung-green-dark shadow-md'
                      : 'bg-white/10 text-white/85 hover:bg-white/20 hover:text-white'
                  }`}
                >
                  {tab.label} <span className="opacity-75">({count})</span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      <div className="container-page space-y-14 pt-10">
        {loading ? (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <div key={n} className="card h-80 animate-pulse bg-warung-paper-dim" />
            ))}
          </div>
        ) : filteredByTabAndSearch.length === 0 ? (
          <div className="card mx-auto max-w-lg px-6 py-16 text-center">
            <Tag className="mx-auto size-10 text-warung-gray/50" />
            <h2 className="mt-3 font-display text-lg font-bold text-warung-ink">Belum Ada Promo Tersedia</h2>
            <p className="mt-1 text-sm text-warung-gray">
              Tidak ditemukan promo untuk filter atau pencarian saat ini. Coba pilih tab{' '}
              <strong>Semua Promo</strong> atau cek kembali nanti.
            </p>
            {activeFilter !== 'all' && (
              <button
                type="button"
                onClick={() => {
                  setActiveFilter('all');
                  setSearchQuery('');
                }}
                className="btn-primary mt-5 cursor-pointer"
              >
                Tampilkan Semua Promo
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Bagian 1: Katalog Banner Promo Sejajar (Semua Kategori Disatukan dengan Filter) */}
            {bannerPromos.length > 0 && (
              <section>
                <div className="mb-6 flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-brand">Katalog Visual</p>
                    <h2 className="font-display text-xl font-bold text-warung-ink sm:text-2xl">
                      Poster & Penawaran Pilihan
                    </h2>
                  </div>
                  <p className="text-xs text-warung-gray">
                    Klik gambar poster untuk melihat detail penuh & kode promo
                  </p>
                </div>

                <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                  {bannerPromos.map((promo) => {
                    const typeInfo = TYPE_BADGE[promo.promo_type] ?? {
                      label: promo.promo_type,
                      badgeClass: 'bg-warung-yellow text-warung-green-dark',
                    };
                    const hasDiscount = Number(promo.discount_value) > 0;

                    return (
                      <article
                        key={promo.id}
                        className="card group flex flex-col overflow-hidden transition hover:-translate-y-1 hover:border-warung-green/50 hover:shadow-soft-lg"
                      >
                        {/* Area Gambar Banner Presisi */}
                        <div
                          onClick={() => setSelectedBanner(promo)}
                          className="relative aspect-16/10 w-full cursor-pointer overflow-hidden bg-warung-paper-dim"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={promo.image_url!}
                            alt={promo.title}
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            className="size-full object-cover transition duration-500 group-hover:scale-105"
                          />
                          <div className="absolute inset-0 bg-linear-to-t from-black/65 via-transparent to-black/15" />

                          {/* Badge Kiri Atas */}
                          <div className="absolute left-3.5 top-3.5 flex flex-wrap items-center gap-1.5">
                            <span
                              className={`rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-wide shadow-xs ${typeInfo.badgeClass}`}
                            >
                              {typeInfo.label}
                            </span>
                            {hasDiscount && (
                              <span className="rounded-full bg-black/65 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur-xs">
                                {promo.discount_type === 'fixed'
                                  ? `Hemat ${formatRupiah(promo.discount_value)}`
                                  : `Diskon ${promo.discount_value}%`}
                              </span>
                            )}
                          </div>

                          {/* Ikon Perbesar */}
                          <span className="absolute right-3.5 top-3.5 flex size-8 items-center justify-center rounded-full bg-black/55 text-white opacity-0 backdrop-blur-xs transition group-hover:opacity-100">
                            <Maximize2 className="size-4" />
                          </span>

                          {/* Masa Berlaku di Bawah Gambar */}
                          {promo.expires_at && (
                            <div className="absolute bottom-3 left-3.5 inline-flex items-center gap-1.5 rounded-full bg-black/65 px-3 py-1 text-[11px] font-medium text-white/95 backdrop-blur-xs">
                              <CalendarClock className="size-3.5 text-warung-yellow" />
                              Berlaku s/d {formatDate(promo.expires_at)}
                            </div>
                          )}
                        </div>

                        {/* Konten Kartu Promo */}
                        <div className="flex flex-1 flex-col justify-between p-5">
                          <div>
                            <h3 className="font-display text-lg font-bold leading-snug text-warung-ink group-hover:text-brand">
                              {promo.title}
                            </h3>
                            {promo.description && (
                              <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-warung-gray">
                                {promo.description}
                              </p>
                            )}
                          </div>

                          <div className="mt-4 space-y-3 border-t border-line pt-3.5">
                            {Number(promo.min_purchase) > 0 && (
                              <p className="text-xs text-warung-gray">
                                Min. belanja <strong className="text-warung-ink">{formatRupiah(promo.min_purchase)}</strong>
                                {promo.max_discount ? ` · Maks. ${formatRupiah(promo.max_discount)}` : ''}
                              </p>
                            )}

                            {hasDiscount && promo.code ? (
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => copyCode(promo.code)}
                                  className="btn-outline flex-1 cursor-pointer justify-between py-2! font-mono text-xs font-bold"
                                >
                                  <span>{promo.code}</span>
                                  {copied === promo.code ? (
                                    <Check className="size-3.5 text-emerald-500" />
                                  ) : (
                                    <Copy className="size-3.5" />
                                  )}
                                </button>
                                <Link href="/produk" className="btn-primary py-2! text-xs">
                                  Belanja
                                </Link>
                              </div>
                            ) : (
                              <Link href="/produk" className="btn-primary w-full justify-center py-2.5! text-xs">
                                <ShoppingBag className="size-3.5" /> Lihat Produk Promo
                              </Link>
                            )}
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Bagian 2: Kartu Kode Voucher Siap Klaim */}
            {discountCoupons.length > 0 && (
              <section>
                <div className="mb-6 flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-brand">Klaim Kode Kupon</p>
                    <h2 className="font-display text-xl font-bold text-warung-ink sm:text-2xl">
                      Kode Voucher Belanja Aktif
                    </h2>
                  </div>
                  <p className="text-xs text-warung-gray">Salin kode lalu tempel di halaman Keranjang saat checkout</p>
                </div>

                <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                  {discountCoupons.map((c) => {
                    const remaining =
                      c.usage_limit !== null ? Math.max(0, Number(c.usage_limit) - Number(c.used_count)) : null;

                    return (
                      <div
                        key={c.id}
                        className="card relative flex flex-col justify-between gap-4 overflow-hidden border-2 border-dashed border-warung-green/35 p-5 transition hover:border-warung-green"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 rounded-full bg-warung-yellow px-3 py-1 text-xs font-bold text-warung-green-dark">
                              <Ticket className="size-3.5" /> VOUCHER DISKON
                            </span>
                            <span className="inline-flex items-center gap-1 rounded-full bg-warung-green/10 px-2.5 py-1 text-xs font-bold text-brand">
                              <Percent className="size-3" />
                              {c.discount_type === 'fixed'
                                ? `Hemat ${formatRupiah(c.discount_value)}`
                                : `Diskon ${c.discount_value}%`}
                            </span>
                          </div>

                          <h3 className="mt-3.5 font-display text-lg font-bold text-warung-ink">{c.title}</h3>
                          {c.description && <p className="mt-1 text-sm text-warung-gray">{c.description}</p>}

                          <div className="mt-3 space-y-1 rounded-xl bg-warung-paper-dim/50 p-3 text-xs text-warung-gray">
                            <p>
                              Min. belanja:{' '}
                              <strong className="text-warung-ink">{formatRupiah(c.min_purchase)}</strong>
                              {c.max_discount ? ` · Maks. potongan ${formatRupiah(c.max_discount)}` : ''}
                            </p>
                            {c.expires_at && (
                              <p>
                                Berlaku sampai: <strong className="text-warung-ink">{formatDate(c.expires_at)}</strong>
                              </p>
                            )}
                            {remaining !== null && (
                              <p className="font-semibold text-amber-600">Sisa kuota: {remaining} kali pakai</p>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 border-t border-line pt-3">
                          <button
                            type="button"
                            onClick={() => copyCode(c.code)}
                            className="btn-outline flex-1 cursor-pointer justify-between py-2.5! font-mono text-sm font-bold"
                          >
                            <span>{c.code}</span>
                            {copied === c.code ? (
                              <Check className="size-4 text-emerald-500" />
                            ) : (
                              <Copy className="size-4" />
                            )}
                          </button>
                          <Link href="/cart" className="btn-primary py-2.5! text-xs">
                            <ShoppingBag className="size-3.5" /> Pakai
                          </Link>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Bagian 3: Panduan Singkat Cara Menggunakan Voucher */}
            <section className="card border-warung-green/25 bg-warung-green/5 p-6 sm:p-8">
              <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
                <div className="space-y-1.5">
                  <span className="text-xs font-semibold uppercase tracking-wider text-brand">Tips Belanja Hemat</span>
                  <h2 className="font-display text-lg font-bold text-warung-ink sm:text-xl">
                    Cara Menggunakan Kode Voucher saat Checkout
                  </h2>
                  <p className="text-sm text-warung-gray">
                    1. Klik tombol <strong>Salin Kode</strong> pada voucher pilihan Anda → 2. Masukkan barang ke{' '}
                    <strong>Keranjang</strong> sesuai minimal belanja → 3. Tempel kode di kolom{' '}
                    <strong>Kode Promo / Kupon</strong> lalu klik Terapkan.
                  </p>
                </div>

                <Link href="/produk" className="btn-primary shrink-0 justify-center py-3!">
                  <ShoppingBag className="size-4" /> Mulai Belanja Sekarang
                </Link>
              </div>
            </section>
          </>
        )}
      </div>

      {/* Modal Detail Poster Promo Ukuran Penuh */}
      {selectedBanner && selectedBanner.image_url && (
        <div
          onClick={() => setSelectedBanner(null)}
          className="fixed inset-0 z-50 flex cursor-pointer items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="card relative max-h-[90vh] w-full max-w-2xl cursor-default overflow-y-auto shadow-2xl"
          >
            <button
              type="button"
              onClick={() => setSelectedBanner(null)}
              aria-label="Tutup detail promo"
              className="absolute right-3.5 top-3.5 z-10 flex size-9 cursor-pointer items-center justify-center rounded-full bg-black/65 text-white transition hover:bg-black/85"
            >
              <X className="size-5" />
            </button>

            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={selectedBanner.image_url}
              alt={selectedBanner.title}
              referrerPolicy="no-referrer"
              className="max-h-[55vh] w-full bg-warung-paper-dim object-contain"
            />

            <div className="space-y-4 p-6">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-warung-yellow px-3 py-1 text-xs font-bold uppercase text-warung-green-dark">
                  {TYPE_BADGE[selectedBanner.promo_type]?.label ?? selectedBanner.promo_type}
                </span>
                {selectedBanner.expires_at && (
                  <span className="text-xs text-warung-gray">
                    Berlaku s/d <strong>{formatDate(selectedBanner.expires_at)}</strong>
                  </span>
                )}
              </div>

              <div>
                <h3 className="font-display text-xl font-bold text-warung-ink">{selectedBanner.title}</h3>
                {selectedBanner.description && (
                  <p className="mt-1.5 text-sm leading-relaxed text-warung-gray">{selectedBanner.description}</p>
                )}
              </div>

              {Number(selectedBanner.discount_value) > 0 && selectedBanner.code ? (
                <div className="flex flex-col gap-2.5 rounded-2xl border border-dashed border-warung-green/40 bg-warung-green/5 p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="text-xs text-warung-gray">Kode Kupon Promo</p>
                    <p className="font-mono text-lg font-extrabold text-brand">{selectedBanner.code}</p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => copyCode(selectedBanner.code)}
                      className="btn-outline cursor-pointer py-2.5! text-xs font-bold"
                    >
                      {copied === selectedBanner.code ? <Check className="size-4 text-emerald-500" /> : <Copy className="size-4" />}
                      {copied === selectedBanner.code ? 'Tersalin!' : 'Salin Kode'}
                    </button>
                    <Link href="/cart" className="btn-primary py-2.5! text-xs">
                      Pakai di Keranjang
                    </Link>
                  </div>
                </div>
              ) : (
                <Link href="/produk" className="btn-primary w-full justify-center py-3!">
                  <ShoppingBag className="size-4" /> Belanja Produk Sekarang
                </Link>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}