import { FaEnvelope, FaPhoneAlt, FaQrcode, FaWhatsapp } from 'react-icons/fa';
import { Reveal } from '@/components/ui/Reveal';
import { PageHeading } from '@/components/ui/SectionHeading';
import { ContactForm } from '@/components/ui/ContactForm';
import { pageMeta } from '@/lib/seo';
import { site, waLink } from '@/lib/site';

export const metadata = pageMeta('Kontak', `Hubungi ${site.namaWarung} via WhatsApp, telepon, email, atau formulir kontak.`, '/kontak');

const card = 'flex items-center gap-4 rounded-2xl bg-surface p-5 shadow-soft ring-1 ring-line transition-transform hover:-translate-y-0.5';

export default function KontakPage() {
  const qr = `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(`https://wa.me/${site.whatsapp}`)}`;
  return (
    <section className="container-page py-14">
      <PageHeading
        eyebrow="Hubungi Kami"
        title="Kontak Warung"
        description="Ada pertanyaan seputar produk atau layanan? Kirimkan pesan Anda, kami akan segera merespons."
      />
      <div className="mt-10 grid gap-8 lg:grid-cols-5">
        <Reveal className="flex flex-col gap-4 lg:col-span-2">
          <a href={waLink()} target="_blank" rel="noopener noreferrer" className={card}>
            <span className="flex size-11 items-center justify-center rounded-xl bg-[#25D366]/15 text-lg text-[#25D366]">
              <FaWhatsapp />
            </span>
            <div>
              <p className="font-display text-sm font-semibold text-warung-ink">WhatsApp</p>
              <p className="text-sm text-warung-gray">+{site.whatsapp}</p>
            </div>
          </a>
          <a href={`tel:${site.telepon.replace(/[^0-9+]/g, '')}`} className={card}>
            <span className="flex size-11 items-center justify-center rounded-xl bg-warung-green/10 text-lg text-brand">
              <FaPhoneAlt />
            </span>
            <div>
              <p className="font-display text-sm font-semibold text-warung-ink">Telepon</p>
              <p className="text-sm text-warung-gray">{site.telepon}</p>
            </div>
          </a>
          <a href={`mailto:${site.email}`} className={card}>
            <span className="flex size-11 items-center justify-center rounded-xl bg-warung-green/10 text-lg text-brand">
              <FaEnvelope />
            </span>
            <div>
              <p className="font-display text-sm font-semibold text-warung-ink">Email</p>
              <p className="break-all text-sm text-warung-gray">{site.email}</p>
            </div>
          </a>
          <div className="flex items-center gap-4 rounded-2xl bg-surface p-5 shadow-soft ring-1 ring-line">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={qr} alt="QR code WhatsApp warung" width={64} height={64} className="rounded-lg bg-white" loading="lazy" />
            <div>
              <p className="flex items-center gap-1.5 font-display text-sm font-semibold text-warung-ink">
                <FaQrcode className="text-brand" /> Scan QR WhatsApp
              </p>
              <p className="text-sm text-warung-gray">Pindai untuk chat langsung</p>
            </div>
          </div>
        </Reveal>
        <Reveal delay={0.1} className="rounded-2xl bg-surface p-6 shadow-soft ring-1 ring-line lg:col-span-3">
          <h2 className="mb-5 font-display text-lg font-semibold text-warung-ink">Kirim Pesan</h2>
          <ContactForm />
        </Reveal>
      </div>
    </section>
  );
}
