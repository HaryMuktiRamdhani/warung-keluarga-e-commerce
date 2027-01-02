'use client';

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ComponentType,
  type ReactNode,
} from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import {
  AlertCircle,
  ArrowUpRight,
  ChevronDown,
  ClipboardCheck,
  ClipboardList,
  CreditCard,
  Fuel,
  History,
  Images,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  MessageSquarePlus,
  PackageMinus,
  PackagePlus,
  ShoppingBag,
  Star,
  TicketPercent,
  Truck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { site } from '@/lib/site';
import { ThemeToggle } from '@/components/ui/ThemeToggle';

type NavIcon = ComponentType<{ className?: string; strokeWidth?: number }>;

type NavItem = {
  href: string;
  label: string;
  icon: NavIcon;
};

type NavGroup = {
  id: string;
  label: string;
  items: NavItem[];
};

const EASE_OUT = [0.22, 1, 0.36, 1] as const;

const NAV_GROUPS: NavGroup[] = [
  {
    id: 'transaksi',
    label: 'Transaksi & Pelanggan',
    items: [
      { href: '/orders', label: 'Pesanan', icon: ClipboardList },
      { href: '/riwayat-pesanan', label: 'Riwayat Pesanan', icon: History },
      { href: '/riwayat-pembayaran', label: 'Riwayat Pembayaran', icon: CreditCard },
      { href: '/ulasan', label: 'Ulasan Pembeli', icon: Star },
      { href: '/customers', label: 'Customer', icon: Users },
    ],
  },
  {
    id: 'katalog',
    label: 'Katalog & Promosi',
    items: [
      { href: '/products', label: 'Produk Warung', icon: ShoppingBag },
      { href: '/request-barang', label: 'Request Barang', icon: MessageSquarePlus },
      { href: '/bbm', label: 'BBM Eceran', icon: Fuel },
      { href: '/promos', label: 'Promo & Kupon', icon: TicketPercent },
      { href: '/galeri', label: 'Galeri Warung', icon: Images },
    ],
  },
  {
    id: 'stok',
    label: 'Stok & Supplier',
    items: [
      { href: '/suppliers', label: 'Data Supplier', icon: Truck },
      { href: '/stock-in', label: 'Barang Masuk', icon: PackagePlus },
      { href: '/stock-out', label: 'Barang Keluar', icon: PackageMinus },
      { href: '/stock-opname', label: 'Stok Opname', icon: ClipboardCheck },
    ],
  },
  {
    id: 'pengaturan',
    label: 'Pengaturan',
    items: [{ href: '/pembayaran-ongkir', label: 'Pembayaran & Ongkir', icon: Wallet }],
  },
];

function getInitials(name: string): string {
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean);
  const first = parts[0] ?? '';
  const second = parts[1] ?? '';
  if (!first) return 'A';
  if (!second) return first.slice(0, 2).toUpperCase();
  return `${first.charAt(0)}${second.charAt(0)}`.toUpperCase();
}

function buildRoute(slug: string, href: string): string {
  const normalizedHref = href.startsWith('/') ? href : `/${href}`;
  return slug ? `/${slug}${normalizedHref}` : normalizedHref;
}

function isRouteActive(pathname: string, slug: string, href: string): boolean {
  const target = buildRoute(slug, href);
  return pathname === target || pathname.startsWith(`${target}/`);
}

interface SidebarContentProps {
  scope: 'desktop' | 'mobile';
  layoutIdBase: string;
  slug: string;
  brandName: string;
  adminName: string;
  pathname: string;
  isDashboard: boolean;
  activeGroupId: string | null;
  openGroups: Record<string, boolean>;
  loggingOut: boolean;
  onToggleGroup: (id: string) => void;
  onRequestLogout: () => void;
  onNavigate?: () => void;
  onCloseMobile?: () => void;
}

