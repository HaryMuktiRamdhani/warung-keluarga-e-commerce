import Link from 'next/link';
import { FaEnvelope, FaFacebook, FaInstagram, FaMapMarkerAlt, FaPhoneAlt, FaTiktok, FaWhatsapp } from 'react-icons/fa';
import { site } from '@/lib/site';

const LINKS = [
  { to: '/tentang', label: 'Tentang Kami' },
  { to: '/produk', label: 'Produk' },
  { to: '/bbm-eceran', label: 'BBM Eceran' },
  { to: '/galeri', label: 'Galeri' },
  { to: '/promo', label: 'Promo' },
  { to: '/lokasi', label: 'Lokasi' },
  { to: '/kontak', label: 'Kontak' },
  { to: '/bantuan', label: 'bantuan'}
];

export function Footer() {
  const year = new Date().getFullYear();
  const social = [
    { href: site.sosial.instagram, label: 'Instagram', Icon: FaInstagram },
    { href: site.sosial.facebook, label: 'Facebook', Icon: FaFacebook },
    { href: site.sosial.tiktok, label: 'TikTok', Icon: FaTiktok },
  ];

  return (
    <footer className="border-t border-warung-green/10 bg-warung-green-dark text-white/90 transition-colors dark:border-white/10 dark:bg-[#0c1a13]">
      <div className="container-page grid gap-10 py-14 lg:grid-cols-4">
        <div>
          <div className="flex items-center gap-2.5 font-display text-lg font-semibold text-white">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/e-commerce-warung.png"
              alt={`Logo ${site.namaWarung}`}
              className="h-11 w-auto object-contain"
            />
            <span>{site.namaWarung}</span>
          </div>
          <p className="mt-3 text-sm leading-relaxed text-white/75">{site.deskripsiSingkat}</p>
          <div className="mt-4 flex gap-3">
            {social.map(({ href, label, Icon }) => (
              <a
                key={label}
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={label}
                className="flex size-9 items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-warung-yellow hover:text-warung-green-dark"
              >
                <Icon />
              </a>
            ))}
          </div>
        </div>

        <div>
          <h3 className="font-display text-sm font-semibold uppercase tracking-wide text-warung-yellow">Navigasi</h3>
          <ul className="mt-4 space-y-2 text-sm text-white/80">
            {LINKS.map((l) => (
              <li key={l.to}>
                <Link href={l.to} className="transition hover:text-warung-yellow">
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h3 className="font-display text-sm font-semibold uppercase tracking-wide text-warung-yellow">Jam Buka</h3>
          <ul className="mt-4 space-y-2 text-sm text-white/80">
            {site.jamOperasional.map((j) => (
              <li key={j.hari} className="flex justify-between gap-4">
                <span>{j.hari}</span>
                <span className="font-mono text-white">{j.jam}</span>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h3 className="font-display text-sm font-semibold uppercase tracking-wide text-warung-yellow">Kontak</h3>
          <ul className="mt-4 space-y-3 text-sm text-white/80">
            <li className="flex items-start gap-2">
              <FaMapMarkerAlt className="mt-1 shrink-0 text-warung-yellow" /> {site.alamat}
            </li>
            <li className="flex items-center gap-2">
              <FaPhoneAlt className="shrink-0 text-warung-yellow" /> {site.telepon}
            </li>
            <li className="flex items-center gap-2">
              <FaEnvelope className="shrink-0 text-warung-yellow" /> {site.email}
            </li>
            <li className="flex items-center gap-2">
              <FaWhatsapp className="shrink-0 text-warung-yellow" /> +{site.whatsapp}
            </li>
          </ul>
        </div>
      </div>
      <div className="border-t border-white/10 py-5 text-center text-xs text-white/65">
        © {year} {site.namaWarung}. Seluruh hak cipta dilindungi.
      </div>
    </footer>
  );
}