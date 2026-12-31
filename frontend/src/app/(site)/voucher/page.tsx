'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { MotionConfig, motion } from 'framer-motion';
import { ArrowRight, Check, Copy, Tag } from 'lucide-react';
import { useToast } from '@/components/providers/ToastProvider';
import { apiFetch } from '@/lib/api';
import { formatDate, formatRupiah } from '@/lib/format';
import type { PromoCoupon } from '@/lib/types';

type VoucherFilter = 'all' | 'harian' | 'mingguan' | 'bulanan';

interface NormalizedVoucher extends PromoCoupon {
  cleanCode: string;
  discountKind: 'Diskon' | 'Hemat';
  discountDisplay: string;
  minPurchase: number;
  maxDiscount: number;
  remainingQuota: number | null;
  isExpired: boolean;
  isExhausted: boolean;
  isUnavailable: boolean;
}

const FILTER_TABS: readonly { key: VoucherFilter; label: string }[] = [
  { key: 'all', label: 'Semua' },
  { key: 'harian', label: 'Hari Ini' },
  { key: 'mingguan', label: 'Mingguan' },
  { key: 'bulanan', label: 'Bulanan' },
];

const PERIOD_LABELS: Record<string, string> = {
  harian: 'Hari Ini',
  mingguan: 'Mingguan',
  bulanan: 'Bulanan',
};

function parseExpiryTimestamp(raw: string | null | undefined): number | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Tanggal tanpa jam (YYYY-MM-DD) berlaku sampai akhir hari waktu lokal
  const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (dateOnlyMatch) {
    const year = Number(dateOnlyMatch[1]);
    const month = Number(dateOnlyMatch[2]);
    const day = Number(dateOnlyMatch[3]);
    const endOfDay = new Date(year, month - 1, day, 23, 59, 59, 999).getTime();
    return Number.isNaN(endOfDay) ? null : endOfDay;
  }

  const parsed = new Date(trimmed).getTime();
  return Number.isNaN(parsed) ? null : parsed;
}

function formatVoucherAmount(coupon: PromoCoupon): {
  kind: 'Diskon' | 'Hemat';
  value: string;
} {
  const amount = Number(coupon.discount_value);

  if (coupon.discount_type !== 'fixed') {
    const formatted = Number.isInteger(amount)
      ? String(amount)
      : amount.toFixed(1).replace('.', ',');
    return { kind: 'Diskon', value: `${formatted}%` };
  }

  if (amount >= 1_000_000) {
    const juta = amount / 1_000_000;
    const formatted = Number.isInteger(juta)
      ? String(juta)
      : juta.toFixed(1).replace('.', ',');
    return { kind: 'Hemat', value: `Rp${formatted}jt` };
  }

  if (amount >= 100_000) {
    const ribu = amount / 1_000;
    const formatted = Number.isInteger(ribu)
      ? String(ribu)
      : ribu.toFixed(1).replace('.', ',');
    return { kind: 'Hemat', value: `Rp${formatted}rb` };
  }

  return { kind: 'Hemat', value: formatRupiah(amount) };
}

function normalizeVouchers(
  data: PromoCoupon[] | null | undefined,
  nowMs: number,
): NormalizedVoucher[] {
  if (!Array.isArray(data)) return [];

  const result: NormalizedVoucher[] = [];

  for (const item of data) {
    const cleanCode =
      typeof item.code === 'string' ? item.code.trim() : '';
    const discountValue = Number(item.discount_value);

    if (!cleanCode || !Number.isFinite(discountValue) || discountValue <= 0) {
      continue;
    }

    const rawMin = Number(item.min_purchase ?? 0);
    const minPurchase = Number.isFinite(rawMin) && rawMin > 0 ? rawMin : 0;

    const rawMax = Number(item.max_discount ?? 0);
    const maxDiscount = Number.isFinite(rawMax) && rawMax > 0 ? rawMax : 0;

    let remainingQuota: number | null = null;
    if (item.usage_limit !== null && item.usage_limit !== undefined) {
      const limit = Number(item.usage_limit);
      const used = Number(item.used_count ?? 0);
      if (Number.isFinite(limit) && limit >= 0) {
        remainingQuota = Math.max(0, limit - (Number.isFinite(used) ? used : 0));
      }
    }

    const expiryTs = parseExpiryTimestamp(item.expires_at);
    const isExpired = expiryTs !== null && expiryTs < nowMs;
    const isExhausted = remainingQuota !== null && remainingQuota === 0;
    const isUnavailable = isExpired || isExhausted;

    const formatted = formatVoucherAmount(item);

    result.push({
      ...item,
      cleanCode,
      discountKind: formatted.kind,
      discountDisplay: formatted.value,
      minPurchase,
      maxDiscount,
      remainingQuota,
      isExpired,
      isExhausted,
      isUnavailable,
    });
  }

  // Kupon aktif selalu tampil lebih dulu
  return result.sort((a, b) => Number(a.isUnavailable) - Number(b.isUnavailable));
}