function SidebarContent({
  scope,
  layoutIdBase,
  slug,
  brandName,
  adminName,
  pathname,
  isDashboard,
  activeGroupId,
  openGroups,
  loggingOut,
  onToggleGroup,
  onRequestLogout,
  onNavigate,
  onCloseMobile,
}: SidebarContentProps) {
  const layoutId = `${layoutIdBase}-nav-active-${scope}`;
  const adminLabel = (adminName ?? '').trim() || 'Admin';
  const initials = getInitials(adminLabel);
  const dashboardHref = buildRoute(slug, '/dashboard');

  return (
    <div className="flex h-full flex-col">
      {/* Header Brand */}
      <div className="flex h-16 shrink-0 items-center justify-between gap-2 border-b border-black/[0.06] px-4 dark:border-white/[0.08]">
        <Link
          href={dashboardHref}
          onClick={onNavigate}
          className="flex min-w-0 items-center gap-2.5 rounded-xl py-1 pr-1 transition hover:opacity-85"
        >
          <div className="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-black/[0.06] bg-[#F7F8FA] p-1 dark:border-white/[0.08] dark:bg-[#171F28]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/reefite-icon.png"
              alt={`Logo ${brandName}`}
              decoding="async"
              className="size-full object-contain"
            />
          </div>
          <div className="min-w-0">
            <p className="truncate font-display text-[15px] font-bold leading-none tracking-tight text-[#141A21] dark:text-white">
              {brandName}
            </p>
            <p className="mt-1.5 flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase leading-none tracking-[0.14em] text-slate-500 dark:text-slate-400">
              <span
                className="size-1.5 shrink-0 rounded-full bg-[#F5C242]"
                aria-hidden="true"
              />
              <span>Admin Panel</span>
            </p>
          </div>
        </Link>

        {scope === 'mobile' && onCloseMobile ? (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Tutup menu navigasi"
            className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-slate-500 transition hover:bg-black/[0.05] hover:text-[#141A21] dark:text-slate-400 dark:hover:bg-white/[0.08] dark:hover:text-white"
          >
            <X className="size-4" strokeWidth={2} />
          </button>
        ) : (
          <Link
            href="/"
            title="Lihat Toko"
            aria-label="Lihat Toko"
            className="group flex size-8 shrink-0 items-center justify-center rounded-lg text-slate-400 transition hover:bg-black/[0.04] hover:text-[#141A21] dark:text-slate-500 dark:hover:bg-white/[0.06] dark:hover:text-white"
          >
            <ArrowUpRight
              className="size-4 transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
              strokeWidth={1.9}
            />
          </Link>
        )}
      </div>

      {/* Daftar Navigasi */}
      <nav
        aria-label="Navigasi admin"
        className="no-scrollbar flex-1 overflow-y-auto px-3 py-4"
      >
        {/* Tautan Utama: Dashboard */}
        <Link
          href={dashboardHref}
          onClick={onNavigate}
          aria-current={isDashboard ? 'page' : undefined}
          className={`group relative flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-[13px] font-semibold transition-colors active:scale-[0.985] ${
            isDashboard
              ? 'text-[#141A21]'
              : 'text-slate-600 hover:bg-black/[0.04] hover:text-[#141A21] dark:text-slate-300 dark:hover:bg-white/[0.05] dark:hover:text-white'
          }`}
        >
          {isDashboard && (
            <motion.span
              layoutId={layoutId}
              transition={{ type: 'spring', stiffness: 460, damping: 36 }}
              className="absolute inset-0 rounded-xl bg-[#F5C242]"
              aria-hidden="true"
            />
          )}
          <LayoutDashboard
            className={`relative z-10 size-4 shrink-0 transition-colors ${
              isDashboard
                ? 'text-[#141A21]'
                : 'text-slate-400 group-hover:text-[#141A21] dark:text-slate-500 dark:group-hover:text-slate-200'
            }`}
            strokeWidth={isDashboard ? 2.2 : 1.75}
          />
          <span
            className={`relative z-10 truncate transition-transform duration-150 ${
              isDashboard ? '' : 'group-hover:translate-x-0.5'
            }`}
          >
            Dashboard
          </span>
        </Link>

        <div className="my-3.5 border-t border-black/[0.06] dark:border-white/[0.08]" />

        {/* Grup Navigasi Akordeon */}
        <div className="space-y-3">
          {NAV_GROUPS.map((group) => {
            const isOpen = Boolean(openGroups[group.id]);
            const hasActiveChild = activeGroupId === group.id;
            const panelId = `${layoutIdBase}-group-${scope}-${group.id}`;

            return (
              <div key={group.id}>
                <button
                  type="button"
                  onClick={() => onToggleGroup(group.id)}
                  aria-expanded={isOpen}
                  aria-controls={panelId}
                  className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-3 py-1.5 text-left text-[11px] font-semibold uppercase tracking-[0.11em] transition-colors ${
                    hasActiveChild
                      ? 'text-[#B8890D] dark:text-[#F5C242]'
                      : 'text-slate-500 hover:text-[#141A21] dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  <span className="truncate">{group.label}</span>
                  <span className="flex shrink-0 items-center gap-1.5">
                    {hasActiveChild && !isOpen && (
                      <span
                        className="size-1.5 rounded-full bg-[#F5C242]"
                        aria-hidden="true"
                      />
                    )}
                    <ChevronDown
                      className={`size-3.5 transition-transform duration-200 ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                      strokeWidth={2}
                    />
                  </span>
                </button>

                <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.div
                      id={panelId}
                      key="content"
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.2, ease: EASE_OUT }}
                      className="overflow-hidden"
                    >
                      <div className="ml-3 mt-1 space-y-0.5 border-l border-black/[0.07] pl-2.5 dark:border-white/[0.08]">
                        {group.items.map(({ href, label, icon: Icon }) => {
                          const active = isRouteActive(pathname, slug, href);
                          return (
                            <Link
                              key={href}
                              href={buildRoute(slug, href)}
                              onClick={onNavigate}
                              aria-current={active ? 'page' : undefined}
                              className={`group relative flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-[13px] transition-colors active:scale-[0.985] ${
                                active
                                  ? 'font-semibold text-[#141A21]'
                                  : 'font-medium text-slate-600 hover:bg-black/[0.04] hover:text-[#141A21] dark:text-slate-400 dark:hover:bg-white/[0.05] dark:hover:text-white'
                              }`}
                            >
                              {active && (
                                <motion.span
                                  layoutId={layoutId}
                                  transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                                  className="absolute inset-0 rounded-xl bg-[#F5C242]"
                                  aria-hidden="true"
                                />
                              )}
                              <Icon
                                className={`relative z-10 size-4 shrink-0 transition-colors ${
                                  active
                                    ? 'text-[#141A21]'
                                    : 'text-slate-400 group-hover:text-[#141A21] dark:text-slate-500 dark:group-hover:text-slate-200'
                                }`}
                                strokeWidth={active ? 2.15 : 1.75}
                              />
                              <span
                                className={`relative z-10 truncate transition-transform duration-150 ${
                                  active ? '' : 'group-hover:translate-x-0.5'
                                }`}
                              >
                                {label}
                              </span>
                            </Link>
                          );
                        })}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>
      </nav>

      {/* Footer Profil + Toggle Tema & Tombol Keluar */}
      <div className="shrink-0 space-y-2 border-t border-black/[0.06] p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] dark:border-white/[0.08]">
        <div className="flex items-center justify-between gap-2 rounded-2xl border border-black/[0.06] bg-[#F7F8FA] p-2.5 dark:border-white/[0.08] dark:bg-[#171F28]">
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <span
              aria-hidden="true"
              className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[#141A21] font-mono text-[11px] font-bold tracking-tight text-white dark:bg-[#F5C242] dark:text-[#141A21]"
            >
              {initials}
            </span>
            <div className="min-w-0 flex-1">
              <p
                title={adminLabel}
                className="truncate text-xs font-semibold leading-tight text-[#141A21] dark:text-white"
              >
                {adminLabel}
              </p>
              <p className="mt-0.5 truncate text-[11px] leading-tight text-slate-500 dark:text-slate-400">
                Administrator
              </p>
            </div>
          </div>

          <ThemeToggle className="bg-white! dark:bg-[#0F1419]!" />
        </div>

        <button
          type="button"
          onClick={onRequestLogout}
          disabled={loggingOut}
          className="group flex w-full cursor-pointer items-center justify-center gap-2 rounded-full border border-transparent px-3 py-2 text-xs font-semibold text-slate-600 transition hover:border-rose-500/20 hover:bg-rose-50 hover:text-rose-600 active:scale-[0.985] disabled:cursor-not-allowed disabled:opacity-60 dark:text-slate-400 dark:hover:border-rose-500/20 dark:hover:bg-rose-500/10 dark:hover:text-rose-400"
        >
          <LogOut
            className="size-3.5 shrink-0 transition-transform duration-200 group-hover:translate-x-0.5"
            strokeWidth={1.9}
          />
          <span>Keluar dari Admin</span>
        </button>
      </div>
    </div>
  );
}

interface LogoutConfirmModalProps {
  open: boolean;
  adminName: string;
  loggingOut: boolean;
  error: string | null;
  onCancel: () => void;
  onConfirm: () => void;
}

function LogoutConfirmModal({
  open,
  adminName,
  loggingOut,
  error,
  onCancel,
  onConfirm,
}: LogoutConfirmModalProps) {
  const titleId = useId();
  const descId = useId();
  const cancelBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const raf = window.requestAnimationFrame(() => {
      cancelBtnRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(raf);
  }, [open]);

  const adminLabel = (adminName ?? '').trim() || 'Admin';

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="logout-modal-overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18, ease: EASE_OUT }}
          onClick={() => {
            if (!loggingOut) onCancel();
          }}
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
        >
          <motion.div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby={titleId}
            aria-describedby={descId}
            initial={{ opacity: 0, y: 12, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.97 }}
            transition={{ duration: 0.22, ease: EASE_OUT }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-3xl border border-black/[0.08] bg-white p-6 shadow-[0_24px_60px_-20px_rgba(20,26,33,0.35)] dark:border-white/[0.08] dark:bg-[#141B22] dark:shadow-[0_28px_64px_-20px_rgba(0,0,0,0.7)]"
          >
            {/* Header Ikon & Close */}
            <div className="mb-4 flex items-start justify-between gap-3">
              <div className="flex size-11 shrink-0 items-center justify-center rounded-2xl border border-rose-500/20 bg-rose-50 text-rose-600 dark:border-rose-500/25 dark:bg-rose-500/10 dark:text-rose-400">
                <LogOut className="size-5" strokeWidth={2} />
              </div>

              <button
                type="button"
                onClick={onCancel}
                disabled={loggingOut}
                aria-label="Tutup dialog konfirmasi"
                className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-slate-400 transition hover:bg-black/[0.05] hover:text-[#141A21] disabled:cursor-not-allowed disabled:opacity-50 dark:text-slate-500 dark:hover:bg-white/[0.08] dark:hover:text-white"
              >
                <X className="size-4" strokeWidth={2} />
              </button>
            </div>

            {/* Eyebrow + Judul + Pesan */}
            <div className="space-y-1.5">
              <p className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#B8890D] dark:text-[#F5C242]">
                <span className="size-1.5 rounded-full bg-[#F5C242]" aria-hidden="true" />
                <span>Konfirmasi Keluar</span>
              </p>
              <h2
                id={titleId}
                className="font-display text-lg font-bold tracking-tight text-[#141A21] dark:text-white"
              >
                Keluar dari Panel Admin?
              </h2>
              <p
                id={descId}
                className="text-sm leading-relaxed text-slate-500 dark:text-slate-400"
              >
                Sesi atas nama{' '}
                <strong className="font-semibold text-[#141A21] dark:text-white">
                  {adminLabel}
                </strong>{' '}
                akan diakhiri. Anda perlu masuk kembali untuk mengelola toko.
              </p>
            </div>

            {/* Alert Error Inline */}
            <AnimatePresence initial={false}>
              {error && (
                <motion.div
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.16, ease: EASE_OUT }}
                  role="alert"
                  className="mt-4 flex items-start gap-2 rounded-2xl border border-rose-500/25 bg-rose-50 p-3 text-xs leading-relaxed text-rose-700 dark:border-rose-500/25 dark:bg-rose-500/10 dark:text-rose-300"
                >
                  <AlertCircle className="mt-0.5 size-4 shrink-0" />
                  <span>{error}</span>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Aksi */}
            <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <motion.button
                ref={cancelBtnRef}
                type="button"
                disabled={loggingOut}
                whileTap={loggingOut ? undefined : { scale: 0.97 }}
                onClick={onCancel}
                className="inline-flex cursor-pointer items-center justify-center rounded-full border border-black/[0.08] bg-[#F7F8FA] px-4 py-2.5 text-xs font-semibold text-slate-700 transition hover:bg-black/[0.04] disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/[0.08] dark:bg-[#171F28] dark:text-slate-200 dark:hover:bg-[#1E2732]"
              >
                Batal
              </motion.button>
              <motion.button
                type="button"
                disabled={loggingOut}
                aria-busy={loggingOut}
                whileTap={loggingOut ? undefined : { scale: 0.97 }}
                onClick={onConfirm}
                className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-full bg-rose-600 px-5 py-2.5 text-xs font-bold text-white transition hover:-translate-y-0.5 hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-65 disabled:hover:translate-y-0 dark:bg-rose-600 dark:hover:bg-rose-500"
              >
                {loggingOut ? (
                  <>
                    <Loader2 className="size-3.5 shrink-0 animate-spin" />
                    <span>Mengeluarkan…</span>
                  </>
                ) : (
                  <>
                    <LogOut className="size-3.5 shrink-0" strokeWidth={2.1} />
                    <span>Ya, Keluar</span>
                  </>
                )}
              </motion.button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function AdminShell({
  slug,
  adminName,
  children,
}: {
  slug: string;
  adminName: string;
  children: ReactNode;
}) {
  const rawPathname = usePathname();
  const safeSlug = slug.trim().replace(/^\/+|\/+$/g, '');
  const pathname = useMemo(() => {
    const raw = rawPathname ?? '';
    return raw.length > 1 ? raw.replace(/\/+$/, '') : raw;
  }, [rawPathname]);

  const router = useRouter();
  const rawId = useId();
  const layoutIdBase = rawId.replace(/:/g, '');

  const mountedRef = useRef(true);
  const loggingOutRef = useRef(false);
  const lastFocusRef = useRef<HTMLElement | null>(null);

  const brandName = site.namaWarung || 'Reefite';

  const activeGroupId = useMemo(() => {
    const found = NAV_GROUPS.find((g) =>
      g.items.some((item) => isRouteActive(pathname, safeSlug, item.href)),
    );
    return found?.id ?? null;
  }, [pathname, safeSlug]);

  const isDashboard =
    pathname === buildRoute(safeSlug, '/dashboard') ||
    (Boolean(safeSlug) && pathname === `/${safeSlug}`);

  const activePageLabel = useMemo(() => {
    if (isDashboard) return 'Dashboard';
    for (const group of NAV_GROUPS) {
      const hit = group.items.find((item) => isRouteActive(pathname, safeSlug, item.href));
      if (hit) return hit.label;
    }
    return brandName;
  }, [brandName, isDashboard, pathname, safeSlug]);

  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    NAV_GROUPS.forEach((g) => {
      initial[g.id] = g.id === (activeGroupId ?? 'transaksi');
    });
    return initial;
  });

  const [mobileOpen, setMobileOpen] = useState(false);
  const [logoutModalOpen, setLogoutModalOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState<string | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Otomatis buka grup yang memuat halaman aktif
  useEffect(() => {
    if (!activeGroupId) return;
    setOpenGroups((prev) => (prev[activeGroupId] ? prev : { ...prev, [activeGroupId]: true }));
  }, [activeGroupId]);

  // Tutup drawer mobile saat pindah halaman
  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  // Tutup drawer mobile jika layar diperlebar ke desktop (>= 1024px)
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)');
    const onResizeDesktop = () => {
      if (mq.matches) setMobileOpen(false);
    };
    mq.addEventListener('change', onResizeDesktop);
    return () => mq.removeEventListener('change', onResizeDesktop);
  }, []);

  const closeLogoutModal = useCallback(() => {
    if (loggingOutRef.current) return;
    setLogoutModalOpen(false);
    setLogoutError(null);
    const previous = lastFocusRef.current;
    lastFocusRef.current = null;
    if (previous && document.body.contains(previous)) {
      window.requestAnimationFrame(() => previous.focus());
    }
  }, []);

  const openLogoutModal = useCallback(() => {
    if (loggingOutRef.current) return;
    const active = document.activeElement;
    lastFocusRef.current = active instanceof HTMLElement ? active : null;
    setLogoutError(null);
    setMobileOpen(false);
    setLogoutModalOpen(true);
  }, []);

  // Penguncian scroll tunggal & handler tombol Escape untuk drawer / modal konfirmasi
  useEffect(() => {
    if (!mobileOpen && !logoutModalOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (logoutModalOpen) {
        closeLogoutModal();
      } else if (mobileOpen) {
        setMobileOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [mobileOpen, logoutModalOpen, closeLogoutModal]);

  const toggleGroup = useCallback((id: string) => {
    setOpenGroups((prev) => ({ ...prev, [id]: !prev[id] }));
  }, []);

  const confirmLogout = useCallback(async () => {
    if (loggingOutRef.current) return;
    loggingOutRef.current = true;
    setLoggingOut(true);
    setLogoutError(null);

    try {
      const { error } = await createClient().auth.signOut();
      if (error) throw error;
      const target = safeSlug ? `/${safeSlug}` : '/';
      router.replace(target);
      router.refresh();
    } catch {
      loggingOutRef.current = false;
      if (mountedRef.current) {
        setLogoutError('Gagal keluar dari sesi. Periksa koneksi lalu coba lagi.');
        setLoggingOut(false);
      }
    }
  }, [router, safeSlug]);

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-dvh bg-[#F7F8FA] text-[#141A21] dark:bg-[#0F1419] dark:text-white lg:flex">
        {/* Sidebar Desktop */}
        <aside className="hidden w-[272px] shrink-0 flex-col border-r border-black/[0.06] bg-white dark:border-white/[0.08] dark:bg-[#141B22] lg:sticky lg:top-0 lg:flex lg:h-dvh">
          <SidebarContent
            scope="desktop"
            layoutIdBase={layoutIdBase}
            slug={safeSlug}
            brandName={brandName}
            adminName={adminName}
            pathname={pathname}
            isDashboard={isDashboard}
            activeGroupId={activeGroupId}
            openGroups={openGroups}
            loggingOut={loggingOut}
            onToggleGroup={toggleGroup}
            onRequestLogout={openLogoutModal}
          />
        </aside>

        {/* Drawer Navigasi Mobile */}
        <AnimatePresence>
          {mobileOpen && (
            <>
              <motion.div
                key="mobile-backdrop"
                aria-hidden="true"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2, ease: EASE_OUT }}
                onClick={() => setMobileOpen(false)}
                className="fixed inset-0 z-40 cursor-pointer bg-black/45 lg:hidden"
              />
              <motion.aside
                key="mobile-drawer"
                role="dialog"
                aria-modal="true"
                aria-label="Menu admin"
                initial={{ x: '-100%' }}
                animate={{ x: 0 }}
                exit={{ x: '-100%' }}
                transition={{ duration: 0.24, ease: EASE_OUT }}
                className="fixed inset-y-0 left-0 z-50 flex w-[min(300px,86vw)] flex-col border-r border-black/[0.06] bg-white dark:border-white/[0.08] dark:bg-[#141B22] lg:hidden"
              >
                <SidebarContent
                  scope="mobile"
                  layoutIdBase={layoutIdBase}
                  slug={safeSlug}
                  brandName={brandName}
                  adminName={adminName}
                  pathname={pathname}
                  isDashboard={isDashboard}
                  activeGroupId={activeGroupId}
                  openGroups={openGroups}
                  loggingOut={loggingOut}
                  onToggleGroup={toggleGroup}
                  onRequestLogout={openLogoutModal}
                  onNavigate={() => setMobileOpen(false)}
                  onCloseMobile={() => setMobileOpen(false)}
                />
              </motion.aside>
            </>
          )}
        </AnimatePresence>

        {/* Pop-up Validasi Keluar Admin */}
        <LogoutConfirmModal
          open={logoutModalOpen}
          adminName={adminName}
          loggingOut={loggingOut}
          error={logoutError}
          onCancel={closeLogoutModal}
          onConfirm={() => void confirmLogout()}
        />

        {/* Area Konten Utama */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Topbar Mobile */}
          <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-black/[0.06] bg-white px-4 dark:border-white/[0.08] dark:bg-[#141B22] lg:hidden">
            <div className="flex min-w-0 items-center gap-2.5">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                aria-label="Buka menu navigasi"
                aria-expanded={mobileOpen}
                className="flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-black/[0.06] bg-[#F7F8FA] text-[#141A21] transition hover:bg-black/[0.04] dark:border-white/[0.08] dark:bg-[#171F28] dark:text-white dark:hover:bg-white/[0.06]"
              >
                <Menu className="size-4" strokeWidth={2} />
              </button>
              <div className="flex size-7 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-black/[0.06] bg-[#F7F8FA] p-0.5 dark:border-white/[0.08] dark:bg-[#171F28]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/reefite-icon.png"
                  alt={`Logo ${brandName}`}
                  decoding="async"
                  className="size-full object-contain"
                />
              </div>
              <span className="truncate font-display text-sm font-bold tracking-tight text-[#141A21] dark:text-white">
                {activePageLabel}
              </span>
            </div>

            <Link
              href="/"
              title="Lihat Toko"
              aria-label="Lihat Toko"
              className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-black/[0.06] bg-[#F7F8FA] text-slate-600 transition hover:bg-black/[0.04] hover:text-[#141A21] dark:border-white/[0.08] dark:bg-[#171F28] dark:text-slate-300 dark:hover:bg-white/[0.06] dark:hover:text-white"
            >
              <ArrowUpRight className="size-4" strokeWidth={1.9} />
            </Link>
          </header>

          <main className="min-w-0 flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
        </div>
      </div>
    </MotionConfig>
  );
}