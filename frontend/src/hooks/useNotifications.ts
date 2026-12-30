"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { apiFetch } from "@/lib/api";
import { ORDER_STATUS } from "@/lib/constants";
import { formatDate, formatRupiah, orderCode } from "@/lib/format";
import { NOTIF_RESET_EVENT } from "@/lib/userPrefs";
import type { OrderStatus, PromoCoupon } from "@/lib/types";

export type NotifTab = "semua" | "pesanan" | "promo" | "info";
export type NotifCategory = Exclude<NotifTab, "semua">;

export interface NotifViewItem {
  key: string;
  type: NotifCategory;
  title: string;
  desc: string;
  time: string;
  href: string;
  sortTime: number;
  read: boolean;
}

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

interface UseNotificationsOptions {
  userId: string | null;
  notifOrders: boolean;
  notifPromos: boolean;
}

const GUEST_STATE_KEY = "reefite_guest_notif_state_v2";
const USER_FALLBACK_PREFIX = "reefite_user_notif_state_v2_";
const LEGACY_READ_PREFIX = "wmz_read_notifs_";
const GUEST_INFO_KEY = "guest-info-login";

const PROMO_CACHE_KEY = "reefite_promos_cache_v2";
const PROMO_CACHE_TTL_MS = 5 * 60 * 1000;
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
    sortTime: new Date(row.created_at).getTime() || 0,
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
    normalized === "waiting_confirmation";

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
    sortTime: new Date(timestamp).getTime() || 0,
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
    sortTime: p.created_at ? new Date(p.created_at).getTime() : 1,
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

