import { ContactView } from '@/components/home/ContactView';
import { pageMeta } from '@/lib/seo';
import { site } from '@/lib/site';

export const metadata = pageMeta(
  'Kontak & Layanan Pelanggan',
  `Hubungi ${site.namaWarung} via WhatsApp cepat, telepon, email, scan QR, atau formulir pesan.`,
  '/kontak',
);

export default function KontakPage() {
  return <ContactView />;
}