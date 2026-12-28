"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Bell,
  CheckCheck,
  ChevronDown,
  ChevronRight,
  Fuel,
  Gift,
  Heart,
  HelpCircle,
  Home,
  Images,
  Info,
  LayoutDashboard,
  LogIn,
  LogOut,
  MapPin,
  Menu,
  Moon,
  Package,
  Phone,
  Repeat,
  Settings,
  ShoppingBag,
  ShoppingCart,
  Sparkles,
  Sun,
  Tag,
  Ticket,
  User,
  X,
} from "lucide-react";
import { FaWhatsapp } from "react-icons/fa";
import { useAuth } from "@/components/providers/AuthProvider";
import { useCart } from "@/components/providers/CartProvider";
import { useTheme } from "@/components/providers/ThemeProvider";
import { useScrollPosition } from "@/hooks/useScrollPosition";
import { createClient } from "@/lib/supabase/client";
import { apiFetch } from "@/lib/api";
import { ORDER_STATUS } from "@/lib/constants";
import { formatDate, formatRupiah, orderCode } from "@/lib/format";
import { waLink } from "@/lib/site";
import {
  DEFAULT_PREFS,
  NOTIF_RESET_EVENT,
  PREFS_UPDATED_EVENT,
  readUserPrefs,
  type UserPrefs,
} from "@/lib/userPrefs";
import type { OrderStatus, PromoCoupon } from "@/lib/types";

type NotifTab = "semua" | "pesanan" | "promo" | "info";
type ActiveDropdown = "produk" | "promo" | "notif" | "profile" | null;

interface NotifItem {
  id: string;
  type: Exclude<NotifTab, "semua">;
  title: string;
  desc: string;
  time: string;
  href: string;
  sortTime: number;
}

const BRAND_NAME = "Reefite";

const PRODUCT_CATEGORIES = [
  "Sembako",
  "Kebutuhan Harian",
  "Makanan Instan",
  "Minuman",
  "Lauk Pauk",
  "Perawatan Diri",
  "Kebutuhan Rumah",
];

const INFO_LINKS = [
  { to: "/tentang", label: "Tentang Warung", icon: Info },
  { to: "/galeri", label: "Galeri", icon: Images },
  { to: "/kontak", label: "Kontak", icon: Phone },
  { to: "/bantuan", label: "Bantuan & FAQ", icon: HelpCircle },
];

const NOTIF_TABS: { key: NotifTab; label: string }[] = [
  { key: "semua", label: "Semua" },
  { key: "pesanan", label: "Pesanan" },
  { key: "promo", label: "Promo" },
  { key: "info", label: "Info" },
];

const STATIC_INFO_NOTIFS: NotifItem[] = [
  {
    id: "info-welcome-wmz",
    type: "info",
    title: `Selamat Datang di ${BRAND_NAME}`,
    desc: "Cek menu Produk Favorit & Beli Lagi untuk belanja lebih cepat.",
    time: "Info",
    href: "/favorit",
    sortTime: 0,
  },
];

const NAV_ITEM_BASE =
  "flex flex-col items-center justify-center gap-1 min-w-[58px] xl:min-w-[64px] px-2.5 xl:px-3 py-1.5 rounded-2xl text-[11px] font-medium leading-none whitespace-nowrap transition-colors duration-200 cursor-pointer shrink-0";

const NAV_ITEM_ACTIVE =
  "bg-emerald-600/12 text-emerald-700 ring-1 ring-inset ring-emerald-600/25 dark:bg-emerald-500/20 dark:text-emerald-300 dark:ring-emerald-400/30";

const NAV_ITEM_INACTIVE =
  "text-slate-600 hover:text-slate-900 hover:bg-slate-900/5 dark:text-white/80 dark:hover:text-white dark:hover:bg-white/10";

const DROPDOWN_SURFACE =
  "absolute top-[calc(100%+14px)] z-[60] rounded-2xl backdrop-blur-xl shadow-2xl border p-2 bg-white/95 border-slate-200 text-slate-800 dark:bg-slate-900/92 dark:border-white/15 dark:text-slate-100";

const DROPDOWN_ITEM =
  "flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium transition-colors duration-150 text-slate-700 hover:bg-slate-900/5 hover:text-slate-900 dark:text-slate-200 dark:hover:bg-white/10 dark:hover:text-white";

