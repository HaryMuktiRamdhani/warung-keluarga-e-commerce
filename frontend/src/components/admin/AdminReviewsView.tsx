'use client';

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ComponentType,
} from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import {
  AlertCircle,
  AlertTriangle,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  MessageSquare,
  MessageSquareText,
  RefreshCw,
  RotateCcw,
  Search,
  Star,
  Tag,
  X,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { formatDate, orderCode } from '@/lib/format';

type ReviewRow = {
  id: string;
  order_id: string;
  user_id: string;
  rating: number;
  comment: string | null;
  tags: string[] | null;
  created_at: string;
};

type RatingFilter = 'all' | 'low' | 5 | 4 | 3 | 2 | 1;
type CommentFilter = 'all' | 'with_comment';
type SortOption = 'newest' | 'oldest' | 'highest' | 'lowest';

const EASE_OUT = [0.22, 1, 0.36, 1] as const;
const PILL_SPRING = { type: 'spring', stiffness: 460, damping: 36 } as const;
const STAR_LEVELS = [5, 4, 3, 2, 1] as const;
const PAGE_SIZE_OPTIONS = [12, 24, 48] as const;

const SORT_OPTIONS: ReadonlyArray<{ value: SortOption; label: string }> = [
  { value: 'newest', label: 'Terbaru' },
  { value: 'oldest', label: 'Terlama' },
  { value: 'highest', label: 'Rating tertinggi' },
  { value: 'lowest', label: 'Rating terendah' },
];

const COMMENT_FILTERS: ReadonlyArray<{ id: CommentFilter; label: string }> = [
  { id: 'all', label: 'Semua' },
  { id: 'with_comment', label: 'Ada Komentar' },
];

const RATING_TABS: ReadonlyArray<{ value: RatingFilter; label: string }> = [
  { value: 'all', label: 'Semua' },
  { value: 'low', label: '≤ 3' },
  { value: 5, label: '5' },
  { value: 4, label: '4' },
  { value: 3, label: '3' },
  { value: 2, label: '2' },
  { value: 1, label: '1' },
];

function normalizeRating(value: number | string | null | undefined): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  return Math.min(5, Math.max(0, Math.round(num)));
}

function getCleanTags(tags: string[] | null | undefined): string[] {
  if (!Array.isArray(tags)) return [];
  const seen = new Set<string>();
  const cleaned: string[] = [];
  for (const item of tags) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    cleaned.push(trimmed);
  }
  return cleaned;
}

function getCleanComment(comment: string | null | undefined): string {
  return typeof comment === 'string' ? comment.trim() : '';
}

function getReviewTimestamp(createdAt: string | null | undefined): number {
  if (typeof createdAt !== 'string' || !createdAt) return 0;
  const ts = Date.parse(createdAt);
  return Number.isFinite(ts) ? ts : 0;
}

function safeOrderCode(orderId: string | null | undefined): string {
  if (!orderId) return '-';
  try {
    return orderCode(orderId);
  } catch {
    return orderId.slice(0, 8).toUpperCase();
  }
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const first = parts[0];
  if (!first) return 'P';
  const second = parts[1];
  if (!second) return first.slice(0, 2).toUpperCase();
  return `${first.charAt(0)}${second.charAt(0)}`.toUpperCase();
}

function formatErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message.trim()) return err.message;
  if (typeof err === 'object' && err !== null && 'message' in err) {
    const msg = (err as { message?: unknown }).message;
    if (typeof msg === 'string' && msg.trim()) return msg;
  }
  return fallback;
}

function getDistributionBarClass(star: number): string {
  if (star >= 4) return 'bg-[#F5C242]';
  if (star === 3) return 'bg-amber-500/80 dark:bg-amber-400/85';
  return 'bg-rose-500/80 dark:bg-rose-400/85';
}

