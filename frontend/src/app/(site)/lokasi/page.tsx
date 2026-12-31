import { LocationView } from '@/components/home/LocationView';
import { pageMeta } from '@/lib/seo';
import { site } from '@/lib/site';

export const metadata = pageMeta(
  'Lokasi & Jangkauan Antar',
  `Peta lokasi, status operasional, koordinat, radius pengantaran, dan cek estimasi ongkir ${site.namaWarung}.`,
  '/lokasi',
);

export default function LokasiPage() {
  return <LocationView />;
}