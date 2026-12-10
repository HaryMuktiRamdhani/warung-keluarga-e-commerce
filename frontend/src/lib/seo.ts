import type { Metadata } from 'next';
import { site } from './site';

/** Metadata per halaman (setara komponen <Seo/> di website lama): title, description, Open Graph, Twitter, canonical. */
export function pageMeta(title: string, description: string, path: string): Metadata {
  const full = `${title} | ${site.namaWarung}`;
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: { type: 'website', title: full, description, url: path, siteName: site.namaWarung, locale: 'id_ID' },
    twitter: { card: 'summary_large_image', title: full, description },
  };
}
