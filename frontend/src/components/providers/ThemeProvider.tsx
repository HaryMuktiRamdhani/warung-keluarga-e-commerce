"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
} from "react";
import { flushSync } from "react-dom";
import {
  THEME_CHANGE_EVENT,
  THEME_LEGACY_KEYS,
  THEME_META_COLORS,
  THEME_STORAGE_KEY,
  type Theme,
} from "@/lib/theme";

export type { Theme };

export type ThemeToggleEvent =
  | ReactMouseEvent<HTMLElement>
  | MouseEvent
  | {
      clientX?: number;
      clientY?: number;
      currentTarget?: EventTarget | null;
    };

interface ThemeContextValue {
  theme: Theme;
  resolvedTheme: Theme;
  isDark: boolean;
  mounted: boolean;
  setTheme: (nextTheme: Theme, event?: ThemeToggleEvent) => void;
  toggleTheme: (event?: ThemeToggleEvent) => void;
}

interface ThemeProviderProps {
  children: ReactNode;
  defaultTheme?: Theme;
  storageKey?: string;
}

// Tipe lokal agar aman di semua versi TypeScript tanpa bentrok lib.dom.d.ts
interface ViewTransitionLike {
  ready: Promise<void>;
  finished: Promise<void>;
  updateCallbackDone: Promise<void>;
  skipTransition?: () => void;
}

type DocumentWithVT = Document & {
  startViewTransition?: (
    updateCallback: () => void | Promise<void>
  ) => ViewTransitionLike;
};

const TRANSITION_DURATION_MS = 520;
const TRANSITION_EASING = "cubic-bezier(0.22, 1, 0.36, 1)";

const ThemeContext = createContext<ThemeContextValue | null>(null);

function isThemeValue(value: string | null): value is Theme {
  return value === "dark" || value === "light";
}

function readStoredTheme(storageKey: string): Theme | null {
  try {
    const primary = window.localStorage.getItem(storageKey);
    if (isThemeValue(primary)) return primary;

    for (const legacyKey of THEME_LEGACY_KEYS) {
      if (legacyKey === storageKey) continue;
      const legacyVal = window.localStorage.getItem(legacyKey);
      if (isThemeValue(legacyVal)) return legacyVal;
    }
  } catch {
    // Abaikan jika localStorage diblokir (private mode / iframe ketat)
  }
  return null;
}

