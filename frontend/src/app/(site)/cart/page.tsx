import { CartView } from '@/components/shop/CartView';
import { pageMeta } from '@/lib/seo';

export const metadata = {
  ...pageMeta('Keranjang Belanja', 'Keranjang belanja Anda di Reefite.', '/cart'),
  robots: { index: false },
};

export default function CartPage() {
  return (
    <div className="min-h-screen bg-[#F7F8FA] pb-28 pt-24 text-[#141A21] dark:bg-[#0F1419] dark:text-white lg:pb-16 lg:pt-28">
      <div className="container-page">
        <div className="mb-6 flex flex-col gap-1">
          <p className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">
            <span className="size-1.5 rounded-full bg-[#F5C242]" aria-hidden="true" />
            CHECKOUT
          </p>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#141A21] dark:text-white sm:text-3xl">
            Keranjang Belanja
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Cek barang belanjaan, atur pengiriman, lalu selesaikan pembayaran.
          </p>
        </div>

        <CartView />
      </div>
    </div>
  );
}