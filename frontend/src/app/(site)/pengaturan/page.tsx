"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  Bell,
  Building2,
  Camera,
  Check,
  CheckCircle2,
  CreditCard,
  Eye,
  EyeOff,
  Heart,
  Home,
  KeyRound,
  Landmark,
  Loader2,
  Lock,
  LogIn,
  LogOut,
  Mail,
  MapPin,
  MessageCircle,
  Monitor,
  Moon,
  Navigation,
  Package,
  Palette,
  Phone,
  Plus,
  QrCode,
  RotateCcw,
  Save,
  Settings,
  ShieldCheck,
  Sparkles,
  Store,
  Sun,
  Trash2,
  Truck,
  User,
  Wallet,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/components/providers/AuthProvider";
import { useToast } from "@/components/providers/ToastProvider";

type SettingTab =
  | "profil"
  | "alamat"
  | "pembayaran"
  | "notifikasi"
  | "tampilan"
  | "keamanan";

type PaymentMethod = "cod" | "qris" | "bank_transfer";
type PaymentProvider = "dana" | "gopay" | "seabank" | "jago" | "";
type DeliveryPref = "delivery" | "pickup";
type ThemePref = "light" | "dark" | "system";

interface SavedAddress {
  id: string;
  label: string;
  recipient: string;
  phone: string;
  address: string;
  note: string;
  isDefault: boolean;
}

interface UserPrefs {
  deliveryMethod: DeliveryPref;
  paymentMethod: PaymentMethod;
  paymentProvider: PaymentProvider;
  notifOrders: boolean;
  notifPromos: boolean;
  notifFavorites: boolean;
  notifWhatsapp: boolean;
  theme: ThemePref;
}

const DEFAULT_PREFS: UserPrefs = {
  deliveryMethod: "delivery",
  paymentMethod: "cod",
  paymentProvider: "",
  notifOrders: true,
  notifPromos: true,
  notifFavorites: true,
  notifWhatsapp: true,
  theme: "system",
};

const TABS: {
  key: SettingTab;
  label: string;
  desc: string;
  icon: typeof User;
}[] = [
  {
    key: "profil",
    label: "Akun & Profil",
    desc: "Data diri & foto profil",
    icon: User,
  },
  {
    key: "alamat",
    label: "Alamat & Antar",
    desc: "Daftar alamat pengiriman",
    icon: MapPin,
  },
  {
    key: "pembayaran",
    label: "Metode Pembayaran",
    desc: "Pilihan bayar default",
    icon: Wallet,
  },
  {
    key: "notifikasi",
    label: "Notifikasi",
    desc: "Atur info pesanan & promo",
    icon: Bell,
  },
  {
    key: "tampilan",
    label: "Tampilan",
    desc: "Tema gelap & terang",
    icon: Palette,
  },
  {
    key: "keamanan",
    label: "Keamanan & Privasi",
    desc: "Password & sesi login",
    icon: ShieldCheck,
  },
];

