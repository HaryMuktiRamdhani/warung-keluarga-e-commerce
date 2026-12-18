'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Boxes,
  ChevronDown,
  ClipboardCheck,
  CreditCard,
  Fuel,
  History,
  Images,
  LayoutDashboard,
  LogOut,
  Package,
  PackagePlus,
  ReceiptText,
  Settings,
  ShoppingBag,
  Star,
  Store,
  Ticket,
  Truck,
  Users,
  Wallet,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { site } from '@/lib/site';

type NavItem = {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
};

type NavGroup = {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  items: NavItem[];
};

const NAV_GROUPS: NavGroup[] = [
  {
    id: 'transaksi',
    label: 'Transaksi & Pelanggan',
    icon: ReceiptText,
    items: [
      { href: '/orders', label: 'Pesanan', icon: ShoppingBag },
      { href: '/riwayat-pesanan', label: 'Riwayat Pesanan', icon: History },
      { href: '/riwayat-pembayaran', label: 'Riwayat Pembayaran', icon: CreditCard },
      { href: '/ulasan', label: 'Ulasan Pembeli', icon: Star },
      { href: '/customers', label: 'Customer', icon: Users },
    ],
  },
  {
    id: 'katalog',
    label: 'Katalog & Promosi',
    icon: Store,
    items: [
      { href: '/products', label: 'Produk Warung', icon: Package },
      { href: '/request-barang', label: 'Request Barang', icon: PackagePlus },
      { href: '/bbm', label: 'BBM Eceran', icon: Fuel },
      { href: '/promos', label: 'Promo & Kupon', icon: Ticket },
      { href: '/galeri', label: 'Galeri Warung', icon: Images },
    ],
  },
  {
    id: 'stok',
    label: 'Stok & Supplier',
    icon: Boxes,
    items: [
      { href: '/suppliers', label: 'Data Supplier', icon: Truck },
      { href: '/stock-in', label: 'Barang Masuk', icon: ArrowDownToLine },
      { href: '/stock-out', label: 'Barang Keluar', icon: ArrowUpFromLine },
      { href: '/stock-opname', label: 'Stok Opname', icon: ClipboardCheck },
    ],
  },
  {
    id: 'pengaturan',
    label: 'Pengaturan',
    icon: Settings,
    items: [{ href: '/pembayaran-ongkir', label: 'Pembayaran & Ongkir', icon: Wallet }],
  },
];

