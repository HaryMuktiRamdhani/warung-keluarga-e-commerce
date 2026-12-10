import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/site';

const PAGES: [string, number][] = [
  ['/', 1.0],
  ['/produk', 0.9],
  ['/bbm-eceran', 0.8],
  ['/promo', 0.8],
  ['/tentang', 0.7],
  ['/lokasi', 0.7],
  ['/kontak', 0.7],
  ['/galeri', 0.6],
];

export default function sitemap(): MetadataRoute.Sitemap {
  return PAGES.map(([path, priority]) => ({ url: `${SITE_URL}${path}`, priority }));
}
