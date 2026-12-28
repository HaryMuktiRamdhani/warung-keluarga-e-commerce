import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Reefite — Belanja Harian & BBM Eceran',
    short_name: 'Reefite',
    description:
      'Reefite — toko kebutuhan harian modern menyediakan sembako, makanan, minuman, dan BBM eceran. Pesan online, antar cepat ke rumah.',
    start_url: '/',
    display: 'standalone',
    background_color: '#0F1419',
    theme_color: '#0F1419',
    lang: 'id',
    icons: [
      {
        src: '/reefite-icon.png',
        sizes: 'any',
        type: 'image/png',
      },
    ],
  };
}