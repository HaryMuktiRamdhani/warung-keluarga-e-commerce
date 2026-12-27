import { Suspense } from 'react';
import { OrdersHub } from '@/components/shop/OrdersHub';
import { pageMeta } from '@/lib/seo';

export const metadata = {
  ...pageMeta('Pesanan & Request Barang', 'Riwayat pesanan produk dan usulan request barang Anda.', '/orders'),
  robots: { index: false },
};

export default function OrdersPage() {
  return (
    <div className="container-page max-w-3xl pb-8 pt-20 lg:pt-24">
      <div className="mb-6">
        <h1 className="font-display text-2xl font-bold text-brand sm:text-3xl">
          Aktivitas Belanja
        </h1>
        <p className="mt-1 text-sm text-warung-gray">
          Pantau status pesanan produk dan balasan request barangmu di satu tempat.
        </p>
      </div>

      <Suspense>
        <OrdersHub />
      </Suspense>
    </div>
  );
}