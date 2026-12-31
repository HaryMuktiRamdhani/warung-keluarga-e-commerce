import Link from 'next/link';
import { ArrowLeft, ShoppingBasket } from 'lucide-react';
import { CartView } from '@/components/shop/CartView';
import { pageMeta } from '@/lib/seo';

export const metadata = {
  ...pageMeta('Keranjang Belanja', 'Keranjang belanja Anda di Reefite.', '/cart'),
  robots: { index: false },
};

export default function CartPage() {
  return (
    <div className="min-h-screen bg-[#EEF1F4] pb-32 pt-24 text-[#141A21] dark:bg-[#0F1419] dark:text-white lg:pb-16 lg:pt-28">
      <div className="container-page">
        <div className="mx-auto max-w-6xl">
          <header className="mb-5 flex items-center justify-between gap-3">
            <h1 className="flex items-center gap-3 font-display text-2xl font-bold tracking-tight sm:text-3xl">
              <span className="grid size-11 -rotate-6 place-items-center rounded-2xl bg-[#F5C242] text-[#141A21]">
                <ShoppingBasket className="size-6" aria-hidden="true" />
              </span>
              Keranjang
            </h1>
            <Link href="/produk" className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 transition hover:text-[#141A21] dark:text-slate-300 dark:hover:text-white">
              <ArrowLeft className="size-4" aria-hidden="true" />
              Lanjut belanja
            </Link>
          </header>
          <CartView />
        </div>
      </div>
    </div>
  );
}