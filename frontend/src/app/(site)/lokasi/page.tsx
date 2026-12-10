import { FaClock, FaMapMarkerAlt, FaWhatsapp } from 'react-icons/fa';
import { Reveal } from '@/components/ui/Reveal';
import { PageHeading } from '@/components/ui/SectionHeading';
import { MapSection } from '@/components/ui/MapSection';
import { pageMeta } from '@/lib/seo';
import { site, waLink } from '@/lib/site';

export const metadata = pageMeta('Lokasi', `Alamat, jam operasional, dan patokan lokasi ${site.namaWarung}.`, '/lokasi');

export default function LokasiPage() {
  return (
    <section className="container-page py-14">
      <PageHeading eyebrow="Kunjungi Kami" title="Lokasi Warung" />
      <div className="mt-10 grid gap-8 lg:grid-cols-3">
        <Reveal className="lg:col-span-2">
          <MapSection />
        </Reveal>
        <Reveal delay={0.1} className="flex flex-col gap-6 rounded-2xl bg-surface p-6 shadow-soft ring-1 ring-line">
          <div className="flex items-start gap-3">
            <FaMapMarkerAlt className="mt-1 shrink-0 text-brand" />
            <div>
              <p className="font-display text-sm font-semibold text-warung-ink">Alamat</p>
              <p className="mt-1 text-sm text-warung-gray">{site.alamat}</p>
              <p className="mt-1 text-xs text-warung-gray">Patokan: {site.patokan}</p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <FaClock className="mt-1 shrink-0 text-brand" />
            <div className="w-full">
              <p className="font-display text-sm font-semibold text-warung-ink">Jam Operasional</p>
              <ul className="mt-1 space-y-1 text-sm text-warung-gray">
                {site.jamOperasional.map((j) => (
                  <li key={j.hari} className="flex justify-between">
                    <span>{j.hari}</span>
                    <span className="font-mono text-warung-ink">{j.jam}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
          <a href={waLink()} target="_blank" rel="noopener noreferrer" className="btn-primary !py-3">
            <FaWhatsapp /> Chat WhatsApp
          </a>
        </Reveal>
      </div>
    </section>
  );
}
