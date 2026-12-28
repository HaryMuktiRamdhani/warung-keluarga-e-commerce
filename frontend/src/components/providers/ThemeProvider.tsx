"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
} from "react";
import { flushSync } from "react-dom";

export type Theme = "light" | "dark";

export const THEME_STORAGE_KEY = "reefite-theme";
const THEME_META_COLORS: Record<Theme, string> = {
  light: "#FFFFFF",
  dark: "#0F1419",
};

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

type ViewTransitionLike = {
  ready: Promise<void>;
  finished: Promise<void>;
};

type DocumentWithVT = Document & {
  startViewTransition?: (cb: () => void) => ViewTransitionLike;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

function applyDomTheme(nextTheme: Theme) {
  const root = document.documentElement;
  const isDark = nextTheme === "dark";

  root.classList.toggle("dark", isDark);
  root.dataset.theme = nextTheme;
  root.style.colorScheme = nextTheme;

  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute("content", THEME_META_COLORS[nextTheme]);
  }

  try {
    localStorage.setItem(THEME_STORAGE_KEY, nextTheme);
  } catch {
    // ignore storage error
  }
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<Theme>("light");
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    const root = document.documentElement;
    let saved: string | null = null;
    try {
      saved = localStorage.getItem(THEME_STORAGE_KEY);
    } catch {
      saved = null;
    }

    const isDark =
      saved === "dark" ||
      (!saved &&
        (root.classList.contains("dark") ||
          window.matchMedia("(prefers-color-scheme: dark)").matches));

    const initial: Theme = isDark ? "dark" : "light";
    applyDomTheme(initial);
    setThemeState(initial);
    setMounted(true);
  }, []);

  const runTransition = useCallback(
    (nextTheme: Theme, event?: ThemeToggleEvent) => {
      const root = document.documentElement;
      const isCurrentlyDark = root.classList.contains("dark");
      const nextDark = nextTheme === "dark";

      if (nextDark === isCurrentlyDark) {
        applyDomTheme(nextTheme);
        setThemeState(nextTheme);
        return;
      }

      const doc = document as DocumentWithVT;
      const prefersReducedMotion =
        window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

      if (typeof doc.startViewTransition !== "function" || prefersReducedMotion) {
        applyDomTheme(nextTheme);
        setThemeState(nextTheme);
        return;
      }

      // Ambil titik pusat lingkaran dari posisi klik / tombol
      let x = window.innerWidth / 2;
      let y = 32;

      if (event) {
        if (
          typeof event.clientX === "number" &&
          typeof event.clientY === "number" &&
          (event.clientX !== 0 || event.clientY !== 0)
        ) {
          x = event.clientX;
          y = event.clientY;
        } else if (event.currentTarget instanceof Element) {
          const rect = event.currentTarget.getBoundingClientRect();
          x = rect.left + rect.width / 2;
          y = rect.top + rect.height / 2;
        }
      }

      const endRadius = Math.hypot(
        Math.max(x, window.innerWidth - x),
        Math.max(y, window.innerHeight - y)
      );

      const transitionClass = nextDark ? "kf-theme-to-dark" : "kf-theme-to-light";
      root.classList.remove("kf-theme-to-dark", "kf-theme-to-light");
      root.classList.add("kf-theme-animating", transitionClass);

      const transition = doc.startViewTransition(() => {
        applyDomTheme(nextTheme);
        flushSync(() => {
          setThemeState(nextTheme);
        });
      });

      transition.ready
        .then(() => {
          const clipPath = nextDark
            ? [
                `circle(0px at ${x}px ${y}px)`,
                `circle(${endRadius}px at ${x}px ${y}px)`,
              ]
            : [
                `circle(${endRadius}px at ${x}px ${y}px)`,
                `circle(0px at ${x}px ${y}px)`,
              ];

          root.animate(
            { clipPath },
            {
              duration: 520,
              easing: "cubic-bezier(0.22, 1, 0.36, 1)",
              fill: "forwards",
              pseudoElement: nextDark
                ? "::view-transition-new(root)"
                : "::view-transition-old(root)",
            }
          );
        })
        .catch(() => {
          // fallback silent
        });

      transition.finished.finally(() => {
        root.classList.remove(
          "kf-theme-animating",
          "kf-theme-to-dark",
          "kf-theme-to-light"
        );
      });
    },
    []
  );

  const setTheme = useCallback(
    (nextTheme: Theme, event?: ThemeToggleEvent) => {
      runTransition(nextTheme, event);
    },
    [runTransition]
  );

  const toggleTheme = useCallback(
    (event?: ThemeToggleEvent) => {
      const nextDark = !document.documentElement.classList.contains("dark");
      runTransition(nextDark ? "dark" : "light", event);
    },
    [runTransition]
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

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error("useTheme harus dipakai di dalam <ThemeProvider>.");
  }
  return ctx;
}