export function useNotifications({
  userId,
  notifOrders,
  notifPromos,
}: UseNotificationsOptions) {
  const [dbNotifs, setDbNotifs] = useState<NotifEntry[]>([]);
  const [promoNotifs, setPromoNotifs] = useState<NotifEntry[]>([]);
  const [stateMap, setStateMap] = useState<StateMap>({});
  const [ready, setReady] = useState(false);

  const stateMapRef = useRef<StateMap>({});
  const sessionEpochRef = useRef(0);
  const dbStateAvailableRef = useRef(false);
  const dbNotifAvailableRef = useRef(false);
  const useRpcRef = useRef(true);

  const commitStateMap = useCallback((next: StateMap) => {
    stateMapRef.current = next;
    setStateMap(next);
  }, []);

  // 1. Fetch promo publik (cache 5 menit; status baca terpisah per user)
  useEffect(() => {
    if (!notifPromos) {
      setPromoNotifs([]);
      return;
    }

    const cached = readPromoCache();
    if (cached) {
      setPromoNotifs(cached);
      return;
    }

    let cancelled = false;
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

    return () => {
      cancelled = true;
    };
  }, [notifPromos]);

  // 2. Muat notifikasi & status baca/hapus + migrasi guest -> user + Realtime instan
  useEffect(() => {
    const epoch = ++sessionEpochRef.current;
    let cancelled = false;
    const supabase = createClient();
    let channel: ReturnType<ReturnType<typeof createClient>["channel"]> | null = null;

    setReady(false);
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
      setDbNotifs((data as OrderFallbackRow[]).map(mapOrderFallbackToEntry));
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

    const applyRealtimeNotif = (raw: unknown) => {
      if (cancelled || sessionEpochRef.current !== epoch) return;
      if (!isDbNotifRow(raw)) return;
      if (raw.user_id !== null && raw.user_id !== userId) return;
      const entry = mapDbRowToEntry(raw);
      setDbNotifs((prev) => upsertEntry(prev, entry));
    };

    const run = async () => {
      if (!userId) {
        dbStateAvailableRef.current = false;
        dbNotifAvailableRef.current = false;

        // Guest: gabungkan state v2 + legacy guest read list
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

        // Ambil broadcast global (user_id IS NULL) jika tabel sudah tersedia
        let broadcastEntries: NotifEntry[] = [];
        try {
          const { data, error } = await supabase
            .from("notifications")
            .select("id, user_id, category, title, body, href, created_at")
            .is("user_id", null)
            .order("created_at", { ascending: false })
            .limit(20);
          if (!error && data) {
            broadcastEntries = (data as DbNotifRow[]).map(mapDbRowToEntry);
          }
        } catch {
          broadcastEntries = [];
        }

        if (cancelled || sessionEpochRef.current !== epoch) return;
        setDbNotifs(broadcastEntries);
        commitStateMap(guestMap);
        setReady(true);
        return;
      }

      // User login / baru selesai daftar: kumpulkan data lokal untuk migrasi carry-over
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

      // Ambil notifications & notification_states secara paralel (anti-flash badge)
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
        for (const row of (statesRes.data ?? []) as DbStateRow[]) {
          resolvedStateMap[row.notif_key] = {
            read_at: row.read_at,
            dismissed_at: row.dismissed_at,
          };
        }

        const carryBatch = stateMapToBatch(carryOver);
        if (carryBatch.length > 0) {
          resolvedStateMap = mergeStateMaps(resolvedStateMap, carryOver, excludeGuestOnly);
          const synced = await persistStatesToDb(supabase, userId, carryBatch, useRpcRef);
          if (synced) {
            removeLocalKey(GUEST_STATE_KEY);
            removeLocalKey(`${LEGACY_READ_PREFIX}guest`);
            removeLocalKey(`${LEGACY_READ_PREFIX}${userId}`);
            removeLocalKey(`${USER_FALLBACK_PREFIX}${userId}`);
          }
        }
      } else if (isMissingRelationError(statesRes.error)) {
        // Fallback jika file SQL belum dijalankan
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
        setDbNotifs(((notifsRes.data ?? []) as DbNotifRow[]).map(mapDbRowToEntry));
      } else if (isMissingRelationError(notifsRes.error)) {
        dbNotifAvailableRef.current = false;
        await loadFallbackOrders(userId);
      } else {
        dbNotifAvailableRef.current = false;
        setDbNotifs([]);
      }

      if (cancelled || sessionEpochRef.current !== epoch) return;
      commitStateMap(resolvedStateMap);
      setReady(true);

      // Subscribe Realtime instan (tanpa setTimeout)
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

  // 3. Sinkronisasi antar-tab guest & tombol Reset Notifikasi di /pengaturan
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

  const persistBatch = useCallback(
    (items: StateBatchItem[]) => {
      if (items.length === 0) return;

      const next: StateMap = { ...stateMapRef.current };
      for (const item of items) {
        const prev = next[item.notif_key];
        next[item.notif_key] = {
          read_at: prev?.read_at ?? item.read_at,
          dismissed_at: prev?.dismissed_at ?? item.dismissed_at,
        };
      }
      commitStateMap(next);

      if (userId) {
        if (dbStateAvailableRef.current) {
          const supabase = createClient();
          void persistStatesToDb(supabase, userId, items, useRpcRef);
        } else {
          writeLocalStateMap(`${USER_FALLBACK_PREFIX}${userId}`, next);
        }
      } else {
        writeLocalStateMap(GUEST_STATE_KEY, next);
      }
    },
    [userId, commitStateMap]
  );

  const items = useMemo<NotifViewItem[]>(() => {
    const mergedMap = new Map<string, NotifEntry>();

    for (const entry of dbNotifs) {
      if (entry.type === "pesanan" && (!userId || !notifOrders)) continue;
      if (entry.type === "promo" && !notifPromos) continue;
      mergedMap.set(entry.key, entry);
    }

    if (notifPromos) {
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
        time: ready ? formatRelativeTime(entry.createdAt, entry.fallbackTime) : entry.fallbackTime,
        href: entry.href,
        sortTime: entry.sortTime,
        read: Boolean(stateMap[entry.key]?.read_at),
      }));
  }, [dbNotifs, promoNotifs, userId, notifOrders, notifPromos, stateMap, ready]);

  const unreadCounts = useMemo<Record<NotifTab, number>>(() => {
    if (!ready) return { semua: 0, pesanan: 0, promo: 0, info: 0 };
    let pesanan = 0;
    let promo = 0;
    let info = 0;
    for (const item of items) {
      if (item.read) continue;
      if (item.type === "pesanan") pesanan += 1;
      else if (item.type === "promo") promo += 1;
      else info += 1;
    }
    return { semua: pesanan + promo + info, pesanan, promo, info };
  }, [items, ready]);

  const readCounts = useMemo<Record<NotifTab, number>>(() => {
    if (!ready) return { semua: 0, pesanan: 0, promo: 0, info: 0 };
    let pesanan = 0;
    let promo = 0;
    let info = 0;
    for (const item of items) {
      if (!item.read) continue;
      if (item.type === "pesanan") pesanan += 1;
      else if (item.type === "promo") promo += 1;
      else info += 1;
    }
    return { semua: pesanan + promo + info, pesanan, promo, info };
  }, [items, ready]);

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
      const targets =
        tab === "semua" ? items : items.filter((item) => item.type === tab);
      const batch = targets
        .filter((item) => !item.read)
        .map((item) => ({
          notif_key: item.key,
          read_at: now,
          dismissed_at: stateMapRef.current[item.key]?.dismissed_at ?? null,
        }));
      persistBatch(batch);
    },
    [items, persistBatch]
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
      const targets =
        tab === "semua" ? items : items.filter((item) => item.type === tab);
      const batch = targets
        .filter((item) => item.read)
        .map((item) => ({
          notif_key: item.key,
          read_at: stateMapRef.current[item.key]?.read_at ?? now,
          dismissed_at: stateMapRef.current[item.key]?.dismissed_at ?? now,
        }));
      persistBatch(batch);
    },
    [items, persistBatch]
  );

  return {
    items,
    ready,
    unreadCount: unreadCounts.semua,
    unreadCounts,
    readCounts,
    markOneRead,
    markTabRead,
    dismissOne,
    clearReadInTab,
  };
}