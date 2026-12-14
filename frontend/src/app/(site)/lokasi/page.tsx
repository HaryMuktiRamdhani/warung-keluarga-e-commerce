import { LocationView } from '@/components/home/LocationView';
import { pageMeta } from '@/lib/seo';
import { site } from '@/lib/site';

export const metadata = pageMeta(
  'Lokasi & Jangkauan Antar',
  `Alamat lengkap, peta interaktif, jam operasional, patokan jalan, dan cek estimasi jarak pengantaran ${site.namaWarung}.`,
  '/lokasi',
);

export default function LokasiPage() {
  return <LocationView />;
}