'use client';

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ComponentType,
  type FormEvent,
} from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import {
  AlertCircle,
  ArrowUpDown,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Inbox,
  Loader2,
  MessageSquareText,
  RefreshCw,
  RotateCcw,
  Search,
  Tag,
  X,
  XCircle,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { useAuth } from '@/components/providers/AuthProvider';
import { useToast } from '@/components/providers/ToastProvider';
import {
  APPROVE_CHIPS,
  REJECT_CHIPS,
  type ProductRequest,
  type RequestStatus,
} from '@/lib/requestsAndReviews';

type FilterStatus = 'all' | RequestStatus;
type SortOption = 'newest' | 'oldest' | 'name_asc';

const EASE_OUT = [0.22, 1, 0.36, 1] as const;
const PILL_SPRING = { type: 'spring', stiffness: 460, damping: 36 } as const;
const PAGE_SIZE_OPTIONS = [12, 24, 48] as const;
const MIN_NOTE_LENGTH = 10;

const STATUS_TABS: ReadonlyArray<{ id: FilterStatus; label: string }> = [
  { id: 'all', label: 'Semua' },
  { id: 'pending', label: 'Menunggu' },
  { id: 'approved', label: 'Diterima' },
  { id: 'rejected', label: 'Ditolak' },
];

const SORT_OPTIONS: ReadonlyArray<{ value: SortOption; label: string }> = [
  { value: 'newest', label: 'Terbaru' },
  { value: 'oldest', label: 'Terlama' },
  { value: 'name_asc', label: 'Nama Barang (A–Z)' },
];

function getTimestamp(value: string | null | undefined): number {
  if (typeof value !== 'string' || !value.trim()) return 0;
  const ts = Date.parse(value);
  return Number.isFinite(ts) ? ts : 0;
}

function formatDateTime(value: string | null | undefined): string {
  if (!value || getTimestamp(value) === 0) return '-';
  try {
    return new Date(value).toLocaleString('id-ID', {
      dateStyle: 'medium',
      timeStyle: 'short',
    });
  } catch {
    return '-';
  }
}

function formatErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message.trim()) return err.message;
  if (typeof err === 'object' && err !== null && 'message' in err) {
    const msg = (err as { message?: unknown }).message;
    if (typeof msg === 'string' && msg.trim()) return msg;
  }
  return fallback;
}

function getStatusTabLabel(status: FilterStatus): string {
  const found = STATUS_TABS.find((tab) => tab.id === status);
  return found ? found.label : 'Semua';
}

