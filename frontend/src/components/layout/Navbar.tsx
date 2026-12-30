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
  Trash2,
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
type NotifCategory = Exclude<NotifTab, "semua">;
type ActiveDropdown = "produk" | "promo" | "notif" | "profile" | null;

interface NotifEntry {
  key: string;
  type: NotifCategory;
  title: string;
  desc: string;
  createdAt: string | null;
  fallbackTime: string;
  href: string;
  sortTime: number;
}

interface NotifViewItem {
  key: string;
  type: NotifCategory;
  title: string;
  desc: string;
  time: string;
  href: string;
  sortTime: number;
  read: boolean;
}

interface NotifStateEntry {
  read_at: string | null;
  dismissed_at: string | null;
}

type StateMap = Record<string, NotifStateEntry>;

interface StateBatchItem {
  notif_key: string;
  read_at: string | null;
  dismissed_at: string | null;
}

interface DbNotifRow {
  id: string;
  user_id: string | null;
  category: NotifCategory;
  title: string;
  body: string;
  href: string;
  created_at: string;
}

interface DbStateRow {
  user_id: string;
  notif_key: string;
  read_at: string | null;
  dismissed_at: string | null;
}

interface OrderFallbackRow {
  id: string | number;
  status: string;
  created_at: string;
  total_amount: number | string | null;
}

const BRAND_NAME = "Reefite";
const LOGO_SRC = "/reefite-icon.png";

const GUEST_STATE_KEY = "reefite_guest_notif_state_v2";
const USER_FALLBACK_PREFIX = "reefite_user_notif_state_v2_";
const LEGACY_READ_PREFIX = "wmz_read_notifs_";
const GUEST_INFO_KEY = "guest-info-login";

const PROMO_CACHE_KEY = "reefite_promos_cache_v2";
const PROMO_CACHE_TTL_MS = 5 * 60 * 1000;
const REFRESH_THROTTLE_MS = 5000;
let memoryPromoCache: { items: NotifEntry[]; ts: number } | null = null;

const GUEST_ONLY_INFO: NotifEntry = {
  key: GUEST_INFO_KEY,
  type: "info",
  title: "Masuk untuk Pantau Pesanan",
  desc: "Daftar atau masuk agar status pesanan & promo tersimpan otomatis di akunmu.",
  createdAt: null,
  fallbackTime: "Info",
  href: "/login",
  sortTime: 0,
};

function getErrorCode(err: unknown): string {
  if (typeof err === "object" && err !== null && "code" in err) {
    const code = (err as { code?: unknown }).code;
    return typeof code === "string" ? code : "";
  }
  return "";
}

function isMissingRelationError(err: unknown): boolean {
  const code = getErrorCode(err);
  return code === "42P01" || code === "PGRST205";
}

function isMissingFunctionError(err: unknown): boolean {
  const code = getErrorCode(err);
  return code === "42883" || code === "PGRST202";
}

function isDbNotifRow(value: unknown): value is DbNotifRow {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.id === "string" &&
    (v.user_id === null || typeof v.user_id === "string") &&
    (v.category === "pesanan" || v.category === "promo" || v.category === "info") &&
    typeof v.title === "string" &&
    typeof v.body === "string" &&
    typeof v.href === "string" &&
    typeof v.created_at === "string"
  );
}

function isDbStateRow(value: unknown): value is DbStateRow {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.user_id === "string" &&
    typeof v.notif_key === "string" &&
    (v.read_at === null || typeof v.read_at === "string") &&
    (v.dismissed_at === null || typeof v.dismissed_at === "string")
  );
}

function safeTimestamp(iso: string | null | undefined, fallback: number): number {
  if (!iso) return fallback;
  const ts = new Date(iso).getTime();
  return Number.isFinite(ts) ? ts : fallback;
}

function readLocalStateMap(storageKey: string): StateMap {
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
      return {};
    }
    const result: StateMap = {};
    for (const [k, val] of Object.entries(parsed as Record<string, unknown>)) {
      if (!k || typeof val !== "object" || val === null) continue;
      const entry = val as Record<string, unknown>;
      result[k] = {
        read_at: typeof entry.read_at === "string" ? entry.read_at : null,
        dismissed_at: typeof entry.dismissed_at === "string" ? entry.dismissed_at : null,
      };
    }
    return result;
  } catch {
    return {};
  }
}

