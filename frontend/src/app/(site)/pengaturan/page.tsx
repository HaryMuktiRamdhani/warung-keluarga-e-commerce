"use client";

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ComponentType,
  type FormEvent,
  type ReactNode,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  Check,
  Copy,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  Landmark,
  Loader2,
  Lock,
  LogIn,
  LogOut,
  MapPin,
  Monitor,
  Moon,
  Palette,
  Pencil,
  Plus,
  QrCode,
  RotateCcw,
  Save,
  Search,
  ShieldCheck,
  Store,
  Sun,
  Trash2,
  Truck,
  User,
  Wallet,
  X,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/components/providers/AuthProvider";
import { useToast } from "@/components/providers/ToastProvider";
import {
  DEFAULT_PREFS,
  NOTIF_RESET_EVENT,
  applyThemePref,
  readSavedAddresses,
  readUserPrefs,
  writeSavedAddresses,
  writeUserPrefs,
  type DeliveryPref,
  type PaymentMethod,
  type PaymentProvider,
  type SavedAddress,
  type ThemePref,
  type UserPrefs,
} from "@/lib/userPrefs";

type SettingTab =
  | "profil"
  | "alamat"
  | "pembayaran"
  | "notifikasi"
  | "tampilan"
  | "keamanan";

interface TabItem {
  key: SettingTab;
  label: string;
  shortLabel: string;
  icon: ComponentType<{ className?: string; strokeWidth?: number }>;
}

interface SearchEntry {
  id: string;
  tab: SettingTab;
  title: string;
  hint: string;
  keywords: string;
}

interface AddressFormState {
  label: string;
  recipient: string;
  phone: string;
  address: string;
  note: string;
  isDefault: boolean;
}

interface AddressErrors {
  recipient?: string;
  phone?: string;
  address?: string;
}

interface ProfileErrors {
  fullName?: string;
  phone?: string;
}

type CopyKey = "email" | "userId" | "phone" | "deleteInfo" | `addr-${string}`;

type ModalState =
  | { type: "none" }
  | { type: "save-profile"; fullName: string; phone: string }
  | { type: "save-address"; mode: "create" | "edit"; label: string }
  | { type: "change-password" }
  | { type: "delete-address"; address: SavedAddress }
  | { type: "reset-notif" }
  | { type: "reset-prefs" }
  | { type: "signout-current" }
  | { type: "signout-all" };

const EASE_OUT = [0.22, 1, 0.36, 1] as const;

const SCROLL_AREA_CLASS =
  "lg:h-full lg:overflow-y-auto lg:overscroll-contain [scrollbar-width:thin] [scrollbar-color:rgba(20,26,33,0.16)_transparent] dark:[scrollbar-color:rgba(255,255,255,0.14)_transparent]";

const TABS: TabItem[] = [
  { key: "profil", label: "Akun & Profil", shortLabel: "Profil", icon: User },
  { key: "alamat", label: "Alamat & Antar", shortLabel: "Alamat", icon: MapPin },
  { key: "pembayaran", label: "Pembayaran", shortLabel: "Bayar", icon: Wallet },
  { key: "notifikasi", label: "Notifikasi", shortLabel: "Notif", icon: Bell },
  { key: "tampilan", label: "Tampilan", shortLabel: "Tampilan", icon: Palette },
  {
    key: "keamanan",
    label: "Keamanan & Privasi",
    shortLabel: "Keamanan",
    icon: ShieldCheck,
  },
];

const TAB_KEYS = new Set<SettingTab>(TABS.map((t) => t.key));
const LABEL_PRESETS = ["Rumah", "Kantor", "Kos", "Toko"] as const;

const SEARCH_INDEX: SearchEntry[] = [
  {
    id: "nama-profil",
    tab: "profil",
    title: "Nama & Nomor WhatsApp",
    hint: "Akun & Profil",
    keywords: "nama lengkap hp telepon wa whatsapp kontak identitas",
  },
  {
    id: "foto-profil",
    tab: "profil",
    title: "Foto Profil",
    hint: "Akun & Profil",
    keywords: "avatar gambar foto unggah ganti profil",
  },
  {
    id: "email-id",
    tab: "profil",
    title: "Email & ID Akun",
    hint: "Akun & Profil",
    keywords: "email akun id user salin copy login",
  },
  {
    id: "metode-antar",
    tab: "alamat",
    title: "Metode Pengambilan Default",
    hint: "Alamat & Antar",
    keywords: "kurir delivery antar pickup ambil warung ongkir pengiriman",
  },
  {
    id: "daftar-alamat",
    tab: "alamat",
    title: "Daftar Alamat Tersimpan",
    hint: "Alamat & Antar",
    keywords: "alamat rumah kantor kos patokan utama tambah edit hapus",
  },
  {
    id: "cod",
    tab: "pembayaran",
    title: "Bayar di Tempat (COD)",
    hint: "Pembayaran",
    keywords: "cod tunai bayar tempat cash",
  },
  {
    id: "qris",
    tab: "pembayaran",
    title: "QRIS / E-Wallet",
    hint: "Pembayaran",
    keywords: "qris ewallet e-wallet dana gopay scan dompet digital",
  },
  {
    id: "bank",
    tab: "pembayaran",
    title: "Transfer Bank",
    hint: "Pembayaran",
    keywords: "transfer bank seabank jago rekening",
  },
  {
    id: "notif-pesanan",
    tab: "notifikasi",
    title: "Notifikasi Status Pesanan",
    hint: "Notifikasi",
    keywords: "notif notifikasi pesanan status kirim selesai lonceng",
  },
  {
    id: "notif-promo",
    tab: "notifikasi",
    title: "Promo & Voucher",
    hint: "Notifikasi",
    keywords: "promo voucher diskon flash sale paket hemat",
  },
  {
    id: "notif-favorit",
    tab: "notifikasi",
    title: "Produk Favorit",
    hint: "Notifikasi",
    keywords: "favorit stok kembali wishlist pengingat",
  },
  {
    id: "notif-wa",
    tab: "notifikasi",
    title: "Konfirmasi via WhatsApp",
    hint: "Notifikasi",
    keywords: "whatsapp wa rekap konfirmasi kurir",
  },
  {
    id: "notif-reset",
    tab: "notifikasi",
    title: "Reset Status Baca Notifikasi",
    hint: "Notifikasi",
    keywords: "reset cache belum dibaca bersihkan notifikasi",
  },
  {
    id: "tema",
    tab: "tampilan",
    title: "Tema Gelap, Terang & Sistem",
    hint: "Tampilan",
    keywords: "tema mode gelap terang dark light system tampilan warna",
  },
  {
    id: "reset-prefs",
    tab: "tampilan",
    title: "Reset Semua Preferensi",
    hint: "Tampilan",
    keywords: "reset default bawaan pabrik pengaturan awal",
  },
  {
    id: "password",
    tab: "keamanan",
    title: "Ubah Kata Sandi",
    hint: "Keamanan & Privasi",
    keywords: "password sandi ubah ganti keamanan",
  },
  {
    id: "ekspor-data",
    tab: "keamanan",
    title: "Ekspor Data Pengaturan (JSON)",
    hint: "Keamanan & Privasi",
    keywords: "ekspor download unduh json backup data privasi",
  },
  {
    id: "sesi-logout",
    tab: "keamanan",
    title: "Keluar dari Semua Perangkat",
    hint: "Keamanan & Privasi",
    keywords: "logout keluar sesi perangkat global sign out",
  },
  {
    id: "hapus-akun",
    tab: "keamanan",
    title: "Penonaktifan & Hapus Akun",
    hint: "Keamanan & Privasi",
    keywords: "hapus akun nonaktifkan zona berbahaya tutup akun",
  },
];

const DELIVERY_LABELS: Record<DeliveryPref, string> = {
  delivery: "Diantar kurir warung",
  pickup: "Ambil di warung",
};

const PAYMENT_LABELS: Record<PaymentMethod, string> = {
  cod: "Bayar di Tempat (COD)",
  qris: "QRIS / E-Wallet",
  bank_transfer: "Transfer Bank",
};

const PROVIDER_LABELS: Record<Exclude<PaymentProvider, "">, string> = {
  dana: "DANA",
  gopay: "GoPay",
  seabank: "SeaBank",
  jago: "Bank Jago",
};

function getOptionalString(source: unknown, key: string): string | null {
  if (typeof source !== "object" || source === null || !(key in source)) {
    return null;
  }
  const value = (source as Record<string, unknown>)[key];
  return typeof value === "string" && value.trim().length > 0 ? value : null;
}

function getAuthProvider(user: unknown): string | null {
  if (typeof user !== "object" || user === null || !("app_metadata" in user)) {
    return null;
  }
  const meta = (user as Record<string, unknown>).app_metadata;
  return getOptionalString(meta, "provider");
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const first = parts[0] ?? "";
  const second = parts[1] ?? "";
  if (!first) return "R";
  if (!second) return first.slice(0, 2).toUpperCase();
  return `${first.charAt(0)}${second.charAt(0)}`.toUpperCase();
}

