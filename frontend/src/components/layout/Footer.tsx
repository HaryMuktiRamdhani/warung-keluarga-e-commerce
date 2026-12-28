import Link from 'next/link';
import {
  FaClock,
  FaEnvelope,
  FaFacebook,
  FaInstagram,
  FaMapMarkerAlt,
  FaPhoneAlt,
  FaTiktok,
  FaWhatsapp,
} from 'react-icons/fa';
import { site } from '@/lib/site';

const BRAND_NAME = 'Reefite';
const LOGO_SRC = '/reefite-icon.png';

const SHOP_LINKS = [
  { to: '/produk', label: 'Produk' },
  { to: '/bbm-eceran', label: 'BBM Eceran' },
  { to: '/promo', label: 'Promo' },
  { to: '/lokasi', label: 'Lokasi' },
];

const INFO_LINKS = [
  { to: '/tentang', label: 'Tentang Kami' },
  { to: '/galeri', label: 'Galeri' },
  { to: '/kontak', label: 'Kontak' },
  { to: '/bantuan', label: 'Bantuan' },
];

export function Footer() {
  const year = new Date().getFullYear();

  const social = [
    { href: site.sosial.instagram, label: 'Instagram', Icon: FaInstagram },
    { href: site.sosial.facebook, label: 'Facebook', Icon: FaFacebook },
    { href: site.sosial.tiktok, label: 'TikTok', Icon: FaTiktok },
  ];

  const hasHours = site.jamOperasional.length > 0;
  const allSameHours =
    hasHours &&
    site.jamOperasional.every((j) => j.jam === site.jamOperasional[0].jam);

  const phoneHref = `tel:${site.telepon.replace(/[^+\d]/g, '')}`;
  const waHref = `https://wa.me/${site.whatsapp.replace(/\D/g, '')}`;

  return (
    <footer className="relative border-t border-black/[0.07] bg-[#F7F8FA] pb-[calc(10.5rem+env(safe-area-inset-bottom))] text-slate-700 transition-[background-color,border-color,color] duration-200 dark:border-white/[0.08] dark:bg-[#0B0F14] dark:text-slate-300 lg:pb-24">
      {/* Aksen garis tipis kuning emas di tepi atas */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#F5C242]/60 to-transparent"
      />

      <div className="container-page pt-10 pb-8 sm:pt-12 lg:pt-14">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-2 lg:grid-cols-12 lg:gap-10">
          {/* Kolom 1: Brand, Sosial Media & Jam Buka */}
          <div className="md:col-span-2 lg:col-span-4">
            <div className="flex flex-col gap-5 md:flex-row md:items-start md:justify-between lg:flex-col">
              <div className="max-w-sm">
                <Link
                  href="/"
                  className="inline-flex items-center gap-2.5 font-display text-xl font-bold tracking-tight text-[#141A21] transition-opacity hover:opacity-90 dark:text-white"
                  aria-label={`Beranda ${BRAND_NAME}`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={LOGO_SRC}
                    alt={`Logo ${BRAND_NAME}`}
                    width={44}
                    height={44}
                    loading="lazy"
                    decoding="async"
                    className="h-10 w-10 shrink-0 object-contain [filter:drop-shadow(0_1px_2px_rgba(217,119,6,0.28))] dark:[filter:drop-shadow(0_2px_8px_rgba(245,194,66,0.28))] sm:h-11 sm:w-11"
                  />
                  <span>{BRAND_NAME}</span>
                </Link>

                <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                  {site.deskripsiSingkat}
                </p>

                <div className="mt-4 flex items-center gap-2">
                  {social.map(({ href, label, Icon }) => (
                    <a
                      key={label}
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={label}
                      className="flex size-9 items-center justify-center rounded-xl border border-black/[0.08] bg-white text-slate-600 transition-colors duration-200 hover:border-[#F5C242] hover:bg-[#F5C242] hover:text-[#141A21] dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-300 dark:hover:border-[#F5C242] dark:hover:bg-[#F5C242] dark:hover:text-[#141A21]"
                    >
                      <Icon className="size-4" />
                    </a>
                  ))}
                </div>
              </div>

              {/* Kartu Jam Buka ringkas agar tidak ada kolom kosong */}
              {hasHours && (
                <div className="w-full rounded-2xl border border-black/[0.07] bg-white px-4 py-3 shadow-xs dark:border-white/[0.08] dark:bg-white/[0.03] md:max-w-[17rem] lg:max-w-xs">
                  {allSameHours ? (
                    <div className="flex items-center justify-between gap-3">
                      <span className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-400">
                        <FaClock className="size-3.5 shrink-0 text-[#D9A314] dark:text-[#F5C242]" />
                        <span>Buka Setiap Hari</span>
                      </span>
                      <span className="font-mono text-xs font-semibold tabular-nums text-[#141A21] dark:text-white">
                        {site.jamOperasional[0].jam}
                      </span>
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      <p className="inline-flex items-center gap-2 font-display text-[11px] font-bold uppercase tracking-[0.12em] text-[#141A21] dark:text-white">
                        <FaClock className="size-3 shrink-0 text-[#D9A314] dark:text-[#F5C242]" />
                        <span>Jam Buka</span>
                      </p>
                      <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-400">
                        {site.jamOperasional.map((j) => (
                          <li key={j.hari} className="flex justify-between gap-3">
                            <span>{j.hari}</span>
                            <span className="font-mono font-medium tabular-nums text-[#141A21] dark:text-slate-200">
                              {j.jam}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Kolom 2: Navigasi 2 kolom sejajar (kompak di mobile & desktop) */}
          <nav
            aria-label="Navigasi footer"
            className="grid grid-cols-2 gap-6 rounded-2xl border border-black/[0.06] bg-white/70 p-4 dark:border-white/[0.07] dark:bg-white/[0.02] sm:p-5 md:rounded-none md:border-0 md:bg-transparent md:p-0 dark:md:bg-transparent lg:col-span-4 lg:pl-4"
          >
            <div>
              <h3 className="font-display text-xs font-bold uppercase tracking-[0.14em] text-[#141A21] dark:text-white">
                Belanja
              </h3>
              <ul className="mt-3.5 space-y-2.5 text-sm text-slate-600 dark:text-slate-400">
                {SHOP_LINKS.map((l) => (
                  <li key={l.to}>
                    <Link
                      href={l.to}
                      className="inline-flex items-center gap-1.5 py-0.5 transition-colors duration-200 hover:text-[#B8890D] dark:hover:text-[#F5C242]"
                    >
                      <span
                        aria-hidden="true"
                        className="h-1 w-1 rounded-full bg-[#D9A314]/60 dark:bg-[#F5C242]/60"
                      />
                      <span>{l.label}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <h3 className="font-display text-xs font-bold uppercase tracking-[0.14em] text-[#141A21] dark:text-white">
                Informasi
              </h3>
              <ul className="mt-3.5 space-y-2.5 text-sm text-slate-600 dark:text-slate-400">
                {INFO_LINKS.map((l) => (
                  <li key={l.to}>
                    <Link
                      href={l.to}
                      className="inline-flex items-center gap-1.5 py-0.5 transition-colors duration-200 hover:text-[#B8890D] dark:hover:text-[#F5C242]"
                    >
                      <span
                        aria-hidden="true"
                        className="h-1 w-1 rounded-full bg-[#D9A314]/60 dark:bg-[#F5C242]/60"
                      />
                      <span>{l.label}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </nav>

          {/* Kolom 3: Kontak interaktif */}
          <div className="lg:col-span-4">
            <h3 className="font-display text-xs font-bold uppercase tracking-[0.14em] text-[#141A21] dark:text-white">
              Kontak
            </h3>
            <ul className="mt-3.5 space-y-3 text-sm text-slate-600 dark:text-slate-400">
              <li>
                <Link
                  href="/lokasi"
                  className="flex items-start gap-3 transition-colors duration-200 hover:text-[#B8890D] dark:hover:text-[#F5C242]"
                >
                  <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-[#F5C242]/15 text-[#B8890D] dark:bg-[#F5C242]/10 dark:text-[#F5C242]">
                    <FaMapMarkerAlt className="size-3.5" />
                  </span>
                  <span className="leading-relaxed">{site.alamat}</span>
                </Link>
              </li>

              <li>
                <a
                  href={phoneHref}
                  className="flex items-center gap-3 transition-colors duration-200 hover:text-[#B8890D] dark:hover:text-[#F5C242]"
                >
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-[#F5C242]/15 text-[#B8890D] dark:bg-[#F5C242]/10 dark:text-[#F5C242]">
                    <FaPhoneAlt className="size-3.5" />
                  </span>
                  <span className="tabular-nums">{site.telepon}</span>
                </a>
              </li>

              <li>
                <a
                  href={`mailto:${site.email}`}
                  className="flex items-center gap-3 transition-colors duration-200 hover:text-[#B8890D] dark:hover:text-[#F5C242]"
                >
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-[#F5C242]/15 text-[#B8890D] dark:bg-[#F5C242]/10 dark:text-[#F5C242]">
                    <FaEnvelope className="size-3.5" />
                  </span>
                  <span className="break-all">{site.email}</span>
                </a>
              </li>

              <li>
                <a
                  href={waHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-3 transition-colors duration-200 hover:text-[#B8890D] dark:hover:text-[#F5C242]"
                >
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-[#F5C242]/15 text-[#B8890D] dark:bg-[#F5C242]/10 dark:text-[#F5C242]">
                    <FaWhatsapp className="size-4" />
                  </span>
                  <span className="tabular-nums">+{site.whatsapp}</span>
                </a>
              </li>
            </ul>
          </div>
        </div>

        {/* Bar bawah copyright */}
        <div className="mt-9 flex flex-col items-center justify-between gap-2 border-t border-black/[0.06] pt-5 text-center text-xs text-slate-500 dark:border-white/[0.08] dark:text-slate-400 sm:flex-row sm:text-left">
          <p>© {year} {BRAND_NAME}. Seluruh hak cipta dilindungi.</p>
          <p className="font-mono text-[11px] tracking-wide text-slate-500 dark:text-slate-400">
            Antar &amp; Pickup · COD / QRIS
          </p>
        </div>
      </div>
    </footer>
  );
}