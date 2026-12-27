import { CartView } from '@/components/shop/CartView';
import { pageMeta } from '@/lib/seo';

export const metadata = { ...pageMeta('Keranjang Belanja', 'Keranjang belanja Anda.', '/cart'), robots: { index: false } };

export default function CartPage() {
  return (
    <div className="container-page pb-8 pt-20 lg:pt-24">
      <h1 className="mb-6 text-2xl font-bold text-brand sm:text-3xl">Keranjang Belanja</h1>
      <CartView />
    </div>
  );
}