function getSystemTheme(): Theme {
  if (typeof window === "undefined" || !window.matchMedia) return "light";
  return window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

function applyThemeToDom(
  nextTheme: Theme,
  storageKey: string,
  persist: boolean
) {
  const root = document.documentElement;
  const isDark = nextTheme === "dark";

  root.classList.toggle("dark", isDark);
  root.dataset.theme = nextTheme;
  root.style.colorScheme = nextTheme;

  const themeMeta = document.querySelector<HTMLMetaElement>(
    'meta[name="theme-color"]'
  );
  if (themeMeta) {
    themeMeta.setAttribute("content", THEME_META_COLORS[nextTheme]);
  }

  if (persist) {
    try {
      window.localStorage.setItem(storageKey, nextTheme);
    } catch {
      // Abaikan jika quota penuh atau storage diblokir
    }
  }

  window.dispatchEvent(
    new CustomEvent(THEME_CHANGE_EVENT, {
      detail: { theme: nextTheme, isDark },
    })
  );
}

function getOriginCoordinates(event?: ThemeToggleEvent): {
  x: number;
  y: number;
} {
  let x = window.innerWidth / 2;
  let y = 32;

  if (event) {
    if (
      typeof event.clientX === "number" &&
      typeof event.clientY === "number" &&
      (event.clientX !== 0 || event.clientY !== 0)
    ) {
      return { x: event.clientX, y: event.clientY };
    }

    if (event.currentTarget instanceof Element) {
      const rect = event.currentTarget.getBoundingClientRect();
      if (rect.width > 0 || rect.height > 0) {
        return {
          x: rect.left + rect.width / 2,
          y: rect.top + rect.height / 2,
        };
      }
    }
  }

  // Fallback untuk trigger keyboard / panggilan tanpa argumen event
  const active = document.activeElement;
  if (
    active instanceof Element &&
    active !== document.body &&
    active !== document.documentElement
  ) {
    const rect = active.getBoundingClientRect();
    if (rect.width > 0 || rect.height > 0) {
      return {
        x: rect.left + rect.width / 2,
        y: rect.top + rect.height / 2,
      };
    }
  }

  return { x, y };
}

export function ThemeProvider({
  children,
  defaultTheme = "light",
  storageKey = THEME_STORAGE_KEY,
}: ThemeProviderProps) {
  const [theme, setThemeState] = useState<Theme>(defaultTheme);
  const [mounted, setMounted] = useState(false);

  const transitionTokenRef = useRef(0);
  const activeTransitionRef = useRef<ViewTransitionLike | null>(null);
  const activeAnimationRef = useRef<Animation | null>(null);

  // Sinkronkan state React dengan class <html> yang dipasang THEME_INIT_SCRIPT
  useEffect(() => {
    const root = document.documentElement;
    const stored = readStoredTheme(storageKey);
    const initial: Theme =
      stored ??
      (root.classList.contains("dark")
        ? "dark"
        : root.dataset.theme === "light"
        ? "light"
        : getSystemTheme());

    applyThemeToDom(initial, storageKey, false);
    setThemeState(initial);
    setMounted(true);

    // Sinkronisasi antar tab browser
    const onStorage = (e: StorageEvent) => {
      if (e.key !== storageKey || !isThemeValue(e.newValue)) return;
      applyThemeToDom(e.newValue, storageKey, false);
      setThemeState(e.newValue);
    };

    // Ikuti tema OS jika pengguna belum pernah memilih manual
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onMediaChange = (e: MediaQueryListEvent) => {
      if (readStoredTheme(storageKey) !== null) return;
      const sysTheme: Theme = e.matches ? "dark" : "light";
      applyThemeToDom(sysTheme, storageKey, false);
      setThemeState(sysTheme);
    };

    window.addEventListener("storage", onStorage);
    if (typeof media.addEventListener === "function") {
      media.addEventListener("change", onMediaChange);
    }

    return () => {
      window.removeEventListener("storage", onStorage);
      if (typeof media.removeEventListener === "function") {
        media.removeEventListener("change", onMediaChange);
      }
    };
  }, [storageKey]);

  const runThemeTransition = useCallback(
    (nextTheme: Theme, event?: ThemeToggleEvent) => {
      if (typeof window === "undefined") return;

      const root = document.documentElement;
      const isCurrentlyDark = root.classList.contains("dark");
      const nextDark = nextTheme === "dark";

      // Hindari animasi kosong jika tema tujuan sudah aktif
      if (nextDark === isCurrentlyDark) {
        applyThemeToDom(nextTheme, storageKey, true);
        setThemeState(nextTheme);
        return;
      }

      const prefersReducedMotion =
        window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
      const doc = document as DocumentWithVT;

      if (typeof doc.startViewTransition !== "function" || prefersReducedMotion) {
        applyThemeToDom(nextTheme, storageKey, true);
        setThemeState(nextTheme);
        return;
      }

      // Ambil koordinat secara sinkron sebelum event synthetic React di-reset
      const { x, y } = getOriginCoordinates(event);
      const endRadius =
        Math.hypot(
          Math.max(x, window.innerWidth - x),
          Math.max(y, window.innerHeight - y)
        ) + 1;

      const token = ++transitionTokenRef.current;

      // Bersihkan transisi sebelumnya jika user klik cepat berturut-turut
      if (activeAnimationRef.current) {
        try {
          activeAnimationRef.current.cancel();
        } catch {
          // Abaikan
        }
        activeAnimationRef.current = null;
      }

      if (activeTransitionRef.current?.skipTransition) {
        try {
          activeTransitionRef.current.skipTransition();
        } catch {
          // Abaikan
        }
        activeTransitionRef.current = null;
      }

      const cleanup = () => {
        if (transitionTokenRef.current !== token) return;
        activeAnimationRef.current = null;
        activeTransitionRef.current = null;
        root.classList.remove(
          "kf-theme-animating",
          "kf-theme-to-dark",
          "kf-theme-to-light"
        );
        root.style.removeProperty("--kf-theme-x");
        root.style.removeProperty("--kf-theme-y");
        root.style.removeProperty("--kf-theme-r");
      };

      const transitionClass = nextDark ? "kf-theme-to-dark" : "kf-theme-to-light";
      root.style.setProperty("--kf-theme-x", `${x}px`);
      root.style.setProperty("--kf-theme-y", `${y}px`);
      root.style.setProperty("--kf-theme-r", `${endRadius}px`);
      root.classList.remove("kf-theme-to-dark", "kf-theme-to-light");
      root.classList.add("kf-theme-animating", transitionClass);

      const commitChange = () => {
        applyThemeToDom(nextTheme, storageKey, true);
        flushSync(() => {
          setThemeState(nextTheme);
        });
        void root.offsetHeight;
      };

      let transition: ViewTransitionLike;
      try {
        transition = doc.startViewTransition(commitChange);
      } catch {
        commitChange();
        cleanup();
        return;
      }

      activeTransitionRef.current = transition;
      transition.updateCallbackDone.catch(() => undefined);

      transition.ready
        .then(() => {
          if (transitionTokenRef.current !== token) return;

          const keyframes: Keyframe[] = nextDark
            ? [
                { clipPath: `circle(0px at ${x}px ${y}px)` },
                { clipPath: `circle(${endRadius}px at ${x}px ${y}px)` },
              ]
            : [
                { clipPath: `circle(${endRadius}px at ${x}px ${y}px)` },
                { clipPath: `circle(0px at ${x}px ${y}px)` },
              ];

          try {
            const animation = root.animate(keyframes, {
              duration: TRANSITION_DURATION_MS,
              easing: TRANSITION_EASING,
              fill: "forwards",
              pseudoElement: nextDark
                ? "::view-transition-new(root)"
                : "::view-transition-old(root)",
            });
            activeAnimationRef.current = animation;
          } catch {
            transition.skipTransition?.();
          }
        })
        .catch(() => undefined);

      transition.finished.catch(() => undefined).finally(cleanup);
    },
    [storageKey]
  );

  const setTheme = useCallback(
    (nextTheme: Theme, event?: ThemeToggleEvent) => {
      runThemeTransition(nextTheme, event);
    },
    [runThemeTransition]
  );

  const toggleTheme = useCallback(
    (event?: ThemeToggleEvent) => {
      const isCurrentlyDark = document.documentElement.classList.contains("dark");
      runThemeTransition(isCurrentlyDark ? "light" : "dark", event);
    },
    [runThemeTransition]
  );

  const value = useMemo<ThemeContextValue>(
    () => ({
      theme,
      resolvedTheme: theme,
      isDark: theme === "dark",
      mounted,
      setTheme,
      toggleTheme,
    }),
    [theme, mounted, setTheme, toggleTheme]
  );

  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error("useTheme harus dipanggil di dalam <ThemeProvider>.");
  }
  return ctx;
}