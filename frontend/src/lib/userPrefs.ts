export type PaymentMethod = "cod" | "qris" | "bank_transfer";
export type PaymentProvider = "dana" | "gopay" | "seabank" | "jago" | "";
export type DeliveryPref = "delivery" | "pickup";
export type ThemePref = "light" | "dark" | "system";

export interface SavedAddress {
  id: string;
  label: string;
  recipient: string;
  phone: string;
  address: string;
  note: string;
  isDefault: boolean;
}

export interface UserPrefs {
  deliveryMethod: DeliveryPref;
  paymentMethod: PaymentMethod;
  paymentProvider: PaymentProvider;
  notifOrders: boolean;
  notifPromos: boolean;
  notifFavorites: boolean;
  notifWhatsapp: boolean;
  theme: ThemePref;
}

export const DEFAULT_PREFS: UserPrefs = {
  deliveryMethod: "delivery",
  paymentMethod: "cod",
  paymentProvider: "",
  notifOrders: true,
  notifPromos: true,
  notifFavorites: true,
  notifWhatsapp: true,
  theme: "system",
};

export const PREFS_UPDATED_EVENT = "wmz:prefs-updated";
export const NOTIF_RESET_EVENT = "wmz:notif-reset";

export const getPrefsKey = (userId?: string | null) =>
  `wmz_prefs_${userId ?? "guest"}`;

export const getAddressesKey = (userId?: string | null) =>
  `wmz_addresses_${userId ?? "guest"}`;

export function readUserPrefs(userId?: string | null): UserPrefs {
  if (typeof window === "undefined") return DEFAULT_PREFS;
  try {
    const raw = localStorage.getItem(getPrefsKey(userId));
    if (!raw) return DEFAULT_PREFS;
    return { ...DEFAULT_PREFS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_PREFS;
  }
}

export function writeUserPrefs(
  userId: string | null | undefined,
  next: UserPrefs
) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(getPrefsKey(userId), JSON.stringify(next));
    window.dispatchEvent(new CustomEvent(PREFS_UPDATED_EVENT));
  } catch {
    // Abaikan jika localStorage diblokir
  }
}

export function readSavedAddresses(userId?: string | null): SavedAddress[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(getAddressesKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function writeSavedAddresses(
  userId: string | null | undefined,
  next: SavedAddress[]
) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(getAddressesKey(userId), JSON.stringify(next));
    window.dispatchEvent(new CustomEvent(PREFS_UPDATED_EVENT));
  } catch {
    // Abaikan
  }
}

export function getDefaultAddress(userId?: string | null): SavedAddress | null {
  const list = readSavedAddresses(userId);
  return list.find((a) => a.isDefault) ?? list[0] ?? null;
}

export function applyThemePref(theme: ThemePref) {
  if (typeof window === "undefined") return;
  const root = document.documentElement;
  if (theme === "dark") {
    root.classList.add("dark");
    localStorage.setItem("theme", "dark");
  } else if (theme === "light") {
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