function fallbackCopyText(text: string): boolean {
  if (typeof document === 'undefined') return false;
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.select();
  try {
    return document.execCommand('copy');
  } catch {
    return false;
  } finally {
    document.body.removeChild(textarea);
  }
}

export default function VoucherPage() {
  const toast = useToast();
  const [vouchers, setVouchers] = useState<NormalizedVoucher[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<VoucherFilter>('all');
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let cancelled = false;

    apiFetch<PromoCoupon[]>('/api/promos')
      .then((data) => {
        if (!cancelled) {
          setVouchers(normalizeVouchers(data, Date.now()));
        }
      })
      .catch(() => {
        if (!cancelled) setVouchers([]);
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

  const tabCounts = useMemo<Record<VoucherFilter, number>>(() => {
    const counts: Record<VoucherFilter, number> = {
      all: vouchers.length,
      harian: 0,
      mingguan: 0,
      bulanan: 0,
    };
    for (const v of vouchers) {
      if (v.promo_type === 'harian') counts.harian += 1;
      else if (v.promo_type === 'mingguan') counts.mingguan += 1;
      else if (v.promo_type === 'bulanan') counts.bulanan += 1;
    }
    return counts;
  }, [vouchers]);

  const filtered = useMemo(() => {
    if (activeTab === 'all') return vouchers;
    return vouchers.filter((v) => v.promo_type === activeTab);
  }, [vouchers, activeTab]);

  const activeCount = useMemo(
    () => filtered.filter((v) => !v.isUnavailable).length,
    [filtered],
  );

  function copyCode(code: string) {
    const onSuccess = () => {
      setCopiedCode(code);
      toast.success(`Kode ${code} berhasil disalin`);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopiedCode(null), 2500);
    };

    const onFail = () => {
      toast.error('Gagal menyalin kode. Silakan salin manual.');
    };

    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      navigator.clipboard
        .writeText(code)
        .then(onSuccess)
        .catch(() => {
          if (fallbackCopyText(code)) onSuccess();
          else onFail();
        });
      return;
    }

    if (fallbackCopyText(code)) onSuccess();
    else onFail();
  }

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-[#F7F8FA] pb-28 text-[#141A21] dark:bg-[#0F1419] dark:text-white lg:pb-20">
        {/* Header & Filter */}
        <section className="border-b border-black/[0.06] bg-[#F7F8FA] pb-5 pt-24 dark:border-white/[0.08] dark:bg-[#0F1419] lg:pt-28">
          <div className="container-page">
            <div className="space-y-1">
              <h1 className="font-display text-2xl font-bold tracking-tight text-[#141A21] dark:text-white sm:text-3xl">
                Voucher
              </h1>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Salin kode aktif untuk dipakai saat checkout di keranjang.
              </p>
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
              <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
                {FILTER_TABS.map((tab) => {
                  const active = activeTab === tab.key;
                  const count = tabCounts[tab.key];

                  return (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setActiveTab(tab.key)}
                      className={`relative shrink-0 cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors sm:text-[13px] ${
                        active
                          ? 'text-[#141A21]'
                          : 'border border-black/[0.07] bg-white text-slate-600 hover:border-black/[0.15] hover:text-[#141A21] dark:border-white/[0.08] dark:bg-[#141B22] dark:text-slate-400 dark:hover:border-white/[0.16] dark:hover:text-white'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="voucher-filter-active"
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

              {!loading && filtered.length > 0 && (
                <p className="hidden text-xs text-slate-500 dark:text-slate-400 sm:block">
                  <span className="font-mono font-semibold tabular-nums text-[#141A21] dark:text-slate-200">
                    {activeCount}
                  </span>{' '}
                  voucher aktif
                </p>
              )}
            </div>
          </div>
        </section>

        {/* Konten Utama */}
        <div className="container-page pt-7 sm:pt-8">
          {loading ? (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {[1, 2, 3, 4].map((n) => (
                <div
                  key={n}
                  className="flex h-[132px] items-stretch"
                >
                  <div className="w-[100px] shrink-0 animate-pulse rounded-l-2xl rounded-r-[10px] border border-r-0 border-black/[0.06] bg-[#ECEFF3] dark:border-white/[0.08] dark:bg-[#171F28] sm:w-[124px]" />
                  <div className="-ml-px flex-1 animate-pulse rounded-l-[10px] rounded-r-2xl border border-l-0 border-black/[0.06] bg-white dark:border-white/[0.08] dark:bg-[#141B22]" />
                </div>
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <div className="mx-auto max-w-sm rounded-3xl border border-black/[0.06] bg-white px-6 py-12 text-center dark:border-white/[0.08] dark:bg-[#141B22]">
              <div className="mx-auto flex size-11 items-center justify-center rounded-2xl bg-[#F7F8FA] text-slate-400 dark:bg-[#171F28] dark:text-slate-500">
                <Tag className="size-5" />
              </div>
              <h2 className="mt-4 font-display text-base font-bold tracking-tight text-[#141A21] dark:text-white">
                {activeTab === 'all'
                  ? 'Belum ada voucher tersedia'
                  : 'Tidak ada voucher di periode ini'}
              </h2>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                {activeTab === 'all'
                  ? 'Cek halaman promo barang untuk penawaran lainnya.'
                  : 'Coba pilih tab Semua untuk melihat voucher lainnya.'}
              </p>
              {activeTab === 'all' ? (
                <Link
                  href="/promo"
                  className="mt-5 inline-flex items-center justify-center gap-1.5 rounded-full bg-[#F5C242] px-5 py-2 text-xs font-semibold text-[#141A21] transition hover:bg-[#E8B32E]"
                >
                  Lihat Promo Barang
                  <ArrowRight className="size-3.5" />
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={() => setActiveTab('all')}
                  className="mt-5 inline-flex cursor-pointer items-center justify-center rounded-full bg-[#F5C242] px-5 py-2 text-xs font-semibold text-[#141A21] transition hover:bg-[#E8B32E]"
                >
                  Tampilkan Semua
                </button>
              )}
            </div>
          ) : (
            <>
              <div
                className={`grid grid-cols-1 gap-4 ${
                  filtered.length === 1 ? 'max-w-2xl' : 'lg:grid-cols-2'
                }`}
              >
                {filtered.map((voucher) => {
                  const isCopied = copiedCode === voucher.cleanCode;
                  const periodLabel =
                    PERIOD_LABELS[voucher.promo_type] ?? voucher.promo_type;

                  const conditionParts: string[] = [
                    voucher.minPurchase > 0
                      ? `Min. ${formatRupiah(voucher.minPurchase)}`
                      : 'Tanpa min. belanja',
                  ];
                  if (voucher.maxDiscount > 0) {
                    conditionParts.push(
                      `Maks. ${formatRupiah(voucher.maxDiscount)}`,
                    );
                  }
                  if (voucher.expires_at) {
                    conditionParts.push(`s/d ${formatDate(voucher.expires_at)}`);
                  }

                  const borderStateClass = voucher.isUnavailable
                    ? 'border-black/[0.06] dark:border-white/[0.07]'
                    : 'border-black/[0.08] group-hover:border-black/[0.18] dark:border-white/[0.09] dark:group-hover:border-white/[0.2]';

                  return (
                    <article
                      key={voucher.id}
                      className={`group flex min-h-[132px] items-stretch ${
                        voucher.isUnavailable ? 'opacity-65' : ''
                      }`}
                    >
                      {/* Stub Kiri (Nilai Potongan) */}
                      <div
                        className={`flex w-[98px] shrink-0 flex-col items-center justify-center rounded-l-2xl rounded-r-[10px] border border-r-0 px-2.5 py-4 text-center transition-colors sm:w-[128px] sm:px-3 ${borderStateClass} ${
                          voucher.isUnavailable
                            ? 'bg-[#F1F3F6] dark:bg-[#171F28]'
                            : 'bg-[#FBF7EB] dark:bg-[#171F28]'
                        }`}
                      >
                        <span
                          className={`text-[10px] font-semibold uppercase tracking-[0.14em] ${
                            voucher.isUnavailable
                              ? 'text-slate-400 dark:text-slate-500'
                              : 'text-[#8E6A0A]/80 dark:text-[#F5C242]/75'
                          }`}
                        >
                          {voucher.discountKind}
                        </span>
                        <span
                          className={`mt-1 whitespace-nowrap font-mono text-[15px] font-bold leading-none tabular-nums tracking-tight sm:text-[18px] ${
                            voucher.isUnavailable
                              ? 'text-slate-500 line-through dark:text-slate-400'
                              : 'text-[#8E6A0A] dark:text-[#F5C242]'
                          }`}
                        >
                          {voucher.discountDisplay}
                        </span>
                        <span
                          aria-hidden="true"
                          className={`mt-2.5 h-px w-7 ${
                            voucher.isUnavailable
                              ? 'bg-black/[0.08] dark:bg-white/[0.08]'
                              : 'bg-[#8E6A0A]/25 dark:bg-[#F5C242]/25'
                          }`}
                        />
                        <span className="mt-2 text-[9px] font-medium uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">
                          {voucher.isExpired
                            ? 'Berakhir'
                            : voucher.isExhausted
                              ? 'Habis'
                              : 'Kupon'}
                        </span>
                      </div>

                      {/* Badan Kupon Kanan dengan Garis Sobekan */}
                      <div
                        className={`relative -ml-px flex min-w-0 flex-1 flex-col justify-between rounded-l-[10px] rounded-r-2xl border border-l-0 bg-white px-3.5 py-3.5 transition-colors dark:bg-[#141B22] sm:px-5 sm:py-4 ${borderStateClass}`}
                      >
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute bottom-[10px] left-0 top-[10px] border-l border-dashed border-black/[0.14] dark:border-white/[0.14]"
                        />

                        {/* Info Utama */}
                        <div className="min-w-0">
                          <div className="flex items-start justify-between gap-2">
                            <h2 className="line-clamp-1 font-display text-sm font-bold tracking-tight text-[#141A21] dark:text-white sm:text-[15px]">
                              {voucher.title}
                            </h2>
                            <span
                              className={`shrink-0 pt-0.5 text-[11px] font-medium ${
                                !voucher.isUnavailable &&
                                voucher.promo_type === 'harian'
                                  ? 'text-[#8E6A0A] dark:text-[#F5C242]'
                                  : 'text-slate-500 dark:text-slate-400'
                              }`}
                            >
                              {periodLabel}
                            </span>
                          </div>

                          {voucher.description && (
                            <p className="mt-1 line-clamp-1 text-xs text-slate-500 first-letter:uppercase dark:text-slate-400">
                              {voucher.description}
                            </p>
                          )}

                          <p className="mt-2 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] leading-snug text-slate-500 dark:text-slate-400">
                            {conditionParts.map((part, idx) => (
                              <span
                                key={part}
                                className="inline-flex items-center gap-1.5 font-mono tabular-nums"
                              >
                                {idx > 0 && <span aria-hidden="true">·</span>}
                                {part}
                              </span>
                            ))}
                            {voucher.remainingQuota !== null &&
                              !voucher.isUnavailable && (
                                <span
                                  className={`inline-flex items-center gap-1.5 font-mono font-medium tabular-nums ${
                                    voucher.remainingQuota <= 5
                                      ? 'text-[#8E6A0A] dark:text-[#F5C242]'
                                      : 'text-slate-500 dark:text-slate-400'
                                  }`}
                                >
                                  <span
                                    aria-hidden="true"
                                    className="text-slate-400 dark:text-slate-500"
                                  >
                                    ·
                                  </span>
                                  Sisa {voucher.remainingQuota}
                                </span>
                              )}
                          </p>
                        </div>

                        {/* Slot Kode & Tombol Aksi */}
                        <div className="mt-3 flex items-center gap-2 border-t border-black/[0.05] pt-3 dark:border-white/[0.06]">
                          <button
                            type="button"
                            disabled={voucher.isUnavailable}
                            onClick={() => copyCode(voucher.cleanCode)}
                            aria-label={
                              voucher.isUnavailable
                                ? `Voucher ${voucher.cleanCode} tidak tersedia`
                                : `Salin kode voucher ${voucher.cleanCode}`
                            }
                            className={`flex min-w-0 flex-1 items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 font-mono text-[11px] font-semibold tracking-[0.05em] transition sm:px-3 sm:text-xs ${
                              voucher.isUnavailable
                                ? 'cursor-not-allowed border-black/[0.06] bg-[#F7F8FA] text-slate-400 line-through dark:border-white/[0.06] dark:bg-[#0F1419] dark:text-slate-500'
                                : isCopied
                                  ? 'cursor-pointer border-[#8E6A0A]/40 bg-[#F5C242]/15 text-[#8E6A0A] dark:border-[#F5C242]/50 dark:bg-[#F5C242]/15 dark:text-[#F5C242]'
                                  : 'cursor-pointer border-black/[0.09] bg-[#F7F8FA] text-[#141A21] hover:border-[#8E6A0A]/40 hover:bg-[#FBF7EB] dark:border-white/[0.1] dark:bg-[#0F1419] dark:text-white dark:hover:border-[#F5C242]/50 dark:hover:bg-[#171F28]'
                            }`}
                          >
                            <span className="truncate">{voucher.cleanCode}</span>
                            {!voucher.isUnavailable && (
                              <span className="inline-flex shrink-0 items-center gap-1 font-sans text-[11px] font-medium tracking-normal text-slate-500 dark:text-slate-400">
                                {isCopied ? (
                                  <>
                                    <Check className="size-3.5 text-[#8E6A0A] dark:text-[#F5C242]" />
                                    <span className="hidden text-[#8E6A0A] dark:text-[#F5C242] sm:inline">
                                      Tersalin
                                    </span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="size-3.5" />
                                    <span className="hidden sm:inline">
                                      Salin
                                    </span>
                                  </>
                                )}
                              </span>
                            )}
                          </button>

                          {voucher.isUnavailable ? (
                            <span className="shrink-0 rounded-full bg-black/[0.05] px-3 py-1.5 text-[11px] font-semibold text-slate-500 dark:bg-white/[0.07] dark:text-slate-400 sm:px-3.5 sm:text-xs">
                              {voucher.isExpired ? 'Berakhir' : 'Habis'}
                            </span>
                          ) : (
                            <Link
                              href="/cart"
                              className="inline-flex shrink-0 items-center justify-center rounded-full bg-[#F5C242] px-3.5 py-1.5 text-[11px] font-semibold text-[#141A21] transition hover:bg-[#E8B32E] sm:px-4 sm:text-xs"
                            >
                              Pakai
                            </Link>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>

              <div className="mt-8 flex flex-wrap items-center justify-between gap-2 border-t border-black/[0.06] pt-4 text-xs text-slate-500 dark:border-white/[0.08] dark:text-slate-400">
                <p>
                  Tempel kode voucher pada kolom kupon saat checkout di
                  keranjang.
                </p>
                <Link
                  href="/produk"
                  className="inline-flex items-center gap-1 font-semibold text-[#8E6A0A] transition hover:text-[#141A21] dark:text-[#F5C242] dark:hover:text-white"
                >
                  Ke katalog produk
                  <ArrowRight className="size-3.5" />
                </Link>
              </div>
            </>
          )}
        </div>
      </div>
    </MotionConfig>
  );
}