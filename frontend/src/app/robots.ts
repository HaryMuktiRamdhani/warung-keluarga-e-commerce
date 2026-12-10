import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/site';

// Path admin sengaja TIDAK disebut di sini agar tidak terbongkar lewat robots.txt
// (halaman admin sudah memakai noindex + 404 untuk path yang salah).
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: '*', allow: '/', disallow: ['/cart', '/orders', '/login', '/auth/'] },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
