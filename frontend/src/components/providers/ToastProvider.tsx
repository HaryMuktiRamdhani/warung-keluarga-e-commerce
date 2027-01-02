'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  AnimatePresence,
  MotionConfig,
  motion,
  useReducedMotion,
  type PanInfo,
} from 'framer-motion';
import { X } from 'lucide-react';

type ToastType = 'success' | 'error' | 'info' | 'warning';

interface ToastItem {
  id: string;
  type: ToastType;
  message: string;
  duration: number;
  count: number;
  refreshSeq: number;
}

interface ToastContextValue {
  success: (message: string, duration?: number) => void;
  error: (message: string, duration?: number) => void;
  info: (message: string, duration?: number) => void;
  warning: (message: string, duration?: number) => void;
}

const MAX_TOASTS = 3;
const SWIPE_OFFSET_PX = 76;
const SWIPE_VELOCITY_PX = 420;
const RING_RADIUS = 12;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;
const EASE_OUT = [0.22, 1, 0.36, 1] as const;

const DEFAULT_DURATIONS: Record<ToastType, number> = {
  success: 3000,
  error: 4200,
  info: 3000,
  warning: 3600,
};

const TOAST_META: Record<
  ToastType,
  {
    iconColor: string;
    ringColor: string;
    label: string;
  }
> = {
  success: {
    iconColor: 'text-emerald-600 dark:text-emerald-400',
    ringColor: 'text-emerald-500/80 dark:text-emerald-400/80',
    label: 'Berhasil',
  },
  error: {
    iconColor: 'text-rose-600 dark:text-rose-400',
    ringColor: 'text-rose-500/85 dark:text-rose-400/85',
    label: 'Gagal',
  },
  info: {
    iconColor: 'text-sky-600 dark:text-sky-400',
    ringColor: 'text-sky-500/80 dark:text-sky-400/80',
    label: 'Info',
  },
  warning: {
    iconColor: 'text-[#B8890D] dark:text-[#F5C242]',
    ringColor: 'text-[#B8890D]/80 dark:text-[#F5C242]/85',
    label: 'Peringatan',
  },
};

const ToastContext = createContext<ToastContextValue | null>(null);

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast harus dipakai di dalam ToastProvider');
  }
  return ctx;
}

function ToastIcon({ type }: { type: ToastType }) {
  const meta = TOAST_META[type];

  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      aria-hidden="true"
      className={`size-[18px] shrink-0 ${meta.iconColor}`}
    >
      {type === 'success' && (
        <>
          <motion.circle
            cx="10"
            cy="10"
            r="8"
            stroke="currentColor"
            strokeWidth="1.75"
            initial={{ pathLength: 0, opacity: 0.4 }}
            animate={{ pathLength: 1, opacity: 1 }}
            transition={{ duration: 0.28, ease: EASE_OUT }}
          />
          <motion.path
            d="M6.7 10.25L8.95 12.5L13.5 7.75"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 0.24, delay: 0.1, ease: EASE_OUT }}
          />
        </>
      )}

      {type === 'error' && (
        <>
          <motion.circle
            cx="10"
            cy="10"
            r="8"
            stroke="currentColor"
            strokeWidth="1.75"
            initial={{ pathLength: 0, opacity: 0.4 }}
            animate={{ pathLength: 1, opacity: 1 }}
            transition={{ duration: 0.28, ease: EASE_OUT }}
          />
          <motion.path
            d="M7.35 7.35L12.65 12.65"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 0.16, delay: 0.08, ease: EASE_OUT }}
          />
          <motion.path
            d="M12.65 7.35L7.35 12.65"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 0.16, delay: 0.14, ease: EASE_OUT }}
          />
        </>
      )}

      {type === 'warning' && (
        <>
          <motion.path
            d="M8.85 3.65L2.35 15.15C1.84 16.05 2.49 17.15 3.5 17.15H16.5C17.51 17.15 18.16 16.05 17.65 15.15L11.15 3.65C10.64 2.75 9.36 2.75 8.85 3.65Z"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
            initial={{ pathLength: 0, opacity: 0.4 }}
            animate={{ pathLength: 1, opacity: 1 }}
            transition={{ duration: 0.32, ease: EASE_OUT }}
          />
          <motion.path
            d="M10 7.9V11.65"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 0.18, delay: 0.12, ease: EASE_OUT }}
          />
          <motion.circle
            cx="10"
            cy="14.25"
            r="0.95"
            fill="currentColor"
            initial={{ scale: 0, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 0.16, delay: 0.18, ease: EASE_OUT }}
          />
        </>
      )}

      {type === 'info' && (
        <>
          <motion.circle
            cx="10"
            cy="10"
            r="8"
            stroke="currentColor"
            strokeWidth="1.75"
            initial={{ pathLength: 0, opacity: 0.4 }}
            animate={{ pathLength: 1, opacity: 1 }}
            transition={{ duration: 0.28, ease: EASE_OUT }}
          />
          <motion.circle
            cx="10"
            cy="6.6"
            r="0.95"
            fill="currentColor"
            initial={{ scale: 0, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 0.16, delay: 0.1, ease: EASE_OUT }}
          />
          <motion.path
            d="M10 9.6V13.8"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 0.18, delay: 0.14, ease: EASE_OUT }}
          />
        </>
      )}
    </svg>
  );
}

