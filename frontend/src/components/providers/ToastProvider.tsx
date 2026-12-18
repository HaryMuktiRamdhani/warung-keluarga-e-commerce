"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  CheckCircle2,
  Info,
  X,
  XCircle,
} from "lucide-react";

type ToastType = "success" | "error" | "info" | "warning";

interface ToastItem {
  id: string;
  type: ToastType;
  message: string;
  duration: number;
}

interface ToastContextValue {
  success: (message: string, duration?: number) => void;
  error: (message: string, duration?: number) => void;
  info: (message: string, duration?: number) => void;
  warning: (message: string, duration?: number) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error("useToast harus dipakai di dalam ToastProvider");
  }
  return ctx;
}

const TOAST_STYLES: Record<
  ToastType,
  {
    icon: typeof CheckCircle2;
    accent: string;
    iconWrap: string;
    bar: string;
  }
> = {
  success: {
    icon: CheckCircle2,
    accent: "border-l-emerald-500",
    iconWrap: "bg-emerald-500/15 text-emerald-500",
    bar: "bg-emerald-500",
  },
  error: {
    icon: XCircle,
    accent: "border-l-rose-500",
    iconWrap: "bg-rose-500/15 text-rose-500",
    bar: "bg-rose-500",
  },
  info: {
    icon: Info,
    accent: "border-l-sky-500",
    iconWrap: "bg-sky-500/15 text-sky-500",
    bar: "bg-sky-500",
  },
  warning: {
    icon: AlertTriangle,
    accent: "border-l-amber-500",
    iconWrap: "bg-amber-500/15 text-amber-500",
    bar: "bg-amber-500",
  },
};

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const timersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
    if (timersRef.current[id]) {
      clearTimeout(timersRef.current[id]);
      delete timersRef.current[id];
    }
  }, []);

  const push = useCallback(
    (type: ToastType, message: string, duration = 3000) => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

      setToasts((prev) => {
        // Cegah duplikat pesan yang sama berturut-turut
        const filtered = prev.filter((t) => t.message !== message);
        // Batasi maksimal 2 toast agar tidak menumpuk di layar
        const next = [...filtered, { id, type, message, duration }];
        return next.slice(-2);
      });

      timersRef.current[id] = setTimeout(() => {
        dismiss(id);
      }, duration);
    },
    [dismiss]
  );

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      Object.values(timers).forEach(clearTimeout);
    };
  }, []);

  const value = useMemo<ToastContextValue>(
    () => ({
      success: (msg, dur) => push("success", msg, dur),
      error: (msg, dur) => push("error", msg, dur ?? 4000),
      info: (msg, dur) => push("info", msg, dur),
      warning: (msg, dur) => push("warning", msg, dur ?? 3500),
    }),
    [push]
  );

  return (
    <ToastContext.Provider value={value}>
      {children}

      {/* Container Toast:
          - Mobile: tengah bawah (di atas tombol bawah/aman dari navbar)
          - Desktop: kanan bawah, digeser ke kiri tombol WhatsApp (sm:right-24) */}
      <div
        aria-live="polite"
        aria-atomic="true"
        className="pointer-events-none fixed inset-x-4 bottom-20 z-60 flex flex-col items-center gap-2 sm:inset-x-auto sm:bottom-6 sm:right-24 sm:items-end"
      >
        <AnimatePresence initial={false}>
          {toasts.map((t) => {
            const style = TOAST_STYLES[t.type];
            const Icon = style.icon;
            return (
              <motion.div
                key={t.id}
                layout
                initial={{ opacity: 0, y: 18, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 12, scale: 0.95 }}
                transition={{ duration: 0.2, ease: "easeOut" }}
                role="status"
                className={`pointer-events-auto relative flex w-full max-w-sm items-center gap-3 overflow-hidden rounded-xl border border-line border-l-4 bg-surface/95 px-3.5 py-3 shadow-soft-lg backdrop-blur-md sm:w-auto sm:min-w-72 ${style.accent}`}
              >
                <span
                  className={`grid size-8 shrink-0 place-items-center rounded-lg ${style.iconWrap}`}
                >
                  <Icon className="size-4.5" />
                </span>

                <p className="flex-1 text-xs font-medium leading-snug text-warung-ink sm:text-[13px]">
                  {t.message}
                </p>

                <button
                  type="button"
                  onClick={() => dismiss(t.id)}
                  aria-label="Tutup notifikasi"
                  className="grid size-7 shrink-0 cursor-pointer place-items-center rounded-lg text-warung-gray transition hover:bg-black/5 hover:text-warung-ink dark:hover:bg-white/10"
                >
                  <X className="size-3.5" />
                </button>

                {/* Progress bar otomatis */}
                <motion.span
                  initial={{ scaleX: 1 }}
                  animate={{ scaleX: 0 }}
                  transition={{ duration: t.duration / 1000, ease: "linear" }}
                  className={`absolute bottom-0 left-0 h-0.5 w-full origin-left opacity-70 ${style.bar}`}
                />
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}