export function AdminShell({
  slug,
  adminName,
  children,
}: {
  slug: string;
  adminName: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();

  const activeGroupId = useMemo(() => {
    const found = NAV_GROUPS.find((g) =>
      g.items.some((item) => pathname === `/${slug}${item.href}` || pathname.startsWith(`/${slug}${item.href}/`)),
    );
    return found?.id ?? null;
  }, [pathname, slug]);

  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    NAV_GROUPS.forEach((g) => {
      initial[g.id] = g.id === (activeGroupId ?? 'transaksi');
    });
    return initial;
  });

  // Otomatis buka grup yang memuat halaman aktif
  useEffect(() => {
    if (!activeGroupId) return;
    setOpenGroups((prev) => ({ ...prev, [activeGroupId]: true }));
  }, [activeGroupId]);

  function toggleGroup(id: string) {
    setOpenGroups((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  async function logout() {
    await createClient().auth.signOut();
    router.replace(`/${slug}`);
    router.refresh();
  }

  const isDashboard = pathname === `/${slug}/dashboard` || pathname === `/${slug}`;
  const allItems = useMemo(() => NAV_GROUPS.flatMap((g) => g.items), []);

  return (
    <div className="min-h-dvh bg-warung-paper-dim lg:flex">
      {/* Sidebar Desktop */}
      <aside className="hidden w-70 shrink-0 flex-col border-r border-white/10 bg-warung-green-dark text-white dark:bg-emerald-950 lg:sticky lg:top-0 lg:flex lg:h-dvh">
        {/* Brand Header */}
        <div className="flex items-center gap-3 border-b border-white/10 px-5 py-4">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-white/10 p-1.5 ring-1 ring-white/15">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/e-commerce-warung.png"
              alt={`Logo ${site.namaWarung}`}
              className="size-full object-contain"
            />
          </div>
          <div className="min-w-0">
            <p className="truncate font-display text-sm font-bold leading-tight text-white">
              {site.namaWarung}
            </p>
            <span className="mt-0.5 inline-block rounded-md bg-warung-yellow/20 px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-warung-yellow">
              Panel Admin
            </span>
          </div>
        </div>

        {/* Menu Navigasi dengan Kategori Dropdown */}
        <nav className="flex-1 space-y-2 overflow-y-auto px-3 py-4 scrollbar-none">
          {/* Link Utama: Dashboard */}
          <Link
            href={`/${slug}/dashboard`}
            className={`group flex cursor-pointer items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition ${
              isDashboard
                ? 'bg-warung-yellow text-warung-green-dark shadow-xs'
                : 'text-white/85 hover:bg-white/10 hover:text-white'
            }`}
          >
            <LayoutDashboard
              className={`size-4 shrink-0 ${
                isDashboard ? 'text-warung-green-dark' : 'text-white/75 group-hover:text-white'
              }`}
            />
            <span>Dashboard</span>
          </Link>

          <div className="my-2 border-t border-white/10" />

          {/* Grup Dropdown */}
          {NAV_GROUPS.map((group) => {
            const GroupIcon = group.icon;
            const isOpen = Boolean(openGroups[group.id]);
            const hasActiveChild = activeGroupId === group.id;

            return (
              <div key={group.id} className="space-y-1">
                <button
                  type="button"
                  onClick={() => toggleGroup(group.id)}
                  className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs font-bold uppercase tracking-wider transition ${
                    hasActiveChild
                      ? 'bg-white/12 text-warung-yellow'
                      : 'text-white/70 hover:bg-white/8 hover:text-white'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <GroupIcon className="size-4 shrink-0" />
                    <span className="truncate">{group.label}</span>
                  </span>
                  <ChevronDown
                    className={`size-4 shrink-0 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`}
                  />
                </button>

                {isOpen && (
                  <div className="ml-3 space-y-0.5 border-l border-white/15 pl-2.5 pt-0.5">
                    {group.items.map(({ href, label, icon: Icon }) => {
                      const active = pathname === `/${slug}${href}` || pathname.startsWith(`/${slug}${href}/`);
                      return (
                        <Link
                          key={href}
                          href={`/${slug}${href}`}
                          className={`group flex cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] font-medium transition ${
                            active
                              ? 'bg-warung-yellow font-semibold text-warung-green-dark shadow-xs'
                              : 'text-white/80 hover:bg-white/10 hover:text-white'
                          }`}
                        >
                          <Icon
                            className={`size-3.5 shrink-0 ${
                              active ? 'text-warung-green-dark' : 'text-white/65 group-hover:text-white'
                            }`}
                          />
                          <span className="truncate">{label}</span>
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        {/* Profil Admin & Tombol Keluar */}
        <div className="border-t border-white/10 p-4">
          <div className="mb-3 flex items-center gap-2.5 rounded-xl bg-white/5 px-3 py-2">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-warung-yellow/20 font-display text-xs font-bold text-warung-yellow">
              {adminName.charAt(0).toUpperCase()}
            </span>
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-white">{adminName}</p>
              <p className="text-[11px] text-white/60">Administrator</p>
            </div>
          </div>

          <button
            type="button"
            onClick={logout}
            className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-rose-400/30 bg-rose-500/15 px-3.5 py-2.5 text-xs font-semibold text-rose-200 transition hover:bg-rose-500 hover:text-white"
          >
            <LogOut className="size-4 shrink-0" />
            <span>Keluar dari Admin</span>
          </button>
        </div>
      </aside>

      {/* Area Konten Utama */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Topbar Mobile */}
        <header className="sticky top-0 z-30 border-b border-white/10 bg-warung-green-dark text-white dark:bg-emerald-950 lg:hidden">
          <div className="flex h-14 items-center justify-between px-4">
            <div className="flex items-center gap-2.5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/e-commerce-warung.png" alt="" className="size-7 object-contain" />
              <span className="font-display text-sm font-bold">{site.namaWarung}</span>
            </div>
            <button
              type="button"
              onClick={logout}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-rose-400/30 bg-rose-500/15 px-2.5 py-1.5 text-xs font-semibold text-rose-200 hover:bg-rose-500 hover:text-white"
              aria-label="Keluar"
            >
              <LogOut className="size-3.5" />
              <span>Keluar</span>
            </button>
          </div>
          <nav className="flex gap-1.5 overflow-x-auto px-3 pb-2.5 scrollbar-none">
            <Link
              href={`/${slug}/dashboard`}
              className={`flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                isDashboard ? 'bg-warung-yellow text-warung-green-dark' : 'bg-white/10 text-white/80'
              }`}
            >
              <LayoutDashboard className="size-3.5" /> Dashboard
            </Link>
            {allItems.map(({ href, label, icon: Icon }) => {
              const active = pathname === `/${slug}${href}` || pathname.startsWith(`/${slug}${href}/`);
              return (
                <Link
                  key={href}
                  href={`/${slug}${href}`}
                  className={`flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    active ? 'bg-warung-yellow text-warung-green-dark' : 'bg-white/10 text-white/80'
                  }`}
                >
                  <Icon className="size-3.5" /> {label}
                </Link>
              );
            })}
          </nav>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}