interface ToastCardProps {
  item: ToastItem;
  reducedMotion: boolean;
  onDismiss: (id: string) => void;
}

function ToastCard({ item, reducedMotion, onDismiss }: ToastCardProps) {
  const meta = TOAST_META[item.type];
  const isError = item.type === 'error';

  const [isHovered, setIsHovered] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [isPageHidden, setIsPageHidden] = useState(false);

  const ringCircleRef = useRef<SVGCircleElement | null>(null);
  const remainingRef = useRef(item.duration);
  const lastTickRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dismissedRef = useRef(false);
  const prevRefreshRef = useRef(item.refreshSeq);

  const isPaused = isHovered || isFocused || isDragging || isPageHidden;

  useEffect(() => {
    const syncVisibility = () => {
      setIsPageHidden(document.visibilityState === 'hidden');
    };
    syncVisibility();
    document.addEventListener('visibilitychange', syncVisibility);
    return () => {
      document.removeEventListener('visibilitychange', syncVisibility);
    };
  }, []);

  const handleDismiss = useCallback(() => {
    if (dismissedRef.current) return;
    dismissedRef.current = true;
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    onDismiss(item.id);
  }, [item.id, onDismiss]);

  useEffect(() => {
    if (prevRefreshRef.current !== item.refreshSeq) {
      prevRefreshRef.current = item.refreshSeq;
      remainingRef.current = item.duration;
      dismissedRef.current = false;
      if (ringCircleRef.current) {
        ringCircleRef.current.style.strokeDashoffset = '0';
      }
    }

    if (dismissedRef.current) return;

    if (isPaused) {
      lastTickRef.current = null;
      return;
    }

    if (reducedMotion) {
      const start = performance.now();
      timeoutRef.current = setTimeout(() => {
        if (!dismissedRef.current) {
          dismissedRef.current = true;
          onDismiss(item.id);
        }
      }, Math.max(0, remainingRef.current));

      return () => {
        if (timeoutRef.current) {
          clearTimeout(timeoutRef.current);
          timeoutRef.current = null;
        }
        remainingRef.current = Math.max(
          0,
          remainingRef.current - (performance.now() - start),
        );
      };
    }

    lastTickRef.current = performance.now();

    const step = (now: number) => {
      const last = lastTickRef.current ?? now;
      const delta = Math.max(0, now - last);
      lastTickRef.current = now;

      const nextRemaining = Math.max(0, remainingRef.current - delta);
      remainingRef.current = nextRemaining;

      if (ringCircleRef.current) {
        const progress = item.duration > 0 ? 1 - nextRemaining / item.duration : 1;
        ringCircleRef.current.style.strokeDashoffset = String(
          progress * RING_CIRCUMFERENCE,
        );
      }

      if (nextRemaining <= 0) {
        if (!dismissedRef.current) {
          dismissedRef.current = true;
          onDismiss(item.id);
        }
        return;
      }

      rafRef.current = window.requestAnimationFrame(step);
    };

    rafRef.current = window.requestAnimationFrame(step);

    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      lastTickRef.current = null;
    };
  }, [isPaused, item.duration, item.id, item.refreshSeq, onDismiss, reducedMotion]);

  function handleDragEnd(_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) {
    setIsDragging(false);
    if (
      Math.abs(info.offset.x) > SWIPE_OFFSET_PX ||
      Math.abs(info.velocity.x) > SWIPE_VELOCITY_PX
    ) {
      handleDismiss();
    }
  }

  return (
    <motion.div
      layout="position"
      initial={{ opacity: 0, y: 14, scale: 0.94 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{
        opacity: 0,
        scale: 0.94,
        transition: { duration: 0.16, ease: EASE_OUT },
      }}
      transition={{
        layout: { type: 'spring', stiffness: 460, damping: 36 },
        duration: 0.24,
        ease: EASE_OUT,
      }}
      drag="x"
      dragDirectionLock
      dragSnapToOrigin
      dragElastic={0.45}
      dragMomentum={false}
      onDragStart={() => setIsDragging(true)}
      onDragEnd={handleDragEnd}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onFocusCapture={() => setIsFocused(true)}
      onBlurCapture={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          setIsFocused(false);
        }
      }}
      whileHover={{ y: -2 }}
      role={isError ? 'alert' : 'status'}
      aria-live={isError ? 'assertive' : 'polite'}
      className="pointer-events-auto flex w-fit max-w-full cursor-grab touch-pan-y select-none items-center gap-2.5 rounded-[20px] border border-black/[0.08] bg-white py-2 pl-3 pr-2 shadow-[0_10px_28px_-10px_rgba(20,26,33,0.16),0_2px_6px_-2px_rgba(20,26,33,0.06)] active:cursor-grabbing sm:max-w-[360px] dark:border-white/[0.1] dark:bg-[#141B22] dark:shadow-[0_14px_34px_-10px_rgba(0,0,0,0.6),0_2px_8px_-2px_rgba(0,0,0,0.35)]"
    >
      <ToastIcon key={`${item.type}-${item.refreshSeq}`} type={item.type} />

      <p className="min-w-0 flex-1 break-words text-[13px] font-medium leading-[1.35] text-[#141A21] dark:text-white">
        <span className="sr-only">{meta.label}: </span>
        {item.message}
      </p>

      {item.count > 1 && (
        <motion.span
          key={item.count}
          initial={{ scale: 0.72, opacity: 0.4 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 520, damping: 28 }}
          aria-hidden="true"
          className="shrink-0 font-mono text-[11px] font-semibold tabular-nums text-slate-400 dark:text-slate-500"
        >
          ×{item.count}
        </motion.span>
      )}

      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          handleDismiss();
        }}
        aria-label="Tutup notifikasi"
        className="relative flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-full text-slate-400 transition-[background-color,color,transform] duration-150 hover:bg-black/[0.05] hover:text-[#141A21] active:scale-90 dark:text-slate-500 dark:hover:bg-white/[0.08] dark:hover:text-white"
      >
        <svg
          viewBox="0 0 28 28"
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 size-7 -rotate-90"
        >
          <circle
            cx="14"
            cy="14"
            r={RING_RADIUS}
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            className="text-black/[0.08] dark:text-white/[0.1]"
          />
          <circle
            ref={ringCircleRef}
            cx="14"
            cy="14"
            r={RING_RADIUS}
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeDasharray={RING_CIRCUMFERENCE}
            strokeDashoffset={0}
            className={`${meta.ringColor} transition-opacity duration-200 ${
              isPaused ? 'opacity-45' : 'opacity-100'
            }`}
          />
        </svg>
        <X className="relative z-10 size-3" strokeWidth={2.25} />
      </button>
    </motion.div>
  );
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const seqRef = useRef(0);
  const reducedMotion = Boolean(useReducedMotion());

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const push = useCallback((type: ToastType, message: string, duration?: number) => {
    const normalized = (message ?? '').trim();
    if (!normalized) return;

    const resolvedDuration =
      typeof duration === 'number' && Number.isFinite(duration) && duration > 0
        ? duration
        : DEFAULT_DURATIONS[type];

    setToasts((prev) => {
      const existingIndex = prev.findIndex((t) => t.message === normalized);
      if (existingIndex !== -1) {
        const existing = prev[existingIndex];
        if (!existing) return prev;
        const updated: ToastItem = {
          ...existing,
          type,
          duration: resolvedDuration,
          count: existing.type === type ? existing.count + 1 : 1,
          refreshSeq: existing.refreshSeq + 1,
        };
        const rest = prev.filter((_, idx) => idx !== existingIndex);
        return [...rest, updated];
      }

      seqRef.current += 1;
      const nextItem: ToastItem = {
        id: `toast-${seqRef.current}`,
        type,
        message: normalized,
        duration: resolvedDuration,
        count: 1,
        refreshSeq: 1,
      };
      return [...prev, nextItem].slice(-MAX_TOASTS);
    });
  }, []);

  const value = useMemo<ToastContextValue>(
    () => ({
      success: (msg, dur) => push('success', msg, dur),
      error: (msg, dur) => push('error', msg, dur),
      info: (msg, dur) => push('info', msg, dur),
      warning: (msg, dur) => push('warning', msg, dur),
    }),
    [push],
  );

  return (
    <ToastContext.Provider value={value}>
      {children}

      <MotionConfig reducedMotion="user">
        <div
          role="region"
          aria-label="Notifikasi"
          className="pointer-events-none fixed inset-x-4 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-[70] flex flex-col items-center gap-2 sm:inset-x-auto sm:bottom-6 sm:right-24 sm:items-end"
        >
          <AnimatePresence initial={false} mode="popLayout">
            {toasts.map((item) => (
              <ToastCard
                key={item.id}
                item={item}
                reducedMotion={reducedMotion}
                onDismiss={dismiss}
              />
            ))}
          </AnimatePresence>
        </div>
      </MotionConfig>
    </ToastContext.Provider>
  );
}