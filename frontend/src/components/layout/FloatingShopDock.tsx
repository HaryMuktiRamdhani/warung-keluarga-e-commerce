'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { ArrowRight, ArrowUp, ShoppingCart } from 'lucide-react';
import { useCart } from '@/components/providers/CartProvider';
import { formatRupiah } from '@/lib/format';
import { BRAND_NAME, site, waLink } from '@/lib/site';

export interface FloatingShopDockProps {
  /** Link WhatsApp kustom opsional (default memakai waLink dari @/lib/site). */
  whatsappHref?: string;
  /** Pesan awal saat user menekan tombol WhatsApp. */
  whatsappMessage?: string;
  /** Jarak scroll (px) sebelum tombol kembali ke atas muncul. */
  backToTopThreshold?: number;
  /** Prefiks route tempat bar checkout disembunyikan. */
  hideCartBarRoutes?: readonly string[];
  /** Prefiks route tempat seluruh dock (Back-to-Top, WA, & bar checkout) disembunyikan. */
  hideDockRoutes?: readonly string[];
}

const DEFAULT_HIDE_CART_ROUTES: readonly string[] = [
  '/cart',
  '/keranjang',
  '/checkout',
  '/login',
  '/register',
  '/daftar',
  '/admin',
];

const DEFAULT_HIDE_DOCK_ROUTES: readonly string[] = [
  '/login',
  '/register',
  '/daftar',
  '/admin',
];

function matchesRoutePrefix(pathname: string, prefixes: readonly string[]): boolean {
  return prefixes.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

function WhatsAppIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d="M20.52 3.48A11.86 11.86 0 0 0 12.06 0C5.5 0 .16 5.34.16 11.9c0 2.1.55 4.15 1.59 5.95L0 24l6.33-1.66a11.86 11.86 0 0 0 5.73 1.46h.01c6.56 0 11.9-5.34 11.9-11.9 0-3.18-1.24-6.17-3.45-8.42ZM12.07 21.8h-.01a9.87 9.87 0 0 1-5.03-1.38l-.36-.21-3.76.98 1-3.66-.24-.38a9.86 9.86 0 0 1-1.51-5.25c0-5.45 4.44-9.89 9.9-9.89 2.64 0 5.12 1.03 6.99 2.9a9.82 9.82 0 0 1 2.9 7c0 5.45-4.44 9.89-9.88 9.89Zm5.42-7.4c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.16-.17.2-.35.22-.65.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.21 3.08c.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.63.71.22 1.36.19 1.87.12.57-.09 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.41-.07-.13-.27-.2-.57-.35Z" />
    </svg>
  );
}

