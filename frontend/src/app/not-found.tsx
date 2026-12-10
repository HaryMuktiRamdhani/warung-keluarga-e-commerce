import Link from 'next/link';
import { FaStore } from 'react-icons/fa';
import { SiteChrome } from '@/components/layout/SiteChrome';

export const metadata = { title: 'Halaman Tidak Ditemukan' };

export default function NotFound() {
  return (
    <SiteChrome>
      <section className="mx-auto flex min-h-[60vh] max-w-2xl flex-col items-center justify-center gap-4 px-4 text-center">
        <span className="flex size-16 items-center justify-center rounded-2xl bg-warung-green/10 text-2xl text-brand">
          <FaStore />
        </span>
        <h1 className="font-display text-3xl font-semibold text-warung-ink">404 - Halaman Tidak Ditemukan</h1>
        <p className="text-sm text-warung-gray">Halaman yang Anda cari mungkin sudah dipindahkan atau tidak tersedia.</p>
        <Link href="/" className="btn-primary mt-2 !px-6 !py-3">
          Kembali ke Beranda
        </Link>
      </section>
    </SiteChrome>
  );
}
