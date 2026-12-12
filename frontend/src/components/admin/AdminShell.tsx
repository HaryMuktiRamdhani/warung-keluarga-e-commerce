'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { LayoutDashboard, LogOut, Package, Settings, ShoppingBag, Ticket, Users } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';

const NAV = [
  { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/orders', label: 'Pesanan', icon: ShoppingBag },
  { href: '/products', label: 'Produk', icon: Package },
  { href: '/promos', label: 'Promo & Kupon', icon: Ticket },
  { href: '/customers', label: 'Customer', icon: Users },
  { href: '/settings', label: 'Pengaturan', icon: Settings },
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
      {/* Sidebar desktop */}
      <aside className="hidden w-64 shrink-0 flex-col bg-warung-green-dark text-white lg:flex">
        <div className="flex h-16 items-center gap-2.5 px-5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo_warung.svg" alt="" className="size-8 rounded-lg" />
          <span className="font-display font-bold">Admin Warung</span>
        </div>
        <nav className="flex-1 space-y-1 px-3 py-4">
          {NAV.map(({ href, label, icon: Icon }) => {
            const active = pathname === `/${slug}${href}`;
            return (
              <Link
                key={href}
                href={`/${slug}${href}`}
                className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                  active ? 'bg-white/15 text-white' : 'text-white/70 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon className="size-5" /> {label}
              </Link>
            );
          })}
        </nav>
        <div className="border-t border-white/10 p-4">
          <p className="truncate text-sm text-white/80">{adminName}</p>
          <button onClick={logout} className="mt-2 flex items-center gap-2 text-sm text-white/70 hover:text-white">
            <LogOut className="size-4" /> Keluar
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Topbar mobile */}
        <header className="sticky top-0 z-30 bg-warung-green-dark text-white lg:hidden">
          <div className="flex h-14 items-center justify-between px-4">
            <span className="font-display font-bold">Admin Warung</span>
            <button onClick={logout} className="flex items-center gap-1.5 text-sm text-white/80" aria-label="Keluar">
              <LogOut className="size-4" /> Keluar
            </button>
          </div>
          <nav className="flex gap-1 overflow-x-auto px-3 pb-2">
            {NAV.map(({ href, label, icon: Icon }) => {
              const active = pathname === `/${slug}${href}`;
              return (
                <Link
                  key={href}
                  href={`/${slug}${href}`}
                  className={`flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium ${
                    active ? 'bg-white/20' : 'text-white/70'
                  }`}
                >
                  <Icon className="size-4" /> {label}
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