export function FloatingShopDock({
  whatsappHref,
  whatsappMessage = `Halo ${BRAND_NAME}, saya mau tanya atau pesan barang.`,
  backToTopThreshold = 320,
  hideCartBarRoutes = DEFAULT_HIDE_CART_ROUTES,
  hideDockRoutes = DEFAULT_HIDE_DOCK_ROUTES,
}: FloatingShopDockProps) {
  const pathname = usePathname() ?? '';
  const { items, count, total } = useCart();
  const [mounted, setMounted] = useState(false);
  const [showBackToTop, setShowBackToTop] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    const handleScroll = () => {
      setShowBackToTop(window.scrollY > backToTopThreshold);
    };
    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, [backToTopThreshold]);

  const waHref = useMemo(() => {
    const customHref = whatsappHref?.trim();
    if (customHref) return customHref;

    const digits = (site.whatsapp ?? '').replace(/\D/g, '');
    if (digits.length < 8) return null;

    return waLink(whatsappMessage);
  }, [whatsappHref, whatsappMessage]);

  const scrollToTop = () => {
    const prefersReducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)',
    ).matches;
    window.scrollTo({
      top: 0,
      behavior: prefersReducedMotion ? 'auto' : 'smooth',
    });
  };

  // Hindari hydration mismatch SSR & sembunyikan di route auth/admin
  if (!mounted || matchesRoutePrefix(pathname, hideDockRoutes)) {
    return null;
  }

  const showCartBar =
    items.length > 0 && count > 0 && !matchesRoutePrefix(pathname, hideCartBarRoutes);
  const showWhatsApp = Boolean(waHref);
  const showRightActions = showWhatsApp || showBackToTop;

  if (!showCartBar && !showRightActions) {
    return null;
  }

  return (
    <MotionConfig reducedMotion="user">
      {/*
        Satu wadah fixed untuk Back-to-Top, WhatsApp, dan bar checkout:
        - Mobile & tablet (< lg): disusun vertikal sehingga urutannya selalu
          Back-to-Top -> WhatsApp -> Bar Checkout dan tidak bisa saling menimpa.
        - Desktop (>= lg): bar checkout terpusat (max-w-lg), tumpukan
          Back-to-Top -> WhatsApp menempel rapi di pojok kanan bawah.
      */}
      <div className="pointer-events-none fixed inset-x-0 bottom-[max(92px,calc(76px+env(safe-area-inset-bottom)))] z-40 px-4 lg:bottom-6 lg:px-6">
        <div className="mx-auto flex w-full max-w-7xl flex-col items-end gap-3 lg:relative lg:block lg:min-h-[52px]">
          {showRightActions && (
            <motion.div
              layout="position"
              transition={{ type: 'spring', stiffness: 420, damping: 34 }}
              className={`flex flex-col items-center gap-2.5 lg:absolute lg:right-0 ${
                showCartBar ? 'lg:bottom-1' : 'lg:bottom-0'
              }`}
            >
              <AnimatePresence>
                {showBackToTop && (
                  <motion.button
                    key="global-back-to-top"
                    type="button"
                    onClick={scrollToTop}
                    aria-label="Kembali ke atas"
                    title="Kembali ke atas"
                    initial={{ opacity: 0, scale: 0.75, y: 10 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.75, y: 10 }}
                    whileHover={{ scale: 1.06 }}
                    whileTap={{ scale: 0.94 }}
                    transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                    className="pointer-events-auto grid size-11 shrink-0 cursor-pointer place-items-center rounded-full border border-black/[0.1] bg-white/95 text-[#141A21] shadow-[0_8px_22px_-6px_rgba(0,0,0,0.22)] backdrop-blur-md transition-colors duration-200 hover:border-[#F5C242] hover:bg-[#F5C242] dark:border-white/[0.14] dark:bg-[#19212C]/95 dark:text-white dark:shadow-[0_10px_26px_-6px_rgba(0,0,0,0.55)] dark:hover:border-[#F5C242] dark:hover:bg-[#F5C242] dark:hover:text-[#141A21]"
                  >
                    <ArrowUp className="size-4.5" />
                  </motion.button>
                )}
              </AnimatePresence>

              {showWhatsApp && waHref && (
                <motion.a
                  href={waHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`Chat WhatsApp ${BRAND_NAME}`}
                  title={`Chat WhatsApp ${BRAND_NAME}`}
                  initial={{ opacity: 0, scale: 0.85 }}
                  animate={{ opacity: 1, scale: 1 }}
                  whileHover={{ scale: 1.06 }}
                  whileTap={{ scale: 0.94 }}
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  className="pointer-events-auto grid size-12 shrink-0 place-items-center rounded-full bg-[#25D366] text-white shadow-[0_10px_24px_-6px_rgba(37,211,102,0.55)] ring-2 ring-white/25 transition-colors duration-200 hover:bg-[#22C35E] lg:size-13"
                >
                  <WhatsAppIcon className="size-6 lg:size-6.5" />
                </motion.a>
              )}
            </motion.div>
          )}

          <AnimatePresence>
            {showCartBar && (
              <motion.div
                key="global-mini-cart-bar"
                initial={{ opacity: 0, y: 24, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 20, scale: 0.96 }}
                transition={{ type: 'spring', stiffness: 400, damping: 30 }}
                className="pointer-events-auto w-full lg:mx-auto lg:max-w-lg"
              >
                <div
                  role="region"
                  aria-label="Ringkasan keranjang belanja"
                  className="flex items-center justify-between gap-3 rounded-full border border-black/[0.1] bg-white/95 p-2 pl-2.5 text-[#141A21] shadow-[0_14px_34px_-10px_rgba(20,26,33,0.18),0_2px_8px_-2px_rgba(20,26,33,0.08)] backdrop-blur-md transition-colors duration-200 dark:border-white/[0.14] dark:bg-[#19212C]/95 dark:text-white dark:shadow-[0_18px_50px_-14px_rgba(0,0,0,0.55)] sm:pl-3"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div
                      data-cart-target-fallback="true"
                      className="relative flex size-10 shrink-0 items-center justify-center rounded-full bg-black/[0.05] text-[#141A21] transition-colors duration-200 dark:bg-white/10 dark:text-white"
                    >
                      <ShoppingCart className="size-4.5" />
                      <span
                        data-cart-badge="true"
                        className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#F5C242] px-1 font-mono text-[10px] font-bold leading-none tabular-nums text-[#141A21] ring-2 ring-white transition-colors duration-200 dark:ring-[#19212C]"
                      >
                        {count > 99 ? '99+' : count}
                      </span>
                    </div>

                    <div className="min-w-0">
                      <p className="truncate text-[11px] font-medium text-slate-600 transition-colors duration-200 dark:text-slate-300">
                        {count} barang di keranjang
                      </p>
                      <p className="truncate font-mono text-sm font-bold leading-tight tabular-nums text-[#141A21] transition-colors duration-200 dark:text-white sm:text-[15px]">
                        {formatRupiah(total)}
                      </p>
                    </div>
                  </div>

                  <Link
                    href="/cart"
                    className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-[#F5C242] px-4 py-2.5 text-xs font-bold text-[#141A21] shadow-xs transition duration-200 hover:bg-[#E8B32E] active:scale-[0.97] sm:px-5 sm:text-sm"
                  >
                    Checkout
                    <ArrowRight className="size-4" />
                  </Link>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </MotionConfig>
  );
}