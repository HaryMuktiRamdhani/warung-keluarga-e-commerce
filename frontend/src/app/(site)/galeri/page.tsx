import { GalleryView } from '@/components/home/GalleryView';
import { pageMeta } from '@/lib/seo';

export const metadata = pageMeta('Galeri', 'Galeri foto warung, produk, rak barang, area BBM, dan suasana depan warung.', '/galeri');

export default function GaleriPage() {
  return <GalleryView />;
}
