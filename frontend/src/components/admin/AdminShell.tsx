'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  ClipboardCheck,
  Fuel,
  Images,
  LayoutDashboard,
  LogOut,
  Package,
  PackagePlus,
  ShoppingBag,
  Ticket,
  Truck,
  Users,
  Wallet,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { site } from '@/lib/site';

const NAV = [
  { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/orders', label: 'Pesanan', icon: ShoppingBag },
  { href: '/products', label: 'Produk Warung', icon: Package },
  { href: '/request-barang', label: 'Request Barang', icon: PackagePlus },
  { href: '/bbm', label: 'BBM Eceran', icon: Fuel },
  { href: '/suppliers', label: 'Data Supplier', icon: Truck },
  { href: '/stock-in', label: 'Barang Masuk', icon: ArrowDownToLine },
  { href: '/stock-out', label: 'Barang Keluar', icon: ArrowUpFromLine },
  { href: '/stock-opname', label: 'Stok Opname', icon: ClipboardCheck },
  { href: '/promos', label: 'Promo & Kupon', icon: Ticket },
  { href: '/galeri', label: 'Galeri Warung', icon: Images },
  { href: '/customers', label: 'Customer', icon: Users },
  { href: '/pembayaran-ongkir', label: 'Pembayaran & Ongkir', icon: Wallet },
];

export function AdminShell({ slug, adminName, children }: { slug: string; adminName: string; children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();

  async function logout() {
    await createClient().auth.signOut();
    router.replace(`/${slug}`);
    router.refresh();
  }

  return (
    <div className="min-h-dvh bg-warung-paper-dim lg:flex">
      {/* Sidebar Desktop */}
      <aside className="hidden w-68 shrink-0 flex-col border-r border-white/10 bg-warung-green-dark text-white dark:bg-emerald-950 lg:sticky lg:top-0 lg:flex lg:h-dvh">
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

        {/* Menu Navigasi */}
        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {NAV.map(({ href, label, icon: Icon }) => {
            const active = pathname === `/${slug}${href}` || pathname.startsWith(`/${slug}${href}/`);
            return (
              <Link
                key={href}
                href={`/${slug}${href}`}
                className={`group flex cursor-pointer items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                  active
                    ? 'bg-warung-yellow text-warung-green-dark font-semibold shadow-xs'
                    : 'text-white/80 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon
                  className={`size-4 shrink-0 transition ${
                    active ? 'text-warung-green-dark' : 'text-white/70 group-hover:text-white'
                  }`}
                />
                <span className="truncate">{label}</span>
              </Link>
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
            {NAV.map(({ href, label, icon: Icon }) => {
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