"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Bell,
  CheckCheck,
  ChevronDown,
  Gift,
  Heart,
  HelpCircle,
  Images,
  Info,
  LogIn,
  LogOut,
  Menu,
  Package,
  Phone,
  Repeat,
  Settings,
  ShoppingBag,
  ShoppingCart,
  Sparkles,
  Tag,
  Ticket,
  User,
  X,
} from "lucide-react";
import { FaWhatsapp } from "react-icons/fa";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { useAuth } from "@/components/providers/AuthProvider";
import { useCart } from "@/components/providers/CartProvider";
import { useScrollPosition } from "@/hooks/useScrollPosition";
import { createClient } from "@/lib/supabase/client";
import { apiFetch } from "@/lib/api";
import { ORDER_STATUS } from "@/lib/constants";
import { formatDate, formatRupiah, orderCode } from "@/lib/format";
import { site, waLink } from "@/lib/site";
import {
  DEFAULT_PREFS,
  NOTIF_RESET_EVENT,
  PREFS_UPDATED_EVENT,
  readUserPrefs,
  type UserPrefs,
} from "@/lib/userPrefs";
import type { OrderStatus, PromoCoupon } from "@/lib/types";

type NotifTab = "semua" | "pesanan" | "promo" | "info";

interface NotifItem {
  id: string;
  type: Exclude<NotifTab, "semua">;
  title: string;
  desc: string;
  time: string;
  href: string;
  sortTime: number;
}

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
    title: `Selamat Datang di ${site.namaWarung}`,
    desc: "Cek menu Produk Favorit & Beli Lagi untuk belanja lebih cepat.",
    time: "Info",
    href: "/favorit",
    sortTime: 0,
  },
];

