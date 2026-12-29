"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from "react";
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
  UserPlus,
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
import "./kostflow-nav.css";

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
const LOGO_SRC = "/reefite-icon.png";

const PROMO_CACHE_KEY = "reefite_promos_cache_v1";
const PROMO_CACHE_TTL_MS = 5 * 60 * 1000;
let memoryPromoCache: { items: NotifItem[]; ts: number } | null = null;

function readPromoCache(): NotifItem[] | null {
  if (memoryPromoCache && Date.now() - memoryPromoCache.ts < PROMO_CACHE_TTL_MS) {
    return memoryPromoCache.items;
  }
  try {
    const raw = sessionStorage.getItem(PROMO_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { items: NotifItem[]; ts: number };
    if (Date.now() - parsed.ts > PROMO_CACHE_TTL_MS || !Array.isArray(parsed.items)) {
      return null;
    }
    memoryPromoCache = parsed;
    return parsed.items;
  } catch {
    return null;
  }
}

function writePromoCache(items: NotifItem[]) {
  const payload = { items, ts: Date.now() };
  memoryPromoCache = payload;
  try {
    sessionStorage.setItem(PROMO_CACHE_KEY, JSON.stringify(payload));
  } catch {
    // Abaikan jika sessionStorage penuh atau diblokir
  }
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
  { to: "/tentang", label: "Tentang Reefite", icon: Info },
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
    id: "info-welcome-reefite",
    type: "info",
    title: `Selamat Datang di ${BRAND_NAME}`,
    desc: "Cek menu Produk Favorit & Beli Lagi untuk belanja lebih cepat.",
    time: "Info",
    href: "/favorit",
    sortTime: 0,
  },
];

