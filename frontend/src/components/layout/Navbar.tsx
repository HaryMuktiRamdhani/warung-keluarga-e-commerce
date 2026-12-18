"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ChevronDown,
  HelpCircle,
  Images,
  Info,
  LogIn,
  LogOut,
  Menu,
  Package,
  Phone,
  ShoppingCart,
  User,
  X,
} from "lucide-react";
import { FaWhatsapp } from "react-icons/fa";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { useAuth } from "@/components/providers/AuthProvider";
import { useCart } from "@/components/providers/CartProvider";
import { useScrollPosition } from "@/hooks/useScrollPosition";
import { site, waLink } from "@/lib/site";

const NAV_LINKS = [
  { to: "/", label: "Home" },
  { to: "/produk", label: "Produk" },
  { to: "/bbm-eceran", label: "BBM" },
  { to: "/promo", label: "Promo" },
  { to: "/lokasi", label: "Lokasi" },
];

const INFO_LINKS = [
  { to: "/tentang", label: "Tentang Warung", icon: Info },
  { to: "/galeri", label: "Galeri", icon: Images },
  { to: "/kontak", label: "Kontak", icon: Phone },
  { to: "/bantuan", label: "Bantuan & FAQ", icon: HelpCircle },
];

export function Navbar() {
  const pathname = usePathname();
  const { user, profile, signOut } = useAuth();
  const { count } = useCart();
  const scrolled = useScrollPosition(24);
  const [open, setOpen] = useState(false);
  const [menu, setMenu] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const displayName = profile?.full_name || user?.email || "";
  const firstName = displayName.split(" ")[0];
  const initial = (firstName[0] || "U").toUpperCase();
  const avatarUrl =
    (profile as { avatar_url?: string | null } | null)?.avatar_url ?? null;

  useEffect(() => {
    setOpen(false);
    setMenu(false);
  }, [pathname]);

  useEffect(() => {
    if (!menu) return;
    const close = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenu(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [menu]);

  const isActive = (to: string) =>
    to === "/" ? pathname === "/" : pathname.startsWith(to);

  return (
    <header
      className={`sticky top-0 z-50 w-full border-b transition-all duration-300 ${
        scrolled
          ? "border-warung-green/10 bg-warung-paper/90 py-2 shadow-soft backdrop-blur-md"
          : "border-transparent bg-warung-paper/70 py-4 backdrop-blur-sm"
      }`}
    >
      <nav
        className="container-page flex items-center justify-between gap-3"
        aria-label="Navigasi utama"
      >
        <Link
          href="/"
          className="flex items-center gap-2 font-display text-lg font-semibold text-brand"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/e-commerce-warung.png"
            alt={`Logo ${site.namaWarung}`}
            className="h-15 w-auto object-contain"
          />
          <span className="hidden sm:inline">{site.namaWarung}</span>
        </Link>

        <ul className="hidden items-center gap-1 xl:flex">
          {NAV_LINKS.map((l) => (
            <li key={l.to}>
              <Link
                href={l.to}
                className={`rounded-full px-3.5 py-2 text-sm font-medium transition-colors ${
                  isActive(l.to)
                    ? "bg-warung-green text-warung-paper"
                    : "text-warung-ink/80 hover:bg-warung-green/10 hover:text-brand"
                }`}
              >
                {l.label}
              </Link>
            </li>
          ))}
        </ul>

        <div className="flex items-center gap-2">
          <ThemeToggle />

          <Link
            href="/cart"
            aria-label="Keranjang belanja"
            className="btn-outline relative px-3 py-2"
          >
            <ShoppingCart className="size-5" />
            {count > 0 && (
              <span className="absolute -right-1.5 -top-1.5 grid min-w-5 place-items-center rounded-full bg-warung-yellow px-1 text-[11px] font-bold text-warung-ink">
                {count > 99 ? "99+" : count}
              </span>
            )}
          </Link>

          <a
            href={waLink()}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Chat WhatsApp"
            className="hidden size-10 items-center justify-center rounded-full bg-warung-green text-warung-paper hover:bg-warung-green-dark xl:flex"
          >
            <FaWhatsapp size={18} />
          </a>

          <div className="relative hidden xl:block" ref={menuRef}>
            {user ? (
              <>
                <button
                  onClick={() => setMenu((v) => !v)}
                  className="btn-ghost flex items-center gap-2.5 pl-2! pr-3! py-1.5!"
                  aria-expanded={menu}
                >
                  <span className="grid size-8 shrink-0 place-items-center overflow-hidden rounded-full border border-warung-green/30 bg-warung-green/15 text-xs font-bold text-brand">
                    {avatarUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={avatarUrl}
                        alt={displayName || "Foto Profil"}
                        referrerPolicy="no-referrer"
                        className="size-full object-cover"
                      />
                    ) : (
                      initial
                    )}
                  </span>
                  <span className="max-w-24 truncate">Hi, {firstName}</span>
                  <ChevronDown className="size-4" />
                </button>
                {menu && (
                  <div className="absolute right-0 mt-2 w-56 overflow-hidden rounded-xl border border-line bg-surface shadow-soft-lg">
                    {/* Bagian Akun & Belanja */}
                    <div className="py-1">
                      <Link
                        href="/profile"
                        className="flex items-center gap-2.5 px-4 py-2.5 text-sm hover:bg-black/5 dark:hover:bg-white/10"
                      >
                        <User className="size-4 text-warung-gray" /> Profil Saya
                      </Link>
                      <Link
                        href="/orders"
                        className="flex items-center gap-2.5 px-4 py-2.5 text-sm hover:bg-black/5 dark:hover:bg-white/10"
                      >
                        <Package className="size-4 text-warung-gray" /> Pesanan Saya
                      </Link>
                    </div>

                    {/* Bagian Informasi & Bantuan */}
                    <div className="border-t border-line py-1">
                      {INFO_LINKS.map((item) => {
                        const Icon = item.icon;
                        return (
                          <Link
                            key={item.to}
                            href={item.to}
                            className="flex items-center gap-2.5 px-4 py-2.5 text-sm hover:bg-black/5 dark:hover:bg-white/10"
                          >
                            <Icon className="size-4 text-warung-gray" />{" "}
                            {item.label}
                          </Link>
                        );
                      })}
                    </div>

                    {/* Keluar */}
                    <button
                      onClick={signOut}
                      className="flex w-full items-center gap-2.5 border-t border-line px-4 py-2.5 text-left text-sm hover:bg-black/5 dark:hover:bg-white/10"
                    >
                      <LogOut className="size-4 text-warung-gray" /> Keluar
                    </button>
                  </div>
                )}
              </>
            ) : (
              <Link href="/login" className="btn-primary py-2!">
                <LogIn className="size-4" /> Masuk
              </Link>
            )}
          </div>

          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-label={open ? "Tutup menu" : "Buka menu"}
            aria-expanded={open}
            className="flex size-10 items-center justify-center rounded-full text-brand xl:hidden"
          >
            {open ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
      </nav>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.25, ease: "easeInOut" }}
            className="overflow-hidden xl:hidden"
          >
            <ul className="container-page flex flex-col gap-1 pb-4 pt-2">
              {NAV_LINKS.map((l) => (
                <li key={l.to}>
                  <Link
                    href={l.to}
                    className={`block rounded-xl px-4 py-3 text-base font-medium ${
                      isActive(l.to)
                        ? "bg-warung-green text-warung-paper"
                        : "text-warung-ink/80 hover:bg-warung-green/10"
                    }`}
                  >
                    {l.label}
                  </Link>
                </li>
              ))}

              <li className="mt-1 border-t border-line pt-2">
                {INFO_LINKS.map((item) => {
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.to}
                      href={item.to}
                      className={`flex items-center gap-2.5 rounded-xl px-4 py-2.5 text-base font-medium ${
                        isActive(item.to)
                          ? "bg-warung-green text-warung-paper"
                          : "text-warung-ink/80 hover:bg-warung-green/10"
                      }`}
                    >
                      <Icon className="size-4" /> {item.label}
                    </Link>
                  );
                })}
              </li>

              <li className="mt-1 border-t border-line pt-2">
                {user ? (
                  <div className="flex flex-col gap-1">
                    <Link
                      href="/profile"
                      className="flex items-center gap-3 rounded-xl px-4 py-3 text-base font-medium hover:bg-warung-green/10"
                    >
                      <span className="grid size-7 shrink-0 place-items-center overflow-hidden rounded-full border border-warung-green/30 bg-warung-green/15 text-xs font-bold text-brand">
                        {avatarUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={avatarUrl}
                            alt={displayName || "Foto Profil"}
                            referrerPolicy="no-referrer"
                            className="size-full object-cover"
                          />
                        ) : (
                          initial
                        )}
                      </span>
                      Profil Saya
                    </Link>
                    <Link
                      href="/orders"
                      className="flex items-center gap-2.5 rounded-xl px-4 py-3 text-base font-medium hover:bg-warung-green/10"
                    >
                      <Package className="size-4" /> Pesanan Saya
                    </Link>
                    <button
                      onClick={signOut}
                      className="flex items-center gap-2.5 rounded-xl px-4 py-3 text-left text-base font-medium hover:bg-warung-green/10"
                    >
                      <LogOut className="size-4" /> Keluar ({firstName})
                    </button>
                  </div>
                ) : (
                  <Link href="/login" className="btn-primary w-full py-3!">
                    <LogIn className="size-4" /> Masuk / Daftar
                  </Link>
                )}
              </li>
              <li>
                <a
                  href={waLink()}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-outline mt-1 w-full py-3!"
                >
                  <FaWhatsapp /> Chat WhatsApp
                </a>
              </li>
            </ul>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}