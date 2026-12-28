export type Theme = "light" | "dark";

export const THEME_STORAGE_KEY = "reefite-theme";

// Fallback agar preferensi lama pengguna tidak langsung hilang saat migrasi
export const THEME_LEGACY_KEYS = [
  "theme",
  "wmz-theme",
  "wmz_theme",
  "kostflow-theme",
] as const;

export const THEME_CHANGE_EVENT = "reefite-theme-changed";

export const THEME_META_COLORS: Record<Theme, string> = {
  light: "#f8fafc",
  dark: "#0b0f14",
};

/**
 * Skrip sinkron sebelum paint pertama di <head> untuk mencegah FOUC
 * (flash of unstyled/wrong theme) saat reload halaman.
 */
export const THEME_INIT_SCRIPT = `(function(){try{var k=${JSON.stringify(
  THEME_STORAGE_KEY
)};var legacy=${JSON.stringify(
  THEME_LEGACY_KEYS
)};var s=localStorage.getItem(k);if(s!=="dark"&&s!=="light"){for(var i=0;i<legacy.length;i++){var v=localStorage.getItem(legacy[i]);if(v==="dark"||v==="light"){s=v;break;}}}var d=s==="dark"?true:s==="light"?false:window.matchMedia("(prefers-color-scheme: dark)").matches;var r=document.documentElement;r.classList.toggle("dark",d);r.dataset.theme=d?"dark":"light";r.style.colorScheme=d?"dark":"light";var m=document.querySelector('meta[name="theme-color"]');if(m){m.setAttribute("content",d?${JSON.stringify(
  THEME_META_COLORS.dark
)}:${JSON.stringify(THEME_META_COLORS.light)});}}catch(e){}})();`;