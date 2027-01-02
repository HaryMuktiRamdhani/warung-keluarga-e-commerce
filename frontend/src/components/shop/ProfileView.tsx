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
  Clock,
  Copy,
  Heart,
  Loader2,
  Lock,
  LogOut,
  MapPin,
  Package,
  Pencil,
  Phone,
  Repeat,
  Save,
  Settings,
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
    title: 'Riwayat Pesanan',
    desc: 'Pantau status dan detail transaksi',
    icon: Package,
  },
  {
    href: '/favorit',
    title: 'Favorit Saya',
    desc: 'Produk pilihan yang Anda simpan',
    icon: Heart,
  },
  {
    href: '/beli-lagi',
    title: 'Beli Lagi',
    desc: 'Pesan ulang barang langganan',
    icon: Repeat,
  },
  {
    href: '/pengaturan',
    title: 'Pengaturan',
    desc: 'Preferensi notifikasi dan akun',
    icon: Settings,
  },
];

function getOptionalString(source: unknown, key: string): string | null {
  if (typeof source !== 'object' || source === null || !(key in source)) {
    return null;
  }
  const value = (source as Record<string, unknown>)[key];
  return typeof value === 'string' && value.trim().length > 0 ? value : null;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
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
      errors.phone = 'Gunakan angka, +, spasi, tanda hubung, atau kurung.';
    } else if (digits.length < 8 || digits.length > 15) {
      errors.phone = 'Nomor HP harus 8 sampai 15 digit.';
    }
  }

  if (cleanAddress) {
    if (cleanAddress.length < 10) {
      errors.address = 'Alamat minimal 10 karakter agar mudah diantar.';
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
      label: 'No. WhatsApp / HP',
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
    <div
      aria-label="Memuat profil"
      aria-busy="true"
      className="w-full pb-36"
    >
      <div className="animate-pulse overflow-hidden rounded-3xl border border-black/[0.06] bg-white dark:border-white/[0.08] dark:bg-[#141B22]">
        <div className="flex items-center gap-4 p-6">
          <div className="size-16 shrink-0 rounded-full bg-black/[0.06] dark:bg-white/[0.08]" />
          <div className="min-w-0 flex-1 space-y-2">
            <div className="h-5 w-44 max-w-full rounded-full bg-black/[0.06] dark:bg-white/[0.08]" />
            <div className="h-3.5 w-56 max-w-full rounded-full bg-black/[0.05] dark:bg-white/[0.06]" />
          </div>
        </div>
        <div className="border-t border-black/[0.06] px-6 py-3 dark:border-white/[0.08]">
          <div className="flex gap-6">
            <div className="h-4 w-20 rounded-full bg-black/[0.06] dark:bg-white/[0.08]" />
            <div className="h-4 w-16 rounded-full bg-black/[0.05] dark:bg-white/[0.06]" />
          </div>
        </div>
        <div className="divide-y divide-black/[0.06] border-t border-black/[0.06] px-6 dark:divide-white/[0.08] dark:border-white/[0.08]">
          {[0, 1, 2].map((i) => (
            <div key={i} className="space-y-2 py-4">
              <div className="h-3.5 w-28 rounded-full bg-black/[0.05] dark:bg-white/[0.06]" />
              <div className="h-4 w-64 max-w-full rounded-full bg-black/[0.06] dark:bg-white/[0.08]" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

interface ConfirmDialogProps {
  open: boolean;
  tone: 'accent' | 'danger' | 'neutral';
  icon: ReactNode;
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
      ? 'bg-rose-50 text-rose-600 dark:bg-rose-500/12 dark:text-rose-400'
      : tone === 'accent'
        ? 'bg-[#F5C242]/18 text-[#B8890D] dark:bg-[#F5C242]/15 dark:text-[#F5C242]'
        : 'bg-[#F7F8FA] text-[#141A21] dark:bg-[#1E2732] dark:text-white';

  const confirmBtnClass =
    tone === 'danger'
      ? 'bg-rose-600 text-white hover:bg-rose-700 dark:bg-rose-600 dark:hover:bg-rose-500'
      : 'bg-[#F5C242] text-[#141A21] hover:bg-[#E8B32E]';

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="profile-modal-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16, ease: EASE_OUT }}
          onClick={() => {
            if (!busy) onCancel();
          }}
          className="fixed inset-0 z-60 flex items-center justify-center bg-black/50 p-4"
        >
          <motion.div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby={titleId}
            aria-describedby={descId}
            initial={{ opacity: 0, y: 10, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.97 }}
            transition={{ duration: 0.2, ease: EASE_OUT }}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[calc(100dvh-2rem)] w-full max-w-md overflow-y-auto rounded-3xl border border-black/[0.08] bg-white p-6 shadow-xl dark:border-white/[0.1] dark:bg-[#141B22]"
          >
            <div className="flex items-start justify-between gap-3">
              <div
                className={`flex size-10 shrink-0 items-center justify-center rounded-2xl ${iconToneClass}`}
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
                <X className="size-4 shrink-0" strokeWidth={2} />
              </button>
            </div>

            <div className="mt-4 space-y-1.5">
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
                  transition={{ duration: 0.15, ease: EASE_OUT }}
                  role="alert"
                  className="mt-4 flex items-start gap-2 rounded-2xl bg-rose-50 p-3 text-xs leading-relaxed text-rose-700 dark:bg-rose-500/12 dark:text-rose-300"
                >
                  <AlertCircle className="mt-0.5 size-4 shrink-0" strokeWidth={1.9} />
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
                className="inline-flex cursor-pointer items-center justify-center rounded-full border border-black/[0.08] bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 transition hover:bg-[#F7F8FA] disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/[0.1] dark:bg-[#171F28] dark:text-slate-200 dark:hover:bg-[#1E2732]"
              >
                {cancelLabel}
              </motion.button>

              <motion.button
                type="button"
                disabled={busy}
                aria-busy={busy}
                whileTap={busy ? undefined : { scale: 0.97 }}
                onClick={onConfirm}
                className={`inline-flex cursor-pointer items-center justify-center gap-2 rounded-full px-5 py-2.5 text-xs font-bold transition disabled:cursor-not-allowed disabled:opacity-65 ${confirmBtnClass}`}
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

interface DataRowProps {
  label: string;
  value: string;
  emptyText: string;
  multiline?: boolean;
  locked?: boolean;
  copied?: boolean;
  onCopy?: () => void;
  onEdit?: () => void;
}

function DataRow({
  label,
  value,
  emptyText,
  multiline = false,
  locked = false,
  copied = false,
  onCopy,
  onEdit,
}: DataRowProps) {
  const hasValue = Boolean(value.trim());

  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 py-4 @xl:grid-cols-[180px_minmax(0,1fr)_auto] @xl:items-start @xl:gap-x-6">
      <div className="col-start-1 row-start-1 flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400 @xl:pt-0.5">
        <span>{label}</span>
        {locked && (
          <Lock
            className="size-3 shrink-0 text-slate-400 dark:text-slate-500"
            strokeWidth={1.9}
            aria-label="Tidak dapat diubah"
          />
        )}
      </div>

      <div className="col-span-2 col-start-1 row-start-2 min-w-0 @xl:col-span-1 @xl:col-start-2 @xl:row-start-1">
        {hasValue ? (
          <p
            className={`break-words text-sm font-medium text-[#141A21] dark:text-white ${
              multiline ? 'whitespace-pre-line leading-relaxed' : ''
            }`}
          >
            {value}
          </p>
        ) : (
          <button
            type="button"
            onClick={onEdit}
            className="cursor-pointer text-left text-sm text-slate-400 transition hover:text-[#B8890D] dark:text-slate-500 dark:hover:text-[#F5C242]"
          >
            {emptyText}
          </button>
        )}
      </div>

      <div className="col-start-2 row-start-1 flex shrink-0 items-center justify-self-end gap-1 @xl:col-start-3 @xl:row-start-1">
        {hasValue && onCopy && (
          <button
            type="button"
            onClick={onCopy}
            aria-label={`Salin ${label}`}
            title={`Salin ${label}`}
            className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-slate-400 transition hover:bg-black/[0.05] hover:text-[#141A21] dark:text-slate-500 dark:hover:bg-white/[0.08] dark:hover:text-white"
          >
            {copied ? (
              <Check
                className="size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400"
                strokeWidth={2.25}
              />
            ) : (
              <Copy className="size-3.5 shrink-0" strokeWidth={1.75} />
            )}
          </button>
        )}

        {onEdit && (
          <button
            type="button"
            onClick={onEdit}
            aria-label={`Edit ${label}`}
            title={`Edit ${label}`}
            className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-2.5 text-xs font-semibold text-slate-600 transition hover:bg-[#F5C242]/18 hover:text-[#141A21] dark:text-slate-300 dark:hover:bg-[#F5C242]/15 dark:hover:text-[#F5C242]"
          >
            <Pencil className="size-3.5 shrink-0" strokeWidth={1.75} />
            <span className="hidden @md:inline">Ubah</span>
          </button>
        )}
      </div>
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
  const profilTabId = `${idBase}-tab-profil`;
  const aktivitasTabId = `${idBase}-tab-aktivitas`;
  const profilPanelId = `${idBase}-panel-profil`;
  const aktivitasPanelId = `${idBase}-panel-aktivitas`;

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
  const profileName = profile?.full_name ?? '';
  const profilePhone = profile?.phone ?? '';
  const profileAddress = profile?.address ?? '';
  const profileEmail = profile?.email ?? '';
  const userEmail = user?.email ?? '';
  const avatarUrl = getOptionalString(profile, 'avatar_url');
  const joinedRaw =
    getOptionalString(profile, 'created_at') ??
    getOptionalString(user, 'created_at');
  const joinedLabel = safeFormatDate(joinedRaw);
  const emailValue = userEmail || profileEmail;
  const roleValue = profile?.role === 'admin' ? 'Administrator' : 'Pelanggan';

  const baseline = useMemo<ProfileDraft>(
    () => ({
      fullName: profileName,
      phone: profilePhone,
      address: profileAddress,
    }),
    [profileName, profilePhone, profileAddress],
  );

  const validationErrors = useMemo(() => validateDraft(draft), [draft]);
  const diffs = useMemo(
    () => computeDiffs(baseline, draft),
    [baseline, draft],
  );
  const isDirty = diffs.length > 0;

  const displayName = profileName.trim() || 'Pelanggan Reefite';
  const initials = getInitials(displayName);
  const hasPhone = Boolean(profilePhone.trim());
  const hasAddress = profileAddress.trim().length >= 10;
  const isShippingComplete = hasPhone && hasAddress;

  const missingSteps = useMemo(() => {
    const items: Array<{ key: FieldKey; label: string }> = [];
    if (!hasPhone) items.push({ key: 'phone', label: 'No. WhatsApp' });
    if (!hasAddress) items.push({ key: 'address', label: 'Alamat Pengiriman' });
    return items;
  }, [hasPhone, hasAddress]);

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

  useEffect(() => {
    if (!profile || isEditing) return;
    setDraft({
      fullName: profileName,
      phone: profilePhone,
      address: profileAddress,
    });
  }, [profile, isEditing, profileName, profilePhone, profileAddress]);

  useEffect(() => {
    setAvatarFailed(false);
  }, [avatarUrl]);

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
      if (
        el &&
        (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement)
      ) {
        const len = el.value.length;
        try {
          el.setSelectionRange(len, len);
        } catch {
          // Abaikan jika browser tidak mendukung setSelectionRange
        }
      }
    }, 200);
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
      if (typeof navigator === 'undefined' || !navigator.clipboard?.writeText) {
        throw new Error('Clipboard unavailable');
      }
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
        toast.success('Profil berhasil disimpan.');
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
        toast.success('Foto profil diperbarui.');
      } catch {
        actionBusyRef.current = false;
        if (mountedRef.current) {
          setModalBusy(false);
          setModalError('Gagal mengunggah foto profil. Coba beberapa saat lagi.');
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
        toast.success('Foto profil dihapus.');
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
        icon: <Save className="size-5 shrink-0" strokeWidth={1.9} />,
        title: 'Simpan Perubahan Profil?',
        description: 'Periksa ringkasan perubahan berikut sebelum data diperbarui.',
        confirmLabel: 'Ya, Simpan',
        busyLabel: 'Menyimpan…',
        cancelLabel: 'Periksa Lagi',
        body: (
          <div className="divide-y divide-black/[0.06] rounded-2xl border border-black/[0.06] bg-[#F7F8FA] px-4 dark:divide-white/[0.08] dark:border-white/[0.08] dark:bg-[#171F28]">
            {modal.changes.map((diff) => (
              <div key={diff.key} className="py-2.5">
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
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
        icon: <AlertCircle className="size-5 shrink-0" strokeWidth={1.9} />,
        title: 'Batalkan Pengeditan?',
        description:
          'Perubahan yang belum disimpan akan hilang jika Anda keluar dari mode edit.',
        confirmLabel: 'Buang Perubahan',
        busyLabel: 'Membatalkan…',
        cancelLabel: 'Lanjut Edit',
        body: null,
      };
    }

    if (modal.type === 'confirm-avatar') {
      return {
        tone: 'accent' as const,
        icon: <Camera className="size-5 shrink-0" strokeWidth={1.9} />,
        title: 'Gunakan Foto Profil Ini?',
        description: 'Foto dikompresi otomatis agar tetap tajam dan cepat dimuat.',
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
                {formatFileSize(modal.file.size)}
              </p>
            </div>
          </div>
        ),
      };
    }

    if (modal.type === 'remove-avatar') {
      return {
        tone: 'danger' as const,
        icon: <Trash2 className="size-5 shrink-0" strokeWidth={1.9} />,
        title: 'Hapus Foto Profil?',
        description:
          'Foto profil akan dihapus dan diganti kembali dengan inisial nama Anda.',
        confirmLabel: 'Ya, Hapus',
        busyLabel: 'Menghapus…',
        cancelLabel: 'Batal',
        body: null,
      };
    }

    if (modal.type === 'logout') {
      return {
        tone: 'danger' as const,
        icon: <LogOut className="size-5 shrink-0" strokeWidth={1.9} />,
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
      <div className="@container w-full pb-36">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, ease: EASE_OUT }}
          className="overflow-hidden rounded-3xl border border-black/[0.06] bg-white dark:border-white/[0.08] dark:bg-[#141B22]"
        >
          {/* Header Identitas */}
          <div className="flex flex-col gap-4 p-5 @lg:flex-row @lg:items-center @lg:justify-between @lg:p-7">
            <div className="flex min-w-0 items-center gap-4">
              <div className="relative shrink-0">
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  disabled={showAvatarBusy}
                  aria-label={avatarUrl ? 'Ganti foto profil' : 'Tambah foto profil'}
                  className="group relative flex size-16 cursor-pointer items-center justify-center overflow-hidden rounded-full border border-black/[0.08] bg-[#141A21] font-display text-lg font-bold text-white transition hover:border-[#F5C242] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C242] disabled:cursor-not-allowed dark:border-white/[0.12] dark:bg-[#F5C242] dark:text-[#141A21] @lg:size-18"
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
                      <Loader2 className="size-4 shrink-0 animate-spin" />
                    ) : (
                      <Camera className="size-4 shrink-0" strokeWidth={1.9} />
                    )}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  disabled={showAvatarBusy}
                  title={avatarUrl ? 'Ganti foto' : 'Unggah foto'}
                  aria-label={avatarUrl ? 'Ganti foto' : 'Unggah foto'}
                  className="absolute bottom-0 right-0 flex size-6 cursor-pointer items-center justify-center rounded-full border-2 border-white bg-[#F5C242] text-[#141A21] transition hover:bg-[#E8B32E] disabled:cursor-not-allowed dark:border-[#141B22]"
                >
                  {showAvatarBusy ? (
                    <Loader2 className="size-3 shrink-0 animate-spin" />
                  ) : (
                    <Camera className="size-3 shrink-0" strokeWidth={2.2} />
                  )}
                </button>

                <input
                  ref={fileRef}
                  type="file"
                  tabIndex={-1}
                  accept={ALLOWED_TYPES.join(',')}
                  className="sr-only"
                  onChange={handleAvatarPick}
                />
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                  <h2 className="truncate font-display text-lg font-bold tracking-tight text-[#141A21] dark:text-white @lg:text-xl">
                    {displayName}
                  </h2>
                  <span className="shrink-0 rounded-full bg-[#F7F8FA] px-2.5 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-[#1E2732] dark:text-slate-300">
                    {roleValue}
                  </span>
                </div>

                <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400 @lg:text-sm">
                  {emailValue || '-'}
                </p>

                <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    disabled={showAvatarBusy}
                    className="cursor-pointer font-semibold text-[#B8890D] transition hover:underline disabled:opacity-50 dark:text-[#F5C242]"
                  >
                    {avatarUrl ? 'Ubah foto' : 'Tambah foto'}
                  </button>

                  {avatarUrl && (
                    <button
                      type="button"
                      onClick={() => openModal({ type: 'remove-avatar' })}
                      disabled={showAvatarBusy}
                      className="cursor-pointer font-medium text-slate-500 transition hover:text-rose-600 disabled:opacity-50 dark:text-slate-400 dark:hover:text-rose-400"
                    >
                      Hapus
                    </button>
                  )}

                  {joinedLabel && (
                    <span className="inline-flex items-center gap-1 font-mono text-[11px] tabular-nums text-slate-400 dark:text-slate-500">
                      <Calendar className="size-3 shrink-0" strokeWidth={1.75} />
                      <span>Bergabung {joinedLabel}</span>
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2 @lg:self-center">
              {isEditing ? (
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.97 }}
                  onClick={handleRequestCancel}
                  className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-full border border-black/[0.08] bg-[#F7F8FA] px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-black/[0.04] dark:border-white/[0.1] dark:bg-[#171F28] dark:text-slate-200 dark:hover:bg-[#1E2732]"
                >
                  <X className="size-3.5 shrink-0" strokeWidth={2} />
                  <span>Batal</span>
                </motion.button>
              ) : (
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.97 }}
                  onClick={() => handleStartEdit('fullName')}
                  className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-full bg-[#F5C242] px-4 py-2 text-xs font-bold text-[#141A21] transition hover:-translate-y-0.5 hover:bg-[#E8B32E]"
                >
                  <Pencil className="size-3.5 shrink-0" strokeWidth={2} />
                  <span>Edit Profil</span>
                </motion.button>
              )}
            </div>
          </div>

          {/* Banner Kelengkapan Minimal (Hanya Tampil Jika Belum Lengkap) */}
          <AnimatePresence initial={false}>
            {!isShippingComplete && !isEditing && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.18, ease: EASE_OUT }}
                className="flex flex-col gap-2 border-t border-black/[0.06] bg-[#F5C242]/[0.08] px-5 py-3 text-xs text-[#7A5B06] dark:border-white/[0.08] dark:bg-[#F5C242]/[0.07] dark:text-[#F5C242] @lg:flex-row @lg:items-center @lg:justify-between @lg:px-7"
              >
                <p className="leading-relaxed">
                  Lengkapi{' '}
                  <strong className="font-semibold">
                    {missingSteps.map((s) => s.label).join(' & ')}
                  </strong>{' '}
                  agar data checkout otomatis terisi.
                </p>
                <button
                  type="button"
                  onClick={() => handleStartEdit(missingSteps[0]?.key ?? 'phone')}
                  className="inline-flex shrink-0 cursor-pointer items-center gap-1 self-start font-bold underline underline-offset-2 @lg:self-center"
                >
                  <span>Lengkapi sekarang</span>
                  <ArrowRight className="size-3 shrink-0" strokeWidth={2.2} />
                </button>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Tab Bar Underline */}
          <div className="flex items-center justify-between gap-4 border-y border-black/[0.06] px-5 dark:border-white/[0.08] @lg:px-7">
            <div
              role="tablist"
              aria-label="Navigasi profil"
              className="flex items-center gap-6"
            >
              {(
                [
                  {
                    key: 'profil' as const,
                    id: profilTabId,
                    panelId: profilPanelId,
                    label: 'Data Profil',
                  },
                  {
                    key: 'aktivitas' as const,
                    id: aktivitasTabId,
                    panelId: aktivitasPanelId,
                    label: 'Aktivitas',
                  },
                ]
              ).map((tab) => {
                const active = activeTab === tab.key;
                return (
                  <button
                    key={tab.key}
                    id={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    aria-controls={tab.panelId}
                    onClick={() => setActiveTab(tab.key)}
                    className={`relative cursor-pointer whitespace-nowrap py-3.5 text-sm font-semibold transition-colors ${
                      active
                        ? 'text-[#141A21] dark:text-white'
                        : 'text-slate-500 hover:text-[#141A21] dark:text-slate-400 dark:hover:text-white'
                    }`}
                  >
                    <span>{tab.label}</span>
                    {active && (
                      <motion.span
                        layoutId={`${idBase}-tab-underline`}
                        transition={{
                          type: 'spring',
                          stiffness: 460,
                          damping: 36,
                        }}
                        className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-[#F5C242]"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              })}
            </div>

            <span className="hidden whitespace-nowrap text-xs font-medium @md:inline">
              {isEditing ? (
                <span className="text-[#B8890D] dark:text-[#F5C242]">
                  Sedang mengedit
                </span>
              ) : isShippingComplete ? (
                <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                  <Check className="size-3.5 shrink-0" strokeWidth={2.25} />
                  <span>Siap checkout</span>
                </span>
              ) : (
                <span className="text-slate-400 dark:text-slate-500">
                  Belum lengkap
                </span>
              )}
            </span>
          </div>

          {/* Konten Tab */}
          <AnimatePresence mode="wait" initial={false}>
            {activeTab === 'profil' ? (
              <motion.div
                key="panel-profil"
                id={profilPanelId}
                role="tabpanel"
                aria-labelledby={profilTabId}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.18, ease: EASE_OUT }}
                className="px-5 py-2 @lg:px-7 @lg:py-3"
              >
                <AnimatePresence mode="wait" initial={false}>
                  {!isEditing ? (
                    <motion.div
                      key="mode-read"
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      transition={{ duration: 0.16, ease: EASE_OUT }}
                      className="divide-y divide-black/[0.06] dark:divide-white/[0.08]"
                    >
                      <DataRow
                        label="Nama Lengkap"
                        value={profileName}
                        emptyText="Belum diisi — tambahkan nama"
                        onEdit={() => handleStartEdit('fullName')}
                      />

                      <DataRow
                        label="No. WhatsApp / HP"
                        value={profilePhone}
                        emptyText="Belum diisi — tambahkan nomor"
                        copied={copiedKey === 'phone'}
                        onCopy={() =>
                          void handleCopy('phone', profilePhone, 'Nomor HP')
                        }
                        onEdit={() => handleStartEdit('phone')}
                      />

                      <DataRow
                        label="Alamat Pengiriman"
                        value={profileAddress}
                        emptyText="Belum diisi — tambahkan alamat lengkap"
                        multiline
                        copied={copiedKey === 'address'}
                        onCopy={() =>
                          void handleCopy('address', profileAddress, 'Alamat')
                        }
                        onEdit={() => handleStartEdit('address')}
                      />

                      <DataRow
                        label="Email Akun"
                        value={emailValue}
                        emptyText="-"
                        locked
                        copied={copiedKey === 'email'}
                        onCopy={() =>
                          void handleCopy('email', emailValue, 'Email')
                        }
                      />
                    </motion.div>
                  ) : (
                    <motion.form
                      key="mode-edit"
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      transition={{ duration: 0.18, ease: EASE_OUT }}
                      onSubmit={handleRequestSave}
                      noValidate
                      className="space-y-5 py-5"
                    >
                      <div className="grid grid-cols-1 gap-4 @xl:grid-cols-2">
                        <div>
                          <div className="mb-1.5 flex items-center justify-between gap-2">
                            <label
                              htmlFor={fullNameId}
                              className="text-xs font-semibold text-[#141A21] dark:text-white"
                            >
                              Nama Lengkap <span className="text-rose-500">*</span>
                            </label>
                            <span className="font-mono text-[11px] tabular-nums text-slate-400 dark:text-slate-500">
                              {draft.fullName.length}/100
                            </span>
                          </div>
                          <div className="relative">
                            <User
                              className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400 dark:text-slate-500"
                              strokeWidth={1.75}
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
                          {touched.fullName && validationErrors.fullName && (
                            <p
                              role="alert"
                              className="mt-1.5 flex items-center gap-1 text-[11px] font-medium text-rose-600 dark:text-rose-400"
                            >
                              <AlertCircle className="size-3 shrink-0" strokeWidth={2} />
                              <span>{validationErrors.fullName}</span>
                            </p>
                          )}
                        </div>

                        <div>
                          <div className="mb-1.5 flex items-center justify-between gap-2">
                            <label
                              htmlFor={phoneId}
                              className="text-xs font-semibold text-[#141A21] dark:text-white"
                            >
                              No. WhatsApp / HP
                            </label>
                            <span className="font-mono text-[11px] tabular-nums text-slate-400 dark:text-slate-500">
                              {draft.phone.length}/20
                            </span>
                          </div>
                          <div className="relative">
                            <Phone
                              className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400 dark:text-slate-500"
                              strokeWidth={1.75}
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
                          {touched.phone && validationErrors.phone ? (
                            <p
                              role="alert"
                              className="mt-1.5 flex items-center gap-1 text-[11px] font-medium text-rose-600 dark:text-rose-400"
                            >
                              <AlertCircle className="size-3 shrink-0" strokeWidth={2} />
                              <span>{validationErrors.phone}</span>
                            </p>
                          ) : (
                            <p className="mt-1.5 text-[11px] text-slate-400 dark:text-slate-500">
                              Dipakai kurir untuk konfirmasi pengantaran.
                            </p>
                          )}
                        </div>
                      </div>

                      <div>
                        <div className="mb-1.5 flex items-center justify-between gap-2">
                          <label
                            htmlFor={addressId}
                            className="text-xs font-semibold text-[#141A21] dark:text-white"
                          >
                            Alamat Pengiriman
                          </label>
                          <span
                            className={`font-mono text-[11px] tabular-nums ${
                              draft.address.trim().length > 0 &&
                              draft.address.trim().length < 10
                                ? 'text-rose-500 dark:text-rose-400'
                                : 'text-slate-400 dark:text-slate-500'
                            }`}
                          >
                            {draft.address.length}/500
                          </span>
                        </div>
                        <div className="relative">
                          <MapPin
                            className="pointer-events-none absolute left-3.5 top-3 size-4 text-slate-400 dark:text-slate-500"
                            strokeWidth={1.75}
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
                            placeholder="Tulis alamat lengkap beserta patokan (contoh: Jl. Melati No. 12, RT 02/RW 05)"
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
                        {touched.address && validationErrors.address ? (
                          <p
                            role="alert"
                            className="mt-1.5 flex items-center gap-1 text-[11px] font-medium text-rose-600 dark:text-rose-400"
                          >
                            <AlertCircle className="size-3 shrink-0" strokeWidth={2} />
                            <span>{validationErrors.address}</span>
                          </p>
                        ) : (
                          <p className="mt-1.5 text-[11px] text-slate-400 dark:text-slate-500">
                            Otomatis terisi saat Anda melakukan checkout.
                          </p>
                        )}
                      </div>

                      <div className="flex flex-col-reverse gap-3 border-t border-black/[0.06] pt-4 dark:border-white/[0.08] @lg:flex-row @lg:items-center @lg:justify-between">
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {isDirty ? (
                            <span className="font-medium text-[#B8890D] dark:text-[#F5C242]">
                              <span className="font-mono tabular-nums">
                                {diffs.length}
                              </span>{' '}
                              kolom diubah, belum disimpan
                            </span>
                          ) : (
                            'Belum ada perubahan data.'
                          )}
                        </p>

                        <div className="flex flex-col-reverse gap-2 @md:flex-row">
                          <motion.button
                            type="button"
                            whileTap={{ scale: 0.97 }}
                            onClick={handleRequestCancel}
                            className="inline-flex cursor-pointer items-center justify-center rounded-full border border-black/[0.08] bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 transition hover:bg-[#F7F8FA] dark:border-white/[0.1] dark:bg-[#171F28] dark:text-slate-200 dark:hover:bg-[#1E2732]"
                          >
                            Batal
                          </motion.button>
                          <motion.button
                            type="submit"
                            disabled={!isDirty || modalBusy}
                            whileTap={isDirty ? { scale: 0.97 } : undefined}
                            className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-full bg-[#F5C242] px-5 py-2.5 text-xs font-bold text-[#141A21] transition hover:-translate-y-0.5 hover:bg-[#E8B32E] disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-y-0"
                          >
                            <Save className="size-3.5 shrink-0" strokeWidth={2} />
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
                key="panel-aktivitas"
                id={aktivitasPanelId}
                role="tabpanel"
                aria-labelledby={aktivitasTabId}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.18, ease: EASE_OUT }}
              >
                {/* Ringkasan Angka (1 Bar Terbagi Hairline) */}
                <div className="grid grid-cols-1 divide-y divide-black/[0.06] border-b border-black/[0.06] dark:divide-white/[0.08] dark:border-white/[0.08] @md:grid-cols-3 @md:divide-x @md:divide-y-0">
                  <div className="px-5 py-4 @lg:px-7">
                    <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                      <Package className="size-3.5 shrink-0" strokeWidth={1.75} />
                      <span>Total Pesanan</span>
                    </div>
                    <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-[#141A21] dark:text-white">
                      {loadingOrders
                        ? '…'
                        : orderStats
                          ? orderStats.totalOrders
                          : '—'}
                    </p>
                  </div>

                  <div className="px-5 py-4 @lg:px-7">
                    <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                      <Clock className="size-3.5 shrink-0" strokeWidth={1.75} />
                      <span>Sedang Proses</span>
                    </div>
                    <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-[#141A21] dark:text-white">
                      {loadingOrders
                        ? '…'
                        : orderStats
                          ? orderStats.activeOrders
                          : '—'}
                    </p>
                  </div>

                  <div className="px-5 py-4 @lg:px-7">
                    <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                      <Wallet className="size-3.5 shrink-0" strokeWidth={1.75} />
                      <span>Total Belanja</span>
                    </div>
                    <p className="mt-1.5 truncate font-mono text-xl font-bold tabular-nums text-[#141A21] dark:text-white">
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
                    className="group flex flex-col justify-between gap-2 border-b border-black/[0.06] px-5 py-4 transition-colors hover:bg-[#F7F8FA] dark:border-white/[0.08] dark:hover:bg-[#171F28] @md:flex-row @md:items-center @lg:px-7"
                  >
                    <div className="min-w-0">
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Pesanan terakhir
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-bold tabular-nums text-[#141A21] dark:text-white">
                          {orderCode(String(latestOrder.id))}
                        </span>
                        <span className="rounded-full bg-[#F7F8FA] px-2.5 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-[#1E2732] dark:text-slate-300">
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
                        className="size-4 shrink-0 text-slate-400 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-[#B8890D] dark:group-hover:text-[#F5C242]"
                        strokeWidth={1.9}
                      />
                    </div>
                  </Link>
                )}

                {/* Pintasan Akun */}
                <div className="grid grid-cols-1 divide-y divide-black/[0.06] dark:divide-white/[0.08] @lg:grid-cols-2 @lg:divide-y-0">
                  {SHORTCUTS.map((item, idx) => {
                    const Icon = item.icon;
                    const borderDesktop =
                      idx % 2 === 0
                        ? '@lg:border-r @lg:border-black/[0.06] dark:@lg:border-white/[0.08]'
                        : '';
                    const rowBorderDesktop =
                      idx < 2
                        ? '@lg:border-b @lg:border-black/[0.06] dark:@lg:border-white/[0.08]'
                        : '';
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        className={`group flex items-center gap-3.5 px-5 py-4 transition-colors hover:bg-[#F7F8FA] dark:hover:bg-[#171F28] @lg:px-7 ${borderDesktop} ${rowBorderDesktop}`}
                      >
                        <Icon
                          className="size-4 shrink-0 text-slate-500 transition-colors group-hover:text-[#B8890D] dark:text-slate-400 dark:group-hover:text-[#F5C242]"
                          strokeWidth={1.75}
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-display text-sm font-bold tracking-tight text-[#141A21] dark:text-white">
                            {item.title}
                          </p>
                          <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                            {item.desc}
                          </p>
                        </div>
                        <ArrowRight
                          className="size-4 shrink-0 text-slate-400 transition-transform duration-200 group-hover:translate-x-0.5"
                          strokeWidth={1.75}
                        />
                      </Link>
                    );
                  })}
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Footer Sesi */}
          <div className="flex flex-col items-start justify-between gap-3 border-t border-black/[0.06] bg-[#F7F8FA]/60 px-5 py-3.5 dark:border-white/[0.08] dark:bg-[#0F1419]/60 @md:flex-row @md:items-center @lg:px-7">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Data tersimpan aman di akun Reefite Anda.
            </p>
            <button
              type="button"
              onClick={() => openModal({ type: 'logout' })}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-rose-50 hover:text-rose-600 dark:text-slate-300 dark:hover:bg-rose-500/12 dark:hover:text-rose-400"
            >
              <LogOut className="size-3.5 shrink-0" strokeWidth={1.9} />
              <span>Keluar dari Akun</span>
            </button>
          </div>
        </motion.div>

        <ConfirmDialog
          open={modal.type !== 'none' && modalConfig !== null}
          tone={modalConfig?.tone ?? 'neutral'}
          icon={modalConfig?.icon ?? null}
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
      </div>
    </MotionConfig>
  );
}