function RequestsSkeleton() {
  return (
    <div
      className="container-page space-y-5 py-6 pb-28 sm:space-y-6 sm:py-8 lg:pb-12"
      aria-busy="true"
      aria-label="Memuat daftar request barang"
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2.5">
          <div className="h-3.5 w-36 animate-pulse rounded-full bg-slate-200 dark:bg-[#1E2732]" />
          <div className="h-8 w-64 animate-pulse rounded-xl bg-slate-200 dark:bg-[#1E2732]" />
          <div className="h-4 w-80 max-w-full animate-pulse rounded-lg bg-slate-200/80 dark:bg-[#171F28]" />
        </div>
        <div className="h-10 w-32 animate-pulse rounded-full bg-slate-200 dark:bg-[#1E2732]" />
      </div>

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {[0, 1, 2, 3].map((idx) => (
          <div
            key={idx}
            className="rounded-2xl border border-black/[0.06] bg-white p-4 dark:border-white/[0.08] dark:bg-[#141B22]"
          >
            <div className="flex items-start justify-between gap-2.5">
              <div className="space-y-2">
                <div className="h-3 w-20 animate-pulse rounded bg-slate-200 dark:bg-[#1E2732]" />
                <div className="h-7 w-14 animate-pulse rounded-lg bg-slate-200 dark:bg-[#1E2732]" />
                <div className="h-3 w-24 animate-pulse rounded bg-slate-200/70 dark:bg-[#171F28]" />
              </div>
              <div className="size-9 animate-pulse rounded-xl bg-slate-200 dark:bg-[#1E2732]" />
            </div>
          </div>
        ))}
      </div>

      <div className="space-y-4 rounded-3xl border border-black/[0.06] bg-white p-4 sm:p-5 dark:border-white/[0.08] dark:bg-[#141B22]">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
          <div className="h-10 animate-pulse rounded-2xl bg-[#F7F8FA] md:col-span-8 dark:bg-[#171F28]" />
          <div className="h-10 animate-pulse rounded-2xl bg-[#F7F8FA] md:col-span-4 dark:bg-[#171F28]" />
        </div>
        <div className="flex gap-2 overflow-hidden border-t border-black/[0.06] pt-3 dark:border-white/[0.08]">
          {[0, 1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="h-8 w-24 shrink-0 animate-pulse rounded-full bg-[#F7F8FA] dark:bg-[#171F28]"
            />
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
        {[0, 1, 2, 3].map((idx) => (
          <div
            key={idx}
            className="space-y-3 rounded-2xl border border-black/[0.06] bg-white p-4 sm:p-5 dark:border-white/[0.08] dark:bg-[#141B22]"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-2">
                <div className="h-4 w-44 animate-pulse rounded bg-slate-200 dark:bg-[#1E2732]" />
                <div className="h-3 w-28 animate-pulse rounded bg-slate-200/80 dark:bg-[#1E2732]" />
              </div>
              <div className="h-6 w-20 animate-pulse rounded-full bg-slate-200 dark:bg-[#1E2732]" />
            </div>
            <div className="h-10 animate-pulse rounded-xl bg-[#F7F8FA] dark:bg-[#171F28]" />
          </div>
        ))}
      </div>
    </div>
  );
}

interface KpiCardProps {
  label: string;
  value: number;
  helper: string;
  icon: ComponentType<{ className?: string }>;
  tone: 'accent' | 'warning' | 'success' | 'danger';
  index: number;
  active: boolean;
  onClick: () => void;
}

const KPI_ICON_TONES: Record<KpiCardProps['tone'], string> = {
  accent: 'bg-[#F5C242]/15 text-[#B8890D] dark:bg-[#F5C242]/15 dark:text-[#F5C242]',
  warning: 'bg-amber-500/12 text-amber-700 dark:bg-amber-400/12 dark:text-amber-300',
  success: 'bg-emerald-500/10 text-emerald-600 dark:bg-emerald-400/12 dark:text-emerald-300',
  danger: 'bg-rose-500/10 text-rose-600 dark:bg-rose-400/12 dark:text-rose-300',
};

function KpiCard({
  label,
  value,
  helper,
  icon: Icon,
  tone,
  index,
  active,
  onClick,
}: KpiCardProps) {
  return (
    <motion.button
      type="button"
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      whileTap={{ scale: 0.98 }}
      transition={{ duration: 0.36, delay: 0.04 + index * 0.04, ease: EASE_OUT }}
      onClick={onClick}
      aria-pressed={active}
      className={`w-full cursor-pointer rounded-2xl border p-4 text-left transition-all duration-200 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C242]/60 ${
        active
          ? 'border-[#F5C242] bg-[#F5C242]/[0.06] ring-2 ring-[#F5C242]/25 dark:border-[#F5C242] dark:bg-[#F5C242]/[0.08]'
          : 'border-black/[0.06] bg-white dark:border-white/[0.08] dark:bg-[#141B22]'
      }`}
    >
      <div className="flex items-start justify-between gap-2.5">
        <div className="min-w-0 space-y-1">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400">
            {label}
          </p>
          <motion.p
            key={`${label}-${value}`}
            initial={{ opacity: 0.45, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.22, ease: EASE_OUT }}
            className={`font-mono text-xl font-bold tabular-nums sm:text-2xl ${
              tone === 'accent'
                ? 'text-[#B8890D] dark:text-[#F5C242]'
                : 'text-[#141A21] dark:text-white'
            }`}
          >
            {value}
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
    </motion.button>
  );
}

function StatusBadge({ status }: { status: RequestStatus }) {
  if (status === 'pending') {
    return (
      <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-amber-500/25 bg-amber-500/12 px-2.5 py-0.5 text-[11px] font-bold text-amber-700 dark:border-amber-400/25 dark:bg-amber-400/12 dark:text-amber-300">
        <Clock className="size-3" />
        <span>Menunggu</span>
      </span>
    );
  }
  if (status === 'approved') {
    return (
      <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 dark:border-emerald-400/25 dark:bg-emerald-500/15 dark:text-emerald-300">
        <CheckCircle2 className="size-3" />
        <span>Diterima</span>
      </span>
    );
  }
  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-rose-500/25 bg-rose-500/10 px-2.5 py-0.5 text-[11px] font-bold text-rose-700 dark:border-rose-400/25 dark:bg-rose-500/15 dark:text-rose-300">
      <XCircle className="size-3" />
      <span>Ditolak</span>
    </span>
  );
}

interface RequestCardProps {
  req: ProductRequest;
  index: number;
  onDecide: (req: ProductRequest, nextStatus: 'approved' | 'rejected') => void;
}

function RequestCard({ req, index, onDecide }: RequestCardProps) {
  const isPending = req.status === 'pending';
  const isApproved = req.status === 'approved';
  const productName =
    typeof req.product_name === 'string' && req.product_name.trim()
      ? req.product_name.trim()
      : 'Produk Tanpa Nama';
  const category =
    typeof req.category === 'string' && req.category.trim() ? req.category.trim() : null;
  const notes = typeof req.notes === 'string' && req.notes.trim() ? req.notes.trim() : null;
  const adminNote =
    typeof req.admin_note === 'string' && req.admin_note.trim() ? req.admin_note.trim() : null;

  return (
    <motion.article
      layout="position"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.26, delay: Math.min(index * 0.03, 0.18), ease: EASE_OUT }}
      className={`flex h-full flex-col gap-3 rounded-2xl border p-4 transition-all duration-200 hover:-translate-y-0.5 sm:p-5 ${
        isPending
          ? 'border-[#F5C242]/30 bg-white hover:border-[#F5C242]/60 dark:border-[#F5C242]/25 dark:bg-[#171F28] dark:hover:border-[#F5C242]/45'
          : 'border-black/[0.06] bg-[#F7F8FA]/80 hover:border-black/[0.12] dark:border-white/[0.08] dark:bg-[#171F28] dark:hover:border-white/[0.16]'
      }`}
    >
      {/* Top Row */}
      <div className="flex flex-wrap items-start justify-between gap-2.5">
        <div className="min-w-0 flex-1 space-y-1.5">
          <h3 className="font-display text-sm font-bold leading-snug tracking-tight text-[#141A21] wrap-break-word sm:text-base dark:text-white">
            {productName}
          </h3>
          <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
            {category && (
              <span className="inline-flex items-center gap-1 rounded-full border border-black/[0.06] bg-[#F7F8FA] px-2 py-0.5 font-medium text-slate-600 dark:border-white/[0.08] dark:bg-[#1E2732] dark:text-slate-300">
                <Tag className="size-2.5 text-[#B8890D] dark:text-[#F5C242]" />
                <span>{category}</span>
              </span>
            )}
            <span className="inline-flex items-center gap-1">
              <Calendar className="size-3 shrink-0" />
              <span>{formatDateTime(req.created_at)}</span>
            </span>
          </div>
        </div>
        <StatusBadge status={req.status} />
      </div>

      {/* Customer Note */}
      {notes ? (
        <div className="rounded-xl border border-black/[0.05] bg-[#F7F8FA] px-3 py-2.5 text-xs leading-relaxed text-slate-600 wrap-break-word dark:border-white/[0.06] dark:bg-[#141B22] dark:text-slate-300">
          <span className="font-semibold text-[#141A21] dark:text-white">Catatan pelanggan: </span>
          {notes}
        </div>
      ) : (
        <p className="text-xs italic text-slate-400 dark:text-slate-500">
          Tidak ada catatan tambahan dari pelanggan.
        </p>
      )}

      {/* Admin Decision Note */}
      {adminNote && (
        <div
          className={`mt-auto flex items-start gap-2.5 rounded-xl border p-3 text-xs leading-relaxed ${
            isApproved
              ? 'border-emerald-500/25 bg-emerald-500/[0.08] text-emerald-900 dark:border-emerald-400/25 dark:bg-emerald-500/12 dark:text-emerald-200'
              : 'border-rose-500/25 bg-rose-500/[0.08] text-rose-900 dark:border-rose-400/25 dark:bg-rose-500/12 dark:text-rose-200'
          }`}
        >
          <MessageSquareText className="mt-0.5 size-4 shrink-0" />
          <div className="min-w-0 flex-1 wrap-break-word">
            <p className="font-bold">Catatan Keputusan Admin</p>
            <p className="mt-0.5">{adminNote}</p>
            {req.reviewed_at && (
              <p className="mt-1 text-[10px] opacity-75">
                Diputuskan: {formatDateTime(req.reviewed_at)}
              </p>
            )}
          </div>
        </div>
      )}

      {/* Pending Action Buttons */}
      {isPending && (
        <div className="mt-auto flex items-center gap-2 border-t border-black/[0.06] pt-3 dark:border-white/[0.08]">
          <motion.button
            type="button"
            whileTap={{ scale: 0.96 }}
            onClick={() => onDecide(req, 'approved')}
            className="inline-flex h-9 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-full bg-[#F5C242] px-4 text-xs font-bold text-[#141A21] transition-colors hover:bg-[#E8B32E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C242]/60"
          >
            <CheckCircle2 className="size-3.5" />
            <span>Terima</span>
          </motion.button>
          <motion.button
            type="button"
            whileTap={{ scale: 0.96 }}
            onClick={() => onDecide(req, 'rejected')}
            className="inline-flex h-9 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-full border border-rose-500/30 bg-rose-500/[0.07] px-4 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-600 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/40 dark:border-rose-400/30 dark:bg-rose-500/12 dark:text-rose-300 dark:hover:bg-rose-600 dark:hover:text-white"
          >
            <XCircle className="size-3.5" />
            <span>Tolak</span>
          </motion.button>
        </div>
      )}
    </motion.article>
  );
}