function writeLocalStateMap(storageKey: string, map: StateMap): void {
  try {
    localStorage.setItem(storageKey, JSON.stringify(map));
  } catch {
    // Abaikan jika localStorage penuh atau diblokir
  }
}

function removeLocalKey(storageKey: string): void {
  try {
    localStorage.removeItem(storageKey);
  } catch {
    // Abaikan jika localStorage diblokir
  }
}

function readLegacyReadIds(storageKey: string): string[] {
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((id): id is string => typeof id === "string" && id.trim().length > 0);
  } catch {
    return [];
  }
}

function mergeStateMaps(base: StateMap, incoming: StateMap, excludeKeys?: Set<string>): StateMap {
  const next: StateMap = { ...base };
  for (const [key, val] of Object.entries(incoming)) {
    if (excludeKeys?.has(key)) continue;
    const prev = next[key];
    next[key] = {
      read_at: prev?.read_at ?? val.read_at ?? null,
      dismissed_at: prev?.dismissed_at ?? val.dismissed_at ?? null,
    };
  }
  return next;
}

function stateMapToBatch(map: StateMap): StateBatchItem[] {
  return Object.entries(map)
    .filter(([, val]) => Boolean(val.read_at || val.dismissed_at))
    .map(([notif_key, val]) => ({
      notif_key,
      read_at: val.read_at,
      dismissed_at: val.dismissed_at,
    }));
}

function readPromoCache(): NotifEntry[] | null {
  if (memoryPromoCache && Date.now() - memoryPromoCache.ts < PROMO_CACHE_TTL_MS) {
    return memoryPromoCache.items;
  }
  try {
    const raw = sessionStorage.getItem(PROMO_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { items: NotifEntry[]; ts: number };
    if (Date.now() - parsed.ts > PROMO_CACHE_TTL_MS || !Array.isArray(parsed.items)) {
      return null;
    }
    memoryPromoCache = parsed;
    return parsed.items;
  } catch {
    return null;
  }
}

function writePromoCache(items: NotifEntry[]): void {
  const payload = { items, ts: Date.now() };
  memoryPromoCache = payload;
  try {
    sessionStorage.setItem(PROMO_CACHE_KEY, JSON.stringify(payload));
  } catch {
    // Abaikan jika sessionStorage penuh atau diblokir
  }
}

function formatRelativeTime(iso: string | null, fallback: string): string {
  if (!iso) return fallback;
  const ts = new Date(iso).getTime();
  if (!Number.isFinite(ts)) return fallback;

  const diffSec = Math.floor((Date.now() - ts) / 1000);
  if (diffSec < 60) return "Baru saja";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} mnt lalu`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour} jam lalu`;
  const diffDay = Math.floor(diffHour / 24);
  if (diffDay === 1) return "Kemarin";
  return formatDate(iso);
}

function mapDbRowToEntry(row: DbNotifRow): NotifEntry {
  return {
    key: `db-${row.id}`,
    type: row.category,
    title: row.title,
    desc: row.body,
    createdAt: row.created_at,
    fallbackTime: formatDate(row.created_at),
    href: row.href || "/",
    sortTime: safeTimestamp(row.created_at, 0),
  };
}

function mapOrderFallbackToEntry(o: OrderFallbackRow): NotifEntry {
  const rawStatus = o.status ?? "";
  const statusKey = rawStatus as OrderStatus;
  const normalized = rawStatus.trim().toLowerCase();
  const statusLabel = ORDER_STATUS[statusKey]?.label ?? rawStatus;
  const timestamp = o.created_at;
  const total = Number(o.total_amount ?? 0);
  const code = orderCode(String(o.id));
  const isPending =
    normalized === "pending" ||
    normalized === "menunggu" ||
    normalized === "menunggu_konfirmasi" ||
    normalized === "waiting_confirmation" ||
    normalized === "awaiting_confirmation";

  return {
    key: `order-${o.id}-${rawStatus}`,
    type: "pesanan",
    title: isPending ? `Pesanan ${code} Diterima` : `Pesanan ${code}: ${statusLabel}`,
    desc: isPending
      ? `${total > 0 ? `Total ${formatRupiah(total)}. ` : ""}Menunggu konfirmasi dari admin.`
      : total > 0
        ? `Total belanja ${formatRupiah(total)}. Klik untuk lihat detail.`
        : "Klik untuk melihat status terbaru pesananmu.",
    createdAt: timestamp,
    fallbackTime: formatDate(timestamp),
    href: "/orders",
    sortTime: safeTimestamp(timestamp, 0),
  };
}