function formatDateTimeId(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return null;
  try {
    return new Intl.DateTimeFormat("id-ID", {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(date);
  } catch {
    return null;
  }
}

function validatePhone(value: string): string | undefined {
  const clean = value.trim();
  if (!clean) return undefined;
  const digits = clean.replace(/\D/g, "");
  if (clean.length > 20) return "Nomor HP maksimal 20 karakter.";
  if (!/^[0-9+\s()-]+$/.test(clean)) {
    return "Gunakan angka, +, spasi, tanda hubung, atau kurung.";
  }
  if (digits.length < 8 || digits.length > 15) {
    return "Nomor HP harus terdiri dari 8 sampai 15 digit.";
  }
  return undefined;
}

function validateProfileDraft(fullName: string, phone: string): ProfileErrors {
  const errors: ProfileErrors = {};
  const cleanName = fullName.trim();
  if (!cleanName) {
    errors.fullName = "Nama lengkap wajib diisi.";
  } else if (cleanName.length < 2) {
    errors.fullName = "Nama lengkap minimal 2 karakter.";
  } else if (cleanName.length > 100) {
    errors.fullName = "Nama lengkap maksimal 100 karakter.";
  } else if (!/\p{L}/u.test(cleanName)) {
    errors.fullName = "Nama lengkap harus memuat huruf.";
  }

  const phoneErr = validatePhone(phone);
  if (phoneErr) errors.phone = phoneErr;
  return errors;
}

function validateAddressForm(form: AddressFormState): AddressErrors {
  const errors: AddressErrors = {};
  const cleanAddress = form.address.trim();
  if (!cleanAddress) {
    errors.address = "Alamat lengkap wajib diisi.";
  } else if (cleanAddress.length < 10) {
    errors.address = "Alamat minimal 10 karakter agar mudah ditemukan kurir.";
  } else if (cleanAddress.length > 500) {
    errors.address = "Alamat maksimal 500 karakter.";
  }

  if (form.recipient.trim().length > 80) {
    errors.recipient = "Nama penerima maksimal 80 karakter.";
  }

  const phoneErr = validatePhone(form.phone);
  if (phoneErr) errors.phone = phoneErr;
  return errors;
}

function evaluatePasswordStrength(password: string): {
  score: 0 | 1 | 2 | 3 | 4;
  label: string;
  barClass: string;
  textClass: string;
} {
  if (!password) {
    return {
      score: 0,
      label: "",
      barClass: "bg-black/[0.08] dark:bg-white/[0.1]",
      textClass: "text-slate-400 dark:text-slate-500",
    };
  }
  if (password.length < 6) {
    return {
      score: 1,
      label: "Terlalu pendek",
      barClass: "bg-rose-500",
      textClass: "text-rose-600 dark:text-rose-400",
    };
  }
  let score = 1;
  if (password.length >= 10) score += 1;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score += 1;
  if (/\d/.test(password) || /[^A-Za-z0-9]/.test(password)) score += 1;

  if (score === 2) {
    return {
      score: 2,
      label: "Cukup",
      barClass: "bg-[#F5C242]",
      textClass: "text-[#B8890D] dark:text-[#F5C242]",
    };
  }
  if (score === 3) {
    return {
      score: 3,
      label: "Kuat",
      barClass: "bg-emerald-500",
      textClass: "text-emerald-600 dark:text-emerald-400",
    };
  }
  if (score >= 4) {
    return {
      score: 4,
      label: "Sangat kuat",
      barClass: "bg-emerald-600 dark:bg-emerald-400",
      textClass: "text-emerald-700 dark:text-emerald-400",
    };
  }
  return {
    score: 1,
    label: "Lemah",
    barClass: "bg-rose-500",
    textClass: "text-rose-600 dark:text-rose-400",
  };
}

function createEmptyAddressForm(
  defaultRecipient: string,
  defaultPhone: string,
  defaultFlag: boolean
): AddressFormState {
  return {
    label: "Rumah",
    recipient: defaultRecipient,
    phone: defaultPhone,
    address: "",
    note: "",
    isDefault: defaultFlag,
  };
}

function normalizeAddressText(raw: string): string {
  return raw.trim().toLowerCase().replace(/\s+/g, " ");
}

function ToggleSwitch({
  checked,
  label,
  disabled = false,
  onChange,
}: {
  checked: boolean;
  label: string;
  disabled?: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full p-0.5 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C242] focus-visible:ring-offset-2 focus-visible:ring-offset-white disabled:cursor-not-allowed disabled:opacity-50 dark:focus-visible:ring-offset-[#141B22] ${
        checked
          ? "justify-end bg-[#F5C242]"
          : "justify-start bg-black/[0.14] dark:bg-white/[0.16]"
      }`}
    >
      <motion.span
        layout
        transition={{ type: "spring", stiffness: 520, damping: 34 }}
        className={`size-5 rounded-full transition-colors ${
          checked ? "bg-[#141A21]" : "bg-white dark:bg-slate-200"
        }`}
      />
    </button>
  );
}

function SettingRow({
  title,
  description,
  control,
  children,
}: {
  title: string;
  description?: string;
  control?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="py-4 sm:py-5">
      <div className="flex items-start justify-between gap-4 sm:items-center">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-[#141A21] dark:text-white">
            {title}
          </p>
          {description && (
            <p className="mt-0.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              {description}
            </p>
          )}
        </div>
        {control && <div className="shrink-0">{control}</div>}
      </div>
      {children && <div className="mt-3.5">{children}</div>}
    </div>
  );
}

function ThemePreviewCard({
  mode,
  label,
  desc,
  active,
  onSelect,
}: {
  mode: ThemePref;
  label: string;
  desc: string;
  active: boolean;
  onSelect: () => void;
}) {
  const Icon = mode === "light" ? Sun : mode === "dark" ? Moon : Monitor;

  return (
    <motion.button
      type="button"
      whileTap={{ scale: 0.98 }}
      onClick={onSelect}
      aria-pressed={active}
      className={`group flex cursor-pointer flex-col overflow-hidden rounded-2xl border text-left transition hover:-translate-y-0.5 ${
        active
          ? "border-[#F5C242] bg-[#F5C242]/[0.06] ring-1 ring-[#F5C242]/50 dark:bg-[#F5C242]/[0.08]"
          : "border-black/[0.08] bg-white hover:border-black/[0.16] dark:border-white/[0.08] dark:bg-[#171F28] dark:hover:border-white/[0.18]"
      }`}
    >
      <div className="relative h-24 w-full overflow-hidden border-b border-black/[0.06] dark:border-white/[0.08]">
        {mode === "light" && (
          <div className="flex size-full flex-col gap-2 bg-[#F7F8FA] p-3">
            <div className="flex items-center justify-between">
              <div className="h-2 w-10 rounded-full bg-[#141A21]/75" />
              <div className="h-2.5 w-6 rounded-full bg-[#F5C242]" />
            </div>
            <div className="flex-1 rounded-xl border border-black/[0.06] bg-white p-2">
              <div className="h-1.5 w-14 rounded-full bg-[#141A21]/65" />
              <div className="mt-1.5 h-1.5 w-20 rounded-full bg-slate-300" />
              <div className="mt-2 h-1.5 w-12 rounded-full bg-[#F5C242]/80" />
            </div>
          </div>
        )}

        {mode === "dark" && (
          <div className="flex size-full flex-col gap-2 bg-[#0F1419] p-3">
            <div className="flex items-center justify-between">
              <div className="h-2 w-10 rounded-full bg-white/80" />
              <div className="h-2.5 w-6 rounded-full bg-[#F5C242]" />
            </div>
            <div className="flex-1 rounded-xl border border-white/[0.08] bg-[#141B22] p-2">
              <div className="h-1.5 w-14 rounded-full bg-white/75" />
              <div className="mt-1.5 h-1.5 w-20 rounded-full bg-slate-600" />
              <div className="mt-2 h-1.5 w-12 rounded-full bg-[#F5C242]" />
            </div>
          </div>
        )}

        {mode === "system" && (
          <div className="grid size-full grid-cols-2">
            <div className="flex flex-col gap-2 bg-[#F7F8FA] p-2.5 pr-1.5">
              <div className="h-2 w-8 rounded-full bg-[#141A21]/75" />
              <div className="flex-1 rounded-l-lg border border-r-0 border-black/[0.06] bg-white p-2">
                <div className="h-1.5 w-10 rounded-full bg-[#141A21]/65" />
                <div className="mt-1.5 h-1.5 w-8 rounded-full bg-slate-300" />
                <div className="mt-2 h-1.5 w-7 rounded-full bg-[#F5C242]" />
              </div>
            </div>
            <div className="flex flex-col gap-2 bg-[#0F1419] p-2.5 pl-1.5">
              <div className="ml-auto h-2.5 w-5 rounded-full bg-[#F5C242]" />
              <div className="flex-1 rounded-r-lg border border-l-0 border-white/[0.08] bg-[#141B22] p-2">
                <div className="h-1.5 w-10 rounded-full bg-white/75" />
                <div className="mt-1.5 h-1.5 w-8 rounded-full bg-slate-600" />
                <div className="mt-2 h-1.5 w-7 rounded-full bg-[#F5C242]" />
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="flex items-start justify-between gap-2 p-3.5">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[#141A21] dark:text-white">
            <Icon className="size-3.5 shrink-0" strokeWidth={1.9} />
            <span className="truncate font-display text-sm font-bold tracking-tight">
              {label}
            </span>
          </div>
          <p className="mt-0.5 text-[11px] leading-snug text-slate-500 dark:text-slate-400">
            {desc}
          </p>
        </div>

        <span
          className={`mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border transition-colors ${
            active
              ? "border-[#F5C242] bg-[#F5C242] text-[#141A21]"
              : "border-black/[0.15] dark:border-white/[0.2]"
          }`}
          aria-hidden="true"
        >
          {active && <Check className="size-3 shrink-0" strokeWidth={2.8} />}
        </span>
      </div>
    </motion.button>
  );
}

function ConfirmDialog({
  open,
  tone,
  icon,
  title,
  description,
  confirmLabel,
  busyLabel,
  cancelLabel = "Batal",
  busy,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  tone: "accent" | "danger";
  icon: ReactNode;
  title: string;
  description: string;
  confirmLabel: string;
  busyLabel: string;
  cancelLabel?: string;
  busy: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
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

  const iconClass =
    tone === "danger"
      ? "bg-rose-50 text-rose-600 dark:bg-rose-500/12 dark:text-rose-400"
      : "bg-[#F5C242]/18 text-[#B8890D] dark:bg-[#F5C242]/15 dark:text-[#F5C242]";

  const confirmClass =
    tone === "danger"
      ? "bg-rose-600 text-white hover:bg-rose-700 dark:bg-rose-600 dark:hover:bg-rose-500"
      : "bg-[#F5C242] text-[#141A21] hover:bg-[#E8B32E]";

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="settings-confirm-backdrop"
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
            className="w-full max-w-md rounded-3xl border border-black/[0.08] bg-white p-6 shadow-xl dark:border-white/[0.1] dark:bg-[#141B22]"
          >
            <div className="flex items-start justify-between gap-3">
              <div
                className={`flex size-10 shrink-0 items-center justify-center rounded-2xl ${iconClass}`}
              >
                {icon}
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={onCancel}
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
                className={`inline-flex cursor-pointer items-center justify-center gap-2 rounded-full px-5 py-2.5 text-xs font-bold transition disabled:cursor-not-allowed disabled:opacity-65 ${confirmClass}`}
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

export default function PengaturanPage() {
  const { user, profile, refreshProfile, signOut } = useAuth();
  const toast = useToast();
  const router = useRouter();

  const rawId = useId();
  const idBase = rawId.replace(/:/g, "");
  const fullNameId = `${idBase}-name`;
  const phoneId = `${idBase}-phone`;
  const addrLabelId = `${idBase}-addr-label`;
  const addrRecipientId = `${idBase}-addr-recipient`;
  const addrPhoneId = `${idBase}-addr-phone`;
  const addrTextId = `${idBase}-addr-text`;
  const addrNoteId = `${idBase}-addr-note`;
  const newPassId = `${idBase}-new-pass`;
  const confirmPassId = `${idBase}-confirm-pass`;
  const deleteInputId = `${idBase}-delete-confirm`;

  const mountedRef = useRef(true);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastFocusRef = useRef<HTMLElement | null>(null);
  const addrLabelRef = useRef<HTMLInputElement | null>(null);
  const contentScrollRef = useRef<HTMLElement | null>(null);
  const profileDirtyRef = useRef(false);

  const [activeTab, setActiveTab] = useState<SettingTab>("profil");
  const [searchQuery, setSearchQuery] = useState("");
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [copiedKey, setCopiedKey] = useState<CopyKey | null>(null);

  const [systemIsDark, setSystemIsDark] = useState(false);
  const [lastSignInLabel, setLastSignInLabel] = useState<string | null>(null);

  const [modalBusy, setModalBusy] = useState(false);
  const [modal, setModal] = useState<ModalState>({ type: "none" });

  // Profil draft & validation
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [profileBaseline, setProfileBaseline] = useState({
    fullName: "",
    phone: "",
  });
  const [profileTouched, setProfileTouched] = useState({
    fullName: false,
    phone: false,
  });

  // Preferensi & Alamat
  const [prefs, setPrefs] = useState<UserPrefs>(DEFAULT_PREFS);
  const [addresses, setAddresses] = useState<SavedAddress[]>([]);
  const [showAddressForm, setShowAddressForm] = useState(false);
  const [editingAddressId, setEditingAddressId] = useState<string | null>(null);
  const [addrForm, setAddrForm] = useState<AddressFormState>(() =>
    createEmptyAddressForm("", "", true)
  );
  const [addrTouched, setAddrTouched] = useState({
    recipient: false,
    phone: false,
    address: false,
  });

  // Keamanan
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [showDeleteBox, setShowDeleteBox] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState("");

  const userId = user?.id ?? null;
  const userEmail = user?.email ?? "";
  const profileName = profile?.full_name ?? "";
  const profilePhone = getOptionalString(profile, "phone") ?? "";
  const profileAddress = getOptionalString(profile, "address") ?? "";
  const avatarUrl = getOptionalString(profile, "avatar_url");
  const isOAuthUser = getAuthProvider(user) === "google";
  const lastSignInRaw = getOptionalString(user, "last_sign_in_at");

  const displayName =
    fullName.trim() ||
    profileName.trim() ||
    (userEmail ? userEmail.split("@")[0] ?? "Pelanggan" : "Pelanggan");
  const initials = getInitials(displayName);
  const roleLabel = profile?.role === "admin" ? "Administrator" : "Pelanggan";

  const isProfileDirty =
    fullName.trim() !== profileBaseline.fullName.trim() ||
    phone.trim() !== profileBaseline.phone.trim();

  profileDirtyRef.current = isProfileDirty;

  const profileErrors = useMemo(
    () => validateProfileDraft(fullName, phone),
    [fullName, phone]
  );
  const hasProfileErrors = Boolean(
    profileErrors.fullName || profileErrors.phone
  );

  const addrErrors = useMemo(() => validateAddressForm(addrForm), [addrForm]);
  const passwordStrength = useMemo(
    () => evaluatePasswordStrength(newPassword),
    [newPassword]
  );
  const passwordsMatch =
    confirmPassword.length > 0 && newPassword === confirmPassword;

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return SEARCH_INDEX.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.hint.toLowerCase().includes(q) ||
        item.keywords.toLowerCase().includes(q)
    ).slice(0, 6);
  }, [searchQuery]);

  const activeNotifCount = [
    prefs.notifOrders,
    prefs.notifPromos,
    prefs.notifFavorites,
    prefs.notifWhatsapp,
  ].filter(Boolean).length;

  const hasProfileAddressInList = useMemo(() => {
    const norm = normalizeAddressText(profileAddress);
    if (norm.length < 10) return true;
    return addresses.some((a) => normalizeAddressText(a.address) === norm);
  }, [profileAddress, addresses]);

  const resolvedThemeLabel = useMemo(() => {
    if (prefs.theme === "light") return "Mode Terang";
    if (prefs.theme === "dark") return "Mode Gelap";
    return systemIsDark
      ? "Mode Gelap (mengikuti sistem)"
      : "Mode Terang (mengikuti sistem)";
  }, [prefs.theme, systemIsDark]);

  const checkoutPreviewLabel = useMemo(() => {
    const methodLabel = PAYMENT_LABELS[prefs.paymentMethod];
    if (
      prefs.paymentMethod !== "cod" &&
      prefs.paymentProvider &&
      prefs.paymentProvider in PROVIDER_LABELS
    ) {
      const provider =
        PROVIDER_LABELS[prefs.paymentProvider as Exclude<PaymentProvider, "">];
      return `${methodLabel} · ${provider}`;
    }
    return methodLabel;
  }, [prefs.paymentMethod, prefs.paymentProvider]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  // Peringatkan saat menutup tab jika profil masih dirty
  useEffect(() => {
    if (!isProfileDirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [isProfileDirty]);

  // Baca hash tab awal dari URL
  useEffect(() => {
    const syncFromHash = () => {
      const hash = window.location.hash.replace("#", "") as SettingTab;
      if (TAB_KEYS.has(hash)) {
        setActiveTab(hash);
      }
    };
    syncFromHash();
    window.addEventListener("hashchange", syncFromHash);
    return () => window.removeEventListener("hashchange", syncFromHash);
  }, []);

  // Deteksi tema sistem secara live
  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    setSystemIsDark(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setSystemIsDark(e.matches);
    if (typeof mq.addEventListener === "function") {
      mq.addEventListener("change", onChange);
      return () => mq.removeEventListener("change", onChange);
    }
    return undefined;
  }, []);

  // Format tanggal login di klien agar bebas hydration mismatch
  useEffect(() => {
    setLastSignInLabel(formatDateTimeId(lastSignInRaw));
  }, [lastSignInRaw]);

  // Sinkronisasi baseline & draft profil
  useEffect(() => {
    if (!userId) return;
    const fallbackName =
      profileName || (userEmail ? userEmail.split("@")[0] ?? "" : "");
    setProfileBaseline({ fullName: fallbackName, phone: profilePhone });
    if (!profileDirtyRef.current) {
      setFullName(fallbackName);
      setPhone(profilePhone);
    }
  }, [userId, userEmail, profileName, profilePhone]);

  useEffect(() => {
    if (!userId) return;
    setPrefs(readUserPrefs(userId));
    setAddresses(readSavedAddresses(userId));
  }, [userId]);

  useEffect(() => {
    setAvatarFailed(false);
  }, [avatarUrl]);

  useEffect(() => {
    if (!showAddressForm || activeTab !== "alamat") return;
    const timer = window.setTimeout(() => addrLabelRef.current?.focus(), 140);
    return () => window.clearTimeout(timer);
  }, [showAddressForm, activeTab]);

  const closeModal = useCallback(() => {
    if (modalBusy) return;
    setModal({ type: "none" });
    const prev = lastFocusRef.current;
    lastFocusRef.current = null;
    if (prev && document.body.contains(prev)) {
      window.requestAnimationFrame(() => prev.focus());
    }
  }, [modalBusy]);

  const openModal = useCallback((next: ModalState) => {
    const active = document.activeElement;
    lastFocusRef.current = active instanceof HTMLElement ? active : null;
    setModal(next);
  }, []);

  useEffect(() => {
    if (modal.type === "none") return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeModal();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [modal.type, closeModal]);

  const selectTab = useCallback((next: SettingTab) => {
    setActiveTab(next);
    if (contentScrollRef.current) {
      contentScrollRef.current.scrollTo({ top: 0, behavior: "auto" });
    }
    if (typeof window !== "undefined") {
      try {
        window.history.replaceState(null, "", `#${next}`);
      } catch {
        // Abaikan jika browser membatasi replaceState
      }
    }
  }, []);

  const updatePrefs = useCallback(
    (patch: Partial<UserPrefs>) => {
      setPrefs((prev) => {
        const next: UserPrefs = { ...prev, ...patch };
        writeUserPrefs(userId ?? undefined, next);
        return next;
      });
      if (patch.theme !== undefined) {
        applyThemePref(patch.theme);
      }
    },
    [userId]
  );

  const persistAddresses = useCallback(
    (next: SavedAddress[]) => {
      setAddresses(next);
      writeSavedAddresses(userId ?? undefined, next);
    },
    [userId]
  );

  async function handleCopy(key: CopyKey, text: string, label: string) {
    const clean = text.trim();
    if (!clean) return;
    try {
      if (typeof navigator === "undefined" || !navigator.clipboard?.writeText) {
        throw new Error("Clipboard tidak tersedia");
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

  function handleRequestSaveProfile(e: FormEvent) {
    e.preventDefault();
    if (!userId || modalBusy) return;

    setProfileTouched({ fullName: true, phone: true });
    const errors = validateProfileDraft(fullName, phone);
    if (errors.fullName || errors.phone) {
      toast.error(errors.fullName ?? errors.phone ?? "Periksa data profil.");
      return;
    }

    if (!isProfileDirty) {
      toast.info("Belum ada perubahan untuk disimpan.");
      return;
    }

    openModal({
      type: "save-profile",
      fullName: fullName.trim(),
      phone: phone.trim(),
    });
  }

  function handleRevertProfile() {
    setFullName(profileBaseline.fullName);
    setPhone(profileBaseline.phone);
    setProfileTouched({ fullName: false, phone: false });
  }

  function handleOpenNewAddress() {
    setEditingAddressId(null);
    setAddrForm(
      createEmptyAddressForm(
        displayName,
        phone || profilePhone,
        addresses.length === 0
      )
    );
    setAddrTouched({ recipient: false, phone: false, address: false });
    setShowAddressForm(true);
  }

  function handleOpenEditAddress(addr: SavedAddress) {
    setEditingAddressId(addr.id);
    setAddrForm({
      label: addr.label,
      recipient: addr.recipient,
      phone: addr.phone,
      address: addr.address,
      note: addr.note,
      isDefault: addr.isDefault,
    });
    setAddrTouched({ recipient: false, phone: false, address: false });
    setShowAddressForm(true);
  }

  function handleCloseAddressForm() {
    setShowAddressForm(false);
    setEditingAddressId(null);
    setAddrTouched({ recipient: false, phone: false, address: false });
  }

  function handleRequestSaveAddress(e: FormEvent) {
    e.preventDefault();
    setAddrTouched({ recipient: true, phone: true, address: true });
    const errors = validateAddressForm(addrForm);
    if (errors.address || errors.phone || errors.recipient) {
      toast.error(
        errors.address ??
          errors.phone ??
          errors.recipient ??
          "Periksa isian alamat."
      );
      return;
    }

    openModal({
      type: "save-address",
      mode: editingAddressId ? "edit" : "create",
      label: addrForm.label.trim() || "Rumah",
    });
  }

  function handleImportProfileAddress() {
    if (profileAddress.trim().length < 10) return;
    const newId =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? `addr-${crypto.randomUUID()}`
        : `addr-${Date.now()}`;
    const imported: SavedAddress = {
      id: newId,
      label: "Rumah",
      recipient: displayName,
      phone: phone || profilePhone,
      address: profileAddress.trim(),
      note: "",
      isDefault: addresses.length === 0,
    };
    persistAddresses([imported, ...addresses]);
    toast.success("Alamat dari profil ditambahkan.");
  }

  function handleSetDefaultAddress(id: string) {
    persistAddresses(addresses.map((a) => ({ ...a, isDefault: a.id === id })));
    toast.success("Alamat utama diperbarui.");
  }

  function handleSelectPaymentMethod(method: PaymentMethod) {
    let nextProvider: PaymentProvider = "";
    if (method === "qris") {
      nextProvider =
        prefs.paymentProvider === "dana" || prefs.paymentProvider === "gopay"
          ? prefs.paymentProvider
          : "dana";
    } else if (method === "bank_transfer") {
      nextProvider =
        prefs.paymentProvider === "seabank" || prefs.paymentProvider === "jago"
          ? prefs.paymentProvider
          : "seabank";
    }
    updatePrefs({ paymentMethod: method, paymentProvider: nextProvider });
    toast.success(`Pembayaran default: ${PAYMENT_LABELS[method]}`);
  }

  function handleToggleAllNotifs(enable: boolean) {
    updatePrefs({
      notifOrders: enable,
      notifPromos: enable,
      notifFavorites: enable,
      notifWhatsapp: enable,
    });
    toast.success(
      enable ? "Semua notifikasi diaktifkan." : "Semua notifikasi disenyapkan."
    );
  }

  function handleRequestChangePassword(e: FormEvent) {
    e.preventDefault();
    if (modalBusy) return;
    if (newPassword.length < 6) {
      toast.error("Kata sandi baru minimal 6 karakter.");
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error("Konfirmasi kata sandi tidak cocok.");
      return;
    }
    openModal({ type: "change-password" });
  }

  function handleExportData() {
    if (!userId) return;
    try {
      const payload = {
        app: "Reefite",
        exportedAt: new Date().toISOString(),
        account: {
          id: userId,
          name: displayName,
          email: userEmail || null,
          phone: profilePhone || null,
        },
        preferences: prefs,
        savedAddresses: addresses,
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const stamp = new Date().toISOString().slice(0, 10);
      const link = document.createElement("a");
      link.href = url;
      link.download = `reefite-pengaturan-${stamp}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast.success("Data pengaturan berhasil diunduh.");
    } catch {
      toast.error("Gagal mengekspor data pengaturan.");
    }
  }

  async function handleConfirmModal() {
    if (modalBusy) return;

    if (modal.type === "save-profile") {
      if (!userId) return;
      setModalBusy(true);
      try {
        const supabase = createClient();
        const { error } = await supabase
          .from("profiles")
          .update({
            full_name: modal.fullName,
            phone: modal.phone || null,
          })
          .eq("id", userId);
        if (error) throw error;

        if (!mountedRef.current) return;
        setProfileBaseline({ fullName: modal.fullName, phone: modal.phone });
        setFullName(modal.fullName);
        setPhone(modal.phone);
        setProfileTouched({ fullName: false, phone: false });

        try {
          await refreshProfile?.();
        } catch {
          // Data sudah tersimpan di DB
        }

        if (mountedRef.current) {
          setModalBusy(false);
          closeModal();
          toast.success("Perubahan profil disimpan.");
        }
      } catch (err) {
        if (mountedRef.current) {
          setModalBusy(false);
          toast.error(
            err instanceof Error ? err.message : "Gagal memperbarui profil."
          );
        }
      }
      return;
    }

    if (modal.type === "save-address") {
      const cleanLabel = addrForm.label.trim() || "Rumah";
      const cleanRecipient = addrForm.recipient.trim() || displayName;
      const cleanPhone = addrForm.phone.trim() || phone || profilePhone;
      const cleanAddress = addrForm.address.trim();
      const cleanNote = addrForm.note.trim();

      if (editingAddressId) {
        const makeDefault = addrForm.isDefault || addresses.length === 1;
        const updated = addresses.map((item) => {
          if (item.id === editingAddressId) {
            return {
              ...item,
              label: cleanLabel,
              recipient: cleanRecipient,
              phone: cleanPhone,
              address: cleanAddress,
              note: cleanNote,
              isDefault: makeDefault,
            };
          }
          return makeDefault ? { ...item, isDefault: false } : item;
        });
        if (!updated.some((item) => item.isDefault) && updated.length > 0) {
          const firstId = updated[0]?.id;
          persistAddresses(
            updated.map((item) => ({ ...item, isDefault: item.id === firstId }))
          );
        } else {
          persistAddresses(updated);
        }
        toast.success("Alamat berhasil diperbarui.");
      } else {
        const newId =
          typeof crypto !== "undefined" &&
          typeof crypto.randomUUID === "function"
            ? `addr-${crypto.randomUUID()}`
            : `addr-${Date.now()}`;
        const makeDefault = addrForm.isDefault || addresses.length === 0;
        const created: SavedAddress = {
          id: newId,
          label: cleanLabel,
          recipient: cleanRecipient,
          phone: cleanPhone,
          address: cleanAddress,
          note: cleanNote,
          isDefault: makeDefault,
        };
        const base = makeDefault
          ? addresses.map((a) => ({ ...a, isDefault: false }))
          : addresses;
        persistAddresses([created, ...base]);
        toast.success("Alamat baru disimpan.");
      }

      handleCloseAddressForm();
      closeModal();
      return;
    }

    if (modal.type === "change-password") {
      setModalBusy(true);
      try {
        const supabase = createClient();
        const { error } = await supabase.auth.updateUser({
          password: newPassword,
        });
        if (error) throw error;
        if (!mountedRef.current) return;
        setNewPassword("");
        setConfirmPassword("");
        setShowPass(false);
        setModalBusy(false);
        closeModal();
        toast.success("Kata sandi berhasil diperbarui.");
      } catch (err) {
        if (mountedRef.current) {
          setModalBusy(false);
          toast.error(
            err instanceof Error ? err.message : "Gagal memperbarui kata sandi."
          );
        }
      }
      return;
    }

    if (modal.type === "delete-address") {
      const remaining = addresses.filter((a) => a.id !== modal.address.id);
      if (remaining.length > 0 && !remaining.some((a) => a.isDefault)) {
        const firstId = remaining[0]?.id;
        persistAddresses(
          remaining.map((a) => ({ ...a, isDefault: a.id === firstId }))
        );
      } else {
        persistAddresses(remaining);
      }
      if (editingAddressId === modal.address.id) {
        handleCloseAddressForm();
      }
      closeModal();
      toast.info("Alamat dihapus.");
      return;
    }

    if (modal.type === "reset-notif") {
      if (userId) {
        try {
          window.localStorage.removeItem(`wmz_read_notifs_${userId}`);
          window.dispatchEvent(new CustomEvent(NOTIF_RESET_EVENT));
          toast.success("Status baca notifikasi direset.");
        } catch {
          toast.error("Gagal mereset status baca notifikasi.");
        }
      }
      closeModal();
      return;
    }

    if (modal.type === "reset-prefs") {
      setPrefs(DEFAULT_PREFS);
      writeUserPrefs(userId ?? undefined, DEFAULT_PREFS);
      applyThemePref(DEFAULT_PREFS.theme);
      closeModal();
      toast.success("Semua preferensi dikembalikan ke bawaan.");
      return;
    }

    if (modal.type === "signout-current") {
      setModalBusy(true);
      try {
        await Promise.resolve(signOut());
        if (mountedRef.current) {
          setModalBusy(false);
          closeModal();
        }
      } catch {
        if (mountedRef.current) {
          setModalBusy(false);
          toast.error("Gagal keluar dari akun. Coba lagi.");
        }
      }
      return;
    }

    if (modal.type === "signout-all") {
      setModalBusy(true);
      try {
        const supabase = createClient();
        const { error } = await supabase.auth.signOut({ scope: "global" });
        if (error) throw error;
        if (mountedRef.current) {
          setModalBusy(false);
          closeModal();
          toast.info("Anda keluar dari semua perangkat.");
          router.push("/login");
        }
      } catch {
        if (mountedRef.current) {
          setModalBusy(false);
          toast.error("Gagal mengakhiri semua sesi. Silakan coba lagi.");
        }
      }
    }
  }

  async function handleDeactivateRequest() {
    if (deleteConfirmText !== "HAPUS" || !userId) return;
    const summary = `Permintaan penonaktifan akun Reefite — Nama: ${displayName} | Email: ${userEmail || "-"} | ID: ${userId}`;
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(summary);
        toast.info(
          "Ringkasan akun disalin. Silakan kirim ke admin Reefite untuk verifikasi."
        );
      } else {
        toast.info(
          "Hubungi admin Reefite untuk menyelesaikan penonaktifan akun."
        );
      }
    } catch {
      toast.info("Hubungi admin Reefite untuk menyelesaikan penonaktifan akun.");
    }
    setDeleteConfirmText("");
    setShowDeleteBox(false);
    try {
      await Promise.resolve(signOut());
    } catch {
      // Abaikan jika sesi sudah berakhir
    }
  }

  const inputBaseClass =
    "w-full min-w-0 rounded-2xl border bg-[#F7F8FA] px-3.5 py-2.5 text-sm text-[#141A21] placeholder:text-slate-400 transition focus:bg-white focus:outline-none focus:ring-2 dark:bg-[#171F28] dark:text-white dark:placeholder:text-slate-500 dark:focus:bg-[#1E2732]";
  const inputNormalClass =
    "border-black/[0.08] focus:border-[#B8890D] focus:ring-[#F5C242]/25 dark:border-white/[0.1] dark:focus:border-[#F5C242] dark:focus:ring-[#F5C242]/20";
  const inputErrorClass =
    "border-rose-500/70 focus:border-rose-500 focus:ring-rose-500/15 dark:border-rose-400/70 dark:focus:border-rose-400";

  const modalConfig = (() => {
    if (modal.type === "save-profile") {
      return {
        tone: "accent" as const,
        icon: <Save className="size-5 shrink-0" strokeWidth={1.9} />,
        title: "Simpan Perubahan Profil?",
        description: `Data akun akan diperbarui menjadi "${modal.fullName}"${modal.phone ? ` dengan nomor ${modal.phone}` : " tanpa nomor WhatsApp"}.`,
        confirmLabel: "Ya, Simpan",
        busyLabel: "Menyimpan…",
      };
    }
    if (modal.type === "save-address") {
      return {
        tone: "accent" as const,
        icon: <MapPin className="size-5 shrink-0" strokeWidth={1.9} />,
        title:
          modal.mode === "edit"
            ? `Perbarui Alamat "${modal.label}"?`
            : `Simpan Alamat "${modal.label}"?`,
        description:
          modal.mode === "edit"
            ? "Perubahan detail alamat akan langsung digunakan untuk checkout berikutnya."
            : "Alamat baru ini akan ditambahkan ke daftar pengiriman Anda.",
        confirmLabel: modal.mode === "edit" ? "Ya, Perbarui" : "Ya, Simpan",
        busyLabel: "Menyimpan…",
      };
    }
    if (modal.type === "change-password") {
      return {
        tone: "accent" as const,
        icon: <KeyRound className="size-5 shrink-0" strokeWidth={1.9} />,
        title: "Perbarui Kata Sandi?",
        description:
          "Setelah disimpan, gunakan kata sandi baru ini saat masuk ke akun Reefite berikutnya.",
        confirmLabel: "Ya, Perbarui",
        busyLabel: "Memperbarui…",
      };
    }
    if (modal.type === "delete-address") {
      return {
        tone: "danger" as const,
        icon: <Trash2 className="size-5 shrink-0" strokeWidth={1.9} />,
        title: `Hapus alamat "${modal.address.label}"?`,
        description:
          "Alamat ini akan dihapus dari daftar tersimpan Anda. Anda dapat menambahkannya kembali kapan saja.",
        confirmLabel: "Ya, Hapus",
        busyLabel: "Menghapus…",
      };
    }
    if (modal.type === "reset-notif") {
      return {
        tone: "accent" as const,
        icon: <RotateCcw className="size-5 shrink-0" strokeWidth={1.9} />,
        title: "Reset Status Baca Notifikasi?",
        description:
          "Semua notifikasi yang pernah Anda baca akan ditandai ulang sebagai belum dibaca.",
        confirmLabel: "Reset Sekarang",
        busyLabel: "Mereset…",
      };
    }
    if (modal.type === "reset-prefs") {
      return {
        tone: "danger" as const,
        icon: <RotateCcw className="size-5 shrink-0" strokeWidth={1.9} />,
        title: "Kembalikan Preferensi ke Bawaan?",
        description:
          "Pilihan pengiriman, pembayaran, notifikasi, dan tema akan direset. Daftar alamat Anda tetap aman.",
        confirmLabel: "Ya, Reset",
        busyLabel: "Mereset…",
      };
    }
    if (modal.type === "signout-current") {
      return {
        tone: "danger" as const,
        icon: <LogOut className="size-5 shrink-0" strokeWidth={1.9} />,
        title: "Keluar dari Akun?",
        description: `Sesi aktif atas nama ${displayName} pada perangkat ini akan diakhiri.`,
        confirmLabel: "Ya, Keluar",
        busyLabel: "Mengeluarkan…",
      };
    }
    if (modal.type === "signout-all") {
      return {
        tone: "danger" as const,
        icon: <LogOut className="size-5 shrink-0" strokeWidth={1.9} />,
        title: "Keluar dari Semua Perangkat?",
        description:
          "Seluruh sesi login Reefite di HP, laptop, maupun browser lain akan segera dihentikan.",
        confirmLabel: "Akhiri Semua Sesi",
        busyLabel: "Memproses…",
      };
    }
    return null;
  })();

  if (!user) {
    return (
      <MotionConfig reducedMotion="user">
        <section className="container-page flex min-h-[75vh] items-center justify-center pb-32 pt-20 lg:pt-24">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.28, ease: EASE_OUT }}
            className="flex w-full max-w-md flex-col items-center rounded-3xl border border-black/[0.06] bg-white p-7 text-center dark:border-white/[0.08] dark:bg-[#141B22] sm:p-9"
          >
            <div className="flex size-12 items-center justify-center rounded-2xl bg-[#F5C242]/18 text-[#B8890D] dark:bg-[#F5C242]/15 dark:text-[#F5C242]">
              <Lock className="size-5 shrink-0" strokeWidth={1.9} />
            </div>
            <h1 className="mt-4 font-display text-2xl font-bold tracking-tight text-[#141A21] dark:text-white">
              Masuk untuk Mengatur Akun
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-slate-500 dark:text-slate-400">
              Kelola profil, alamat, metode pembayaran, notifikasi, dan tema
              setelah masuk ke akun Reefite Anda.
            </p>
            <Link
              href="/login?next=/pengaturan"
              className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#F5C242] px-6 py-3 text-sm font-bold text-[#141A21] transition hover:-translate-y-0.5 hover:bg-[#E8B32E] sm:w-auto"
            >
              <LogIn className="size-4 shrink-0" strokeWidth={2} />
              <span>Masuk / Daftar</span>
            </Link>
          </motion.div>
        </section>
      </MotionConfig>
    );
  }

  return (
    <MotionConfig reducedMotion="user">
      <section className="container-page overflow-x-clip pb-32 pt-20 lg:flex lg:h-[100dvh] lg:flex-col lg:overflow-hidden lg:pb-6 lg:pt-24">
        <div className="mx-auto flex w-full max-w-6xl flex-col lg:min-h-0 lg:flex-1">
          {/* Header Halaman (Tetap di atas pada Desktop) */}
          <motion.header
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.28, ease: EASE_OUT }}
            className="flex shrink-0 flex-col gap-3 border-b border-black/[0.06] pb-4 dark:border-white/[0.08] sm:flex-row sm:items-end sm:justify-between lg:pb-5"
          >
            <div className="min-w-0">
              <p className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#B8890D] dark:text-[#F5C242]">
                <span
                  className="size-1.5 shrink-0 rounded-full bg-[#F5C242]"
                  aria-hidden="true"
                />
                <span>Preferensi Akun</span>
              </p>
              <h1 className="mt-1.5 font-display text-2xl font-bold tracking-tight text-[#141A21] dark:text-white sm:text-3xl">
                Pengaturan
              </h1>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 sm:text-sm">
                Kelola profil, pengiriman, pembayaran, notifikasi, tampilan, dan
                keamanan akun Reefite Anda.
              </p>
            </div>

            <Link
              href="/profile"
              className="group inline-flex w-fit shrink-0 items-center gap-1.5 rounded-full border border-black/[0.08] bg-white px-4 py-2 text-xs font-semibold text-[#141A21] transition hover:-translate-y-0.5 hover:border-black/[0.16] dark:border-white/[0.08] dark:bg-[#141B22] dark:text-white dark:hover:border-white/[0.18]"
            >
              <span>Lihat Profil</span>
              <ArrowRight
                className="size-3.5 shrink-0 text-slate-400 transition-transform duration-200 group-hover:translate-x-0.5"
                strokeWidth={1.9}
              />
            </Link>
          </motion.header>

          {/* Grid Utama dengan DUA AREA SCROLL INDEPENDEN di Desktop */}
          <div className="mt-5 grid min-h-0 flex-1 grid-cols-1 gap-6 lg:mt-6 lg:grid-cols-[268px_minmax(0,1fr)] lg:gap-7">
            {/* SIDEBAR (Scroll Independen) */}
            <aside
              aria-label="Navigasi pengaturan"
              className={`min-w-0 space-y-4 lg:pr-2 ${SCROLL_AREA_CLASS}`}
            >
              {/* Kartu Akun Ringkas */}
              <div className="flex items-center gap-3 rounded-2xl border border-black/[0.06] bg-white p-3.5 dark:border-white/[0.08] dark:bg-[#141B22]">
                <span className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#141A21] font-display text-sm font-bold text-white dark:bg-[#F5C242] dark:text-[#141A21]">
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
                    initials
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-display text-sm font-bold tracking-tight text-[#141A21] dark:text-white">
                    {displayName}
                  </p>
                  <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                    {userEmail || roleLabel}
                  </p>
                </div>
              </div>

              {/* Pencarian Pengaturan */}
              <div className="space-y-1.5">
                <div className="relative">
                  <Search
                    className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400 dark:text-slate-500"
                    strokeWidth={1.8}
                  />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && searchResults[0]) {
                        e.preventDefault();
                        selectTab(searchResults[0].tab);
                        setSearchQuery("");
                      } else if (e.key === "Escape") {
                        setSearchQuery("");
                      }
                    }}
                    placeholder="Cari pengaturan…"
                    aria-label="Cari pengaturan"
                    className="w-full rounded-full border border-black/[0.08] bg-white py-2 pl-10 pr-9 text-xs text-[#141A21] placeholder:text-slate-400 transition focus:border-[#B8890D] focus:outline-none focus:ring-2 focus:ring-[#F5C242]/25 dark:border-white/[0.08] dark:bg-[#141B22] dark:text-white dark:placeholder:text-slate-500 dark:focus:border-[#F5C242]"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery("")}
                      aria-label="Hapus pencarian"
                      className="absolute right-2.5 top-1/2 flex size-5 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-slate-400 hover:bg-black/[0.06] hover:text-[#141A21] dark:hover:bg-white/[0.1] dark:hover:text-white"
                    >
                      <X className="size-3" strokeWidth={2.2} />
                    </button>
                  )}
                </div>

                {/* Hasil pencarian inline agar tidak terpotong overflow sidebar */}
                <AnimatePresence>
                  {searchQuery.trim().length > 0 && (
                    <motion.div
                      initial={{ opacity: 0, y: -4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      transition={{ duration: 0.15, ease: EASE_OUT }}
                      className="overflow-hidden rounded-2xl border border-black/[0.08] bg-white p-1.5 dark:border-white/[0.1] dark:bg-[#141B22]"
                    >
                      {searchResults.length === 0 ? (
                        <p className="px-3 py-2.5 text-center text-xs text-slate-500 dark:text-slate-400">
                          Tidak ada hasil untuk &ldquo;{searchQuery.trim()}
                          &rdquo;
                        </p>
                      ) : (
                        <div className="divide-y divide-black/[0.04] dark:divide-white/[0.06]">
                          {searchResults.map((item) => (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => {
                                selectTab(item.tab);
                                setSearchQuery("");
                              }}
                              className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl px-3 py-2 text-left transition hover:bg-[#F7F8FA] dark:hover:bg-[#1E2732]"
                            >
                              <div className="min-w-0">
                                <p className="truncate text-xs font-semibold text-[#141A21] dark:text-white">
                                  {item.title}
                                </p>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                  {item.hint}
                                </p>
                              </div>
                              <ArrowRight
                                className="size-3.5 shrink-0 text-slate-400"
                                strokeWidth={1.8}
                              />
                            </button>
                          ))}
                        </div>
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Navigasi Desktop */}
              <nav
                aria-label="Menu pengaturan desktop"
                role="tablist"
                aria-orientation="vertical"
                className="hidden space-y-1 lg:block"
              >
                {TABS.map((tab) => {
                  const Icon = tab.icon;
                  const active = activeTab === tab.key;
                  const showDirtyDot = tab.key === "profil" && isProfileDirty;
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      aria-controls={`${idBase}-panel`}
                      onClick={() => selectTab(tab.key)}
                      className={`relative flex w-full cursor-pointer items-center gap-3 rounded-full px-4 py-2.5 text-left text-sm font-semibold transition-colors ${
                        active
                          ? "text-[#141A21]"
                          : "text-slate-600 hover:bg-black/[0.04] hover:text-[#141A21] dark:text-slate-400 dark:hover:bg-white/[0.06] dark:hover:text-white"
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId={`${idBase}-nav-desktop`}
                          transition={{
                            type: "spring",
                            stiffness: 460,
                            damping: 36,
                          }}
                          className="absolute inset-0 rounded-full bg-[#F5C242]"
                          aria-hidden="true"
                        />
                      )}
                      <Icon
                        className="relative z-10 size-4 shrink-0"
                        strokeWidth={active ? 2.1 : 1.75}
                      />
                      <span className="relative z-10 flex-1 truncate">
                        {tab.label}
                      </span>
                      {showDirtyDot && (
                        <span
                          className={`relative z-10 size-2 shrink-0 rounded-full ${
                            active ? "bg-[#141A21]" : "bg-[#F5C242]"
                          }`}
                          title="Ada perubahan belum disimpan"
                        />
                      )}
                    </button>
                  );
                })}
              </nav>

              {/* Navigasi Mobile */}
              <nav
                aria-label="Menu pengaturan"
                role="tablist"
                className="flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:hidden"
              >
                {TABS.map((tab) => {
                  const Icon = tab.icon;
                  const active = activeTab === tab.key;
                  const showDirtyDot = tab.key === "profil" && isProfileDirty;
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      aria-controls={`${idBase}-panel`}
                      onClick={() => selectTab(tab.key)}
                      className={`relative inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold transition-colors ${
                        active
                          ? "text-[#141A21]"
                          : "border border-black/[0.06] bg-white text-slate-600 dark:border-white/[0.08] dark:bg-[#141B22] dark:text-slate-300"
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId={`${idBase}-nav-mobile`}
                          transition={{
                            type: "spring",
                            stiffness: 460,
                            damping: 36,
                          }}
                          className="absolute inset-0 rounded-full bg-[#F5C242]"
                          aria-hidden="true"
                        />
                      )}
                      <Icon
                        className="relative z-10 size-3.5 shrink-0"
                        strokeWidth={active ? 2.1 : 1.75}
                      />
                      <span className="relative z-10 whitespace-nowrap">
                        {tab.shortLabel}
                      </span>
                      {showDirtyDot && (
                        <span
                          className={`relative z-10 size-1.5 shrink-0 rounded-full ${
                            active ? "bg-[#141A21]" : "bg-[#F5C242]"
                          }`}
                        />
                      )}
                    </button>
                  );
                })}
              </nav>

              {/* Ringkasan Konfigurasi Default (Desktop) */}
              <div className="hidden rounded-2xl border border-black/[0.06] bg-white p-4 dark:border-white/[0.08] dark:bg-[#141B22] lg:block">
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">
                  Default Checkout
                </p>
                <div className="mt-2.5 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500 dark:text-slate-400">
                      Antar
                    </span>
                    <span className="truncate font-semibold text-[#141A21] dark:text-white">
                      {prefs.deliveryMethod === "delivery" ? "Kurir" : "Pickup"}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500 dark:text-slate-400">
                      Bayar
                    </span>
                    <span className="truncate font-semibold text-[#141A21] dark:text-white">
                      {checkoutPreviewLabel.replace("Bayar di Tempat ", "")}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500 dark:text-slate-400">
                      Notifikasi
                    </span>
                    <span className="font-mono font-semibold tabular-nums text-[#141A21] dark:text-white">
                      {activeNotifCount}/4
                    </span>
                  </div>
                </div>
              </div>
            </aside>

            {/* PANEL KONTEN (Scroll Independen) */}
            <main
              ref={contentScrollRef}
              id={`${idBase}-panel`}
              role="tabpanel"
              className={`min-w-0 rounded-3xl border border-black/[0.06] bg-white dark:border-white/[0.08] dark:bg-[#141B22] ${SCROLL_AREA_CLASS}`}
            >
              <AnimatePresence mode="wait" initial={false}>
                {/* TAB 1: AKUN & PROFIL */}
                {activeTab === "profil" && (
                  <motion.form
                    key="tab-profil"
                    onSubmit={handleRequestSaveProfile}
                    noValidate
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.2, ease: EASE_OUT }}
                  >
                    <div className="sticky top-0 z-10 flex flex-col gap-3 rounded-t-3xl border-b border-black/[0.06] bg-white px-5 py-5 dark:border-white/[0.08] dark:bg-[#141B22] sm:flex-row sm:items-center sm:justify-between sm:px-7">
                      <div>
                        <h2 className="font-display text-lg font-bold tracking-tight text-[#141A21] dark:text-white sm:text-xl">
                          Akun & Profil
                        </h2>
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 sm:text-sm">
                          Identitas pelanggan dan nomor WhatsApp aktif untuk
                          konfirmasi kurir.
                        </p>
                      </div>
                      <span className="inline-flex w-fit shrink-0 items-center rounded-full border border-black/[0.06] bg-[#F7F8FA] px-3 py-1 text-[11px] font-semibold text-slate-600 dark:border-white/[0.08] dark:bg-[#171F28] dark:text-slate-300">
                        {roleLabel}
                      </span>
                    </div>

                    <div className="divide-y divide-black/[0.06] px-5 dark:divide-white/[0.08] sm:px-7">
                      <SettingRow
                        title="Foto Profil"
                        description="Tampil di bilah navigasi, halaman akun, dan riwayat pesanan."
                        control={
                          <Link
                            href="/profile"
                            className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.08] bg-[#F7F8FA] px-3.5 py-2 text-xs font-semibold text-[#141A21] transition hover:bg-black/[0.04] dark:border-white/[0.1] dark:bg-[#171F28] dark:text-white dark:hover:bg-[#1E2732]"
                          >
                            <span>Kelola Foto</span>
                          </Link>
                        }
                      >
                        <div className="flex items-center gap-3.5">
                          <span className="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-full border border-black/[0.08] bg-[#141A21] font-display text-base font-bold text-white dark:border-white/[0.12] dark:bg-[#F5C242] dark:text-[#141A21]">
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
                              initials
                            )}
                          </span>
                          <div className="min-w-0 text-xs text-slate-500 dark:text-slate-400">
                            <p className="font-semibold text-[#141A21] dark:text-white">
                              {avatarUrl
                                ? "Foto aktif tersinkronisasi"
                                : "Menggunakan inisial nama"}
                            </p>
                            <p className="mt-0.5">
                              Unggah JPG, PNG, atau WebP melalui halaman Profil.
                            </p>
                          </div>
                        </div>
                      </SettingRow>

                      <div className="grid grid-cols-1 gap-4 py-5 sm:grid-cols-2">
                        <div className="min-w-0">
                          <div className="mb-1.5 flex items-center justify-between gap-2">
                            <label
                              htmlFor={fullNameId}
                              className="text-xs font-semibold text-[#141A21] dark:text-white"
                            >
                              Nama Lengkap{" "}
                              <span className="text-rose-500">*</span>
                            </label>
                            <span className="font-mono text-[11px] tabular-nums text-slate-400 dark:text-slate-500">
                              {fullName.length}/100
                            </span>
                          </div>
                          <input
                            id={fullNameId}
                            type="text"
                            maxLength={100}
                            value={fullName}
                            onChange={(e) => setFullName(e.target.value)}
                            onBlur={() =>
                              setProfileTouched((p) => ({
                                ...p,
                                fullName: true,
                              }))
                            }
                            placeholder="Contoh: Budi Santoso"
                            aria-invalid={Boolean(
                              profileTouched.fullName && profileErrors.fullName
                            )}
                            className={`${inputBaseClass} ${
                              profileTouched.fullName && profileErrors.fullName
                                ? inputErrorClass
                                : inputNormalClass
                            }`}
                          />
                          {profileTouched.fullName && profileErrors.fullName && (
                            <p
                              role="alert"
                              className="mt-1.5 text-[11px] font-medium text-rose-600 dark:text-rose-400"
                            >
                              {profileErrors.fullName}
                            </p>
                          )}
                        </div>

                        <div className="min-w-0">
                          <div className="mb-1.5 flex items-center justify-between gap-2">
                            <label
                              htmlFor={phoneId}
                              className="text-xs font-semibold text-[#141A21] dark:text-white"
                            >
                              No. WhatsApp / HP
                            </label>
                            <span className="font-mono text-[11px] tabular-nums text-slate-400 dark:text-slate-500">
                              {phone.length}/20
                            </span>
                          </div>
                          <div className="flex gap-2">
                            <input
                              id={phoneId}
                              type="tel"
                              inputMode="tel"
                              maxLength={20}
                              value={phone}
                              onChange={(e) => setPhone(e.target.value)}
                              onBlur={() =>
                                setProfileTouched((p) => ({
                                  ...p,
                                  phone: true,
                                }))
                              }
                              placeholder="08xxxxxxxxxx"
                              aria-invalid={Boolean(
                                profileTouched.phone && profileErrors.phone
                              )}
                              className={`${inputBaseClass} font-mono tabular-nums ${
                                profileTouched.phone && profileErrors.phone
                                  ? inputErrorClass
                                  : inputNormalClass
                              }`}
                            />
                            {phone.trim() && (
                              <button
                                type="button"
                                onClick={() =>
                                  void handleCopy("phone", phone, "Nomor HP")
                                }
                                aria-label="Salin nomor HP"
                                title="Salin nomor HP"
                                className="flex size-[42px] shrink-0 cursor-pointer items-center justify-center rounded-2xl border border-black/[0.08] bg-[#F7F8FA] text-slate-500 transition hover:text-[#141A21] dark:border-white/[0.1] dark:bg-[#171F28] dark:text-slate-400 dark:hover:text-white"
                              >
                                {copiedKey === "phone" ? (
                                  <Check
                                    className="size-4 text-emerald-600 dark:text-emerald-400"
                                    strokeWidth={2.3}
                                  />
                                ) : (
                                  <Copy className="size-4" strokeWidth={1.75} />
                                )}
                              </button>
                            )}
                          </div>
                          {profileTouched.phone && profileErrors.phone && (
                            <p
                              role="alert"
                              className="mt-1.5 text-[11px] font-medium text-rose-600 dark:text-rose-400"
                            >
                              {profileErrors.phone}
                            </p>
                          )}
                        </div>
                      </div>

                      <SettingRow
                        title="Email Akun"
                        description={
                          isOAuthUser
                            ? "Dikelola oleh akun Google Anda (tidak dapat diubah)."
                            : "Digunakan untuk login dan pemulihan akun."
                        }
                        control={
                          <button
                            type="button"
                            onClick={() =>
                              void handleCopy("email", userEmail, "Email")
                            }
                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-black/[0.08] bg-[#F7F8FA] px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:text-[#141A21] dark:border-white/[0.1] dark:bg-[#171F28] dark:text-slate-300 dark:hover:text-white"
                          >
                            {copiedKey === "email" ? (
                              <Check
                                className="size-3.5 text-emerald-600 dark:text-emerald-400"
                                strokeWidth={2.4}
                              />
                            ) : (
                              <Copy className="size-3.5" strokeWidth={1.75} />
                            )}
                            <span>
                              {copiedKey === "email" ? "Disalin" : "Salin"}
                            </span>
                          </button>
                        }
                      >
                        <p className="inline-flex max-w-full items-center gap-2 rounded-xl bg-[#F7F8FA] px-3 py-2 text-xs font-medium text-slate-600 dark:bg-[#171F28] dark:text-slate-300">
                          <Lock
                            className="size-3.5 shrink-0 text-slate-400"
                            strokeWidth={1.9}
                          />
                          <span className="truncate">{userEmail || "-"}</span>
                        </p>
                      </SettingRow>

                      <SettingRow
                        title="ID Akun"
                        description="Kode unik akun untuk bantuan atau verifikasi admin."
                        control={
                          <button
                            type="button"
                            onClick={() =>
                              void handleCopy("userId", userId ?? "", "ID Akun")
                            }
                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-black/[0.08] bg-[#F7F8FA] px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:text-[#141A21] dark:border-white/[0.1] dark:bg-[#171F28] dark:text-slate-300 dark:hover:text-white"
                          >
                            {copiedKey === "userId" ? (
                              <Check
                                className="size-3.5 text-emerald-600 dark:text-emerald-400"
                                strokeWidth={2.4}
                              />
                            ) : (
                              <Copy className="size-3.5" strokeWidth={1.75} />
                            )}
                            <span>
                              {copiedKey === "userId" ? "Disalin" : "Salin ID"}
                            </span>
                          </button>
                        }
                      >
                        <p className="truncate font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                          {userId}
                        </p>
                      </SettingRow>
                    </div>

                    <div className="sticky bottom-0 z-10 flex flex-col-reverse gap-3 rounded-b-3xl border-t border-black/[0.06] bg-[#F7F8FA] px-5 py-4 dark:border-white/[0.08] dark:bg-[#0F1419] sm:flex-row sm:items-center sm:justify-between sm:px-7">
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {isProfileDirty ? (
                          <span className="font-semibold text-[#B8890D] dark:text-[#F5C242]">
                            Ada perubahan belum disimpan.
                          </span>
                        ) : (
                          "Semua data profil sudah tersimpan."
                        )}
                      </p>
                      <div className="flex flex-col-reverse gap-2 sm:flex-row">
                        {isProfileDirty && (
                          <button
                            type="button"
                            onClick={handleRevertProfile}
                            className="inline-flex cursor-pointer items-center justify-center rounded-full border border-black/[0.08] bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-[#F7F8FA] dark:border-white/[0.1] dark:bg-[#171F28] dark:text-slate-200 dark:hover:bg-[#1E2732]"
                          >
                            Batal
                          </button>
                        )}
                        <motion.button
                          type="submit"
                          disabled={
                            modalBusy || !isProfileDirty || hasProfileErrors
                          }
                          whileTap={
                            isProfileDirty && !hasProfileErrors
                              ? { scale: 0.97 }
                              : undefined
                          }
                          className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-full bg-[#F5C242] px-5 py-2.5 text-xs font-bold text-[#141A21] transition hover:-translate-y-0.5 hover:bg-[#E8B32E] disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-y-0"
                        >
                          <Save className="size-3.5 shrink-0" strokeWidth={2} />
                          <span>Simpan Perubahan</span>
                        </motion.button>
                      </div>
                    </div>
                  </motion.form>
                )}

                {/* TAB 2: ALAMAT & PENGIRIMAN */}
                {activeTab === "alamat" && (
                  <motion.div
                    key="tab-alamat"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.2, ease: EASE_OUT }}
                  >
                    <div className="sticky top-0 z-10 flex flex-col gap-3 rounded-t-3xl border-b border-black/[0.06] bg-white px-5 py-5 dark:border-white/[0.08] dark:bg-[#141B22] sm:flex-row sm:items-center sm:justify-between sm:px-7">
                      <div>
                        <h2 className="font-display text-lg font-bold tracking-tight text-[#141A21] dark:text-white sm:text-xl">
                          Alamat & Pengiriman
                        </h2>
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 sm:text-sm">
                          Atur cara pengambilan default dan simpan beberapa
                          alamat langganan.
                        </p>
                      </div>
                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.97 }}
                        onClick={
                          showAddressForm && !editingAddressId
                            ? handleCloseAddressForm
                            : handleOpenNewAddress
                        }
                        className="inline-flex w-fit shrink-0 cursor-pointer items-center gap-1.5 rounded-full bg-[#F5C242] px-4 py-2 text-xs font-bold text-[#141A21] transition hover:-translate-y-0.5 hover:bg-[#E8B32E]"
                      >
                        <Plus className="size-3.5 shrink-0" strokeWidth={2.2} />
                        <span>Tambah Alamat</span>
                      </motion.button>
                    </div>

                    <div className="divide-y divide-black/[0.06] px-5 dark:divide-white/[0.08] sm:px-7">
                      <div className="py-5">
                        <p className="text-xs font-semibold text-[#141A21] dark:text-white">
                          Metode Pengambilan Default
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                          Otomatis terpilih setiap kali Anda membuka halaman
                          checkout.
                        </p>
                        <div className="mt-3.5 grid grid-cols-1 gap-3 sm:grid-cols-2">
                          {(
                            [
                              {
                                key: "delivery" as DeliveryPref,
                                title: "Diantar Kurir Warung",
                                desc: "Langsung diantar ke alamat utama Anda.",
                                icon: Truck,
                              },
                              {
                                key: "pickup" as DeliveryPref,
                                title: "Ambil di Warung",
                                desc: "Pesan online lalu ambil sendiri tanpa ongkir.",
                                icon: Store,
                              },
                            ] as const
                          ).map((opt) => {
                            const Icon = opt.icon;
                            const active = prefs.deliveryMethod === opt.key;
                            return (
                              <motion.button
                                key={opt.key}
                                type="button"
                                whileTap={{ scale: 0.98 }}
                                aria-pressed={active}
                                onClick={() => {
                                  updatePrefs({ deliveryMethod: opt.key });
                                  toast.success(
                                    `Pengiriman default: ${DELIVERY_LABELS[opt.key]}`
                                  );
                                }}
                                className={`flex cursor-pointer items-start justify-between gap-3 rounded-2xl border p-4 text-left transition ${
                                  active
                                    ? "border-[#F5C242] bg-[#F5C242]/[0.08] ring-1 ring-[#F5C242]/45 dark:bg-[#F5C242]/[0.09]"
                                    : "border-black/[0.08] bg-[#F7F8FA] hover:border-black/[0.16] dark:border-white/[0.08] dark:bg-[#171F28] dark:hover:border-white/[0.18]"
                                }`}
                              >
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-2 text-[#141A21] dark:text-white">
                                    <Icon
                                      className={`size-4 shrink-0 ${
                                        active
                                          ? "text-[#B8890D] dark:text-[#F5C242]"
                                          : "text-slate-500 dark:text-slate-400"
                                      }`}
                                      strokeWidth={1.85}
                                    />
                                    <span className="font-display text-sm font-bold tracking-tight">
                                      {opt.title}
                                    </span>
                                  </div>
                                  <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                                    {opt.desc}
                                  </p>
                                </div>
                                <span
                                  className={`mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border ${
                                    active
                                      ? "border-[#F5C242] bg-[#F5C242] text-[#141A21]"
                                      : "border-black/[0.16] dark:border-white/[0.2]"
                                  }`}
                                >
                                  {active && (
                                    <Check
                                      className="size-3 shrink-0"
                                      strokeWidth={2.8}
                                    />
                                  )}
                                </span>
                              </motion.button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="py-5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <p className="text-xs font-semibold text-[#141A21] dark:text-white">
                              Daftar Alamat Tersimpan
                            </p>
                            <span className="rounded-full bg-[#F7F8FA] px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-slate-600 dark:bg-[#171F28] dark:text-slate-300">
                              {addresses.length}
                            </span>
                          </div>

                          {!hasProfileAddressInList && (
                            <button
                              type="button"
                              onClick={handleImportProfileAddress}
                              className="cursor-pointer text-xs font-semibold text-[#B8890D] transition hover:underline dark:text-[#F5C242]"
                            >
                              + Impor dari Profil Saya
                            </button>
                          )}
                        </div>

                        <AnimatePresence initial={false}>
                          {showAddressForm && (
                            <motion.form
                              key="address-form"
                              initial={{ opacity: 0, y: -6 }}
                              animate={{ opacity: 1, y: 0 }}
                              exit={{ opacity: 0, y: -6 }}
                              transition={{ duration: 0.2, ease: EASE_OUT }}
                              onSubmit={handleRequestSaveAddress}
                              noValidate
                              className="mt-4 space-y-4 rounded-2xl border border-[#F5C242]/45 bg-[#F5C242]/[0.05] p-4 dark:border-[#F5C242]/30 dark:bg-[#171F28] sm:p-5"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <p className="font-display text-sm font-bold tracking-tight text-[#141A21] dark:text-white">
                                  {editingAddressId
                                    ? "Ubah Alamat"
                                    : "Alamat Baru"}
                                </p>
                                <button
                                  type="button"
                                  onClick={handleCloseAddressForm}
                                  aria-label="Tutup form alamat"
                                  className="flex size-7 cursor-pointer items-center justify-center rounded-full text-slate-400 hover:bg-black/[0.06] hover:text-[#141A21] dark:hover:bg-white/[0.08] dark:hover:text-white"
                                >
                                  <X className="size-4" strokeWidth={2} />
                                </button>
                              </div>

                              <div>
                                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                                  <label
                                    htmlFor={addrLabelId}
                                    className="text-xs font-semibold text-[#141A21] dark:text-white"
                                  >
                                    Label Alamat
                                  </label>
                                  <div className="flex flex-wrap gap-1.5">
                                    {LABEL_PRESETS.map((preset) => {
                                      const selected =
                                        addrForm.label.trim().toLowerCase() ===
                                        preset.toLowerCase();
                                      return (
                                        <button
                                          key={preset}
                                          type="button"
                                          onClick={() =>
                                            setAddrForm((p) => ({
                                              ...p,
                                              label: preset,
                                            }))
                                          }
                                          className={`cursor-pointer rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition ${
                                            selected
                                              ? "bg-[#F5C242] text-[#141A21]"
                                              : "border border-black/[0.08] bg-white text-slate-600 hover:border-black/[0.16] dark:border-white/[0.1] dark:bg-[#1E2732] dark:text-slate-300"
                                          }`}
                                        >
                                          {preset}
                                        </button>
                                      );
                                    })}
                                  </div>
                                </div>
                                <input
                                  ref={addrLabelRef}
                                  id={addrLabelId}
                                  type="text"
                                  maxLength={32}
                                  value={addrForm.label}
                                  onChange={(e) =>
                                    setAddrForm((p) => ({
                                      ...p,
                                      label: e.target.value,
                                    }))
                                  }
                                  placeholder="Misal: Rumah Utama"
                                  className={`${inputBaseClass} ${inputNormalClass} bg-white dark:bg-[#141B22]`}
                                />
                              </div>

                              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                <div>
                                  <label
                                    htmlFor={addrRecipientId}
                                    className="mb-1.5 block text-xs font-semibold text-[#141A21] dark:text-white"
                                  >
                                    Nama Penerima
                                  </label>
                                  <input
                                    id={addrRecipientId}
                                    type="text"
                                    maxLength={80}
                                    value={addrForm.recipient}
                                    onChange={(e) =>
                                      setAddrForm((p) => ({
                                        ...p,
                                        recipient: e.target.value,
                                      }))
                                    }
                                    onBlur={() =>
                                      setAddrTouched((p) => ({
                                        ...p,
                                        recipient: true,
                                      }))
                                    }
                                    aria-invalid={Boolean(
                                      addrTouched.recipient &&
                                        addrErrors.recipient
                                    )}
                                    placeholder={displayName}
                                    className={`${inputBaseClass} bg-white dark:bg-[#141B22] ${
                                      addrTouched.recipient &&
                                      addrErrors.recipient
                                        ? inputErrorClass
                                        : inputNormalClass
                                    }`}
                                  />
                                  {addrTouched.recipient &&
                                    addrErrors.recipient && (
                                      <p
                                        role="alert"
                                        className="mt-1 text-[11px] font-medium text-rose-600 dark:text-rose-400"
                                      >
                                        {addrErrors.recipient}
                                      </p>
                                    )}
                                </div>

                                <div>
                                  <label
                                    htmlFor={addrPhoneId}
                                    className="mb-1.5 block text-xs font-semibold text-[#141A21] dark:text-white"
                                  >
                                    No. HP Penerima
                                  </label>
                                  <input
                                    id={addrPhoneId}
                                    type="tel"
                                    inputMode="tel"
                                    maxLength={20}
                                    value={addrForm.phone}
                                    onChange={(e) =>
                                      setAddrForm((p) => ({
                                        ...p,
                                        phone: e.target.value,
                                      }))
                                    }
                                    onBlur={() =>
                                      setAddrTouched((p) => ({
                                        ...p,
                                        phone: true,
                                      }))
                                    }
                                    aria-invalid={Boolean(
                                      addrTouched.phone && addrErrors.phone
                                    )}
                                    placeholder="08xxxxxxxxxx"
                                    className={`${inputBaseClass} bg-white font-mono tabular-nums dark:bg-[#141B22] ${
                                      addrTouched.phone && addrErrors.phone
                                        ? inputErrorClass
                                        : inputNormalClass
                                    }`}
                                  />
                                  {addrTouched.phone && addrErrors.phone && (
                                    <p
                                      role="alert"
                                      className="mt-1 text-[11px] font-medium text-rose-600 dark:text-rose-400"
                                    >
                                      {addrErrors.phone}
                                    </p>
                                  )}
                                </div>
                              </div>

                              <div>
                                <div className="mb-1.5 flex items-center justify-between gap-2">
                                  <label
                                    htmlFor={addrTextId}
                                    className="text-xs font-semibold text-[#141A21] dark:text-white"
                                  >
                                    Alamat Lengkap{" "}
                                    <span className="text-rose-500">*</span>
                                  </label>
                                  <span className="font-mono text-[11px] tabular-nums text-slate-400 dark:text-slate-500">
                                    {addrForm.address.length}/500
                                  </span>
                                </div>
                                <textarea
                                  id={addrTextId}
                                  rows={2}
                                  maxLength={500}
                                  value={addrForm.address}
                                  onChange={(e) =>
                                    setAddrForm((p) => ({
                                      ...p,
                                      address: e.target.value,
                                    }))
                                  }
                                  onBlur={() =>
                                    setAddrTouched((p) => ({
                                      ...p,
                                      address: true,
                                    }))
                                  }
                                  aria-invalid={Boolean(
                                    addrTouched.address && addrErrors.address
                                  )}
                                  placeholder="Nama jalan, kampung, RT/RW, desa, nomor rumah…"
                                  className={`${inputBaseClass} resize-y bg-white leading-relaxed dark:bg-[#141B22] ${
                                    addrTouched.address && addrErrors.address
                                      ? inputErrorClass
                                      : inputNormalClass
                                  }`}
                                />
                                {addrTouched.address && addrErrors.address && (
                                  <p
                                    role="alert"
                                    className="mt-1 text-[11px] font-medium text-rose-600 dark:text-rose-400"
                                  >
                                    {addrErrors.address}
                                  </p>
                                )}
                              </div>

                              <div>
                                <label
                                  htmlFor={addrNoteId}
                                  className="mb-1.5 block text-xs font-semibold text-[#141A21] dark:text-white"
                                >
                                  Patokan Kurir (Opsional)
                                </label>
                                <input
                                  id={addrNoteId}
                                  type="text"
                                  maxLength={160}
                                  value={addrForm.note}
                                  onChange={(e) =>
                                    setAddrForm((p) => ({
                                      ...p,
                                      note: e.target.value,
                                    }))
                                  }
                                  placeholder="Contoh: Pagar hitam depan mushola"
                                  className={`${inputBaseClass} ${inputNormalClass} bg-white dark:bg-[#141B22]`}
                                />
                              </div>

                              <div className="flex flex-col gap-3 pt-1 sm:flex-row sm:items-center sm:justify-between">
                                <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                                  <input
                                    type="checkbox"
                                    checked={addrForm.isDefault}
                                    onChange={(e) =>
                                      setAddrForm((p) => ({
                                        ...p,
                                        isDefault: e.target.checked,
                                      }))
                                    }
                                    className="size-4 accent-[#F5C242]"
                                  />
                                  <span>Jadikan alamat utama</span>
                                </label>

                                <div className="flex flex-col-reverse gap-2 sm:flex-row">
                                  <button
                                    type="button"
                                    onClick={handleCloseAddressForm}
                                    className="inline-flex cursor-pointer items-center justify-center rounded-full border border-black/[0.08] bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-[#F7F8FA] dark:border-white/[0.1] dark:bg-[#141B22] dark:text-slate-200 dark:hover:bg-[#1E2732]"
                                  >
                                    Batal
                                  </button>
                                  <motion.button
                                    type="submit"
                                    whileTap={{ scale: 0.97 }}
                                    className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-full bg-[#F5C242] px-5 py-2 text-xs font-bold text-[#141A21] transition hover:bg-[#E8B32E]"
                                  >
                                    <Save
                                      className="size-3.5 shrink-0"
                                      strokeWidth={2}
                                    />
                                    <span>
                                      {editingAddressId
                                        ? "Perbarui Alamat"
                                        : "Simpan Alamat"}
                                    </span>
                                  </motion.button>
                                </div>
                              </div>
                            </motion.form>
                          )}
                        </AnimatePresence>

                        <div className="mt-4">
                          {addresses.length === 0 ? (
                            <div className="rounded-2xl border border-dashed border-black/[0.1] bg-[#F7F8FA] px-5 py-8 text-center dark:border-white/[0.1] dark:bg-[#171F28]/60">
                              <MapPin
                                className="mx-auto size-6 text-slate-400 dark:text-slate-500"
                                strokeWidth={1.6}
                              />
                              <p className="mt-2 font-display text-sm font-bold text-[#141A21] dark:text-white">
                                Belum ada alamat tersimpan
                              </p>
                              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                                Tambahkan alamat rumah atau kantor supaya
                                checkout berikutnya lebih cepat.
                              </p>
                            </div>
                          ) : (
                            <div className="divide-y divide-black/[0.06] overflow-hidden rounded-2xl border border-black/[0.06] dark:divide-white/[0.08] dark:border-white/[0.08]">
                              {addresses.map((addr) => {
                                const copyId: CopyKey = `addr-${addr.id}`;
                                return (
                                  <motion.div
                                    layout="position"
                                    key={addr.id}
                                    className={`flex flex-col gap-3 p-4 transition-colors sm:flex-row sm:items-start sm:justify-between ${
                                      addr.isDefault
                                        ? "bg-[#F5C242]/[0.05] dark:bg-[#F5C242]/[0.06]"
                                        : "bg-white dark:bg-[#141B22]"
                                    }`}
                                  >
                                    <div className="min-w-0 flex-1">
                                      <div className="flex flex-wrap items-center gap-2">
                                        <span className="font-display text-sm font-bold tracking-tight text-[#141A21] dark:text-white">
                                          {addr.label}
                                        </span>
                                        {addr.isDefault && (
                                          <span className="rounded-full bg-[#F5C242] px-2 py-0.5 text-[10px] font-bold text-[#141A21]">
                                            Utama
                                          </span>
                                        )}
                                        {addr.recipient && (
                                          <span className="text-xs text-slate-500 dark:text-slate-400">
                                            · {addr.recipient}
                                          </span>
                                        )}
                                      </div>

                                      <p className="mt-1 break-words text-xs leading-relaxed text-[#141A21]/90 dark:text-slate-200 sm:text-sm">
                                        {addr.address}
                                      </p>

                                      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                                        {addr.note && (
                                          <span>Patokan: {addr.note}</span>
                                        )}
                                        {addr.phone && (
                                          <span className="font-mono tabular-nums">
                                            {addr.phone}
                                          </span>
                                        )}
                                      </div>
                                    </div>

                                    <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                                      {!addr.isDefault && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            handleSetDefaultAddress(addr.id)
                                          }
                                          className="cursor-pointer rounded-full border border-black/[0.08] bg-[#F7F8FA] px-3 py-1.5 text-[11px] font-semibold text-slate-700 transition hover:border-[#F5C242] hover:text-[#141A21] dark:border-white/[0.1] dark:bg-[#171F28] dark:text-slate-300 dark:hover:border-[#F5C242] dark:hover:text-[#F5C242]"
                                        >
                                          Jadikan Utama
                                        </button>
                                      )}

                                      <button
                                        type="button"
                                        onClick={() =>
                                          void handleCopy(
                                            copyId,
                                            addr.address,
                                            "Alamat"
                                          )
                                        }
                                        aria-label="Salin alamat"
                                        title="Salin alamat"
                                        className="flex size-8 cursor-pointer items-center justify-center rounded-full text-slate-400 transition hover:bg-black/[0.05] hover:text-[#141A21] dark:text-slate-500 dark:hover:bg-white/[0.08] dark:hover:text-white"
                                      >
                                        {copiedKey === copyId ? (
                                          <Check
                                            className="size-3.5 text-emerald-600 dark:text-emerald-400"
                                            strokeWidth={2.4}
                                          />
                                        ) : (
                                          <Copy
                                            className="size-3.5"
                                            strokeWidth={1.75}
                                          />
                                        )}
                                      </button>

                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleOpenEditAddress(addr)
                                        }
                                        aria-label={`Edit alamat ${addr.label}`}
                                        title="Edit alamat"
                                        className="flex size-8 cursor-pointer items-center justify-center rounded-full text-slate-400 transition hover:bg-[#F5C242]/20 hover:text-[#141A21] dark:text-slate-500 dark:hover:bg-[#F5C242]/15 dark:hover:text-[#F5C242]"
                                      >
                                        <Pencil
                                          className="size-3.5"
                                          strokeWidth={1.75}
                                        />
                                      </button>

                                      <button
                                        type="button"
                                        onClick={() =>
                                          openModal({
                                            type: "delete-address",
                                            address: addr,
                                          })
                                        }
                                        aria-label={`Hapus alamat ${addr.label}`}
                                        title="Hapus alamat"
                                        className="flex size-8 cursor-pointer items-center justify-center rounded-full text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 dark:text-slate-500 dark:hover:bg-rose-500/12 dark:hover:text-rose-400"
                                      >
                                        <Trash2
                                          className="size-3.5"
                                          strokeWidth={1.75}
                                        />
                                      </button>
                                    </div>
                                  </motion.div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  </motion.div>
                )}

                {/* TAB 3: METODE PEMBAYARAN */}
                {activeTab === "pembayaran" && (
                  <motion.div
                    key="tab-pembayaran"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.2, ease: EASE_OUT }}
                  >
                    <div className="sticky top-0 z-10 rounded-t-3xl border-b border-black/[0.06] bg-white px-5 py-5 dark:border-white/[0.08] dark:bg-[#141B22] sm:px-7">
                      <h2 className="font-display text-lg font-bold tracking-tight text-[#141A21] dark:text-white sm:text-xl">
                        Metode Pembayaran
                      </h2>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 sm:text-sm">
                        Pilih metode dan penyedia default yang otomatis aktif
                        saat checkout.
                      </p>
                    </div>

                    <div className="space-y-5 p-5 sm:p-7">
                      <div className="flex flex-col gap-2 rounded-2xl border border-black/[0.06] bg-[#F7F8FA] px-4 py-3.5 dark:border-white/[0.08] dark:bg-[#171F28] sm:flex-row sm:items-center sm:justify-between">
                        <div>
                          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">
                            Konfigurasi Aktif
                          </p>
                          <p className="mt-0.5 font-display text-sm font-bold tracking-tight text-[#141A21] dark:text-white">
                            {checkoutPreviewLabel}
                          </p>
                        </div>
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                          Pengiriman: {DELIVERY_LABELS[prefs.deliveryMethod]}
                        </span>
                      </div>

                      <div className="divide-y divide-black/[0.06] overflow-hidden rounded-2xl border border-black/[0.08] dark:divide-white/[0.08] dark:border-white/[0.08]">
                        {(
                          [
                            {
                              key: "cod" as PaymentMethod,
                              title: "Bayar di Tempat (COD)",
                              desc: "Bayar tunai saat barang tiba atau diambil di warung.",
                              icon: Wallet,
                            },
                            {
                              key: "qris" as PaymentMethod,
                              title: "QRIS / E-Wallet",
                              desc: "Pindai kode QR melalui DANA, GoPay, atau e-wallet lainnya.",
                              icon: QrCode,
                            },
                            {
                              key: "bank_transfer" as PaymentMethod,
                              title: "Transfer Bank",
                              desc: "Transfer langsung ke rekening SeaBank atau Bank Jago.",
                              icon: Landmark,
                            },
                          ] as const
                        ).map((opt) => {
                          const Icon = opt.icon;
                          const active = prefs.paymentMethod === opt.key;
                          return (
                            <button
                              key={opt.key}
                              type="button"
                              aria-pressed={active}
                              onClick={() => handleSelectPaymentMethod(opt.key)}
                              className={`flex w-full cursor-pointer items-center gap-4 px-4 py-4 text-left transition-colors ${
                                active
                                  ? "bg-[#F5C242]/[0.08] dark:bg-[#F5C242]/[0.09]"
                                  : "bg-white hover:bg-[#F7F8FA] dark:bg-[#141B22] dark:hover:bg-[#171F28]"
                              }`}
                            >
                              <Icon
                                className={`size-5 shrink-0 ${
                                  active
                                    ? "text-[#B8890D] dark:text-[#F5C242]"
                                    : "text-slate-400 dark:text-slate-500"
                                }`}
                                strokeWidth={1.8}
                              />
                              <div className="min-w-0 flex-1">
                                <p className="font-display text-sm font-bold tracking-tight text-[#141A21] dark:text-white">
                                  {opt.title}
                                </p>
                                <p className="mt-0.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                                  {opt.desc}
                                </p>
                              </div>
                              <span
                                className={`flex size-5 shrink-0 items-center justify-center rounded-full border transition-colors ${
                                  active
                                    ? "border-[#F5C242] bg-[#F5C242] text-[#141A21]"
                                    : "border-black/[0.16] dark:border-white/[0.2]"
                                }`}
                              >
                                {active && (
                                  <Check
                                    className="size-3 shrink-0"
                                    strokeWidth={2.8}
                                  />
                                )}
                              </span>
                            </button>
                          );
                        })}
                      </div>

                      <AnimatePresence mode="wait" initial={false}>
                        {prefs.paymentMethod === "qris" && (
                          <motion.div
                            key="provider-qris"
                            initial={{ opacity: 0, y: 6 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -4 }}
                            transition={{ duration: 0.18, ease: EASE_OUT }}
                            className="space-y-2.5"
                          >
                            <p className="text-xs font-semibold text-[#141A21] dark:text-white">
                              Pilih E-Wallet Default
                            </p>
                            <div className="grid grid-cols-2 gap-2.5">
                              {(
                                [
                                  { key: "dana", label: "DANA" },
                                  { key: "gopay", label: "GoPay" },
                                ] as const
                              ).map((p) => {
                                const active = prefs.paymentProvider === p.key;
                                return (
                                  <motion.button
                                    key={p.key}
                                    type="button"
                                    whileTap={{ scale: 0.97 }}
                                    onClick={() => {
                                      updatePrefs({ paymentProvider: p.key });
                                      toast.success(
                                        `E-wallet default: ${p.label}`
                                      );
                                    }}
                                    className={`cursor-pointer rounded-2xl border px-4 py-3 text-sm font-bold transition ${
                                      active
                                        ? "border-[#F5C242] bg-[#F5C242] text-[#141A21]"
                                        : "border-black/[0.08] bg-[#F7F8FA] text-[#141A21] hover:border-black/[0.16] dark:border-white/[0.08] dark:bg-[#171F28] dark:text-white dark:hover:border-white/[0.18]"
                                    }`}
                                  >
                                    {p.label}
                                  </motion.button>
                                );
                              })}
                            </div>
                          </motion.div>
                        )}

                        {prefs.paymentMethod === "bank_transfer" && (
                          <motion.div
                            key="provider-bank"
                            initial={{ opacity: 0, y: 6 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -4 }}
                            transition={{ duration: 0.18, ease: EASE_OUT }}
                            className="space-y-2.5"
                          >
                            <p className="text-xs font-semibold text-[#141A21] dark:text-white">
                              Pilih Bank Transfer Default
                            </p>
                            <div className="grid grid-cols-2 gap-2.5">
                              {(
                                [
                                  { key: "seabank", label: "SeaBank" },
                                  { key: "jago", label: "Bank Jago" },
                                ] as const
                              ).map((p) => {
                                const active = prefs.paymentProvider === p.key;
                                return (
                                  <motion.button
                                    key={p.key}
                                    type="button"
                                    whileTap={{ scale: 0.97 }}
                                    onClick={() => {
                                      updatePrefs({ paymentProvider: p.key });
                                      toast.success(`Bank default: ${p.label}`);
                                    }}
                                    className={`cursor-pointer rounded-2xl border px-4 py-3 text-sm font-bold transition ${
                                      active
                                        ? "border-[#F5C242] bg-[#F5C242] text-[#141A21]"
                                        : "border-black/[0.08] bg-[#F7F8FA] text-[#141A21] hover:border-black/[0.16] dark:border-white/[0.08] dark:bg-[#171F28] dark:text-white dark:hover:border-white/[0.18]"
                                    }`}
                                  >
                                    {p.label}
                                  </motion.button>
                                );
                              })}
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>

                      <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                        Nomor rekening dan kode QR hanya ditampilkan setelah
                        Anda memilih metode pembayaran saat checkout. Reefite
                        tidak menyimpan PIN atau informasi kartu Anda.
                      </p>
                    </div>
                  </motion.div>
                )}

                {/* TAB 4: NOTIFIKASI */}
                {activeTab === "notifikasi" && (
                  <motion.div
                    key="tab-notifikasi"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.2, ease: EASE_OUT }}
                  >
                    <div className="sticky top-0 z-10 flex flex-col gap-3 rounded-t-3xl border-b border-black/[0.06] bg-white px-5 py-5 dark:border-white/[0.08] dark:bg-[#141B22] sm:flex-row sm:items-center sm:justify-between sm:px-7">
                      <div>
                        <h2 className="font-display text-lg font-bold tracking-tight text-[#141A21] dark:text-white sm:text-xl">
                          Notifikasi
                        </h2>
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 sm:text-sm">
                          Atur pemberitahuan yang muncul pada ikon lonceng dan
                          WhatsApp.
                        </p>
                      </div>
                      <span className="inline-flex w-fit shrink-0 items-center rounded-full bg-[#F7F8FA] px-3 py-1 font-mono text-[11px] font-semibold tabular-nums text-slate-600 dark:bg-[#171F28] dark:text-slate-300">
                        {activeNotifCount}/4 aktif
                      </span>
                    </div>

                    <div className="divide-y divide-black/[0.06] px-5 dark:divide-white/[0.08] sm:px-7">
                      <SettingRow
                        title="Aktifkan Semua Notifikasi"
                        description="Kontrol cepat untuk menyalakan atau menyenyapkan seluruh kanal di bawah."
                        control={
                          <ToggleSwitch
                            label="Aktifkan semua notifikasi"
                            checked={activeNotifCount === 4}
                            onChange={handleToggleAllNotifs}
                          />
                        }
                      />

                      <SettingRow
                        title="Status Pesanan"
                        description="Pembaruan ketika pesanan diproses, dikirim kurir, atau selesai."
                        control={
                          <ToggleSwitch
                            label="Notifikasi status pesanan"
                            checked={prefs.notifOrders}
                            onChange={(v) => {
                              updatePrefs({ notifOrders: v });
                              toast.success("Notifikasi pesanan diperbarui.");
                            }}
                          />
                        }
                      />

                      <SettingRow
                        title="Promo & Voucher Baru"
                        description="Informasi potongan harga, flash sale, dan paket hemat."
                        control={
                          <ToggleSwitch
                            label="Notifikasi promo dan voucher"
                            checked={prefs.notifPromos}
                            onChange={(v) => {
                              updatePrefs({ notifPromos: v });
                              toast.success("Notifikasi promo diperbarui.");
                            }}
                          />
                        }
                      />

                      <SettingRow
                        title="Produk Favorit"
                        description="Pengingat ketika produk di daftar favorit tersedia kembali."
                        control={
                          <ToggleSwitch
                            label="Notifikasi produk favorit"
                            checked={prefs.notifFavorites}
                            onChange={(v) => {
                              updatePrefs({ notifFavorites: v });
                              toast.success("Notifikasi favorit diperbarui.");
                            }}
                          />
                        }
                      />

                      <SettingRow
                        title="Konfirmasi via WhatsApp"
                        description="Izinkan ringkasan dan konfirmasi pengantaran dikirim melalui WhatsApp."
                        control={
                          <ToggleSwitch
                            label="Konfirmasi via WhatsApp"
                            checked={prefs.notifWhatsapp}
                            onChange={(v) => {
                              updatePrefs({ notifWhatsapp: v });
                              toast.success("Preferensi WhatsApp diperbarui.");
                            }}
                          />
                        }
                      />

                      <SettingRow
                        title="Reset Status Baca"
                        description="Tandai ulang seluruh notifikasi pada lonceng navigasi sebagai belum dibaca."
                        control={
                          <button
                            type="button"
                            onClick={() => openModal({ type: "reset-notif" })}
                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-black/[0.08] bg-[#F7F8FA] px-3.5 py-2 text-xs font-semibold text-[#141A21] transition hover:bg-black/[0.04] dark:border-white/[0.1] dark:bg-[#171F28] dark:text-white dark:hover:bg-[#1E2732]"
                          >
                            <RotateCcw
                              className="size-3.5 shrink-0"
                              strokeWidth={1.8}
                            />
                            <span>Reset</span>
                          </button>
                        }
                      />
                    </div>
                  </motion.div>
                )}

                {/* TAB 5: TAMPILAN */}
                {activeTab === "tampilan" && (
                  <motion.div
                    key="tab-tampilan"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.2, ease: EASE_OUT }}
                  >
                    <div className="sticky top-0 z-10 rounded-t-3xl border-b border-black/[0.06] bg-white px-5 py-5 dark:border-white/[0.08] dark:bg-[#141B22] sm:px-7">
                      <h2 className="font-display text-lg font-bold tracking-tight text-[#141A21] dark:text-white sm:text-xl">
                        Tampilan
                      </h2>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 sm:text-sm">
                        Sesuaikan mode warna antarmuka Reefite sesuai kenyamanan
                        mata Anda.
                      </p>
                    </div>

                    <div className="divide-y divide-black/[0.06] px-5 dark:divide-white/[0.08] sm:px-7">
                      <div className="py-5">
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                          <ThemePreviewCard
                            mode="light"
                            label="Terang"
                            desc="Bersih & tajam siang hari"
                            active={prefs.theme === "light"}
                            onSelect={() => {
                              updatePrefs({ theme: "light" });
                              toast.success("Tema diubah ke Mode Terang.");
                            }}
                          />
                          <ThemePreviewCard
                            mode="dark"
                            label="Gelap"
                            desc="Tenang di layar redup"
                            active={prefs.theme === "dark"}
                            onSelect={() => {
                              updatePrefs({ theme: "dark" });
                              toast.success("Tema diubah ke Mode Gelap.");
                            }}
                          />
                          <ThemePreviewCard
                            mode="system"
                            label="Sistem"
                            desc="Ikuti pengaturan perangkat"
                            active={prefs.theme === "system"}
                            onSelect={() => {
                              updatePrefs({ theme: "system" });
                              toast.success("Tema mengikuti sistem perangkat.");
                            }}
                          />
                        </div>

                        <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                          Status saat ini:{" "}
                          <span className="font-semibold text-[#141A21] dark:text-white">
                            {resolvedThemeLabel}
                          </span>
                        </p>
                      </div>

                      <SettingRow
                        title="Reset Semua Preferensi"
                        description="Kembalikan pengiriman, pembayaran, notifikasi, dan tema ke pengaturan awal. Alamat tersimpan tidak dihapus."
                        control={
                          <button
                            type="button"
                            onClick={() => openModal({ type: "reset-prefs" })}
                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-black/[0.08] bg-[#F7F8FA] px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:border-rose-500/40 hover:text-rose-600 dark:border-white/[0.1] dark:bg-[#171F28] dark:text-slate-200 dark:hover:border-rose-400/40 dark:hover:text-rose-400"
                          >
                            <RotateCcw
                              className="size-3.5 shrink-0"
                              strokeWidth={1.8}
                            />
                            <span>Reset Bawaan</span>
                          </button>
                        }
                      />
                    </div>
                  </motion.div>
                )}

                {/* TAB 6: KEAMANAN & PRIVASI */}
                {activeTab === "keamanan" && (
                  <motion.div
                    key="tab-keamanan"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.2, ease: EASE_OUT }}
                  >
                    <div className="sticky top-0 z-10 rounded-t-3xl border-b border-black/[0.06] bg-white px-5 py-5 dark:border-white/[0.08] dark:bg-[#141B22] sm:px-7">
                      <h2 className="font-display text-lg font-bold tracking-tight text-[#141A21] dark:text-white sm:text-xl">
                        Keamanan & Privasi
                      </h2>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 sm:text-sm">
                        Kelola kata sandi, ekspor data preferensi, dan sesi
                        login aktif.
                      </p>
                    </div>

                    <div className="divide-y divide-black/[0.06] px-5 dark:divide-white/[0.08] sm:px-7">
                      <SettingRow
                        title="Metode Autentikasi"
                        description={
                          lastSignInLabel
                            ? `Login terakhir tercatat pada ${lastSignInLabel}.`
                            : `Terhubung sebagai ${userEmail || displayName}.`
                        }
                        control={
                          <span className="inline-flex items-center rounded-full bg-[#F7F8FA] px-3 py-1 text-[11px] font-semibold text-[#141A21] dark:bg-[#171F28] dark:text-slate-200">
                            {isOAuthUser ? "Google OAuth" : "Email & Sandi"}
                          </span>
                        }
                      />

                      {isOAuthUser ? (
                        <SettingRow
                          title="Kata Sandi"
                          description="Akun ini masuk melalui Google sehingga keamanan sandi dan verifikasi 2 langkah dikelola di akun Google Anda."
                        />
                      ) : (
                        <form
                          onSubmit={handleRequestChangePassword}
                          noValidate
                          className="space-y-4 py-5"
                        >
                          <div>
                            <p className="text-sm font-semibold text-[#141A21] dark:text-white">
                              Ubah Kata Sandi
                            </p>
                            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                              Gunakan minimal 6 karakter. Kombinasi huruf besar,
                              angka, dan simbol lebih aman.
                            </p>
                          </div>

                          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                            <div>
                              <label
                                htmlFor={newPassId}
                                className="mb-1.5 block text-xs font-semibold text-[#141A21] dark:text-white"
                              >
                                Kata Sandi Baru
                              </label>
                              <div className="relative">
                                <input
                                  id={newPassId}
                                  type={showPass ? "text" : "password"}
                                  autoComplete="new-password"
                                  value={newPassword}
                                  onChange={(e) =>
                                    setNewPassword(e.target.value)
                                  }
                                  placeholder="Minimal 6 karakter"
                                  className={`${inputBaseClass} ${inputNormalClass} pr-10`}
                                />
                                <button
                                  type="button"
                                  onClick={() => setShowPass((v) => !v)}
                                  aria-label={
                                    showPass
                                      ? "Sembunyikan kata sandi"
                                      : "Tampilkan kata sandi"
                                  }
                                  className="absolute right-3 top-1/2 -translate-y-1/2 cursor-pointer text-slate-400 hover:text-[#141A21] dark:text-slate-500 dark:hover:text-white"
                                >
                                  {showPass ? (
                                    <EyeOff
                                      className="size-4"
                                      strokeWidth={1.8}
                                    />
                                  ) : (
                                    <Eye className="size-4" strokeWidth={1.8} />
                                  )}
                                </button>
                              </div>

                              {newPassword.length > 0 && (
                                <div className="mt-2 space-y-1">
                                  <div className="grid grid-cols-4 gap-1">
                                    {[1, 2, 3, 4].map((level) => (
                                      <span
                                        key={level}
                                        className={`h-1 rounded-full transition-colors ${
                                          passwordStrength.score >= level
                                            ? passwordStrength.barClass
                                            : "bg-black/[0.08] dark:bg-white/[0.1]"
                                        }`}
                                      />
                                    ))}
                                  </div>
                                  <p
                                    className={`text-[11px] font-medium ${passwordStrength.textClass}`}
                                  >
                                    Kekuatan: {passwordStrength.label}
                                  </p>
                                </div>
                              )}
                            </div>

                            <div>
                              <label
                                htmlFor={confirmPassId}
                                className="mb-1.5 block text-xs font-semibold text-[#141A21] dark:text-white"
                              >
                                Konfirmasi Kata Sandi
                              </label>
                              <input
                                id={confirmPassId}
                                type={showPass ? "text" : "password"}
                                autoComplete="new-password"
                                value={confirmPassword}
                                onChange={(e) =>
                                  setConfirmPassword(e.target.value)
                                }
                                placeholder="Ulangi kata sandi baru"
                                aria-invalid={
                                  confirmPassword.length > 0 && !passwordsMatch
                                }
                                className={`${inputBaseClass} ${
                                  confirmPassword.length > 0 && !passwordsMatch
                                    ? inputErrorClass
                                    : inputNormalClass
                                }`}
                              />
                              {confirmPassword.length > 0 && (
                                <p
                                  role={passwordsMatch ? undefined : "alert"}
                                  className={`mt-1.5 text-[11px] font-medium ${
                                    passwordsMatch
                                      ? "text-emerald-600 dark:text-emerald-400"
                                      : "text-rose-600 dark:text-rose-400"
                                  }`}
                                >
                                  {passwordsMatch
                                    ? "Kata sandi cocok."
                                    : "Konfirmasi belum sama."}
                                </p>
                              )}
                            </div>
                          </div>

                          <div className="flex justify-end">
                            <motion.button
                              type="submit"
                              disabled={
                                modalBusy ||
                                newPassword.length < 6 ||
                                !passwordsMatch
                              }
                              whileTap={{ scale: 0.97 }}
                              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#F5C242] px-5 py-2.5 text-xs font-bold text-[#141A21] transition hover:-translate-y-0.5 hover:bg-[#E8B32E] disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-y-0"
                            >
                              <KeyRound
                                className="size-3.5 shrink-0"
                                strokeWidth={2}
                              />
                              <span>Perbarui Kata Sandi</span>
                            </motion.button>
                          </div>
                        </form>
                      )}

                      <SettingRow
                        title="Ekspor Preferensi & Alamat"
                        description="Unduh salinan JSON dari preferensi tampilan, pembayaran, notifikasi, dan alamat tersimpan Anda."
                        control={
                          <button
                            type="button"
                            onClick={handleExportData}
                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-black/[0.08] bg-[#F7F8FA] px-3.5 py-2 text-xs font-semibold text-[#141A21] transition hover:bg-black/[0.04] dark:border-white/[0.1] dark:bg-[#171F28] dark:text-white dark:hover:bg-[#1E2732]"
                          >
                            <Download
                              className="size-3.5 shrink-0"
                              strokeWidth={1.85}
                            />
                            <span>Unduh JSON</span>
                          </button>
                        }
                      />

                      <SettingRow
                        title="Sesi Perangkat"
                        description="Keluar dari perangkat ini saja atau akhiri seluruh sesi login aktif di tempat lain."
                        control={
                          <div className="flex flex-wrap justify-end gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                openModal({ type: "signout-current" })
                              }
                              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-black/[0.08] bg-[#F7F8FA] px-3.5 py-2 text-xs font-semibold text-[#141A21] transition hover:bg-black/[0.04] dark:border-white/[0.1] dark:bg-[#171F28] dark:text-white dark:hover:bg-[#1E2732]"
                            >
                              <LogOut
                                className="size-3.5 shrink-0"
                                strokeWidth={1.85}
                              />
                              <span>Keluar</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => openModal({ type: "signout-all" })}
                              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-black/[0.08] bg-white px-3.5 py-2 text-xs font-semibold text-slate-600 transition hover:border-rose-500/40 hover:text-rose-600 dark:border-white/[0.1] dark:bg-[#141B22] dark:text-slate-300 dark:hover:border-rose-400/40 dark:hover:text-rose-400"
                            >
                              <span>Keluar Semua</span>
                            </button>
                          </div>
                        }
                      />

                      <div className="py-5">
                        <div className="rounded-2xl border border-rose-500/20 bg-rose-500/[0.04] p-4 dark:border-rose-500/25 dark:bg-rose-500/[0.06]">
                          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                            <div>
                              <p className="font-display text-sm font-bold tracking-tight text-rose-600 dark:text-rose-400">
                                Penonaktifan / Hapus Akun
                              </p>
                              <p className="mt-0.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                                Penghapusan permanen diverifikasi manual oleh
                                admin Reefite agar riwayat transaksi tetap aman.
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                setShowDeleteBox((v) => !v);
                                setDeleteConfirmText("");
                              }}
                              className="inline-flex w-fit shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-rose-500/35 px-3.5 py-2 text-xs font-semibold text-rose-600 transition hover:bg-rose-600 hover:text-white dark:border-rose-400/35 dark:text-rose-400 dark:hover:bg-rose-600 dark:hover:text-white"
                            >
                              <Trash2
                                className="size-3.5 shrink-0"
                                strokeWidth={1.9}
                              />
                              <span>
                                {showDeleteBox ? "Tutup" : "Ajukan Hapus"}
                              </span>
                            </button>
                          </div>

                          <AnimatePresence initial={false}>
                            {showDeleteBox && (
                              <motion.div
                                initial={{ opacity: 0, y: -4 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0, y: -4 }}
                                transition={{ duration: 0.18, ease: EASE_OUT }}
                                className="mt-4 space-y-3 border-t border-rose-500/20 pt-4"
                              >
                                <label
                                  htmlFor={deleteInputId}
                                  className="block text-xs text-slate-600 dark:text-slate-300"
                                >
                                  Ketik{" "}
                                  <strong className="font-mono font-bold text-rose-600 dark:text-rose-400">
                                    HAPUS
                                  </strong>{" "}
                                  untuk menyalin ringkasan verifikasi akun dan
                                  mengakhiri sesi:
                                </label>
                                <div className="flex flex-col gap-2 sm:flex-row">
                                  <input
                                    id={deleteInputId}
                                    type="text"
                                    value={deleteConfirmText}
                                    onChange={(e) =>
                                      setDeleteConfirmText(e.target.value)
                                    }
                                    placeholder="Ketik HAPUS"
                                    className="min-w-0 flex-1 rounded-full border border-rose-500/30 bg-white px-4 py-2 font-mono text-xs text-[#141A21] outline-none focus:border-rose-500 dark:bg-[#141B22] dark:text-white"
                                  />
                                  <button
                                    type="button"
                                    disabled={deleteConfirmText !== "HAPUS"}
                                    onClick={() => void handleDeactivateRequest()}
                                    className="inline-flex cursor-pointer items-center justify-center rounded-full bg-rose-600 px-5 py-2 text-xs font-bold text-white transition hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-40"
                                  >
                                    Salin & Keluar
                                  </button>
                                </div>
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </div>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </main>
          </div>
        </div>

        <ConfirmDialog
          open={modal.type !== "none" && modalConfig !== null}
          tone={modalConfig?.tone ?? "accent"}
          icon={
            modalConfig?.icon ?? (
              <AlertTriangle className="size-5 shrink-0" strokeWidth={1.9} />
            )
          }
          title={modalConfig?.title ?? ""}
          description={modalConfig?.description ?? ""}
          confirmLabel={modalConfig?.confirmLabel ?? "Lanjutkan"}
          busyLabel={modalConfig?.busyLabel ?? "Memproses…"}
          busy={modalBusy}
          onCancel={closeModal}
          onConfirm={() => void handleConfirmModal()}
        />
      </section>
    </MotionConfig>
  );
}