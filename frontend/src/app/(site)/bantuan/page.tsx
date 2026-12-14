import { HelpFaqView } from '@/components/home/HelpFaqView';
import { pageMeta } from '@/lib/seo';

export const metadata = pageMeta(
  'Pusat Bantuan & FAQ',
  'Panduan cara belanja online, tarif ongkos kirim, aturan COD, jam operasional, dan tanya jawab seputar Warung Mamah Zihan.',
  '/bantuan',
);

export default function BantuanPage() {
  return <HelpFaqView />;
}