export function Navbar() {
  const pathname = usePathname();
  const { user, profile, signOut } = useAuth();
  const { count } = useCart();
  const scrolled = useScrollPosition(24);

  const [open, setOpen] = useState(false);
  const [menu, setMenu] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifTab, setNotifTab] = useState<NotifTab>("semua");
  const [hoverMenu, setHoverMenu] = useState<"produk" | "promo" | null>(null);

  const [orderNotifs, setOrderNotifs] = useState<NotifItem[]>([]);
  const [promoNotifs, setPromoNotifs] = useState<NotifItem[]>([]);
  const [readIds, setReadIds] = useState<string[]>([]);
  const [notifReady, setNotifReady] = useState(false);
  const [prefs, setPrefs] = useState<UserPrefs>(DEFAULT_PREFS);

  const menuRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);

  const storageKey = `wmz_read_notifs_${user?.id ?? "guest"}`;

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
  const firstName = displayName.split(" ")[0];
  const initial = (firstName[0] || "U").toUpperCase();
  const avatarUrl =
    (profile as { avatar_url?: string | null } | null)?.avatar_url ?? null;

  useEffect(() => {
    setOpen(false);
    setMenu(false);
    setNotifOpen(false);
    setHoverMenu(null);
  }, [pathname]);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (menu && !menuRef.current?.contains(e.target as Node)) setMenu(false);
      if (notifOpen && !notifRef.current?.contains(e.target as Node))
        setNotifOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [menu, notifOpen]);

  const isActive = (to: string) =>
    to === "/" ? pathname === "/" : pathname.startsWith(to);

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
    setNotifOpen(false);
  };

  return (
    <header
      className={`sticky top-0 z-50 w-full border-b transition-all duration-300 ${
        scrolled
          ? "border-warung-green/10 bg-warung-paper/90 py-2 shadow-soft backdrop-blur-md"
          : "border-transparent bg-warung-paper/70 py-4 backdrop-blur-sm"
      }`}
    >
      <nav
        className="container-page flex items-center justify-between gap-3"
        aria-label="Navigasi utama"
      >
        {/* Logo */}
        <Link
          href="/"
          className="flex items-center gap-2 font-display text-lg font-semibold text-brand"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/e-commerce-warung.png"
            alt={`Logo ${site.namaWarung}`}
            className="h-15 w-auto object-contain"
          />
          <span className="hidden sm:inline">{site.namaWarung}</span>
        </Link>

        {/* Menu Tengah Desktop */}
        <ul className="hidden items-center gap-1 xl:flex">
          <li>
            <Link
              href="/"
              className={`rounded-full px-3.5 py-2 text-sm font-medium transition-colors ${
                isActive("/")
                  ? "bg-warung-green text-warung-paper"
                  : "text-warung-ink/80 hover:bg-warung-green/10 hover:text-brand"
              }`}
            >
              Home
            </Link>
          </li>

          <li
            className="relative"
            onMouseEnter={() => setHoverMenu("produk")}
            onMouseLeave={() => setHoverMenu(null)}
          >
            <Link
              href="/produk"
              className={`inline-flex items-center gap-1 rounded-full px-3.5 py-2 text-sm font-medium transition-colors ${
                isActive("/produk") || isActive("/beli-lagi")
                  ? "bg-warung-green text-warung-paper"
                  : "text-warung-ink/80 hover:bg-warung-green/10 hover:text-brand"
              }`}
            >
              Produk
              <ChevronDown
                className={`size-3.5 transition-transform ${
                  hoverMenu === "produk" ? "rotate-180" : ""
                }`}
              />
            </Link>

            <AnimatePresence>
              {hoverMenu === "produk" && (
                <motion.div
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 6 }}
                  transition={{ duration: 0.15 }}
                  className="absolute left-0 top-full pt-2"
                >
                  <div className="w-72 overflow-hidden rounded-2xl border border-line bg-surface p-2 shadow-soft-lg">
                    <Link
                      href="/produk"
                      className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium hover:bg-black/5 dark:hover:bg-white/10"
                    >
                      <ShoppingBag className="size-4 text-brand" />
                      <div>
                        <p>Semua Produk</p>
                        <p className="text-[11px] font-normal text-warung-gray">
                          Lihat seluruh katalog warung
                        </p>
                      </div>
                    </Link>
                    <Link
                      href="/beli-lagi"
                      className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium hover:bg-black/5 dark:hover:bg-white/10"
                    >
                      <Repeat className="size-4 text-brand" />
                      <div>
                        <p>Beli Lagi</p>
                        <p className="text-[11px] font-normal text-warung-gray">
                          Repeat order barang langganan
                        </p>
                      </div>
                    </Link>

                    <div className="my-1.5 border-t border-line px-2 pt-2">
                      <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-warung-gray">
                        Kategori Cepat
                      </p>
                      <div className="flex flex-wrap gap-1.5 pb-1">
                        {PRODUCT_CATEGORIES.map((cat) => (
                          <Link
                            key={cat}
                            href={`/produk?kategori=${encodeURIComponent(cat)}`}
                            className="rounded-full border border-line px-2.5 py-1 text-xs text-warung-ink/80 transition hover:border-warung-green hover:bg-warung-green/10 hover:text-brand"
                          >
                            {cat}
                          </Link>
                        ))}
                      </div>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </li>

          <li>
            <Link
              href="/bbm-eceran"
              className={`rounded-full px-3.5 py-2 text-sm font-medium transition-colors ${
                isActive("/bbm-eceran")
                  ? "bg-warung-green text-warung-paper"
                  : "text-warung-ink/80 hover:bg-warung-green/10 hover:text-brand"
              }`}
            >
              BBM
            </Link>
          </li>

          <li
            className="relative"
            onMouseEnter={() => setHoverMenu("promo")}
            onMouseLeave={() => setHoverMenu(null)}
          >
            <Link
              href="/promo"
              className={`inline-flex items-center gap-1 rounded-full px-3.5 py-2 text-sm font-medium transition-colors ${
                isActive("/promo") ||
                isActive("/voucher") ||
                isActive("/paket-hemat")
                  ? "bg-warung-green text-warung-paper"
                  : "text-warung-ink/80 hover:bg-warung-green/10 hover:text-brand"
              }`}
            >
              Promo
              <ChevronDown
                className={`size-3.5 transition-transform ${
                  hoverMenu === "promo" ? "rotate-180" : ""
                }`}
              />
            </Link>

            <AnimatePresence>
              {hoverMenu === "promo" && (
                <motion.div
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 6 }}
                  transition={{ duration: 0.15 }}
                  className="absolute left-0 top-full pt-2"
                >
                  <div className="w-60 overflow-hidden rounded-2xl border border-line bg-surface p-2 shadow-soft-lg">
                    <Link
                      href="/promo"
                      className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium hover:bg-black/5 dark:hover:bg-white/10"
                    >
                      <Tag className="size-4 text-brand" />
                      Semua Promo
                    </Link>
                    <Link
                      href="/voucher"
                      className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium hover:bg-black/5 dark:hover:bg-white/10"
                    >
                      <Ticket className="size-4 text-brand" />
                      Voucher & Kupon
                    </Link>
                    <Link
                      href="/paket-hemat"
                      className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium hover:bg-black/5 dark:hover:bg-white/10"
                    >
                      <Gift className="size-4 text-brand" />
                      Paket Hemat
                    </Link>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </li>

          <li>
            <Link
              href="/lokasi"
              className={`rounded-full px-3.5 py-2 text-sm font-medium transition-colors ${
                isActive("/lokasi")
                  ? "bg-warung-green text-warung-paper"
                  : "text-warung-ink/80 hover:bg-warung-green/10 hover:text-brand"
              }`}
            >
              Lokasi
            </Link>
          </li>
        </ul>

        {/* Aksi Kanan */}
        <div className="flex items-center gap-2">
          <ThemeToggle />

          <Link
            href="/favorit"
            aria-label="Produk favorit"
            className="hidden size-10 items-center justify-center rounded-full border border-line text-warung-ink/80 transition hover:border-rose-400/60 hover:bg-rose-500/10 hover:text-rose-500 sm:flex"
          >
            <Heart className="size-4.5" />
          </Link>

          <div className="relative" ref={notifRef}>
            <button
              type="button"
              onClick={() => {
                setNotifOpen((v) => !v);
                setMenu(false);
              }}
              aria-label="Notifikasi"
              aria-expanded={notifOpen}
              className="relative flex size-10 cursor-pointer items-center justify-center rounded-full border border-line text-warung-ink/80 transition hover:border-warung-green/60 hover:bg-warung-green/10 hover:text-brand"
            >
              <Bell className="size-4.5" />
              {unreadCount > 0 && (
                <span className="absolute -right-0.5 -top-0.5 grid min-w-4.5 place-items-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">
                  {unreadCount > 9 ? "9+" : unreadCount}
                </span>
              )}
            </button>

            <AnimatePresence>
              {notifOpen && (
                <motion.div
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 6 }}
                  transition={{ duration: 0.15 }}
                  className="fixed left-3 right-3 top-20 z-50 overflow-hidden rounded-2xl border border-line bg-surface shadow-soft-lg sm:absolute sm:left-auto sm:right-0 sm:top-full sm:mt-2 sm:w-80"
                >
                  <div className="flex items-center justify-between border-b border-line px-4 py-3">
                    <span className="font-display text-sm font-bold">
                      Notifikasi
                    </span>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={markAllRead}
                        className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-medium text-brand hover:underline"
                      >
                        <CheckCheck className="size-3.5" /> Tandai dibaca
                      </button>
                    )}
                  </div>

                  <div className="flex gap-1 border-b border-line px-3 py-2">
                    {NOTIF_TABS.map((tab) => (
                      <button
                        key={tab.key}
                        type="button"
                        onClick={() => setNotifTab(tab.key)}
                        className={`cursor-pointer rounded-full px-2.5 py-1 text-xs font-medium transition ${
                          notifTab === tab.key
                            ? "bg-warung-green text-warung-paper"
                            : "text-warung-gray hover:bg-black/5 dark:hover:bg-white/10"
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  <div className="max-h-72 divide-y divide-line overflow-y-auto">
                    {filteredNotifs.length > 0 ? (
                      filteredNotifs.map((n) => (
                        <Link
                          key={n.id}
                          href={n.href}
                          onClick={() => markOneRead(n.id)}
                          className={`flex gap-3 px-4 py-3 text-left transition hover:bg-black/5 dark:hover:bg-white/10 ${
                            !n.read ? "bg-warung-green/5" : ""
                          }`}
                        >
                          <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-full bg-warung-green/15 text-brand">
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
                                    ? "font-medium text-warung-ink/75"
                                    : "font-bold text-warung-ink"
                                }`}
                              >
                                {n.title}
                              </p>
                              {!n.read && (
                                <span className="mt-1 size-2 shrink-0 rounded-full bg-rose-500" />
                              )}
                            </div>
                            <p className="mt-0.5 text-xs text-warung-gray">
                              {n.desc}
                            </p>
                            <p className="mt-1 text-[10px] text-warung-gray/80">
                              {n.time}
                            </p>
                          </div>
                        </Link>
                      ))
                    ) : (
                      <div className="px-4 py-8 text-center text-xs text-warung-gray">
                        {notifTab === "pesanan" && !user
                          ? "Masuk dulu untuk melihat notifikasi pesanan."
                          : "Belum ada notifikasi di kategori ini."}
                      </div>
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <Link
            href="/cart"
            aria-label="Keranjang belanja"
            className="btn-outline relative px-3 py-2"
          >
            <ShoppingCart className="size-5" />
            {count > 0 && (
              <span className="absolute -right-1.5 -top-1.5 grid min-w-5 place-items-center rounded-full bg-warung-yellow px-1 text-[11px] font-bold text-warung-ink">
                {count > 99 ? "99+" : count}
              </span>
            )}
          </Link>

          <div className="relative hidden xl:block" ref={menuRef}>
            {user ? (
              <>
                <button
                  onClick={() => {
                    setMenu((v) => !v);
                    setNotifOpen(false);
                  }}
                  className="btn-ghost flex items-center gap-2.5 pl-2! pr-3! py-1.5!"
                  aria-expanded={menu}
                >
                  <span className="grid size-8 shrink-0 place-items-center overflow-hidden rounded-full border border-warung-green/30 bg-warung-green/15 text-xs font-bold text-brand">
                    {avatarUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={avatarUrl}
                        alt={displayName || "Foto Profil"}
                        referrerPolicy="no-referrer"
                        className="size-full object-cover"
                      />
                    ) : (
                      initial
                    )}
                  </span>
                  <span className="max-w-24 truncate">Hi, {firstName}</span>
                  <ChevronDown className="size-4" />
                </button>
                {menu && (
                  <div className="absolute right-0 mt-2 w-56 overflow-hidden rounded-xl border border-line bg-surface shadow-soft-lg">
                    <div className="py-1">
                      <Link
                        href="/profile"
                        className="flex items-center gap-2.5 px-4 py-2.5 text-sm hover:bg-black/5 dark:hover:bg-white/10"
                      >
                        <User className="size-4 text-warung-gray" /> Profil Saya
                      </Link>
                      <Link
                        href="/orders"
                        className="flex items-center gap-2.5 px-4 py-2.5 text-sm hover:bg-black/5 dark:hover:bg-white/10"
                      >
                        <Package className="size-4 text-warung-gray" /> Pesanan Saya
                      </Link>
                      <Link
                        href="/favorit"
                        className="flex items-center gap-2.5 px-4 py-2.5 text-sm hover:bg-black/5 dark:hover:bg-white/10"
                      >
                        <Heart className="size-4 text-warung-gray" /> Favorit Saya
                      </Link>
                      <Link
                        href="/pengaturan"
                        className="flex items-center gap-2.5 px-4 py-2.5 text-sm hover:bg-black/5 dark:hover:bg-white/10"
                      >
                        <Settings className="size-4 text-warung-gray" /> Pengaturan
                      </Link>
                    </div>

                    <div className="border-t border-line py-1">
                      {INFO_LINKS.map((item) => {
                        const Icon = item.icon;
                        return (
                          <Link
                            key={item.to}
                            href={item.to}
                            className="flex items-center gap-2.5 px-4 py-2.5 text-sm hover:bg-black/5 dark:hover:bg-white/10"
                          >
                            <Icon className="size-4 text-warung-gray" />{" "}
                            {item.label}
                          </Link>
                        );
                      })}
                    </div>

                    <button
                      onClick={signOut}
                      className="flex w-full items-center gap-2.5 border-t border-line px-4 py-2.5 text-left text-sm hover:bg-black/5 dark:hover:bg-white/10"
                    >
                      <LogOut className="size-4 text-warung-gray" /> Keluar
                    </button>
                  </div>
                )}
              </>
            ) : (
              <Link href="/login" className="btn-primary py-2!">
                <LogIn className="size-4" /> Masuk
              </Link>
            )}
          </div>

          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-label={open ? "Tutup menu" : "Buka menu"}
            aria-expanded={open}
            className="flex size-10 items-center justify-center rounded-full text-brand xl:hidden"
          >
            {open ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
      </nav>

      {/* Menu Mobile */}
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.25, ease: "easeInOut" }}
            className="overflow-hidden xl:hidden"
          >
            <ul className="container-page flex flex-col gap-1 pb-4 pt-2">
              <li>
                <Link
                  href="/"
                  className={`block rounded-xl px-4 py-3 text-base font-medium ${
                    isActive("/")
                      ? "bg-warung-green text-warung-paper"
                      : "text-warung-ink/80 hover:bg-warung-green/10"
                  }`}
                >
                  Home
                </Link>
              </li>
              <li>
                <Link
                  href="/produk"
                  className={`block rounded-xl px-4 py-3 text-base font-medium ${
                    isActive("/produk")
                      ? "bg-warung-green text-warung-paper"
                      : "text-warung-ink/80 hover:bg-warung-green/10"
                  }`}
                >
                  Produk
                </Link>
              </li>
              <li>
                <Link
                  href="/beli-lagi"
                  className={`flex items-center gap-2.5 rounded-xl px-4 py-2.5 text-sm font-medium ${
                    isActive("/beli-lagi")
                      ? "bg-warung-green text-warung-paper"
                      : "text-warung-ink/80 hover:bg-warung-green/10"
                  }`}
                >
                  <Repeat className="size-4" /> Beli Lagi
                </Link>
              </li>
              <li>
                <Link
                  href="/bbm-eceran"
                  className={`block rounded-xl px-4 py-3 text-base font-medium ${
                    isActive("/bbm-eceran")
                      ? "bg-warung-green text-warung-paper"
                      : "text-warung-ink/80 hover:bg-warung-green/10"
                  }`}
                >
                  BBM
                </Link>
              </li>
              <li>
                <Link
                  href="/promo"
                  className={`block rounded-xl px-4 py-3 text-base font-medium ${
                    isActive("/promo")
                      ? "bg-warung-green text-warung-paper"
                      : "text-warung-ink/80 hover:bg-warung-green/10"
                  }`}
                >
                  Promo
                </Link>
              </li>
              <li>
                <Link
                  href="/voucher"
                  className={`flex items-center gap-2.5 rounded-xl px-4 py-2.5 text-sm font-medium ${
                    isActive("/voucher")
                      ? "bg-warung-green text-warung-paper"
                      : "text-warung-ink/80 hover:bg-warung-green/10"
                  }`}
                >
                  <Ticket className="size-4" /> Voucher & Kupon
                </Link>
              </li>
              <li>
                <Link
                  href="/paket-hemat"
                  className={`flex items-center gap-2.5 rounded-xl px-4 py-2.5 text-sm font-medium ${
                    isActive("/paket-hemat")
                      ? "bg-warung-green text-warung-paper"
                      : "text-warung-ink/80 hover:bg-warung-green/10"
                  }`}
                >
                  <Gift className="size-4" /> Paket Hemat
                </Link>
              </li>
              <li>
                <Link
                  href="/lokasi"
                  className={`block rounded-xl px-4 py-3 text-base font-medium ${
                    isActive("/lokasi")
                      ? "bg-warung-green text-warung-paper"
                      : "text-warung-ink/80 hover:bg-warung-green/10"
                  }`}
                >
                  Lokasi
                </Link>
              </li>

              <li className="mt-1 border-t border-line pt-2">
                <Link
                  href="/favorit"
                  className={`flex items-center gap-2.5 rounded-xl px-4 py-2.5 text-base font-medium ${
                    isActive("/favorit")
                      ? "bg-warung-green text-warung-paper"
                      : "text-warung-ink/80 hover:bg-warung-green/10"
                  }`}
                >
                  <Heart className="size-4" /> Favorit Saya
                </Link>
                {INFO_LINKS.map((item) => {
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.to}
                      href={item.to}
                      className={`flex items-center gap-2.5 rounded-xl px-4 py-2.5 text-base font-medium ${
                        isActive(item.to)
                          ? "bg-warung-green text-warung-paper"
                          : "text-warung-ink/80 hover:bg-warung-green/10"
                      }`}
                    >
                      <Icon className="size-4" /> {item.label}
                    </Link>
                  );
                })}
              </li>

              <li className="mt-1 border-t border-line pt-2">
                {user ? (
                  <div className="flex flex-col gap-1">
                    <Link
                      href="/profile"
                      className="flex items-center gap-3 rounded-xl px-4 py-3 text-base font-medium hover:bg-warung-green/10"
                    >
                      <span className="grid size-7 shrink-0 place-items-center overflow-hidden rounded-full border border-warung-green/30 bg-warung-green/15 text-xs font-bold text-brand">
                        {avatarUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={avatarUrl}
                            alt={displayName || "Foto Profil"}
                            referrerPolicy="no-referrer"
                            className="size-full object-cover"
                          />
                        ) : (
                          initial
                        )}
                      </span>
                      Profil Saya
                    </Link>
                    <Link
                      href="/orders"
                      className="flex items-center gap-2.5 rounded-xl px-4 py-3 text-base font-medium hover:bg-warung-green/10"
                    >
                      <Package className="size-4" /> Pesanan Saya
                    </Link>
                    <Link
                      href="/pengaturan"
                      className={`flex items-center gap-2.5 rounded-xl px-4 py-3 text-base font-medium ${
                        isActive("/pengaturan")
                          ? "bg-warung-green text-warung-paper"
                          : "text-warung-ink/80 hover:bg-warung-green/10"
                      }`}
                    >
                      <Settings className="size-4" /> Pengaturan
                    </Link>
                    <button
                      onClick={signOut}
                      className="flex items-center gap-2.5 rounded-xl px-4 py-3 text-left text-base font-medium hover:bg-warung-green/10"
                    >
                      <LogOut className="size-4" /> Keluar ({firstName})
                    </button>
                  </div>
                ) : (
                  <Link href="/login" className="btn-primary w-full py-3!">
                    <LogIn className="size-4" /> Masuk / Daftar
                  </Link>
                )}
              </li>
              <li>
                <a
                  href={waLink()}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-outline mt-1 w-full py-3!"
                >
                  <FaWhatsapp /> Chat WhatsApp
                </a>
              </li>
            </ul>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}