'use client';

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
} from 'react';
import { flushSync } from 'react-dom';

export type Theme = 'light' | 'dark';

export const THEME_STORAGE_KEY = 'reefite-theme';
const LEGACY_THEME_KEYS = ['theme', 'wmz-theme', 'wmz_theme', 'kostflow-theme'] as const;

const THEME_META_COLORS: Record<Theme, string> = {
  light: '#FFFFFF',
  dark: '#0F1419',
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
  skipTransition?: () => void;
};

type DocumentWithVT = Document & {
  startViewTransition?: (cb: () => void) => ViewTransitionLike;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

function readStoredTheme(): { theme: Theme | null; fromLegacy: boolean } {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'dark' || saved === 'light') {
      return { theme: saved, fromLegacy: false };
    }
    for (const key of LEGACY_THEME_KEYS) {
      const legacy = localStorage.getItem(key);
      if (legacy === 'dark' || legacy === 'light') {
        return { theme: legacy, fromLegacy: true };
      }
    }
  } catch {
    // Abaikan jika localStorage tidak tersedia.
  }
  return { theme: null, fromLegacy: false };
}

function applyDomTheme(nextTheme: Theme, persist = true) {
  const root = document.documentElement;
  const isDark = nextTheme === 'dark';

  root.classList.toggle('dark', isDark);
  root.dataset.theme = nextTheme;
  root.style.colorScheme = nextTheme;

  const metas = document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]');
  metas.forEach((meta) => {
    meta.setAttribute('content', THEME_META_COLORS[nextTheme]);
  });

  if (persist) {
    try {
      localStorage.setItem(THEME_STORAGE_KEY, nextTheme);
    } catch {
      // Abaikan jika localStorage tidak tersedia.
    }
  }
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<Theme>('light');
  const [mounted, setMounted] = useState(false);

  const transitionIdRef = useRef(0);
  const activeTransitionRef = useRef<ViewTransitionLike | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    const { theme: savedTheme, fromLegacy } = readStoredTheme();

    const isDark =
      savedTheme === 'dark'
        ? true
        : savedTheme === 'light'
          ? false
          : root.classList.contains('dark') ||
            window.matchMedia('(prefers-color-scheme: dark)').matches;

    const initial: Theme = isDark ? 'dark' : 'light';
    applyDomTheme(initial, fromLegacy);
    setThemeState(initial);
    setMounted(true);

    const handleStorage = (event: StorageEvent) => {
      if (event.key !== THEME_STORAGE_KEY) return;
      if (event.newValue !== 'dark' && event.newValue !== 'light') return;
      applyDomTheme(event.newValue, false);
      setThemeState(event.newValue);
    };

    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener('storage', handleStorage);
      try {
        activeTransitionRef.current?.skipTransition?.();
      } catch {
        // Abaikan jika transisi sudah selesai.
      }
      activeTransitionRef.current = null;
      document.documentElement.classList.remove(
        'kf-theme-animating',
        'kf-theme-to-dark',
        'kf-theme-to-light',
      );
    };
  }, []);

  const runTransition = useCallback((nextTheme: Theme, event?: ThemeToggleEvent) => {
    const root = document.documentElement;
    const isCurrentlyDark = root.classList.contains('dark');
    const nextDark = nextTheme === 'dark';

    if (nextDark === isCurrentlyDark) {
      applyDomTheme(nextTheme, true);
      setThemeState(nextTheme);
      return;
    }

    const doc = document as DocumentWithVT;
    const prefersReducedMotion =
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

    if (typeof doc.startViewTransition !== 'function' || prefersReducedMotion) {
      applyDomTheme(nextTheme, true);
      setThemeState(nextTheme);
      return;
    }

    // Ambil titik pusat lingkaran dari posisi klik atau bounding box tombol (fallback keyboard)
    let x = window.innerWidth / 2;
    let y = 32;

    if (event) {
      if (
        typeof event.clientX === 'number' &&
        typeof event.clientY === 'number' &&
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
      Math.max(y, window.innerHeight - y),
    );

    if (activeTransitionRef.current) {
      try {
        activeTransitionRef.current.skipTransition?.();
      } catch {
        // Abaikan jika transisi lama sudah selesai.
      }
      activeTransitionRef.current = null;
    }

    const currentId = ++transitionIdRef.current;
    const transitionClass = nextDark ? 'kf-theme-to-dark' : 'kf-theme-to-light';
    root.classList.remove('kf-theme-to-dark', 'kf-theme-to-light');
    root.classList.add('kf-theme-animating', transitionClass);

    let transition: ViewTransitionLike;
    try {
      transition = doc.startViewTransition(() => {
        applyDomTheme(nextTheme, true);
        flushSync(() => {
          setThemeState(nextTheme);
        });
      });
    } catch {
      applyDomTheme(nextTheme, true);
      setThemeState(nextTheme);
      if (transitionIdRef.current === currentId) {
        root.classList.remove('kf-theme-animating', 'kf-theme-to-dark', 'kf-theme-to-light');
      }
      return;
    }

    activeTransitionRef.current = transition;

    transition.ready
      .then(() => {
        if (transitionIdRef.current !== currentId) return;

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
            easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
            fill: 'forwards',
            pseudoElement: nextDark
              ? '::view-transition-new(root)'
              : '::view-transition-old(root)',
          },
        );
      })
      .catch(() => {
        // Fallback senyap bila browser membatalkan animasi pseudo-element.
      });

    transition.finished
      .catch(() => {
        // Abaikan AbortError ketika digantikan transisi berikutnya.
      })
      .finally(() => {
        if (transitionIdRef.current !== currentId) return;
        activeTransitionRef.current = null;
        root.classList.remove('kf-theme-animating', 'kf-theme-to-dark', 'kf-theme-to-light');
      });
  }, []);

  const setTheme = useCallback(
    (nextTheme: Theme, event?: ThemeToggleEvent) => {
      runTransition(nextTheme, event);
    },
    [runTransition],
  );

  const toggleTheme = useCallback(
    (event?: ThemeToggleEvent) => {
      const nextDark = !document.documentElement.classList.contains('dark');
      runTransition(nextDark ? 'dark' : 'light', event);
    },
    [runTransition],
  );

  const value = useMemo<ThemeContextValue>(
    () => ({
      theme,
      resolvedTheme: theme,
      isDark: theme === 'dark',
      mounted,
      setTheme,
      toggleTheme,
    }),
    [theme, mounted, setTheme, toggleTheme],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme harus dipakai di dalam <ThemeProvider>.');
  }
  return ctx;
}