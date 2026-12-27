import Link from 'next/link';
import { FaEnvelope, FaFacebook, FaInstagram, FaMapMarkerAlt, FaPhoneAlt, FaTiktok, FaWhatsapp } from 'react-icons/fa';
import { site } from '@/lib/site';

const BRAND_NAME = 'Reefite';

const LINKS = [
  { to: '/tentang', label: 'Tentang Kami' },
  { to: '/produk', label: 'Produk' },
  { to: '/bbm-eceran', label: 'BBM Eceran' },
  { to: '/galeri', label: 'Galeri' },
  { to: '/promo', label: 'Promo' },
  { to: '/lokasi', label: 'Lokasi' },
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

  const allSameHours =
    site.jamOperasional.length > 0 &&
    site.jamOperasional.every((j) => j.jam === site.jamOperasional[0].jam);

  return (
    <footer className="border-t border-black/[0.07] bg-[#F7F8FA] text-slate-700 transition-[background-color,border-color,color] duration-200 dark:border-white/[0.08] dark:bg-[#0B0F14] dark:text-slate-300">
      <div className="container-page grid gap-10 py-14 lg:grid-cols-4">
        <div>
          <div className="flex items-center gap-2.5 font-display text-lg font-bold tracking-tight text-[#141A21] dark:text-white">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/e-commerce-warung.png"
              alt={`Logo ${BRAND_NAME}`}
              className="h-9 w-9 shrink-0 object-contain"
            />
            <span>{BRAND_NAME}</span>
          </div>
          <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
            {site.deskripsiSingkat}
          </p>
          <div className="mt-5 flex gap-2.5">
            {social.map(({ href, label, Icon }) => (
              <a
                key={label}
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={label}
                className="flex size-9 items-center justify-center rounded-full border border-black/[0.08] bg-white text-slate-600 transition-colors hover:border-[#F5C242] hover:bg-[#F5C242] hover:text-[#141A21] dark:border-white/10 dark:bg-white/5 dark:text-slate-300 dark:hover:border-[#F5C242] dark:hover:bg-[#F5C242] dark:hover:text-[#141A21]"
              >
                <Icon className="size-4" />
              </a>
            ))}
          </div>
        </div>

        <div>
          <h3 className="font-display text-xs font-bold uppercase tracking-[0.14em] text-[#141A21] dark:text-white">
            Navigasi
          </h3>
          <ul className="mt-4 space-y-2.5 text-sm text-slate-600 dark:text-slate-400">
            {LINKS.map((l) => (
              <li key={l.to}>
                <Link
                  href={l.to}
                  className="transition-colors hover:text-[#B8890D] dark:hover:text-[#F5C242]"
                >
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h3 className="font-display text-xs font-bold uppercase tracking-[0.14em] text-[#141A21] dark:text-white">
            Jam Buka
          </h3>
          <ul className="mt-4 space-y-2.5 text-sm text-slate-600 dark:text-slate-400">
            {allSameHours ? (
              <li className="flex justify-between gap-4">
                <span>Setiap Hari</span>
                <span className="font-mono font-medium tabular-nums text-[#141A21] dark:text-slate-200">
                  {site.jamOperasional[0].jam}
                </span>
              </li>
            ) : (
              site.jamOperasional.map((j) => (
                <li key={j.hari} className="flex justify-between gap-4">
                  <span>{j.hari}</span>
                  <span className="font-mono font-medium tabular-nums text-[#141A21] dark:text-slate-200">
                    {j.jam}
                  </span>
                </li>
              ))
            )}
          </ul>
        </div>

        <div>
          <h3 className="font-display text-xs font-bold uppercase tracking-[0.14em] text-[#141A21] dark:text-white">
            Kontak
          </h3>
          <ul className="mt-4 space-y-3 text-sm text-slate-600 dark:text-slate-400">
            <li className="flex items-start gap-2.5">
              <FaMapMarkerAlt className="mt-1 shrink-0 text-[#D9A314] dark:text-[#F5C242]" />
              <span>{site.alamat}</span>
            </li>
            <li className="flex items-center gap-2.5">
              <FaPhoneAlt className="shrink-0 text-[#D9A314] dark:text-[#F5C242]" />
              <span className="tabular-nums">{site.telepon}</span>
            </li>
            <li className="flex items-center gap-2.5">
              <FaEnvelope className="shrink-0 text-[#D9A314] dark:text-[#F5C242]" />
              <span className="break-all">{site.email}</span>
            </li>
            <li className="flex items-center gap-2.5">
              <FaWhatsapp className="shrink-0 text-[#D9A314] dark:text-[#F5C242]" />
              <span className="tabular-nums">+{site.whatsapp}</span>
            </li>
          </ul>
        </div>
      </div>
      <div className="border-t border-black/[0.06] py-5 text-center text-xs text-slate-500 dark:border-white/[0.08] dark:text-slate-400">
        © {year} {BRAND_NAME}. Seluruh hak cipta dilindungi.
      </div>
    </footer>
  );
}