export function Navbar() {
  const pathname = usePathname();
  const { user, profile, signOut } = useAuth();
  const { count } = useCart();
  const { theme, toggleTheme } = useTheme();
  const scrolled = useScrollPosition(24);

  const [mounted, setMounted] = useState(false);
  const [activeDropdown, setActiveDropdown] = useState<ActiveDropdown>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [mobileNotifOpen, setMobileNotifOpen] = useState(false);
  const [mobileProdukOpen, setMobileProdukOpen] = useState(false);
  const [mobilePromoOpen, setMobilePromoOpen] = useState(false);
  const [notifTab, setNotifTab] = useState<NotifTab>("semua");

  const [orderNotifs, setOrderNotifs] = useState<NotifItem[]>([]);
  const [promoNotifs, setPromoNotifs] = useState<NotifItem[]>([]);
  const [readIds, setReadIds] = useState<string[]>([]);
  const [notifReady, setNotifReady] = useState(false);
  const [prefs, setPrefs] = useState<UserPrefs>(DEFAULT_PREFS);

  const desktopNavRef = useRef<HTMLElement>(null);

  const storageKey = `wmz_read_notifs_${user?.id ?? "guest"}`;
  const isDark = mounted && theme === "dark";
  const adminSlug = process.env.NEXT_PUBLIC_ADMIN_SECRET_PATH;
  const isAdmin = profile?.role === "admin" && Boolean(adminSlug);

  useEffect(() => {
    setMounted(true);
  }, []);

  // 1. Sinkronkan preferensi notifikasi & reset status baca secara real-time
  useEffect(() => {
    const syncPrefs = () => setPrefs(readUserPrefs(user?.id));
    const syncReset = () => setReadIds([]);

    syncPrefs();
    window.addEventListener(PREFS_UPDATED_EVENT, syncPrefs);
    window.addEventListener(NOTIF_RESET_EVENT, syncReset);
    window.addEventListener("storage", syncPrefs);

    return () => {
      window.removeEventListener(PREFS_UPDATED_EVENT, syncPrefs);
      window.removeEventListener(NOTIF_RESET_EVENT, syncReset);
      window.removeEventListener("storage", syncPrefs);
    };
  }, [user?.id]);

  // 2. Muat daftar ID notifikasi yang sudah dibaca dari localStorage
  useEffect(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        setReadIds(Array.isArray(parsed) ? parsed : []);
      } else {
        setReadIds([]);
      }
    } catch {
      setReadIds([]);
    } finally {
      setNotifReady(true);
    }
  }, [storageKey]);

  const persistReadIds = (nextIds: string[]) => {
    setReadIds(nextIds);
    try {
      localStorage.setItem(storageKey, JSON.stringify(nextIds));
    } catch {
      // Abaikan jika localStorage diblokir
    }
  };

  // 3. Ambil notifikasi pesanan asli dari Supabase
  const loadOrderNotifs = useCallback(async () => {
    if (!user) {
      setOrderNotifs([]);
      return;
    }

    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("orders")
        .select("id, status, created_at, updated_at, total_amount")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(5);

      if (error || !data) return;

      const mapped: NotifItem[] = data.map((o) => {
        const statusKey = o.status as OrderStatus;
        const statusLabel = ORDER_STATUS[statusKey]?.label ?? o.status;
        const timestamp = o.updated_at || o.created_at;
        const total = Number(o.total_amount ?? 0);

        return {
          id: `order-${o.id}-${o.status}`,
          type: "pesanan",
          title: `Pesanan ${orderCode(o.id)}: ${statusLabel}`,
          desc:
            total > 0
              ? `Total belanja ${formatRupiah(total)}. Klik untuk lihat detail.`
              : "Klik untuk melihat status terbaru pesananmu.",
          time: formatDate(timestamp),
          href: "/orders",
          sortTime: new Date(timestamp).getTime() || 0,
        };
      });

      setOrderNotifs(mapped);
    } catch {
      // Jangan ganggu render navbar jika gagal mengambil orders
    }
  }, [user]);

  useEffect(() => {
    loadOrderNotifs();
  }, [loadOrderNotifs]);

  // 4. Langganan Realtime untuk update status pesanan otomatis
  useEffect(() => {
    if (!user) return;
    const supabase = createClient();
    const channel = supabase
      .channel(`navbar-orders-${user.id}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "orders",
          filter: `user_id=eq.${user.id}`,
        },
        () => {
          loadOrderNotifs();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user, loadOrderNotifs]);

  // 5. Ambil notifikasi promo aktif dari Express API (/api/promos)
  useEffect(() => {
    let cancelled = false;
    apiFetch<PromoCoupon[]>("/api/promos")
      .then((promos) => {
        if (cancelled) return;
        const mapped: NotifItem[] = (promos ?? []).slice(0, 4).map((p) => {
          const hasDiscount = Number(p.discount_value) > 0;
          const discountText =
            p.discount_type === "fixed"
              ? `Hemat ${formatRupiah(p.discount_value)}`
              : `Diskon ${p.discount_value}%`;

          return {
            id: `promo-${p.id}`,
            type: "promo",
            title: p.title,
            desc: hasDiscount
              ? `${discountText}${p.code ? ` · Kode: ${p.code}` : ""}`
              : p.description || "Cek penawaran terbaru di halaman Promo.",
            time: p.expires_at ? `s/d ${formatDate(p.expires_at)}` : "Promo aktif",
            href: hasDiscount && p.code ? "/voucher" : "/promo",
            sortTime: p.created_at ? new Date(p.created_at).getTime() : 1,
          };
        });
        setPromoNotifs(mapped);
      })
      .catch(() => {
        if (!cancelled) setPromoNotifs([]);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  // Gabungkan semua notifikasi sesuai toggle di /pengaturan
  const notifs = useMemo(() => {
    const activeOrders = prefs.notifOrders ? orderNotifs : [];
    const activePromos = prefs.notifPromos ? promoNotifs : [];

    const merged = [
      ...activeOrders,
      ...activePromos,
      ...STATIC_INFO_NOTIFS,
    ].sort((a, b) => b.sortTime - a.sortTime);

    return merged.map((n) => ({
      ...n,
      read: readIds.includes(n.id),
    }));
  }, [orderNotifs, promoNotifs, prefs.notifOrders, prefs.notifPromos, readIds]);

  const unreadCount = notifReady ? notifs.filter((n) => !n.read).length : 0;
  const filteredNotifs =
    notifTab === "semua" ? notifs : notifs.filter((n) => n.type === notifTab);

  const displayName = profile?.full_name || user?.email || "";
  const firstName = displayName.split(" ")[0] || "Akun";
  const initial = (firstName[0] || "U").toUpperCase();
  const avatarUrl =
    (profile as { avatar_url?: string | null } | null)?.avatar_url ?? null;

  // Tutup dropdown & drawer saat route berubah
  useEffect(() => {
    setActiveDropdown(null);
    setMobileOpen(false);
    setMobileNotifOpen(false);
  }, [pathname]);

  // Tutup dropdown saat klik di luar area & tombol Escape
  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      if (
        activeDropdown &&
        !desktopNavRef.current?.contains(e.target as Node)
      ) {
        setActiveDropdown(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setActiveDropdown(null);
        setMobileOpen(false);
        setMobileNotifOpen(false);
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [activeDropdown]);

  // Kunci scroll body saat drawer mobile terbuka
  useEffect(() => {
    if (!mobileOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [mobileOpen]);

  const isActive = (to: string) =>
    to === "/" ? pathname === "/" : pathname.startsWith(to);

  const isProdukActive = isActive("/produk") || isActive("/beli-lagi");
  const isPromoActive =
    isActive("/promo") || isActive("/voucher") || isActive("/paket-hemat");

  const toggleDropdown = (key: Exclude<ActiveDropdown, null>) => {
    setActiveDropdown((prev) => (prev === key ? null : key));
  };

  const markAllRead = () => {
    const allIds = Array.from(
      new Set([...readIds, ...notifs.map((n) => n.id)])
    );
    persistReadIds(allIds);
  };

  const markOneRead = (id: string) => {
    if (!readIds.includes(id)) {
      persistReadIds([...readIds, id]);
    }
    setActiveDropdown(null);
    setMobileOpen(false);
  };

  const glassSurfaceClass = scrolled
    ? "backdrop-blur-xl bg-white/92 border border-slate-300/70 shadow-[0_10px_32px_rgba(15,23,42,0.12),inset_0_1px_0_rgba(255,255,255,0.75)] dark:bg-slate-900/80 dark:border-white/20 dark:shadow-[0_12px_40px_rgba(0,0,0,0.40),inset_0_1px_0_rgba(255,255,255,0.12)]"
    : "backdrop-blur-xl bg-white/75 border border-slate-900/10 shadow-[0_10px_32px_rgba(15,23,42,0.12),inset_0_1px_0_rgba(255,255,255,0.75)] dark:bg-slate-900/55 dark:border-white/15 dark:shadow-[0_12px_40px_rgba(0,0,0,0.40),inset_0_1px_0_rgba(255,255,255,0.12)]";

  const renderNotifContent = () => (
    <>
      <div className="flex items-center justify-between border-b border-slate-900/10 px-3 py-2.5 dark:border-white/10">
        <span className="font-display text-sm font-bold text-slate-900 dark:text-white">
          Notifikasi
        </span>
        {unreadCount > 0 && (
          <button
            type="button"
            onClick={markAllRead}
            className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-medium text-emerald-700 hover:underline dark:text-emerald-300"
          >
            <CheckCheck className="size-3.5" /> Tandai dibaca
          </button>
        )}
      </div>

      <div className="flex gap-1 border-b border-slate-900/10 px-2 py-2 dark:border-white/10">
        {NOTIF_TABS.map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setNotifTab(tab.key)}
            className={`cursor-pointer rounded-full px-2.5 py-1 text-xs font-medium transition-colors ${
              notifTab === tab.key
                ? "bg-emerald-600 text-white dark:bg-emerald-500"
                : "text-slate-600 hover:bg-slate-900/5 dark:text-slate-300 dark:hover:bg-white/10"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="max-h-72 divide-y divide-slate-900/10 overflow-y-auto dark:divide-white/10">
        {filteredNotifs.length > 0 ? (
          filteredNotifs.map((n) => (
            <Link
              key={n.id}
              href={n.href}
              onClick={() => markOneRead(n.id)}
              className={`flex gap-3 rounded-lg px-3 py-3 text-left transition-colors hover:bg-slate-900/5 dark:hover:bg-white/10 ${
                !n.read ? "bg-emerald-500/5 dark:bg-emerald-500/10" : ""
              }`}
            >
              <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-full bg-emerald-600/12 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
                {n.type === "pesanan" ? (
                  <Package className="size-4" />
                ) : n.type === "promo" ? (
                  <Sparkles className="size-4" />
                ) : (
                  <Info className="size-4" />
                )}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <p
                    className={`truncate text-xs ${
                      n.read
                        ? "font-medium text-slate-600 dark:text-slate-300"
                        : "font-bold text-slate-900 dark:text-white"
                    }`}
                  >
                    {n.title}
                  </p>
                  {!n.read && (
                    <span className="mt-1 size-2 shrink-0 rounded-full bg-rose-500" />
                  )}
                </div>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  {n.desc}
                </p>
                <p className="mt-1 text-[10px] text-slate-400 dark:text-slate-500">
                  {n.time}
                </p>
              </div>
            </Link>
          ))
        ) : (
          <div className="px-4 py-8 text-center text-xs text-slate-500 dark:text-slate-400">
            {notifTab === "pesanan" && !user
              ? "Masuk dulu untuk melihat notifikasi pesanan."
              : "Belum ada notifikasi di kategori ini."}
          </div>
        )}
      </div>
    </>
  );

  return (
    <>
      {/* ================================================================= */}
      {/* A. DESKTOP FLOATING GLASS PILL NAVBAR (lg+ / >= 1024px)           */}
      {/* ================================================================= */}
      <header className="pointer-events-none fixed inset-x-0 top-4 z-50 hidden justify-center px-4 lg:flex">
        <nav
          ref={desktopNavRef}
          aria-label="Navigasi utama"
          className={`pointer-events-auto relative flex w-fit max-w-[calc(100vw-2rem)] flex-nowrap items-center gap-1 rounded-full px-4 py-2 transition-[background-color,border-color,box-shadow] duration-200 xl:gap-1.5 xl:px-5 ${glassSurfaceClass}`}
        >
          {/* Sisi Kiri: Brand Reefite */}
          <Link
            href="/"
            aria-label={`${BRAND_NAME} — Beranda`}
            className="flex shrink-0 items-center gap-2.5 whitespace-nowrap pr-2"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/e-commerce-warung.png"
              alt={`Logo ${BRAND_NAME}`}
              className="h-8 w-8 shrink-0 object-contain"
            />
            <span className="text-[15px] font-bold leading-none tracking-tight text-slate-900 dark:text-white">
              {BRAND_NAME}
            </span>
          </Link>

          {/* Tengah: Menu Navigasi Utama (Vertikal Ikon + Label) */}
          <div className="flex shrink-0 items-center gap-0.5 xl:gap-1">
            {/* Home */}
            <Link
              href="/"
              className={`${NAV_ITEM_BASE} ${
                isActive("/") ? NAV_ITEM_ACTIVE : NAV_ITEM_INACTIVE
              }`}
              aria-current={isActive("/") ? "page" : undefined}
            >
              <Home className="h-[18px] w-[18px] stroke-[1.75]" />
              <span>Home</span>
            </Link>

            {/* Produk (Dropdown) */}
            <div className="relative shrink-0">
              <button
                type="button"
                onClick={() => toggleDropdown("produk")}
                aria-expanded={activeDropdown === "produk"}
                aria-haspopup="menu"
                aria-label="Menu Produk"
                className={`${NAV_ITEM_BASE} ${
                  isProdukActive || activeDropdown === "produk"
                    ? NAV_ITEM_ACTIVE
                    : NAV_ITEM_INACTIVE
                }`}
              >
                <Package className="h-[18px] w-[18px] stroke-[1.75]" />
                <span className="inline-flex items-center gap-0.5 leading-none">
                  Produk
                  <ChevronDown
                    className={`h-2.5 w-2.5 shrink-0 transition-transform duration-200 ${
                      activeDropdown === "produk" ? "rotate-180" : ""
                    }`}
                  />
                </span>
              </button>

              <AnimatePresence>
                {activeDropdown === "produk" && (
                  <motion.div
                    role="menu"
                    initial={{ opacity: 0, y: 8, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 6, scale: 0.98 }}
                    transition={{ duration: 0.16, ease: "easeOut" }}
                    className={`${DROPDOWN_SURFACE} left-0 w-72`}
                  >
                    <Link
                      href="/produk"
                      role="menuitem"
                      onClick={() => setActiveDropdown(null)}
                      className={DROPDOWN_ITEM}
                    >
                      <ShoppingBag className="size-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                      <div>
                        <p>Semua Produk</p>
                        <p className="text-[11px] font-normal text-slate-500 dark:text-slate-400">
                          Lihat seluruh katalog warung
                        </p>
                      </div>
                    </Link>
                    <Link
                      href="/beli-lagi"
                      role="menuitem"
                      onClick={() => setActiveDropdown(null)}
                      className={DROPDOWN_ITEM}
                    >
                      <Repeat className="size-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                      <div>
                        <p>Beli Lagi</p>
                        <p className="text-[11px] font-normal text-slate-500 dark:text-slate-400">
                          Repeat order barang langganan
                        </p>
                      </div>
                    </Link>

                    <div className="my-1.5 border-t border-slate-900/10 px-2 pt-2 dark:border-white/10">
                      <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                        Kategori Cepat
                      </p>
                      <div className="flex flex-wrap gap-1.5 pb-1">
                        {PRODUCT_CATEGORIES.map((cat) => (
                          <Link
                            key={cat}
                            role="menuitem"
                            href={`/produk?kategori=${encodeURIComponent(cat)}`}
                            onClick={() => setActiveDropdown(null)}
                            className="rounded-full border border-slate-900/10 px-2.5 py-1 text-xs text-slate-700 transition-colors hover:border-emerald-500/50 hover:bg-emerald-500/10 hover:text-emerald-700 dark:border-white/15 dark:text-slate-200 dark:hover:border-emerald-400/50 dark:hover:bg-emerald-500/20 dark:hover:text-emerald-300"
                          >
                            {cat}
                          </Link>
                        ))}
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* BBM */}
            <Link
              href="/bbm-eceran"
              className={`${NAV_ITEM_BASE} ${
                isActive("/bbm-eceran") ? NAV_ITEM_ACTIVE : NAV_ITEM_INACTIVE
              }`}
              aria-current={isActive("/bbm-eceran") ? "page" : undefined}
            >
              <Fuel className="h-[18px] w-[18px] stroke-[1.75]" />
              <span>BBM</span>
            </Link>

            {/* Promo (Dropdown) */}
            <div className="relative shrink-0">
              <button
                type="button"
                onClick={() => toggleDropdown("promo")}
                aria-expanded={activeDropdown === "promo"}
                aria-haspopup="menu"
                aria-label="Menu Promo"
                className={`${NAV_ITEM_BASE} ${
                  isPromoActive || activeDropdown === "promo"
                    ? NAV_ITEM_ACTIVE
                    : NAV_ITEM_INACTIVE
                }`}
              >
                <Tag className="h-[18px] w-[18px] stroke-[1.75]" />
                <span className="inline-flex items-center gap-0.5 leading-none">
                  Promo
                  <ChevronDown
                    className={`h-2.5 w-2.5 shrink-0 transition-transform duration-200 ${
                      activeDropdown === "promo" ? "rotate-180" : ""
                    }`}
                  />
                </span>
              </button>

              <AnimatePresence>
                {activeDropdown === "promo" && (
                  <motion.div
                    role="menu"
                    initial={{ opacity: 0, y: 8, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 6, scale: 0.98 }}
                    transition={{ duration: 0.16, ease: "easeOut" }}
                    className={`${DROPDOWN_SURFACE} left-0 w-60`}
                  >
                    <Link
                      href="/promo"
                      role="menuitem"
                      onClick={() => setActiveDropdown(null)}
                      className={DROPDOWN_ITEM}
                    >
                      <Tag className="size-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                      Semua Promo
                    </Link>
                    <Link
                      href="/voucher"
                      role="menuitem"
                      onClick={() => setActiveDropdown(null)}
                      className={DROPDOWN_ITEM}
                    >
                      <Ticket className="size-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                      Voucher & Kupon
                    </Link>
                    <Link
                      href="/paket-hemat"
                      role="menuitem"
                      onClick={() => setActiveDropdown(null)}
                      className={DROPDOWN_ITEM}
                    >
                      <Gift className="size-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                      Paket Hemat
                    </Link>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Lokasi */}
            <Link
              href="/lokasi"
              className={`${NAV_ITEM_BASE} ${
                isActive("/lokasi") ? NAV_ITEM_ACTIVE : NAV_ITEM_INACTIVE
              }`}
              aria-current={isActive("/lokasi") ? "page" : undefined}
            >
              <MapPin className="h-[18px] w-[18px] stroke-[1.75]" />
              <span>Lokasi</span>
            </Link>

            {/* Favorit (bar utama pada xl+, tersedia di dropdown Profil pada lg) */}
            <Link
              href="/favorit"
              className={`hidden xl:flex ${NAV_ITEM_BASE} ${
                isActive("/favorit") ? NAV_ITEM_ACTIVE : NAV_ITEM_INACTIVE
              }`}
              aria-current={isActive("/favorit") ? "page" : undefined}
            >
              <Heart className="h-[18px] w-[18px] stroke-[1.75]" />
              <span>Favorit</span>
            </Link>
          </div>

          {/* Garis Pemisah Vertikal */}
          <div
            aria-hidden="true"
            className="mx-1 h-8 w-px shrink-0 bg-slate-900/12 dark:bg-white/15"
          />

          {/* Sisi Kanan: Utilitas (Vertikal Ikon/Avatar + Label) */}
          <div className="flex shrink-0 items-center gap-0.5 xl:gap-1">
            {/* Theme Toggle (mounted guard anti-hydration mismatch) */}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={
                mounted
                  ? isDark
                    ? "Aktifkan mode terang"
                    : "Aktifkan mode gelap"
                  : "Ubah tema tampilan"
              }
              aria-pressed={mounted ? isDark : undefined}
              className={`${NAV_ITEM_BASE} ${NAV_ITEM_INACTIVE}`}
            >
              {mounted ? (
                <>
                  {isDark ? (
                    <Sun className="h-[18px] w-[18px] stroke-[1.75]" />
                  ) : (
                    <Moon className="h-[18px] w-[18px] stroke-[1.75]" />
                  )}
                  <span>{isDark ? "Terang" : "Gelap"}</span>
                </>
              ) : (
                <>
                  <span className="h-[18px] w-[18px]" aria-hidden="true" />
                  <span className="opacity-0" aria-hidden="true">
                    Terang
                  </span>
                </>
              )}
            </button>

            {/* Notifikasi (bar utama pada xl+, selalu tersedia di dropdown Profil) */}
            <div className="hidden shrink-0 xl:flex">
              <button
                type="button"
                onClick={() => toggleDropdown("notif")}
                aria-label="Notifikasi"
                aria-expanded={activeDropdown === "notif"}
                aria-haspopup="menu"
                className={`${NAV_ITEM_BASE} ${
                  activeDropdown === "notif"
                    ? NAV_ITEM_ACTIVE
                    : NAV_ITEM_INACTIVE
                }`}
              >
                <span className="relative flex items-center justify-center">
                  <Bell className="h-[18px] w-[18px] stroke-[1.75]" />
                  {unreadCount > 0 && (
                    <span className="absolute -right-2 -top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold leading-none text-white">
                      {unreadCount > 9 ? "9+" : unreadCount}
                    </span>
                  )}
                </span>
                <span>Notif</span>
              </button>
            </div>

            {/* Keranjang (Target Animasi Fly-to-Cart Desktop) */}
            <Link
              href="/cart"
              aria-label="Keranjang belanja"
              className={`${NAV_ITEM_BASE} ${
                isActive("/cart") ? NAV_ITEM_ACTIVE : NAV_ITEM_INACTIVE
              }`}
              aria-current={isActive("/cart") ? "page" : undefined}
            >
              <span
                data-cart-target="true"
                className="relative flex items-center justify-center"
              >
                <ShoppingCart className="h-[18px] w-[18px] stroke-[1.75]" />
                {count > 0 && (
                  <span
                    data-cart-badge="true"
                    className="absolute -right-2 -top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-emerald-500 px-1 text-[10px] font-bold leading-none text-white"
                  >
                    {count > 99 ? "99+" : count}
                  </span>
                )}
              </span>
              <span>Keranjang</span>
            </Link>

            {/* Profil / Auth */}
            {user ? (
              <div className="relative shrink-0">
                <button
                  type="button"
                  onClick={() => toggleDropdown("profile")}
                  aria-expanded={activeDropdown === "profile"}
                  aria-haspopup="menu"
                  aria-label="Menu Profil"
                  className={`${NAV_ITEM_BASE} ${
                    activeDropdown === "profile"
                      ? NAV_ITEM_ACTIVE
                      : NAV_ITEM_INACTIVE
                  }`}
                >
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center overflow-hidden rounded-full bg-emerald-500 text-[11px] font-bold leading-none text-white">
                    {avatarUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={avatarUrl}
                        alt={displayName || "Foto Profil"}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      initial
                    )}
                  </span>
                  <span className="inline-flex items-center gap-0.5 leading-none">
                    <span className="max-w-[78px] truncate text-[11px] font-medium leading-none">
                      {firstName}
                    </span>
                    <ChevronDown
                      className={`h-3 w-3 shrink-0 transition-transform duration-200 ${
                        activeDropdown === "profile" ? "rotate-180" : ""
                      }`}
                    />
                  </span>
                </button>

                <AnimatePresence>
                  {activeDropdown === "profile" && (
                    <motion.div
                      role="menu"
                      initial={{ opacity: 0, y: 8, scale: 0.98 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 6, scale: 0.98 }}
                      transition={{ duration: 0.16, ease: "easeOut" }}
                      className={`${DROPDOWN_SURFACE} right-0 w-60`}
                    >
                      {/* Ringkasan Akun */}
                      <div className="mb-1 flex items-center gap-2.5 border-b border-slate-900/10 px-3 pb-2.5 pt-1.5 dark:border-white/10">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-emerald-500 text-xs font-bold leading-none text-white">
                          {avatarUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={avatarUrl}
                              alt={displayName || "Foto Profil"}
                              referrerPolicy="no-referrer"
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            initial
                          )}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-bold text-slate-900 dark:text-white">
                            {displayName}
                          </p>
                          <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                            {user.email}
                          </p>
                        </div>
                      </div>

                      <div className="space-y-0.5 py-0.5">
                        {isAdmin && (
                          <Link
                            href={`/${adminSlug}/dashboard`}
                            role="menuitem"
                            onClick={() => setActiveDropdown(null)}
                            className={`${DROPDOWN_ITEM} text-emerald-700 dark:text-emerald-300`}
                          >
                            <LayoutDashboard className="size-4 shrink-0" />
                            Dashboard Admin
                          </Link>
                        )}
                        <Link
                          href="/profile"
                          role="menuitem"
                          onClick={() => setActiveDropdown(null)}
                          className={DROPDOWN_ITEM}
                        >
                          <User className="size-4 shrink-0 text-slate-500 dark:text-slate-400" />
                          Profil Saya
                        </Link>
                        <Link
                          href="/orders"
                          role="menuitem"
                          onClick={() => setActiveDropdown(null)}
                          className={DROPDOWN_ITEM}
                        >
                          <Package className="size-4 shrink-0 text-slate-500 dark:text-slate-400" />
                          Pesanan Saya
                        </Link>
                        <Link
                          href="/favorit"
                          role="menuitem"
                          onClick={() => setActiveDropdown(null)}
                          className={DROPDOWN_ITEM}
                        >
                          <Heart className="size-4 shrink-0 text-slate-500 dark:text-slate-400" />
                          Favorit Saya
                        </Link>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => setActiveDropdown("notif")}
                          className={`${DROPDOWN_ITEM} w-full cursor-pointer justify-between`}
                        >
                          <span className="flex items-center gap-2.5">
                            <Bell className="size-4 shrink-0 text-slate-500 dark:text-slate-400" />
                            Notifikasi
                          </span>
                          {unreadCount > 0 && (
                            <span className="flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold leading-none text-white">
                              {unreadCount > 9 ? "9+" : unreadCount}
                            </span>
                          )}
                        </button>
                        <Link
                          href="/pengaturan"
                          role="menuitem"
                          onClick={() => setActiveDropdown(null)}
                          className={DROPDOWN_ITEM}
                        >
                          <Settings className="size-4 shrink-0 text-slate-500 dark:text-slate-400" />
                          Pengaturan
                        </Link>
                      </div>

                      <div className="my-1 border-t border-slate-900/10 pt-1 dark:border-white/10">
                        {INFO_LINKS.map((item) => {
                          const Icon = item.icon;
                          return (
                            <Link
                              key={item.to}
                              href={item.to}
                              role="menuitem"
                              onClick={() => setActiveDropdown(null)}
                              className={DROPDOWN_ITEM}
                            >
                              <Icon className="size-4 shrink-0 text-slate-500 dark:text-slate-400" />
                              {item.label}
                            </Link>
                          );
                        })}
                      </div>

                      <div className="mt-1 border-t border-slate-900/10 pt-1 dark:border-white/10">
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setActiveDropdown(null);
                            signOut();
                          }}
                          className={`${DROPDOWN_ITEM} w-full cursor-pointer text-rose-600 hover:bg-rose-500/10 hover:text-rose-700 dark:text-rose-400 dark:hover:bg-rose-500/15 dark:hover:text-rose-300`}
                        >
                          <LogOut className="size-4 shrink-0" />
                          Keluar
                        </button>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            ) : (
              <Link
                href="/login"
                aria-label="Masuk"
                className={`${NAV_ITEM_BASE} ${NAV_ITEM_INACTIVE}`}
              >
                <LogIn className="h-[18px] w-[18px] stroke-[1.75]" />
                <span>Masuk</span>
              </Link>
            )}
          </div>

          {/* Dropdown Notifikasi */}
          <AnimatePresence>
            {activeDropdown === "notif" && (
              <motion.div
                role="menu"
                initial={{ opacity: 0, y: 8, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 6, scale: 0.98 }}
                transition={{ duration: 0.16, ease: "easeOut" }}
                className={`${DROPDOWN_SURFACE} right-0 w-80`}
              >
                {renderNotifContent()}
              </motion.div>
            )}
          </AnimatePresence>
        </nav>
      </header>

      {/* ================================================================= */}
      {/* B. MOBILE & TABLET TOP FLOATING PILL (< lg / < 1024px)            */}
      {/* ================================================================= */}
      <header className="fixed inset-x-3 top-3 z-50 lg:hidden">
        <div
          className={`flex items-center justify-between gap-2 rounded-full px-3.5 py-2 transition-[background-color,border-color,box-shadow] duration-200 ${glassSurfaceClass}`}
        >
          {/* Kiri: Logo + Reefite */}
          <Link
            href="/"
            aria-label={`${BRAND_NAME} — Beranda`}
            className="flex shrink-0 items-center gap-2 whitespace-nowrap"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/e-commerce-warung.png"
              alt={`Logo ${BRAND_NAME}`}
              className="h-8 w-8 shrink-0 object-contain"
            />
            <span className="text-[15px] font-bold leading-none tracking-tight text-slate-900 dark:text-white">
              {BRAND_NAME}
            </span>
          </Link>

          {/* Kanan: Theme Toggle, Keranjang, Avatar / Menu Hamburger */}
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={
                mounted
                  ? isDark
                    ? "Aktifkan mode terang"
                    : "Aktifkan mode gelap"
                  : "Ubah tema tampilan"
              }
              aria-pressed={mounted ? isDark : undefined}
              className="flex min-h-[36px] min-w-[36px] cursor-pointer items-center justify-center rounded-full text-slate-700 transition-colors hover:bg-slate-900/5 dark:text-white/85 dark:hover:bg-white/10"
            >
              {mounted ? (
                isDark ? (
                  <Sun className="h-[18px] w-[18px] stroke-[1.75]" />
                ) : (
                  <Moon className="h-[18px] w-[18px] stroke-[1.75]" />
                )
              ) : (
                <span className="h-[18px] w-[18px]" aria-hidden="true" />
              )}
            </button>

            {/* Target Animasi Fly-to-Cart Mobile */}
            <Link
              href="/cart"
              data-cart-target="true"
              aria-label="Keranjang belanja"
              className="relative flex min-h-[36px] min-w-[36px] items-center justify-center rounded-full text-slate-700 transition-colors hover:bg-slate-900/5 dark:text-white/85 dark:hover:bg-white/10"
            >
              <ShoppingCart className="h-[18px] w-[18px] stroke-[1.75]" />
              {count > 0 && (
                <span
                  data-cart-badge="true"
                  className="absolute right-0 top-0 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-emerald-500 px-1 text-[10px] font-bold leading-none text-white"
                >
                  {count > 99 ? "99+" : count}
                </span>
              )}
            </Link>

            <button
              type="button"
              onClick={() => setMobileOpen((v) => !v)}
              aria-label={mobileOpen ? "Tutup menu" : "Buka menu"}
              aria-expanded={mobileOpen}
              aria-haspopup="menu"
              className="relative flex min-h-[36px] min-w-[36px] cursor-pointer items-center justify-center rounded-full text-slate-700 transition-colors hover:bg-slate-900/5 dark:text-white/85 dark:hover:bg-white/10"
            >
              {mobileOpen ? (
                <X className="h-5 w-5" />
              ) : user ? (
                <span className="flex h-7 w-7 items-center justify-center overflow-hidden rounded-full bg-emerald-500 text-xs font-bold leading-none text-white ring-2 ring-white/40 dark:ring-white/20">
                  {avatarUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={avatarUrl}
                      alt={displayName || "Foto Profil"}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    initial
                  )}
                </span>
              ) : (
                <Menu className="h-5 w-5" />
              )}
              {!mobileOpen && unreadCount > 0 && (
                <span className="absolute right-0.5 top-0.5 h-2.5 w-2.5 rounded-full bg-rose-500 ring-2 ring-white dark:ring-slate-900" />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* ================================================================= */}
      {/* C. MOBILE GLASS SHEET / DRAWER (< lg)                             */}
      {/* ================================================================= */}
      <AnimatePresence>
        {mobileOpen && (
          <div className="fixed inset-0 z-[60] lg:hidden">
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={() => setMobileOpen(false)}
              className="absolute inset-0 bg-slate-950/55 backdrop-blur-xs"
            />

            {/* Panel Drawer Glass */}
            <motion.aside
              role="dialog"
              aria-modal="true"
              aria-label="Menu navigasi dan akun"
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "spring", damping: 28, stiffness: 280 }}
              className="absolute bottom-0 right-0 top-0 flex w-[min(88vw,360px)] flex-col border-l border-slate-200 bg-white/95 text-slate-800 shadow-2xl backdrop-blur-xl dark:border-white/15 dark:bg-slate-900/92 dark:text-slate-100"
            >
              {/* Header Drawer */}
              <div className="flex items-center justify-between border-b border-slate-900/10 px-4 py-3.5 dark:border-white/10">
                <div className="flex items-center gap-2.5">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="/e-commerce-warung.png"
                    alt={`Logo ${BRAND_NAME}`}
                    className="h-8 w-8 object-contain"
                  />
                  <span className="text-[15px] font-bold tracking-tight text-slate-900 dark:text-white">
                    {BRAND_NAME}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileOpen(false)}
                  aria-label="Tutup menu"
                  className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-slate-600 transition-colors hover:bg-slate-900/5 dark:text-slate-300 dark:hover:bg-white/10"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {/* Isi Scrollable */}
              <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4">
                {/* Kartu Profil / Login */}
                {user ? (
                  <div className="flex items-center gap-3 rounded-2xl border border-slate-900/10 bg-slate-900/[0.03] p-3 dark:border-white/10 dark:bg-white/5">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-emerald-500 text-sm font-bold leading-none text-white">
                      {avatarUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={avatarUrl}
                          alt={displayName || "Foto Profil"}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        initial
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold text-slate-900 dark:text-white">
                        {displayName}
                      </p>
                      <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                        {user.email}
                      </p>
                    </div>
                  </div>
                ) : (
                  <Link
                    href="/login"
                    onClick={() => setMobileOpen(false)}
                    className="flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400"
                  >
                    <LogIn className="size-4" /> Masuk / Daftar
                  </Link>
                )}

                {/* Sub-menu Produk & Promo */}
                <div className="space-y-1">
                  <p className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Belanja
                  </p>

                  {/* Accordion Produk */}
                  <div>
                    <button
                      type="button"
                      onClick={() => setMobileProdukOpen((v) => !v)}
                      aria-expanded={mobileProdukOpen}
                      className={`${DROPDOWN_ITEM} w-full cursor-pointer justify-between`}
                    >
                      <span className="flex items-center gap-2.5">
                        <Package className="size-4 text-emerald-600 dark:text-emerald-400" />
                        Produk & Kategori
                      </span>
                      <ChevronRight
                        className={`size-4 transition-transform duration-200 ${
                          mobileProdukOpen ? "rotate-90" : ""
                        }`}
                      />
                    </button>
                    {mobileProdukOpen && (
                      <div className="ml-4 mt-1 space-y-1 border-l border-slate-900/10 pl-3 dark:border-white/10">
                        <Link
                          href="/produk"
                          onClick={() => setMobileOpen(false)}
                          className={DROPDOWN_ITEM}
                        >
                          <ShoppingBag className="size-4 text-slate-500 dark:text-slate-400" />
                          Semua Produk
                        </Link>
                        <Link
                          href="/beli-lagi"
                          onClick={() => setMobileOpen(false)}
                          className={DROPDOWN_ITEM}
                        >
                          <Repeat className="size-4 text-slate-500 dark:text-slate-400" />
                          Beli Lagi
                        </Link>
                        <div className="flex flex-wrap gap-1.5 px-3 py-1.5">
                          {PRODUCT_CATEGORIES.map((cat) => (
                            <Link
                              key={cat}
                              href={`/produk?kategori=${encodeURIComponent(cat)}`}
                              onClick={() => setMobileOpen(false)}
                              className="rounded-full border border-slate-900/10 px-2.5 py-1 text-xs text-slate-700 hover:border-emerald-500/50 hover:bg-emerald-500/10 dark:border-white/15 dark:text-slate-200"
                            >
                              {cat}
                            </Link>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Accordion Promo */}
                  <div>
                    <button
                      type="button"
                      onClick={() => setMobilePromoOpen((v) => !v)}
                      aria-expanded={mobilePromoOpen}
                      className={`${DROPDOWN_ITEM} w-full cursor-pointer justify-between`}
                    >
                      <span className="flex items-center gap-2.5">
                        <Tag className="size-4 text-emerald-600 dark:text-emerald-400" />
                        Promo & Voucher
                      </span>
                      <ChevronRight
                        className={`size-4 transition-transform duration-200 ${
                          mobilePromoOpen ? "rotate-90" : ""
                        }`}
                      />
                    </button>
                    {mobilePromoOpen && (
                      <div className="ml-4 mt-1 space-y-1 border-l border-slate-900/10 pl-3 dark:border-white/10">
                        <Link
                          href="/promo"
                          onClick={() => setMobileOpen(false)}
                          className={DROPDOWN_ITEM}
                        >
                          <Tag className="size-4 text-slate-500 dark:text-slate-400" />
                          Semua Promo
                        </Link>
                        <Link
                          href="/voucher"
                          onClick={() => setMobileOpen(false)}
                          className={DROPDOWN_ITEM}
                        >
                          <Ticket className="size-4 text-slate-500 dark:text-slate-400" />
                          Voucher & Kupon
                        </Link>
                        <Link
                          href="/paket-hemat"
                          onClick={() => setMobileOpen(false)}
                          className={DROPDOWN_ITEM}
                        >
                          <Gift className="size-4 text-slate-500 dark:text-slate-400" />
                          Paket Hemat
                        </Link>
                      </div>
                    )}
                  </div>

                  <Link
                    href="/favorit"
                    onClick={() => setMobileOpen(false)}
                    className={DROPDOWN_ITEM}
                  >
                    <Heart className="size-4 text-emerald-600 dark:text-emerald-400" />
                    Favorit Saya
                  </Link>

                  {/* Notifikasi (Expandable) */}
                  <div>
                    <button
                      type="button"
                      onClick={() => setMobileNotifOpen((v) => !v)}
                      aria-expanded={mobileNotifOpen}
                      className={`${DROPDOWN_ITEM} w-full cursor-pointer justify-between`}
                    >
                      <span className="flex items-center gap-2.5">
                        <Bell className="size-4 text-emerald-600 dark:text-emerald-400" />
                        Notifikasi
                      </span>
                      <span className="flex items-center gap-2">
                        {unreadCount > 0 && (
                          <span className="flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold leading-none text-white">
                            {unreadCount > 9 ? "9+" : unreadCount}
                          </span>
                        )}
                        <ChevronRight
                          className={`size-4 transition-transform duration-200 ${
                            mobileNotifOpen ? "rotate-90" : ""
                          }`}
                        />
                      </span>
                    </button>
                    {mobileNotifOpen && (
                      <div className="mt-2 overflow-hidden rounded-2xl border border-slate-900/10 bg-white/80 dark:border-white/10 dark:bg-slate-950/50">
                        {renderNotifContent()}
                      </div>
                    )}
                  </div>
                </div>

                {/* Informasi */}
                <div className="space-y-1 border-t border-slate-900/10 pt-3 dark:border-white/10">
                  <p className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Informasi
                  </p>
                  {INFO_LINKS.map((item) => {
                    const Icon = item.icon;
                    return (
                      <Link
                        key={item.to}
                        href={item.to}
                        onClick={() => setMobileOpen(false)}
                        className={DROPDOWN_ITEM}
                      >
                        <Icon className="size-4 text-slate-500 dark:text-slate-400" />
                        {item.label}
                      </Link>
                    );
                  })}
                </div>

                {/* Akun (jika login) */}
                {user && (
                  <div className="space-y-1 border-t border-slate-900/10 pt-3 dark:border-white/10">
                    <p className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Akun
                    </p>
                    {isAdmin && (
                      <Link
                        href={`/${adminSlug}/dashboard`}
                        onClick={() => setMobileOpen(false)}
                        className={`${DROPDOWN_ITEM} text-emerald-700 dark:text-emerald-300`}
                      >
                        <LayoutDashboard className="size-4" />
                        Dashboard Admin
                      </Link>
                    )}
                    <Link
                      href="/profile"
                      onClick={() => setMobileOpen(false)}
                      className={DROPDOWN_ITEM}
                    >
                      <User className="size-4 text-slate-500 dark:text-slate-400" />
                      Profil Saya
                    </Link>
                    <Link
                      href="/orders"
                      onClick={() => setMobileOpen(false)}
                      className={DROPDOWN_ITEM}
                    >
                      <Package className="size-4 text-slate-500 dark:text-slate-400" />
                      Pesanan Saya
                    </Link>
                    <Link
                      href="/pengaturan"
                      onClick={() => setMobileOpen(false)}
                      className={DROPDOWN_ITEM}
                    >
                      <Settings className="size-4 text-slate-500 dark:text-slate-400" />
                      Pengaturan
                    </Link>
                    <button
                      type="button"
                      onClick={() => {
                        setMobileOpen(false);
                        signOut();
                      }}
                      className={`${DROPDOWN_ITEM} w-full cursor-pointer text-rose-600 hover:bg-rose-500/10 dark:text-rose-400 dark:hover:bg-rose-500/15`}
                    >
                      <LogOut className="size-4" />
                      Keluar ({firstName})
                    </button>
                  </div>
                )}
              </div>

              {/* Footer Drawer */}
              <div className="border-t border-slate-900/10 p-4 dark:border-white/10">
                <a
                  href={waLink()}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex w-full items-center justify-center gap-2 rounded-2xl border border-emerald-600/25 bg-emerald-500/10 px-4 py-2.5 text-sm font-semibold text-emerald-700 transition-colors hover:bg-emerald-500/20 dark:border-emerald-400/30 dark:text-emerald-300"
                >
                  <FaWhatsapp className="size-4" /> Chat WhatsApp
                </a>
              </div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* ================================================================= */}
      {/* D. MOBILE BOTTOM FLOATING GLASS DOCK (< lg / < 1024px)            */}
      {/* ================================================================= */}
      <nav
        aria-label="Navigasi bawah mobile"
        className="fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-50 lg:hidden"
      >
        <div className="mx-auto flex max-w-md items-center justify-around gap-0.5 rounded-full border border-slate-200/80 bg-white/90 px-1.5 py-1.5 shadow-[0_10px_32px_rgba(15,23,42,0.15),inset_0_1px_0_rgba(255,255,255,0.75)] backdrop-blur-xl dark:border-white/15 dark:bg-slate-900/78 dark:shadow-[0_12px_40px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.12)]">
          {[
            { href: "/", label: "Home", icon: Home, active: isActive("/") },
            {
              href: "/produk",
              label: "Produk",
              icon: Package,
              active: isProdukActive,
            },
            {
              href: "/bbm-eceran",
              label: "BBM",
              icon: Fuel,
              active: isActive("/bbm-eceran"),
            },
            {
              href: "/promo",
              label: "Promo",
              icon: Tag,
              active: isPromoActive,
            },
            {
              href: "/lokasi",
              label: "Lokasi",
              icon: MapPin,
              active: isActive("/lokasi"),
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={item.active ? "page" : undefined}
                className={`flex min-w-[56px] flex-col items-center justify-center gap-0.5 rounded-2xl px-2 py-1.5 text-[10px] font-medium leading-none transition-colors duration-200 ${
                  item.active ? NAV_ITEM_ACTIVE : NAV_ITEM_INACTIVE
                }`}
              >
                <Icon className="h-[18px] w-[18px] stroke-[1.75]" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}