interface DecisionModalProps {
  request: ProductRequest;
  decision: 'approved' | 'rejected';
  adminNote: string;
  submitting: boolean;
  onChangeNote: (val: string) => void;
  onClose: () => void;
  onSubmit: (e: FormEvent) => void;
}

function DecisionModal({
  request,
  decision,
  adminNote,
  submitting,
  onChangeNote,
  onClose,
  onSubmit,
}: DecisionModalProps) {
  const titleId = useId();
  const noteId = useId();
  const isApprove = decision === 'approved';
  const chips = isApprove ? APPROVE_CHIPS : REJECT_CHIPS;
  const trimmedLen = adminNote.trim().length;
  const noteValid = trimmedLen >= MIN_NOTE_LENGTH;

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) onClose();
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [submitting, onClose]);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2, ease: EASE_OUT }}
      onClick={() => {
        if (!submitting) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F1419]/75 p-4 backdrop-blur-[2px]"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 10 }}
        transition={{ duration: 0.22, ease: EASE_OUT }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md overflow-hidden rounded-3xl border border-black/[0.08] bg-white p-5 sm:p-6 dark:border-white/[0.1] dark:bg-[#141B22]"
      >
        <div className="flex items-start justify-between gap-3 border-b border-black/[0.06] pb-3.5 dark:border-white/[0.08]">
          <div className="min-w-0 space-y-1">
            <div className="inline-flex items-center gap-2">
              <span
                className={`size-1.5 rounded-full ${isApprove ? 'bg-[#F5C242]' : 'bg-rose-500'}`}
                aria-hidden="true"
              />
              <span
                className={`text-[11px] font-semibold uppercase tracking-[0.16em] ${
                  isApprove
                    ? 'text-[#B8890D] dark:text-[#F5C242]'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {isApprove ? 'Konfirmasi Terima' : 'Konfirmasi Tolak'}
              </span>
            </div>
            <h2
              id={titleId}
              className="font-display text-base font-bold tracking-tight text-[#141A21] wrap-break-word dark:text-white"
            >
              {request.product_name}
            </h2>
          </div>

          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Tutup modal keputusan"
            className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-full border border-black/[0.06] bg-[#F7F8FA] text-slate-600 transition-colors hover:text-[#141A21] disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/[0.08] dark:bg-[#1E2732] dark:text-slate-300 dark:hover:text-white"
          >
            <X className="size-4" />
          </button>
        </div>

        <form onSubmit={onSubmit} className="mt-4 space-y-4">
          <div>
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400">
              Alasan Cepat
            </p>
            <div className="flex flex-wrap gap-1.5">
              {chips.map((chip) => {
                const selected = adminNote.trim() === chip.trim();
                return (
                  <motion.button
                    key={chip}
                    type="button"
                    whileTap={{ scale: 0.96 }}
                    onClick={() => onChangeNote(chip)}
                    className={`cursor-pointer rounded-full border px-3 py-1 text-left text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C242]/60 ${
                      selected
                        ? isApprove
                          ? 'border-[#F5C242] bg-[#F5C242] font-semibold text-[#141A21]'
                          : 'border-rose-500 bg-rose-600 font-semibold text-white'
                        : 'border-black/[0.06] bg-[#F7F8FA] text-slate-600 hover:border-black/[0.14] hover:text-[#141A21] dark:border-white/[0.08] dark:bg-[#171F28] dark:text-slate-300 dark:hover:border-white/[0.18] dark:hover:text-white'
                    }`}
                  >
                    {chip}
                  </motion.button>
                );
              })}
            </div>
          </div>

          <div>
            <label
              htmlFor={noteId}
              className="mb-1.5 block text-xs font-semibold text-[#141A21] dark:text-white"
            >
              Alasan Keputusan *{' '}
              <span className="font-normal text-slate-500 dark:text-slate-400">
                (wajib min. {MIN_NOTE_LENGTH} karakter)
              </span>
            </label>
            <textarea
              id={noteId}
              rows={3}
              value={adminNote}
              onChange={(e) => onChangeNote(e.target.value)}
              placeholder={`Jelaskan alasan kenapa request ini ${isApprove ? 'diterima' : 'ditolak'}…`}
              className="w-full resize-none rounded-2xl border border-black/[0.08] bg-[#F7F8FA] px-3.5 py-2.5 text-sm text-[#141A21] outline-none transition-colors placeholder:text-slate-400 focus:border-[#F5C242] focus:ring-2 focus:ring-[#F5C242]/20 dark:border-white/[0.08] dark:bg-[#171F28] dark:text-white dark:placeholder:text-slate-500 dark:focus:border-[#F5C242] dark:focus:ring-[#F5C242]/20"
            />
            <div className="mt-1.5 flex items-center justify-between text-[11px]">
              <span
                className={`font-medium ${
                  noteValid
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-amber-600 dark:text-amber-400'
                }`}
              >
                {noteValid ? 'Alasan siap dikirim' : 'Lengkapi alasan terlebih dahulu'}
              </span>
              <span className="font-mono font-semibold tabular-nums text-slate-500 dark:text-slate-400">
                {trimmedLen}/{MIN_NOTE_LENGTH}
              </span>
            </div>
          </div>

          <div className="flex flex-col-reverse gap-2 border-t border-black/[0.06] pt-3.5 sm:flex-row sm:justify-end dark:border-white/[0.08]">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="h-9 cursor-pointer rounded-full border border-black/[0.08] bg-white px-4 text-xs font-semibold text-[#141A21] transition-colors hover:bg-[#F7F8FA] disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/[0.08] dark:bg-[#1E2732] dark:text-white dark:hover:bg-[#263140]"
            >
              Batal
            </button>
            <motion.button
              type="submit"
              whileTap={{ scale: 0.97 }}
              disabled={submitting || !noteValid}
              className={`inline-flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-full px-5 text-xs font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
                isApprove
                  ? 'bg-[#F5C242] text-[#141A21] hover:bg-[#E8B32E]'
                  : 'bg-rose-600 text-white hover:bg-rose-700'
              }`}
            >
              {submitting ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : isApprove ? (
                <CheckCircle2 className="size-3.5" />
              ) : (
                <XCircle className="size-3.5" />
              )}
              <span>
                {submitting
                  ? 'Menyimpan…'
                  : `Konfirmasi ${isApprove ? 'Terima' : 'Tolak'}`}
              </span>
            </motion.button>
          </div>
        </form>
      </motion.div>
    </motion.div>
  );
}

export function AdminProductRequestsView() {
  const { user } = useAuth();
  const toast = useToast();
  const toastRef = useRef(toast);

  const [requests, setRequests] = useState<ProductRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<FilterStatus>('all');
  const [sortBy, setSortBy] = useState<SortOption>('newest');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(12);

  const [selected, setSelected] = useState<ProductRequest | null>(null);
  const [decision, setDecision] = useState<'approved' | 'rejected'>('approved');
  const [adminNote, setAdminNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const searchId = useId();
  const sortId = useId();
  const pageSizeId = useId();

  const mountedRef = useRef(true);
  const requestIdRef = useRef(0);

  useEffect(() => {
    toastRef.current = toast;
  }, [toast]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const loadRequests = useCallback(async (isRefresh: boolean) => {
    const reqId = ++requestIdRef.current;
    if (isRefresh) {
      setRefreshing(true);
    }
    setError(null);

    try {
      const supabase = createClient();
      const { data, error: fetchError } = await supabase
        .from('product_requests')
        .select('*')
        .order('created_at', { ascending: false });

      if (fetchError) throw fetchError;
      if (!mountedRef.current || reqId !== requestIdRef.current) return;
      setRequests(Array.isArray(data) ? (data as ProductRequest[]) : []);
    } catch (e) {
      if (!mountedRef.current || reqId !== requestIdRef.current) return;
      const msg = formatErrorMessage(e, 'Gagal memuat daftar request');
      setError(msg);
      toastRef.current.error(msg);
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
      await loadRequests(false);
    })();
    return () => {
      active = false;
    };
  }, [loadRequests]);

  const summary = useMemo(() => {
    let pending = 0;
    let approved = 0;
    let rejected = 0;
    for (const r of requests) {
      if (r.status === 'pending') pending += 1;
      else if (r.status === 'approved') approved += 1;
      else if (r.status === 'rejected') rejected += 1;
    }
    return { total: requests.length, pending, approved, rejected };
  }, [requests]);

  const matchesSearch = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return requests;
    return requests.filter((r) => {
      const name = (r.product_name ?? '').toLowerCase();
      const category = (r.category ?? '').toLowerCase();
      const notes = (r.notes ?? '').toLowerCase();
      const adminNoteText = (r.admin_note ?? '').toLowerCase();
      return (
        name.includes(q) ||
        category.includes(q) ||
        notes.includes(q) ||
        adminNoteText.includes(q)
      );
    });
  }, [requests, query]);

  const statusCounts = useMemo<Record<FilterStatus, number>>(() => {
    const counts: Record<FilterStatus, number> = {
      all: 0,
      pending: 0,
      approved: 0,
      rejected: 0,
    };
    for (const r of matchesSearch) {
      counts.all += 1;
      if (r.status === 'pending' || r.status === 'approved' || r.status === 'rejected') {
        counts[r.status] += 1;
      }
    }
    return counts;
  }, [matchesSearch]);

  const filtered = useMemo(() => {
    const list =
      filter === 'all' ? [...matchesSearch] : matchesSearch.filter((r) => r.status === filter);

    list.sort((a, b) => {
      if (sortBy === 'newest') {
        return getTimestamp(b.created_at) - getTimestamp(a.created_at);
      }
      if (sortBy === 'oldest') {
        return getTimestamp(a.created_at) - getTimestamp(b.created_at);
      }
      return (a.product_name ?? '').localeCompare(b.product_name ?? '', 'id');
    });

    return list;
  }, [matchesSearch, filter, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const startIndex = (safePage - 1) * pageSize;
  const paginatedRequests = useMemo(
    () => filtered.slice(startIndex, startIndex + pageSize),
    [filtered, startIndex, pageSize]
  );

  const hasActiveFilter = query.trim().length > 0 || filter !== 'all' || sortBy !== 'newest';

  const openDecisionModal = useCallback(
    (req: ProductRequest, nextStatus: 'approved' | 'rejected') => {
      setSelected(req);
      setDecision(nextStatus);
      setAdminNote('');
    },
    []
  );

  const closeDecisionModal = useCallback(() => {
    setSelected(null);
    setAdminNote('');
  }, []);

  const handleConfirmDecision = useCallback(
    async (e: FormEvent) => {
      e.preventDefault();
      if (!selected || !user) return;

      const cleanNote = adminNote.trim();
      if (cleanNote.length < MIN_NOTE_LENGTH) {
        toastRef.current.error(`Alasan keputusan wajib minimal ${MIN_NOTE_LENGTH} karakter`);
        return;
      }

      const reviewedAt = new Date().toISOString();
      setSubmitting(true);
      try {
        const supabase = createClient();
        const { error: updateError } = await supabase
          .from('product_requests')
          .update({
            status: decision,
            admin_note: cleanNote,
            reviewed_by: user.id,
            reviewed_at: reviewedAt,
          })
          .eq('id', selected.id);

        if (updateError) throw updateError;
        if (!mountedRef.current) return;

        setRequests((prev) =>
          prev.map((item) =>
            item.id === selected.id
              ? {
                  ...item,
                  status: decision,
                  admin_note: cleanNote,
                  reviewed_by: user.id,
                  reviewed_at: reviewedAt,
                }
              : item
          )
        );

        toastRef.current.success(
          decision === 'approved'
            ? 'Request diterima & alasan dikirim ke pelanggan'
            : 'Request ditolak & alasan dikirim ke pelanggan'
        );
        closeDecisionModal();
      } catch (err) {
        if (!mountedRef.current) return;
        toastRef.current.error(formatErrorMessage(err, 'Gagal menyimpan keputusan'));
      } finally {
        if (!mountedRef.current) return;
        setSubmitting(false);
      }
    },
    [selected, user, adminNote, decision, closeDecisionModal]
  );

  const handleToggleKpi = useCallback((next: FilterStatus) => {
    setFilter((prev) => (prev === next ? 'all' : next));
    setPage(1);
  }, []);

  const handleResetFilters = useCallback(() => {
    setQuery('');
    setFilter('all');
    setSortBy('newest');
    setPage(1);
  }, []);

  if (loading) {
    return <RequestsSkeleton />;
  }

  const rangeStart = filtered.length === 0 ? 0 : startIndex + 1;
  const rangeEnd = Math.min(startIndex + pageSize, filtered.length);
  const contentViewKey =
    filtered.length === 0 ? 'empty' : `${filter}-${sortBy}-${safePage}-${pageSize}`;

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
                Permintaan Pelanggan
              </span>
            </div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-[#141A21] sm:text-3xl dark:text-white">
              Request Barang
            </h1>
            <p className="max-w-xl text-sm text-slate-500 dark:text-slate-400">
              Tinjau permintaan stok barang baru dari pelanggan dan kirimkan keputusan beserta
              alasannya.
            </p>
          </div>

          <motion.button
            type="button"
            whileTap={{ scale: 0.96 }}
            disabled={refreshing}
            onClick={() => loadRequests(true)}
            aria-label="Muat ulang daftar request barang"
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
                  onClick={() => loadRequests(true)}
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

        {/* KPI Cards */}
        <section
          aria-label="Ringkasan status request barang"
          className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4"
        >
          <KpiCard
            index={0}
            label="Total Request"
            value={summary.total}
            helper={filter === 'all' ? 'Menampilkan semua status' : 'Klik untuk semua'}
            icon={Inbox}
            tone="accent"
            active={filter === 'all'}
            onClick={() => {
              setFilter('all');
              setPage(1);
            }}
          />
          <KpiCard
            index={1}
            label="Menunggu"
            value={summary.pending}
            helper="Perlu ditinjau admin"
            icon={Clock}
            tone="warning"
            active={filter === 'pending'}
            onClick={() => handleToggleKpi('pending')}
          />
          <KpiCard
            index={2}
            label="Diterima"
            value={summary.approved}
            helper="Siap diproses / restock"
            icon={CheckCircle2}
            tone="success"
            active={filter === 'approved'}
            onClick={() => handleToggleKpi('approved')}
          />
          <KpiCard
            index={3}
            label="Ditolak"
            value={summary.rejected}
            helper="Disertai alasan penolakan"
            icon={XCircle}
            tone="danger"
            active={filter === 'rejected'}
            onClick={() => handleToggleKpi('rejected')}
          />
        </section>

        {/* Filter Panel */}
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.38, delay: 0.16, ease: EASE_OUT }}
          aria-label="Pencarian dan filter request"
          className="space-y-3.5 rounded-3xl border border-black/[0.06] bg-white p-4 sm:p-5 dark:border-white/[0.08] dark:bg-[#141B22]"
        >
          <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
            {/* Search */}
            <div className="md:col-span-8">
              <label htmlFor={searchId} className="sr-only">
                Cari nama barang, kategori, atau catatan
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
                  placeholder="Cari nama barang, kategori, atau catatan…"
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
            <div className="md:col-span-4">
              <label htmlFor={sortId} className="sr-only">
                Urutkan daftar request
              </label>
              <div className="relative">
                <ArrowUpDown className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
                <select
                  id={sortId}
                  value={sortBy}
                  onChange={(e) => {
                    setSortBy(e.target.value as SortOption);
                    setPage(1);
                  }}
                  className="h-10 w-full cursor-pointer rounded-2xl border border-black/[0.06] bg-[#F7F8FA] pl-10 pr-3 text-xs font-medium text-[#141A21] outline-none transition-colors [color-scheme:light] focus:border-[#F5C242] focus:ring-2 focus:ring-[#F5C242]/20 sm:text-sm dark:border-white/[0.08] dark:bg-[#171F28] dark:text-white dark:[color-scheme:dark] dark:focus:border-[#F5C242] dark:focus:ring-[#F5C242]/20"
                >
                  {SORT_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Status Filter Pills + Reset */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-black/[0.06] pt-3 dark:border-white/[0.08]">
            <div className="-mx-1 max-w-full overflow-x-auto px-1 pb-0.5">
              <div className="inline-flex min-w-max items-center gap-1 rounded-full border border-black/[0.06] bg-[#F7F8FA] p-1 dark:border-white/[0.08] dark:bg-[#0F1419]">
                {STATUS_TABS.map((tab) => {
                  const active = filter === tab.id;
                  const count = statusCounts[tab.id];
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        setFilter(tab.id);
                        setPage(1);
                      }}
                      className={`relative inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C242]/60 ${
                        active
                          ? 'text-[#141A21]'
                          : 'text-slate-600 hover:text-[#141A21] dark:text-slate-400 dark:hover:text-white'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="requests-status-pill"
                          transition={PILL_SPRING}
                          className="absolute inset-0 rounded-full bg-[#F5C242]"
                        />
                      )}
                      <span className="relative z-10 whitespace-nowrap">{tab.label}</span>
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
        </motion.section>

        {/* List Panel */}
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.38, delay: 0.22, ease: EASE_OUT }}
          aria-label="Daftar request barang"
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
                  request
                </>
              ) : (
                <span>0 request ditampilkan</span>
              )}
            </p>
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Status: {getStatusTabLabel(filter)}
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
                  <Inbox className="size-6" />
                </span>
                <p className="mt-4 font-display text-base font-bold tracking-tight text-[#141A21] dark:text-white">
                  {summary.total === 0
                    ? 'Belum ada request barang'
                    : 'Tidak ada request yang cocok'}
                </p>
                <p className="mt-1 max-w-sm text-xs text-slate-500 sm:text-sm dark:text-slate-400">
                  {summary.total === 0
                    ? 'Permintaan barang baru dari pelanggan akan otomatis muncul di sini.'
                    : 'Coba ubah kata kunci pencarian atau pilih status filter lain.'}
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
                {paginatedRequests.map((req, idx) => (
                  <RequestCard
                    key={req.id}
                    req={req}
                    index={idx}
                    onDecide={openDecisionModal}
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
                <label htmlFor={pageSizeId}>Request per halaman:</label>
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

        {/* Modal Konfirmasi Keputusan */}
        <AnimatePresence>
          {selected && (
            <DecisionModal
              key={`${selected.id}-${decision}`}
              request={selected}
              decision={decision}
              adminNote={adminNote}
              submitting={submitting}
              onChangeNote={setAdminNote}
              onClose={closeDecisionModal}
              onSubmit={handleConfirmDecision}
            />
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}