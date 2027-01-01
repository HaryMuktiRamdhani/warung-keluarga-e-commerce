'use client';

import { useEffect, useMemo, useRef, useState, type ComponentType, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import {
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
  const parts = (name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'A';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function isRouteActive(pathname: string, slug: string, href: string): boolean {
  const target = `/${slug}${href}`;
  return pathname === target || pathname.startsWith(`${target}/`);
}

interface SidebarContentProps {
  scope: 'desktop' | 'mobile';
  slug: string;
  brandName: string;
  adminName: string;
  pathname: string;
  isDashboard: boolean;
  activeGroupId: string | null;
  openGroups: Record<string, boolean>;
  loggingOut: boolean;
  logoutError: string | null;
  onToggleGroup: (id: string) => void;
  onLogout: () => void;
  onNavigate?: () => void;
  onCloseMobile?: () => void;
}

function SidebarContent({
  scope,
  slug,
  brandName,
  adminName,
  pathname,
  isDashboard,
  activeGroupId,
  openGroups,
  loggingOut,
  logoutError,
  onToggleGroup,
  onLogout,
  onNavigate,
  onCloseMobile,
}: SidebarContentProps) {
  const layoutId = `admin-nav-active-${scope}`;
  const initials = getInitials(adminName);

  return (
    <div className="flex h-full flex-col">
      {/* Header Brand */}
      <div className="flex h-16 shrink-0 items-center justify-between gap-2 border-b border-black/[0.06] px-4 dark:border-white/[0.08]">
        <Link
          href={`/${slug}/dashboard`}
          onClick={onNavigate}
          className="flex min-w-0 items-center gap-2.5 rounded-xl py-1 pr-1 transition hover:opacity-85"
        >
          <div className="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-black/[0.06] bg-[#F7F8FA] p-1 dark:border-white/[0.08] dark:bg-[#171F28]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/reefite-icon.png"
              alt={`Logo ${brandName}`}
              className="size-full object-contain"
            />
          </div>
          <div className="min-w-0">
            <p className="truncate font-display text-[15px] font-bold leading-none tracking-tight text-[#141A21] dark:text-white">
              {brandName}
            </p>
            <p className="mt-1.5 flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase leading-none tracking-[0.14em] text-slate-500 dark:text-slate-400">
              <span className="size-1.5 shrink-0 rounded-full bg-[#F5C242]" aria-hidden="true" />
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
        className="flex-1 overflow-y-auto px-3 py-4 scrollbar-none"
      >
        {/* Tautan Utama: Dashboard */}
        <Link
          href={`/${slug}/dashboard`}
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
          <span className="relative z-10 truncate transition-transform duration-150 group-hover:translate-x-0.5">
            Dashboard
          </span>
        </Link>

        <div className="my-3.5 border-t border-black/[0.06] dark:border-white/[0.08]" />

        {/* Grup Navigasi Akordeon */}
        <div className="space-y-3">
          {NAV_GROUPS.map((group) => {
            const isOpen = Boolean(openGroups[group.id]);
            const hasActiveChild = activeGroupId === group.id;
            const panelId = `nav-group-${scope}-${group.id}`;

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
                              href={`/${slug}${href}`}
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

      {/* Footer Profil & Keluar */}
      <div className="shrink-0 space-y-2 border-t border-black/[0.06] p-3 dark:border-white/[0.08]">
        <div className="flex items-center gap-2.5 rounded-2xl border border-black/[0.06] bg-[#F7F8FA] p-2.5 dark:border-white/[0.08] dark:bg-[#171F28]">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[#141A21] font-mono text-[11px] font-bold tracking-tight text-white dark:bg-[#F5C242] dark:text-[#141A21]">
            {initials}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold leading-tight text-[#141A21] dark:text-white">
              {adminName || 'Admin'}
            </p>
            <p className="mt-0.5 text-[11px] leading-tight text-slate-500 dark:text-slate-400">
              Administrator
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onLogout}
          disabled={loggingOut}
          aria-busy={loggingOut}
          className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-slate-600 transition hover:bg-rose-50 hover:text-rose-600 active:scale-[0.985] disabled:cursor-not-allowed disabled:opacity-60 dark:text-slate-400 dark:hover:bg-rose-500/10 dark:hover:text-rose-400"
        >
          {loggingOut ? (
            <Loader2 className="size-3.5 shrink-0 animate-spin" />
          ) : (
            <LogOut className="size-3.5 shrink-0" strokeWidth={1.9} />
          )}
          <span>{loggingOut ? 'Mengeluarkan…' : 'Keluar dari Admin'}</span>
        </button>

        {logoutError && (
          <p
            role="alert"
            className="px-1 text-center text-[11px] font-medium text-rose-600 dark:text-rose-400"
          >
            {logoutError}
          </p>
        )}
      </div>
    </div>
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
  const pathname = rawPathname ?? '';
  const router = useRouter();
  const mountedRef = useRef(true);

  const brandName = site.namaWarung || 'Reefite';

  const activeGroupId = useMemo(() => {
    const found = NAV_GROUPS.find((g) =>
      g.items.some((item) => isRouteActive(pathname, slug, item.href)),
    );
    return found?.id ?? null;
  }, [pathname, slug]);

  const isDashboard = pathname === `/${slug}/dashboard` || pathname === `/${slug}`;

  const activePageLabel = useMemo(() => {
    if (isDashboard) return 'Dashboard';
    for (const group of NAV_GROUPS) {
      const hit = group.items.find((item) => isRouteActive(pathname, slug, item.href));
      if (hit) return hit.label;
    }
    return brandName;
  }, [brandName, isDashboard, pathname, slug]);

  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    NAV_GROUPS.forEach((g) => {
      initial[g.id] = g.id === (activeGroupId ?? 'transaksi');
    });
    return initial;
  });

  const [mobileOpen, setMobileOpen] = useState(false);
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

  // Kunci scroll & dukung tombol Escape saat drawer mobile terbuka
  useEffect(() => {
    if (!mobileOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMobileOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [mobileOpen]);

  function toggleGroup(id: string) {
    setOpenGroups((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  async function logout() {
    if (loggingOut) return;
    setLoggingOut(true);
    setLogoutError(null);
    try {
      const { error } = await createClient().auth.signOut();
      if (error) throw error;
      router.replace(`/${slug}`);
      router.refresh();
    } catch {
      if (mountedRef.current) {
        setLogoutError('Gagal keluar. Coba lagi.');
        setLoggingOut(false);
      }
    }
  }

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-dvh bg-[#F7F8FA] text-[#141A21] dark:bg-[#0F1419] dark:text-white lg:flex">
        {/* Sidebar Desktop */}
        <aside className="hidden w-[264px] shrink-0 flex-col border-r border-black/[0.06] bg-white dark:border-white/[0.08] dark:bg-[#141B22] lg:sticky lg:top-0 lg:flex lg:h-dvh">
          <SidebarContent
            scope="desktop"
            slug={slug}
            brandName={brandName}
            adminName={adminName}
            pathname={pathname}
            isDashboard={isDashboard}
            activeGroupId={activeGroupId}
            openGroups={openGroups}
            loggingOut={loggingOut}
            logoutError={logoutError}
            onToggleGroup={toggleGroup}
            onLogout={() => void logout()}
          />
        </aside>

        {/* Drawer Navigasi Mobile */}
        <AnimatePresence>
          {mobileOpen && (
            <>
              <motion.button
                key="mobile-backdrop"
                type="button"
                aria-label="Tutup menu navigasi"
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
                className="fixed inset-y-0 left-0 z-50 flex w-[min(288px,85vw)] flex-col border-r border-black/[0.06] bg-white dark:border-white/[0.08] dark:bg-[#141B22] lg:hidden"
              >
                <SidebarContent
                  scope="mobile"
                  slug={slug}
                  brandName={brandName}
                  adminName={adminName}
                  pathname={pathname}
                  isDashboard={isDashboard}
                  activeGroupId={activeGroupId}
                  openGroups={openGroups}
                  loggingOut={loggingOut}
                  logoutError={logoutError}
                  onToggleGroup={toggleGroup}
                  onLogout={() => void logout()}
                  onNavigate={() => setMobileOpen(false)}
                  onCloseMobile={() => setMobileOpen(false)}
                />
              </motion.aside>
            </>
          )}
        </AnimatePresence>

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