function mapPromoToEntry(p: PromoCoupon): NotifEntry {
  const hasDiscount = Number(p.discount_value) > 0;
  const discountText =
    p.discount_type === "fixed"
      ? `Hemat ${formatRupiah(p.discount_value)}`
      : `Diskon ${p.discount_value}%`;

  return {
    key: `promo-${p.id}`,
    type: "promo",
    title: p.title,
    desc: hasDiscount
      ? `${discountText}${p.code ? ` · Kode: ${p.code}` : ""}`
      : p.description || "Cek penawaran terbaru di halaman Promo.",
    createdAt: null,
    fallbackTime: p.expires_at ? `s/d ${formatDate(p.expires_at)}` : "Promo aktif",
    href: hasDiscount && p.code ? "/voucher" : "/promo",
    sortTime: safeTimestamp(p.created_at, 1),
  };
}

function upsertEntry(list: NotifEntry[], entry: NotifEntry): NotifEntry[] {
  const idx = list.findIndex((item) => item.key === entry.key);
  if (idx === -1) return [entry, ...list];
  const copy = [...list];
  copy[idx] = entry;
  return copy;
}

async function persistStatesToDb(
  supabase: ReturnType<typeof createClient>,
  userId: string,
  items: StateBatchItem[],
  useRpcRef: { current: boolean }
): Promise<boolean> {
  if (items.length === 0) return true;

  if (useRpcRef.current) {
    const { error } = await supabase.rpc("upsert_notification_states", {
      p_items: items,
    });
    if (!error) return true;
    if (!isMissingFunctionError(error)) {
      return false;
    }
    useRpcRef.current = false;
  }

  const now = new Date().toISOString();
  const rows = items.map((item) => ({
    user_id: userId,
    notif_key: item.notif_key,
    read_at: item.read_at,
    dismissed_at: item.dismissed_at,
    updated_at: now,
  }));

  const { error } = await supabase
    .from("notification_states")
    .upsert(rows, { onConflict: "user_id,notif_key" });

  return !error;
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
  const userId = user?.id ?? null;

  const [mounted, setMounted] = useState(false);
  const [activeDropdown, setActiveDropdown] = useState<ActiveDropdown>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [mobileNotifOpen, setMobileNotifOpen] = useState(false);
  const [mobileProdukOpen, setMobileProdukOpen] = useState(false);
  const [mobilePromoOpen, setMobilePromoOpen] = useState(false);
  const [notifTab, setNotifTab] = useState<NotifTab>("semua");
  const [avatarFailed, setAvatarFailed] = useState(false);

  const [dbNotifs, setDbNotifs] = useState<NotifEntry[]>([]);
  const [promoNotifs, setPromoNotifs] = useState<NotifEntry[]>([]);
  const [stateMap, setStateMap] = useState<StateMap>({});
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

  const stateMapRef = useRef<StateMap>({});
  const sessionEpochRef = useRef(0);
  const dbStateAvailableRef = useRef(false);
  const dbNotifAvailableRef = useRef(false);
  const useRpcRef = useRef(true);
  const notifReadyRef = useRef(false);
  const lastRefreshRef = useRef(0);

  const isDark = mounted && theme === "dark";
  const adminSlug = process.env.NEXT_PUBLIC_ADMIN_SECRET_PATH;
  const isAdmin = profile?.role === "admin" && Boolean(adminSlug);

  const commitStateMap = useCallback((next: StateMap) => {
    stateMapRef.current = next;
    setStateMap(next);
  }, []);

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
    const syncPrefs = () => setPrefs(readUserPrefs(userId ?? undefined));
    syncPrefs();
    window.addEventListener(PREFS_UPDATED_EVENT, syncPrefs);
    window.addEventListener("storage", syncPrefs);

    return () => {
      window.removeEventListener(PREFS_UPDATED_EVENT, syncPrefs);
      window.removeEventListener("storage", syncPrefs);
    };
  }, [userId]);

  useEffect(() => {
    setNotifTab("semua");
  }, [userId]);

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
          const mapped = (promos ?? []).slice(0, 8).map(mapPromoToEntry);
          writePromoCache(mapped);
          setPromoNotifs(mapped);
        })
        .catch(() => {
          if (!cancelled) setPromoNotifs([]);
        });
    }, 400);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [prefs.notifPromos]);

  useEffect(() => {
    const epoch = ++sessionEpochRef.current;
    let cancelled = false;
    const supabase = createClient();
    let channel: ReturnType<ReturnType<typeof createClient>["channel"]> | null = null;

    notifReadyRef.current = false;
    setNotifReady(false);
    setDbNotifs([]);
    commitStateMap({});

    const loadFallbackOrders = async (uid: string) => {
      const { data, error } = await supabase
        .from("orders")
        .select("id, status, created_at, total_amount")
        .eq("user_id", uid)
        .order("created_at", { ascending: false })
        .limit(10);

      if (cancelled || sessionEpochRef.current !== epoch || error || !data) return;
      setDbNotifs((data as unknown as OrderFallbackRow[]).map(mapOrderFallbackToEntry));
    };

    const applyRealtimeNotif = (raw: unknown) => {
      if (cancelled || sessionEpochRef.current !== epoch) return;
      if (!isDbNotifRow(raw)) return;
      if (raw.user_id !== null && raw.user_id !== userId) return;
      const entry = mapDbRowToEntry(raw);
      setDbNotifs((prev) => upsertEntry(prev, entry));
    };

    const applyRealtimeState = (raw: unknown) => {
      if (cancelled || sessionEpochRef.current !== epoch) return;
      if (!isDbStateRow(raw)) return;
      const prev = stateMapRef.current[raw.notif_key];
      const next: StateMap = {
        ...stateMapRef.current,
        [raw.notif_key]: {
          read_at: prev?.read_at ?? raw.read_at,
          dismissed_at: prev?.dismissed_at ?? raw.dismissed_at,
        },
      };
      commitStateMap(next);
    };

    const applyRealtimeStateDelete = (raw: unknown) => {
      if (cancelled || sessionEpochRef.current !== epoch) return;
      if (typeof raw !== "object" || raw === null) return;
      const oldRow = raw as Record<string, unknown>;
      if (typeof oldRow.notif_key !== "string") return;
      if (oldRow.user_id !== undefined && oldRow.user_id !== userId) return;
      if (!(oldRow.notif_key in stateMapRef.current)) return;
      const next: StateMap = { ...stateMapRef.current };
      delete next[oldRow.notif_key];
      commitStateMap(next);
    };

    const run = async () => {
      if (!userId) {
        dbStateAvailableRef.current = false;
        dbNotifAvailableRef.current = false;

        const now = new Date().toISOString();
        let guestMap = readLocalStateMap(GUEST_STATE_KEY);
        const legacyGuest = readLegacyReadIds(`${LEGACY_READ_PREFIX}guest`);
        if (legacyGuest.length > 0) {
          const legacyMap: StateMap = {};
          for (const id of legacyGuest) {
            legacyMap[id] = { read_at: now, dismissed_at: null };
          }
          guestMap = mergeStateMaps(guestMap, legacyMap);
          writeLocalStateMap(GUEST_STATE_KEY, guestMap);
          removeLocalKey(`${LEGACY_READ_PREFIX}guest`);
        }

        let broadcastEntries: NotifEntry[] = [];
        try {
          const { data, error } = await supabase
            .from("notifications")
            .select("id, user_id, category, title, body, href, created_at")
            .is("user_id", null)
            .order("created_at", { ascending: false })
            .limit(20);
          if (!error && data) {
            broadcastEntries = (data as unknown as DbNotifRow[]).map(mapDbRowToEntry);
          }
        } catch {
          broadcastEntries = [];
        }

        if (cancelled || sessionEpochRef.current !== epoch) return;
        setDbNotifs(broadcastEntries);
        commitStateMap(guestMap);
        notifReadyRef.current = true;
        setNotifReady(true);
        return;
      }

      const now = new Date().toISOString();
      const excludeGuestOnly = new Set<string>([GUEST_INFO_KEY]);

      const guestLocal = readLocalStateMap(GUEST_STATE_KEY);
      const userFallbackLocal = readLocalStateMap(`${USER_FALLBACK_PREFIX}${userId}`);
      const legacyGuestIds = readLegacyReadIds(`${LEGACY_READ_PREFIX}guest`);
      const legacyUserIds = readLegacyReadIds(`${LEGACY_READ_PREFIX}${userId}`);

      const legacyConverted: StateMap = {};
      for (const id of [...legacyGuestIds, ...legacyUserIds]) {
        legacyConverted[id] = { read_at: now, dismissed_at: null };
      }

      const carryOver = mergeStateMaps(
        mergeStateMaps(userFallbackLocal, guestLocal, excludeGuestOnly),
        legacyConverted,
        excludeGuestOnly
      );

      const [statesRes, notifsRes] = await Promise.all([
        supabase
          .from("notification_states")
          .select("user_id, notif_key, read_at, dismissed_at")
          .eq("user_id", userId),
        supabase
          .from("notifications")
          .select("id, user_id, category, title, body, href, created_at")
          .or(`user_id.eq.${userId},user_id.is.null`)
          .order("created_at", { ascending: false })
          .limit(50),
      ]);

      if (cancelled || sessionEpochRef.current !== epoch) return;

      let resolvedStateMap: StateMap = {};
      if (!statesRes.error) {
        dbStateAvailableRef.current = true;
        for (const row of (statesRes.data ?? []) as unknown as DbStateRow[]) {
          resolvedStateMap[row.notif_key] = {
            read_at: row.read_at,
            dismissed_at: row.dismissed_at,
          };
        }

        const carryBatch = stateMapToBatch(carryOver);
        if (carryBatch.length > 0) {
          resolvedStateMap = mergeStateMaps(resolvedStateMap, carryOver, excludeGuestOnly);
          const mergedCarryBatch = carryBatch.map((item) => ({
            notif_key: item.notif_key,
            read_at: resolvedStateMap[item.notif_key]?.read_at ?? item.read_at,
            dismissed_at: resolvedStateMap[item.notif_key]?.dismissed_at ?? item.dismissed_at,
          }));
          const synced = await persistStatesToDb(supabase, userId, mergedCarryBatch, useRpcRef);
          if (synced) {
            removeLocalKey(GUEST_STATE_KEY);
            removeLocalKey(`${LEGACY_READ_PREFIX}guest`);
            removeLocalKey(`${LEGACY_READ_PREFIX}${userId}`);
            removeLocalKey(`${USER_FALLBACK_PREFIX}${userId}`);
          }
        }
      } else if (isMissingRelationError(statesRes.error)) {
        dbStateAvailableRef.current = false;
        resolvedStateMap = carryOver;
        writeLocalStateMap(`${USER_FALLBACK_PREFIX}${userId}`, resolvedStateMap);
        removeLocalKey(GUEST_STATE_KEY);
        removeLocalKey(`${LEGACY_READ_PREFIX}guest`);
        removeLocalKey(`${LEGACY_READ_PREFIX}${userId}`);
      } else {
        dbStateAvailableRef.current = false;
        resolvedStateMap = carryOver;
      }

      if (cancelled || sessionEpochRef.current !== epoch) return;

      if (!notifsRes.error) {
        dbNotifAvailableRef.current = true;
        setDbNotifs(((notifsRes.data ?? []) as unknown as DbNotifRow[]).map(mapDbRowToEntry));
      } else if (isMissingRelationError(notifsRes.error)) {
        dbNotifAvailableRef.current = false;
        await loadFallbackOrders(userId);
      } else {
        dbNotifAvailableRef.current = false;
        setDbNotifs([]);
      }

      if (cancelled || sessionEpochRef.current !== epoch) return;
      commitStateMap(resolvedStateMap);
      lastRefreshRef.current = Date.now();
      notifReadyRef.current = true;
      setNotifReady(true);

      channel = supabase.channel(`reefite-notifs-${userId}`);

      if (dbNotifAvailableRef.current) {
        channel
          .on(
            "postgres_changes",
            { event: "INSERT", schema: "public", table: "notifications" },
            (payload) => applyRealtimeNotif(payload.new)
          )
          .on(
            "postgres_changes",
            { event: "UPDATE", schema: "public", table: "notifications" },
            (payload) => applyRealtimeNotif(payload.new)
          );
      } else {
        channel.on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "orders",
            filter: `user_id=eq.${userId}`,
          },
          () => {
            if (!cancelled && sessionEpochRef.current === epoch) {
              void loadFallbackOrders(userId);
            }
          }
        );
      }

      if (dbStateAvailableRef.current) {
        channel
          .on(
            "postgres_changes",
            {
              event: "INSERT",
              schema: "public",
              table: "notification_states",
              filter: `user_id=eq.${userId}`,
            },
            (payload) => applyRealtimeState(payload.new)
          )
          .on(
            "postgres_changes",
            {
              event: "UPDATE",
              schema: "public",
              table: "notification_states",
              filter: `user_id=eq.${userId}`,
            },
            (payload) => applyRealtimeState(payload.new)
          )
          .on(
            "postgres_changes",
            {
              event: "DELETE",
              schema: "public",
              table: "notification_states",
            },
            (payload) => applyRealtimeStateDelete(payload.old)
          );
      }

      channel.subscribe();
    };

    void run();

    return () => {
      cancelled = true;
      sessionEpochRef.current += 1;
      if (channel) {
        void supabase.removeChannel(channel);
      }
    };
  }, [userId, commitStateMap]);

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (!userId && e.key === GUEST_STATE_KEY) {
        commitStateMap(readLocalStateMap(GUEST_STATE_KEY));
      }
    };

    const onReset = () => {
      commitStateMap({});
      if (!userId) {
        removeLocalKey(GUEST_STATE_KEY);
        removeLocalKey(`${LEGACY_READ_PREFIX}guest`);
        return;
      }

      removeLocalKey(`${USER_FALLBACK_PREFIX}${userId}`);
      removeLocalKey(`${LEGACY_READ_PREFIX}${userId}`);

      if (dbStateAvailableRef.current) {
        const supabase = createClient();
        void supabase.from("notification_states").delete().eq("user_id", userId);
      }
    };

    window.addEventListener("storage", onStorage);
    window.addEventListener(NOTIF_RESET_EVENT, onReset);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener(NOTIF_RESET_EVENT, onReset);
    };
  }, [userId, commitStateMap]);

  const refreshUserNotifs = useCallback(async () => {
    if (!userId || !notifReadyRef.current) return;
    if (Date.now() - lastRefreshRef.current < REFRESH_THROTTLE_MS) return;
    lastRefreshRef.current = Date.now();

    const epoch = sessionEpochRef.current;
    const supabase = createClient();

    try {
      if (dbNotifAvailableRef.current) {
        const { data, error } = await supabase
          .from("notifications")
          .select("id, user_id, category, title, body, href, created_at")
          .or(`user_id.eq.${userId},user_id.is.null`)
          .order("created_at", { ascending: false })
          .limit(50);

        if (!error && data && sessionEpochRef.current === epoch) {
          setDbNotifs((data as unknown as DbNotifRow[]).map(mapDbRowToEntry));
        }
      } else {
        const { data, error } = await supabase
          .from("orders")
          .select("id, status, created_at, total_amount")
          .eq("user_id", userId)
          .order("created_at", { ascending: false })
          .limit(10);

        if (!error && data && sessionEpochRef.current === epoch) {
          setDbNotifs((data as unknown as OrderFallbackRow[]).map(mapOrderFallbackToEntry));
        }
      }

      if (dbStateAvailableRef.current) {
        const { data, error } = await supabase
          .from("notification_states")
          .select("user_id, notif_key, read_at, dismissed_at")
          .eq("user_id", userId);

        if (!error && data && sessionEpochRef.current === epoch) {
          const remoteMap: StateMap = {};
          for (const row of data as unknown as DbStateRow[]) {
            remoteMap[row.notif_key] = {
              read_at: row.read_at,
              dismissed_at: row.dismissed_at,
            };
          }
          commitStateMap(mergeStateMaps(stateMapRef.current, remoteMap));
        }
      }
    } catch {
      // Abaikan error refresh latar belakang
    }
  }, [userId, commitStateMap]);

  useEffect(() => {
    if (activeDropdown === "notif" || mobileNotifOpen) {
      void refreshUserNotifs();
    }
  }, [activeDropdown, mobileNotifOpen, refreshUserNotifs]);

  const persistBatch = useCallback(
    (items: StateBatchItem[]) => {
      if (items.length === 0) return;

      const next: StateMap = { ...stateMapRef.current };
      const mergedBatch: StateBatchItem[] = items.map((item) => {
        const prev = next[item.notif_key];
        const merged: NotifStateEntry = {
          read_at: prev?.read_at ?? item.read_at,
          dismissed_at: prev?.dismissed_at ?? item.dismissed_at,
        };
        next[item.notif_key] = merged;
        return {
          notif_key: item.notif_key,
          read_at: merged.read_at,
          dismissed_at: merged.dismissed_at,
        };
      });
      commitStateMap(next);

      if (userId) {
        if (dbStateAvailableRef.current) {
          const supabase = createClient();
          void persistStatesToDb(supabase, userId, mergedBatch, useRpcRef);
        } else {
          writeLocalStateMap(`${USER_FALLBACK_PREFIX}${userId}`, next);
        }
      } else {
        writeLocalStateMap(GUEST_STATE_KEY, next);
      }
    },
    [userId, commitStateMap]
  );

  const notifs = useMemo<NotifViewItem[]>(() => {
    const mergedMap = new Map<string, NotifEntry>();

    for (const entry of dbNotifs) {
      if (entry.type === "pesanan" && (!userId || !prefs.notifOrders)) continue;
      if (entry.type === "promo" && !prefs.notifPromos) continue;
      mergedMap.set(entry.key, entry);
    }

    if (prefs.notifPromos) {
      for (const promo of promoNotifs) {
        if (!mergedMap.has(promo.key)) {
          mergedMap.set(promo.key, promo);
        }
      }
    }

    if (!userId) {
      mergedMap.set(GUEST_ONLY_INFO.key, GUEST_ONLY_INFO);
    }

    return Array.from(mergedMap.values())
      .filter((entry) => !stateMap[entry.key]?.dismissed_at)
      .sort((a, b) => b.sortTime - a.sortTime)
      .map((entry) => ({
        key: entry.key,
        type: entry.type,
        title: entry.title,
        desc: entry.desc,
        time: notifReady
          ? formatRelativeTime(entry.createdAt, entry.fallbackTime)
          : entry.fallbackTime,
        href: entry.href,
        sortTime: entry.sortTime,
        read: Boolean(stateMap[entry.key]?.read_at),
      }));
  }, [dbNotifs, promoNotifs, userId, prefs.notifOrders, prefs.notifPromos, stateMap, notifReady]);

  const unreadCounts = useMemo<Record<NotifTab, number>>(() => {
    if (!notifReady) return { semua: 0, pesanan: 0, promo: 0, info: 0 };
    let pesanan = 0;
    let promo = 0;
    let info = 0;
    for (const item of notifs) {
      if (item.read) continue;
      if (item.type === "pesanan") pesanan += 1;
      else if (item.type === "promo") promo += 1;
      else info += 1;
    }
    return { semua: pesanan + promo + info, pesanan, promo, info };
  }, [notifs, notifReady]);

  const readCounts = useMemo<Record<NotifTab, number>>(() => {
    if (!notifReady) return { semua: 0, pesanan: 0, promo: 0, info: 0 };
    let pesanan = 0;
    let promo = 0;
    let info = 0;
    for (const item of notifs) {
      if (!item.read) continue;
      if (item.type === "pesanan") pesanan += 1;
      else if (item.type === "promo") promo += 1;
      else info += 1;
    }
    return { semua: pesanan + promo + info, pesanan, promo, info };
  }, [notifs, notifReady]);

  const unreadCount = unreadCounts.semua;
  const activeTabUnread = unreadCounts[notifTab];
  const activeTabRead = readCounts[notifTab];
  const filteredNotifs = useMemo(
    () => (notifTab === "semua" ? notifs : notifs.filter((n) => n.type === notifTab)),
    [notifs, notifTab]
  );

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

  const markOneRead = useCallback(
    (key: string) => {
      const existing = stateMapRef.current[key];
      if (existing?.read_at) return;
      persistBatch([
        {
          notif_key: key,
          read_at: new Date().toISOString(),
          dismissed_at: existing?.dismissed_at ?? null,
        },
      ]);
    },
    [persistBatch]
  );

  const markTabRead = useCallback(
    (tab: NotifTab) => {
      const now = new Date().toISOString();
      const targets = tab === "semua" ? notifs : notifs.filter((item) => item.type === tab);
      const batch = targets
        .filter((item) => !item.read)
        .map((item) => ({
          notif_key: item.key,
          read_at: now,
          dismissed_at: stateMapRef.current[item.key]?.dismissed_at ?? null,
        }));
      persistBatch(batch);
    },
    [notifs, persistBatch]
  );

  const dismissOne = useCallback(
    (key: string) => {
      const now = new Date().toISOString();
      const existing = stateMapRef.current[key];
      persistBatch([
        {
          notif_key: key,
          read_at: existing?.read_at ?? now,
          dismissed_at: existing?.dismissed_at ?? now,
        },
      ]);
    },
    [persistBatch]
  );

  const clearReadInTab = useCallback(
    (tab: NotifTab) => {
      const now = new Date().toISOString();
      const targets = tab === "semua" ? notifs : notifs.filter((item) => item.type === tab);
      const batch = targets
        .filter((item) => item.read)
        .map((item) => ({
          notif_key: item.key,
          read_at: stateMapRef.current[item.key]?.read_at ?? now,
          dismissed_at: stateMapRef.current[item.key]?.dismissed_at ?? now,
        }));
      persistBatch(batch);
    },
    [notifs, persistBatch]
  );

  const handleNotifClick = (key: string) => {
    markOneRead(key);
    setActiveDropdown(null);
    setMobileOpen(false);
  };

  const renderNotifContent = () => (
    <>
      <div className="kf-notif-head">
        <p className="kf-notif-title">Notifikasi</p>
        <div className="kf-notif-head-actions">
          {activeTabUnread > 0 && (
            <button
              type="button"
              onClick={() => markTabRead(notifTab)}
              className="kf-notif-mark"
            >
              <CheckCheck style={{ width: 13, height: 13 }} />
              <span>Tandai dibaca</span>
            </button>
          )}
          {activeTabRead > 0 && (
            <button
              type="button"
              onClick={() => clearReadInTab(notifTab)}
              className="kf-notif-clear"
              title="Hapus notifikasi yang sudah dibaca"
            >
              <Trash2 style={{ width: 12, height: 12 }} />
              <span>Hapus dibaca</span>
            </button>
          )}
        </div>
      </div>

      <div className="kf-dd-sep" />

      <div className="kf-notif-tabs">
        {NOTIF_TABS.map((tab) => {
          const tabUnread = unreadCounts[tab.key];
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setNotifTab(tab.key)}
              className={`kf-notif-tab ${notifTab === tab.key ? "is-active" : ""}`}
            >
              <span>{tab.label}</span>
              {tabUnread > 0 && (
                <span className="kf-notif-tab-badge">
                  {tabUnread > 9 ? "9+" : tabUnread}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div className="kf-notif-list">
        {filteredNotifs.length > 0 ? (
          filteredNotifs.map((n) => (
            <div
              key={n.key}
              className={`kf-notif-row ${!n.read ? "is-unread" : ""}`}
            >
              <Link
                href={n.href}
                onClick={() => handleNotifClick(n.key)}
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
                  <div className="kf-notif-row-head">
                    <p
                      className="kf-dd-name"
                      style={{
                        fontSize: "0.78rem",
                        fontWeight: n.read ? 500 : 700,
                        opacity: n.read ? 0.72 : 1,
                      }}
                    >
                      {n.title}
                    </p>
                    {!n.read && <span className="kf-notif-dot" aria-hidden="true" />}
                  </div>
                  <p className="kf-dd-email" style={{ whiteSpace: "normal" }}>
                    {n.desc}
                  </p>
                  <p className="kf-notif-time">{n.time}</p>
                </div>
              </Link>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  dismissOne(n.key);
                }}
                aria-label={`Hapus notifikasi ${n.title}`}
                title="Hapus notifikasi"
                className="kf-notif-dismiss"
              >
                <X style={{ width: 13, height: 13 }} />
              </button>
            </div>
          ))
        ) : (
          <div className="kf-notif-empty-wrap">
            <p className="kf-notif-empty">
              {notifTab === "pesanan" && !user
                ? "Masuk dulu untuk melihat riwayat notifikasi pesanan."
                : "Belum ada notifikasi di kategori ini."}
            </p>
            {notifTab === "pesanan" && !user && (
              <Link
                href="/login"
                onClick={() => {
                  setActiveDropdown(null);
                  setMobileOpen(false);
                }}
                className="kf-notif-empty-cta"
              >
                Masuk / Daftar
              </Link>
            )}
          </div>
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
                  style={{ width: "21.5rem", maxWidth: "calc(100vw - 2rem)" }}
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