function ToggleRow({
  icon: Icon,
  title,
  desc,
  checked,
  onChange,
}: {
  icon: typeof Bell;
  title: string;
  desc: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4 rounded-2xl border border-line bg-warung-paper/40 p-4">
      <div className="flex items-start gap-3">
        <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-xl bg-warung-green/12 text-brand">
          <Icon className="size-4.5" />
        </span>
        <div>
          <p className="text-sm font-semibold text-warung-ink">{title}</p>
          <p className="mt-0.5 text-xs text-warung-gray">{desc}</p>
        </div>
      </div>

      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative h-6 w-11 shrink-0 cursor-pointer rounded-full transition-colors ${
          checked ? "bg-warung-green" : "bg-line-strong"
        }`}
      >
        <span
          className={`absolute left-0.5 top-0.5 size-5 rounded-full bg-white shadow transition-transform ${
            checked ? "translate-x-5" : "translate-x-0"
          }`}
        />
      </button>
    </div>
  );
}

export default function PengaturanPage() {
  const { user, profile, signOut } = useAuth();
  const toast = useToast();
  const router = useRouter();

  const [activeTab, setActiveTab] = useState<SettingTab>("profil");
  const [saving, setSaving] = useState(false);

  // Profil
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");

  // Preferensi (disimpan per akun di localStorage)
  const [prefs, setPrefs] = useState<UserPrefs>(DEFAULT_PREFS);
  const [addresses, setAddresses] = useState<SavedAddress[]>([]);
  const [showAddAddr, setShowAddAddr] = useState(false);
  const [newAddr, setNewAddr] = useState({
    label: "Rumah",
    recipient: "",
    phone: "",
    address: "",
    note: "",
  });

  // Keamanan
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  const [showDeleteBox, setShowDeleteBox] = useState(false);

  const prefsKey = `wmz_prefs_${user?.id ?? "guest"}`;
  const addrKey = `wmz_addresses_${user?.id ?? "guest"}`;

  // Redirect lembut jika user belum login
  useEffect(() => {
    if (profile) {
      setFullName(profile.full_name ?? "");
      setPhone((profile as { phone?: string | null }).phone ?? "");
    } else if (user?.email) {
      setFullName((prev) => prev || user.email!.split("@")[0]);
    }
  }, [profile, user]);

  useEffect(() => {
    if (!user) return;
    try {
      const savedPrefs = localStorage.getItem(prefsKey);
      if (savedPrefs) {
        setPrefs({ ...DEFAULT_PREFS, ...JSON.parse(savedPrefs) });
      }
      const savedAddr = localStorage.getItem(addrKey);
      if (savedAddr) {
        const parsed = JSON.parse(savedAddr);
        setAddresses(Array.isArray(parsed) ? parsed : []);
      }
    } catch {
      // Abaikan error parse localStorage
    }
  }, [user, prefsKey, addrKey]);

  const avatarUrl =
    (profile as { avatar_url?: string | null } | null)?.avatar_url ?? null;
  const displayName = fullName || user?.email || "Pelanggan";
  const initial = (displayName[0] || "U").toUpperCase();

  // Cek apakah user login pakai Google OAuth
  const isOAuthUser = user?.app_metadata?.provider === "google";

  function updatePref<K extends keyof UserPrefs>(key: K, value: UserPrefs[K]) {
    setPrefs((prev) => {
      const next = { ...prev, [key]: value };
      try {
        localStorage.setItem(prefsKey, JSON.stringify(next));
      } catch {
        // Abaikan
      }
      return next;
    });

    if (key === "theme") {
      const root = document.documentElement;
      if (value === "dark") {
        root.classList.add("dark");
        localStorage.setItem("theme", "dark");
      } else if (value === "light") {
        root.classList.remove("dark");
        localStorage.setItem("theme", "light");
      } else {
        localStorage.removeItem("theme");
        const prefersDark = window.matchMedia(
          "(prefers-color-scheme: dark)"
        ).matches;
        root.classList.toggle("dark", prefersDark);
      }
    }
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;
    if (!fullName.trim()) {
      toast.error("Nama lengkap tidak boleh kosong");
      return;
    }

    setSaving(true);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("profiles")
        .update({
          full_name: fullName.trim(),
          phone: phone.trim() || null,
        })
        .eq("id", user.id);

      if (error) throw error;
      toast.success("Profil berhasil diperbarui!");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Gagal memperbarui profil"
      );
    } finally {
      setSaving(false);
    }
  }

  function handleSaveAddresses(next: SavedAddress[]) {
    setAddresses(next);
    try {
      localStorage.setItem(addrKey, JSON.stringify(next));
    } catch {
      // Abaikan
    }
  }

  function handleAddAddress(e: React.FormEvent) {
    e.preventDefault();
    if (!newAddr.address.trim()) {
      toast.error("Alamat lengkap wajib diisi");
      return;
    }
    const created: SavedAddress = {
      id: `addr-${Date.now()}`,
      label: newAddr.label.trim() || "Rumah",
      recipient: newAddr.recipient.trim() || displayName,
      phone: newAddr.phone.trim() || phone,
      address: newAddr.address.trim(),
      note: newAddr.note.trim(),
      isDefault: addresses.length === 0,
    };
    handleSaveAddresses([...addresses, created]);
    setNewAddr({
      label: "Rumah",
      recipient: "",
      phone: "",
      address: "",
      note: "",
    });
    setShowAddAddr(false);
    toast.success("Alamat baru berhasil disimpan");
  }

  function setDefaultAddress(id: string) {
    handleSaveAddresses(
      addresses.map((a) => ({ ...a, isDefault: a.id === id }))
    );
    toast.success("Alamat utama diperbarui");
  }

  function deleteAddress(id: string) {
    const remaining = addresses.filter((a) => a.id !== id);
    if (remaining.length > 0 && !remaining.some((a) => a.isDefault)) {
      remaining[0].isDefault = true;
    }
    handleSaveAddresses(remaining);
    toast.info("Alamat dihapus");
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    if (newPassword.length < 6) {
      toast.error("Password baru minimal 6 karakter");
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error("Konfirmasi password tidak cocok");
      return;
    }

    setSaving(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.updateUser({
        password: newPassword,
      });
      if (error) throw error;
      setNewPassword("");
      setConfirmPassword("");
      toast.success("Password berhasil diperbarui!");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Gagal memperbarui password"
      );
    } finally {
      setSaving(false);
    }
  }

  function handleResetNotifCache() {
    if (!user) return;
    try {
      localStorage.removeItem(`wmz_read_notifs_${user.id}`);
      toast.success("Status baca notifikasi direset");
    } catch {
      toast.error("Gagal mereset cache notifikasi");
    }
  }

  async function handleSignOutAll() {
    setSaving(true);
    try {
      const supabase = createClient();
      await supabase.auth.signOut({ scope: "global" });
      toast.info("Kamu telah keluar dari semua perangkat");
      router.push("/login");
    } finally {
      setSaving(false);
    }
  }

  // Proteksi jika belum login
  if (!user) {
    return (
      <section className="container-page flex min-h-[70vh] items-center justify-center py-14">
        <div className="flex w-full max-w-md flex-col items-center rounded-2xl border border-line bg-surface p-8 text-center shadow-soft">
          <div className="grid size-14 place-items-center rounded-2xl bg-warung-green/12 text-brand">
            <Lock className="size-7" />
          </div>
          <h1 className="mt-4 font-display text-2xl font-bold text-warung-ink">
            Khusus Pelanggan Login
          </h1>
          <p className="mt-2 text-sm text-warung-gray">
            Halaman pengaturan akun hanya dapat diakses setelah kamu masuk ke
            akun Warung Mamah Zihan.
          </p>
          <Link
            href="/login?next=/pengaturan"
            className="btn-primary mt-6 px-6 py-3"
          >
            <LogIn className="size-4" /> Masuk / Daftar Sekarang
          </Link>
        </div>
      </section>
    );
  }

  return (
    <section className="container-page min-h-[75vh] py-10 sm:py-14">
      {/* Header */}
      <div className="border-b border-line pb-6">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-warung-green/10 px-3 py-1 text-xs font-semibold text-brand">
          <Settings className="size-3.5" /> Pusat Kontrol Akun
        </span>
        <h1 className="mt-3 font-display text-3xl font-extrabold tracking-tight text-warung-ink sm:text-4xl">
          Pengaturan
        </h1>
        <p className="mt-1.5 text-sm text-warung-gray">
          Kelola profil, alamat pengiriman, metode pembayaran, notifikasi,
          tampilan, dan keamanan akunmu.
        </p>
      </div>

      {/* Layout 2 Kolom */}
      <div className="mt-8 grid gap-6 lg:grid-cols-[280px_1fr]">
        {/* Sidebar Navigasi */}
        <aside className="lg:sticky lg:top-24 lg:self-start">
          {/* Kartu Profil Mini */}
          <div className="mb-4 flex items-center gap-3 rounded-2xl border border-line bg-surface p-4 shadow-soft">
            <span className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-full border border-warung-green/30 bg-warung-green/15 font-display text-base font-bold text-brand">
              {avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={avatarUrl}
                  alt={displayName}
                  referrerPolicy="no-referrer"
                  className="size-full object-cover"
                />
              ) : (
                initial
              )}
            </span>
            <div className="min-w-0">
              <p className="truncate font-display text-sm font-bold text-warung-ink">
                {displayName}
              </p>
              <p className="flex items-center gap-1 truncate text-xs text-warung-gray">
                <Mail className="size-3 shrink-0" /> {user.email}
              </p>
            </div>
          </div>

          {/* Daftar Tab (Horizontal scroll di mobile, vertikal di desktop) */}
          <nav
            aria-label="Kategori pengaturan"
            className="flex gap-2 overflow-x-auto pb-2 lg:flex-col lg:gap-1 lg:overflow-visible lg:pb-0"
          >
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setActiveTab(tab.key)}
                  className={`flex shrink-0 cursor-pointer items-center gap-3 rounded-xl border px-3.5 py-2.5 text-left transition lg:w-full ${
                    active
                      ? "border-warung-green bg-warung-green text-white shadow-sm"
                      : "border-line bg-surface text-warung-ink/85 hover:border-warung-green/40 hover:bg-warung-green/5"
                  }`}
                >
                  <span
                    className={`grid size-8 shrink-0 place-items-center rounded-lg ${
                      active
                        ? "bg-white/20 text-white"
                        : "bg-warung-green/10 text-brand"
                    }`}
                  >
                    <Icon className="size-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-bold sm:text-sm">{tab.label}</p>
                    <p
                      className={`hidden text-[11px] lg:block ${
                        active ? "text-white/80" : "text-warung-gray"
                      }`}
                    >
                      {tab.desc}
                    </p>
                  </div>
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Area Konten */}
        <div className="rounded-2xl border border-line bg-surface p-5 shadow-soft sm:p-7">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18 }}
            >
              {/* TAB 1: AKUN & PROFIL */}
              {activeTab === "profil" && (
                <form onSubmit={handleSaveProfile} className="space-y-6">
                  <div className="flex items-center gap-3 border-b border-line pb-4">
                    <span className="grid size-10 place-items-center rounded-xl bg-warung-green/12 text-brand">
                      <User className="size-5" />
                    </span>
                    <div>
                      <h2 className="font-display text-lg font-bold text-warung-ink">
                        Akun & Profil
                      </h2>
                      <p className="text-xs text-warung-gray">
                        Perbarui identitas dan nomor WhatsApp aktif untuk
                        konfirmasi kurir.
                      </p>
                    </div>
                  </div>

                  {/* Foto Profil */}
                  <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-line bg-warung-paper/40 p-4">
                    <span className="grid size-16 shrink-0 place-items-center overflow-hidden rounded-full border-2 border-warung-green/30 bg-warung-green/15 font-display text-xl font-bold text-brand">
                      {avatarUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={avatarUrl}
                          alt={displayName}
                          referrerPolicy="no-referrer"
                          className="size-full object-cover"
                        />
                      ) : (
                        initial
                      )}
                    </span>
                    <div className="flex-1">
                      <p className="text-sm font-semibold text-warung-ink">
                        Foto Profil Akun
                      </p>
                      <p className="text-xs text-warung-gray">
                        Gunakan halaman Profil untuk unggah foto baru ke
                        penyimpanan.
                      </p>
                    </div>
                    <Link href="/profile" className="btn-outline py-2! text-xs">
                      <Camera className="size-3.5" /> Kelola Foto
                    </Link>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className="space-y-1.5 text-sm">
                      <span className="flex items-center gap-1.5 font-semibold text-warung-ink">
                        <User className="size-3.5 text-brand" /> Nama Lengkap
                      </span>
                      <input
                        type="text"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Masukkan nama lengkap"
                        className="w-full rounded-xl border border-line bg-warung-paper/60 px-3.5 py-2.5 text-sm outline-none focus:border-warung-green"
                      />
                    </label>

                    <label className="space-y-1.5 text-sm">
                      <span className="flex items-center gap-1.5 font-semibold text-warung-ink">
                        <Phone className="size-3.5 text-brand" /> No. HP /
                        WhatsApp
                      </span>
                      <input
                        type="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="08xxxxxxxxxx"
                        className="w-full rounded-xl border border-line bg-warung-paper/60 px-3.5 py-2.5 text-sm outline-none focus:border-warung-green"
                      />
                    </label>

                    <label className="space-y-1.5 text-sm sm:col-span-2">
                      <span className="flex items-center gap-1.5 font-semibold text-warung-ink">
                        <Mail className="size-3.5 text-brand" /> Alamat Email
                      </span>
                      <input
                        type="email"
                        value={user.email ?? ""}
                        disabled
                        className="w-full cursor-not-allowed rounded-xl border border-line bg-black/5 px-3.5 py-2.5 text-sm text-warung-gray dark:bg-white/5"
                      />
                    </label>
                  </div>

                  <div className="flex justify-end border-t border-line pt-4">
                    <button
                      type="submit"
                      disabled={saving}
                      className="btn-primary cursor-pointer px-6 py-2.5"
                    >
                      {saving ? (
                        <Loader2 className="size-4 animate-spin" />
                      ) : (
                        <Save className="size-4" />
                      )}
                      Simpan Profil
                    </button>
                  </div>
                </form>
              )}

              {/* TAB 2: ALAMAT & PENGIRIMAN */}
              {activeTab === "alamat" && (
                <div className="space-y-6">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
                    <div className="flex items-center gap-3">
                      <span className="grid size-10 place-items-center rounded-xl bg-warung-green/12 text-brand">
                        <MapPin className="size-5" />
                      </span>
                      <div>
                        <h2 className="font-display text-lg font-bold text-warung-ink">
                          Alamat & Pengiriman
                        </h2>
                        <p className="text-xs text-warung-gray">
                          Atur metode pengantaran default dan alamat langganan.
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setShowAddAddr((v) => !v)}
                      className="btn-primary cursor-pointer py-2! text-xs"
                    >
                      <Plus className="size-4" /> Tambah Alamat
                    </button>
                  </div>

                  {/* Preferensi Pengantaran Default */}
                  <div className="space-y-2.5">
                    <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-warung-gray">
                      <Truck className="size-3.5" /> Preferensi Pengambilan
                      Default
                    </p>
                    <div className="grid gap-3 sm:grid-cols-2">
                      {[
                        {
                          key: "delivery" as DeliveryPref,
                          title: "Diantar Kurir Warung",
                          desc: "Praktis diantar langsung ke depan rumah.",
                          icon: Truck,
                        },
                        {
                          key: "pickup" as DeliveryPref,
                          title: "Ambil di Warung (Pickup)",
                          desc: "Pesan online lalu ambil tanpa ongkir.",
                          icon: Store,
                        },
                      ].map((opt) => {
                        const Icon = opt.icon;
                        const active = prefs.deliveryMethod === opt.key;
                        return (
                          <button
                            key={opt.key}
                            type="button"
                            onClick={() => {
                              updatePref("deliveryMethod", opt.key);
                              toast.success("Preferensi pengiriman disimpan");
                            }}
                            className={`flex cursor-pointer items-start gap-3 rounded-2xl border p-4 text-left transition ${
                              active
                                ? "border-warung-green bg-warung-green/10"
                                : "border-line bg-warung-paper/40 hover:border-warung-green/40"
                            }`}
                          >
                            <span
                              className={`grid size-9 shrink-0 place-items-center rounded-xl ${
                                active
                                  ? "bg-warung-green text-white"
                                  : "bg-black/5 text-warung-gray dark:bg-white/10"
                              }`}
                            >
                              <Icon className="size-4.5" />
                            </span>
                            <div className="flex-1">
                              <p className="flex items-center justify-between text-sm font-bold text-warung-ink">
                                {opt.title}
                                {active && (
                                  <CheckCircle2 className="size-4 text-brand" />
                                )}
                              </p>
                              <p className="mt-0.5 text-xs text-warung-gray">
                                {opt.desc}
                              </p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Form Tambah Alamat */}
                  {showAddAddr && (
                    <form
                      onSubmit={handleAddAddress}
                      className="space-y-3 rounded-2xl border border-dashed border-warung-green/50 bg-warung-green/5 p-4"
                    >
                      <div className="grid gap-3 sm:grid-cols-2">
                        <label className="space-y-1 text-xs">
                          <span className="flex items-center gap-1 font-semibold">
                            <Home className="size-3.5 text-brand" /> Label
                            Alamat
                          </span>
                          <input
                            type="text"
                            value={newAddr.label}
                            onChange={(e) =>
                              setNewAddr((p) => ({
                                ...p,
                                label: e.target.value,
                              }))
                            }
                            placeholder="Rumah / Kantor / Kos"
                            className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm outline-none focus:border-warung-green"
                          />
                        </label>
                        <label className="space-y-1 text-xs">
                          <span className="flex items-center gap-1 font-semibold">
                            <Phone className="size-3.5 text-brand" /> No. HP
                            Penerima
                          </span>
                          <input
                            type="tel"
                            value={newAddr.phone}
                            onChange={(e) =>
                              setNewAddr((p) => ({
                                ...p,
                                phone: e.target.value,
                              }))
                            }
                            placeholder="08xxxxxxxxxx"
                            className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm outline-none focus:border-warung-green"
                          />
                        </label>
                      </div>
                      <label className="block space-y-1 text-xs">
                        <span className="flex items-center gap-1 font-semibold">
                          <MapPin className="size-3.5 text-brand" /> Alamat
                          Lengkap
                        </span>
                        <textarea
                          rows={2}
                          value={newAddr.address}
                          onChange={(e) =>
                            setNewAddr((p) => ({
                              ...p,
                              address: e.target.value,
                            }))
                          }
                          placeholder="Nama jalan, RT/RW, kampung, nomor rumah..."
                          className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm outline-none focus:border-warung-green"
                        />
                      </label>
                      <label className="block space-y-1 text-xs">
                        <span className="flex items-center gap-1 font-semibold">
                          <Navigation className="size-3.5 text-brand" /> Patokan
                          Kurir (Opsional)
                        </span>
                        <input
                          type="text"
                          value={newAddr.note}
                          onChange={(e) =>
                            setNewAddr((p) => ({ ...p, note: e.target.value }))
                          }
                          placeholder="Misal: Pagar hitam depan masjid"
                          className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm outline-none focus:border-warung-green"
                        />
                      </label>
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setShowAddAddr(false)}
                          className="btn-outline cursor-pointer py-2! text-xs"
                        >
                          Batal
                        </button>
                        <button
                          type="submit"
                          className="btn-primary cursor-pointer py-2! text-xs"
                        >
                          <Save className="size-3.5" /> Simpan Alamat
                        </button>
                      </div>
                    </form>
                  )}

                  {/* Daftar Alamat Tersimpan */}
                  <div className="space-y-3">
                    {addresses.length === 0 ? (
                      <div className="rounded-2xl border border-line bg-warung-paper/40 p-6 text-center text-xs text-warung-gray">
                        <MapPin className="mx-auto mb-2 size-7 opacity-40" />
                        Belum ada alamat tersimpan. Tambahkan alamat agar
                        checkout makin cepat.
                      </div>
                    ) : (
                      addresses.map((addr) => (
                        <div
                          key={addr.id}
                          className={`flex flex-col justify-between gap-3 rounded-2xl border p-4 sm:flex-row sm:items-start ${
                            addr.isDefault
                              ? "border-warung-green bg-warung-green/5"
                              : "border-line bg-warung-paper/40"
                          }`}
                        >
                          <div className="flex gap-3">
                            <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-xl bg-warung-green/12 text-brand">
                              <Home className="size-4" />
                            </span>
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-display text-sm font-bold text-warung-ink">
                                  {addr.label}
                                </span>
                                {addr.isDefault && (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-warung-green px-2 py-0.5 text-[10px] font-bold text-white">
                                    <Check className="size-3" /> Utama
                                  </span>
                                )}
                              </div>
                              <p className="mt-1 text-xs text-warung-ink/90">
                                {addr.address}
                              </p>
                              {addr.note && (
                                <p className="mt-0.5 text-[11px] text-warung-gray">
                                  Patokan: {addr.note}
                                </p>
                              )}
                              {addr.phone && (
                                <p className="mt-1 inline-flex items-center gap-1 text-[11px] text-warung-gray">
                                  <Phone className="size-3" /> {addr.phone}
                                </p>
                              )}
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center gap-2">
                            {!addr.isDefault && (
                              <button
                                type="button"
                                onClick={() => setDefaultAddress(addr.id)}
                                className="btn-outline cursor-pointer py-1.5! text-[11px]"
                              >
                                <Check className="size-3" /> Jadikan Utama
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => deleteAddress(addr.id)}
                              aria-label="Hapus alamat"
                              className="grid size-8 cursor-pointer place-items-center rounded-lg border border-line text-rose-500 transition hover:bg-rose-500/10"
                            >
                              <Trash2 className="size-3.5" />
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}

              {/* TAB 3: METODE PEMBAYARAN (TERPISAH) */}
              {activeTab === "pembayaran" && (
                <div className="space-y-6">
                  <div className="flex items-center gap-3 border-b border-line pb-4">
                    <span className="grid size-10 place-items-center rounded-xl bg-warung-green/12 text-brand">
                      <Wallet className="size-5" />
                    </span>
                    <div>
                      <h2 className="font-display text-lg font-bold text-warung-ink">
                        Metode Pembayaran
                      </h2>
                      <p className="text-xs text-warung-gray">
                        Pilih cara bayar favoritmu agar otomatis terpilih saat
                        checkout.
                      </p>
                    </div>
                  </div>

                  {/* Pilihan Metode Utama */}
                  <div className="grid gap-3">
                    {[
                      {
                        key: "cod" as PaymentMethod,
                        title: "Bayar di Tempat (COD)",
                        desc: "Bayar tunai langsung saat barang sampai di rumah atau saat ambil di warung.",
                        icon: Wallet,
                      },
                      {
                        key: "qris" as PaymentMethod,
                        title: "QRIS / E-Wallet",
                        desc: "Scan QRIS praktis melalui DANA, GoPay, atau aplikasi dompet digital lain.",
                        icon: QrCode,
                      },
                      {
                        key: "bank_transfer" as PaymentMethod,
                        title: "Transfer Bank",
                        desc: "Transfer langsung ke rekening SeaBank atau Bank Jago warung.",
                        icon: Landmark,
                      },
                    ].map((opt) => {
                      const Icon = opt.icon;
                      const active = prefs.paymentMethod === opt.key;
                      return (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={() => {
                            updatePref("paymentMethod", opt.key);
                            if (opt.key === "cod") {
                              updatePref("paymentProvider", "");
                            } else if (
                              opt.key === "qris" &&
                              !["dana", "gopay"].includes(prefs.paymentProvider)
                            ) {
                              updatePref("paymentProvider", "dana");
                            } else if (
                              opt.key === "bank_transfer" &&
                              !["seabank", "jago"].includes(
                                prefs.paymentProvider
                              )
                            ) {
                              updatePref("paymentProvider", "seabank");
                            }
                            toast.success(`Metode default diatur ke ${opt.title}`);
                          }}
                          className={`flex cursor-pointer items-center gap-4 rounded-2xl border p-4 text-left transition ${
                            active
                              ? "border-warung-green bg-warung-green/10"
                              : "border-line bg-warung-paper/40 hover:border-warung-green/40"
                          }`}
                        >
                          <span
                            className={`grid size-11 shrink-0 place-items-center rounded-xl ${
                              active
                                ? "bg-warung-green text-white"
                                : "bg-black/5 text-warung-gray dark:bg-white/10"
                            }`}
                          >
                            <Icon className="size-5" />
                          </span>
                          <div className="flex-1">
                            <p className="font-display text-sm font-bold text-warung-ink">
                              {opt.title}
                            </p>
                            <p className="mt-0.5 text-xs text-warung-gray">
                              {opt.desc}
                            </p>
                          </div>
                          <span
                            className={`grid size-6 shrink-0 place-items-center rounded-full border ${
                              active
                                ? "border-warung-green bg-warung-green text-white"
                                : "border-line-strong"
                            }`}
                          >
                            {active && <Check className="size-3.5" />}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Pilihan Provider QRIS */}
                  {prefs.paymentMethod === "qris" && (
                    <div className="space-y-2.5 rounded-2xl border border-line bg-warung-paper/40 p-4">
                      <p className="flex items-center gap-1.5 text-xs font-bold text-warung-ink">
                        <CreditCard className="size-3.5 text-brand" /> Pilih
                        E-Wallet Default (QRIS)
                      </p>
                      <div className="grid grid-cols-2 gap-2.5">
                        {[
                          { key: "dana" as PaymentProvider, label: "DANA" },
                          { key: "gopay" as PaymentProvider, label: "GoPay" },
                        ].map((p) => {
                          const active = prefs.paymentProvider === p.key;
                          return (
                            <button
                              key={p.key}
                              type="button"
                              onClick={() => {
                                updatePref("paymentProvider", p.key);
                                toast.success(`Provider QRIS: ${p.label}`);
                              }}
                              className={`flex cursor-pointer items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-bold transition ${
                                active
                                  ? "border-warung-green bg-warung-green text-white"
                                  : "border-line bg-surface text-warung-ink hover:border-warung-green/40"
                              }`}
                            >
                              <QrCode className="size-3.5" /> {p.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Pilihan Bank Transfer */}
                  {prefs.paymentMethod === "bank_transfer" && (
                    <div className="space-y-2.5 rounded-2xl border border-line bg-warung-paper/40 p-4">
                      <p className="flex items-center gap-1.5 text-xs font-bold text-warung-ink">
                        <Building2 className="size-3.5 text-brand" /> Pilih Bank
                        Transfer Default
                      </p>
                      <div className="grid grid-cols-2 gap-2.5">
                        {[
                          {
                            key: "seabank" as PaymentProvider,
                            label: "SeaBank",
                          },
                          {
                            key: "jago" as PaymentProvider,
                            label: "Bank Jago",
                          },
                        ].map((p) => {
                          const active = prefs.paymentProvider === p.key;
                          return (
                            <button
                              key={p.key}
                              type="button"
                              onClick={() => {
                                updatePref("paymentProvider", p.key);
                                toast.success(`Bank default: ${p.label}`);
                              }}
                              className={`flex cursor-pointer items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-bold transition ${
                                active
                                  ? "border-warung-green bg-warung-green text-white"
                                  : "border-line bg-surface text-warung-ink hover:border-warung-green/40"
                              }`}
                            >
                              <Landmark className="size-3.5" /> {p.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* TAB 4: NOTIFIKASI */}
              {activeTab === "notifikasi" && (
                <div className="space-y-5">
                  <div className="flex items-center gap-3 border-b border-line pb-4">
                    <span className="grid size-10 place-items-center rounded-xl bg-warung-green/12 text-brand">
                      <Bell className="size-5" />
                    </span>
                    <div>
                      <h2 className="font-display text-lg font-bold text-warung-ink">
                        Preferensi Notifikasi
                      </h2>
                      <p className="text-xs text-warung-gray">
                        Atur jenis pemberitahuan yang ingin kamu terima.
                      </p>
                    </div>
                  </div>

                  <div className="space-y-3">
                    <ToggleRow
                      icon={Package}
                      title="Status Pesanan"
                      desc="Pemberitahuan saat pesanan diproses, dikirim, atau selesai."
                      checked={prefs.notifOrders}
                      onChange={(v) => {
                        updatePref("notifOrders", v);
                        toast.success("Pengaturan notifikasi pesanan disimpan");
                      }}
                    />
                    <ToggleRow
                      icon={Sparkles}
                      title="Promo & Voucher Baru"
                      desc="Info kode diskon, flash sale, dan paket hemat terbaru."
                      checked={prefs.notifPromos}
                      onChange={(v) => {
                        updatePref("notifPromos", v);
                        toast.success("Pengaturan notifikasi promo disimpan");
                      }}
                    />
                    <ToggleRow
                      icon={Heart}
                      title="Produk Favorit"
                      desc="Pengingat saat barang favoritmu kembali tersedia."
                      checked={prefs.notifFavorites}
                      onChange={(v) => {
                        updatePref("notifFavorites", v);
                        toast.success("Pengaturan notifikasi favorit disimpan");
                      }}
                    />
                    <ToggleRow
                      icon={MessageCircle}
                      title="Konfirmasi via WhatsApp"
                      desc="Izinkan rekap & konfirmasi pesanan dikirim lewat WA."
                      checked={prefs.notifWhatsapp}
                      onChange={(v) => {
                        updatePref("notifWhatsapp", v);
                        toast.success("Pengaturan WhatsApp disimpan");
                      }}
                    />
                  </div>

                  <div className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-warung-paper/40 p-4">
                    <div className="flex items-center gap-3">
                      <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-warung-yellow/15 text-warung-yellow">
                        <RotateCcw className="size-4" />
                      </span>
                      <div>
                        <p className="text-sm font-semibold text-warung-ink">
                          Reset Status Baca Notifikasi
                        </p>
                        <p className="text-xs text-warung-gray">
                          Tampilkan ulang semua notifikasi sebagai belum dibaca.
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleResetNotifCache}
                      className="btn-outline shrink-0 cursor-pointer py-2! text-xs"
                    >
                      <RotateCcw className="size-3.5" /> Reset
                    </button>
                  </div>
                </div>
              )}

              {/* TAB 5: TAMPILAN */}
              {activeTab === "tampilan" && (
                <div className="space-y-6">
                  <div className="flex items-center gap-3 border-b border-line pb-4">
                    <span className="grid size-10 place-items-center rounded-xl bg-warung-green/12 text-brand">
                      <Palette className="size-5" />
                    </span>
                    <div>
                      <h2 className="font-display text-lg font-bold text-warung-ink">
                        Tampilan Aplikasi
                      </h2>
                      <p className="text-xs text-warung-gray">
                        Sesuaikan mode warna agar nyaman di mata saat belanja.
                      </p>
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-3">
                    {[
                      {
                        key: "light" as ThemePref,
                        label: "Mode Terang",
                        desc: "Cerahkan tampilan siang hari",
                        icon: Sun,
                      },
                      {
                        key: "dark" as ThemePref,
                        label: "Mode Gelap",
                        desc: "Nyaman di ruangan redup",
                        icon: Moon,
                      },
                      {
                        key: "system" as ThemePref,
                        label: "Ikuti Sistem",
                        desc: "Sesuai pengaturan perangkat",
                        icon: Monitor,
                      },
                    ].map((opt) => {
                      const Icon = opt.icon;
                      const active = prefs.theme === opt.key;
                      return (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={() => {
                            updatePref("theme", opt.key);
                            toast.success(`Tema diubah ke ${opt.label}`);
                          }}
                          className={`flex cursor-pointer flex-col items-center rounded-2xl border p-5 text-center transition ${
                            active
                              ? "border-warung-green bg-warung-green/10"
                              : "border-line bg-warung-paper/40 hover:border-warung-green/40"
                          }`}
                        >
                          <span
                            className={`grid size-11 place-items-center rounded-2xl ${
                              active
                                ? "bg-warung-green text-white"
                                : "bg-black/5 text-warung-gray dark:bg-white/10"
                            }`}
                          >
                            <Icon className="size-5" />
                          </span>
                          <p className="mt-3 text-sm font-bold text-warung-ink">
                            {opt.label}
                          </p>
                          <p className="mt-0.5 text-[11px] text-warung-gray">
                            {opt.desc}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* TAB 6: KEAMANAN & PRIVASI */}
              {activeTab === "keamanan" && (
                <div className="space-y-6">
                  <div className="flex items-center gap-3 border-b border-line pb-4">
                    <span className="grid size-10 place-items-center rounded-xl bg-warung-green/12 text-brand">
                      <ShieldCheck className="size-5" />
                    </span>
                    <div>
                      <h2 className="font-display text-lg font-bold text-warung-ink">
                        Keamanan & Privasi
                      </h2>
                      <p className="text-xs text-warung-gray">
                        Kelola kata sandi dan sesi login akunmu.
                      </p>
                    </div>
                  </div>

                  {/* Ganti Password */}
                  {isOAuthUser ? (
                    <div className="flex items-start gap-3 rounded-2xl border border-line bg-warung-paper/40 p-4 text-sm">
                      <ShieldCheck className="mt-0.5 size-5 shrink-0 text-brand" />
                      <div>
                        <p className="font-semibold text-warung-ink">
                          Masuk Menggunakan Akun Google
                        </p>
                        <p className="mt-0.5 text-xs text-warung-gray">
                          Keamanan kata sandi dikelola langsung oleh akun Google
                          kamu.
                        </p>
                      </div>
                    </div>
                  ) : (
                    <form
                      onSubmit={handleChangePassword}
                      className="space-y-4 rounded-2xl border border-line bg-warung-paper/40 p-4"
                    >
                      <p className="flex items-center gap-2 text-sm font-bold text-warung-ink">
                        <KeyRound className="size-4 text-brand" /> Ubah Password
                      </p>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <label className="space-y-1 text-xs">
                          <span className="font-semibold">Password Baru</span>
                          <div className="relative">
                            <input
                              type={showPass ? "text" : "password"}
                              value={newPassword}
                              onChange={(e) => setNewPassword(e.target.value)}
                              placeholder="Minimal 6 karakter"
                              className="w-full rounded-xl border border-line bg-surface py-2.5 pl-3.5 pr-9 text-sm outline-none focus:border-warung-green"
                            />
                            <button
                              type="button"
                              onClick={() => setShowPass((v) => !v)}
                              className="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer text-warung-gray"
                            >
                              {showPass ? (
                                <EyeOff className="size-4" />
                              ) : (
                                <Eye className="size-4" />
                              )}
                            </button>
                          </div>
                        </label>
                        <label className="space-y-1 text-xs">
                          <span className="font-semibold">
                            Konfirmasi Password
                          </span>
                          <input
                            type={showPass ? "text" : "password"}
                            value={confirmPassword}
                            onChange={(e) => setConfirmPassword(e.target.value)}
                            placeholder="Ulangi password baru"
                            className="w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm outline-none focus:border-warung-green"
                          />
                        </label>
                      </div>
                      <div className="flex justify-end">
                        <button
                          type="submit"
                          disabled={saving}
                          className="btn-primary cursor-pointer py-2! text-xs"
                        >
                          {saving ? (
                            <Loader2 className="size-3.5 animate-spin" />
                          ) : (
                            <KeyRound className="size-3.5" />
                          )}
                          Perbarui Password
                        </button>
                      </div>
                    </form>
                  )}

                  {/* Sesi Login */}
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-warung-paper/40 p-4">
                    <div className="flex items-center gap-3">
                      <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-warung-green/12 text-brand">
                        <LogOut className="size-4" />
                      </span>
                      <div>
                        <p className="text-sm font-semibold text-warung-ink">
                          Keluar dari Semua Perangkat
                        </p>
                        <p className="text-xs text-warung-gray">
                          Akhiri seluruh sesi aktif jika kamu login di perangkat
                          umum.
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleSignOutAll}
                      disabled={saving}
                      className="btn-outline cursor-pointer py-2! text-xs"
                    >
                      <LogOut className="size-3.5" /> Logout Semua
                    </button>
                  </div>

                  {/* Danger Zone */}
                  <div className="rounded-2xl border border-rose-500/35 bg-rose-500/5 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-rose-500/15 text-rose-500">
                          <AlertTriangle className="size-4" />
                        </span>
                        <div>
                          <p className="text-sm font-bold text-rose-500">
                            Zona Berbahaya
                          </p>
                          <p className="text-xs text-warung-gray">
                            Hapus atau nonaktifkan akun secara permanen.
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowDeleteBox((v) => !v)}
                        className="cursor-pointer rounded-xl border border-rose-500/40 px-3.5 py-2 text-xs font-semibold text-rose-500 transition hover:bg-rose-500 hover:text-white"
                      >
                        <Trash2 className="mr-1 inline size-3.5" /> Hapus Akun
                      </button>
                    </div>

                    {showDeleteBox && (
                      <div className="mt-4 space-y-3 border-t border-rose-500/20 pt-4">
                        <p className="text-xs text-warung-gray">
                          Untuk konfirmasi, ketik{" "}
                          <strong className="text-rose-500">HAPUS</strong> di
                          bawah ini:
                        </p>
                        <div className="flex flex-wrap gap-2">
                          <input
                            type="text"
                            value={deleteConfirmText}
                            onChange={(e) =>
                              setDeleteConfirmText(e.target.value)
                            }
                            placeholder="Ketik HAPUS"
                            className="flex-1 rounded-xl border border-rose-500/30 bg-surface px-3 py-2 text-xs outline-none focus:border-rose-500"
                          />
                          <button
                            type="button"
                            disabled={deleteConfirmText !== "HAPUS"}
                            onClick={async () => {
                              toast.info(
                                "Permintaan penonaktifan akun dikirim. Menghubungi admin warung."
                              );
                              await signOut();
                            }}
                            className="cursor-pointer rounded-xl bg-rose-500 px-4 py-2 text-xs font-bold text-white transition disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            Konfirmasi Hapus
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </section>
  );
}