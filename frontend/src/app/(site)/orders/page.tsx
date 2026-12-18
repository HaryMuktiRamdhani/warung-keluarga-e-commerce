import { Suspense } from 'react';
import { OrdersView } from '@/components/shop/OrdersView';
import { MyProductRequests } from '@/components/shop/MyProductRequests';
import { pageMeta } from '@/lib/seo';

export const metadata = {
  ...pageMeta('Pesanan Saya', 'Riwayat dan status pesanan Anda.', '/orders'),
  robots: { index: false },
};

export default function OrdersPage() {
  return (
    <div className="container-page max-w-3xl py-8">
      <h1 className="mb-6 text-2xl font-bold text-brand sm:text-3xl">Pesanan Saya</h1>
      <Suspense>
        <OrdersView />
      </Suspense>
      <MyProductRequests />
    </div>
  );
}