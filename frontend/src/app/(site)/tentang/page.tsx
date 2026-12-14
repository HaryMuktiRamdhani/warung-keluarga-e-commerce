import { AboutView } from '@/components/home/AboutView';
import { pageMeta } from '@/lib/seo';
import { site } from '@/lib/site';

export const metadata = pageMeta(
  'Tentang Kami',
  `Profil identitas, sejarah perjalanan sejak 2019, visi, misi, dan nilai pelayanan ${site.namaWarung}.`,
  '/tentang',
);

export default function TentangPage() {
  return <AboutView />;
}