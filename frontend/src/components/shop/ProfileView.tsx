'use client';

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type ComponentType,
  type FormEvent,
  type ReactNode,
} from 'react';
import Link from 'next/link';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import {
  AlertCircle,
  ArrowRight,
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Heart,
  Loader2,
  Lock,
  LogOut,
  Mail,
  MapPin,
  Package,
  Pencil,
  Phone,
  Repeat,
  Save,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Trash2,
  User,
  Wallet,
  X,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { compressImage } from '@/lib/image';
import { ORDER_STATUS } from '@/lib/constants';
import { formatDate, formatRupiah, orderCode } from '@/lib/format';
import { useAuth } from '@/components/providers/AuthProvider';
import { useToast } from '@/components/providers/ToastProvider';
import type { OrderStatus } from '@/lib/types';

const AVATAR_BUCKET = 'avatars';
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_AVATAR_BYTES = 10 * 1024 * 1024;
const EASE_OUT = [0.22, 1, 0.36, 1] as const;

const DONE_STATUSES = new Set([
  'completed',
  'selesai',
  'done',
  'delivered',
  'terkirim',
]);
const CANCELLED_STATUSES = new Set([
  'cancelled',
  'canceled',
  'dibatalkan',
  'ditolak',
  'rejected',
  'expired',
  'kadaluarsa',
]);

type ProfileTab = 'profil' | 'aktivitas';
type FieldKey = 'fullName' | 'phone' | 'address';
type CopyKey = 'email' | 'phone' | 'address';

interface ProfileDraft {
  fullName: string;
  phone: string;
  address: string;
}

interface FieldErrors {
  fullName?: string;
  phone?: string;
  address?: string;
}

interface FieldDiff {
  key: FieldKey;
  label: string;
  before: string;
  after: string;
}

interface ProfilePayload {
  full_name: string;
  phone: string | null;
  address: string | null;
}

interface OrderSummaryRow {
  id: string | number;
  status: string;
  total_amount: number | string | null;
  created_at: string;
}

interface OrderStats {
  totalOrders: number;
  activeOrders: number;
  totalSpent: number;
  latestOrder: OrderSummaryRow | null;
}

type ModalState =
  | { type: 'none' }
  | { type: 'save-profile'; changes: FieldDiff[]; payload: ProfilePayload }
  | { type: 'discard-edit' }
  | { type: 'confirm-avatar'; file: File; previewUrl: string }
  | { type: 'remove-avatar' }
  | { type: 'logout' };

interface QuickShortcut {
  href: string;
  title: string;
  desc: string;
  icon: ComponentType<{ className?: string; strokeWidth?: number }>;
}

const SHORTCUTS: QuickShortcut[] = [
  {
    href: '/orders',
    title: 'Pesanan Saya',
    desc: 'Pantau status & riwayat belanja',
    icon: Package,
  },
  {
    href: '/favorit',
    title: 'Favorit Saya',
    desc: 'Produk pilihan yang disimpan',
    icon: Heart,
  },
  {
    href: '/beli-lagi',
    title: 'Beli Lagi',
    desc: 'Pesan ulang kebutuhan langganan',
    icon: Repeat,
  },
  {
    href: '/pengaturan',
    title: 'Pengaturan',
    desc: 'Atur notifikasi & preferensi',
    icon: Settings,
  },
];

function getInitials(name: string): string {
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean);
  const first = parts[0] ?? '';
  const second = parts[1] ?? '';
  if (!first) return 'P';
  if (!second) return first.slice(0, 2).toUpperCase();
  return `${first.charAt(0)}${second.charAt(0)}`.toUpperCase();
}

function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function safeFormatDate(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const ts = new Date(iso).getTime();
  if (!Number.isFinite(ts)) return null;
  return formatDate(iso);
}

function validateDraft(draft: ProfileDraft): FieldErrors {
  const errors: FieldErrors = {};
  const cleanName = draft.fullName.trim();
  const cleanPhone = draft.phone.trim();
  const cleanAddress = draft.address.trim();

  if (!cleanName) {
    errors.fullName = 'Nama lengkap wajib diisi.';
  } else if (cleanName.length < 2) {
    errors.fullName = 'Nama lengkap minimal 2 karakter.';
  } else if (cleanName.length > 100) {
    errors.fullName = 'Nama lengkap maksimal 100 karakter.';
  } else if (!/\p{L}/u.test(cleanName)) {
    errors.fullName = 'Nama lengkap harus memuat huruf.';
  }

  if (cleanPhone) {
    const digits = cleanPhone.replace(/\D/g, '');
    if (cleanPhone.length > 20) {
      errors.phone = 'Nomor HP maksimal 20 karakter.';
    } else if (!/^[0-9+\s()-]+$/.test(cleanPhone)) {
      errors.phone = 'Gunakan hanya angka, +, spasi, tanda hubung, atau kurung.';
    } else if (digits.length < 8 || digits.length > 15) {
      errors.phone = 'Nomor HP harus terdiri dari 8 sampai 15 digit.';
    }
  }

  if (cleanAddress) {
    if (cleanAddress.length < 10) {
      errors.address = 'Alamat lengkap minimal 10 karakter agar mudah diantar.';
    } else if (cleanAddress.length > 500) {
      errors.address = 'Alamat maksimal 500 karakter.';
    }
  }

  return errors;
}

function computeDiffs(baseline: ProfileDraft, draft: ProfileDraft): FieldDiff[] {
  const diffs: FieldDiff[] = [];
  const nextName = draft.fullName.trim();
  const nextPhone = draft.phone.trim();
  const nextAddress = draft.address.trim();

  if (nextName !== baseline.fullName.trim()) {
    diffs.push({
      key: 'fullName',
      label: 'Nama Lengkap',
      before: baseline.fullName.trim() || 'Kosong',
      after: nextName || 'Kosong',
    });
  }
  if (nextPhone !== baseline.phone.trim()) {
    diffs.push({
      key: 'phone',
      label: 'Nomor WhatsApp / HP',
      before: baseline.phone.trim() || 'Kosong',
      after: nextPhone || 'Kosong',
    });
  }
  if (nextAddress !== baseline.address.trim()) {
    diffs.push({
      key: 'address',
      label: 'Alamat Pengiriman',
      before: baseline.address.trim() || 'Kosong',
      after: nextAddress || 'Kosong',
    });
  }
  return diffs;
}