function ReviewsSkeleton() {
  return (
    <div
      className="container-page space-y-5 py-6 pb-28 sm:space-y-6 sm:py-8 lg:pb-12"
      aria-busy="true"
      aria-label="Memuat ulasan dan rating pembeli"
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2.5">
          <div className="h-3.5 w-36 animate-pulse rounded-full bg-slate-200 dark:bg-[#1E2732]" />
          <div className="h-8 w-64 animate-pulse rounded-xl bg-slate-200 dark:bg-[#1E2732]" />
          <div className="h-4 w-80 max-w-full animate-pulse rounded-lg bg-slate-200/80 dark:bg-[#171F28]" />
        </div>
        <div className="size-10 animate-pulse rounded-full bg-slate-200 dark:bg-[#1E2732]" />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:col-span-7">
          {[0, 1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="rounded-2xl border border-black/[0.06] bg-white p-4 dark:border-white/[0.08] dark:bg-[#141B22]"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-2">
                  <div className="h-3 w-20 animate-pulse rounded bg-slate-200 dark:bg-[#1E2732]" />
                  <div className="h-7 w-16 animate-pulse rounded-lg bg-slate-200 dark:bg-[#1E2732]" />
                  <div className="h-3 w-24 animate-pulse rounded bg-slate-200/70 dark:bg-[#171F28]" />
                </div>
                <div className="size-9 animate-pulse rounded-xl bg-slate-200 dark:bg-[#1E2732]" />
              </div>
            </div>
          ))}
        </div>

        <div className="space-y-3 rounded-2xl border border-black/[0.06] bg-white p-4 sm:p-5 lg:col-span-5 dark:border-white/[0.08] dark:bg-[#141B22]">
          <div className="h-3 w-36 animate-pulse rounded bg-slate-200 dark:bg-[#1E2732]" />
          <div className="space-y-2.5">
            {[0, 1, 2, 3, 4].map((idx) => (
              <div key={idx} className="flex items-center gap-3">
                <div className="h-3 w-8 animate-pulse rounded bg-slate-200 dark:bg-[#1E2732]" />
                <div className="h-2 flex-1 animate-pulse rounded-full bg-[#F7F8FA] dark:bg-[#171F28]" />
                <div className="h-3 w-12 animate-pulse rounded bg-slate-200/80 dark:bg-[#1E2732]" />
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="rounded-3xl border border-black/[0.06] bg-white p-4 sm:p-5 dark:border-white/[0.08] dark:bg-[#141B22]">
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
          <div className="h-10 animate-pulse rounded-2xl bg-[#F7F8FA] lg:col-span-6 dark:bg-[#171F28]" />
          <div className="h-10 animate-pulse rounded-2xl bg-[#F7F8FA] lg:col-span-3 dark:bg-[#171F28]" />
          <div className="h-10 animate-pulse rounded-full bg-[#F7F8FA] lg:col-span-3 dark:bg-[#171F28]" />
        </div>
        <div className="mt-4 flex gap-2 overflow-hidden">
          {[0, 1, 2, 3, 4, 5].map((idx) => (
            <div
              key={idx}
              className="h-8 w-20 shrink-0 animate-pulse rounded-full bg-[#F7F8FA] dark:bg-[#171F28]"
            />
          ))}
        </div>
      </div>

      <div className="rounded-3xl border border-black/[0.06] bg-white p-4 sm:p-5 dark:border-white/[0.08] dark:bg-[#141B22]">
        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
          {[0, 1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="space-y-3 rounded-2xl border border-black/[0.06] bg-[#F7F8FA]/80 p-4 sm:p-5 dark:border-white/[0.08] dark:bg-[#171F28]"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="size-10 animate-pulse rounded-full bg-slate-200 dark:bg-[#1E2732]" />
                  <div className="space-y-1.5">
                    <div className="h-4 w-28 animate-pulse rounded bg-slate-200 dark:bg-[#1E2732]" />
                    <div className="h-3 w-36 animate-pulse rounded bg-slate-200/80 dark:bg-[#1E2732]" />
                  </div>
                </div>
                <div className="h-6 w-24 animate-pulse rounded-full bg-slate-200 dark:bg-[#1E2732]" />
              </div>
              <div className="space-y-1.5">
                <div className="h-3.5 w-full animate-pulse rounded bg-slate-200/80 dark:bg-[#1E2732]" />
                <div className="h-3.5 w-4/5 animate-pulse rounded bg-slate-200/70 dark:bg-[#1E2732]" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

interface KpiCardProps {
  label: string;
  value: string;
  suffix?: string;
  helper: string;
  valueKey: string;
  icon: ComponentType<{ className?: string }>;
  tone: 'accent' | 'info' | 'danger' | 'success';
  index: number;
  onClick?: () => void;
  active?: boolean;
}

const KPI_ICON_TONES: Record<KpiCardProps['tone'], string> = {
  accent: 'bg-[#F5C242]/15 text-[#B8890D] dark:bg-[#F5C242]/15 dark:text-[#F5C242]',
  info: 'bg-sky-500/10 text-sky-600 dark:bg-sky-400/10 dark:text-sky-400',
  danger: 'bg-rose-500/10 text-rose-600 dark:bg-rose-400/10 dark:text-rose-400',
  success: 'bg-emerald-500/10 text-emerald-600 dark:bg-emerald-400/10 dark:text-emerald-400',
};

function KpiCard({
  label,
  value,
  suffix,
  helper,
  valueKey,
  icon: Icon,
  tone,
  index,
  onClick,
  active = false,
}: KpiCardProps) {
  const baseClass = `w-full rounded-2xl border p-4 text-left transition-all duration-200 hover:-translate-y-0.5 dark:bg-[#141B22] ${
    active
      ? 'border-[#F5C242] bg-[#F5C242]/[0.06] ring-2 ring-[#F5C242]/25 dark:border-[#F5C242] dark:bg-[#F5C242]/[0.08]'
      : 'border-black/[0.06] bg-white dark:border-white/[0.08]'
  }`;

  const content = (
    <div className="flex items-start justify-between gap-2.5">
      <div className="min-w-0 space-y-1">
        <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400">
          {label}
        </p>
        <motion.p
          key={valueKey}
          initial={{ opacity: 0.45, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22, ease: EASE_OUT }}
          className={`flex items-baseline gap-1 font-mono text-xl font-bold tabular-nums sm:text-2xl ${
            tone === 'accent'
              ? 'text-[#B8890D] dark:text-[#F5C242]'
              : 'text-[#141A21] dark:text-white'
          }`}
        >
          <span>{value}</span>
          {suffix && (
            <span className="text-xs font-medium text-slate-400 dark:text-slate-500">
              {suffix}
            </span>
          )}
        </motion.p>
        <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">{helper}</p>
      </div>
      <span
        className={`grid size-9 shrink-0 place-items-center rounded-xl sm:size-10 ${KPI_ICON_TONES[tone]}`}
        aria-hidden="true"
      >
        <Icon className="size-4 sm:size-[18px]" />
      </span>
    </div>
  );

  if (onClick) {
    return (
      <motion.button
        type="button"
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        whileTap={{ scale: 0.98 }}
        transition={{ duration: 0.36, delay: 0.04 + index * 0.04, ease: EASE_OUT }}
        onClick={onClick}
        aria-pressed={active}
        className={`${baseClass} cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C242]/60`}
      >
        {content}
      </motion.button>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.36, delay: 0.04 + index * 0.04, ease: EASE_OUT }}
      className={baseClass}
    >
      {content}
    </motion.div>
  );
}

interface RatingDistributionProps {
  total: number;
  starCounts: Record<number, number>;
  activeFilter: RatingFilter;
  onSelectStar: (star: 5 | 4 | 3 | 2 | 1) => void;
}

function RatingDistributionPanel({
  total,
  starCounts,
  activeFilter,
  onSelectStar,
}: RatingDistributionProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.38, delay: 0.14, ease: EASE_OUT }}
      className="flex h-full flex-col justify-between gap-3 rounded-2xl border border-black/[0.06] bg-white p-4 sm:p-5 dark:border-white/[0.08] dark:bg-[#141B22]"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">
          Distribusi Rating
        </span>
        <span className="font-mono text-[11px] font-semibold tabular-nums text-slate-500 dark:text-slate-400">
          Total {total}
        </span>
      </div>

      <div className="space-y-1.5">
        {STAR_LEVELS.map((star, idx) => {
          const count = starCounts[star] ?? 0;
          const ratio = total > 0 ? count / total : 0;
          const pct = Math.round(ratio * 100);
          const isActive = activeFilter === star;
          const isDisabled = count === 0 && !isActive;

          return (
            <button
              key={star}
              type="button"
              disabled={isDisabled}
              onClick={() => onSelectStar(star)}
              aria-pressed={isActive}
              aria-label={`Filter rating ${star} bintang (${count} ulasan, ${pct}%)`}
              className={`group flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-2 py-1 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C242]/60 disabled:cursor-default disabled:opacity-60 ${
                isActive
                  ? 'bg-[#F5C242]/14 dark:bg-[#F5C242]/12'
                  : 'hover:bg-[#F7F8FA] disabled:hover:bg-transparent dark:hover:bg-[#171F28] dark:disabled:hover:bg-transparent'
              }`}
            >
              <span className="inline-flex w-8 shrink-0 items-center justify-between font-mono text-xs font-bold tabular-nums text-[#141A21] dark:text-white">
                <span>{star}</span>
                <Star className="size-3.5 fill-[#F5C242] text-[#D9A621] dark:text-[#F5C242]" />
              </span>

              <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#F7F8FA] dark:bg-[#171F28]">
                <motion.div
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: ratio }}
                  transition={{ duration: 0.45, delay: 0.08 + idx * 0.04, ease: EASE_OUT }}
                  className={`h-full w-full origin-left rounded-full ${getDistributionBarClass(star)}`}
                />
              </div>

              <span className="w-[68px] shrink-0 text-right font-mono text-[11px] font-semibold tabular-nums text-slate-600 dark:text-slate-300">
                {count}{' '}
                <span className="font-normal text-slate-400 dark:text-slate-500">
                  ({pct}%)
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </motion.div>
  );
}

interface StarRatingProps {
  rating: number;
}

function StarRating({ rating }: StarRatingProps) {
  const safe = normalizeRating(rating);
  return (
    <div
      className="inline-flex items-center gap-0.5"
      role="img"
      aria-label={`Rating ${safe} dari 5 bintang`}
    >
      {Array.from({ length: 5 }).map((_, i) => {
        const filled = i < safe;
        return (
          <Star
            key={i}
            aria-hidden="true"
            className={`size-3.5 ${
              filled
                ? 'fill-[#F5C242] text-[#D9A621] dark:fill-[#F5C242] dark:text-[#F5C242]'
                : 'fill-transparent text-slate-300 dark:text-slate-600'
            }`}
          />
        );
      })}
    </div>
  );
}

interface CopyCodeButtonProps {
  code: string;
  copied: boolean;
  onCopy: (code: string) => void;
}

function CopyCodeButton({ code, copied, onCopy }: CopyCodeButtonProps) {
  return (
    <motion.button
      type="button"
      whileTap={{ scale: 0.96 }}
      onClick={() => onCopy(code)}
      title={copied ? 'Kode tersalin' : 'Salin kode pesanan'}
      aria-label={copied ? `Kode ${code} tersalin` : `Salin kode pesanan ${code}`}
      className="group inline-flex cursor-pointer items-center gap-1 font-mono text-xs font-bold tabular-nums text-[#B8890D] transition-colors hover:text-[#141A21] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C242]/60 dark:text-[#F5C242] dark:hover:text-white"
    >
      <span>{code}</span>
      <span className="grid size-4 place-items-center rounded bg-white text-slate-500 transition-colors group-hover:bg-[#F5C242]/20 group-hover:text-[#141A21] dark:bg-[#1E2732] dark:text-slate-400 dark:group-hover:bg-[#F5C242]/20 dark:group-hover:text-[#F5C242]">
        <AnimatePresence mode="wait" initial={false}>
          {copied ? (
            <motion.span
              key="check"
              initial={{ scale: 0.6, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.6, opacity: 0 }}
              transition={{ duration: 0.14, ease: EASE_OUT }}
            >
              <Check className="size-2.5 text-emerald-600 dark:text-emerald-400" />
            </motion.span>
          ) : (
            <motion.span
              key="copy"
              initial={{ scale: 0.6, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.6, opacity: 0 }}
              transition={{ duration: 0.14, ease: EASE_OUT }}
            >
              <Copy className="size-2.5" />
            </motion.span>
          )}
        </AnimatePresence>
      </span>
    </motion.button>
  );
}

interface ReviewCardProps {
  review: ReviewRow;
  customerName: string;
  index: number;
  copiedCode: string | null;
  activeTag: string | null;
  onCopy: (code: string) => void;
  onToggleTag: (tag: string) => void;
}

function ReviewCard({
  review,
  customerName,
  index,
  copiedCode,
  activeTag,
  onCopy,
  onToggleTag,
}: ReviewCardProps) {
  const code = safeOrderCode(review.order_id);
  const rating = normalizeRating(review.rating);
  const isLow = rating > 0 && rating <= 3;
  const cleanTags = getCleanTags(review.tags);
  const comment = getCleanComment(review.comment);

  return (
    <motion.article
      layout="position"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, delay: Math.min(index * 0.03, 0.18), ease: EASE_OUT }}
      className={`flex h-full flex-col gap-3 rounded-2xl border p-4 transition-all duration-200 hover:-translate-y-0.5 sm:p-5 ${
        isLow
          ? 'border-rose-500/20 bg-rose-500/[0.025] hover:border-rose-500/35 dark:border-rose-400/20 dark:bg-rose-500/[0.04] dark:hover:border-rose-400/35'
          : 'border-black/[0.06] bg-[#F7F8FA]/80 hover:border-black/[0.12] dark:border-white/[0.08] dark:bg-[#171F28] dark:hover:border-white/[0.16]'
      }`}
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-2.5">
        <div className="flex min-w-0 items-center gap-3">
          <span
            aria-hidden="true"
            className={`grid size-10 shrink-0 place-items-center rounded-full border font-display text-xs font-bold tracking-tight ${
              isLow
                ? 'border-rose-500/25 bg-rose-500/10 text-rose-700 dark:border-rose-400/25 dark:bg-rose-500/15 dark:text-rose-300'
                : 'border-black/[0.06] bg-white text-[#141A21] dark:border-white/[0.08] dark:bg-[#1E2732] dark:text-white'
            }`}
          >
            {getInitials(customerName)}
          </span>
          <div className="min-w-0">
            <p className="truncate font-display text-sm font-bold tracking-tight text-[#141A21] dark:text-white">
              {customerName}
            </p>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
              <CopyCodeButton code={code} copied={copiedCode === code} onCopy={onCopy} />
              <span aria-hidden="true">·</span>
              <span className="whitespace-nowrap">
                {review.created_at ? formatDate(review.created_at) : '-'}
              </span>
            </div>
          </div>
        </div>

        <div
          className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 ${
            isLow
              ? 'border-rose-500/25 bg-rose-500/10 dark:border-rose-400/25 dark:bg-rose-500/15'
              : 'border-[#F5C242]/30 bg-[#F5C242]/12 dark:border-[#F5C242]/25 dark:bg-[#F5C242]/12'
          }`}
        >
          <StarRating rating={rating} />
          <span
            className={`font-mono text-[11px] font-bold tabular-nums ${
              isLow
                ? 'text-rose-700 dark:text-rose-300'
                : 'text-[#8C6608] dark:text-[#F5C242]'
            }`}
          >
            {rating}.0
          </span>
        </div>
      </div>

      {/* Comment */}
      <p className="flex-1 text-sm leading-relaxed text-[#141A21] wrap-break-word dark:text-slate-200">
        {comment || (
          <span className="italic text-slate-400 dark:text-slate-500">
            Tidak ada komentar tambahan.
          </span>
        )}
      </p>

      {/* Tags & Attention Badge */}
      {(cleanTags.length > 0 || isLow) && (
        <div className="mt-auto flex flex-wrap items-center gap-1.5 border-t border-black/[0.06] pt-2.5 dark:border-white/[0.08]">
          {isLow && (
            <span className="inline-flex items-center gap-1 rounded-full border border-rose-500/25 bg-rose-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-rose-700 dark:border-rose-400/25 dark:bg-rose-500/15 dark:text-rose-300">
              <AlertTriangle className="size-3" />
              <span>Perlu dicek</span>
            </span>
          )}
          {cleanTags.map((tag) => {
            const selected = activeTag === tag;
            return (
              <motion.button
                key={tag}
                type="button"
                whileTap={{ scale: 0.95 }}
                onClick={() => onToggleTag(tag)}
                title={selected ? 'Hapus filter tag' : `Filter berdasarkan tag "${tag}"`}
                className={`cursor-pointer rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C242]/60 ${
                  selected
                    ? 'border-[#F5C242] bg-[#F5C242] font-semibold text-[#141A21]'
                    : 'border-black/[0.06] bg-white text-slate-600 hover:border-black/[0.14] hover:text-[#141A21] dark:border-white/[0.08] dark:bg-[#1E2732] dark:text-slate-300 dark:hover:border-white/[0.18] dark:hover:text-white'
                }`}
              >
                {tag}
              </motion.button>
            );
          })}
        </div>
      )}
    </motion.article>
  );
}

export function AdminReviewsView() {
  const [reviews, setReviews] = useState<ReviewRow[]>([]);
  const [namesMap, setNamesMap] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const [query, setQuery] = useState('');
  const [ratingFilter, setRatingFilter] = useState<RatingFilter>('all');
  const [commentFilter, setCommentFilter] = useState<CommentFilter>('all');
  const [tagFilter, setTagFilter] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState<SortOption>('newest');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(12);

  const searchId = useId();
  const sortId = useId();
  const pageSizeId = useId();

  const mountedRef = useRef(true);
  const requestIdRef = useRef(0);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  const fetchReviews = useCallback(async (isRefresh: boolean) => {
    const reqId = ++requestIdRef.current;
    if (isRefresh) {
      setRefreshing(true);
    }
    setError(null);

    try {
      const supabase = createClient();
      const { data: revData, error: revError } = await supabase
        .from('order_reviews')
        .select('*')
        .order('created_at', { ascending: false });

      if (revError) {
        throw revError;
      }

      const rows = Array.isArray(revData) ? (revData as ReviewRow[]) : [];

      const userIds = Array.from(
        new Set(
          rows
            .map((r) => r.user_id)
            .filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
        )
      );

      let nextNames: Record<string, string> = {};
      if (userIds.length > 0) {
        const { data: profiles, error: profilesError } = await supabase
          .from('profiles')
          .select('id, full_name')
          .in('id', userIds);

        if (!profilesError && Array.isArray(profiles)) {
          const map: Record<string, string> = {};
          for (const p of profiles as Array<{ id: string; full_name: string | null }>) {
            const name = typeof p.full_name === 'string' ? p.full_name.trim() : '';
            map[p.id] = name || 'Pelanggan';
          }
          nextNames = map;
        }
      }

      if (!mountedRef.current || reqId !== requestIdRef.current) return;
      setReviews(rows);
      setNamesMap(nextNames);
    } catch (e) {
      if (!mountedRef.current || reqId !== requestIdRef.current) return;
      setError(formatErrorMessage(e, 'Gagal memuat ulasan pembeli.'));
    } finally {
      if (!mountedRef.current || reqId !== requestIdRef.current) return;
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      if (!active) return;
      await fetchReviews(false);
    })();
    return () => {
      active = false;
    };
  }, [fetchReviews]);

  const stats = useMemo(() => {
    const starCounts: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    let validRatingSum = 0;
    let validRatingCount = 0;
    let lowCount = 0;
    let withCommentCount = 0;

    for (const r of reviews) {
      const rating = normalizeRating(r.rating);
      if (rating >= 1 && rating <= 5) {
        starCounts[rating] = (starCounts[rating] ?? 0) + 1;
        validRatingSum += rating;
        validRatingCount += 1;
        if (rating <= 3) lowCount += 1;
      }
      if (getCleanComment(r.comment).length > 0) {
        withCommentCount += 1;
      }
    }

    const total = reviews.length;
    const avg = validRatingCount > 0 ? validRatingSum / validRatingCount : 0;
    const commentPct = total > 0 ? Math.round((withCommentCount / total) * 100) : 0;

    return {
      total,
      avg,
      validRatingCount,
      lowCount,
      withCommentCount,
      commentPct,
      starCounts,
    };
  }, [reviews]);

  const popularTags = useMemo(() => {
    const counts = new Map<string, number>();
    for (const r of reviews) {
      for (const tag of getCleanTags(r.tags)) {
        counts.set(tag, (counts.get(tag) ?? 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'id'))
      .slice(0, 8)
      .map(([tag, count]) => ({ tag, count }));
  }, [reviews]);

  const reviewsMatchingSearchAndTag = useMemo(() => {
    const q = query.trim().toLowerCase();
    return reviews.filter((r) => {
      if (tagFilter && !getCleanTags(r.tags).includes(tagFilter)) return false;
      if (q) {
        const name = (namesMap[r.user_id] ?? 'Pelanggan').toLowerCase();
        const code = safeOrderCode(r.order_id).toLowerCase();
        const comment = getCleanComment(r.comment).toLowerCase();
        const tagsText = getCleanTags(r.tags).join(' ').toLowerCase();
        return (
          name.includes(q) || code.includes(q) || comment.includes(q) || tagsText.includes(q)
        );
      }
      return true;
    });
  }, [reviews, namesMap, query, tagFilter]);

  const matchesRating = useCallback((r: ReviewRow, filter: RatingFilter) => {
    if (filter === 'all') return true;
    const rating = normalizeRating(r.rating);
    if (filter === 'low') return rating > 0 && rating <= 3;
    return rating === filter;
  }, []);

  const ratingTabCounts = useMemo(() => {
    const counts: Record<string, number> = { all: 0, low: 0, 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    for (const r of reviewsMatchingSearchAndTag) {
      if (commentFilter === 'with_comment' && getCleanComment(r.comment).length === 0) {
        continue;
      }
      counts.all += 1;
      const rating = normalizeRating(r.rating);
      if (rating >= 1 && rating <= 5) {
        counts[rating] = (counts[rating] ?? 0) + 1;
        if (rating <= 3) counts.low += 1;
      }
    }
    return counts;
  }, [reviewsMatchingSearchAndTag, commentFilter]);

  const commentCounts = useMemo(() => {
    let all = 0;
    let withComment = 0;
    for (const r of reviewsMatchingSearchAndTag) {
      if (!matchesRating(r, ratingFilter)) continue;
      all += 1;
      if (getCleanComment(r.comment).length > 0) withComment += 1;
    }
    return { all, with_comment: withComment };
  }, [reviewsMatchingSearchAndTag, ratingFilter, matchesRating]);

  const filtered = useMemo(() => {
    const list = reviewsMatchingSearchAndTag.filter((r) => {
      if (!matchesRating(r, ratingFilter)) return false;
      if (commentFilter === 'with_comment' && getCleanComment(r.comment).length === 0) {
        return false;
      }
      return true;
    });

    list.sort((a, b) => {
      const timeDiff = getReviewTimestamp(b.created_at) - getReviewTimestamp(a.created_at);
      if (sortBy === 'newest') return timeDiff;
      if (sortBy === 'oldest') return -timeDiff;
      const ratingDiff = normalizeRating(b.rating) - normalizeRating(a.rating);
      if (sortBy === 'highest') return ratingDiff !== 0 ? ratingDiff : timeDiff;
      return ratingDiff !== 0 ? -ratingDiff : timeDiff;
    });

    return list;
  }, [reviewsMatchingSearchAndTag, ratingFilter, commentFilter, sortBy, matchesRating]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const startIndex = (safePage - 1) * pageSize;
  const paginatedReviews = useMemo(
    () => filtered.slice(startIndex, startIndex + pageSize),
    [filtered, startIndex, pageSize]
  );

  const hasActiveFilter =
    query.trim().length > 0 ||
    ratingFilter !== 'all' ||
    commentFilter !== 'all' ||
    tagFilter !== null;

  const filterSummary = useMemo(() => {
    const parts: string[] = [];
    if (ratingFilter === 'all') parts.push('Semua rating');
    else if (ratingFilter === 'low') parts.push('Rating ≤ 3★');
    else parts.push(`${ratingFilter}★`);

    if (commentFilter === 'with_comment') parts.push('Ada komentar');
    if (tagFilter) parts.push(`Tag: ${tagFilter}`);
    return parts.join(' · ');
  }, [ratingFilter, commentFilter, tagFilter]);

  const handleToggleStarFromBar = useCallback((star: 5 | 4 | 3 | 2 | 1) => {
    setRatingFilter((prev) => (prev === star ? 'all' : star));
    setPage(1);
  }, []);

  const handleToggleLowFilter = useCallback(() => {
    setRatingFilter((prev) => (prev === 'low' ? 'all' : 'low'));
    setPage(1);
  }, []);

  const handleToggleTag = useCallback((tag: string) => {
    setTagFilter((prev) => (prev === tag ? null : tag));
    setPage(1);
  }, []);

  const handleResetFilters = useCallback(() => {
    setQuery('');
    setRatingFilter('all');
    setCommentFilter('all');
    setTagFilter(null);
    setSortBy('newest');
    setPage(1);
  }, []);

  const handleCopyCode = useCallback(async (code: string) => {
    if (code === '-') return;
    try {
      if (typeof navigator === 'undefined' || !navigator.clipboard?.writeText) {
        return;
      }
      await navigator.clipboard.writeText(code);
      if (!mountedRef.current) return;
      setCopiedCode(code);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => {
        if (mountedRef.current) setCopiedCode(null);
      }, 1600);
    } catch {
      // Clipboard mungkin diblokir browser; abaikan tanpa mengganggu interaksi
    }
  }, []);

  if (loading) {
    return <ReviewsSkeleton />;
  }

  const rangeStart = filtered.length === 0 ? 0 : startIndex + 1;
  const rangeEnd = Math.min(startIndex + pageSize, filtered.length);
  const contentViewKey =
    filtered.length === 0
      ? 'empty'
      : `${ratingFilter}-${commentFilter}-${tagFilter ?? 'all'}-${sortBy}-${safePage}-${pageSize}`;

  return (
    <MotionConfig reducedMotion="user">
      <div className="container-page space-y-5 py-6 pb-28 sm:space-y-6 sm:py-8 lg:pb-12">
        {/* Header */}
        <motion.header
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.38, ease: EASE_OUT }}
          className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between"
        >
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2">
              <span className="size-1.5 rounded-full bg-[#F5C242]" aria-hidden="true" />
              <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#B8890D] dark:text-[#F5C242]">
                Kepuasan Pelanggan
              </span>
            </div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-[#141A21] sm:text-3xl dark:text-white">
              Ulasan & Rating Pembeli
            </h1>
            <p className="max-w-xl text-sm text-slate-500 dark:text-slate-400">
              Pantau penilaian, masukan, dan tag kepuasan pelanggan dari pesanan yang telah
              selesai.
            </p>
          </div>

          <motion.button
            type="button"
            whileTap={{ scale: 0.96 }}
            disabled={refreshing}
            onClick={() => fetchReviews(true)}
            aria-label="Muat ulang ulasan pembeli"
            className="inline-flex h-10 w-fit cursor-pointer items-center gap-2 rounded-full border border-black/[0.08] bg-white px-4 text-xs font-semibold text-[#141A21] transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#F7F8FA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C242]/60 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-y-0 dark:border-white/[0.08] dark:bg-[#141B22] dark:text-white dark:hover:bg-[#1E2732]"
          >
            <RefreshCw className={`size-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>{refreshing ? 'Memuat…' : 'Muat Ulang'}</span>
          </motion.button>
        </motion.header>

        {/* Error Banner */}
        <AnimatePresence>
          {error && (
            <motion.div
              key="error-banner"
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.22, ease: EASE_OUT }}
              role="alert"
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-500/20 bg-rose-500/[0.08] px-4 py-3 text-sm text-rose-700 dark:border-rose-400/20 dark:bg-rose-500/10 dark:text-rose-300"
            >
              <div className="flex items-center gap-2.5">
                <AlertCircle className="size-4 shrink-0" />
                <span>{error}</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => fetchReviews(true)}
                  className="cursor-pointer rounded-full border border-rose-500/30 bg-white px-3 py-1 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-50 dark:border-rose-400/30 dark:bg-[#1E2732] dark:text-rose-300 dark:hover:bg-rose-500/20"
                >
                  Coba lagi
                </button>
                <button
                  type="button"
                  onClick={() => setError(null)}
                  aria-label="Tutup pesan error"
                  className="grid size-7 cursor-pointer place-items-center rounded-full text-rose-700 transition-colors hover:bg-rose-500/15 dark:text-rose-300"
                >
                  <X className="size-3.5" />
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Overview KPI + Distribution */}
        <section
          aria-label="Ringkasan rating dan ulasan"
          className="grid grid-cols-1 gap-4 lg:grid-cols-12"
        >
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:col-span-7">
            <KpiCard
              index={0}
              label="Rata-Rata Rating"
              value={stats.avg.toFixed(1)}
              suffix="/ 5.0"
              valueKey={`avg-${stats.avg.toFixed(1)}`}
              helper={`Dari ${stats.validRatingCount} penilaian`}
              icon={Star}
              tone="accent"
            />
            <KpiCard
              index={1}
              label="Total Ulasan"
              value={String(stats.total)}
              valueKey={`tot-${stats.total}`}
              helper="Ulasan pesanan selesai"
              icon={MessageSquareText}
              tone="info"
            />
            <KpiCard
              index={2}
              label="Perlu Perhatian"
              value={String(stats.lowCount)}
              valueKey={`low-${stats.lowCount}`}
              helper={
                ratingFilter === 'low'
                  ? 'Filter ≤ 3★ aktif · klik reset'
                  : 'Rating ≤ 3★ · klik filter'
              }
              icon={AlertTriangle}
              tone={stats.lowCount > 0 ? 'danger' : 'success'}
              onClick={handleToggleLowFilter}
              active={ratingFilter === 'low'}
            />
            <KpiCard
              index={3}
              label="Ada Komentar"
              value={String(stats.withCommentCount)}
              valueKey={`cmt-${stats.withCommentCount}`}
              helper={`${stats.commentPct}% menyertakan teks`}
              icon={MessageSquare}
              tone="success"
            />
          </div>

          <div className="lg:col-span-5">
            <RatingDistributionPanel
              total={stats.total}
              starCounts={stats.starCounts}
              activeFilter={ratingFilter}
              onSelectStar={handleToggleStarFromBar}
            />
          </div>
        </section>

        {/* Filter Panel */}
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.38, delay: 0.18, ease: EASE_OUT }}
          aria-label="Filter ulasan pembeli"
          className="space-y-4 rounded-3xl border border-black/[0.06] bg-white p-4 sm:p-5 dark:border-white/[0.08] dark:bg-[#141B22]"
        >
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
            {/* Search */}
            <div className="lg:col-span-6">
              <label htmlFor={searchId} className="sr-only">
                Cari nama pelanggan, kode pesanan, komentar, atau tag
              </label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
                <input
                  id={searchId}
                  type="text"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Cari nama pelanggan, kode pesanan, komentar, atau tag…"
                  className="h-10 w-full rounded-2xl border border-black/[0.06] bg-[#F7F8FA] pl-10 pr-9 text-xs text-[#141A21] outline-none transition-colors placeholder:text-slate-400 focus:border-[#F5C242] focus:ring-2 focus:ring-[#F5C242]/20 sm:text-sm dark:border-white/[0.08] dark:bg-[#171F28] dark:text-white dark:placeholder:text-slate-500 dark:focus:border-[#F5C242] dark:focus:ring-[#F5C242]/20"
                />
                <AnimatePresence>
                  {query.length > 0 && (
                    <motion.button
                      key="clear-search"
                      type="button"
                      initial={{ opacity: 0, scale: 0.75 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.75 }}
                      transition={{ duration: 0.14 }}
                      onClick={() => {
                        setQuery('');
                        setPage(1);
                      }}
                      aria-label="Hapus pencarian"
                      className="absolute right-2.5 top-1/2 grid size-6 -translate-y-1/2 cursor-pointer place-items-center rounded-full text-slate-400 transition-colors hover:bg-black/[0.06] hover:text-[#141A21] dark:text-slate-500 dark:hover:bg-white/[0.08] dark:hover:text-white"
                    >
                      <X className="size-3.5" />
                    </motion.button>
                  )}
                </AnimatePresence>
              </div>
            </div>

            {/* Sort */}
            <div className="lg:col-span-3">
              <label htmlFor={sortId} className="sr-only">
                Urutkan ulasan
              </label>
              <select
                id={sortId}
                value={sortBy}
                onChange={(e) => {
                  setSortBy(e.target.value as SortOption);
                  setPage(1);
                }}
                className="h-10 w-full cursor-pointer rounded-2xl border border-black/[0.06] bg-[#F7F8FA] px-3.5 text-xs font-medium text-[#141A21] outline-none transition-colors [color-scheme:light] focus:border-[#F5C242] focus:ring-2 focus:ring-[#F5C242]/20 sm:text-sm dark:border-white/[0.08] dark:bg-[#171F28] dark:text-white dark:[color-scheme:dark] dark:focus:border-[#F5C242] dark:focus:ring-[#F5C242]/20"
              >
                {SORT_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    Urutkan: {opt.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Comment Toggle */}
            <div className="flex items-center lg:col-span-3">
              <div className="inline-flex h-10 w-full items-center gap-1 rounded-full border border-black/[0.06] bg-[#F7F8FA] p-1 dark:border-white/[0.08] dark:bg-[#0F1419]">
                {COMMENT_FILTERS.map((cf) => {
                  const active = commentFilter === cf.id;
                  const count = commentCounts[cf.id];
                  return (
                    <button
                      key={cf.id}
                      type="button"
                      onClick={() => {
                        setCommentFilter(cf.id);
                        setPage(1);
                      }}
                      className={`relative inline-flex h-full flex-1 cursor-pointer items-center justify-center gap-1 rounded-full px-2.5 text-[11px] font-semibold whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C242]/60 ${
                        active
                          ? 'text-[#141A21] dark:text-white'
                          : 'text-slate-500 hover:text-[#141A21] dark:text-slate-400 dark:hover:text-white'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="reviews-comment-filter"
                          transition={PILL_SPRING}
                          className="absolute inset-0 rounded-full border border-black/[0.06] bg-white dark:border-white/[0.1] dark:bg-[#1E2732]"
                        />
                      )}
                      <span className="relative z-10">{cf.label}</span>
                      <span className="relative z-10 font-mono text-[10px] font-bold tabular-nums opacity-70">
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Star Filter Pills + Reset */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-black/[0.06] pt-3 dark:border-white/[0.08]">
            <div className="-mx-1 max-w-full overflow-x-auto px-1 pb-0.5">
              <div className="inline-flex min-w-max items-center gap-1.5 rounded-full border border-black/[0.06] bg-[#F7F8FA] p-1 dark:border-white/[0.08] dark:bg-[#0F1419]">
                {RATING_TABS.map((tab) => {
                  const active = ratingFilter === tab.value;
                  const count = ratingTabCounts[String(tab.value)] ?? 0;
                  const isNumeric = typeof tab.value === 'number';
                  return (
                    <button
                      key={String(tab.value)}
                      type="button"
                      onClick={() => {
                        setRatingFilter(tab.value);
                        setPage(1);
                      }}
                      className={`relative inline-flex cursor-pointer items-center gap-1 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C242]/60 ${
                        active
                          ? 'text-[#141A21]'
                          : 'text-slate-600 hover:text-[#141A21] dark:text-slate-400 dark:hover:text-white'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="reviews-rating-filter"
                          transition={PILL_SPRING}
                          className="absolute inset-0 rounded-full bg-[#F5C242]"
                        />
                      )}
                      <span className="relative z-10 inline-flex items-center gap-1">
                        <span>{tab.label}</span>
                        {(isNumeric || tab.value === 'low') && (
                          <Star
                            aria-hidden="true"
                            className={`size-3 ${
                              active
                                ? 'fill-[#141A21] text-[#141A21]'
                                : tab.value === 'low'
                                  ? 'fill-rose-500 text-rose-500 dark:fill-rose-400 dark:text-rose-400'
                                  : 'fill-[#F5C242] text-[#D9A621] dark:text-[#F5C242]'
                            }`}
                          />
                        )}
                      </span>
                      <span
                        className={`relative z-10 rounded-full px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums leading-none ${
                          active
                            ? 'bg-[#141A21]/12 text-[#141A21]'
                            : 'bg-black/[0.06] text-slate-600 dark:bg-white/[0.08] dark:text-slate-300'
                        }`}
                      >
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <AnimatePresence>
              {hasActiveFilter && (
                <motion.button
                  key="reset-filter"
                  type="button"
                  initial={{ opacity: 0, scale: 0.92 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.92 }}
                  whileTap={{ scale: 0.96 }}
                  transition={{ duration: 0.16, ease: EASE_OUT }}
                  onClick={handleResetFilters}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-black/[0.08] bg-[#F7F8FA] px-3 py-1.5 text-xs font-semibold text-slate-600 transition-colors hover:text-[#141A21] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C242]/60 dark:border-white/[0.08] dark:bg-[#171F28] dark:text-slate-300 dark:hover:text-white"
                >
                  <RotateCcw className="size-3.5" />
                  <span>Reset</span>
                </motion.button>
              )}
            </AnimatePresence>
          </div>

          {/* Popular Tags (shown only when tags exist) */}
          {popularTags.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 border-t border-black/[0.06] pt-3 dark:border-white/[0.08]">
              <span className="mr-1 inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400">
                <Tag className="size-3" />
                <span>Tag:</span>
              </span>
              {popularTags.map(({ tag, count }) => {
                const active = tagFilter === tag;
                return (
                  <motion.button
                    key={tag}
                    type="button"
                    whileTap={{ scale: 0.95 }}
                    onClick={() => handleToggleTag(tag)}
                    aria-pressed={active}
                    className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C242]/60 ${
                      active
                        ? 'border-[#F5C242] bg-[#F5C242] font-semibold text-[#141A21]'
                        : 'border-black/[0.06] bg-[#F7F8FA] text-slate-600 hover:border-black/[0.12] hover:text-[#141A21] dark:border-white/[0.08] dark:bg-[#171F28] dark:text-slate-300 dark:hover:border-white/[0.16] dark:hover:text-white'
                    }`}
                  >
                    <span>{tag}</span>
                    <span
                      className={`font-mono text-[10px] font-bold tabular-nums ${
                        active ? 'text-[#141A21]/75' : 'text-slate-400 dark:text-slate-500'
                      }`}
                    >
                      {count}
                    </span>
                  </motion.button>
                );
              })}
            </div>
          )}
        </motion.section>

        {/* Reviews List Panel */}
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.38, delay: 0.22, ease: EASE_OUT }}
          aria-label="Daftar ulasan pembeli"
          className="overflow-hidden rounded-3xl border border-black/[0.06] bg-white dark:border-white/[0.08] dark:bg-[#141B22]"
        >
          {/* Meta Header */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-black/[0.06] px-4 py-3 sm:px-5 dark:border-white/[0.08]">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {filtered.length > 0 ? (
                <>
                  Menampilkan{' '}
                  <span className="font-mono font-semibold tabular-nums text-[#141A21] dark:text-white">
                    {rangeStart}–{rangeEnd}
                  </span>{' '}
                  dari{' '}
                  <span className="font-mono font-semibold tabular-nums text-[#141A21] dark:text-white">
                    {filtered.length}
                  </span>{' '}
                  ulasan
                </>
              ) : (
                <span>0 ulasan ditampilkan</span>
              )}
            </p>
            <p className="truncate text-[11px] font-medium text-slate-500 dark:text-slate-400">
              {filterSummary}
            </p>
          </div>

          <AnimatePresence mode="wait">
            {filtered.length === 0 ? (
              <motion.div
                key={contentViewKey}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.22, ease: EASE_OUT }}
                className="flex flex-col items-center justify-center px-6 py-14 text-center"
              >
                <span className="grid size-12 place-items-center rounded-2xl bg-[#F7F8FA] text-slate-400 dark:bg-[#171F28] dark:text-slate-500">
                  <Star className="size-6" />
                </span>
                <p className="mt-4 font-display text-base font-bold tracking-tight text-[#141A21] dark:text-white">
                  {reviews.length === 0
                    ? 'Belum ada ulasan masuk'
                    : 'Tidak ada ulasan yang cocok'}
                </p>
                <p className="mt-1 max-w-sm text-xs text-slate-500 sm:text-sm dark:text-slate-400">
                  {reviews.length === 0
                    ? 'Ulasan pembeli dari pesanan yang sudah selesai akan otomatis tampil di sini.'
                    : 'Coba ubah kata kunci pencarian, pilihan rating, filter komentar, atau tag.'}
                </p>
                {hasActiveFilter && (
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.97 }}
                    onClick={handleResetFilters}
                    className="mt-5 inline-flex cursor-pointer items-center gap-2 rounded-full border border-black/[0.08] bg-[#F7F8FA] px-4 py-2 text-xs font-semibold text-[#141A21] transition-colors hover:bg-[#ECEFF3] dark:border-white/[0.08] dark:bg-[#1E2732] dark:text-white dark:hover:bg-[#263140]"
                  >
                    <RotateCcw className="size-3.5" />
                    <span>Reset semua filter</span>
                  </motion.button>
                )}
              </motion.div>
            ) : (
              <motion.div
                key={contentViewKey}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.2, ease: EASE_OUT }}
                className="grid grid-cols-1 gap-3.5 p-4 sm:gap-4 sm:p-5 md:grid-cols-2"
              >
                {paginatedReviews.map((rev, idx) => (
                  <ReviewCard
                    key={rev.id}
                    review={rev}
                    customerName={namesMap[rev.user_id] || 'Pelanggan'}
                    index={idx}
                    copiedCode={copiedCode}
                    activeTag={tagFilter}
                    onCopy={handleCopyCode}
                    onToggleTag={handleToggleTag}
                  />
                ))}
              </motion.div>
            )}
          </AnimatePresence>

          {/* Pagination (only when items exceed smallest page size) */}
          {filtered.length > PAGE_SIZE_OPTIONS[0] && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.25 }}
              transition={{ duration: 0.28, ease: EASE_OUT }}
              className="flex flex-wrap items-center justify-between gap-3 border-t border-black/[0.06] bg-[#F7F8FA]/60 px-4 py-3 sm:px-5 dark:border-white/[0.08] dark:bg-[#171F28]/60"
            >
              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <label htmlFor={pageSizeId}>Ulasan per halaman:</label>
                <select
                  id={pageSizeId}
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value));
                    setPage(1);
                  }}
                  className="h-8 cursor-pointer rounded-full border border-black/[0.08] bg-white px-2.5 font-mono text-xs font-semibold tabular-nums text-[#141A21] outline-none [color-scheme:light] focus:border-[#F5C242] dark:border-white/[0.08] dark:bg-[#1E2732] dark:text-white dark:[color-scheme:dark]"
                >
                  {PAGE_SIZE_OPTIONS.map((size) => (
                    <option key={size} value={size}>
                      {size}
                    </option>
                  ))}
                </select>
              </div>

              {totalPages > 1 && (
                <div className="flex items-center gap-2">
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.96 }}
                    disabled={safePage <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="group inline-flex h-8 cursor-pointer items-center gap-1 rounded-full border border-black/[0.08] bg-white px-3 text-xs font-semibold text-[#141A21] transition-colors hover:bg-[#F7F8FA] disabled:cursor-not-allowed disabled:opacity-40 dark:border-white/[0.08] dark:bg-[#1E2732] dark:text-white dark:hover:bg-[#263140]"
                  >
                    <ChevronLeft className="size-3.5 transition-transform group-hover:-translate-x-0.5" />
                    <span className="hidden sm:inline">Sebelumnya</span>
                  </motion.button>

                  <span className="min-w-[68px] text-center font-mono text-xs font-semibold tabular-nums text-slate-600 dark:text-slate-300">
                    {safePage} / {totalPages}
                  </span>

                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.96 }}
                    disabled={safePage >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="group inline-flex h-8 cursor-pointer items-center gap-1 rounded-full border border-black/[0.08] bg-white px-3 text-xs font-semibold text-[#141A21] transition-colors hover:bg-[#F7F8FA] disabled:cursor-not-allowed disabled:opacity-40 dark:border-white/[0.08] dark:bg-[#1E2732] dark:text-white dark:hover:bg-[#263140]"
                  >
                    <span className="hidden sm:inline">Berikutnya</span>
                    <ChevronRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
                  </motion.button>
                </div>
              )}
            </motion.div>
          )}
        </motion.section>
      </div>
    </MotionConfig>
  );
}