const DD_MOTION = {
  initial: { opacity: 0, y: -6, scale: 0.97 },
  animate: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: { duration: 0.18, ease: [0.16, 1, 0.3, 1] as const },
  },
  exit: {
    opacity: 0,
    y: -6,
    scale: 0.97,
    transition: { duration: 0.14, ease: [0.4, 0, 1, 1] as const },
  },
};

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
  const [avatarFailed, setAvatarFailed] = useState(false);

  const [orderNotifs, setOrderNotifs] = useState<NotifItem[]>([]);
  const [promoNotifs, setPromoNotifs] = useState<NotifItem[]>([]);
  const [readIds, setReadIds] = useState<string[]>([]);
  const [notifReady, setNotifReady] = useState(false);
  const [prefs, setPrefs] = useState<UserPrefs>(DEFAULT_PREFS);
  const [pillStyle, setPillStyle] = useState<CSSProperties>({ opacity: 0 });
  const [dockPillStyle, setDockPillStyle] = useState<CSSProperties>({ opacity: 0 });

  const desktopBarRef = useRef<HTMLDivElement>(null);
  const mobileShellRef = useRef<HTMLDivElement>(null);
  const dockBarRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLElement>(null);
  const dockMenuRef = useRef<HTMLElement>(null);

  const currentPillIndexRef = useRef<number>(-1);
  const currentDockIndexRef = useRef<number>(-1);

  const storageKey = `wmz_read_notifs_${user?.id ?? "guest"}`;
  const isDark = mounted && theme === "dark";
  const adminSlug = process.env.NEXT_PUBLIC_ADMIN_SECRET_PATH;
  const isAdmin = profile?.role === "admin" && Boolean(adminSlug);

  useEffect(() => {
    setMounted(true);
  }, []);

  const isActive = useCallback(
    (to: string) => (to === "/" ? pathname === "/" : pathname.startsWith(to)),
    [pathname]
  );

  const isProdukActive = isActive("/produk") || isActive("/beli-lagi");
  const isPromoActive =
    isActive("/promo") || isActive("/voucher") || isActive("/paket-hemat");

  const dockItems = useMemo(
    () => [
      { href: "/", label: "Home", icon: Home, active: isActive("/") },
      { href: "/produk", label: "Produk", icon: Package, active: isProdukActive },
      { href: "/bbm-eceran", label: "BBM", icon: Fuel, active: isActive("/bbm-eceran") },
      { href: "/promo", label: "Promo", icon: Tag, active: isPromoActive },
      { href: "/lokasi", label: "Lokasi", icon: MapPin, active: isActive("/lokasi") },
    ],
    [isActive, isProdukActive, isPromoActive]
  );

  const activeIndex = useMemo(() => {
    if (isActive("/")) return 0;
    if (isProdukActive) return 1;
    if (isActive("/bbm-eceran")) return 2;
    if (isPromoActive) return 3;
    if (isActive("/lokasi")) return 4;
    if (isActive("/favorit")) return 5;
    return -1;
  }, [isActive, isProdukActive, isPromoActive]);

  const activeDockIndex = useMemo(
    () => dockItems.findIndex((item) => item.active),
    [dockItems]
  );

  const restingIndex = useMemo(() => {
    if (activeDropdown === "produk") return 1;
    if (activeDropdown === "promo") return 3;
    return activeIndex;
  }, [activeDropdown, activeIndex]);

  const placePill = useCallback((idx: number) => {
    currentPillIndexRef.current = idx;
    const menu = menuRef.current;
    if (!menu || idx < 0) {
      setPillStyle((prev) => (prev.opacity === 0 ? prev : { ...prev, opacity: 0 }));
      return;
    }
    const el = menu.querySelector<HTMLElement>(`[data-i="${idx}"]`);
    if (!el || el.offsetWidth === 0) {
      setPillStyle((prev) => (prev.opacity === 0 ? prev : { ...prev, opacity: 0 }));
      return;
    }
    setPillStyle({
      opacity: 1,
      width: `${el.offsetWidth}px`,
      transform: `translateX(${el.offsetLeft}px)`,
    });
  }, []);

  const placeDockPill = useCallback((idx: number) => {
    currentDockIndexRef.current = idx;
    const menu = dockMenuRef.current;
    if (!menu || idx < 0) {
      setDockPillStyle((prev) => (prev.opacity === 0 ? prev : { ...prev, opacity: 0 }));
      return;
    }
    const el = menu.querySelector<HTMLElement>(`[data-d="${idx}"]`);
    if (!el || el.offsetWidth === 0) {
      setDockPillStyle((prev) => (prev.opacity === 0 ? prev : { ...prev, opacity: 0 }));
      return;
    }
    setDockPillStyle({
      opacity: 1,
      width: `${el.offsetWidth}px`,
      transform: `translateX(${el.offsetLeft}px)`,
    });
  }, []);

  useEffect(() => {
    placePill(restingIndex);
  }, [restingIndex, placePill]);

  useEffect(() => {
    placeDockPill(activeDockIndex);
  }, [activeDockIndex, placeDockPill]);

  useEffect(() => {
    if (!mounted) return;
    let rafId = 0;
    const schedulePlace = () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(() => {
        placePill(currentPillIndexRef.current);
        placeDockPill(currentDockIndexRef.current);
      });
    };

    schedulePlace();

    const observers: ResizeObserver[] = [];
    if (typeof ResizeObserver !== "undefined") {
      if (desktopBarRef.current) {
        const ro = new ResizeObserver(schedulePlace);
        ro.observe(desktopBarRef.current, { box: "border-box" });
        observers.push(ro);
      }
      if (dockBarRef.current) {
        const ro = new ResizeObserver(schedulePlace);
        ro.observe(dockBarRef.current, { box: "border-box" });
        observers.push(ro);
      }
    }

    if (typeof document !== "undefined" && "fonts" in document) {
      document.fonts.ready.then(schedulePlace).catch(() => undefined);
    }

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      observers.forEach((ro) => ro.disconnect());
    };
  }, [mounted, placePill, placeDockPill]);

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

  const loadOrderNotifs = useCallback(async () => {
    if (!user || !prefs.notifOrders) {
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
      // Abaikan jika gagal mengambil orders
    }
  }, [user, prefs.notifOrders]);

  // Tunda fetch orders & koneksi WebSocket Realtime supaya tidak menghambat render awal
  useEffect(() => {
    if (!user || !prefs.notifOrders) {
      setOrderNotifs([]);
      return;
    }

    let cancelled = false;
    let channel: ReturnType<ReturnType<typeof createClient>["channel"]> | null = null;
    const supabase = createClient();

    const fetchTimer = window.setTimeout(() => {
      if (!cancelled) void loadOrderNotifs();
    }, 900);

    const rtTimer = window.setTimeout(() => {
      if (cancelled) return;
      channel = supabase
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
            if (!cancelled) void loadOrderNotifs();
          }
        )
        .subscribe();
    }, 1800);

    return () => {
      cancelled = true;
      window.clearTimeout(fetchTimer);
      window.clearTimeout(rtTimer);
      if (channel) {
        supabase.removeChannel(channel);
      }
    };
  }, [user, prefs.notifOrders, loadOrderNotifs]);

  // Cache /api/promos selama 5 menit agar pindah halaman tidak menembak backend terus-menerus
  useEffect(() => {
    if (!prefs.notifPromos) {
      setPromoNotifs([]);
      return;
    }

    const cached = readPromoCache();
    if (cached) {
      setPromoNotifs(cached);
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(() => {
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
          writePromoCache(mapped);
          setPromoNotifs(mapped);
        })
        .catch(() => {
          if (!cancelled) setPromoNotifs([]);
        });
    }, 1200);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [prefs.notifPromos]);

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
  const firstName = displayName.trim().split(" ")[0] || "Akun";
  const initials =
    displayName
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? "")
      .join("") || "U";
  const avatarUrl =
    (profile as { avatar_url?: string | null } | null)?.avatar_url ?? null;

  useEffect(() => {
    setAvatarFailed(false);
  }, [avatarUrl]);

  useEffect(() => {
    setActiveDropdown(null);
    setMobileOpen(false);
    setMobileNotifOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!mobileOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [mobileOpen]);

  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (activeDropdown && !desktopBarRef.current?.contains(target)) {
        setActiveDropdown(null);
      }
      if (mobileOpen && !mobileShellRef.current?.contains(target)) {
        setMobileOpen(false);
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
  }, [activeDropdown, mobileOpen]);

  const toggleDropdown = (key: Exclude<ActiveDropdown, null>) => {
    setActiveDropdown((prev) => (prev === key ? null : key));
  };

  const handleBarPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty("--kf-x", `${e.clientX - rect.left}px`);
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

  const renderNotifContent = () => (
    <>
      <div className="kf-notif-head">
        <p className="kf-notif-title">Notifikasi</p>
        {unreadCount > 0 && (
          <button type="button" onClick={markAllRead} className="kf-notif-mark">
            <CheckCheck style={{ width: 13, height: 13 }} />
            <span>Tandai dibaca</span>
          </button>
        )}
      </div>

      <div className="kf-dd-sep" />

      <div className="kf-notif-tabs">
        {NOTIF_TABS.map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setNotifTab(tab.key)}
            className={`kf-notif-tab ${notifTab === tab.key ? "is-active" : ""}`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="kf-notif-list">
        {filteredNotifs.length > 0 ? (
          filteredNotifs.map((n) => (
            <Link
              key={n.id}
              href={n.href}
              onClick={() => markOneRead(n.id)}
              className={`kf-notif-item ${!n.read ? "is-unread" : ""}`}
            >
              <span className="kf-notif-icon">
                {n.type === "pesanan" ? (
                  <Package style={{ width: 15, height: 15 }} />
                ) : n.type === "promo" ? (
                  <Sparkles style={{ width: 15, height: 15 }} />
                ) : (
                  <Info style={{ width: 15, height: 15 }} />
                )}
              </span>
              <div className="kf-dd-meta">
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "0.4rem",
                  }}
                >
                  <p
                    className="kf-dd-name"
                    style={{
                      fontSize: "0.78rem",
                      fontWeight: n.read ? 500 : 700,
                      opacity: n.read ? 0.78 : 1,
                    }}
                  >
                    {n.title}
                  </p>
                  {!n.read && (
                    <span
                      style={{
                        width: 7,
                        height: 7,
                        borderRadius: "9999px",
                        background: "#f43f5e",
                        flexShrink: 0,
                      }}
                    />
                  )}
                </div>
                <p className="kf-dd-email" style={{ whiteSpace: "normal" }}>
                  {n.desc}
                </p>
                <p className="kf-dd-email" style={{ fontSize: "0.65rem", opacity: 0.5 }}>
                  {n.time}
                </p>
              </div>
            </Link>
          ))
        ) : (
          <p className="kf-notif-empty">
            {notifTab === "pesanan" && !user
              ? "Masuk dulu untuk melihat notifikasi pesanan."
              : "Belum ada notifikasi di kategori ini."}
          </p>
        )}
      </div>
    </>
  );

  return (
    <>
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            aria-hidden="true"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={() => setMobileOpen(false)}
            className="kf-mobile-backdrop lg:hidden"
          />
        )}
      </AnimatePresence>

      <header className="kf-nav">
        <div
          ref={desktopBarRef}
          className={`kf-bar kf-bar-desktop ${scrolled ? "is-scrolled" : ""}`}
          onPointerMove={handleBarPointerMove}
        >
          <span className="kf-sheen" aria-hidden="true" />

          <Link href="/" className="kf-brand" aria-label={`Beranda ${BRAND_NAME}`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={LOGO_SRC}
              alt={`Logo ${BRAND_NAME}`}
              width={42}
              height={42}
              loading="eager"
              decoding="async"
              className="kf-brand-logo kf-brand-logo-desktop"
            />
            <span>{BRAND_NAME}</span>
          </Link>

          <nav
            ref={menuRef}
            className="kf-menu"
            aria-label="Menu utama"
            onMouseLeave={() => placePill(restingIndex)}
            onBlur={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                placePill(restingIndex);
              }
            }}
          >
            <span className="kf-indicator" aria-hidden="true" style={pillStyle} />

            <Link
              href="/"
              data-i="0"
              className={`kf-item ${isActive("/") ? "is-active" : ""}`}
              onMouseEnter={() => placePill(0)}
              onFocus={() => placePill(0)}
              aria-current={isActive("/") ? "page" : undefined}
            >
              <Home strokeWidth={1.8} />
              <span>Home</span>
            </Link>

            <div
              data-i="1"
              className="kf-menu-slot"
              onMouseEnter={() => placePill(1)}
            >
              <button
                type="button"
                onClick={() => toggleDropdown("produk")}
                onFocus={() => placePill(1)}
                aria-expanded={activeDropdown === "produk"}
                aria-haspopup="menu"
                aria-label="Menu Produk"
                className={`kf-item ${
                  isProdukActive ? "is-active" : ""
                } ${activeDropdown === "produk" ? "is-open" : ""}`}
              >
                <Package strokeWidth={1.8} />
                <span className="kf-profile-label">
                  <span>Produk</span>
                  <span
                    className={`kf-chevron ${
                      activeDropdown === "produk" ? "is-rot" : ""
                    }`}
                  >
                    <ChevronDown strokeWidth={2.2} />
                  </span>
                </span>
              </button>

              <AnimatePresence>
                {activeDropdown === "produk" && (
                  <motion.div
                    role="menu"
                    {...DD_MOTION}
                    className="kf-dropdown kf-dropdown-left"
                    style={{ width: "17.5rem" }}
                  >
                    <p className="kf-dd-label">Katalog</p>
                    <Link
                      href="/produk"
                      role="menuitem"
                      onClick={() => setActiveDropdown(null)}
                      className={`kf-dd-link ${isActive("/produk") ? "is-active" : ""}`}
                    >
                      <ShoppingBag strokeWidth={1.8} />
                      <span>
                        Semua Produk
                        <span className="kf-dd-sub">Lihat seluruh katalog Reefite</span>
                      </span>
                    </Link>
                    <Link
                      href="/beli-lagi"
                      role="menuitem"
                      onClick={() => setActiveDropdown(null)}
                      className={`kf-dd-link ${isActive("/beli-lagi") ? "is-active" : ""}`}
                    >
                      <Repeat strokeWidth={1.8} />
                      <span>
                        Beli Lagi
                        <span className="kf-dd-sub">Repeat order barang langganan</span>
                      </span>
                    </Link>

                    <div className="kf-dd-sep" />

                    <p className="kf-dd-label">Kategori Cepat</p>
                    <div className="kf-chip-list">
                      {PRODUCT_CATEGORIES.map((cat) => (
                        <Link
                          key={cat}
                          role="menuitem"
                          href={`/produk?kategori=${encodeURIComponent(cat)}`}
                          onClick={() => setActiveDropdown(null)}
                          className="kf-chip"
                        >
                          {cat}
                        </Link>
                      ))}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <Link
              href="/bbm-eceran"
              data-i="2"
              className={`kf-item ${isActive("/bbm-eceran") ? "is-active" : ""}`}
              onMouseEnter={() => placePill(2)}
              onFocus={() => placePill(2)}
              aria-current={isActive("/bbm-eceran") ? "page" : undefined}
            >
              <Fuel strokeWidth={1.8} />
              <span>BBM</span>
            </Link>

            <div
              data-i="3"
              className="kf-menu-slot"
              onMouseEnter={() => placePill(3)}
            >
              <button
                type="button"
                onClick={() => toggleDropdown("promo")}
                onFocus={() => placePill(3)}
                aria-expanded={activeDropdown === "promo"}
                aria-haspopup="menu"
                aria-label="Menu Promo"
                className={`kf-item ${
                  isPromoActive ? "is-active" : ""
                } ${activeDropdown === "promo" ? "is-open" : ""}`}
              >
                <Tag strokeWidth={1.8} />
                <span className="kf-profile-label">
                  <span>Promo</span>
                  <span
                    className={`kf-chevron ${
                      activeDropdown === "promo" ? "is-rot" : ""
                    }`}
                  >
                    <ChevronDown strokeWidth={2.2} />
                  </span>
                </span>
              </button>

              <AnimatePresence>
                {activeDropdown === "promo" && (
                  <motion.div
                    role="menu"
                    {...DD_MOTION}
                    className="kf-dropdown kf-dropdown-left"
                    style={{ width: "14.5rem" }}
                  >
                    <p className="kf-dd-label">Penawaran</p>
                    <Link
                      href="/promo"
                      role="menuitem"
                      onClick={() => setActiveDropdown(null)}
                      className={`kf-dd-link ${isActive("/promo") ? "is-active" : ""}`}
                    >
                      <Tag strokeWidth={1.8} />
                      <span>Semua Promo</span>
                    </Link>
                    <Link
                      href="/voucher"
                      role="menuitem"
                      onClick={() => setActiveDropdown(null)}
                      className={`kf-dd-link ${isActive("/voucher") ? "is-active" : ""}`}
                    >
                      <Ticket strokeWidth={1.8} />
                      <span>Voucher & Kupon</span>
                    </Link>
                    <Link
                      href="/paket-hemat"
                      role="menuitem"
                      onClick={() => setActiveDropdown(null)}
                      className={`kf-dd-link ${isActive("/paket-hemat") ? "is-active" : ""}`}
                    >
                      <Gift strokeWidth={1.8} />
                      <span>Paket Hemat</span>
                    </Link>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <Link
              href="/lokasi"
              data-i="4"
              className={`kf-item ${isActive("/lokasi") ? "is-active" : ""}`}
              onMouseEnter={() => placePill(4)}
              onFocus={() => placePill(4)}
              aria-current={isActive("/lokasi") ? "page" : undefined}
            >
              <MapPin strokeWidth={1.8} />
              <span>Lokasi</span>
            </Link>

            <Link
              href="/favorit"
              data-i="5"
              className={`kf-item kf-xl-only ${
                isActive("/favorit") ? "is-active" : ""
              }`}
              onMouseEnter={() => placePill(5)}
              onFocus={() => placePill(5)}
              aria-current={isActive("/favorit") ? "page" : undefined}
            >
              <Heart strokeWidth={1.8} />
              <span>Favorit</span>
            </Link>
          </nav>

          <span className="kf-divider" aria-hidden="true" />

          <button
            type="button"
            className="kf-item kf-theme"
            onClick={(e) => toggleTheme(e)}
            aria-label={
              mounted
                ? isDark
                  ? "Aktifkan mode terang"
                  : "Aktifkan mode gelap"
                : "Ganti tema"
            }
            aria-pressed={mounted ? isDark : undefined}
          >
            {mounted ? (
              <span className="kf-swap">
                {isDark ? (
                  <>
                    <Sun strokeWidth={1.8} />
                    <span>Terang</span>
                  </>
                ) : (
                  <>
                    <Moon strokeWidth={1.8} />
                    <span>Gelap</span>
                  </>
                )}
              </span>
            ) : (
              <span className="kf-swap" style={{ opacity: 0 }} aria-hidden="true">
                <Moon strokeWidth={1.8} />
                <span>Gelap</span>
              </span>
            )}
          </button>

          <div className="kf-util-slot kf-xl-only" style={{ position: "relative" }}>
            <button
              type="button"
              onClick={() => toggleDropdown("notif")}
              aria-label="Notifikasi"
              aria-expanded={activeDropdown === "notif"}
              aria-haspopup="menu"
              className={`kf-item ${activeDropdown === "notif" ? "is-open" : ""}`}
            >
              <span className="kf-icon-wrap">
                <Bell strokeWidth={1.8} />
                {unreadCount > 0 && (
                  <span className="kf-badge kf-badge-notif">
                    {unreadCount > 9 ? "9+" : unreadCount}
                  </span>
                )}
              </span>
              <span>Notif</span>
            </button>

            <AnimatePresence>
              {activeDropdown === "notif" && (
                <motion.div
                  role="menu"
                  {...DD_MOTION}
                  className="kf-dropdown kf-dropdown-right"
                  style={{ width: "20rem" }}
                >
                  {renderNotifContent()}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <div className="kf-util-slot">
            <Link
              href="/cart"
              aria-label="Keranjang belanja"
              className={`kf-item ${isActive("/cart") ? "is-active" : ""}`}
              aria-current={isActive("/cart") ? "page" : undefined}
            >
              <span data-cart-target="true" className="kf-icon-wrap">
                <ShoppingCart strokeWidth={1.8} />
                {count > 0 && (
                  <span data-cart-badge="true" className="kf-badge kf-badge-cart">
                    {count > 99 ? "99+" : count}
                  </span>
                )}
              </span>
              <span>Keranjang</span>
            </Link>
          </div>

          {user ? (
            <div className="kf-profile-wrap">
              <button
                type="button"
                className={`kf-item kf-profile-btn ${
                  activeDropdown === "profile" ? "is-open" : ""
                }`}
                onClick={() => toggleDropdown("profile")}
                aria-expanded={activeDropdown === "profile"}
                aria-haspopup="menu"
                aria-label="Menu profil"
              >
                <span className="kf-profile-top">
                  {avatarUrl && !avatarFailed ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={avatarUrl}
                      alt={displayName || "Foto Profil"}
                      referrerPolicy="no-referrer"
                      className="kf-avatar-img"
                      onError={() => setAvatarFailed(true)}
                    />
                  ) : (
                    <span className="kf-avatar-fallback" aria-hidden="true">
                      {initials}
                    </span>
                  )}
                </span>
                <span className="kf-profile-label">
                  <span className="kf-profile-name">{firstName}</span>
                  <span
                    className={`kf-chevron ${
                      activeDropdown === "profile" ? "is-rot" : ""
                    }`}
                  >
                    <ChevronDown strokeWidth={2.2} />
                  </span>
                </span>
              </button>

              <AnimatePresence>
                {activeDropdown === "profile" && (
                  <motion.div
                    role="menu"
                    {...DD_MOTION}
                    className="kf-dropdown kf-dropdown-right"
                    style={{ width: "15.5rem" }}
                  >
                    <div className="kf-dd-head">
                      {avatarUrl && !avatarFailed ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={avatarUrl}
                          alt={displayName || "Foto Profil"}
                          referrerPolicy="no-referrer"
                          className="kf-dd-avatar"
                          onError={() => setAvatarFailed(true)}
                        />
                      ) : (
                        <span
                          className="kf-dd-avatar kf-dd-avatar-fb"
                          aria-hidden="true"
                        >
                          {initials}
                        </span>
                      )}
                      <div className="kf-dd-meta">
                        <p className="kf-dd-name">{displayName}</p>
                        <p className="kf-dd-email">{user.email}</p>
                      </div>
                    </div>

                    <div className="kf-dd-sep" />

                    <p className="kf-dd-label">Akun</p>
                    {isAdmin && (
                      <Link
                        href={`/${adminSlug}/dashboard`}
                        role="menuitem"
                        onClick={() => setActiveDropdown(null)}
                        className="kf-dd-link is-active"
                      >
                        <LayoutDashboard strokeWidth={1.8} />
                        <span>Dashboard Admin</span>
                      </Link>
                    )}
                    <Link
                      href="/profile"
                      role="menuitem"
                      onClick={() => setActiveDropdown(null)}
                      className={`kf-dd-link ${isActive("/profile") ? "is-active" : ""}`}
                    >
                      <User strokeWidth={1.8} />
                      <span>Profil Saya</span>
                    </Link>
                    <Link
                      href="/pengaturan"
                      role="menuitem"
                      onClick={() => setActiveDropdown(null)}
                      className={`kf-dd-link ${isActive("/pengaturan") ? "is-active" : ""}`}
                    >
                      <Settings strokeWidth={1.8} />
                      <span>Pengaturan</span>
                    </Link>

                    <div className="kf-dd-sep" />

                    <p className="kf-dd-label">Belanja & Pesanan</p>
                    <Link
                      href="/orders"
                      role="menuitem"
                      onClick={() => setActiveDropdown(null)}
                      className={`kf-dd-link ${isActive("/orders") ? "is-active" : ""}`}
                    >
                      <Package strokeWidth={1.8} />
                      <span>Pesanan Saya</span>
                    </Link>
                    <Link
                      href="/favorit"
                      role="menuitem"
                      onClick={() => setActiveDropdown(null)}
                      className={`kf-dd-link ${isActive("/favorit") ? "is-active" : ""}`}
                    >
                      <Heart strokeWidth={1.8} />
                      <span>Favorit Saya</span>
                    </Link>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => setActiveDropdown("notif")}
                      className="kf-dd-link"
                      style={{ justifyContent: "space-between" }}
                    >
                      <span
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "0.6rem",
                        }}
                      >
                        <Bell strokeWidth={1.8} />
                        <span>Notifikasi</span>
                      </span>
                      {unreadCount > 0 && (
                        <span
                          className="kf-badge kf-badge-notif"
                          style={{ position: "static" }}
                        >
                          {unreadCount > 9 ? "9+" : unreadCount}
                        </span>
                      )}
                    </button>

                    <div className="kf-dd-sep" />

                    <p className="kf-dd-label">Panduan & Bantuan</p>
                    {INFO_LINKS.map((item) => {
                      const Icon = item.icon;
                      return (
                        <Link
                          key={item.to}
                          href={item.to}
                          role="menuitem"
                          onClick={() => setActiveDropdown(null)}
                          className={`kf-dd-link ${isActive(item.to) ? "is-active" : ""}`}
                        >
                          <Icon strokeWidth={1.8} />
                          <span>{item.label}</span>
                        </Link>
                      );
                    })}

                    <div className="kf-dd-sep" />

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setActiveDropdown(null);
                        signOut();
                      }}
                      className="kf-dd-link kf-dd-logout"
                    >
                      <LogOut strokeWidth={1.8} />
                      <span>Keluar</span>
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          ) : (
            <>
              <Link href="/login" className="kf-item">
                <LogIn strokeWidth={1.8} />
                <span>Masuk</span>
              </Link>
              <Link href="/login?mode=register" className="kf-item kf-register">
                <UserPlus strokeWidth={1.8} />
                <span>Daftar</span>
              </Link>
            </>
          )}
        </div>

        <div ref={mobileShellRef} className="kf-mobile-shell">
          <div
            className={`kf-bar kf-bar-mobile ${scrolled ? "is-scrolled" : ""}`}
            onPointerMove={handleBarPointerMove}
            onPointerDown={handleBarPointerMove}
          >
            <span className="kf-sheen" aria-hidden="true" />

            <Link href="/" className="kf-brand" aria-label={`Beranda ${BRAND_NAME}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={LOGO_SRC}
                alt={`Logo ${BRAND_NAME}`}
                width={36}
                height={36}
                loading="eager"
                decoding="async"
                className="kf-brand-logo kf-brand-logo-mobile"
              />
              <span>{BRAND_NAME}</span>
            </Link>

            <div className="kf-mobile-actions">
              <button
                type="button"
                className="kf-icon-btn"
                onClick={(e) => toggleTheme(e)}
                aria-label={
                  mounted
                    ? isDark
                      ? "Aktifkan mode terang"
                      : "Aktifkan mode gelap"
                    : "Ganti tema"
                }
                aria-pressed={mounted ? isDark : undefined}
              >
                {mounted ? (
                  isDark ? (
                    <Sun strokeWidth={1.8} />
                  ) : (
                    <Moon strokeWidth={1.8} />
                  )
                ) : (
                  <span style={{ width: 17, height: 17 }} aria-hidden="true" />
                )}
              </button>

              <Link
                href="/cart"
                data-cart-target="true"
                className="kf-icon-btn"
                aria-label="Keranjang belanja"
              >
                <ShoppingCart strokeWidth={1.8} />
                {count > 0 && (
                  <span data-cart-badge="true" className="kf-mobile-badge">
                    {count > 99 ? "99+" : count}
                  </span>
                )}
              </Link>

              <button
                type="button"
                className="kf-icon-btn"
                onClick={() => setMobileOpen((v) => !v)}
                aria-expanded={mobileOpen}
                aria-label={mobileOpen ? "Tutup menu navigasi" : "Buka menu navigasi"}
              >
                {mobileOpen ? <X strokeWidth={1.8} /> : <Menu strokeWidth={1.8} />}
                {!mobileOpen && unreadCount > 0 && (
                  <span className="kf-mobile-dot" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          <AnimatePresence>
            {mobileOpen && (
              <motion.div
                role="dialog"
                aria-modal="true"
                aria-label="Menu lainnya"
                {...DD_MOTION}
                className="kf-mobile-drawer"
              >
                {user && (
                  <>
                    <div className="kf-dd-head">
                      {avatarUrl && !avatarFailed ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={avatarUrl}
                          alt={displayName || "Foto Profil"}
                          referrerPolicy="no-referrer"
                          className="kf-dd-avatar"
                          onError={() => setAvatarFailed(true)}
                        />
                      ) : (
                        <span
                          className="kf-dd-avatar kf-dd-avatar-fb"
                          aria-hidden="true"
                        >
                          {initials}
                        </span>
                      )}
                      <div className="kf-dd-meta">
                        <p className="kf-dd-name">{displayName}</p>
                        <p className="kf-dd-email">{user.email}</p>
                      </div>
                    </div>
                    <div className="kf-dd-sep" />
                  </>
                )}

                <p className="kf-dd-label">Belanja & Lainnya</p>

                <Link
                  href="/beli-lagi"
                  className={`kf-dd-link ${isActive("/beli-lagi") ? "is-active" : ""}`}
                  onClick={() => setMobileOpen(false)}
                >
                  <Repeat strokeWidth={1.8} />
                  <span>Beli Lagi</span>
                </Link>

                <button
                  type="button"
                  onClick={() => setMobileProdukOpen((v) => !v)}
                  aria-expanded={mobileProdukOpen}
                  className="kf-dd-link"
                  style={{ justifyContent: "space-between" }}
                >
                  <span
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "0.6rem",
                    }}
                  >
                    <ShoppingBag strokeWidth={1.8} />
                    <span>Kategori Produk</span>
                  </span>
                  <ChevronRight
                    strokeWidth={2}
                    style={{
                      width: 15,
                      height: 15,
                      transform: mobileProdukOpen ? "rotate(90deg)" : "none",
                      transition: "transform 0.2s ease",
                    }}
                  />
                </button>
                {mobileProdukOpen && (
                  <div className="kf-mobile-sub">
                    <div className="kf-chip-list">
                      {PRODUCT_CATEGORIES.map((cat) => (
                        <Link
                          key={cat}
                          href={`/produk?kategori=${encodeURIComponent(cat)}`}
                          onClick={() => setMobileOpen(false)}
                          className="kf-chip"
                        >
                          {cat}
                        </Link>
                      ))}
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => setMobilePromoOpen((v) => !v)}
                  aria-expanded={mobilePromoOpen}
                  className={`kf-dd-link ${
                    isActive("/voucher") || isActive("/paket-hemat") ? "is-active" : ""
                  }`}
                  style={{ justifyContent: "space-between" }}
                >
                  <span
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "0.6rem",
                    }}
                  >
                    <Ticket strokeWidth={1.8} />
                    <span>Voucher & Paket Hemat</span>
                  </span>
                  <ChevronRight
                    strokeWidth={2}
                    style={{
                      width: 15,
                      height: 15,
                      transform: mobilePromoOpen ? "rotate(90deg)" : "none",
                      transition: "transform 0.2s ease",
                    }}
                  />
                </button>
                {mobilePromoOpen && (
                  <div className="kf-mobile-sub">
                    <Link
                      href="/voucher"
                      className={`kf-dd-link ${isActive("/voucher") ? "is-active" : ""}`}
                      onClick={() => setMobileOpen(false)}
                    >
                      <Ticket strokeWidth={1.8} />
                      <span>Voucher & Kupon</span>
                    </Link>
                    <Link
                      href="/paket-hemat"
                      className={`kf-dd-link ${isActive("/paket-hemat") ? "is-active" : ""}`}
                      onClick={() => setMobileOpen(false)}
                    >
                      <Gift strokeWidth={1.8} />
                      <span>Paket Hemat</span>
                    </Link>
                  </div>
                )}

                <Link
                  href="/favorit"
                  className={`kf-dd-link ${isActive("/favorit") ? "is-active" : ""}`}
                  onClick={() => setMobileOpen(false)}
                >
                  <Heart strokeWidth={1.8} />
                  <span>Favorit Saya</span>
                </Link>

                <button
                  type="button"
                  onClick={() => setMobileNotifOpen((v) => !v)}
                  aria-expanded={mobileNotifOpen}
                  className="kf-dd-link"
                  style={{ justifyContent: "space-between" }}
                >
                  <span
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "0.6rem",
                    }}
                  >
                    <Bell strokeWidth={1.8} />
                    <span>Notifikasi</span>
                  </span>
                  <span
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "0.4rem",
                    }}
                  >
                    {unreadCount > 0 && (
                      <span
                        className="kf-badge kf-badge-notif"
                        style={{ position: "static" }}
                      >
                        {unreadCount > 9 ? "9+" : unreadCount}
                      </span>
                    )}
                    <ChevronRight
                      strokeWidth={2}
                      style={{
                        width: 15,
                        height: 15,
                        transform: mobileNotifOpen ? "rotate(90deg)" : "none",
                        transition: "transform 0.2s ease",
                      }}
                    />
                  </span>
                </button>
                {mobileNotifOpen && (
                  <div className="kf-mobile-sub">{renderNotifContent()}</div>
                )}

                {user && (
                  <>
                    <div className="kf-dd-sep" />
                    <p className="kf-dd-label">Akun</p>
                    {isAdmin && (
                      <Link
                        href={`/${adminSlug}/dashboard`}
                        className="kf-dd-link is-active"
                        onClick={() => setMobileOpen(false)}
                      >
                        <LayoutDashboard strokeWidth={1.8} />
                        <span>Dashboard Admin</span>
                      </Link>
                    )}
                    <Link
                      href="/profile"
                      className={`kf-dd-link ${isActive("/profile") ? "is-active" : ""}`}
                      onClick={() => setMobileOpen(false)}
                    >
                      <User strokeWidth={1.8} />
                      <span>Profil Saya</span>
                    </Link>
                    <Link
                      href="/orders"
                      className={`kf-dd-link ${isActive("/orders") ? "is-active" : ""}`}
                      onClick={() => setMobileOpen(false)}
                    >
                      <Package strokeWidth={1.8} />
                      <span>Pesanan Saya</span>
                    </Link>
                    <Link
                      href="/pengaturan"
                      className={`kf-dd-link ${isActive("/pengaturan") ? "is-active" : ""}`}
                      onClick={() => setMobileOpen(false)}
                    >
                      <Settings strokeWidth={1.8} />
                      <span>Pengaturan</span>
                    </Link>
                  </>
                )}

                <div className="kf-dd-sep" />
                <p className="kf-dd-label">Panduan & Bantuan</p>
                {INFO_LINKS.map((item) => {
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.to}
                      href={item.to}
                      className={`kf-dd-link ${isActive(item.to) ? "is-active" : ""}`}
                      onClick={() => setMobileOpen(false)}
                    >
                      <Icon strokeWidth={1.8} />
                      <span>{item.label}</span>
                    </Link>
                  );
                })}
                <a
                  href={waLink()}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="kf-dd-link"
                  onClick={() => setMobileOpen(false)}
                >
                  <FaWhatsapp style={{ width: 16, height: 16 }} />
                  <span>Chat WhatsApp</span>
                </a>

                <div className="kf-dd-sep" />
                {user ? (
                  <button
                    type="button"
                    className="kf-dd-link kf-dd-logout"
                    onClick={() => {
                      setMobileOpen(false);
                      signOut();
                    }}
                  >
                    <LogOut strokeWidth={1.8} />
                    <span>Keluar ({firstName})</span>
                  </button>
                ) : (
                  <div className="kf-mobile-auth">
                    <Link
                      href="/login"
                      className="kf-dd-link"
                      style={{ justifyContent: "center" }}
                      onClick={() => setMobileOpen(false)}
                    >
                      <LogIn strokeWidth={1.8} />
                      <span>Masuk</span>
                    </Link>
                    <Link
                      href="/login?mode=register"
                      className="kf-dd-link kf-dd-register"
                      style={{ justifyContent: "center" }}
                      onClick={() => setMobileOpen(false)}
                    >
                      <UserPlus strokeWidth={1.8} />
                      <span>Daftar</span>
                    </Link>
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </header>

      <div className="kf-dock-nav">
        <div
          ref={dockBarRef}
          className={`kf-bar kf-dock ${scrolled ? "is-scrolled" : ""}`}
          onPointerMove={handleBarPointerMove}
          onPointerDown={handleBarPointerMove}
        >
          <span className="kf-sheen" aria-hidden="true" />

          <nav
            ref={dockMenuRef}
            className="kf-dock-menu"
            aria-label="Navigasi bawah mobile"
          >
            <span className="kf-indicator" aria-hidden="true" style={dockPillStyle} />

            {dockItems.map((item, idx) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  data-d={idx}
                  onClick={() => placeDockPill(idx)}
                  aria-current={item.active ? "page" : undefined}
                  className={`kf-dock-item ${item.active ? "is-active" : ""}`}
                >
                  <Icon strokeWidth={1.8} />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>
      </div>
    </>
  );
}