function ProfileSkeleton() {
  return (
    <section
      aria-label="Memuat profil"
      aria-busy="true"
      className="container-page pb-28 pt-2 sm:pt-4 lg:pb-12"
    >
      <div className="mx-auto grid max-w-5xl grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="animate-pulse rounded-3xl border border-black/[0.06] bg-white p-6 dark:border-white/[0.08] dark:bg-[#141B22] lg:col-span-4">
          <div className="flex flex-col items-center gap-3">
            <div className="size-20 rounded-full bg-black/[0.06] dark:bg-white/[0.08]" />
            <div className="h-4 w-36 rounded-full bg-black/[0.06] dark:bg-white/[0.08]" />
            <div className="h-3 w-48 rounded-full bg-black/[0.05] dark:bg-white/[0.06]" />
          </div>
          <div className="mt-6 space-y-2.5 border-t border-black/[0.06] pt-5 dark:border-white/[0.08]">
            <div className="h-2 w-full rounded-full bg-black/[0.06] dark:bg-white/[0.08]" />
            <div className="grid grid-cols-2 gap-2 pt-2">
              <div className="h-8 rounded-xl bg-black/[0.05] dark:bg-white/[0.06]" />
              <div className="h-8 rounded-xl bg-black/[0.05] dark:bg-white/[0.06]" />
            </div>
          </div>
        </div>

        <div className="space-y-4 lg:col-span-8">
          <div className="h-11 w-64 animate-pulse rounded-full bg-black/[0.05] dark:bg-white/[0.06]" />
          <div className="animate-pulse space-y-4 rounded-3xl border border-black/[0.06] bg-white p-6 dark:border-white/[0.08] dark:bg-[#141B22]">
            <div className="h-5 w-44 rounded-full bg-black/[0.06] dark:bg-white/[0.08]" />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="h-20 rounded-2xl bg-black/[0.05] dark:bg-white/[0.06]" />
              <div className="h-20 rounded-2xl bg-black/[0.05] dark:bg-white/[0.06]" />
            </div>
            <div className="h-24 rounded-2xl bg-black/[0.05] dark:bg-white/[0.06]" />
          </div>
        </div>
      </div>
    </section>
  );
}

interface ConfirmDialogProps {
  open: boolean;
  tone: 'accent' | 'danger' | 'neutral';
  icon: ReactNode;
  eyebrow: string;
  title: string;
  description: string;
  confirmLabel: string;
  busyLabel: string;
  cancelLabel?: string;
  busy: boolean;
  error: string | null;
  children?: ReactNode;
  onCancel: () => void;
  onConfirm: () => void;
}

function ConfirmDialog({
  open,
  tone,
  icon,
  eyebrow,
  title,
  description,
  confirmLabel,
  busyLabel,
  cancelLabel = 'Batal',
  busy,
  error,
  children,
  onCancel,
  onConfirm,
}: ConfirmDialogProps) {
  const titleId = useId();
  const descId = useId();
  const cancelRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const raf = window.requestAnimationFrame(() => {
      cancelRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(raf);
  }, [open]);

  const iconToneClass =
    tone === 'danger'
      ? 'border-rose-500/20 bg-rose-50 text-rose-600 dark:border-rose-500/25 dark:bg-rose-500/10 dark:text-rose-400'
      : tone === 'accent'
        ? 'border-[#F5C242]/35 bg-[#F5C242]/15 text-[#B8890D] dark:border-[#F5C242]/30 dark:bg-[#F5C242]/15 dark:text-[#F5C242]'
        : 'border-black/[0.08] bg-[#F7F8FA] text-[#141A21] dark:border-white/[0.1] dark:bg-[#171F28] dark:text-white';

  const confirmBtnClass =
    tone === 'danger'
      ? 'bg-rose-600 text-white hover:bg-rose-700 dark:bg-rose-600 dark:hover:bg-rose-500'
      : 'bg-[#F5C242] text-[#141A21] hover:bg-[#E8B32E]';

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="profile-confirm-overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18, ease: EASE_OUT }}
          onClick={() => {
            if (!busy) onCancel();
          }}
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
        >
          <motion.div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby={titleId}
            aria-describedby={descId}
            initial={{ opacity: 0, y: 12, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.97 }}
            transition={{ duration: 0.22, ease: EASE_OUT }}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[calc(100dvh-2rem)] w-full max-w-md overflow-y-auto rounded-3xl border border-black/[0.08] bg-white p-6 shadow-[0_24px_60px_-20px_rgba(20,26,33,0.35)] dark:border-white/[0.08] dark:bg-[#141B22] dark:shadow-[0_28px_64px_-20px_rgba(0,0,0,0.72)]"
          >
            <div className="mb-4 flex items-start justify-between gap-3">
              <div
                className={`flex size-11 shrink-0 items-center justify-center rounded-2xl border ${iconToneClass}`}
              >
                {icon}
              </div>
              <button
                type="button"
                onClick={onCancel}
                disabled={busy}
                aria-label="Tutup dialog"
                className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-slate-400 transition hover:bg-black/[0.05] hover:text-[#141A21] disabled:cursor-not-allowed disabled:opacity-50 dark:text-slate-500 dark:hover:bg-white/[0.08] dark:hover:text-white"
              >
                <X className="size-4" strokeWidth={2} />
              </button>
            </div>

            <div className="space-y-1.5">
              <p className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#B8890D] dark:text-[#F5C242]">
                <span
                  className="size-1.5 shrink-0 rounded-full bg-[#F5C242]"
                  aria-hidden="true"
                />
                <span>{eyebrow}</span>
              </p>
              <h3
                id={titleId}
                className="font-display text-lg font-bold tracking-tight text-[#141A21] dark:text-white"
              >
                {title}
              </h3>
              <p
                id={descId}
                className="text-sm leading-relaxed text-slate-500 dark:text-slate-400"
              >
                {description}
              </p>
            </div>

            {children && <div className="mt-4">{children}</div>}

            <AnimatePresence initial={false}>
              {error && (
                <motion.div
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.16, ease: EASE_OUT }}
                  role="alert"
                  className="mt-4 flex items-start gap-2 rounded-2xl border border-rose-500/25 bg-rose-50 p-3 text-xs leading-relaxed text-rose-700 dark:border-rose-500/25 dark:bg-rose-500/10 dark:text-rose-300"
                >
                  <AlertCircle className="mt-0.5 size-4 shrink-0" />
                  <span>{error}</span>
                </motion.div>
              )}
            </AnimatePresence>

            <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <motion.button
                ref={cancelRef}
                type="button"
                disabled={busy}
                whileTap={busy ? undefined : { scale: 0.97 }}
                onClick={onCancel}
                className="inline-flex cursor-pointer items-center justify-center rounded-full border border-black/[0.08] bg-[#F7F8FA] px-4 py-2.5 text-xs font-semibold text-slate-700 transition hover:bg-black/[0.04] disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/[0.08] dark:bg-[#171F28] dark:text-slate-200 dark:hover:bg-[#1E2732]"
              >
                {cancelLabel}
              </motion.button>

              <motion.button
                type="button"
                disabled={busy}
                aria-busy={busy}
                whileTap={busy ? undefined : { scale: 0.97 }}
                onClick={onConfirm}
                className={`inline-flex cursor-pointer items-center justify-center gap-2 rounded-full px-5 py-2.5 text-xs font-bold transition hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-65 disabled:hover:translate-y-0 ${confirmBtnClass}`}
              >
                {busy ? (
                  <>
                    <Loader2 className="size-3.5 shrink-0 animate-spin" />
                    <span>{busyLabel}</span>
                  </>
                ) : (
                  <span>{confirmLabel}</span>
                )}
              </motion.button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

interface ReadOnlyFieldCardProps {
  label: string;
  value: string;
  emptyText: string;
  icon: ReactNode;
  multiline?: boolean;
  copied?: boolean;
  onCopy?: () => void;
  onEdit: () => void;
}

function ReadOnlyFieldCard({
  label,
  value,
  emptyText,
  icon,
  multiline = false,
  copied = false,
  onCopy,
  onEdit,
}: ReadOnlyFieldCardProps) {
  const hasValue = Boolean(value.trim());

  return (
    <div className="group rounded-2xl border border-black/[0.06] bg-[#F7F8FA] p-3.5 transition-colors hover:border-black/[0.12] dark:border-white/[0.08] dark:bg-[#171F28] dark:hover:border-white/[0.16] sm:p-4">
      <div className="flex items-start justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400">
          {icon}
          <span>{label}</span>
        </span>

        <div className="flex shrink-0 items-center gap-1">
          {hasValue && onCopy && (
            <button
              type="button"
              onClick={onCopy}
              aria-label={`Salin ${label}`}
              title={`Salin ${label}`}
              className="flex size-7 cursor-pointer items-center justify-center rounded-full text-slate-400 transition hover:bg-black/[0.06] hover:text-[#141A21] dark:text-slate-500 dark:hover:bg-white/[0.08] dark:hover:text-white"
            >
              {copied ? (
                <Check className="size-3.5 text-emerald-600 dark:text-emerald-400" strokeWidth={2.4} />
              ) : (
                <Copy className="size-3.5" strokeWidth={1.9} />
              )}
            </button>
          )}
          <button
            type="button"
            onClick={onEdit}
            aria-label={`Edit ${label}`}
            title={`Edit ${label}`}
            className="flex size-7 cursor-pointer items-center justify-center rounded-full text-slate-400 transition hover:bg-[#F5C242]/20 hover:text-[#B8890D] dark:text-slate-500 dark:hover:bg-[#F5C242]/15 dark:hover:text-[#F5C242]"
          >
            <Pencil className="size-3.5" strokeWidth={1.9} />
          </button>
        </div>
      </div>

      {hasValue ? (
        <p
          className={`mt-2 text-sm font-medium text-[#141A21] dark:text-white ${
            multiline ? 'whitespace-pre-line break-words leading-relaxed' : 'truncate'
          }`}
        >
          {value}
        </p>
      ) : (
        <button
          type="button"
          onClick={onEdit}
          className="mt-2 inline-flex cursor-pointer items-center gap-1 text-left text-xs font-medium italic text-slate-400 transition hover:text-[#B8890D] dark:text-slate-500 dark:hover:text-[#F5C242]"
        >
          <span>{emptyText}</span>
        </button>
      )}
    </div>
  );
}

export function ProfileView() {
  const { user, profile, refreshProfile, signOut } = useAuth();
  const toast = useToast();

  const rawId = useId();
  const idBase = rawId.replace(/:/g, '');
  const fullNameId = `${idBase}-full-name`;
  const phoneId = `${idBase}-phone`;
  const addressId = `${idBase}-address`;

  const fileRef = useRef<HTMLInputElement | null>(null);
  const fullNameInputRef = useRef<HTMLInputElement | null>(null);
  const phoneInputRef = useRef<HTMLInputElement | null>(null);
  const addressInputRef = useRef<HTMLTextAreaElement | null>(null);
  const pendingFocusRef = useRef<FieldKey | null>(null);
  const lastFocusRef = useRef<HTMLElement | null>(null);
  const previewUrlRef = useRef<string | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const actionBusyRef = useRef(false);
  const mountedRef = useRef(true);

  const [activeTab, setActiveTab] = useState<ProfileTab>('profil');
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState<ProfileDraft>({
    fullName: '',
    phone: '',
    address: '',
  });
  const [touched, setTouched] = useState<Record<FieldKey, boolean>>({
    fullName: false,
    phone: false,
    address: false,
  });

  const [avatarFailed, setAvatarFailed] = useState(false);
  const [copiedKey, setCopiedKey] = useState<CopyKey | null>(null);
  const [modal, setModal] = useState<ModalState>({ type: 'none' });
  const [modalBusy, setModalBusy] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  const [orderStats, setOrderStats] = useState<OrderStats | null>(null);
  const [loadingOrders, setLoadingOrders] = useState(false);

  const userId = user?.id ?? null;
  const avatarUrl =
    (profile as { avatar_url?: string | null } | null)?.avatar_url ?? null;
  const emailValue = user?.email || profile?.email || '';
  const roleValue = profile?.role === 'admin' ? 'Administrator' : 'Pelanggan';
  const joinedRaw =
    (profile as { created_at?: string | null } | null)?.created_at ??
    (user as { created_at?: string | null } | null)?.created_at ??
    null;
  const joinedLabel = safeFormatDate(joinedRaw);

  const baseline = useMemo<ProfileDraft>(
    () => ({
      fullName: profile?.full_name ?? '',
      phone: profile?.phone ?? '',
      address: profile?.address ?? '',
    }),
    [profile?.full_name, profile?.phone, profile?.address],
  );

  const validationErrors = useMemo(() => validateDraft(draft), [draft]);
  const diffs = useMemo(
    () => computeDiffs(baseline, draft),
    [baseline, draft],
  );
  const isDirty = diffs.length > 0;

  const displayName = (profile?.full_name ?? '').trim() || 'Pelanggan Reefite';
  const initials = getInitials(displayName);
  const isShippingComplete = Boolean(
    baseline.phone.trim() && baseline.address.trim(),
  );

  const checklist = useMemo(
    () => [
      {
        key: 'name' as const,
        label: 'Nama',
        done: baseline.fullName.trim().length >= 2,
      },
      {
        key: 'avatar' as const,
        label: 'Foto',
        done: Boolean(avatarUrl),
      },
      {
        key: 'phone' as const,
        label: 'No. WA',
        done: Boolean(baseline.phone.trim()),
      },
      {
        key: 'address' as const,
        label: 'Alamat',
        done: baseline.address.trim().length >= 10,
      },
    ],
    [avatarUrl, baseline.address, baseline.fullName, baseline.phone],
  );

  const completionPercent = useMemo(() => {
    const doneCount = checklist.filter((item) => item.done).length;
    return Math.round((doneCount / checklist.length) * 100);
  }, [checklist]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
        previewUrlRef.current = null;
      }
    };
  }, []);

  // Sinkronkan draft hanya saat tidak sedang mengedit agar ketikan user tidak tertimpa
  useEffect(() => {
    if (!profile || isEditing) return;
    setDraft({
      fullName: profile.full_name ?? '',
      phone: profile.phone ?? '',
      address: profile.address ?? '',
    });
  }, [profile, isEditing]);

  useEffect(() => {
    setAvatarFailed(false);
  }, [avatarUrl]);

  // Ambil ringkasan aktivitas pesanan user dari Supabase (fallback senyap jika gagal)
  useEffect(() => {
    if (!userId) return;
    let active = true;
    setLoadingOrders(true);

    const loadOrders = async () => {
      try {
        const supabase = createClient();
        const { data, error } = await supabase
          .from('orders')
          .select('id, status, total_amount, created_at')
          .eq('user_id', userId)
          .order('created_at', { ascending: false })
          .limit(100);

        if (!active || error || !data) {
          if (active) setOrderStats(null);
          return;
        }

        const rows = data as unknown as OrderSummaryRow[];
        let activeOrders = 0;
        let totalSpent = 0;

        for (const row of rows) {
          const normalized = (row.status ?? '').trim().toLowerCase();
          const isCancelled = CANCELLED_STATUSES.has(normalized);
          const isDone = DONE_STATUSES.has(normalized);
          if (!isCancelled && !isDone) activeOrders += 1;
          if (!isCancelled) {
            const amount = Number(row.total_amount ?? 0);
            if (Number.isFinite(amount) && amount > 0) totalSpent += amount;
          }
        }

        setOrderStats({
          totalOrders: rows.length,
          activeOrders,
          totalSpent,
          latestOrder: rows[0] ?? null,
        });
      } catch {
        if (active) setOrderStats(null);
      } finally {
        if (active) setLoadingOrders(false);
      }
    };

    void loadOrders();
    return () => {
      active = false;
    };
  }, [userId]);

  // Fokus otomatis ke field yang diminta saat masuk mode edit
  useEffect(() => {
    if (!isEditing || activeTab !== 'profil') return;
    const target = pendingFocusRef.current ?? 'fullName';
    pendingFocusRef.current = null;
    const timer = window.setTimeout(() => {
      const el =
        target === 'fullName'
          ? fullNameInputRef.current
          : target === 'phone'
            ? phoneInputRef.current
            : addressInputRef.current;
      el?.focus();
      if (el && (target === 'fullName' || target === 'phone')) {
        const len = el.value.length;
        try {
          el.setSelectionRange(len, len);
        } catch {
          // Abaikan jika browser tidak mendukung setSelectionRange
        }
      }
    }, 220);
    return () => window.clearTimeout(timer);
  }, [isEditing, activeTab]);

  const revokeActivePreview = useCallback(() => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
  }, []);

  const closeModal = useCallback(() => {
    if (actionBusyRef.current) return;
    revokeActivePreview();
    setModal({ type: 'none' });
    setModalError(null);
    const previous = lastFocusRef.current;
    lastFocusRef.current = null;
    if (previous && document.body.contains(previous)) {
      window.requestAnimationFrame(() => previous.focus());
    }
  }, [revokeActivePreview]);

  const openModal = useCallback((next: ModalState) => {
    if (actionBusyRef.current) return;
    const active = document.activeElement;
    lastFocusRef.current = active instanceof HTMLElement ? active : null;
    setModalError(null);
    setModal(next);
  }, []);

  const exitEditMode = useCallback(() => {
    setDraft(baseline);
    setTouched({ fullName: false, phone: false, address: false });
    setIsEditing(false);
  }, [baseline]);

  const handleStartEdit = useCallback(
    (focusField?: FieldKey) => {
      if (!isEditing) {
        setDraft(baseline);
        setTouched({ fullName: false, phone: false, address: false });
      }
      pendingFocusRef.current = focusField ?? 'fullName';
      setActiveTab('profil');
      setIsEditing(true);
    },
    [baseline, isEditing],
  );

  const handleRequestCancel = useCallback(() => {
    if (isDirty) {
      openModal({ type: 'discard-edit' });
      return;
    }
    exitEditMode();
  }, [exitEditMode, isDirty, openModal]);

  // Kunci scroll & Escape saat modal terbuka; Escape juga untuk batal edit
  useEffect(() => {
    if (modal.type === 'none' && !isEditing) return;

    const prevOverflow =
      modal.type !== 'none' ? document.body.style.overflow : null;
    if (prevOverflow !== null) {
      document.body.style.overflow = 'hidden';
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (modal.type !== 'none') {
        closeModal();
      } else if (isEditing) {
        handleRequestCancel();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      if (prevOverflow !== null) {
        document.body.style.overflow = prevOverflow;
      }
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [modal.type, isEditing, closeModal, handleRequestCancel]);

  async function handleCopy(key: CopyKey, text: string, label: string) {
    const clean = text.trim();
    if (!clean) return;
    try {
      await navigator.clipboard.writeText(clean);
      setCopiedKey(key);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => {
        if (mountedRef.current) setCopiedKey(null);
      }, 1800);
      toast.success(`${label} disalin`);
    } catch {
      toast.error(`Gagal menyalin ${label.toLowerCase()}`);
    }
  }

  function handleAvatarPick(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !user) return;

    if (!ALLOWED_TYPES.includes(file.type)) {
      toast.error('Format foto harus JPG, PNG, atau WebP.');
      return;
    }
    if (file.size <= 0 || file.size > MAX_AVATAR_BYTES) {
      toast.error('Ukuran foto maksimal 10 MB.');
      return;
    }

    revokeActivePreview();
    const previewUrl = URL.createObjectURL(file);
    previewUrlRef.current = previewUrl;
    openModal({ type: 'confirm-avatar', file, previewUrl });
  }

  function handleRequestSave(e: FormEvent) {
    e.preventDefault();
    if (!user || actionBusyRef.current) return;

    setTouched({ fullName: true, phone: true, address: true });
    const errors = validateDraft(draft);

    if (errors.fullName || errors.phone || errors.address) {
      const firstError = errors.fullName ?? errors.phone ?? errors.address;
      if (errors.fullName) fullNameInputRef.current?.focus();
      else if (errors.phone) phoneInputRef.current?.focus();
      else addressInputRef.current?.focus();
      toast.error(firstError ?? 'Periksa kembali isian profil.');
      return;
    }

    if (diffs.length === 0) {
      toast.info('Tidak ada perubahan untuk disimpan.');
      return;
    }

    const payload: ProfilePayload = {
      full_name: draft.fullName.trim(),
      phone: draft.phone.trim() || null,
      address: draft.address.trim() || null,
    };

    openModal({ type: 'save-profile', changes: diffs, payload });
  }

  async function executeModalConfirm() {
    if (!user || actionBusyRef.current) return;

    if (modal.type === 'discard-edit') {
      closeModal();
      exitEditMode();
      return;
    }

    if (modal.type === 'save-profile') {
      actionBusyRef.current = true;
      setModalBusy(true);
      setModalError(null);

      try {
        const supabase = createClient();
        const { error } = await supabase
          .from('profiles')
          .update(modal.payload)
          .eq('id', user.id);

        if (error) throw error;

        await refreshProfile();
        if (!mountedRef.current) return;
        setIsEditing(false);
        setTouched({ fullName: false, phone: false, address: false });
        actionBusyRef.current = false;
        setModalBusy(false);
        closeModal();
        toast.success('Profil dan alamat berhasil disimpan!');
      } catch {
        actionBusyRef.current = false;
        if (mountedRef.current) {
          setModalBusy(false);
          setModalError('Gagal menyimpan perubahan. Periksa koneksi lalu coba lagi.');
          toast.error('Gagal menyimpan perubahan profil.');
        }
      }
      return;
    }

    if (modal.type === 'confirm-avatar') {
      actionBusyRef.current = true;
      setModalBusy(true);
      setModalError(null);

      try {
        const supabase = createClient();
        const compressed = await compressImage(modal.file);
        const ext =
          compressed.type === 'image/webp'
            ? 'webp'
            : compressed.type === 'image/png'
              ? 'png'
              : 'jpg';
        const path = `${user.id}/${crypto.randomUUID()}.${ext}`;

        const { error: uploadError } = await supabase.storage
          .from(AVATAR_BUCKET)
          .upload(path, compressed, {
            contentType: compressed.type,
            cacheControl: '31536000',
          });

        if (uploadError) throw uploadError;

        const publicUrl = supabase.storage
          .from(AVATAR_BUCKET)
          .getPublicUrl(path).data.publicUrl;

        const { error: updateError } = await supabase
          .from('profiles')
          .update({ avatar_url: publicUrl })
          .eq('id', user.id);

        if (updateError) throw updateError;

        await refreshProfile();
        if (!mountedRef.current) return;
        setAvatarFailed(false);
        actionBusyRef.current = false;
        setModalBusy(false);
        closeModal();
        toast.success('Foto profil berhasil diperbarui!');
      } catch {
        actionBusyRef.current = false;
        if (mountedRef.current) {
          setModalBusy(false);
          setModalError('Gagal mengunggah foto profil. Coba ulangi beberapa saat lagi.');
          toast.error('Gagal mengunggah foto profil.');
        }
      }
      return;
    }

    if (modal.type === 'remove-avatar') {
      actionBusyRef.current = true;
      setModalBusy(true);
      setModalError(null);

      try {
        const supabase = createClient();
        const { error } = await supabase
          .from('profiles')
          .update({ avatar_url: null })
          .eq('id', user.id);

        if (error) throw error;

        await refreshProfile();
        if (!mountedRef.current) return;
        actionBusyRef.current = false;
        setModalBusy(false);
        closeModal();
        toast.success('Foto profil berhasil dihapus.');
      } catch {
        actionBusyRef.current = false;
        if (mountedRef.current) {
          setModalBusy(false);
          setModalError('Gagal menghapus foto profil. Silakan coba lagi.');
          toast.error('Gagal menghapus foto profil.');
        }
      }
      return;
    }

    if (modal.type === 'logout') {
      actionBusyRef.current = true;
      setModalBusy(true);
      setModalError(null);

      try {
        await Promise.resolve(signOut());
        actionBusyRef.current = false;
        if (mountedRef.current) {
          setModalBusy(false);
          closeModal();
        }
      } catch {
        actionBusyRef.current = false;
        if (mountedRef.current) {
          setModalBusy(false);
          setModalError('Gagal keluar dari akun. Coba lagi.');
          toast.error('Gagal keluar dari akun.');
        }
      }
    }
  }

  if (!user || !profile) {
    return <ProfileSkeleton />;
  }

  const latestOrder = orderStats?.latestOrder ?? null;
  const latestStatusLabel = latestOrder
    ? ORDER_STATUS[latestOrder.status as OrderStatus]?.label ??
      (latestOrder.status || 'Diproses')
    : '';
  const latestOrderDate = latestOrder ? safeFormatDate(latestOrder.created_at) : null;
  const showAvatarBusy =
    modalBusy &&
    (modal.type === 'confirm-avatar' || modal.type === 'remove-avatar');

  const inputBaseClass =
    'w-full rounded-2xl border bg-[#F7F8FA] py-2.5 pl-10 pr-4 text-sm text-[#141A21] placeholder:text-slate-400 transition focus:bg-white focus:outline-none focus:ring-2 dark:bg-[#171F28] dark:text-white dark:placeholder:text-slate-500 dark:focus:bg-[#1E2732]';
  const inputNormalClass =
    'border-black/[0.08] focus:border-[#B8890D] focus:ring-[#F5C242]/25 dark:border-white/[0.1] dark:focus:border-[#F5C242] dark:focus:ring-[#F5C242]/20';
  const inputErrorClass =
    'border-rose-500/70 focus:border-rose-500 focus:ring-rose-500/15 dark:border-rose-400/70 dark:focus:border-rose-400';

  const modalConfig = (() => {
    if (modal.type === 'save-profile') {
      return {
        tone: 'accent' as const,
        icon: <Save className="size-5" strokeWidth={2} />,
        eyebrow: 'Konfirmasi Simpan',
        title: 'Simpan Perubahan Profil?',
        description:
          'Periksa ringkasan perubahan di bawah ini sebelum data diperbarui.',
        confirmLabel: 'Ya, Simpan',
        busyLabel: 'Menyimpan…',
        cancelLabel: 'Periksa Lagi',
        body: (
          <div className="space-y-2 rounded-2xl border border-black/[0.06] bg-[#F7F8FA] p-3.5 dark:border-white/[0.08] dark:bg-[#171F28]">
            {modal.changes.map((diff) => (
              <div
                key={diff.key}
                className="border-b border-black/[0.06] pb-2 last:border-b-0 last:pb-0 dark:border-white/[0.08]"
              >
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400">
                  {diff.label}
                </p>
                <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                  <span className="max-w-full truncate text-slate-400 line-through dark:text-slate-500">
                    {diff.before}
                  </span>
                  <ArrowRight
                    className="size-3 shrink-0 text-[#B8890D] dark:text-[#F5C242]"
                    aria-hidden="true"
                  />
                  <span className="max-w-full break-words font-semibold text-[#141A21] dark:text-white">
                    {diff.after}
                  </span>
                </div>
              </div>
            ))}
          </div>
        ),
      };
    }

    if (modal.type === 'discard-edit') {
      return {
        tone: 'danger' as const,
        icon: <AlertCircle className="size-5" strokeWidth={2} />,
        eyebrow: 'Perubahan Belum Disimpan',
        title: 'Batalkan Pengeditan?',
        description:
          'Ada perubahan pada profil Anda yang belum disimpan. Jika dibatalkan, perubahan tersebut akan hilang.',
        confirmLabel: 'Buang Perubahan',
        busyLabel: 'Membatalkan…',
        cancelLabel: 'Lanjut Edit',
        body: null,
      };
    }

    if (modal.type === 'confirm-avatar') {
      return {
        tone: 'accent' as const,
        icon: <Camera className="size-5" strokeWidth={2} />,
        eyebrow: 'Konfirmasi Foto',
        title: 'Gunakan Foto Profil Ini?',
        description:
          'Foto akan dikompresi otomatis agar tetap tajam dan cepat dimuat.',
        confirmLabel: 'Unggah & Simpan',
        busyLabel: 'Mengunggah…',
        cancelLabel: 'Pilih Lain',
        body: (
          <div className="flex items-center gap-4 rounded-2xl border border-black/[0.06] bg-[#F7F8FA] p-3.5 dark:border-white/[0.08] dark:bg-[#171F28]">
            <div className="size-16 shrink-0 overflow-hidden rounded-full border border-black/[0.08] bg-white dark:border-white/[0.1] dark:bg-[#141B22]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={modal.previewUrl}
                alt="Pratinjau foto profil baru"
                decoding="async"
                className="size-full object-cover"
              />
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-[#141A21] dark:text-white">
                {modal.file.name}
              </p>
              <p className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                Ukuran awal: {formatFileSize(modal.file.size)}
              </p>
            </div>
          </div>
        ),
      };
    }

    if (modal.type === 'remove-avatar') {
      return {
        tone: 'danger' as const,
        icon: <Trash2 className="size-5" strokeWidth={2} />,
        eyebrow: 'Hapus Foto',
        title: 'Hapus Foto Profil?',
        description:
          'Foto profil akan dihapus dan diganti kembali dengan inisial nama Anda.',
        confirmLabel: 'Ya, Hapus Foto',
        busyLabel: 'Menghapus…',
        cancelLabel: 'Batal',
        body: null,
      };
    }

    if (modal.type === 'logout') {
      return {
        tone: 'danger' as const,
        icon: <LogOut className="size-5" strokeWidth={2} />,
        eyebrow: 'Konfirmasi Keluar',
        title: 'Keluar dari Akun?',
        description: `Sesi atas nama ${displayName} akan diakhiri. Anda dapat masuk kembali kapan saja.`,
        confirmLabel: 'Ya, Keluar',
        busyLabel: 'Mengeluarkan…',
        cancelLabel: 'Batal',
        body: null,
      };
    }

    return null;
  })();

  return (
    <MotionConfig reducedMotion="user">
      <section className="container-page pb-28 pt-2 sm:pt-4 lg:pb-12">
        <div className="mx-auto max-w-5xl">
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
            {/* Sidebar Identitas */}
            <motion.aside
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, ease: EASE_OUT }}
              className="rounded-3xl border border-black/[0.06] bg-white p-5 dark:border-white/[0.08] dark:bg-[#141B22] sm:p-6 lg:col-span-4"
            >
              <div className="flex flex-col items-center text-center">
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    disabled={showAvatarBusy}
                    aria-label={avatarUrl ? 'Ganti foto profil' : 'Tambah foto profil'}
                    className="group relative flex size-20 cursor-pointer items-center justify-center overflow-hidden rounded-full border-2 border-black/[0.06] bg-[#141A21] font-display text-xl font-bold text-white transition hover:border-[#F5C242] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C242] disabled:cursor-not-allowed dark:border-white/[0.1] dark:bg-[#F5C242] dark:text-[#141A21]"
                  >
                    {avatarUrl && !avatarFailed ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={avatarUrl}
                        alt={displayName}
                        referrerPolicy="no-referrer"
                        loading="eager"
                        decoding="async"
                        onError={() => setAvatarFailed(true)}
                        className="size-full object-cover"
                      />
                    ) : (
                      <span>{initials}</span>
                    )}

                    <span className="absolute inset-0 flex items-center justify-center bg-black/45 text-white opacity-0 transition-opacity duration-200 group-hover:opacity-100">
                      {showAvatarBusy ? (
                        <Loader2 className="size-5 animate-spin" />
                      ) : (
                        <Camera className="size-5" strokeWidth={2} />
                      )}
                    </span>
                  </button>

                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.92 }}
                    onClick={() => fileRef.current?.click()}
                    disabled={showAvatarBusy}
                    title={avatarUrl ? 'Ganti foto' : 'Unggah foto'}
                    aria-label={avatarUrl ? 'Ganti foto' : 'Unggah foto'}
                    className="absolute -bottom-0.5 -right-0.5 flex size-7 cursor-pointer items-center justify-center rounded-full border-2 border-white bg-[#F5C242] text-[#141A21] transition hover:bg-[#E8B32E] disabled:cursor-not-allowed dark:border-[#141B22]"
                  >
                    {showAvatarBusy ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <Camera className="size-3.5" strokeWidth={2.2} />
                    )}
                  </motion.button>

                  <input
                    ref={fileRef}
                    type="file"
                    accept={ALLOWED_TYPES.join(',')}
                    className="hidden"
                    onChange={handleAvatarPick}
                  />
                </div>

                <h2 className="mt-3.5 max-w-full truncate font-display text-lg font-bold tracking-tight text-[#141A21] dark:text-white">
                  {displayName}
                </h2>

                <div className="mt-1 flex max-w-full items-center justify-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                  <Mail className="size-3.5 shrink-0" strokeWidth={1.8} />
                  <span className="truncate">{emailValue || '-'}</span>
                </div>

                <div className="mt-2.5 flex flex-wrap items-center justify-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-full border border-black/[0.06] bg-[#F7F8FA] px-2.5 py-0.5 text-[11px] font-semibold text-slate-600 dark:border-white/[0.08] dark:bg-[#171F28] dark:text-slate-300">
                    <ShieldCheck
                      className="size-3 text-[#B8890D] dark:text-[#F5C242]"
                      strokeWidth={2}
                    />
                    <span>{roleValue}</span>
                  </span>

                  {joinedLabel && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-black/[0.06] bg-[#F7F8FA] px-2.5 py-0.5 font-mono text-[10px] font-medium tabular-nums text-slate-500 dark:border-white/[0.08] dark:bg-[#171F28] dark:text-slate-400">
                      <Calendar className="size-3" strokeWidth={1.8} />
                      <span>{joinedLabel}</span>
                    </span>
                  )}
                </div>

                <div className="mt-3 flex items-center gap-3 text-xs font-semibold">
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    disabled={showAvatarBusy}
                    className="cursor-pointer text-[#B8890D] transition hover:underline disabled:opacity-50 dark:text-[#F5C242]"
                  >
                    {avatarUrl ? 'Ganti foto' : 'Tambah foto'}
                  </button>

                  {avatarUrl && (
                    <>
                      <span
                        className="h-3 w-px bg-black/[0.1] dark:bg-white/[0.12]"
                        aria-hidden="true"
                      />
                      <button
                        type="button"
                        onClick={() => openModal({ type: 'remove-avatar' })}
                        disabled={showAvatarBusy}
                        className="inline-flex cursor-pointer items-center gap-1 text-rose-600 transition hover:underline disabled:opacity-50 dark:text-rose-400"
                      >
                        <Trash2 className="size-3" strokeWidth={2} />
                        <span>Hapus</span>
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* Kelengkapan Profil */}
              <div className="mt-5 border-t border-black/[0.06] pt-4 dark:border-white/[0.08]">
                <div className="flex items-center justify-between gap-2">
                  <p className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">
                    <span
                      className="size-1.5 shrink-0 rounded-full bg-[#F5C242]"
                      aria-hidden="true"
                    />
                    <span>Kelengkapan</span>
                  </p>
                  <span className="font-mono text-xs font-bold tabular-nums text-[#141A21] dark:text-white">
                    {completionPercent}%
                  </span>
                </div>

                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-black/[0.06] dark:bg-white/[0.08]">
                  <motion.div
                    initial={{ scaleX: 0 }}
                    animate={{ scaleX: completionPercent / 100 }}
                    transition={{ duration: 0.45, ease: EASE_OUT }}
                    className="h-full w-full origin-left rounded-full bg-[#F5C242]"
                  />
                </div>

                <div className="mt-3 grid grid-cols-2 gap-1.5">
                  {checklist.map((item) => {
                    const handleChipClick = () => {
                      if (item.key === 'avatar') {
                        fileRef.current?.click();
                      } else if (item.key === 'name') {
                        handleStartEdit('fullName');
                      } else if (item.key === 'phone') {
                        handleStartEdit('phone');
                      } else {
                        handleStartEdit('address');
                      }
                    };

                    return (
                      <button
                        key={item.key}
                        type="button"
                        onClick={handleChipClick}
                        className={`flex cursor-pointer items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-semibold transition ${
                          item.done
                            ? 'border-emerald-500/20 bg-emerald-50 text-emerald-700 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-400'
                            : 'border-black/[0.06] bg-[#F7F8FA] text-slate-600 hover:border-[#F5C242]/50 hover:text-[#141A21] dark:border-white/[0.08] dark:bg-[#171F28] dark:text-slate-300 dark:hover:border-[#F5C242]/40 dark:hover:text-white'
                        }`}
                      >
                        {item.done ? (
                          <Check className="size-3 shrink-0" strokeWidth={2.5} />
                        ) : (
                          <Pencil className="size-2.5 shrink-0 opacity-70" strokeWidth={2.2} />
                        )}
                        <span className="truncate">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Aksi Footer Sidebar */}
              <div className="mt-5 flex flex-col gap-2 border-t border-black/[0.06] pt-4 dark:border-white/[0.08]">
                <Link
                  href="/orders"
                  className="group inline-flex w-full items-center justify-center gap-2 rounded-full border border-black/[0.08] bg-[#F7F8FA] px-4 py-2 text-xs font-semibold text-[#141A21] transition hover:-translate-y-0.5 hover:bg-black/[0.04] dark:border-white/[0.08] dark:bg-[#171F28] dark:text-white dark:hover:bg-[#1E2732]"
                >
                  <Package className="size-3.5" strokeWidth={2} />
                  <span>Riwayat Pesanan</span>
                  <ArrowRight
                    className="size-3.5 text-slate-400 transition-transform duration-200 group-hover:translate-x-0.5"
                    strokeWidth={2}
                  />
                </Link>

                <button
                  type="button"
                  onClick={() => openModal({ type: 'logout' })}
                  className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-full px-4 py-2 text-xs font-semibold text-slate-500 transition hover:bg-rose-50 hover:text-rose-600 dark:text-slate-400 dark:hover:bg-rose-500/10 dark:hover:text-rose-400"
                >
                  <LogOut className="size-3.5" strokeWidth={2} />
                  <span>Keluar dari Akun</span>
                </button>
              </div>
            </motion.aside>

            {/* Panel Utama */}
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, delay: 0.05, ease: EASE_OUT }}
              className="space-y-4 lg:col-span-8"
            >
              {/* Tab Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div
                  role="tablist"
                  aria-label="Navigasi halaman profil"
                  className="inline-flex rounded-full border border-black/[0.06] bg-white p-1 dark:border-white/[0.08] dark:bg-[#141B22]"
                >
                  {(
                    [
                      { key: 'profil', label: 'Data Profil', icon: User },
                      {
                        key: 'aktivitas',
                        label: 'Aktivitas & Pintasan',
                        icon: ShoppingBag,
                      },
                    ] as const
                  ).map((tab) => {
                    const active = activeTab === tab.key;
                    const Icon = tab.icon;
                    return (
                      <button
                        key={tab.key}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setActiveTab(tab.key)}
                        className={`relative inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold transition-colors sm:px-4 ${
                          active
                            ? 'text-[#141A21]'
                            : 'text-slate-500 hover:text-[#141A21] dark:text-slate-400 dark:hover:text-white'
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId={`${idBase}-profile-tab`}
                            transition={{
                              type: 'spring',
                              stiffness: 460,
                              damping: 36,
                            }}
                            className="absolute inset-0 rounded-full bg-[#F5C242]"
                            aria-hidden="true"
                          />
                        )}
                        <Icon className="relative z-10 size-3.5 shrink-0" strokeWidth={2} />
                        <span className="relative z-10">{tab.label}</span>
                      </button>
                    );
                  })}
                </div>

                {activeTab === 'profil' && (
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold ${
                      isEditing
                        ? 'border-[#F5C242]/40 bg-[#F5C242]/15 text-[#B8890D] dark:border-[#F5C242]/30 dark:bg-[#F5C242]/10 dark:text-[#F5C242]'
                        : isShippingComplete
                          ? 'border-emerald-500/20 bg-emerald-50 text-emerald-700 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-400'
                          : 'border-black/[0.06] bg-white text-slate-500 dark:border-white/[0.08] dark:bg-[#141B22] dark:text-slate-400'
                    }`}
                  >
                    {isEditing ? (
                      <>
                        <Pencil className="size-3" strokeWidth={2.2} />
                        <span>Mode Edit</span>
                      </>
                    ) : isShippingComplete ? (
                      <>
                        <CheckCircle2 className="size-3" strokeWidth={2.2} />
                        <span>Siap Checkout</span>
                      </>
                    ) : (
                      <>
                        <AlertCircle className="size-3" strokeWidth={2.1} />
                        <span>Data Belum Lengkap</span>
                      </>
                    )}
                  </span>
                )}
              </div>

              {/* Konten Tab */}
              <AnimatePresence mode="wait" initial={false}>
                {activeTab === 'profil' ? (
                  <motion.div
                    key="tab-profil"
                    role="tabpanel"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.2, ease: EASE_OUT }}
                    className="rounded-3xl border border-black/[0.06] bg-white p-5 dark:border-white/[0.08] dark:bg-[#141B22] sm:p-6"
                  >
                    {/* Header Panel */}
                    <div className="flex flex-col gap-3 border-b border-black/[0.06] pb-4 dark:border-white/[0.08] sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <p className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
                          <span
                            className="size-1.5 shrink-0 rounded-full bg-[#F5C242]"
                            aria-hidden="true"
                          />
                          <span>Informasi Pribadi</span>
                        </p>
                        <h3 className="mt-1 font-display text-lg font-bold tracking-tight text-[#141A21] dark:text-white">
                          Data Diri & Pengiriman
                        </h3>
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                          {isEditing
                            ? 'Ubah data yang diperlukan lalu simpan untuk konfirmasi.'
                            : 'Klik Edit terlebih dahulu sebelum mengubah informasi akun.'}
                        </p>
                      </div>

                      {isEditing ? (
                        <motion.button
                          type="button"
                          whileTap={{ scale: 0.97 }}
                          onClick={handleRequestCancel}
                          className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-full border border-black/[0.08] bg-[#F7F8FA] px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-black/[0.04] dark:border-white/[0.08] dark:bg-[#171F28] dark:text-slate-200 dark:hover:bg-[#1E2732]"
                        >
                          <X className="size-3.5" strokeWidth={2.2} />
                          <span>Batal</span>
                        </motion.button>
                      ) : (
                        <motion.button
                          type="button"
                          whileTap={{ scale: 0.97 }}
                          onClick={() => handleStartEdit('fullName')}
                          className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-full bg-[#F5C242] px-4 py-2 text-xs font-bold text-[#141A21] transition hover:-translate-y-0.5 hover:bg-[#E8B32E]"
                        >
                          <Pencil className="size-3.5" strokeWidth={2.2} />
                          <span>Edit Profil</span>
                        </motion.button>
                      )}
                    </div>

                    <AnimatePresence mode="wait" initial={false}>
                      {!isEditing ? (
                        <motion.div
                          key="profile-view-mode"
                          initial={{ opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -6 }}
                          transition={{ duration: 0.18, ease: EASE_OUT }}
                          className="mt-5 space-y-3"
                        >
                          {!isShippingComplete && (
                            <div className="flex flex-col gap-2.5 rounded-2xl border border-[#F5C242]/35 bg-[#F5C242]/10 p-3.5 text-xs leading-relaxed text-[#7A5B06] dark:border-[#F5C242]/25 dark:bg-[#F5C242]/10 dark:text-[#F5C242] sm:flex-row sm:items-center sm:justify-between">
                              <p>
                                Lengkapi <strong>Nomor WhatsApp</strong> dan{' '}
                                <strong>Alamat Pengiriman</strong> agar checkout berikutnya otomatis terisi.
                              </p>
                              <button
                                type="button"
                                onClick={() =>
                                  handleStartEdit(
                                    baseline.phone.trim() ? 'address' : 'phone',
                                  )
                                }
                                className="inline-flex shrink-0 cursor-pointer items-center gap-1 font-bold underline underline-offset-2"
                              >
                                <span>Lengkapi</span>
                                <ArrowRight className="size-3" />
                              </button>
                            </div>
                          )}

                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            <ReadOnlyFieldCard
                              label="Nama Lengkap"
                              value={baseline.fullName}
                              emptyText="Belum diisi — klik untuk menambahkan"
                              icon={<User className="size-3.5" strokeWidth={1.9} />}
                              onEdit={() => handleStartEdit('fullName')}
                            />

                            <ReadOnlyFieldCard
                              label="Nomor WhatsApp / HP"
                              value={baseline.phone}
                              emptyText="Belum diisi — klik untuk menambahkan"
                              icon={<Phone className="size-3.5" strokeWidth={1.9} />}
                              copied={copiedKey === 'phone'}
                              onCopy={() =>
                                void handleCopy('phone', baseline.phone, 'Nomor HP')
                              }
                              onEdit={() => handleStartEdit('phone')}
                            />
                          </div>

                          <ReadOnlyFieldCard
                            label="Alamat Pengiriman Utama"
                            value={baseline.address}
                            emptyText="Belum diisi — klik untuk menambahkan alamat pengantaran"
                            icon={<MapPin className="size-3.5" strokeWidth={1.9} />}
                            multiline
                            copied={copiedKey === 'address'}
                            onCopy={() =>
                              void handleCopy('address', baseline.address, 'Alamat')
                            }
                            onEdit={() => handleStartEdit('address')}
                          />

                          {/* Email Read-Only Terkunci */}
                          <div className="flex items-center justify-between gap-3 rounded-2xl border border-dashed border-black/[0.08] bg-[#F7F8FA]/60 px-4 py-3 dark:border-white/[0.1] dark:bg-[#171F28]/60">
                            <div className="min-w-0 flex-1">
                              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400">
                                <Lock className="size-3" strokeWidth={2} />
                                <span>Email Akun (Terkunci)</span>
                              </span>
                              <p className="mt-1 truncate text-sm font-medium text-[#141A21] dark:text-white">
                                {emailValue || '-'}
                              </p>
                            </div>
                            {emailValue && (
                              <button
                                type="button"
                                onClick={() =>
                                  void handleCopy('email', emailValue, 'Email')
                                }
                                aria-label="Salin email"
                                title="Salin email"
                                className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-slate-400 transition hover:bg-black/[0.06] hover:text-[#141A21] dark:text-slate-500 dark:hover:bg-white/[0.08] dark:hover:text-white"
                              >
                                {copiedKey === 'email' ? (
                                  <Check
                                    className="size-3.5 text-emerald-600 dark:text-emerald-400"
                                    strokeWidth={2.4}
                                  />
                                ) : (
                                  <Copy className="size-3.5" strokeWidth={1.9} />
                                )}
                              </button>
                            )}
                          </div>
                        </motion.div>
                      ) : (
                        <motion.form
                          key="profile-edit-mode"
                          initial={{ opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -6 }}
                          transition={{ duration: 0.18, ease: EASE_OUT }}
                          onSubmit={handleRequestSave}
                          noValidate
                          className="mt-5 space-y-4"
                        >
                          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                            {/* Input Nama Lengkap */}
                            <div>
                              <div className="mb-1.5 flex items-center justify-between gap-2">
                                <label
                                  htmlFor={fullNameId}
                                  className="text-xs font-semibold text-[#141A21] dark:text-white"
                                >
                                  Nama Lengkap{' '}
                                  <span className="text-rose-500">*</span>
                                </label>
                                <span className="font-mono text-[11px] tabular-nums text-slate-400 dark:text-slate-500">
                                  {draft.fullName.length}/100
                                </span>
                              </div>
                              <div className="relative">
                                <User
                                  className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400 dark:text-slate-500"
                                  strokeWidth={1.9}
                                />
                                <input
                                  ref={fullNameInputRef}
                                  id={fullNameId}
                                  type="text"
                                  maxLength={100}
                                  value={draft.fullName}
                                  onChange={(e) =>
                                    setDraft((prev) => ({
                                      ...prev,
                                      fullName: e.target.value,
                                    }))
                                  }
                                  onBlur={() =>
                                    setTouched((prev) => ({
                                      ...prev,
                                      fullName: true,
                                    }))
                                  }
                                  placeholder="Contoh: Budi Santoso"
                                  aria-invalid={Boolean(
                                    touched.fullName && validationErrors.fullName,
                                  )}
                                  className={`${inputBaseClass} ${
                                    touched.fullName && validationErrors.fullName
                                      ? inputErrorClass
                                      : inputNormalClass
                                  }`}
                                />
                              </div>
                              <AnimatePresence initial={false}>
                                {touched.fullName && validationErrors.fullName && (
                                  <motion.p
                                    initial={{ opacity: 0, y: -4 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    exit={{ opacity: 0, y: -4 }}
                                    role="alert"
                                    className="mt-1.5 flex items-center gap-1 text-[11px] font-medium text-rose-600 dark:text-rose-400"
                                  >
                                    <AlertCircle className="size-3 shrink-0" />
                                    <span>{validationErrors.fullName}</span>
                                  </motion.p>
                                )}
                              </AnimatePresence>
                            </div>

                            {/* Input Nomor WhatsApp / HP */}
                            <div>
                              <div className="mb-1.5 flex items-center justify-between gap-2">
                                <label
                                  htmlFor={phoneId}
                                  className="text-xs font-semibold text-[#141A21] dark:text-white"
                                >
                                  Nomor WhatsApp / HP
                                </label>
                                <span className="font-mono text-[11px] tabular-nums text-slate-400 dark:text-slate-500">
                                  {draft.phone.length}/20
                                </span>
                              </div>
                              <div className="relative">
                                <Phone
                                  className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400 dark:text-slate-500"
                                  strokeWidth={1.9}
                                />
                                <input
                                  ref={phoneInputRef}
                                  id={phoneId}
                                  type="tel"
                                  inputMode="tel"
                                  maxLength={20}
                                  value={draft.phone}
                                  onChange={(e) =>
                                    setDraft((prev) => ({
                                      ...prev,
                                      phone: e.target.value,
                                    }))
                                  }
                                  onBlur={() =>
                                    setTouched((prev) => ({
                                      ...prev,
                                      phone: true,
                                    }))
                                  }
                                  placeholder="Contoh: 081234567890"
                                  aria-invalid={Boolean(
                                    touched.phone && validationErrors.phone,
                                  )}
                                  className={`${inputBaseClass} font-mono tabular-nums ${
                                    touched.phone && validationErrors.phone
                                      ? inputErrorClass
                                      : inputNormalClass
                                  }`}
                                />
                              </div>
                              <AnimatePresence initial={false}>
                                {touched.phone && validationErrors.phone ? (
                                  <motion.p
                                    initial={{ opacity: 0, y: -4 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    exit={{ opacity: 0, y: -4 }}
                                    role="alert"
                                    className="mt-1.5 flex items-center gap-1 text-[11px] font-medium text-rose-600 dark:text-rose-400"
                                  >
                                    <AlertCircle className="size-3 shrink-0" />
                                    <span>{validationErrors.phone}</span>
                                  </motion.p>
                                ) : (
                                  <p className="mt-1.5 text-[11px] text-slate-400 dark:text-slate-500">
                                    Dipakai kurir untuk konfirmasi pengantaran.
                                  </p>
                                )}
                              </AnimatePresence>
                            </div>
                          </div>

                          {/* Textarea Alamat Pengiriman */}
                          <div>
                            <div className="mb-1.5 flex items-center justify-between gap-2">
                              <label
                                htmlFor={addressId}
                                className="text-xs font-semibold text-[#141A21] dark:text-white"
                              >
                                Alamat Pengiriman Utama
                              </label>
                              <span
                                className={`font-mono text-[11px] tabular-nums ${
                                  draft.address.trim().length > 0 &&
                                  draft.address.trim().length < 10
                                    ? 'text-rose-500 dark:text-rose-400'
                                    : draft.address.length >= 460
                                      ? 'text-[#B8890D] dark:text-[#F5C242]'
                                      : 'text-slate-400 dark:text-slate-500'
                                }`}
                              >
                                {draft.address.length}/500
                              </span>
                            </div>
                            <div className="relative">
                              <MapPin
                                className="pointer-events-none absolute left-3.5 top-3 size-4 text-slate-400 dark:text-slate-500"
                                strokeWidth={1.9}
                              />
                              <textarea
                                ref={addressInputRef}
                                id={addressId}
                                rows={3}
                                maxLength={500}
                                value={draft.address}
                                onChange={(e) =>
                                  setDraft((prev) => ({
                                    ...prev,
                                    address: e.target.value,
                                  }))
                                }
                                onBlur={() =>
                                  setTouched((prev) => ({
                                    ...prev,
                                    address: true,
                                  }))
                                }
                                placeholder="Tulis alamat lengkap beserta patokan (contoh: Jl. Melati No. 12, RT 02/RW 05, depan mushola)"
                                aria-invalid={Boolean(
                                  touched.address && validationErrors.address,
                                )}
                                className={`${inputBaseClass} resize-y leading-relaxed ${
                                  touched.address && validationErrors.address
                                    ? inputErrorClass
                                    : inputNormalClass
                                }`}
                              />
                            </div>
                            <AnimatePresence initial={false}>
                              {touched.address && validationErrors.address ? (
                                <motion.p
                                  initial={{ opacity: 0, y: -4 }}
                                  animate={{ opacity: 1, y: 0 }}
                                  exit={{ opacity: 0, y: -4 }}
                                  role="alert"
                                  className="mt-1.5 flex items-center gap-1 text-[11px] font-medium text-rose-600 dark:text-rose-400"
                                >
                                  <AlertCircle className="size-3 shrink-0" />
                                  <span>{validationErrors.address}</span>
                                </motion.p>
                              ) : (
                                <p className="mt-1.5 text-[11px] text-slate-400 dark:text-slate-500">
                                  Otomatis terisi saat Anda melakukan checkout.
                                </p>
                              )}
                            </AnimatePresence>
                          </div>

                          {/* Footer Form */}
                          <div className="flex flex-col-reverse gap-3 border-t border-black/[0.06] pt-4 dark:border-white/[0.08] sm:flex-row sm:items-center sm:justify-between">
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              {isDirty ? (
                                <span className="inline-flex items-center gap-1.5 font-medium text-[#B8890D] dark:text-[#F5C242]">
                                  <span
                                    className="size-1.5 rounded-full bg-[#F5C242]"
                                    aria-hidden="true"
                                  />
                                  <span>
                                    <span className="font-mono tabular-nums">
                                      {diffs.length}
                                    </span>{' '}
                                    kolom berubah, belum disimpan
                                  </span>
                                </span>
                              ) : (
                                <span>Belum ada perubahan data.</span>
                              )}
                            </p>

                            <div className="flex flex-col-reverse gap-2 sm:flex-row">
                              <motion.button
                                type="button"
                                whileTap={{ scale: 0.97 }}
                                onClick={handleRequestCancel}
                                className="inline-flex cursor-pointer items-center justify-center rounded-full border border-black/[0.08] bg-[#F7F8FA] px-4 py-2.5 text-xs font-semibold text-slate-700 transition hover:bg-black/[0.04] dark:border-white/[0.08] dark:bg-[#171F28] dark:text-slate-200 dark:hover:bg-[#1E2732]"
                              >
                                Batal
                              </motion.button>
                              <motion.button
                                type="submit"
                                disabled={!isDirty || modalBusy}
                                whileTap={isDirty ? { scale: 0.97 } : undefined}
                                className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-full bg-[#F5C242] px-5 py-2.5 text-xs font-bold text-[#141A21] transition hover:-translate-y-0.5 hover:bg-[#E8B32E] disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-y-0"
                              >
                                <Save className="size-3.5" strokeWidth={2.2} />
                                <span>Simpan Perubahan</span>
                              </motion.button>
                            </div>
                          </div>
                        </motion.form>
                      )}
                    </AnimatePresence>
                  </motion.div>
                ) : (
                  <motion.div
                    key="tab-aktivitas"
                    role="tabpanel"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.2, ease: EASE_OUT }}
                    className="space-y-4"
                  >
                    {/* Ringkasan Pesanan */}
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <div className="rounded-3xl border border-black/[0.06] bg-white p-4 dark:border-white/[0.08] dark:bg-[#141B22]">
                        <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                          <span className="text-[11px] font-semibold uppercase tracking-[0.14em]">
                            Total Pesanan
                          </span>
                          <Package className="size-4 text-[#B8890D] dark:text-[#F5C242]" strokeWidth={1.9} />
                        </div>
                        <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-[#141A21] dark:text-white">
                          {loadingOrders
                            ? '…'
                            : orderStats
                              ? orderStats.totalOrders
                              : '—'}
                        </p>
                      </div>

                      <div className="rounded-3xl border border-black/[0.06] bg-white p-4 dark:border-white/[0.08] dark:bg-[#141B22]">
                        <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                          <span className="text-[11px] font-semibold uppercase tracking-[0.14em]">
                            Sedang Proses
                          </span>
                          <Clock className="size-4 text-[#B8890D] dark:text-[#F5C242]" strokeWidth={1.9} />
                        </div>
                        <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-[#141A21] dark:text-white">
                          {loadingOrders
                            ? '…'
                            : orderStats
                              ? orderStats.activeOrders
                              : '—'}
                        </p>
                      </div>

                      <div className="rounded-3xl border border-black/[0.06] bg-white p-4 dark:border-white/[0.08] dark:bg-[#141B22]">
                        <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                          <span className="text-[11px] font-semibold uppercase tracking-[0.14em]">
                            Total Belanja
                          </span>
                          <Wallet className="size-4 text-[#B8890D] dark:text-[#F5C242]" strokeWidth={1.9} />
                        </div>
                        <p className="mt-2 truncate font-mono text-lg font-bold tabular-nums text-[#141A21] dark:text-white sm:text-xl">
                          {loadingOrders
                            ? '…'
                            : orderStats
                              ? formatRupiah(orderStats.totalSpent)
                              : '—'}
                        </p>
                      </div>
                    </div>

                    {/* Cuplikan Pesanan Terakhir */}
                    {latestOrder && (
                      <Link
                        href="/orders"
                        className="group flex flex-col justify-between gap-3 rounded-3xl border border-black/[0.06] bg-white p-4 transition hover:-translate-y-0.5 hover:border-[#F5C242]/50 dark:border-white/[0.08] dark:bg-[#141B22] dark:hover:border-[#F5C242]/40 sm:flex-row sm:items-center sm:px-5"
                      >
                        <div className="min-w-0">
                          <p className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">
                            <span
                              className="size-1.5 shrink-0 rounded-full bg-[#F5C242]"
                              aria-hidden="true"
                            />
                            <span>Pesanan Terakhir</span>
                          </p>
                          <div className="mt-1 flex flex-wrap items-center gap-2">
                            <span className="font-mono text-sm font-bold tabular-nums text-[#141A21] dark:text-white">
                              {orderCode(String(latestOrder.id))}
                            </span>
                            <span className="rounded-full border border-black/[0.06] bg-[#F7F8FA] px-2.5 py-0.5 text-[11px] font-semibold text-slate-600 dark:border-white/[0.08] dark:bg-[#171F28] dark:text-slate-300">
                              {latestStatusLabel}
                            </span>
                            {latestOrderDate && (
                              <span className="text-xs text-slate-400 dark:text-slate-500">
                                {latestOrderDate}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-2">
                          <span className="font-mono text-sm font-bold tabular-nums text-[#141A21] dark:text-white">
                            {formatRupiah(Number(latestOrder.total_amount ?? 0))}
                          </span>
                          <ArrowRight
                            className="size-4 text-slate-400 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-[#B8890D] dark:group-hover:text-[#F5C242]"
                            strokeWidth={2}
                          />
                        </div>
                      </Link>
                    )}

                    {/* Pintasan Cepat */}
                    <div className="rounded-3xl border border-black/[0.06] bg-white p-5 dark:border-white/[0.08] dark:bg-[#141B22] sm:p-6">
                      <p className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
                        <span
                          className="size-1.5 shrink-0 rounded-full bg-[#F5C242]"
                          aria-hidden="true"
                        />
                        <span>Pintasan Cepat</span>
                      </p>

                      <div className="mt-3.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                        {SHORTCUTS.map((item) => {
                          const Icon = item.icon;
                          return (
                            <Link
                              key={item.href}
                              href={item.href}
                              className="group flex items-center gap-3 rounded-2xl border border-black/[0.06] bg-[#F7F8FA] p-3.5 transition hover:-translate-y-0.5 hover:border-black/[0.12] dark:border-white/[0.08] dark:bg-[#171F28] dark:hover:border-white/[0.16]"
                            >
                              <span className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-black/[0.06] bg-white text-[#141A21] transition-colors group-hover:border-[#F5C242]/50 group-hover:text-[#B8890D] dark:border-white/[0.08] dark:bg-[#141B22] dark:text-white dark:group-hover:border-[#F5C242]/40 dark:group-hover:text-[#F5C242]">
                                <Icon className="size-4" strokeWidth={1.9} />
                              </span>
                              <div className="min-w-0 flex-1">
                                <p className="truncate font-display text-sm font-bold tracking-tight text-[#141A21] dark:text-white">
                                  {item.title}
                                </p>
                                <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                                  {item.desc}
                                </p>
                              </div>
                              <ArrowRight
                                className="size-4 shrink-0 text-slate-400 transition-transform duration-200 group-hover:translate-x-0.5"
                                strokeWidth={2}
                              />
                            </Link>
                          );
                        })}
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          </div>
        </div>

        {/* Pop-up Validasi Terpusat */}
        <ConfirmDialog
          open={modal.type !== 'none' && modalConfig !== null}
          tone={modalConfig?.tone ?? 'neutral'}
          icon={modalConfig?.icon ?? null}
          eyebrow={modalConfig?.eyebrow ?? ''}
          title={modalConfig?.title ?? ''}
          description={modalConfig?.description ?? ''}
          confirmLabel={modalConfig?.confirmLabel ?? 'Lanjutkan'}
          busyLabel={modalConfig?.busyLabel ?? 'Memproses…'}
          cancelLabel={modalConfig?.cancelLabel}
          busy={modalBusy}
          error={modalError}
          onCancel={closeModal}
          onConfirm={() => void executeModalConfirm()}
        >
          {modalConfig?.body}
        </ConfirmDialog>
      </section>
    </MotionConfig>
  );
}